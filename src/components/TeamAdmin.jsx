import React, { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Users, X, Plus, KeyRound, Trash2, ShieldCheck, Loader2, CheckCircle2,
  UserPlus, Power, Lock, Eye, EyeOff,
} from 'lucide-react'
import { team } from '../lib/team'
import { auth } from '../lib/auth'
import { ROLES, ROLE_LABEL } from '../constants'

const DEFAULT_ROLES = ROLES.map((r) => ({ name: r.name, label: ROLE_LABEL[r.name] || r.label }))

function Badge({ children, tone = 'slate' }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-600',
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    navy: 'bg-primary/10 text-primary',
    rose: 'bg-rose-50 text-rose-700',
  }
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${tones[tone]}`}>{children}</span>
}

export default function TeamAdmin({ onClose, roles } = {}) {
  const roleOptions = useMemo(() => {
    if (Array.isArray(roles) && roles.length) {
      return roles.map((r) => (typeof r === 'string' ? { name: r, label: ROLE_LABEL[r] || r } : r))
    }
    return DEFAULT_ROLES
  }, [roles])

  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [resetFor, setResetFor] = useState(null)
  const [resetPw, setResetPw] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [form, setForm] = useState({ handle: '', displayName: '', password: '', role: 'data_entry' })
  const [selfPw, setSelfPw] = useState({ current: '', next: '', confirm: '' })
  const me = auth.getCurrentUser()
  const isOwner = auth.isAppOwner()

  async function load() {
    setLoading(true)
    setError('')
    try {
      const list = await team.listMembers()
      setMembers(list)
    } catch (e) {
      setError(e?.message || 'تعذّر تحميل الفريق')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  function flash(msg) {
    setNotice(msg)
    setTimeout(() => setNotice(''), 2500)
  }

  async function run(fn, success) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await fn()
      if (success) flash(success)
      await load()
    } catch (e) {
      setError(e?.message || 'تعذّرت العملية')
    } finally {
      setBusy(false)
    }
  }

  async function addMember(e) {
    e.preventDefault()
    await run(async () => {
      await team.createMember(form)
      setForm({ handle: '', displayName: '', password: '', role: 'data_entry' })
      setAddOpen(false)
    }, 'تمت إضافة المستخدم')
  }

  async function resetPassword(e) {
    e.preventDefault()
    if (!resetFor) return
    await run(async () => {
      await team.resetPassword(resetFor.id, resetPw)
      setResetFor(null)
      setResetPw('')
    }, 'تم تحديث كلمة المرور')
  }

  async function changeMyPassword(e) {
    e.preventDefault()
    if (selfPw.next !== selfPw.confirm) {
      setError('كلمتا المرور غير متطابقتين')
      return
    }
    await run(async () => {
      await team.changePassword(selfPw.current, selfPw.next)
      setSelfPw({ current: '', next: '', confirm: '' })
    }, 'تم تغيير كلمة المرور')
  }

  function remove(member) {
    if (!window.confirm(`حذف المستخدم «${member.displayName || member.handle}»؟ لا يمكن التراجع.`)) return
    run(() => team.deleteMember(member.id), 'تم حذف المستخدم')
  }

  const body = (
    <div className="w-full max-w-[680px] max-h-[calc(var(--visual-height,100dvh)-2rem)] overflow-y-auto card p-4 md:p-5" dir="rtl">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary grid place-items-center"><Users size={20} /></div>
        <div className="flex-1 min-w-0">
          <h2 className="font-display font-semibold text-[16px] text-primary">إدارة الفريق</h2>
          <p className="text-[11.5px] text-slate-500">حسابات محلية على هذا الجهاز — بدون خادم</p>
        </div>
        <button onClick={() => onClose?.()} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100" aria-label="إغلاق"><X size={18} /></button>
      </div>

      {notice ? (
        <div className="mb-3 rounded-xl bg-emerald-50 border border-emerald-100 px-3 py-2 text-[12px] text-emerald-700 flex items-center gap-2">
          <CheckCircle2 size={14} /> {notice}
        </div>
      ) : null}
      {error ? (
        <div className="mb-3 rounded-xl bg-rose-50 border border-rose-100 px-3 py-2 text-[12px] text-rose-700">{error}</div>
      ) : null}

      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="text-[12px] text-slate-500">
          {loading ? 'جارٍ التحميل…' : `${members.length} مستخدم`}
        </div>
        <button className="btn-primary btn-sm" onClick={() => setAddOpen((v) => !v)}>
          <UserPlus size={14} /> مستخدم جديد
        </button>
      </div>

      {addOpen ? (
        <form onSubmit={addMember} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 mb-3 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="block">
              <span className="block text-[11px] text-slate-500 mb-1">اسم المستخدم *</span>
              <input className="input" dir="ltr" style={{ textAlign: 'right' }} value={form.handle}
                onChange={(e) => setForm({ ...form, handle: e.target.value })} autoComplete="off" />
            </label>
            <label className="block">
              <span className="block text-[11px] text-slate-500 mb-1">الاسم المعروض</span>
              <input className="input" value={form.displayName}
                onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
            </label>
            <label className="block">
              <span className="block text-[11px] text-slate-500 mb-1">كلمة المرور *</span>
              <input className="input" type="text" dir="ltr" style={{ textAlign: 'right' }} value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
            </label>
            <label className="block">
              <span className="block text-[11px] text-slate-500 mb-1">الدور</span>
              <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {roleOptions.map((r) => <option key={r.name} value={r.name}>{r.label || ROLE_LABEL[r.name] || r.name}</option>)}
              </select>
            </label>
          </div>
          <div className="flex gap-2 pt-1">
            <button type="submit" className="btn-primary btn-sm" disabled={busy}><Plus size={14} /> إضافة</button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setAddOpen(false)}>إلغاء</button>
          </div>
        </form>
      ) : null}

      <div className="space-y-1.5">
        {members.map((m) => (
          <div key={m.id} className={`rounded-xl border px-3 py-2.5 ${m.active === false ? 'border-slate-200 bg-slate-50 opacity-75' : 'border-slate-200 bg-white'}`}>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="w-8 h-8 rounded-full bg-primary/10 text-primary grid place-items-center text-[12px] font-semibold shrink-0">
                {(m.displayName || m.handle || '?').slice(0, 1)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[13px] font-medium text-slate-800 truncate">{m.displayName || m.handle}</span>
                  <span className="text-[11px] text-slate-400" dir="ltr">{m.handle}</span>
                  {m.isOwner ? <Badge tone="navy"><ShieldCheck size={11} /> مالك</Badge> : null}
                  {m.active === false ? <Badge tone="rose">موقوف</Badge> : null}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {roleOptions.find((r) => r.name === m.role)?.label || ROLE_LABEL[m.role] || m.role}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <select
                  className="text-[11.5px] rounded-lg border border-slate-200 bg-white px-2 py-1"
                  value={m.role}
                  disabled={busy || (m.isOwner && !isOwner)}
                  onChange={(e) => run(() => team.setRole(m.id, e.target.value), 'تم تحديث الدور')}
                >
                  {roleOptions.map((r) => <option key={r.name} value={r.name}>{r.label || ROLE_LABEL[r.name] || r.name}</option>)}
                </select>
                <button title="إعادة تعيين كلمة المرور" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-primary"
                  onClick={() => { setResetFor(m); setResetPw(''); setShowPw(false) }}>
                  <KeyRound size={14} />
                </button>
                {m.id !== me?.id ? (
                  <>
                    <button title={m.active === false ? 'تفعيل' : 'إيقاف'} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-amber-600"
                      disabled={busy || m.isOwner}
                      onClick={() => run(() => team.updateMember(m.id, { active: m.active === false }), m.active === false ? 'تم تفعيل الحساب' : 'تم إيقاف الحساب')}>
                      <Power size={14} />
                    </button>
                    <button title="حذف" className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      disabled={busy || m.isOwner} onClick={() => remove(m)}>
                      <Trash2 size={14} />
                    </button>
                  </>
                ) : null}
              </div>
            </div>

            {resetFor?.id === m.id ? (
              <form onSubmit={resetPassword} className="mt-2 flex items-center gap-2 border-t border-slate-100 pt-2">
                <div className="relative flex-1">
                  <input className="input py-1.5 text-[12px]" type={showPw ? 'text' : 'password'} dir="ltr"
                    style={{ textAlign: 'right' }} placeholder="كلمة مرور جديدة (6 أحرف على الأقل)"
                    value={resetPw} onChange={(e) => setResetPw(e.target.value)} autoFocus />
                  <button type="button" onClick={() => setShowPw((v) => !v)} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400">
                    {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                <button type="submit" className="btn-primary btn-sm" disabled={busy}><Lock size={13} /> حفظ</button>
                <button type="button" className="btn-ghost btn-sm" onClick={() => setResetFor(null)}>إلغاء</button>
              </form>
            ) : null}
          </div>
        ))}
        {!loading && members.length === 0 ? (
          <div className="text-center text-[12.5px] text-slate-500 py-6">لا يوجد مستخدمون بعد.</div>
        ) : null}
      </div>

      <div className="mt-5 pt-4 border-t border-slate-200">
        <div className="flex items-center gap-2 mb-2">
          <KeyRound size={15} className="text-secondary" />
          <h3 className="text-[13px] font-semibold text-primary">تغيير كلمة مروري</h3>
        </div>
        <form onSubmit={changeMyPassword} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input className="input py-1.5 text-[12px]" type="password" dir="ltr" style={{ textAlign: 'right' }}
            placeholder="كلمة المرور الحالية" value={selfPw.current} onChange={(e) => setSelfPw({ ...selfPw, current: e.target.value })} />
          <input className="input py-1.5 text-[12px]" type="password" dir="ltr" style={{ textAlign: 'right' }}
            placeholder="الجديدة" value={selfPw.next} onChange={(e) => setSelfPw({ ...selfPw, next: e.target.value })} />
          <div className="flex gap-2">
            <input className="input py-1.5 text-[12px] flex-1" type="password" dir="ltr" style={{ textAlign: 'right' }}
              placeholder="تأكيد الجديدة" value={selfPw.confirm} onChange={(e) => setSelfPw({ ...selfPw, confirm: e.target.value })} />
            <button type="submit" className="btn-primary btn-sm" disabled={busy}>حفظ</button>
          </div>
        </form>
      </div>

      <div className="mt-4 text-[10.5px] text-slate-400 leading-relaxed">
        هذه الحسابات محلية لهذا الجهاز. للحماية: غيّر كلمة مرور admin الافتراضية، واستخدم حساباً منفصلاً لكل شخص.
        النسخ الاحتياطي من الإعدادات يحفظ القضايا والنتائج، وليس كلمات المرور.
      </div>

      {busy ? (
        <div className="fixed inset-0 z-[80] bg-white/40 backdrop-blur-[1px] grid place-items-center">
          <div className="bg-white rounded-xl shadow px-4 py-3 flex items-center gap-2 text-[12.5px] text-slate-600">
            <Loader2 size={16} className="animate-spin" /> جارٍ التنفيذ…
          </div>
        </div>
      ) : null}
    </div>
  )

  return (
    <div className="fixed inset-0 z-[75] bg-primary/40 backdrop-blur-[2px] overflow-y-auto flex p-4" dir="rtl" onClick={() => onClose?.()}>
      <div className="m-auto w-full max-w-[680px]" onClick={(e) => e.stopPropagation()}>{body}</div>
    </div>
  )
}

/** Imperative modal entry used by team.openAdmin(). */
export function openTeamAdmin(options = {}) {
  return new Promise((resolve) => {
    const host = document.createElement('div')
    host.id = 'kashef-team-admin'
    document.body.appendChild(host)
    const root = createRoot(host)
    const finish = () => {
      try { root.unmount() } catch { /* already unmounted */ }
      host.remove()
      resolve(true)
    }
    root.render(<TeamAdmin {...options} onClose={finish} />)
  })
}
