// Local auth adapter — same surface the pages already use.
//
// There is no server in Phase 1: the signed-in user is a snapshot in
// localStorage, written by team.login(). IndexedDB is readable by anyone with
// the device, so this gates the workflow, not the data. Phase 2 replaces this
// module with a Supabase/session adapter.

import {
  getSessionUser, setSessionUser, clearSession, subscribeAuth,
} from './session-store'

export const auth = {
  getCurrentUser() {
    const user = getSessionUser()
    if (!user) return null
    return {
      id: user.id,
      email: user.handle || null,
      handle: user.handle || null,
      displayName: user.displayName || user.handle || 'مستخدم',
      role: user.role || null,
      isOwner: !!user.isOwner,
    }
  },

  isAuthenticated() {
    return !!getSessionUser()
  },

  isAppOwner() {
    return !!getSessionUser()?.isOwner
  },

  // Kept for API parity. Local sign-in goes through team.login().
  async signIn() {
    const user = getSessionUser()
    if (!user) throw new Error('سجّل الدخول باسم المستخدم وكلمة المرور')
    return this.getCurrentUser()
  },

  signOut() {
    clearSession()
  },

  onAuthChange(fn) {
    return subscribeAuth(fn)
  },

  // Used by the local team adapter after a successful password check.
  _setSession(user) {
    setSessionUser(user)
  },
}

export function adoptSession(user) {
  if (user) setSessionUser(user)
}

export default auth
