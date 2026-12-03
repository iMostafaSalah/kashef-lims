// Password hashing for the local-first build.
// SHA-256 + a per-user random salt. This is local UI gating, not a server
// security boundary; Phase 2 replaces it with Supabase Auth / server sessions.

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function randomSalt() {
  try {
    const bytes = new Uint8Array(16)
    crypto.getRandomValues(bytes)
    return toHex(bytes)
  } catch {
    return Math.random().toString(36).slice(2) + Date.now().toString(36)
  }
}

export async function hashPassword(password, salt) {
  const text = `${salt}:${password}`
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    return toHex(digest)
  }
  // Fallback for non-secure contexts (rare); still salted, still not plain.
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16)
}

export async function makePassword(password) {
  const salt = randomSalt()
  return { salt, passwordHash: await hashPassword(password, salt) }
}

export async function verifyPassword(password, salt, passwordHash) {
  if (!salt || !passwordHash) return false
  const got = await hashPassword(password, salt)
  return got === passwordHash
}
