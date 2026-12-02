import React, { useEffect, useMemo, useState } from 'react'
import { Wallet, Plus, Search, Edit3, Save, Receipt, TrendingUp, AlertTriangle, X } from 'lucide-react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { useSession } from '../hooks/useSession'
import { Field, Modal, SectionHeader, Spinner, Stat, EmptyState, toast } from '../components/ui'
import { PAYMENT_METHODS, PAYMENT_STATUS } from '../constants'
import { EGP, cardOf, createPayment, financeTotals, formatPct, loadPricing, savePricing } from '../finance'
import { ReceiptModal } from '../components/PaymentPanel'

export default function Payments() {
  const s = useSession()
  const { data: payments, loading } = useLiveShared('payments', { order: '-createdAt', limit: 500 })
  const [pricing, setPricing] = useState(null)
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [recordOpen, setRecordOpen] = useState(false)
  const [priceOpen, setPriceOpen] = useState(false)
  const [draftCards, setDraftCards] = useState(null)
  const [receipt, setReceipt] = useState(null)
  const [busy, setBusy] = useState(false)

  const [caseQuery, setCaseQuery] = useState('')
  const [caseHits, setCaseHits] = useState(null)
  const [picked, setPicked] = useState(null)
  const [cardKey, setCardKey] = useState('')
  const [tierIdx, setTierIdx] = useState(0)
  const [paid, setPaid] = useState('')
  const [method, setMethod] = useState('cash')
  const [note, setNote] = useState('')

  useEffect(() => { loadPricing().then(setPricing).catch(() => {}) }, [])
  useEffect(() => { if (pricing && !cardKey) setCardKey(pricing.cards[0]?.key || '') }, [pricing, cardKey])

  useEffect(() => {
    const term = caseQuery.trim()
    if (term.length < 2) { setCaseHits(null); return }
    let alive = true
    const t = setTimeout(async () => {
      try {
        const rows = await db.searchShared('labCases', term, { fields: ['patientName', 'reportNo', 'caseNo', 'internalId'] })
        if (alive) setCaseHits(rows.slice(0, 8))
      } catch { if (alive) setCaseHits([]) }
    }, 320)
    return () => { alive = false; clearTimeout(t) }
  }, [caseQuery])

  const list = useMemo(() => {
    let base = payments || []
    const term = q.trim()
    if (term) {
      base = base.filter((p) => `${p.patientName} ${p.reportNo} ${p.receiptNo} ${p.cardLabel}`.toLowerCase().includes(term.toLowerCase()))
    }
    if (statusFilter) base = base.filter((p) => p.status === statusFilter)
    if (from) base = base.filter((p) => (p.paidAt || '').slice(0, 10) >= from)
    if (to) base = base.filter((p) => (p.paidAt || '').slice(0, 10) <= to)
    return base
  }, [payments, q, statusFilter, from, to])

  const totals = useMemo(() => financeTotals(list), [list])
  const card = cardOf(pricing?.cards, cardKey)
  const tier = card?.tiers?.[tierIdx] || card?.tiers?.[0]
  const finalAmount = Number(tier?.amount) || 0

  function setTierField(ci, ti, field, value) {
    setDraftCards((prev) => {
      const next = prev.map((c) => ({ ...c, tiers: (c.tiers || []).map((t) => ({ ...t })) }))
      next[ci].tiers[ti][field] = value
      return next
    })
  }
  function setCardField(ci, field, value) {
    setDraftCards((prev) => prev.map((c, i) => (i === ci ? { ...c, [field]: value } : c)))
  }

  async function savePayment() {
    if (!picked) { toast('اختر القضية أولاً', 'error'); return }
    if (!card || !tier) return
    setBusy(true)
    try {
      const row = await createPayment(s.groupId, {
        caseId: picked.id,
        reportNo: picked.reportNo,
        patientName: picked.patientName,
        cardKey: card.key,
        cardLabel: card.label,
        basePrice: card.basePrice,
        tierLabel: tier.label,
        discountPct: tier.pct,
        finalAmount,
        paidAmount: Number(paid) || 0,
        method,
        operatorName: s.personName,
        note,
      })
      setRecordOpen(false)
      setPicked(null)
      setCaseQuery('')
      setPaid('')
      setNote('')
      setReceipt(row)
      toast('تم تسجيل الدفعة', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر تسجيل الدفعة', 'error')
    } finally { setBusy(false) }
  }

  async function savePrices() {
    setBusy(true)
    try {
      await savePricing(s.groupId, draftCards, new Date().toISOString().slice(0, 10))
      const fresh = await loadPricing()
      setPricing(fresh)
      setPriceOpen(false)
      toast('تم حفظ الأسعار — الفواتير السابقة لا تتغير', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر حفظ الأسعار — تحتاج صلاحية مدير', 'error')
    } finally { setBusy(false) }
  }

  return (
    <div className="max-w-7xl mx-auto w-full px-4 md:px-8 py-5 md:py-7">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="font-display font-semibold text-[20px] md:text-[24px] text-primary leading-tight">الحسابات والمدفوعات</h1>
          <p className="text-[12.5px] text-slate-500 mt-0.5">أسعار بطاقات التحليل والخصومات والإيصالات — منفصلة تماماً عن النتائج التحليلية</p>
        </div>
        <div className="flex gap-2">
          {s.isAdmin && (
            <button className="btn-ghost" onClick={() => { setDraftCards(JSON.parse(JSON.stringify(pricing?.cards || []))); setPriceOpen(true) }}>
              <Edit3 size={16} /> تعديل الأسعار
            </button>
          )}
          {s.canWrite && <button className="btn-primary" onClick={() => setRecordOpen(true)}><Plus size={16} /> تسجيل دفعة</button>}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-5">
        <Stat label="إجمالي المستحق" value={EGP(totals.billed)} icon={Receipt} sub={`${totals.count} فاتورة`} />
        <Stat label="المحصَّل" value={EGP(totals.collected)} icon={TrendingUp} tone="teal" sub="المبالغ المسددة فعلياً" />
        <Stat label="المتأخرات" value={EGP(totals.outstanding)} icon={AlertTriangle} sub="مبالغ لم تُسدَّد بعد" />
        <Stat label="نسبة التحصيل" value={totals.billed ? `${Math.round((totals.collected / totals.billed) * 100)}%` : '—'} icon={Wallet} tone="teal" sub="من إجمالي المستحق" />
      </div>

      {pricing && (
        <div className="card p-4 mb-5">
          <SectionHeader title="بطاقات التحليل والأسعار المعتمدة" desc="النسبة محسوبة بدقة عالية وتُعرض بمنزلتين عشريتين، والمبلغ النهائي مقرَّب لأقرب جنيه" />
          <div className="grid md:grid-cols-3 gap-3">
            {pricing.cards.map((c) => (
              <div key={c.key} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[13.5px] font-semibold text-primary">{c.label}</span>
                  <span className="chip bg-slate-100 text-slate-500">{c.panels} لوحات</span>
                </div>
                <div className="space-y-1">
                  {c.tiers.map((t, i) => (
                    <div key={i} className="flex items-center justify-between text-[12.5px]">
                      <span className="text-slate-500">{t.label}</span>
                      <span className="flex items-center gap-2 tabular-nums">
                        {t.pct > 0 && <span className="text-[11px] text-secondary">{formatPct(t.pct)}</span>}
                        <span className="font-semibold text-primary">{EGP(t.amount)}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card p-3.5 md:p-4 mb-4">
        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search size={17} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="inp pr-10" value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث بالاسم، رقم التقرير، رقم الإيصال…" />
            {q && <button onClick={() => setQ('')} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"><X size={16} /></button>}
          </div>
          <div className="grid grid-cols-2 md:flex gap-2">
            <select className="inp md:w-44" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">كل الحالات</option>
              {Object.entries(PAYMENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <input type="date" className="inp md:w-40" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="من" />
            <input type="date" className="inp md:w-40" value={to} onChange={(e) => setTo(e.target.value)} aria-label="إلى" />
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        {loading ? <Spinner /> : !list.length ? (
          <EmptyState icon={Wallet} title="لا توجد مدفوعات" desc="سجّل دفعة من زر «تسجيل دفعة» أو من تبويب الحساب داخل القضية." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px]">
              <thead>
                <tr>
                  <th className="th">الإيصال</th>
                  <th className="th">التاريخ</th>
                  <th className="th">القضية</th>
                  <th className="th">المفحوص</th>
                  <th className="th">البطاقة</th>
                  <th className="th">الخصم</th>
                  <th className="th">المستحق</th>
                  <th className="th">المسدد</th>
                  <th className="th">المتبقي</th>
                  <th className="th">الحالة</th>
                  <th className="th"></th>
                </tr>
              </thead>
              <tbody>
                {list.map((p) => {
                  const st = PAYMENT_STATUS[p.status] || PAYMENT_STATUS.unpaid
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="td font-medium text-primary tabular-nums" style={{ direction: 'ltr', textAlign: 'right' }}>{p.receiptNo}</td>
                      <td className="td text-slate-500 tabular-nums">{p.paidAt ? new Date(p.paidAt).toLocaleDateString('ar-EG-u-nu-latn') : '—'}</td>
                      <td className="td tabular-nums" style={{ direction: 'ltr', textAlign: 'right' }}>{p.reportNo || '—'}</td>
                      <td className="td">{p.patientName || '—'}</td>
                      <td className="td text-slate-600">{p.cardLabel}<span className="block text-[11px] text-slate-400">{p.tierLabel}</span></td>
                      <td className="td tabular-nums text-slate-500">{p.discountPct > 0 ? formatPct(p.discountPct) : '—'}</td>
                      <td className="td tabular-nums">{EGP(p.finalAmount)}</td>
                      <td className="td tabular-nums text-emerald-700">{EGP(p.paidAmount)}</td>
                      <td className="td tabular-nums text-rose-700">{EGP(p.remaining)}</td>
                      <td className="td"><span className={`chip border ${st.tone}`}>{st.label}</span></td>
                      <td className="td"><button className="btn-ghost btn-sm" onClick={() => setReceipt(p)}><Receipt size={13} /> إيصال</button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={recordOpen}
        onClose={() => setRecordOpen(false)}
        title="تسجيل دفعة"
        size="md"
        footer={<><button className="btn-ghost" onClick={() => setRecordOpen(false)}>إلغاء</button><button className="btn-primary" onClick={savePayment} disabled={busy || !picked}>{busy ? 'جارٍ…' : 'حفظ'}</button></>}
      >
        <div className="space-y-3">
          <Field label="القضية">
            {picked ? (
              <div className="flex items-center gap-2 rounded-xl border border-secondary/40 bg-secondary/5 px-3 py-2">
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-medium text-primary">{picked.patientName}</div>
                  <div className="text-[11.5px] text-slate-500 tabular-nums" style={{ direction: 'ltr', textAlign: 'right' }}>{picked.reportNo}</div>
                </div>
                <button className="text-slate-400" onClick={() => setPicked(null)}><X size={15} /></button>
              </div>
            ) : (
              <>
                <input className="inp" value={caseQuery} onChange={(e) => setCaseQuery(e.target.value)} placeholder="ابحث بالاسم أو رقم التقرير…" />
                {caseHits && (
                  <div className="mt-1.5 rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-40 overflow-y-auto">
                    {caseHits.length === 0 && <div className="px-3 py-2 text-[12.5px] text-slate-400">لا نتائج</div>}
                    {caseHits.map((c) => (
                      <button key={c.id} className="w-full text-right px-3 py-2 hover:bg-slate-50" onClick={() => { setPicked(c); setCaseHits(null) }}>
                        <div className="text-[12.5px] text-slate-700">{c.patientName}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums">{c.reportNo} · {c.authority || '—'}</div>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </Field>
          <Field label="البطاقة">
            <select className="inp" value={cardKey} onChange={(e) => { setCardKey(e.target.value); setTierIdx(0) }}>
              {(pricing?.cards || []).map((c) => <option key={c.key} value={c.key}>{c.label} — {EGP(c.basePrice)}</option>)}
            </select>
          </Field>
          <div className="space-y-1.5">
            {(card?.tiers || []).map((t, i) => (
              <button key={i} onClick={() => setTierIdx(i)}
                className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-[13px] ${tierIdx === i ? 'border-secondary bg-secondary/5 text-secondary font-medium' : 'border-slate-200 text-slate-600'}`}>
                <span>{t.label}</span>
                <span className="flex items-center gap-2 tabular-nums">
                  {t.pct > 0 && <span className="text-[11px] text-slate-400">{formatPct(t.pct)}</span>}
                  <span className="font-semibold">{EGP(t.amount)}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="المبلغ المسدد">
              <input className="inp tabular-nums" type="number" min="0" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder="0" />
            </Field>
            <Field label="طريقة الدفع">
              <select className="inp" value={method} onChange={(e) => setMethod(e.target.value)}>
                {PAYMENT_METHODS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
              </select>
            </Field>
          </div>
          <div className="flex gap-2">
            <button className="btn-ghost btn-sm flex-1" onClick={() => setPaid(String(finalAmount))}>سداد كامل ({EGP(finalAmount)})</button>
            <button className="btn-ghost btn-sm flex-1" onClick={() => setPaid('0')}>آجل</button>
          </div>
          <Field label="ملاحظة"><input className="inp" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        </div>
      </Modal>

      <Modal
        open={priceOpen}
        onClose={() => setPriceOpen(false)}
        title="تعديل أسعار البطاقات"
        subtitle="الفواتير السابقة تحتفظ بأسعارها المحفوظة"
        size="lg"
        footer={<><button className="btn-ghost" onClick={() => setPriceOpen(false)}>إلغاء</button><button className="btn-primary" onClick={savePrices} disabled={busy}><Save size={15} /> حفظ الأسعار</button></>}
      >
        <div className="space-y-4">
          {(draftCards || []).map((c, ci) => (
            <div key={c.key} className="rounded-xl border border-slate-200 p-3">
              <div className="flex items-center gap-2 mb-2">
                <input className="inp text-[13px] flex-1" value={c.label} onChange={(e) => setCardField(ci, 'label', e.target.value)} />
                <div className="text-[12px] text-slate-500 whitespace-nowrap">السعر الأساسي</div>
                <input className="inp w-24 tabular-nums" type="number" value={c.basePrice} onChange={(e) => setCardField(ci, 'basePrice', e.target.value)} />
              </div>
              <div className="grid sm:grid-cols-3 gap-2">
                {(c.tiers || []).map((t, ti) => (
                  <div key={ti} className="rounded-lg bg-slate-50 p-2">
                    <input className="inp text-[12.5px] mb-1.5" value={t.label} onChange={(e) => setTierField(ci, ti, 'label', e.target.value)} />
                    <input className="inp text-[12.5px] tabular-nums" type="number" value={t.amount} onChange={(e) => setTierField(ci, ti, 'amount', e.target.value)} />
                    <div className="text-[11px] text-secondary mt-1 tabular-nums">
                      {formatPct(((Number(c.basePrice) - Number(t.amount)) / Math.max(1, Number(c.basePrice))) * 100)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Modal>

      {receipt && <ReceiptModal payment={receipt} onClose={() => setReceipt(null)} />}
    </div>
  )
}
