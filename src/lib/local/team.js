// Local team adapter — username/password accounts stored in IndexedDB.
//
// Mirrors the parts of the Whacka team API the app calls:
//   login, currentMember, canManage, openAdmin, listMembers,
//   createMember, setRole, resetPassword, deleteMember, ...
// Invites, pending requests and server-side role powers are intentionally
// no-ops: a single lab does not need them, and the UI we ship only uses the
// local roster.

import { openDB, txDone, reqDone, idbGetAll, idbGet, idbPut, idbDelete } from './idb'
import { LOCAL_GROUP_ID, LOCAL_ROLES, ROLE_LABELS, DEFAULT_ADMIN } from './config'
import { makePassword, verifyPassword, hashPassword } from './passwords'
import { getSessionUser, setSessionUser, clearSession } from './session-store'
import { auth } from './auth'
import { ensureSeeded } from './seed'

function nowIso() { return new Date().toISOString() }

function publicUser(u) {
  if (!u) return null
  return {
    id: u.id,
    userId: u.id,
    handle: u.handle,
    displayName: u.displayName || u.handle,
    role: u.role,
    isOwner: !!u.isOwner,
    active: u.active !== false,
    mustChangePassword: !!u.mustChangePassword,
    createdAt: u.createdAt || null,
  }
}

async function allUsers() {
  return idbGetAll('users')
}

async function findUser(id) {
  return idbGet('users', id)
}

async function findByHandle(handle) {
  const h = String(handle || '').trim().toLowerCase()
  if (!h) return null
  const users = await allUsers()
  return users.find((u) => String(u.handle || '').toLowerCase() === h) || null
}

async function saveUser(user) {
  await idbPut('users', { ...user, updatedAt: nowIso() })
  return user
}

function requireManager() {
  const user = getSessionUser()
  if (!user) throw new Error('سجّل الدخول أولاً')
  if (user.role !== 'admin' && !user.isOwner) throw new Error('هذه العملية تحتاج صلاحية مدير النظام')
  return user
}

async function assertHandleFree(handle, exceptId) {
  const existing = await findByHandle(handle)
  if (existing && existing.id !== exceptId) throw new Error('اسم المستخدم مستخدم بالفعل')
}

export const team = {
  // ── session ─────────────────────────────────────────────────────────────
  async login({ handle, password } = {}) {
    await ensureSeeded()
    const user = await findByHandle(handle)
    if (!user || user.active === false) throw new Error('اسم المستخدم غير موجود أو الحساب موقوف')
    const ok = await verifyPassword(String(password || ''), user.salt, user.passwordHash)
    if (!ok) throw new Error('كلمة المرور غير صحيحة')
    const snapshot = publicUser(user)
    setSessionUser(snapshot)
    return { user: snapshot, role: snapshot.role, owner: !!snapshot.isOwner }
  },

  async currentMember() {
    await ensureSeeded()
    const session = getSessionUser()
    if (!session) return null
    const user = await findUser(session.id)
    if (!user || user.active === false) return null
    return publicUser(user)
  },

  async canManage() {
    const member = await this.currentMember()
    return !!member && (member.role === 'admin' || member.isOwner)
  },

  groupId() {
    return LOCAL_GROUP_ID
  },

  config() {
    return {
      selfSignup: false,
      lists: false,
      loginConfig: { pin: false, memberPicker: false, loginName: 'username' },
      signup: null,
    }
  },

  async loginRoster() {
    return { members: [] }
  },

  async inviteInfo() { return null },

  async needsSetup() {
    await ensureSeeded()
    const users = await allUsers()
    if (users.length !== 1) return false
    const only = users[0]
    if (!only || only.role !== 'admin' || only.handle !== DEFAULT_ADMIN.handle) return false
    if (!only.mustChangePassword) return false
    return verifyPassword(DEFAULT_ADMIN.password, only.salt, only.passwordHash)
  },

  // ── roster (used by the local TeamAdmin) ────────────────────────────────
  async listMembers() {
    requireManager()
    const users = await allUsers()
    return users
      .slice()
      .sort((a, b) => {
        if (!!b.isOwner !== !!a.isOwner) return b.isOwner ? 1 : -1
        if (a.role !== b.role) return String(a.role).localeCompare(String(b.role))
        return String(a.handle).localeCompare(String(b.handle))
      })
      .map(publicUser)
  },

  async createMember({ handle, password, displayName, role } = {}) {
    requireManager()
    const h = String(handle || '').trim()
    const p = String(password || '').trim()
    if (!h) throw new Error('اسم المستخدم مطلوب')
    if (p.length < 6) throw new Error('كلمة المرور يجب أن تكون 6 أحرف على الأقل')
    if (!LOCAL_ROLES.includes(role)) throw new Error('الدور غير صحيح')
    await assertHandleFree(h)
    const { salt, passwordHash } = await makePassword(p)
    const user = {
      id: 'u-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
      handle: h,
      displayName: String(displayName || '').trim() || h,
      role,
      isOwner: false,
      active: true,
      salt,
      passwordHash,
      mustChangePassword: false,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }
    await saveUser(user)
    return publicUser(user)
  },

  async setRole(id, role) {
    requireManager()
    if (!LOCAL_ROLES.includes(role)) throw new Error('الدور غير صحيح')
    const user = await findUser(id)
    if (!user) throw new Error('المستخدم غير موجود')
    if (user.isOwner && role !== 'admin') throw new Error('لا يمكن تغيير دور مالك النظام')
    user.role = role
    await saveUser(user)
    if (getSessionUser()?.id === id) setSessionUser(publicUser(user))
    return publicUser(user)
  },

  async updateMember(id, patch = {}) {
    requireManager()
    const user = await findUser(id)
    if (!user) throw new Error('المستخدم غير موجود')
    if (patch.displayName !== undefined) user.displayName = String(patch.displayName || '').trim() || user.handle
    if (patch.role !== undefined) {
      if (!LOCAL_ROLES.includes(patch.role)) throw new Error('الدور غير صحيح')
      if (user.isOwner && patch.role !== 'admin') throw new Error('لا يمكن تغيير دور مالك النظام')
      user.role = patch.role
    }
    if (patch.active !== undefined) {
      if (user.isOwner && !patch.active) throw new Error('لا يمكن إيقاف حساب مالك النظام')
      user.active = !!patch.active
    }
    await saveUser(user)
    if (getSessionUser()?.id === id) {
      if (user.active === false) clearSession()
      else setSessionUser(publicUser(user))
    }
    return publicUser(user)
  },

  async resetPassword(id, password) {
    requireManager()
    const user = await findUser(id)
    if (!user) throw new Error('المستخدم غير موجود')
    const p = String(password || '').trim()
    if (p.length < 6) throw new Error('كلمة المرور يجب أن تكون 6 أحرف على الأقل')
    const { salt, passwordHash } = await makePassword(p)
    user.salt = salt
    user.passwordHash = passwordHash
    user.mustChangePassword = false
    await saveUser(user)
    return true
  },

  async changePassword(currentPassword, newPassword) {
    const session = getSessionUser()
    if (!session) throw new Error('سجّل الدخول أولاً')
    const user = await findUser(session.id)
    if (!user) throw new Error('المستخدم غير موجود')
    const ok = await verifyPassword(String(currentPassword || ''), user.salt, user.passwordHash)
    if (!ok) throw new Error('كلمة المرور الحالية غير صحيحة')
    const p = String(newPassword || '').trim()
    if (p.length < 6) throw new Error('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل')
    const { salt, passwordHash } = await makePassword(p)
    user.salt = salt
    user.passwordHash = passwordHash
    user.mustChangePassword = false
    await saveUser(user)
    setSessionUser(publicUser(user))
    return true
  },

  async deleteMember(id) {
    requireManager()
    const user = await findUser(id)
    if (!user) return false
    if (user.isOwner) throw new Error('لا يمكن حذف حساب مالك النظام')
    const users = await allUsers()
    const admins = users.filter((u) => u.role === 'admin' && u.active !== false && u.id !== id)
    if (user.role === 'admin' && admins.length === 0) throw new Error('يجب أن يبقى مدير نظام واحد على الأقل')
    await idbDelete('users', id)
    if (getSessionUser()?.id === id) clearSession()
    return true
  },

  async enableMember(id) { return this.updateMember(id, { active: true }) },
  async disableMember(id) { return this.updateMember(id, { active: false }) },

  async listPending() { return [] },
  async listPendingUsers() { return [] },
  async listMembersPage() {
    const members = await this.listMembers()
    return { members, next: null }
  },
  async listInvitesPage() { return { invites: [], next: null } },
  async seatUsage() { return { used: (await allUsers()).length, total: null } },
  async getRolePowers() { return { adminRoles: ['admin'], powers: {} } },
  async getUsersPowers() { return {} },
  async setRolePowers() { return true },
  async setUsersPowers() { return true },
  async setSelfSignup() { return false },
  async setLoginConfig() { return this.config().loginConfig },
  async setSignup() { return null },
  async syncRoles() { return true },
  async bulkCreateMembers() { throw new Error('الاستيراد الجماعي غير متاح في النسخة المحلية') },
  async createInvite() { throw new Error('الدعوات غير متاحة في النسخة المحلية') },
  async revokeInvite() { return true },
  async approveMember() { throw new Error('طلبات الانضمام غير متاحة في النسخة المحلية') },
  async rejectMember() { return true },
  async rejectAllPending() { return true },
  async moveToList() { return true },
  async requestAccess() { throw new Error('طلب الانضمام غير متاح — اطلب من مدير النظام إنشاء حسابك') },
  async signUp() { throw new Error('التسجيل الذاتي غير متاح في النسخة المحلية') },
  async acceptInvite() { throw new Error('الدعوات غير متاحة في النسخة المحلية') },

  async signIn(options) {
    const { openTeamLogin } = await import('../../components/TeamLogin')
    return openTeamLogin(options)
  },

  async openAdmin(options = {}) {
    const { openTeamAdmin } = await import('../../components/TeamAdmin')
    return openTeamAdmin(options)
  },
}

export { ROLE_LABELS, LOCAL_ROLES }
export default team
