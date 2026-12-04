// Mode-switching auth adapter: Supabase when VITE_DATA_MODE=supabase, else Local auth.
import { isSupabaseMode } from './supabase/client'
import { auth as localAuth, adoptSession as localAdoptSession } from './local/auth'
import { auth as supabaseAuth, adoptSession as supabaseAdoptSession } from './supabase/auth'

const useSupabase = isSupabaseMode()

export const auth = useSupabase ? supabaseAuth : localAuth
export const adoptSession = useSupabase ? supabaseAdoptSession : localAdoptSession
export default auth
