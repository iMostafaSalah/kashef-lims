import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { LogIn, Lock, User, Eye, EyeOff, Loader2, KeyRound } from 'lucide-react'
import { team } from '../lib/team'
import { APP_NAME, APP_SUB, APP_TAGLINE } from '../constants'

/**
 * Local sign-in card.
 *
 * Props kept compatible with the previous Whacka component so App.jsx needs no
 * change: fullScreen, appName, brand, bgClassName, labels, onSignedIn, onClose.
 * The owner button / Whacka ID flow is gone — this build has local accounts.
 */
export default function TeamLogin({
  fullScreen = false,
  appName = APP_NAME,
  brand = null,
  bgClassName = 'bg-[rgb(var(--color-bg))]',
  labels = {},
  onSignedIn,
  onClose,
}) {
  const [handle, setHandle] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [hint, setHint] = useState(false)

  useEffect(() => {
    let alive = true
    team.needsSetup().then((needs) => { if (alive) setHint(!!needs) }).catch(() => {})
    return () => { alive = false }
  }, [])

  async function submit(e) {
    e?.preventDefault?.()
    if (busy) return
    setError('')
    if (!handle.trim() || !password) {
      setError('أدخل اسم المستخدم وكلمة المرور')
      return
    }
    setBusy(true)
    try {
      const res = await team.login({ handle: handle.trim(), password })
      onSignedIn?.(res)
      if (!fullScreen) onClose?.(res)
    } catch (err) {
      setError(err?.message || 'تعذّر تسجيل الدخول')
    } finally {
      setBusy(false)
    }
  }

  const formCard = (
    <div className="w-full max-w-[420px]">
      <form
        onSubmit={submit}
        className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-6 md:p-8"
        dir="rtl"
      >
        <div className="mb-6">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#0F766E]/10 px-2.5 py-1 text-[11px] font-medium text-[#0F766E] mb-3">
            <span className="w-1.5 h-1.5 rounded-full bg-[#0F766E]" />
            بوابة المعمل الآمنة
          </div>
          <h1 className="font-display font-semibold text-[20px] text-[#0B192C] leading-snug">
            {labels.title || 'تسجيل الدخول'}
          </h1>
          <p className="text-[13px] text-slate-500 mt-1.5 leading-relaxed">
            {labels.subtitle || 'أدخل بيانات حسابك للوصول إلى نظام المعمل'}
          </p>
        </div>

        <label className="block mb-4">
          <span className="block text-[12.5px] font-medium text-slate-700 mb-1.5">
            {labels.username || 'اسم المستخدم'}
          </span>
          <div className="relative">
            <User size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              className="w-full rounded-xl border border-[#E2E8F0] bg-white pr-10 pl-3.5 py-2.5 text-[14.5px] text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder={labels.usernamePlaceholder || 'اسم المستخدم'}
              autoComplete="username"
              autoCapitalize="none"
              dir="ltr"
              style={{ textAlign: 'right' }}
              autoFocus
            />
          </div>
        </label>

        <label className="block mb-2">
          <span className="block text-[12.5px] font-medium text-slate-700 mb-1.5">
            {labels.password || 'كلمة المرور'}
          </span>
          <div className="relative">
            <Lock size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              className="w-full rounded-xl border border-[#E2E8F0] bg-white pr-10 pl-10 py-2.5 text-[14.5px] text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10"
              type={show ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={labels.passwordPlaceholder || 'كلمة المرور'}
              autoComplete="current-password"
              dir="ltr"
              style={{ textAlign: 'right' }}
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              aria-label="إظهار كلمة المرور"
            >
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>

        {error ? (
          <div className="mt-3.5 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-[12.5px] text-rose-700 leading-relaxed">
            {error}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={busy}
          className="w-full mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-medium text-[14.5px] py-2.5 px-4 shadow-sm transition active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <LogIn size={16} />}
          {busy ? (labels.busy || 'جارٍ الدخول…') : (labels.submit || 'دخول')}
        </button>

        {hint ? (
          <div className="mt-4 rounded-xl bg-amber-50/90 border border-amber-200/80 px-3.5 py-3 text-[12px] text-amber-900 leading-relaxed">
            <div className="flex items-center gap-1.5 font-semibold mb-1">
              <KeyRound size={13} className="text-amber-700" /> الدخول الأول
            </div>
            اسم المستخدم <b dir="ltr" className="font-mono">admin</b> وكلمة المرور{' '}
            <b dir="ltr" className="font-mono">admin123</b>.
            غيّر كلمة المرور من «إدارة الفريق» بعد الدخول.
          </div>
        ) : null}

        <p className="text-[11px] text-slate-400 text-center mt-5 pt-4 border-t border-slate-100 leading-relaxed">
          نسخة محلية — تعمل بدون إنترنت. البيانات محفوظة على هذا الجهاز.
        </p>
      </form>

      {!fullScreen ? (
        <button
          onClick={() => onClose?.()}
          className="w-full text-center text-[12.5px] text-slate-500 mt-4 hover:text-slate-700 transition"
        >
          إلغاء
        </button>
      ) : null}
    </div>
  )

  if (fullScreen) {
    return (
      <div
        className={`min-h-full h-full overflow-y-auto ${bgClassName} grid lg:grid-cols-2`}
        dir="rtl"
      >
        {/* Brand Panel */}
        <div className="relative bg-[#0B192C] text-white flex flex-col justify-between px-6 py-8 md:px-12 md:py-12 lg:py-14 overflow-hidden">
          <div className="h-1 w-full bg-[#C89D3C]/80 absolute top-0 left-0 right-0" />
          <div className="hidden lg:flex items-center gap-2 text-[11.5px] text-slate-300/80">
            <span className="w-2 h-2 rounded-full bg-[#0F766E]" />
            <span>منصة توثيق وتحليل السموم الشرعية</span>
          </div>

          <div className="my-auto py-4 lg:py-0 flex flex-col items-center lg:items-start text-center lg:text-right max-w-md mx-auto lg:mx-0">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-white/15 grid place-items-center mb-5">
              <img
                src="/kashif-logo.png"
                alt="شعار كَاشِف"
                className="w-full h-full object-contain rounded-xl"
              />
            </div>
            <h2 className="font-display font-bold text-[26px] md:text-[32px] text-white tracking-tight leading-tight">
              {appName}
            </h2>
            <p className="text-[14px] md:text-[15px] text-slate-200/90 mt-1.5 leading-relaxed">
              {APP_SUB}
            </p>
            <div className="w-12 h-0.5 bg-[#C89D3C] rounded-full my-4" />
            <p className="text-[13px] md:text-[13.5px] text-[#C89D3C] font-medium">
              {APP_TAGLINE}
            </p>
          </div>

          <div className="hidden lg:flex items-center justify-between text-[11.5px] text-slate-400 pt-6 border-t border-white/10">
            <span>توثيق سلسلة الحيازة وسجل التدقيق</span>
            <span className="text-[#C89D3C]/90">RTL · Arabic-First LIMS</span>
          </div>
        </div>

        {/* Form Panel */}
        <div className="bg-[#F6F8FA] flex items-center justify-center p-5 md:p-10 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
          {formCard}
        </div>
      </div>
    )
  }

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#0B192C]/45 backdrop-blur-[2px] overflow-y-auto flex p-4"
      onClick={() => onClose?.()}
    >
      <div className="m-auto w-full max-w-[420px]" onClick={(e) => e.stopPropagation()}>
        {brand ? <div className="mb-4 flex justify-center">{brand}</div> : null}
        {formCard}
      </div>
    </div>
  )
}

/** Imperative modal entry used by team.signIn(). */
export function openTeamLogin(options = {}) {
  return new Promise((resolve) => {
    const host = document.createElement('div')
    host.id = 'kashef-team-login'
    document.body.appendChild(host)
    const root = createRoot(host)
    const finish = (result) => {
      try { root.unmount() } catch { /* already unmounted */ }
      host.remove()
      resolve(result)
    }
    root.render(
      <TeamLogin
        {...options}
        onSignedIn={(res) => { options.onSignedIn?.(res); finish(res) }}
        onClose={(res) => { options.onClose?.(); finish(res) }}
      />,
    )
  })
}
