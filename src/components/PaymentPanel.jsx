import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Wallet, Plus, Printer, FileDown, Receipt, AlertTriangle, X } from 'lucide-react'
import { useLiveShared } from '../lib/useLive'
import { print } from '../lib/print'
import { docs } from '../lib/docs'
import { download } from '../lib/download'
import { Field, Modal, SectionHeader, Spinner, toast } from '../components/ui'
import ReceiptSheet from '../components/ReceiptSheet'
import { PAYMENT_METHODS, PAYMENT_STATUS } from '../constants'
import { EGP, cardOf, createPayment, formatPct, loadPricing, paymentSummaryByCase, addInstalment } from '../finance'
import { loadConfig } from '../data'

export function PaymentBadge({ summary }) {
  if (!summary) return <span className="chip bg-slate-50 text-slate-400 border border-slate-200">لا توجد فاتورة</span>
  const st = PAYMENT_STATUS[summary.status] || PAYMENT_STATUS.unpaid
  return <span className={`chip border ${st.tone}`}>{st.label}</span>
}

export default function PaymentPanel({ caseRow, s }) {
  const [pricing, setPricing] = useState(null)
  const [lab, setLab] = useState({})
  const [open, setOpen] = useState(false)
  const [cardKey, setCardKey] = useState('')
  const [tierIdx, setTierIdx] = useState(0)
  const [paidAmount, setPaidAmount] = useState('')
  const [method, setMethod] = useState('cash')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [topUp, setTopUp] = useState(null)
  const { data: payments, loading } = useLiveShared('payments', { filters: { caseId: caseRow.id }, order: '-createdAt' })

  useEffect(() => {
    loadPricing().then((p) => {
      setPricing(p)
      setCardKey(p.cards[0]?.key || '')
    }).catch(() => {})
    loadConfig().then((c) => setLab(c?.lab || {})).catch(() => {})
  }, [])

  const card = useMemo(() => cardOf(pricing?.cards, cardKey), [pricing, cardKey])
  const tier = card?.tiers?.[tierIdx] || card?.tiers?.[0]
  const finalAmount = Number(tier?.amount) || 0
  const summary = useMemo(() => paymentSummaryByCase(payments || []).get(caseRow.id), [payments, caseRow.id])

  async function save() {
    if (!s.canWrite) { toast('لا تملك صلاحية تسجيل المدفوعات', 'error'); return }
    if (!card || !tier) return
    if (!paidAmount || Number(paidAmount) < 0) { toast('أدخل المبلغ المسدد', 'error'); return }
    setBusy(true)
    try {
      const row = await createPayment(s.groupId, {
        caseId: caseRow.id,
        reportNo: caseRow.reportNo,
        patientName: caseRow.patientName,
        cardKey: card.key,
        cardLabel: card.label,
        basePrice: card.basePrice,
        tierLabel: tier.label,
        discountPct: tier.pct,
        finalAmount,
        paidAmount: Number(paidAmount),
        method,
        operatorName: s.personName,
        note,
      })
      setOpen(false)
      setPaidAmount('')
      setNote('')
      setReceipt(row)
      toast('تم تسجيل الدفعة وإصدار الإيصال', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر تسجيل الدفعة — تحقق من صلاحيتك', 'error')
    } finally { setBusy(false) }
  }

  async function saveTopUp() {
    if (!topUp) return
    setBusy(true)
    try {
      await addInstalment(s.groupId, topUp.payment, Number(topUp.amount) || 0, topUp.method, s.personName, '')
      toast('تم تسجيل السداد الإضافي', 'success')
      setTopUp(null)
    } catch (e) {
      toast(e?.say || 'تعذّر تسجيل السداد — يحتاج صلاحية كيميائي أو مدير', 'error')
    } finally { setBusy(false) }
  }

  return (
    <div className="space-y-4">
      <div className="card p-4 md:p-5">
        <SectionHeader
          title="الحساب والمدفوعات"
          icon={Wallet}
          desc="الأسعار تُقرَّب لأقرب جنيه، وحالة السداد لا تؤثر على النتائج التحليلية"
          action={s.canWrite && (
            <button className="btn-primary btn-sm" onClick={() => setOpen(true)}><Plus size={15} /> تسجيل دفعة</button>
          )}
        />

        {summary ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <div className="rounded-xl bg-slate-50 px-3 py-2">
              <div className="text-[11px] text-slate-500">المستحق</div>
              <div className="font-semibold text-primary tabular-nums">{EGP(summary.finalAmount)}</div>
            </div>
            <div className="rounded-xl bg-emerald-50 px-3 py-2">
              <div className="text-[11px] text-emerald-700">المسدد</div>
              <div className="font-semibold text-emerald-700 tabular-nums">{EGP(summary.paidAmount)}</div>
            </div>
            <div className="rounded-xl bg-rose-50 px-3 py-2">
              <div className="text-[11px] text-rose-700">المتبقي</div>
              <div className="font-semibold text-rose-700 tabular-nums">{EGP(summary.remaining)}</div>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2">
              <div className="text-[11px] text-slate-500">الحالة</div>
              <div className="mt-0.5"><PaymentBadge summary={summary} /></div>
            </div>
          </div>
        ) : (
          <p className="text-[13px] text-slate-400">لم تُسجَّل أي دفعة لهذه القضية بعد.</p>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="px-4 pt-4"><SectionHeader title="سجل الدفعات والإيصالات" icon={Receipt} desc="كل إيصال محفوظ بترقيمه المستقل" /></div>
        {loading ? <Spinner /> : !(payments || []).length ? (
          <p className="px-4 pb-5 text-[13px] text-slate-400">لا توجد دفعات مسجلة.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead>
                <tr>
                  <th className="th">الإيصال</th>
                  <th className="th">البطاقة</th>
                  <th className="th">المستحق</th>
                  <th className="th">المسدد</th>
                  <th className="th">المتبقي</th>
                  <th className="th">الطريقة</th>
                  <th className="th">التاريخ</th>
                  <th className="th">الحالة</th>
                  <th className="th"></th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => {
                  const st = PAYMENT_STATUS[p.status] || PAYMENT_STATUS.unpaid
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="td font-medium text-primary tabular-nums" style={{ direction: 'ltr', textAlign: 'right' }}>{p.receiptNo}</td>
                      <td className="td">{p.cardLabel}<span className="block text-[11px] text-slate-400">{p.tierLabel}</span></td>
                      <td className="td tabular-nums">{EGP(p.finalAmount)}</td>
                      <td className="td tabular-nums text-emerald-700">{EGP(p.paidAmount)}</td>
                      <td className="td tabular-nums text-rose-700">{EGP(p.remaining)}</td>
                      <td className="td text-slate-500">{PAYMENT_METHODS.find((m) => m.key === p.method)?.label || p.method}</td>
                      <td className="td text-slate-500 tabular-nums">{p.paidAt ? new Date(p.paidAt).toLocaleDateString('ar-EG-u-nu-latn') : '—'}</td>
                      <td className="td"><span className={`chip border ${st.tone}`}>{st.label}</span></td>
                      <td className="td">
                        <div className="flex gap-1.5">
                          <button className="btn-ghost btn-sm" onClick={() => setReceipt(p)}><Printer size={13} /> إيصال</button>
                          {p.status !== 'paid' && s.canApprove && (
                            <button className="btn-ghost btn-sm" onClick={() => setTopUp({ payment: p, amount: Math.max(0, Number(p.remaining) || 0), method: 'cash' })}>
                              سداد
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="تسجيل دفعة جديدة"
        subtitle={`${caseRow.patientName} — ${caseRow.reportNo}`}
        size="md"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setOpen(false)}>إلغاء</button>
            <button className="btn-primary" onClick={save} disabled={busy}>{busy ? 'جارٍ…' : 'حفظ وإصدار الإيصال'}</button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="نوع بطاقة التحليل">
            <select className="inp" value={cardKey} onChange={(e) => { setCardKey(e.target.value); setTierIdx(0) }}>
              {(pricing?.cards || []).map((c) => <option key={c.key} value={c.key}>{c.label} — {EGP(c.basePrice)}</option>)}
            </select>
          </Field>
          <Field label="الخصم المطبَّق">
            <div className="space-y-1.5">
              {(card?.tiers || []).map((t, i) => (
                <button
                  key={t.label + i}
                  onClick={() => setTierIdx(i)}
                  className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-[13px] transition ${
                    tierIdx === i ? 'border-secondary bg-secondary/5 text-secondary font-medium' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span>{t.label}</span>
                  <span className="flex items-center gap-2 tabular-nums">
                    <span className="text-slate-400 text-[11.5px]">{t.pct > 0 ? formatPct(t.pct) : '—'}</span>
                    <span className="font-semibold">{EGP(t.amount)}</span>
                  </span>
                </button>
              ))}
            </div>
          </Field>
          <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] flex items-center justify-between">
            <span className="text-slate-500">المبلغ المستحق (مقرَّب)</span>
            <span className="font-display font-semibold text-primary tabular-nums">{EGP(finalAmount)}</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="المبلغ المسدد">
              <input className="inp tabular-nums" type="number" min="0" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} placeholder="0" />
            </Field>
            <Field label="طريقة الدفع">
              <select className="inp" value={method} onChange={(e) => setMethod(e.target.value)}>
                {PAYMENT_METHODS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
              </select>
            </Field>
          </div>
          <div className="flex gap-2">
            <button className="btn-ghost btn-sm flex-1" onClick={() => setPaidAmount(String(finalAmount))}>سداد كامل</button>
            <button className="btn-ghost btn-sm flex-1" onClick={() => setPaidAmount('0')}>بدون سداد الآن</button>
          </div>
          <Field label="ملاحظة (تظهر على الإيصال)">
            <input className="inp" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <p className="text-[11.5px] text-slate-400 leading-relaxed">
            المبلغ النهائي يُحفظ كما ظهر عند التسجيل، فلا تتغيّر الفواتير السابقة عند تعديل الأسعار لاحقاً.
          </p>
        </div>
      </Modal>

      <Modal
        open={!!topUp}
        onClose={() => setTopUp(null)}
        title="سداد مبلغ إضافي"
        size="sm"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setTopUp(null)}>إلغاء</button>
            <button className="btn-primary" onClick={saveTopUp} disabled={busy}>حفظ</button>
          </>
        }
      >
        {topUp && (
          <div className="space-y-3">
            <div className="text-[12.5px] text-slate-500">المتبقي: <span className="font-semibold text-rose-700">{EGP(topUp.payment.remaining)}</span></div>
            <Field label="المبلغ">
              <input className="inp tabular-nums" type="number" value={topUp.amount} onChange={(e) => setTopUp({ ...topUp, amount: e.target.value })} />
            </Field>
            <Field label="طريقة الدفع">
              <select className="inp" value={topUp.method} onChange={(e) => setTopUp({ ...topUp, method: e.target.value })}>
                {PAYMENT_METHODS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
              </select>
            </Field>
          </div>
        )}
      </Modal>

      {receipt && <ReceiptModal payment={receipt} lab={lab} onClose={() => setReceipt(null)} />}
    </div>
  )
}

// نافذة الإيصال — طباعة وتصدير PDF من نفس العنصر
export function ReceiptModal({ payment, onClose, lab = {} }) {
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)

  async function pdf() {
    if (!ref.current) return
    setBusy(true)
    try {
      const name = `receipt-${String(payment.receiptNo || 'x').replace(/[^\w-]/g, '')}.pdf`
      const file = await docs.pdfFromElement(ref.current, { size: 'A4', margin: '0', fit: 'page', filename: name })
      await download.saveFile(file, name)
      toast('تم تصدير الإيصال', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر تصدير الإيصال', 'error')
    } finally { setBusy(false) }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[60] bg-primary/50 backdrop-blur-[2px] overflow-y-auto"
      style={{ height: 'var(--visual-height, 100dvh)' }}
    >
      <div className="max-w-[210mm] mx-auto my-4 px-2">
        <div className="flex items-center gap-2 mb-2 sticky top-0 z-10 bg-white/95 rounded-xl px-3 py-2 shadow">
          <span className="flex-1 text-[13px] font-semibold text-primary">إيصال {payment.receiptNo}</span>
          <button className="btn-ghost btn-sm" onClick={() => ref.current && print.printElement(ref.current, { title: `إيصال ${payment.receiptNo}`, size: 'A4', margin: '0', fit: 'page' })}>
            <Printer size={14} /> طباعة
          </button>
          <button className="btn-primary btn-sm" onClick={pdf} disabled={busy}><FileDown size={14} /> {busy ? '…' : 'PDF'}</button>
          <button className="btn-ghost btn-sm" onClick={onClose}><X size={14} /> إغلاق</button>
        </div>
        <div ref={ref} className="bg-white shadow-xl rounded-lg overflow-hidden">
          <ReceiptSheet payment={payment} lab={lab} />
        </div>
      </div>
    </div>,
    document.getElementById('app-shell') || document.body,
  )
}
