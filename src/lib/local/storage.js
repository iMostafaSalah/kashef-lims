// Local file storage.
//
// Files become data URLs so they survive a reload and export with the JSON
// backup. That is deliberate for Phase 1 (small lab, no server); Phase 2 can
// swap this for Supabase Storage / an on-premise bucket by keeping upload().

function toDataUrl(file) {
  if (typeof file === 'string') return Promise.resolve(file)
  if (file && typeof file.url === 'string' && !(file instanceof Blob)) return Promise.resolve(file.url)
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error || new Error('تعذّر قراءة الملف'))
    reader.readAsDataURL(file)
  })
}

export const storage = {
  async upload(file, name, options = {}) {
    const url = await toDataUrl(file)
    const resolvedName = name || file?.name || 'file'
    return {
      url,
      name: resolvedName,
      path: resolvedName,
      size: file?.size ?? null,
      type: file?.type || null,
      private: !!options?.private,
    }
  },

  async remove() { return true },

  async getItem(key, fallback = null) {
    try {
      const raw = localStorage.getItem(`kashef.local.kv.${key}`)
      return raw == null ? fallback : JSON.parse(raw)
    } catch { return fallback }
  },

  async setItem(key, value) {
    try { localStorage.setItem(`kashef.local.kv.${key}`, JSON.stringify(value)); return true }
    catch { return false }
  },

  async removeItem(key) {
    try { localStorage.removeItem(`kashef.local.kv.${key}`); return true }
    catch { return false }
  },
}

export default storage
