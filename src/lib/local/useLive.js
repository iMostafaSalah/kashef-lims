// Live queries against the local database.
//
// The shape matches the old Whacka hook: { data, loading, error }. It reloads
// whenever the collection changes (same tab via the idb bus, other tabs via
// BroadcastChannel), so a page never needs to poll.

import { useEffect, useRef, useState } from 'react'
import { db } from './db'
import { subscribeLocal } from './idb'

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
    const unsub = subscribeLocal(({ collection }) => {
      if (!collection || collection === table) load()
    })
    return () => { alive = false; unsub() }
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
