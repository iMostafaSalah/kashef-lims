import React from 'react'
import { Circle, Check, X, HelpCircle, MinusCircle } from 'lucide-react'
import { RESULT_MAP, PENDING_LABEL } from '../constants'

// خلية نتيجة قابلة للنقر — دورة: لم تُسجَّل ← إيجابي ← سلبي ← لم تُسجَّل
const TONES = {
  pending: 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200/80',
  positive: 'bg-rose-600 text-white border-rose-600 hover:bg-rose-700',
  negative: 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700',
  other: 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200',
}

const ICONS = {
  pending: Circle,
  positive: X,
  negative: Check,
  other: HelpCircle,
}

export function toggleTone(value) {
  if (!value) return 'pending'
  if (value === 'positive') return 'positive'
  if (value === 'negative') return 'negative'
  if (value === 'not_performed') return 'pending'
  return 'other'
}

export function toggleLabel(value) {
  if (!value) return PENDING_LABEL
  return RESULT_MAP[value]?.label || value
}
export function nextStateOf(value) {
  if (!value) return 'positive'
  if (value === 'positive') return 'negative'
  if (value === 'negative') return null
  return 'positive'
}

export default function ResultToggle({
  value,
  onToggle,
  disabled = false,
  selected = false,
  busy = false,
  compact = false,
  cellRef,
  idx,
  onKeyDown,
  title,
}) {
  const tone = toggleTone(value)
  const Icon = ICONS[tone]
  const label = toggleLabel(value)
  const nextLabel = toggleLabel(nextStateOf(value))

  return (
    <button
      type="button"
      ref={cellRef}
      data-ridx={idx}
      onClick={onToggle}
      onKeyDown={onKeyDown}
      disabled={disabled}
      aria-label={`${title || ''} — ${label}. النقر التالي: ${nextLabel}`}
      title={disabled ? label : `${label} — انقر للانتقال إلى: ${nextLabel}`}
      className={`w-full border rounded-lg font-semibold tabular-nums transition select-none ${TONES[tone]} ${
        compact ? 'min-h-[38px] px-2 text-[12px]' : 'min-h-[46px] px-3 text-[13px]'
      } ${disabled ? 'opacity-70 cursor-default' : 'cursor-pointer'} ${
        selected ? 'ring-2 ring-offset-1 ring-secondary' : ''
      } ${busy ? 'animate-pulse' : ''}`}
    >
      <span className="inline-flex items-center justify-center gap-1.5 w-full">
        <Icon size={compact ? 13 : 15} strokeWidth={2.6} className="shrink-0" />
        <span className="truncate">{label}</span>
      </span>
    </button>
  )
}

// مفتاح الحالات — يوضّح للمستخدم دورة النقر
export function CycleLegend({ className = '' }) {
  return (
    <div className={`flex flex-wrap items-center gap-1.5 text-[11.5px] text-slate-500 ${className}`}>
      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-slate-600">
        <Circle size={11} strokeWidth={2.6} /> {PENDING_LABEL}
      </span>
      <span className="text-slate-300">←</span>
      <span className="inline-flex items-center gap-1 rounded-md border border-rose-600 bg-rose-600 px-1.5 py-0.5 text-white">
        <X size={11} strokeWidth={2.8} /> إيجابي
      </span>
      <span className="text-slate-300">←</span>
      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-600 bg-emerald-600 px-1.5 py-0.5 text-white">
        <Check size={11} strokeWidth={2.8} /> سلبي
      </span>
      <span className="text-slate-300">←</span>
      <span className="inline-flex items-center gap-1 text-slate-400">
        <MinusCircle size={11} /> تعود للحالة الأولى
      </span>
    </div>
  )
}
