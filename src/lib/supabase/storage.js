// Supabase Storage adapter — private `lab-documents` bucket under `${groupId}/${path}`.
import { getSupabaseClient } from './client'
import { team } from './team'

const BUCKET = 'lab-documents'
const SIGNED_URL_TTL = 60 * 60 // 1 hour

export const storage = {
  async upload(file, name, options = {}) {
    const sb = getSupabaseClient()
    const groupId = options?.groupId || (await team.groupId())
    if (!groupId) throw new Error('لم يتم تحديد مجموعة المعمل')
    const rawName = name || file?.name || `file-${Date.now()}`
    const safeName = String(rawName).replace(/^\/+/, '')
    const objectPath = `${groupId}/${Date.now()}-${safeName}`

    const { error } = await sb.storage.from(BUCKET).upload(objectPath, file, {
      upsert: true,
      contentType: file?.type || undefined,
    })
    if (error) throw error

    const { data: signed, error: signErr } = await sb.storage
      .from(BUCKET)
      .createSignedUrl(objectPath, SIGNED_URL_TTL)
    if (signErr) throw signErr

    return {
      bucket: BUCKET,
      url: signed?.signedUrl || '',
      name: safeName,
      path: objectPath,
      size: file?.size ?? null,
      type: file?.type || null,
      private: true,
    }
  },

  async getSignedUrl(path, expiresIn = SIGNED_URL_TTL) {
    const sb = getSupabaseClient()
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, expiresIn)
    if (error) throw error
    return data?.signedUrl || ''
  },

  async remove(path) {
    if (!path) return true
    const sb = getSupabaseClient()
    const { error } = await sb.storage.from(BUCKET).remove([path])
    if (error) throw error
    return true
  },

  async getItem(key, fallback = null) {
    try {
      const raw = localStorage.getItem(`kashef.supabase.kv.${key}`)
      return raw == null ? fallback : JSON.parse(raw)
    } catch { return fallback }
  },

  async setItem(key, value) {
    try { localStorage.setItem(`kashef.supabase.kv.${key}`, JSON.stringify(value)); return true }
    catch { return false }
  },

  async removeItem(key) {
    try { localStorage.removeItem(`kashef.supabase.kv.${key}`); return true }
    catch { return false }
  },
}

export default storage
