// Local-first configuration for the Kashef desktop/lab build.
// Everything here is deliberately plain data so Phase 2 can swap the adapter
// (Supabase / on-premise) without touching pages.

export const LOCAL_GROUP_ID = 'kashef-local-lab'

// First-run owner account. The login screen shows a hint while this password
// is still unchanged; the owner can change it from «إدارة الفريق».
export const DEFAULT_ADMIN = {
  handle: 'admin',
  password: 'admin123',
  displayName: 'مدير النظام',
  role: 'admin',
}

export const LOCAL_ROLES = ['admin', 'chemist', 'data_entry', 'viewer']

export const ROLE_LABELS = {
  admin: 'مدير النظام',
  chemist: 'كيميائي مراجع',
  data_entry: 'مدخل بيانات',
  viewer: 'مشاهدة فقط',
}
