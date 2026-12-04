// Singleton Supabase client + mode detection for Phase 2 cloud mode.
import { createClient } from '@supabase/supabase-js'

export function isSupabaseMode() {
  return (import.meta.env.VITE_DATA_MODE || 'local') === 'supabase'
}

let _client = null

export function getSupabaseClient() {
  if (_client) return _client
  const url = import.meta.env.VITE_SUPABASE_URL || ''
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY || ''
  if (!url || !key) {
    const err = new Error(
      'إعدادات Supabase غير مكتملة: تأكد من ضبط VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY عند تفعيل VITE_DATA_MODE=supabase',
    )
    err.say = err.message
    throw err
  }
  _client = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })
  return _client
}

export default getSupabaseClient
