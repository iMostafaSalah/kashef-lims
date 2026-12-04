// Mode-switching live-query hooks: Supabase Realtime when VITE_DATA_MODE=supabase, else Local IndexedDB.
import { isSupabaseMode } from './supabase/client'
import { useLive as localUseLive, useLiveShared as localUseLiveShared } from './local/useLive'
import { useLive as supabaseUseLive, useLiveShared as supabaseUseLiveShared } from './supabase/useLive'

const useSupabase = isSupabaseMode()

export const useLive = useSupabase ? supabaseUseLive : localUseLive
export const useLiveShared = useSupabase ? supabaseUseLiveShared : localUseLiveShared
export default useLiveShared
