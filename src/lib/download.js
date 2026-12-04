/**
 * Local-first download helper — save blobs, data URLs, or local file refs
 * directly in the browser without any external server calls.
 */

const isIOS = () =>
  typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

function normalizeFilename(target, filename) {
  let name = filename || target?.filename || target?.name || 'download'
  if (target?.ext === 'csv' && /\.xlsx$/i.test(name)) {
    name = name.replace(/\.xlsx$/i, '.csv')
  }
  return name
}

async function toBlob(target) {
  if (target instanceof Blob) return target
  if (target && target.blob instanceof Blob) return target.blob
  const url = typeof target === 'string' ? target : target?.url
  if (typeof url === 'string' && url) {
    const res = await fetch(url)
    if (!res.ok) throw new Error('تعذّر تجهيز الملف للتنزيل')
    return res.blob()
  }
  if (typeof target?.text === 'string') {
    return new Blob([target.text], { type: target.mimeType || 'text/plain;charset=utf-8' })
  }
  throw new Error('لا يوجد ملف صالح للتنزيل')
}

export const download = {
  /**
   * Save a Blob, data:/blob: URL, or local file ref to the user's device.
   *
   * @param {string|Blob|{blob?:Blob, url?:string, text?:string, filename?:string, printed?:boolean, ext?:string}} target
   * @param {string} [filename]
   * @returns {Promise<{ ok: boolean, method: string }>}
   */
  async saveFile(target, filename = 'download') {
    if (!target) {
      const err = new Error('لا يوجد ملف للتنزيل')
      err.say = err.message
      throw err
    }
    if (target.printed) {
      return { ok: true, method: 'print' }
    }

    const resolvedName = normalizeFilename(target, filename)
    const blob = await toBlob(target)

    if (isIOS() && typeof navigator !== 'undefined' && typeof navigator.canShare === 'function') {
      try {
        const file = new File([blob], resolvedName, { type: blob.type || 'application/octet-stream' })
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file] })
          return { ok: true, method: 'share' }
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return { ok: false, method: 'share' }
      }
    }

    const blobUrl = URL.createObjectURL(blob)
    try {
      const a = document.createElement('a')
      a.href = blobUrl
      a.download = resolvedName
      a.rel = 'noopener'
      document.body.appendChild(a)
      a.click()
      a.remove()
      return { ok: true, method: 'anchor' }
    } finally {
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000)
    }
  },

  async saveImage(url, filename = 'image.png') {
    return this.saveFile(url, filename)
  },

  async androidApp() {
    return null
  },
}

export default download
