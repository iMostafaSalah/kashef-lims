// Full local backup: every collection in IndexedDB, in one JSON file.
//
// Accounts/passwords are intentionally NOT exported. Restoring on a fresh
// device creates the default admin again (admin/admin123); the owner then
// recreates team members. This keeps the backup safe to share with a lab.

import { openDB, txDone, reqDone, notifyChange } from './idb'

export const BACKUP_FORMAT = 'kashef-local-backup'
export const BACKUP_VERSION = 1

export async function exportAllData() {
  const db = await openDB()
  const tx = db.transaction('rows', 'readonly')
  const all = await reqDone(tx.objectStore('rows').getAll())
  const collections = {}
  for (const rec of all) {
    const { _collection, ...row } = rec
    if (!_collection) continue
    if (!collections[_collection]) collections[_collection] = []
    collections[_collection].push(row)
  }
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    app: 'كَاشِف',
    exportedAt: new Date().toISOString(),
    collections,
  }
}

export async function importAllData(payload, { replace = false } = {}) {
  if (!payload || payload.format !== BACKUP_FORMAT || !payload.collections || typeof payload.collections !== 'object') {
    throw new Error('ملف النسخة الاحتياطية غير صالح')
  }
  const db = await openDB()
  const tx = db.transaction('rows', 'readwrite')
  const store = tx.objectStore('rows')
  if (replace) store.clear()
  let count = 0
  const touched = new Set()
  for (const [collection, rows] of Object.entries(payload.collections)) {
    if (!Array.isArray(rows)) continue
    for (const row of rows) {
      if (!row || row.id === undefined || row.id === null) continue
      store.put({ ...row, _collection: collection })
      count += 1
      touched.add(collection)
    }
  }
  await txDone(tx)
  for (const c of touched) notifyChange(c, null)
  return { count, collections: touched.size }
}
