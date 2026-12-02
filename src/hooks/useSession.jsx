import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { auth } from '../lib/auth'
import { team } from '../lib/team'
import { getGroupId, resetGroupCache } from '../data'

const SessionCtx = createContext(null)

export function SessionProvider({ children }) {
  const [state, setState] = useState({
    ready: false,
    user: null,
    member: null,
    groupId: null,
    canManage: false,
    error: null,
  })
  const bootId = useRef(0)

  useEffect(() => {
    let alive = true
    async function boot() {
      const my = ++bootId.current
      const user = auth.getCurrentUser()
      if (!user) {
        if (alive) setState({ ready: true, user: null, member: null, groupId: null, canManage: false, error: null })
        return
      }
      try {
        const groupId = await getGroupId()
        const member = await team.currentMember().catch(() => null)
        const canManage = await team.canManage().catch(() => false)
        if (!alive || my !== bootId.current) return
        setState({ ready: true, user, member, groupId, canManage, error: null })
      } catch (e) {
        if (!alive || my !== bootId.current) return
        setState({ ready: true, user, member: null, groupId: null, canManage: false, error: e })
      }
    }
    boot()
    const unsub = auth.onAuthChange(() => {
      resetGroupCache()
      boot()
    })
    return () => {
      alive = false
      if (typeof unsub === 'function') unsub()
    }
  }, [])

  const isOwner = !!auth.isAppOwner()
  const role = state.member?.role || null
  const isAdmin = isOwner || role === 'admin' || state.canManage
  const canApprove = isAdmin || role === 'chemist'
  const canWrite = canApprove || role === 'data_entry'
  const personName =
    state.member?.displayName || state.user?.displayName || state.user?.email || 'مستخدم'

  const value = {
    ...state,
    isOwner,
    role,
    isAdmin,
    canApprove,
    canWrite,
    canManageSettings: isAdmin,
    personName,
    refresh: () => {
      resetGroupCache()
      const user = auth.getCurrentUser()
      if (!user) return
      getGroupId()
        .then((groupId) => team.currentMember().then((member) => setState((s) => ({ ...s, user, groupId, member }))))
        .catch(() => {})
    },
  }
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>
}

export function useSession() {
  const v = useContext(SessionCtx)
  if (!v) throw new Error('useSession outside provider')
  return v
}
