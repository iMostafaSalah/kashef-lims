// طبقة الحسابات والمدفوعات — أسعار البطاقات، الدفعات، والإيصالات
import { db } from './lib/db'
import { DEFAULT_PRICE_CARDS } from './constants'

const SHARED = { visibleTo: 'group' }
const opts = (groupId, extra) => ({ groupId, ...SHARED, ...(extra || {}) })

// نسبة الخصم بدقة عالية (تُخزَّن كاملة وتُعرض بمنزلتين عشريتين)
export function discountPct(basePrice, amount) {
  const base = Number(basePrice) || 0
  const amt = Number(amount) || 0
  if (base <= 0 || amt >= base) return 0
  return Number((((base - amt) / base) * 100).toFixed(7))
}

export function formatPct(v) {
  const n = Number(v) || 0
  return `${n.toFixed(2)}%`
}

export const EGP = (v) => `${Math.round(Number(v) || 0).toLocaleString('ar-EG-u-nu-latn')} ج.م`

// ── أسعار البطاقات (قابلة للتعديل من الإدارة مع حفظ التاريخ) ────────────
export async function loadPricing() {
  const row = await db.getShared('labConfig', 'pricing').catch(() => null)
  const cards = Array.isArray(row?.cards) && row.cards.length ? row.cards : DEFAULT_PRICE_CARDS
  return {
    cards: cards.map((c) => ({
      ...c,
      basePrice: Number(c.basePrice) || 0,
      tiers: (c.tiers || []).map((t) => ({ label: t.label, amount: Number(t.amount) || 0, pct: discountPct(c.basePrice, t.amount) })),
    })),
    effectiveFrom: row?.effectiveFrom || null,
    updatedAt: row?.updatedAt || null,
  }
}

export async function savePricing(groupId, cards, effectiveFrom) {
  const clean = (cards || []).map((c) => ({
    key: c.key,
    label: c.label,
    panels: Number(c.panels) || 0,
    basePrice: Math.round(Number(c.basePrice) || 0),
    tiers: (c.tiers || []).map((t) => ({ label: t.label, amount: Math.round(Number(t.amount) || 0) })),
  }))
  return db.upsertShared(
    'labConfig',
    { cards: clean, effectiveFrom: effectiveFrom || new Date().toISOString().slice(0, 10) },
    'pricing',
    opts(groupId, { writableBy: 'members' }),
  )
}

export function cardOf(cards, key) {
  return (cards || []).find((c) => c.key === key) || (cards || [])[0] || null
}

// المبلغ النهائي المستحق يُقرَّب لأقرب جنيه
export function payable(amount) {
  return Math.round(Number(amount) || 0)
}

// ── ترقيم الإيصالات ────────────────────────────────────────────────────
export async function nextReceiptNo(groupId) {
  const period = new Date().toISOString().slice(0, 7)
  const id = `receipt-${period}`
  let row = await db.getShared('labCounters', id)
  if (!row) {
    try {
      row = await db.insertShared('labCounters', { period, last: 0 }, id, opts(groupId))
    } catch {
      row = await db.getShared('labCounters', id)
      if (!row) throw new Error('تعذّر تهيئة عدّاد الإيصالات')
    }
  }
  const updated = await db.incrementShared('labCounters', id, 'last', 1)
  const seq = Number(updated?.last ?? 1)
  return { seq, receiptNo: `RCP-${period.replace('-', '')}-${String(seq).padStart(4, '0')}` }
}

// ── حالة السداد ────────────────────────────────────────────────────────
export function statusOf(finalAmount, paidAmount, override) {
  if (override === 'refunded' || override === 'cancelled') return override
  const fin = Number(finalAmount) || 0
  const paid = Number(paidAmount) || 0
  if (paid <= 0) return 'unpaid'
  if (paid >= fin) return 'paid'
  return 'partial'
}

export async function createPayment(groupId, data) {
  const { receiptNo } = await nextReceiptNo(groupId)
  const finalAmount = payable(data.finalAmount)
  const paidAmount = Math.max(0, Math.round(Number(data.paidAmount) || 0))
  const row = await db.insertShared(
    'payments',
    {
      caseId: data.caseId,
      reportNo: data.reportNo || '',
      patientName: data.patientName || '',
      cardKey: data.cardKey,
      cardLabel: data.cardLabel,
      basePrice: Math.round(Number(data.basePrice) || 0),
      tierLabel: data.tierLabel || 'السعر الأساسي',
      discountPct: Number(data.discountPct) || 0,
      finalAmount,
      paidAmount,
      remaining: Math.max(0, finalAmount - paidAmount),
      method: data.method || 'cash',
      status: statusOf(finalAmount, paidAmount),
      receiptNo,
      paidAt: new Date().toISOString(),
      operatorName: data.operatorName || '',
      note: data.note || '',
    },
    undefined,
    opts(groupId),
  )
  return row
}

export async function addInstalment(groupId, payment, amount, method, operatorName, note) {
  const paid = Math.max(0, Math.round((Number(payment.paidAmount) || 0) + (Number(amount) || 0)))
  const finalAmount = Number(payment.finalAmount) || 0
  const updated = await db.updateShared('payments', payment.id, {
    paidAmount: paid,
    remaining: Math.max(0, finalAmount - paid),
    status: statusOf(finalAmount, paid),
    lastPaidAt: new Date().toISOString(),
  })
  await db.insertShared(
    'paymentLines',
    {
      paymentId: payment.id,
      caseId: payment.caseId,
      amount: Math.round(Number(amount) || 0),
      method,
      operatorName,
      note: note || '',
      at: new Date().toISOString(),
    },
    undefined,
    opts(groupId),
  )
  return updated
}

export async function setPaymentStatus(id, status) {
  return db.updateShared('payments', id, { status })
}

// حالة السداد لكل قضية — مفتاحها معرّف القضية
export function paymentSummaryByCase(payments) {
  const map = new Map()
  for (const p of payments || []) {
    const cur = map.get(p.caseId)
    const row = {
      status: p.status,
      finalAmount: Number(p.finalAmount) || 0,
      paidAmount: Number(p.paidAmount) || 0,
      remaining: Number(p.remaining) || 0,
      cardLabel: p.cardLabel,
      receiptNo: p.receiptNo,
    }
    if (!cur) map.set(p.caseId, row)
    else {
      const paid = cur.paidAmount + row.paidAmount
      const fin = cur.finalAmount + row.finalAmount
      map.set(p.caseId, {
        status: statusOf(fin, paid),
        finalAmount: fin,
        paidAmount: paid,
        remaining: Math.max(0, fin - paid),
        cardLabel: cur.cardLabel,
        receiptNo: cur.receiptNo,
      })
    }
  }
  return map
}

// ── مؤشرات مالية مجمّعة ────────────────────────────────────────────────
export function financeTotals(payments) {
  let billed = 0
  let collected = 0
  for (const p of payments || []) {
    if (p.status === 'cancelled') continue
    billed += Number(p.finalAmount) || 0
    if (p.status !== 'refunded') collected += Number(p.paidAmount) || 0
  }
  return { billed, collected, outstanding: Math.max(0, billed - collected), count: (payments || []).length }
}
