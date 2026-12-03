// Tiny IndexedDB wrapper for the local-first Kashef build.
//
// Stores
//   rows     keyPath ['_collection', 'id']  index by_collection
//   users    keyPath 'id'                   index by_handle (unique)
//   meta     keyPath 'key'
//   history  keyPath 'seq' autoIncrement    index by_row ['_collection', 'rowId']
//   blobs    keyPath 'key'
//
// The adapter is intentionally small: the lab dataset is thousands of rows,
// not millions. Reads load one collection and filter/sort in memory, which
// keeps the same query grammar as the Whacka SDK while staying fully offline.

export const DB_NAME = 'kashef-local'
export const DB_VERSION = 1

let _dbPromise = null

export function openDB() {
  if (_dbPromise) return _dbPromise
  _dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB غير متاح في هذا المتصفح'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('rows')) {
        const rows = db.createObjectStore('rows', { keyPath: ['_collection', 'id'] })
        rows.createIndex('by_collection', '_collection', { unique: false })
      }
      if (!db.objectStoreNames.contains('users')) {
        const users = db.createObjectStore('users', { keyPath: 'id' })
        users.createIndex('by_handle', 'handle', { unique: true })
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' })
      }
      if (!db.objectStoreNames.contains('history')) {
        const h = db.createObjectStore('history', { keyPath: 'seq', autoIncrement: true })
        h.createIndex('by_row', ['_collection', 'rowId'], { unique: false })
      }
      if (!db.objectStoreNames.contains('blobs')) {
        db.createObjectStore('blobs', { keyPath: 'key' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(new Error('قاعدة البيانات المحلية مفتوحة في نافذة أخرى — أغلق التبويبات الأخرى'))
  })
  return _dbPromise
}

export function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error || new Error('تم إلغاء العملية'))
  })
}

export function reqDone(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function idbGet(store, key) {
  const db = await openDB()
  const tx = db.transaction(store, 'readonly')
  return reqDone(tx.objectStore(store).get(key))
}

export async function idbGetAll(store) {
  const db = await openDB()
  const tx = db.transaction(store, 'readonly')
  return reqDone(tx.objectStore(store).getAll())
}

export async function idbPut(store, value) {
  const db = await openDB()
  const tx = db.transaction(store, 'readwrite')
  tx.objectStore(store).put(value)
  await txDone(tx)
  return value
}

export async function idbDelete(store, key) {
  const db = await openDB()
  const tx = db.transaction(store, 'readwrite')
  tx.objectStore(store).delete(key)
  await txDone(tx)
}

export async function idbCount(store) {
  const db = await openDB()
  const tx = db.transaction(store, 'readonly')
  return reqDone(tx.objectStore(store).count())
}

export async function idbGetByIndex(store, index, query) {
  const db = await openDB()
  const tx = db.transaction(store, 'readonly')
  return reqDone(tx.objectStore(store).index(index).getAll(query))
}

export async function rowsFor(collection) {
  const rows = await idbGetByIndex('rows', 'by_collection', collection)
  return rows.map(({ _collection, ...row }) => row)
}

// ── Change bus (same tab) + BroadcastChannel (other tabs) ──────────────────
const listeners = new Set()
let channel = null
try {
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel('kashef-local-changes')
    channel.onmessage = (ev) => {
      if (ev?.data?.collection) emitLocal(ev.data.collection, ev.data.id)
    }
  }
} catch { /* not supported */ }

function emitLocal(collection, id) {
  for (const fn of Array.from(listeners)) {
    try { fn({ collection, id }) } catch { /* ignore */ }
  }
}

export function subscribeLocal(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function notifyChange(collection, id) {
  emitLocal(collection, id)
  try { channel?.postMessage({ collection, id }) } catch { /* ignore */ }
}
