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

  const card = (
    <div className="w-full max-w-[400px]">
      <div className="flex flex-col items-center text-center mb-6">
        {brand || (
          <div className="flex flex-col items-center gap-2">
            <img src="/kashif-logo.png" alt="شعار كَاشِف" className="w-[74px] h-[74px] object-contain rounded-2xl ring-1 ring-black/5 bg-white" />
            <div className="font-display font-semibold text-primary text-[20px]">{appName}</div>
            <div className="text-[12.5px] text-slate-500">{APP_SUB}</div>
            <div className="text-[11.5px] text-gold">{APP_TAGLINE}</div>
          </div>
        )}
      </div>

      <form onSubmit={submit} className="card p-5 md:p-6" dir="rtl">
        <div className="mb-4">
          <h1 className="font-display font-semibold text-[18px] text-primary">{labels.title || 'تسجيل الدخول'}</h1>
          <p className="text-[12.5px] text-slate-500 mt-1 leading-relaxed">
            {labels.subtitle || 'أدخل بيانات حسابك للوصول إلى نظام المعمل'}
          </p>
        </div>

        <label className="block mb-3">
          <span className="block text-[12px] font-medium text-slate-600 mb-1.5">{labels.username || 'اسم المستخدم'}</span>
          <div className="relative">
            <User size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className="input pr-9"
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
          <span className="block text-[12px] font-medium text-slate-600 mb-1.5">{labels.password || 'كلمة المرور'}</span>
          <div className="relative">
            <Lock size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className="input pr-9 pl-10"
              type={show ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={labels.passwordPlaceholder || 'كلمة المرور'}
              autoComplete="current-password"
              dir="ltr"
              style={{ textAlign: 'right' }}
            />
            <button type="button" onClick={() => setShow((v) => !v)} className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600" aria-label="إظهار كلمة المرور">
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>

        {error ? (
          <div className="mt-3 rounded-xl bg-rose-50 border border-rose-100 px-3 py-2 text-[12px] text-rose-700">{error}</div>
        ) : null}

        <button type="submit" disabled={busy} className="btn-primary w-full mt-4 py-2.5">
          {busy ? <Loader2 size={16} className="animate-spin" /> : <LogIn size={16} />}
          {busy ? (labels.busy || 'جارٍ الدخول…') : (labels.submit || 'دخول')}
        </button>

        {hint ? (
          <div className="mt-4 rounded-xl bg-amber-50 border border-amber-100 px-3 py-2.5 text-[11.5px] text-amber-800 leading-relaxed">
            <div className="flex items-center gap-1.5 font-medium mb-1"><KeyRound size={13} /> الدخول الأول</div>
            اسم المستخدم <b dir="ltr">admin</b> وكلمة المرور <b dir="ltr">admin123</b>.
            غيّر كلمة المرور من «إدارة الفريق» بعد الدخول.
          </div>
        ) : null}

        <p className="text-[10.5px] text-slate-400 text-center mt-4 leading-relaxed">
          نسخة محلية — تعمل بدون إنترنت. البيانات محفوظة على هذا الجهاز.
        </p>
      </form>

      {!fullScreen ? (
        <button onClick={() => onClose?.()} className="w-full text-center text-[12px] text-slate-500 mt-4 hover:text-slate-700">
          إلغاء
        </button>
      ) : null}
    </div>
  )

  if (fullScreen) {
    return (
      <div className={`h-full overflow-y-auto ${bgClassName} flex items-center justify-center p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]`} dir="rtl">
        {card}
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-[70] bg-primary/40 backdrop-blur-[2px] overflow-y-auto flex p-4" onClick={() => onClose?.()}>
      <div className="m-auto" onClick={(e) => e.stopPropagation()}>{card}</div>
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
