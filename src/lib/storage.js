// Mode-switching storage adapter: Supabase when VITE_DATA_MODE=supabase, else Local storage.
import { isSupabaseMode } from './supabase/client'
import { storage as localStorageAdapter } from './local/storage'
import { storage as supabaseStorageAdapter } from './supabase/storage'

export const storage = isSupabaseMode() ? supabaseStorageAdapter : localStorageAdapter
export default storage
