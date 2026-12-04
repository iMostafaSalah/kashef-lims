// Mode-switching database adapter: Supabase when VITE_DATA_MODE=supabase, else Local IndexedDB.
import { isSupabaseMode } from './supabase/client'
import { db as localDb } from './local/db'
import { db as supabaseDb } from './supabase/db'

export const db = isSupabaseMode() ? supabaseDb : localDb
export default db
