// Local session storage — shared by the local auth, team and db adapters.
// Keeping it in its own module avoids import cycles (db ← auth ← team ← db).
//
// The session is a plain user snapshot in localStorage. It is NOT a security
// boundary: IndexedDB is readable by anyone with access to the device. The
// role checks protect the UI and the normal workflow; Phase 2 (Supabase /
// on-premise) replaces this file with a real server session.

const USER_KEY = 'kashef.local.user.v1'
const SESSION_KEY = 'kashef.local.session.v1'

const listeners = new Set()

export function subscribeAuth(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function emit() {
  for (const fn of Array.from(listeners)) {
    try { fn() } catch { /* listener errors must not break sign-in */ }
  }
}

export function getSessionUser() {
  try {
    const raw = localStorage.getItem(USER_KEY)
    if (!raw) return null
    const user = JSON.parse(raw)
    if (!user || !user.id) return null
    if (localStorage.getItem(SESSION_KEY) !== user.id) return null
    return user
  } catch {
    return null
  }
}

export function setSessionUser(user) {
  try {
    if (!user) {
      localStorage.removeItem(USER_KEY)
      localStorage.removeItem(SESSION_KEY)
    } else {
      localStorage.setItem(USER_KEY, JSON.stringify(user))
      localStorage.setItem(SESSION_KEY, user.id)
    }
  } catch { /* private mode */ }
  emit()
}

export function clearSession() {
  try {
    localStorage.removeItem(USER_KEY)
    localStorage.removeItem(SESSION_KEY)
  } catch { /* ignore */ }
  emit()
}

// Shape the platform's history entries expect: { via, id?, self?, device? }.
export function currentActor() {
  const user = getSessionUser()
  if (!user) return { via: 'app', device: true }
  return { via: 'app', id: user.id, self: !!user.isOwner }
}
