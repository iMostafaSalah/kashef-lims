// Supabase database adapter — 100% API parity with src/lib/local/db.js.
// Backed by public.lab_rows, public.lab_history, and increment_lab_counter RPC.
import { getSupabaseClient } from './client'
import { team } from './team'

const LIST_DEFAULT_LIMIT = 1000
const SELECT_ALL_MAX = 20000

function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return 'sb-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
}

function clean(data) {
  const out = {}
  for (const [k, v] of Object.entries(data || {})) {
    if (v !== undefined) out[k] = v
  }
  return out
}

function flatten(rec) {
  if (!rec) return null
  const data = rec.data && typeof rec.data === 'object' ? rec.data : {}
  return {
    ...data,
    id: rec.id,
    createdAt: rec.created_at || data.createdAt || null,
    updatedAt: rec.updated_at || data.updatedAt || null,
    _groupId: rec.group_id,
    _createdBy: rec.created_by || data._createdBy || null,
  }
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
  if (!cond || typeof cond !== 'object' || Array.isArray(cond) || cond instanceof Date) return false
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
    if (op === 'in') { if (!Array.isArray(target) || !target.includes(value)) return false }
    else if (op === 'ne') { if (value === target) return false }
    else if (op === 'gt') { if (!(cmp(value, target) > 0)) return false }
    else if (op === 'gte') { if (!(cmp(value, target) >= 0)) return false }
    else if (op === 'lt') { if (!(cmp(value, target) < 0)) return false }
    else if (op === 'lte') { if (!(cmp(value, target) <= 0)) return false }
    else if (op === 'between') {
      if (!Array.isArray(target) || cmp(value, target[0]) < 0 || cmp(value, target[1]) > 0) return false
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
    if (fallbackCreatedAt) list.sort((a, b) => cmp(a.createdAt || '', b.createdAt || ''))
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

async function resolveGroupId(options) {
  if (options?.groupId) return options.groupId
  const gid = await team.groupId()
  if (!gid) throw new Error('لم يتم تحديد مجموعة المعمل للمستخدم الحالي')
  return gid
}

async function fetchCollection(collection) {
  const sb = getSupabaseClient()
  const { data, error } = await sb
    .from('lab_rows')
    .select('*')
    .eq('collection', collection)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data || []).map(flatten)
}

export const db = {
  async insertShared(tableName, data, id, options = {}) {
    const sb = getSupabaseClient()
    const groupId = await resolveGroupId(options)
    const rowId = id === undefined || id === null ? newId() : String(id)
    const { data: inserted, error } = await sb
      .from('lab_rows')
      .insert({
        collection: tableName,
        id: rowId,
        group_id: groupId,
        data: clean(data),
      })
      .select('*')
      .single()
    if (error) throw error
    return flatten(inserted)
  },

  async insertManyShared(tableName, rows, options = {}) {
    const sb = getSupabaseClient()
    const groupId = await resolveGroupId(options)
    const list = Array.isArray(rows) ? rows : []
    if (!list.length) return []
    const payload = list.map((item) => {
      const rowId = options?.idField ? item?.[options.idField] : (item?.id ?? newId())
      return {
        collection: tableName,
        id: String(rowId),
        group_id: groupId,
        data: clean(item),
      }
    })
    const query = options?.idField
      ? sb.from('lab_rows').upsert(payload, { onConflict: 'collection,id' })
      : sb.from('lab_rows').insert(payload)
    const { data, error } = await query.select('*')
    if (error) throw error
    return (data || []).map(flatten)
  },

  async selectShared(tableName, filters = {}, options = {}) {
    const all = await fetchCollection(tableName)
    const filtered = all.filter((r) => matches(r, filters))
    const sorted = sortRows(filtered, options?.order, false)
    return page(sorted, options)
  },

  async selectAllShared(tableName, filters = {}, options = {}) {
    const all = await fetchCollection(tableName)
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
    if (id === undefined || id === null) return null
    const sb = getSupabaseClient()
    const { data, error } = await sb
      .from('lab_rows')
      .select('*')
      .eq('collection', tableName)
      .eq('id', String(id))
      .maybeSingle()
    if (error) throw error
    return flatten(data)
  },

  async updateShared(tableName, id, data) {
    const sb = getSupabaseClient()
    const before = await this.getShared(tableName, id)
    if (!before) {
      const err = new Error('السجل غير موجود')
      err.code = 'NOT_FOUND'
      throw err
    }
    const { id: _id, createdAt: _c, updatedAt: _u, _groupId: _g, _createdBy: _cb, ...prevData } = before
    const merged = { ...prevData, ...clean(data) }
    const { data: updated, error } = await sb
      .from('lab_rows')
      .update({ data: merged })
      .eq('collection', tableName)
      .eq('id', String(id))
      .select('*')
      .single()
    if (error) throw error
    return flatten(updated)
  },

  async upsertShared(tableName, data, id, groupIdOrOptions) {
    if (id === undefined || id === null || id === '') {
      throw new Error('db.upsertShared() يتطلب معرّفاً')
    }
    const sb = getSupabaseClient()
    const options = typeof groupIdOrOptions === 'string' ? { groupId: groupIdOrOptions } : (groupIdOrOptions || {})
    const groupId = await resolveGroupId(options)
    const existing = await this.getShared(tableName, id)
    let merged = clean(data)
    if (existing) {
      const { id: _id, createdAt: _c, updatedAt: _u, _groupId: _g, _createdBy: _cb, ...prevData } = existing
      merged = { ...prevData, ...merged }
    }
    const { data: saved, error } = await sb
      .from('lab_rows')
      .upsert({
        collection: tableName,
        id: String(id),
        group_id: groupId,
        data: merged,
      }, { onConflict: 'collection,id' })
      .select('*')
      .single()
    if (error) throw error
    return flatten(saved)
  },

  async deleteShared(tableName, id) {
    const sb = getSupabaseClient()
    const { error } = await sb
      .from('lab_rows')
      .delete()
      .eq('collection', tableName)
      .eq('id', String(id))
    if (error) throw error
    return true
  },

  async incrementShared(tableName, id, field, by = 1, options = {}) {
    const sb = getSupabaseClient()
    if (tableName === 'labCounters') {
      const groupId = await resolveGroupId(options)
      const { data, error } = await sb.rpc('increment_lab_counter', {
        p_group_id: groupId,
        p_counter_id: String(id),
        p_field: String(field || 'last'),
        p_delta: Number(by) || 1,
      })
      if (error) throw error
      return flatten(data)
    }
    const before = await this.getShared(tableName, id)
    if (!before) return null
    const nextVal = Number(before[field] || 0) + (Number(by) || 0)
    return this.updateShared(tableName, id, { [field]: nextVal })
  },

  async countShared(tableName, filters = {}) {
    const rows = await this.selectAllShared(tableName, filters)
    return rows.length
  },

  async groupByShared(tableName, groupField, options = {}) {
    const all = await fetchCollection(tableName)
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
          const diffToMonday = (d.getDay() + 6) % 7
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
    return groups.slice(offset, offset + limit)
  },

  async searchShared(tableName, query, options = {}) {
    const q = String(query || '').trim().toLowerCase()
    if (!q) return []
    const all = await fetchCollection(tableName)
    const fields = Array.isArray(options.fields) ? options.fields : null
    const hits = all.filter((row) => {
      if (fields) return fields.some((f) => String(getPath(row, f) ?? '').toLowerCase().includes(q))
      return Object.values(row).some((v) => {
        if (v == null) return false
        if (typeof v === 'object') return JSON.stringify(v).toLowerCase().includes(q)
        return String(v).toLowerCase().includes(q)
      })
    })
    const sorted = sortRows(hits, options.order || '-createdAt', true)
    return page(sorted, options)
  },

  async history(tableName, id, options = {}) {
    const sb = getSupabaseClient()
    const limit = Number.isFinite(Number(options.limit)) ? Math.max(1, Math.min(100, Number(options.limit))) : 50
    const { data, error } = await sb
      .from('lab_history')
      .select('*')
      .eq('collection', tableName)
      .eq('row_id', String(id))
      .order('seq', { ascending: false })
      .limit(limit)
    if (error) throw error
    const out = (data || []).map((h) => ({
      seq: h.seq,
      at: h.at,
      op: h.op,
      by: { id: h.actor_id, displayName: h.actor_name },
      changes: h.changes || {},
    }))
    out.next = null
    return out
  },

  async batch(ops) {
    const list = Array.isArray(ops) ? ops : []
    const results = []
    for (const op of list) {
      if (!op || typeof op !== 'object') { results.push(null); continue }
      const action = String(op.action || '').replace(/Shared$/, '')
      if (action === 'insert') results.push(await db.insertShared(op.collection, op.data, op.id, op))
      else if (action === 'update') results.push(await db.updateShared(op.collection, op.id, op.data))
      else if (action === 'increment') results.push(await db.incrementShared(op.collection, op.id, op.field, op.by, op))
      else if (action === 'delete') results.push(await db.deleteShared(op.collection, op.id))
      else if (action === 'upsert') results.push(await db.upsertShared(op.collection, op.data, op.id, op))
      else results.push(null)
    }
    return results
  },

  async setSecret() { return false },
  async checkSecret() { return false },
  async readSecret() { return null },
  async clearSecret() { return false },

  subscribe(tableName, cb) {
    const sb = getSupabaseClient()
    const channel = sb
      .channel(`lab-rows-${tableName}-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'lab_rows', filter: `collection=eq.${tableName}` },
        (payload) => { try { cb(payload) } catch { /* ignore */ } },
      )
      .subscribe()
    return () => { sb.removeChannel(channel) }
  },
}

export default db
