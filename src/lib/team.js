// Mode-switching team adapter: Supabase when VITE_DATA_MODE=supabase, else Local team.
import { isSupabaseMode } from './supabase/client'
import { team as localTeam } from './local/team'
import { team as supabaseTeam } from './supabase/team'

export const team = isSupabaseMode() ? supabaseTeam : localTeam
export default team
