import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Route as RouteIcon, PackageCheck, Clock3, Bell, Check, Search, ArrowLeft, HandCoins, ShieldAlert, X,
} from 'lucide-react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { useSession } from '../hooks/useSession'
import { Field, Modal, SectionHeader, Spinner, Stat, EmptyState, toast } from '../components/ui'
import { TRACKING_STATES, TRACKING_MAP, TRACKING_LABEL } from '../constants'
import { updateCase } from '../data'

const DELIVERY_METHODS = [
  { key: 'in_person', label: 'تسليم شخصي للمفحوص' },
  { key: 'representative', label: 'تسليم لمندوب / محامٍ' },
  { key: 'authority', label: 'تسليم للجهة المحيلة' },
  { key: 'courier', label: 'بريد / مندوب توصيل' },
]

const OVERDUE_DAYS = 7

export default function Tracking() {
  const s = useSession()
  const { data: cases, loading } = useLiveShared('labCases', { order: '-createdAt', limit: 400 })
  const [q, setQ] = useState('')
  const [state, setState] = useState('')
  const [authority, setAuthority] = useState('')
  const [handoverFor, setHandoverFor] = useState(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ receiverName: '', receiverId: '', relation: '', method: 'in_person', note: '' })

  const list = useMemo(() => {
    let base = cases || []
    const term = q.trim().toLowerCase()
    if (term) base = base.filter((c) => `${c.patientName} ${c.reportNo} ${c.caseNo}`.toLowerCase().includes(term))
    if (authority) base = base.filter((c) => c.authority === authority)
    if (state) base = base.filter((c) => (c.tracking || deriveTracking(c)) === state)
    return base
  }, [cases, q, state, authority])

  const uncollected = useMemo(
    () => (cases || []).filter((c) => c.status === 'approved' && (c.tracking || 'report_ready') !== 'collected'),
    [cases],
  )
  const overdue = uncollected.filter((c) => {
    const t = new Date(c.approvedAt || c.updatedAt || c.createdAt || Date.now())
    return Date.now() - t.getTime() > OVERDUE_DAYS * 864e5
  })

  async function setTracking(c, key) {
    setBusy(true)
    try {
      const patch = { tracking: key }
      if (key === 'notified') patch.notifiedAt = new Date().toISOString()
      await updateCase(c.id, patch)
      toast(`تم تحديث حالة ${c.patientName} إلى «${TRACKING_LABEL[key]}»`, 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر تحديث الحالة — تحقق من صلاحيتك', 'error')
    } finally { setBusy(false) }
  }

  async function saveHandover() {
    if (!handoverFor) return
    if (!form.receiverName.trim()) { toast('أدخل اسم المستلم', 'error'); return }
    setBusy(true)
    try {
      await updateCase(handoverFor.id, {
        tracking: 'collected',
        collectedAt: new Date().toISOString(),
        handover: {
          receiverName: form.receiverName.trim(),
          receiverId: form.receiverId.trim(),
          relation: form.relation.trim(),
          method: form.method,
          methodLabel: DELIVERY_METHODS.find((m) => m.key === form.method)?.label,
          note: form.note.trim(),
          operatorName: s.personName,
          at: new Date().toISOString(),
        },
      })
      toast('تم توثيق استلام النتيجة', 'success')
      setHandoverFor(null)
      setForm({ receiverName: '', receiverId: '', relation: '', method: 'in_person', note: '' })
    } catch (e) {
      toast(e?.say || 'تعذّر توثيق الاستلام', 'error')
    } finally { setBusy(false) }
  }

  return (
    <div className="max-w-7xl mx-auto w-full px-4 md:px-8 py-5 md:py-7">
      <div className="mb-5">
        <h1 className="font-display font-semibold text-[20px] md:text-[24px] text-primary leading-tight">متابعة القضايا والنتائج غير المستلمة</h1>
        <p className="text-[12.5px] text-slate-500 mt-0.5">مسار القضية من التسجيل حتى تسليم النتيجة، مع تنبيهات للمتأخرة</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-5">
        <Stat label="قضايا متابعة" value={(cases || []).length} icon={RouteIcon} sub="كل القضايا الجارية" />
        <Stat label="تقارير جاهزة" value={uncollected.length} icon={PackageCheck} tone="teal" sub="لم تُستلم بعد" />
        <Stat label="متأخرة" value={overdue.length} icon={Clock3} sub={`أكثر من ${OVERDUE_DAYS} أيام`} />
        <Stat label="تم استلامها" value={(cases || []).filter((c) => c.tracking === 'collected').length} icon={Check} tone="teal" sub="موثّقة باسم المستلم" />
      </div>

      {/* لوحة المسار */}
      <div className="card p-4 mb-5">
        <SectionHeader title="مسار القضية" icon={RouteIcon} desc="الحالة الحالية لكل قضية — يمكن للإدخال والمراجعة تحريك المسار" />
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {TRACKING_STATES.map((t) => {
            const n = (cases || []).filter((c) => (c.tracking || deriveTracking(c)) === t.key).length
            return (
              <button key={t.key} onClick={() => setState(state === t.key ? '' : t.key)}
                className={`rounded-xl border px-2 py-2 text-center transition ${
                  state === t.key ? 'border-secondary bg-secondary/5' : 'border-slate-200 hover:bg-slate-50'
                }`}>
                <div className={`w-2 h-2 rounded-full mx-auto mb-1 ${t.dot}`} />
                <div className="text-[11px] text-slate-600 leading-tight">{t.label}</div>
                <div className="font-semibold text-primary tabular-nums text-[13px]">{n}</div>
              </button>
            )
          })}
        </div>
        {(state || authority || q) && (
          <button className="text-[12px] text-secondary font-medium mt-2 flex items-center gap-1"
            onClick={() => { setState(''); setAuthority(''); setQ('') }}>
            <X size={13} /> مسح التصفية
          </button>
        )}
      </div>

      <div className="grid lg:grid-cols-[1.5fr_1fr] gap-4 items-start">
        <div className="card overflow-hidden">
          <div className="p-3.5 border-b border-slate-100 flex flex-col md:flex-row gap-2">
            <div className="relative flex-1">
              <Search size={17} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className="inp pr-10" value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث بالاسم أو رقم التقرير…" />
            </div>
            <select className="inp md:w-36" value={authority} onChange={(e) => setAuthority(e.target.value)}>
              <option value="">كل الجهات</option>
              <option value="مدني">مدني</option>
              <option value="نيابة">نيابة</option>
              <option value="طوارئ">طوارئ</option>
            </select>
          </div>
          {loading ? <Spinner /> : !list.length ? (
            <EmptyState icon={RouteIcon} title="لا قضايا" desc="لا توجد قضايا مطابقة للتصفية الحالية." />
          ) : (
            <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
              {list.map((c) => {
                const cur = TRACKING_MAP[c.tracking || deriveTracking(c)] || TRACKING_MAP.registered
                return (
                  <div key={c.id} className="px-4 py-2.5 flex flex-wrap items-center gap-2">
                    <div className="flex-1 min-w-[150px]">
                      <Link to={`/case/${c.id}`} className="text-[13px] font-medium text-primary hover:underline">{c.patientName}</Link>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {c.reportNo} · {c.authority || '—'} · {c.regDate || '—'}
                      </div>
                    </div>
                    <span className={`chip ${cur.tone}`}><span className={`w-1.5 h-1.5 rounded-full ${cur.dot}`} />{cur.label}</span>
                    {c.tracking !== 'collected' && s.canWrite && (
                      <div className="flex gap-1">
                        {nextStates(c).map((k) => (
                          <button key={k} disabled={busy} className="btn-ghost btn-sm text-[11.5px]"
                            onClick={() => (k === 'collected' ? setHandoverFor(c) : setTracking(c, k))}>
                            {k === 'notified' ? <Bell size={12} /> : <Check size={12} />} {TRACKING_LABEL[k]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="card p-4">
            <SectionHeader title="النتائج غير المستلمة" icon={PackageCheck} desc="تقارير معتمدة لم تُسلَّم — تُعرض البيانات الحساسة مقنّعة" />
            {!uncollected.length ? (
              <p className="text-[13px] text-slate-400">لا توجد نتائج معلّقة.</p>
            ) : (
              <div className="space-y-2 max-h-[420px] overflow-y-auto">
                {uncollected.map((c) => {
                  const days = Math.floor((Date.now() - new Date(c.approvedAt || c.updatedAt || Date.now()).getTime()) / 864e5)
                  const late = days > OVERDUE_DAYS
                  return (
                    <div key={c.id} className={`rounded-xl border p-2.5 ${late ? 'border-rose-200 bg-rose-50/50' : 'border-slate-200'}`}>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="text-[12.5px] font-medium text-slate-800 truncate">{c.patientName}</div>
                          <div className="text-[11px] text-slate-400 tabular-nums">{c.reportNo} · منذ {days} يوم</div>
                        </div>
                        {late && <span className="chip bg-rose-100 text-rose-700 text-[10.5px]"><ShieldAlert size={11} /> متأخر</span>}
                      </div>
                      {s.canWrite && (
                        <div className="flex gap-1.5 mt-1.5">
                          <button className="btn-ghost btn-sm flex-1" onClick={() => setTracking(c, 'notified')}><Bell size={12} /> إبلاغ</button>
                          <button className="btn-teal btn-sm flex-1" onClick={() => setHandoverFor(c)}><HandCoins size={12} /> تسليم</button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="card p-4">
            <SectionHeader title="سجلات التسليم" icon={Check} />
            {(cases || []).filter((c) => c.handover).slice(0, 8).map((c) => (
              <div key={c.id} className="py-1.5 border-b border-slate-100 last:border-0">
                <div className="text-[12.5px] text-slate-700">{c.handover.receiverName} <span className="text-slate-400">({c.handover.methodLabel || c.handover.method})</span></div>
                <div className="text-[11px] text-slate-400">
                  {c.reportNo} · {new Date(c.handover.at).toLocaleString('ar-EG-u-nu-latn')} · بواسطة {c.handover.operatorName}
                </div>
              </div>
            ))}
            {!(cases || []).some((c) => c.handover) && <p className="text-[13px] text-slate-400">لا سجلات تسليم بعد.</p>}
          </div>
        </div>
      </div>

      <Modal open={!!handoverFor} onClose={() => setHandoverFor(null)} title="توثيق استلام النتيجة" size="md"
        subtitle={handoverFor ? `${handoverFor.patientName} — ${handoverFor.reportNo}` : ''}
        footer={<><button className="btn-ghost" onClick={() => setHandoverFor(null)}>إلغاء</button><button className="btn-primary" onClick={saveHandover} disabled={busy}>حفظ</button></>}>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="اسم المستلم" className="sm:col-span-2">
            <input className="inp" value={form.receiverName} onChange={(e) => setForm({ ...form, receiverName: e.target.value })} />
          </Field>
          <Field label="رقم الهوية (اختياري)">
            <input className="inp tabular-nums" value={form.receiverId} onChange={(e) => setForm({ ...form, receiverId: e.target.value })} style={{ direction: 'ltr', textAlign: 'right' }} />
          </Field>
          <Field label="صفة المستلم">
            <input className="inp" value={form.relation} onChange={(e) => setForm({ ...form, relation: e.target.value })} placeholder="المفحوص نفسه / محامٍ / مندوب نيابة" />
          </Field>
          <Field label="طريقة التسليم" className="sm:col-span-2">
            <select className="inp" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
              {DELIVERY_METHODS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select>
          </Field>
          <Field label="ملاحظة" className="sm:col-span-2">
            <input className="inp" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </Field>
          <p className="sm:col-span-2 text-[11.5px] text-slate-400 leading-relaxed">
            يُسجَّل اسمك ووقت التسليم في سجل القضية، ويُقفل هذا السجل بعد الحفظ بلا تعديل من داخل الشاشة.
          </p>
        </div>
      </Modal>
    </div>
  )
}

// الحالة المشتقة حين لم تُحدَّد يدوياً
export function deriveTracking(c) {
  if (c?.status === 'approved') return 'report_ready'
  if (c?.status === 'reviewed') return 'chemist_review'
  if (c?.status === 'results_entered') return 'results_entered'
  if ((c?.samples || []).length) return 'sample_collected'
  return 'registered'
}

function nextStates(c) {
  const cur = c.tracking || deriveTracking(c)
  const order = TRACKING_STATES.map((t) => t.key)
  const i = order.indexOf(cur)
  const out = []
  if (order[i + 1]) out.push(order[i + 1])
  if (c.status === 'approved' && cur !== 'collected') out.push('collected')
  return [...new Set(out)].slice(0, 2)
}
