// Supabase Realtime live query hook — mirrors src/lib/local/useLive.js.
import { useEffect, useRef, useState } from 'react'
import { getSupabaseClient } from './client'
import { db } from './db'

function useCollection(table, options = {}) {
  const [state, setState] = useState({ data: [], loading: true, error: null })
  const optionsRef = useRef(options)
  optionsRef.current = options
  const deps = JSON.stringify({
    filters: options.filters || null,
    order: options.order || null,
    limit: options.limit ?? null,
    offset: options.offset ?? null,
  })

  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const opts = optionsRef.current || {}
        const rows = await db.selectShared(table, opts.filters || {}, {
          order: opts.order,
          limit: opts.limit,
          offset: opts.offset,
        })
        if (alive) setState({ data: rows, loading: false, error: null })
      } catch (e) {
        if (alive) setState({ data: [], loading: false, error: e })
      }
    }
    load()

    const sb = getSupabaseClient()
    const channel = sb
      .channel(`live-${table}-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'lab_rows', filter: `collection=eq.${table}` },
        () => { if (alive) load() },
      )
      .subscribe()

    return () => {
      alive = false
      sb.removeChannel(channel)
    }
  }, [table, deps])

  return state
}

export function useLiveShared(table, options = {}) {
  return useCollection(table, options)
}

export function useLive(table, options = {}) {
  return useCollection(table, options)
}

export default useLiveShared
