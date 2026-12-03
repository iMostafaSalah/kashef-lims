// First-run seeding from the Whacka export.
//
// The export files live in src/seed/ and are bundled, so the very first open
// works with no network at all. Rows keep their original ids and timestamps so
// report numbers, ordering and references stay consistent.
//
// The seed runs once (meta.seeded). A missing admin account is repaired on
// every boot so the lab can never be locked out by deleting the last admin.

import substances from '../../seed/substances.json'
import labCases from '../../seed/labCases.json'
import labResults from '../../seed/labResults.json'
import labComments from '../../seed/labComments.json'
import labConfig from '../../seed/labConfig.json'
import labCounters from '../../seed/labCounters.json'
import labReports from '../../seed/labReports.json'
import payments from '../../seed/payments.json'
import resultAudit from '../../seed/resultAudit.json'
import intakeBatches from '../../seed/intakeBatches.json'

import { openDB, txDone, idbGet, idbPut, idbCount } from './idb'
import { DEFAULT_ADMIN } from './config'
import { makePassword } from './passwords'

const SEED_VERSION = 1

const COLLECTIONS = {
  substances,
  labCases,
  labResults,
  labComments,
  labConfig,
  labCounters,
  labReports,
  payments,
  resultAudit,
  intakeBatches,
}

// Export rows are { id, createdAt, updatedAt, visibility, groupId, data:{...} }.
// The app sees the flattened row the Whacka SDK returns.
function flatten(collection, item) {
  const data = item?.data && typeof item.data === 'object' ? item.data : {}
  const row = { ...data, id: item.id }
  if (item.createdAt) row.createdAt = item.createdAt
  if (item.updatedAt) row.updatedAt = item.updatedAt
  row._collection = collection
  return row
}

async function seedCollections() {
  const db = await openDB()
  const tx = db.transaction(['rows', 'meta'], 'readwrite')
  const rows = tx.objectStore('rows')
  const meta = tx.objectStore('meta')
  for (const [collection, items] of Object.entries(COLLECTIONS)) {
    for (const item of items || []) {
      if (!item || item.id === undefined || item.id === null) continue
      rows.put(flatten(collection, item))
    }
  }
  meta.put({ key: 'seeded', value: true, version: SEED_VERSION, at: new Date().toISOString() })
  await txDone(tx)
}

async function ensureAdmin() {
  const count = await idbCount('users')
  if (count > 0) {
    const users = await new Promise(async (resolve, reject) => {
      try {
        const db = await openDB()
        const tx = db.transaction('users', 'readonly')
        const req = tx.objectStore('users').getAll()
        req.onsuccess = () => resolve(req.result || [])
        req.onerror = () => reject(req.error)
      } catch (e) { reject(e) }
    })
    if (users.some((u) => u.role === 'admin' && u.active !== false)) return
  }
  const { salt, passwordHash } = await makePassword(DEFAULT_ADMIN.password)
  const now = new Date().toISOString()
  await idbPut('users', {
    id: 'local-admin',
    handle: DEFAULT_ADMIN.handle,
    displayName: DEFAULT_ADMIN.displayName,
    role: DEFAULT_ADMIN.role,
    isOwner: true,
    active: true,
    salt,
    passwordHash,
    mustChangePassword: true,
    createdAt: now,
    updatedAt: now,
  })
}

export async function ensureSeeded() {
  const seeded = await idbGet('meta', 'seeded')
  if (!seeded) await seedCollections()
  await ensureAdmin()
}
