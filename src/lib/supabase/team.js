// Supabase Team adapter — queries and manages public.lab_members.
import { getSupabaseClient } from './client'
import { auth } from './auth'

export const LOCAL_ROLES = ['admin', 'chemist', 'data_entry', 'viewer']

export const ROLE_LABELS = {
  admin: 'مدير النظام',
  chemist: 'كيميائي مراجع',
  data_entry: 'مدخل بيانات',
  viewer: 'مشاهدة فقط',
}

let _cachedMember = null

function mapMember(row) {
  if (!row) return null
  return {
    id: row.user_id,
    userId: row.user_id,
    groupId: row.group_id,
    handle: row.display_name || row.user_id,
    displayName: row.display_name || 'مستخدم',
    role: row.role,
    isOwner: row.role === 'admin',
    active: row.active !== false,
    createdAt: row.created_at || null,
  }
}

export const team = {
  async login({ handle, password } = {}) {
    const user = await auth.signIn({ email: handle, password })
    const member = await this.currentMember()
    return {
      user: member || user,
      role: member?.role || null,
      owner: member?.role === 'admin',
    }
  },

  async currentMember() {
    const sb = getSupabaseClient()
    const { data: authData } = await sb.auth.getUser()
    const uid = authData?.user?.id
    if (!uid) {
      _cachedMember = null
      return null
    }
    const { data, error } = await sb
      .from('lab_members')
      .select('*')
      .eq('user_id', uid)
      .eq('active', true)
      .maybeSingle()
    if (error) throw error
    _cachedMember = mapMember(data)
    return _cachedMember
  },

  async canManage() {
    const member = await this.currentMember()
    return !!member && member.role === 'admin'
  },

  async groupId() {
    if (_cachedMember?.groupId) return _cachedMember.groupId
    const member = await this.currentMember()
    return member?.groupId || null
  },

  config() {
    return {
      selfSignup: false,
      lists: false,
      loginConfig: { pin: false, memberPicker: false, loginName: 'email' },
      signup: null,
    }
  },

  async needsSetup() { return false },
  async loginRoster() { return { members: [] } },
  async inviteInfo() { return null },

  async listMembers() {
    const sb = getSupabaseClient()
    const gid = await this.groupId()
    if (!gid) return []
    const { data, error } = await sb
      .from('lab_members')
      .select('*')
      .eq('group_id', gid)
      .order('role', { ascending: true })
    if (error) throw error
    return (data || []).map(mapMember)
  },

  async createMember() {
    const err = new Error('إنشاء حسابات Supabase الجديدة يتم عبر لوحة تحكم Supabase Auth أو Edge Function')
    err.say = err.message
    throw err
  },

  async setRole(id, role) {
    if (!LOCAL_ROLES.includes(role)) throw new Error('الدور غير صحيح')
    return this.updateMember(id, { role })
  },

  async updateMember(id, patch = {}) {
    const sb = getSupabaseClient()
    const update = {}
    if (patch.displayName !== undefined) update.display_name = String(patch.displayName || '').trim()
    if (patch.role !== undefined) update.role = patch.role
    if (patch.active !== undefined) update.active = !!patch.active
    update.updated_at = new Date().toISOString()

    const { data, error } = await sb
      .from('lab_members')
      .update(update)
      .eq('user_id', id)
      .select('*')
      .single()
    if (error) throw error
    return mapMember(data)
  },

  async resetPassword() {
    const err = new Error('إعادة تعيين كلمة المرور تتم عبر بريد الاستعادة في Supabase Auth')
    err.say = err.message
    throw err
  },

  async changePassword(_currentPassword, newPassword) {
    const sb = getSupabaseClient()
    const p = String(newPassword || '').trim()
    if (p.length < 6) throw new Error('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل')
    const { error } = await sb.auth.updateUser({ password: p })
    if (error) throw error
    return true
  },

  async deleteMember(id) {
    const sb = getSupabaseClient()
    const { error } = await sb.from('lab_members').delete().eq('user_id', id)
    if (error) throw error
    return true
  },

  async enableMember(id) { return this.updateMember(id, { active: true }) },
  async disableMember(id) { return this.updateMember(id, { active: false }) },
  async listPending() { return [] },
  async listPendingUsers() { return [] },
  async listMembersPage() { return { members: await this.listMembers(), next: null } },
  async listInvitesPage() { return { invites: [], next: null } },

  async signIn(options) {
    const { openTeamLogin } = await import('../../components/TeamLogin')
    return openTeamLogin(options)
  },

  async openAdmin(options = {}) {
    const { openTeamAdmin } = await import('../../components/TeamAdmin')
    return openTeamAdmin(options)
  },
}

export default team
