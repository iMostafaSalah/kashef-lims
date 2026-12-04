// Supabase Auth adapter — mirrors src/lib/local/auth.js surface.
import { getSupabaseClient, isSupabaseMode } from './client'

let _cachedUser = null
let _initialized = false
const _listeners = new Set()

function mapUser(sbUser) {
  if (!sbUser) return null
  const meta = sbUser.user_metadata || {}
  return {
    id: sbUser.id,
    email: sbUser.email || null,
    handle: meta.handle || sbUser.email || null,
    displayName: meta.displayName || meta.display_name || sbUser.email || 'مستخدم',
    role: meta.role || null,
    isOwner: !!meta.isOwner,
  }
}

function emit(user) {
  for (const fn of Array.from(_listeners)) {
    try { fn(user) } catch { /* ignore */ }
  }
}

function ensureInit() {
  if (_initialized || !isSupabaseMode()) return
  _initialized = true
  try {
    const sb = getSupabaseClient()
    sb.auth.getSession().then(({ data }) => {
      _cachedUser = mapUser(data?.session?.user || null)
      emit(_cachedUser)
    }).catch(() => {})
    sb.auth.onAuthStateChange((_event, session) => {
      _cachedUser = mapUser(session?.user || null)
      emit(_cachedUser)
    })
  } catch { /* config error surfaces on explicit signIn */ }
}

ensureInit()

export const auth = {
  getCurrentUser() {
    ensureInit()
    return _cachedUser
  },

  isAuthenticated() {
    return !!this.getCurrentUser()
  },

  isAppOwner() {
    const u = this.getCurrentUser()
    return !!(u?.isOwner || u?.role === 'admin')
  },

  async getSession() {
    const sb = getSupabaseClient()
    const { data, error } = await sb.auth.getSession()
    if (error) throw error
    _cachedUser = mapUser(data?.session?.user || null)
    return data?.session || null
  },

  async signIn({ email, password } = {}) {
    const sb = getSupabaseClient()
    const { data, error } = await sb.auth.signInWithPassword({
      email: String(email || '').trim(),
      password: String(password || ''),
    })
    if (error) {
      const err = new Error(error.message || 'تعذّر تسجيل الدخول')
      err.say = 'بيانات الدخول غير صحيحة'
      throw err
    }
    _cachedUser = mapUser(data?.user || null)
    emit(_cachedUser)
    return _cachedUser
  },

  async signOut() {
    const sb = getSupabaseClient()
    await sb.auth.signOut()
    _cachedUser = null
    emit(null)
  },

  onAuthChange(fn) {
    ensureInit()
    _listeners.add(fn)
    return () => _listeners.delete(fn)
  },

  _setSession(user) {
    _cachedUser = user || null
    emit(_cachedUser)
  },
}

export function adoptSession(user) {
  if (user) {
    _cachedUser = user
    emit(_cachedUser)
  }
}

export default auth
