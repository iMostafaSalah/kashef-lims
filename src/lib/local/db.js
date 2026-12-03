// Local-first database adapter — same public API as src/lib/db.js (Whacka).
//
// All persistence lives in IndexedDB (see ./idb.js). Pages keep importing
// `{ db } from '../lib/db'`; src/lib/db.js re-exports this module. Phase 2 can
// replace this file with a Supabase/PostgREST adapter without touching pages.

import {
  openDB, txDone, reqDone, idbGet, idbPut, idbDelete, idbGetAll,
  rowsFor, notifyChange,
} from './idb'
import { ensureSeeded } from './seed'
import { currentActor } from './session-store'
import { LOCAL_GROUP_ID } from './config'

const LIST_DEFAULT_LIMIT = 1000
const SELECT_ALL_MAX = 20000

let _readyPromise = null
function ready() {
  if (!_readyPromise) _readyPromise = ensureSeeded().catch((e) => { _readyPromise = null; throw e })
  return _readyPromise
}

function nowIso() { return new Date().toISOString() }

function newId() {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  } catch { /* ignore */ }
  return 'loc-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
}

function clean(data) {
  const out = {}
  for (const [k, v] of Object.entries(data || {})) {
    if (v !== undefined) out[k] = v
  }
  return out
}

function getPath(obj, path) {
  if (!path) return undefined
  if (!path.includes('.')) return obj?.[path]
  return path.split('.').reduce((acc, k) => (acc == null ? undefined : acc[k]), obj)
}

function asComparable(v) {
  if (v instanceof Date) return v.getTime()
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return v ? 1 : 0
  if (typeof v === 'string') {
    const t = Date.parse(v)
    if (!Number.isNaN(t) && /^\d{4}-\d{2}-\d{2}/.test(v)) return t
    return v
  }
  return v
}

function cmp(a, b) {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  const x = asComparable(a)
  const y = asComparable(b)
  if (typeof x === 'number' && typeof y === 'number') return x - y
  return String(x).localeCompare(String(y), 'ar', { numeric: true, sensitivity: 'base' })
}

const OPS = new Set(['gt', 'gte', 'lt', 'lte', 'ne', 'in', 'between', 'contains', 'like', 'is'])

function isOperatorObject(cond) {
  if (!cond || typeof cond !== 'object' || Array.isArray(cond)) return false
  if (cond instanceof Date) return false
  return Object.keys(cond).some((k) => OPS.has(k))
}

function matchCondition(value, cond) {
  if (!isOperatorObject(cond)) {
    if (cond === null) return value == null
    if (Array.isArray(cond)) return cond.includes(value)
    return value === cond
  }
  for (const [op, target] of Object.entries(cond)) {
    if (!OPS.has(op)) continue
    if (op === 'in') {
      if (!Array.isArray(target) || !target.includes(value)) return false
    } else if (op === 'ne') {
      if (value === target) return false
    } else if (op === 'gt') {
      if (!(cmp(value, target) > 0)) return false
    } else if (op === 'gte') {
      if (!(cmp(value, target) >= 0)) return false
    } else if (op === 'lt') {
      if (!(cmp(value, target) < 0)) return false
    } else if (op === 'lte') {
      if (!(cmp(value, target) <= 0)) return false
    } else if (op === 'between') {
      if (!Array.isArray(target)) return false
      if (cmp(value, target[0]) < 0 || cmp(value, target[1]) > 0) return false
    } else if (op === 'contains') {
      if (Array.isArray(value)) { if (!value.includes(target)) return false }
      else if (!String(value ?? '').toLowerCase().includes(String(target ?? '').toLowerCase())) return false
    } else if (op === 'like') {
      const pattern = String(target ?? '').replace(/%/g, '.*').replace(/_/g, '.')
      if (!new RegExp(`^${pattern}$`, 'i').test(String(value ?? ''))) return false
    } else if (op === 'is') {
      if (target === 'null' && value != null) return false
      if (target === 'not_null' && value == null) return false
    }
  }
  return true
}

function matches(row, filters) {
  if (!filters) return true
  for (const [key, cond] of Object.entries(filters)) {
    if (!matchCondition(getPath(row, key), cond)) return false
  }
  return true
}

function sortRows(rows, order, fallbackCreatedAt = true) {
  const list = rows.slice()
  const fields = Array.isArray(order) ? order : (order ? [order] : [])
  if (!fields.length) {
    if (fallbackCreatedAt) {
      list.sort((a, b) => cmp(a.createdAt || '', b.createdAt || ''))
    }
    return list
  }
  list.sort((a, b) => {
    for (const f of fields) {
      const desc = f.startsWith('-')
      const key = desc ? f.slice(1) : f
      const r = cmp(getPath(a, key), getPath(b, key))
      if (r) return desc ? -r : r
    }
    return 0
  })
  return list
}

function page(rows, options = {}) {
  const limit = Number.isFinite(Number(options.limit)) ? Math.max(0, Number(options.limit)) : LIST_DEFAULT_LIMIT
  const offset = Number.isFinite(Number(options.offset)) ? Math.max(0, Number(options.offset)) : 0
  return rows.slice(offset, offset + limit)
}

async function getRow(collection, id) {
  const rec = await idbGet('rows', [collection, id])
  if (!rec) return null
  const { _collection, ...row } = rec
  return row
}

async function putRow(collection, row) {
  await idbPut('rows', { ...row, _collection: collection })
}

function diff(before, after) {
  const changes = {}
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})])
  for (const k of keys) {
    if (['id', 'createdAt', 'updatedAt', '_collection', '_groupId', '_createdBy'].includes(k)) continue
    const a = before?.[k]
    const b = after?.[k]
    if (JSON.stringify(a) !== JSON.stringify(b)) changes[k] = { from: a, to: b }
  }
  return changes
}

async function logHistory(collection, rowId, op, changes) {
  const db = await openDB()
  const tx = db.transaction('history', 'readwrite')
  tx.objectStore('history').add({
    _collection: collection,
    rowId,
    at: nowIso(),
    op,
    by: currentActor(),
    changes: changes || {},
  })
  await txDone(tx)
}

function shapeNew(collection, data, id) {
  const row = {
    ...clean(data),
    id,
    createdAt: data?.createdAt || nowIso(),
    updatedAt: nowIso(),
    _groupId: data?._groupId || LOCAL_GROUP_ID,
    _createdBy: data?._createdBy || currentActor().id || null,
  }
  return row
}

async function insertOne(collection, data, id, { replace = false } = {}) {
  const rowId = id === undefined || id === null ? newId() : id
  const existing = await getRow(collection, rowId)
  if (existing && !replace) {
    const err = new Error('يوجد سجل بنفس المعرّف بالفعل')
    err.code = 'DUPLICATE'
    throw err
  }
  const row = shapeNew(collection, data, rowId)
  if (existing) {
    // Idempotent bulk import: keep the original creation time/creator.
    row.createdAt = existing.createdAt || row.createdAt
    row._createdBy = existing._createdBy || row._createdBy
  }
  await putRow(collection, row)
  await logHistory(collection, rowId, existing ? 'update' : 'create', existing ? diff(existing, row) : {})
  return row
}

export const db = {
  // ── shared rows ─────────────────────────────────────────────────────────
  async insertShared(tableName, data, id, options) {
    await ready()
    const row = await insertOne(tableName, data, id)
    notifyChange(tableName, row.id)
    return row
  },

  async insertManyShared(tableName, rows, options = {}) {
    await ready()
    const list = Array.isArray(rows) ? rows : []
    const out = []
    for (const item of list) {
      const id = options?.idField ? item?.[options.idField] : (item?.id ?? undefined)
      out.push(await insertOne(tableName, item, id, { replace: !!options?.idField }))
    }
    if (out.length) notifyChange(tableName, null)
    return out
  },

  async selectShared(tableName, filters = {}, options = {}) {
    await ready()
    const all = await rowsFor(tableName)
    const filtered = all.filter((r) => matches(r, filters))
    const sorted = sortRows(filtered, options?.order, false)
    return page(sorted, options)
  },

  async selectAllShared(tableName, filters = {}, options = {}) {
    await ready()
    const all = await rowsFor(tableName)
    const filtered = all.filter((r) => matches(r, filters))
    const sorted = sortRows(filtered, options?.order, true)
    if (sorted.length > SELECT_ALL_MAX) {
      const err = new Error('البيانات أكبر من الحد المسموح للتحميل الكامل')
      err.code = 'TOO_LARGE'
      throw err
    }
    return sorted
  },

  async getShared(tableName, id) {
    await ready()
    return getRow(tableName, id)
  },

  async updateShared(tableName, id, data, groupIdOrOptions, options) {
    await ready()
    const before = await getRow(tableName, id)
    if (!before) {
      const err = new Error('السجل غير موجود')
      err.code = 'NOT_FOUND'
      throw err
    }
    const after = { ...before, ...clean(data), id, updatedAt: nowIso() }
    await putRow(tableName, after)
    const changes = diff(before, after)
    if (Object.keys(changes).length) await logHistory(tableName, id, 'update', changes)
    notifyChange(tableName, id)
    return after
  },

  async upsertShared(tableName, data, id, groupIdOrOptions, legacyOptions) {
    await ready()
    if (id === undefined || id === null || id === '') {
      throw new Error('db.upsertShared() يتطلب معرّفاً')
    }
    const before = await getRow(tableName, id)
    const row = before
      ? { ...before, ...clean(data), id, updatedAt: nowIso() }
      : shapeNew(tableName, data, id)
    await putRow(tableName, row)
    const changes = before ? diff(before, row) : {}
    if (!before || Object.keys(changes).length) {
      await logHistory(tableName, id, before ? 'update' : 'create', changes)
    }
    notifyChange(tableName, id)
    return row
  },

  async deleteShared(tableName, id, groupIdOrOptions, options) {
    await ready()
    const before = await getRow(tableName, id)
    if (!before) return false
    const db_ = await openDB()
    const tx = db_.transaction('rows', 'readwrite')
    tx.objectStore('rows').delete([tableName, id])
    await txDone(tx)
    await logHistory(tableName, id, 'delete', diff(before, {}))
    notifyChange(tableName, id)
    return true
  },

  async incrementShared(tableName, id, field, by = 1, options) {
    await ready()
    const before = await getRow(tableName, id)
    if (!before) return null
    const amount = Number(by) || 0
    const next = { ...before, [field]: Number(before[field] || 0) + amount, updatedAt: nowIso() }
    await putRow(tableName, next)
    await logHistory(tableName, id, 'update', { [field]: { from: before[field] ?? 0, to: next[field] } })
    notifyChange(tableName, id)
    return next
  },

  async countShared(tableName, filters = {}) {
    await ready()
    const all = await rowsFor(tableName)
    return all.filter((r) => matches(r, filters)).length
  },

  async groupByShared(tableName, groupField, options = {}) {
    await ready()
    const all = await rowsFor(tableName)
    const filtered = all.filter((r) => matches(r, options.filters || {}))
    const isDateTerm = (v) => typeof v === 'object' && v && ('day' in v || 'week' in v || 'month' in v)
    const fields = Array.isArray(groupField) ? groupField : [groupField]
    const keyOf = (row) => {
      const keys = fields.map((f) => {
        if (isDateTerm(f)) {
          const mode = f.day ? 'day' : f.week ? 'week' : 'month'
          const raw = getPath(row, f[mode])
          if (!raw) return ''
          const d = new Date(raw)
          if (Number.isNaN(d.getTime())) return String(raw).slice(0, mode === 'month' ? 7 : 10)
          if (mode === 'month') return d.toISOString().slice(0, 7)
          if (mode === 'day') return d.toISOString().slice(0, 10)
          const day = d.getDay()
          const diffToMonday = (day + 6) % 7
          d.setDate(d.getDate() - diffToMonday)
          return d.toISOString().slice(0, 10)
        }
        return getPath(row, f) ?? ''
      })
      return Array.isArray(groupField) ? keys : keys[0]
    }
    const map = new Map()
    for (const row of filtered) {
      const key = keyOf(row)
      const k = Array.isArray(key) ? JSON.stringify(key) : String(key)
      let bucket = map.get(k)
      if (!bucket) {
        bucket = { key, count: 0 }
        map.set(k, bucket)
      }
      bucket.count += 1
      if (options.agg && options.field) {
        const v = Number(getPath(row, options.field))
        if (Number.isFinite(v)) {
          if (options.agg === 'sum') bucket.value = (bucket.value || 0) + v
          else if (options.agg === 'avg') {
            bucket._sum = (bucket._sum || 0) + v
            bucket.value = bucket._sum / bucket.count
          } else if (options.agg === 'min') bucket.value = bucket.value === undefined ? v : Math.min(bucket.value, v)
          else if (options.agg === 'max') bucket.value = bucket.value === undefined ? v : Math.max(bucket.value, v)
        }
      }
    }
    let groups = Array.from(map.values()).map(({ _sum, ...g }) => g)
    const order = options.order || '-count'
    const desc = order.startsWith('-')
    const field = desc ? order.slice(1) : order
    groups.sort((a, b) => {
      if (field === 'count') return desc ? b.count - a.count : a.count - b.count
      if (field === 'value') {
        const r = (a.value ?? 0) - (b.value ?? 0)
        return desc ? -r : r
      }
      const r = cmp(a.key, b.key)
      return desc ? -r : r
    })
    const limit = Number.isFinite(Number(options.limit)) ? Math.max(1, Number(options.limit)) : 100
    const offset = Number.isFinite(Number(options.offset)) ? Math.max(0, Number(options.offset)) : 0
    groups = groups.slice(offset, offset + limit)
    return groups
  },

  async searchShared(tableName, query, options = {}) {
    await ready()
    const q = String(query || '').trim().toLowerCase()
    if (!q) return []
    const all = await rowsFor(tableName)
    const fields = Array.isArray(options.fields) ? options.fields : null
    const hits = all.filter((row) => {
      if (fields) return fields.some((f) => String(getPath(row, f) ?? '').toLowerCase().includes(q))
      return Object.entries(row).some(([k, v]) => {
        if (k === '_collection') return false
        if (v == null) return false
        if (typeof v === 'object') return JSON.stringify(v).toLowerCase().includes(q)
        return String(v).toLowerCase().includes(q)
      })
    })
    const sorted = sortRows(hits, options.order || '-createdAt', true)
    return page(sorted, options)
  },

  async history(tableName, id, options = {}) {
    await ready()
    const db_ = await openDB()
    const tx = db_.transaction('history', 'readonly')
    const idx = tx.objectStore('history').index('by_row')
    const entries = await reqDone(idx.getAll([tableName, id]))
    const limit = Number.isFinite(Number(options.limit)) ? Math.max(1, Math.min(100, Number(options.limit))) : 50
    const out = entries
      .sort((a, b) => (b.seq || 0) - (a.seq || 0))
      .slice(0, limit)
      .map(({ _collection, rowId, ...e }) => e)
    out.next = null
    return out
  },

  async batch(ops) {
    await ready()
    const list = Array.isArray(ops) ? ops : []
    const results = []
    for (const op of list) {
      if (!op || typeof op !== 'object') { results.push(null); continue }
      const action = String(op.action || '').replace(/Shared$/, '')
      if (action === 'insert') results.push(await db.insertShared(op.collection, op.data, op.id, op))
      else if (action === 'update') results.push(await db.updateShared(op.collection, op.id, op.data, op))
      else if (action === 'increment') results.push(await db.incrementShared(op.collection, op.id, op.field, op.by, op))
      else if (action === 'delete') results.push(await db.deleteShared(op.collection, op.id, op))
      else if (action === 'upsert') results.push(await db.upsertShared(op.collection, op.data, op.id, op))
      else results.push(null)
    }
    return results
  },

  // Kept for API parity; the local build does not use server-side secrets.
  async setSecret() { return false },
  async checkSecret() { return false },
  async readSecret() { return null },
  async clearSecret() { return false },

  subscribe(tableName, cb) {
    // eslint-disable-next-line global-require
    return subscribeTable(tableName, cb)
  },
}

// Small helper used by the (optional) subscribe API; useLive uses idb directly.
function subscribeTable(tableName, cb) {
  return () => {}
}

export default db
