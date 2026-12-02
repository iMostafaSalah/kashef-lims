import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react'
import { CASE_STATUS, RESULT_MAP, RESULT_OPTIONS } from '../constants'

const host = () => document.getElementById('app-shell') || document.body

// ── Toasts ────────────────────────────────────────────────────────────
let listeners = []
export function toast(message, tone = 'info') {
  const item = { id: Math.random().toString(36).slice(2), message, tone }
  listeners.forEach((l) => l(item))
  return item.id
}

export function Toaster() {
  const [items, setItems] = useState([])
  useEffect(() => {
    const l = (t) => {
      setItems((s) => [...s, t])
      setTimeout(() => setItems((s) => s.filter((x) => x.id !== t.id)), 4200)
    }
    listeners.push(l)
    return () => { listeners = listeners.filter((x) => x !== l) }
  }, [])
  if (!items.length) return null
  return createPortal(
    <div className="fixed top-0 left-0 right-0 z-[70] flex flex-col items-center gap-2 px-3 pt-[calc(env(safe-area-inset-top,0px)+10px)] pointer-events-none">
      {items.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-[13px] font-medium shadow-lg border max-w-md w-full ${
            t.tone === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : t.tone === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-white border-slate-200 text-slate-700'
          }`}
        >
          {t.tone === 'error' ? <AlertTriangle size={16} /> : t.tone === 'success' ? <CheckCircle2 size={16} /> : <Info size={16} />}
          <span className="flex-1 leading-snug">{t.message}</span>
        </div>
      ))}
    </div>,
    host(),
  )
}

// ── Modal ─────────────────────────────────────────────────────────────
const SIZES = { sm: 'md:max-w-sm', md: 'md:max-w-lg', lg: 'md:max-w-2xl', xl: 'md:max-w-4xl' }

export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }) {
  if (!open) return null
  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-primary/40 backdrop-blur-[2px] flex items-end md:items-center justify-center md:p-6"
      style={{ height: 'var(--visual-height, 100dvh)' }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${SIZES[size]} bg-white rounded-t-3xl md:rounded-2xl shadow-2xl flex flex-col max-h-full`}
      >
        <div className="flex items-start gap-3 px-5 py-4 border-b border-slate-100 shrink-0">
          <div className="flex-1 min-w-0">
            <h3 className="font-display font-semibold text-[16px] text-primary">{title}</h3>
            {subtitle && <p className="text-[12.5px] text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="p-1.5 -m-1.5 rounded-lg text-slate-400 hover:bg-slate-100" aria-label="إغلاق">
            <X size={18} />
          </button>
        </div>
        <div className="px-5 py-4 overflow-y-auto flex-1">{children}</div>
        {footer && <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl flex gap-2 justify-end shrink-0">{footer}</div>}
      </div>
    </div>,
    host(),
  )
}

// ── Small presentational pieces ───────────────────────────────────────
export function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      {label && <span className="lbl">{label}</span>}
      {children}
      {hint && <span className="block text-[11.5px] text-slate-400 mt-1">{hint}</span>}
    </label>
  )
}

export function StatusPill({ status }) {
  const s = CASE_STATUS[status] || CASE_STATUS.draft
  return (
    <span className={`chip ${s.tone}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  )
}

export function ResultPill({ value }) {
  const r = RESULT_MAP[value]
  if (!r) return <span className="chip bg-slate-50 text-slate-400 border border-slate-200">لم يُسجّل</span>
  return <span className={`chip border ${r.tone}`}>{r.label}</span>
}

export function ResultSelect({ value, onChange, disabled }) {
  const r = RESULT_MAP[value]
  return (
    <select
      value={value || ''}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full rounded-lg border px-2 py-1.5 text-[13px] font-medium outline-none transition ${
        r ? r.tone : 'border-slate-200 bg-white text-slate-500'
      } ${disabled ? 'opacity-60' : 'cursor-pointer'}`}
      style={{ minWidth: 108 }}
    >
      <option value="">— اختر —</option>
      {RESULT_OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  )
}

export function SectionHeader({ title, desc, action, icon: Icon }) {
  return (
    <div className="flex items-start gap-3 mb-4">
      {Icon && (
        <div className="w-9 h-9 rounded-xl bg-secondary/10 text-secondary grid place-items-center shrink-0">
          <Icon size={18} />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <h2 className="font-display font-semibold text-[16px] text-primary leading-tight">{title}</h2>
        {desc && <p className="text-[12.5px] text-slate-500 mt-0.5">{desc}</p>}
      </div>
      {action}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, desc, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      {Icon && (
        <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 grid place-items-center mb-3">
          <Icon size={24} />
        </div>
      )}
      <p className="font-display font-semibold text-slate-700">{title}</p>
      {desc && <p className="text-[13px] text-slate-500 mt-1 max-w-sm leading-relaxed">{desc}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Spinner({ className = '' }) {
  return (
    <div className={`flex items-center justify-center gap-2 text-slate-400 text-[13px] py-10 ${className}`}>
      <span className="w-4 h-4 rounded-full border-2 border-slate-200 border-t-secondary animate-spin" />
      جارٍ التحميل…
    </div>
  )
}

export function Stat({ label, value, sub, tone = 'primary', icon: Icon }) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[12.5px] text-slate-500 font-medium">{label}</span>
        {Icon && (
          <span className={`w-8 h-8 rounded-lg grid place-items-center ${tone === 'teal' ? 'bg-secondary/10 text-secondary' : 'bg-primary/10 text-primary'}`}>
            <Icon size={15} />
          </span>
        )}
      </div>
      <div className="font-display font-semibold text-[26px] text-primary leading-none tabular-nums">{value}</div>
      {sub && <div className="text-[11.5px] text-slate-400 mt-1.5">{sub}</div>}
    </div>
  )
}

export function DangerConfirm({ open, onClose, onConfirm, title, body, confirmLabel = 'تأكيد' }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>إلغاء</button>
          <button className="btn-danger" onClick={onConfirm}>{confirmLabel}</button>
        </>
      }
    >
      <p className="text-[13.5px] text-slate-600 leading-relaxed">{body}</p>
    </Modal>
  )
}
