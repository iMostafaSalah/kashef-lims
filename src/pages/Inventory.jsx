import React, { useEffect, useMemo, useState } from 'react'
import {
  Boxes, Plus, PackagePlus, PackageMinus, AlertTriangle, CalendarClock, FileSpreadsheet,
  Search, Check, ClipboardList, Layers, Trash2,
} from 'lucide-react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { docs } from '../lib/docs'
import { download } from '../lib/download'
import { useSession } from '../hooks/useSession'
import { Field, Modal, SectionHeader, Spinner, Stat, EmptyState, toast } from '../components/ui'
import { INVENTORY_CATEGORIES, INVENTORY_CATEGORY_MAP, TEST_MAP, CARD_USAGE_STATES } from '../constants'

const TABS = [
  { key: 'items', label: 'الأصناف والأرصدة', icon: Boxes },
  { key: 'usage', label: 'صرف واستهلاك البطاقات', icon: Layers },
  { key: 'audit', label: 'الجرد الشهري', icon: ClipboardList },
]

const today = () => new Date().toISOString().slice(0, 10)
const monthNow = () => new Date().toISOString().slice(0, 7)

export default function Inventory() {
  const s = useSession()
  const [tab, setTab] = useState('items')
  const { data: items, loading } = useLiveShared('inventoryItems', { order: 'name', limit: 300 })
  const { data: moves } = useLiveShared('inventoryMoves', { order: '-at', limit: 200 })
  const { data: usage } = useLiveShared('cardUsage', { order: '-createdAt', limit: 400 })
  const { data: audits } = useLiveShared('inventoryAudits', { order: '-createdAt', limit: 50 })
  const [q, setQ] = useState('')
  const [itemModal, setItemModal] = useState(null)
  const [moveModal, setMoveModal] = useState(null)
  const [busy, setBusy] = useState(false)
  const [month, setMonth] = useState(monthNow())
  const [authority, setAuthority] = useState('')
  const [counts, setCounts] = useState({})
  const [explain, setExplain] = useState('')
  const [caseQuery, setCaseQuery] = useState('')
  const [caseHits, setCaseHits] = useState(null)
  const [pickedCase, setPickedCase] = useState(null)

  const canManage = s.canApprove
  const list = useMemo(() => {
    const term = q.trim().toLowerCase()
    let base = items || []
    if (term) base = base.filter((i) => `${i.name} ${i.supplier} ${i.lot} ${i.location}`.toLowerCase().includes(term))
    return base
  }, [items, q])

  const lowStock = (items || []).filter((i) => Number(i.balance) <= Number(i.reorderLevel || 0))
  const expiring = (items || []).filter((i) => i.expiry && i.expiry <= new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10))

  async function saveItem() {
    const it = itemModal
    if (!it?.name) { toast('أدخل اسم الصنف', 'error'); return }
    setBusy(true)
    try {
      const opening = Number(it.opening) || 0
      const received = Number(it.received) || 0
      const used = Number(it.used) || 0
      const balance = it.id ? Number(it.balance) : opening + received - used
      const payload = {
        name: it.name,
        category: it.category || 'consumable',
        unit: it.unit || 'وحدة',
        opening,
        received,
        used,
        balance,
        reorderLevel: Number(it.reorderLevel) || 0,
        expiry: it.expiry || '',
        lot: it.lot || '',
        supplier: it.supplier || '',
        location: it.location || '',
        note: it.note || '',
        groupId: s.groupId,
      }
      if (it.id) await db.updateShared('inventoryItems', it.id, payload)
      else await db.insertShared('inventoryItems', payload, undefined, { groupId: s.groupId, visibleTo: 'group' })
      setItemModal(null)
      toast('تم حفظ الصنف', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر حفظ الصنف — تحتاج صلاحية كيميائي أو مدير', 'error')
    } finally { setBusy(false) }
  }

  async function doMove() {
    const m = moveModal
    if (!m?.item) return
    const qty = Math.abs(Number(m.qty) || 0)
    if (!qty) { toast('أدخل كمية صحيحة', 'error'); return }
    setBusy(true)
    try {
      if (m.type === 'receive') {
        await db.incrementShared('inventoryItems', m.item.id, 'received', qty)
        await db.incrementShared('inventoryItems', m.item.id, 'balance', qty)
      } else if (m.type === 'consume') {
        await db.incrementShared('inventoryItems', m.item.id, 'used', qty)
        await db.incrementShared('inventoryItems', m.item.id, 'balance', -qty)
      } else {
        await db.incrementShared('inventoryItems', m.item.id, 'balance', -qty)
      }
      await db.insertShared(
        'inventoryMoves',
        {
          itemId: m.item.id,
          itemName: m.item.name,
          category: m.item.category,
          type: m.type,
          qty,
          caseId: m.caseId || null,
          reportNo: m.reportNo || '',
          byName: s.personName,
          note: m.note || '',
          at: new Date().toISOString(),
          groupId: s.groupId,
        },
        undefined,
        { groupId: s.groupId, visibleTo: 'group' },
      )
      setMoveModal(null)
      toast('تم تسجيل الحركة وتحديث الرصيد', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر تسجيل الحركة', 'error')
    } finally { setBusy(false) }
  }

  // ── صرف واستهلاك البطاقات ───────────────────────────────────────────
  useEffect(() => {
    const term = caseQuery.trim()
    if (term.length < 2) { setCaseHits(null); return }
    let alive = true
    const t = setTimeout(async () => {
      try {
        const rows = await db.searchShared('labCases', term, { fields: ['patientName', 'reportNo', 'caseNo'] })
        if (alive) setCaseHits(rows.slice(0, 8))
      } catch { if (alive) setCaseHits([]) }
    }, 320)
    return () => { alive = false; clearTimeout(t) }
  }, [caseQuery])

  const caseUsage = useMemo(
    () => (usage || []).filter((u) => pickedCase && u.caseId === pickedCase.id),
    [usage, pickedCase],
  )

  async function setUsageState(cardCode, state) {
    if (!pickedCase) return
    if (state === 'consumed' && !canManage) { toast('تأكيد الاستهلاك يحتاج صلاحية كيميائي أو مدير', 'error'); return }
    setBusy(true)
    try {
      const existing = caseUsage.find((u) => u.cardCode === cardCode)
      const payload = { status: state, at: new Date().toISOString(), byName: s.personName }
      if (existing) {
        await db.updateShared('cardUsage', existing.id, payload)
      } else {
        const row = await db.insertShared(
          'cardUsage',
          {
            caseId: pickedCase.id,
            reportNo: pickedCase.reportNo,
            authority: pickedCase.authority || '',
            cardCode,
            cardLabel: TEST_MAP[cardCode]?.nameAr || cardCode,
            status: state,
            byName: s.personName,
            at: new Date().toISOString(),
            groupId: s.groupId,
          },
          undefined,
          { groupId: s.groupId, visibleTo: 'group' },
        )
        if (state === 'consumed') await deductCard(cardCode, row.id)
      }
      if (existing && state === 'consumed' && !existing.deducted) {
        await deductCard(cardCode, existing.id)
      }
      toast('تم تحديث حالة البطاقة', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر تحديث حالة البطاقة', 'error')
    } finally { setBusy(false) }
  }

  // خصم المخزون مرة واحدة فقط عند أول تأكيد للاستهلاك
  // الحماية: نُثبّت علامة "خُصمت" على سجل الاستخدام أولاً (expect) — أي محاولة ثانية
  // لنفس السجل تفشل قبل أن تمسّ رصيد المخزون، فلا خصم مزدوج.
  async function deductCard(cardCode, usageId) {
    const cardItems = (items || []).filter((i) => (i.category || '').startsWith('card'))
    const target = cardItems.find((i) => i.cardCode === cardCode) || cardItems[0]
    if (!target) return
    try {
      await db.updateShared(
        'cardUsage',
        usageId,
        { deducted: true, itemId: target.id },
        { expect: { deducted: { ne: true } } },
      )
    } catch (e) {
      if (e?.code === 'EXPECT_FAILED') return // خُصمت بالفعل من محاولة أخرى
      throw e
    }
    await db.incrementShared('inventoryItems', target.id, 'used', 1)
    await db.incrementShared('inventoryItems', target.id, 'balance', -1)
    await db.insertShared(
      'inventoryMoves',
      {
        itemId: target.id,
        itemName: target.name,
        category: target.category,
        type: 'consume',
        qty: 1,
        caseId: pickedCase?.id || null,
        reportNo: pickedCase?.reportNo || '',
        byName: s.personName,
        note: `استهلاك ${TEST_MAP[cardCode]?.abbr || cardCode}`,
        at: new Date().toISOString(),
        groupId: s.groupId,
      },
      undefined,
      { groupId: s.groupId, visibleTo: 'group' },
    )
  }

  // ── الجرد الشهري ────────────────────────────────────────────────────
  const [auditData, setAuditData] = useState(null)
  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const start = `${month}-01`
        const end = `${month}-31`
        const cases = await db.selectShared('labCases', { regDate: { gte: start, lte: end } }, { limit: 1000 })
        const filtered = authority ? cases.filter((c) => c.authority === authority) : cases
        const theoretical = filtered.reduce((n, c) => n + ((c.testIds || []).length), 0)
        const recorded = (usage || []).filter(
          (u) => u.status === 'consumed' && (u.at || '').slice(0, 7) === month && (!authority || u.authority === authority),
        )
        const movesInMonth = (moves || []).filter((m) => (m.at || '').slice(0, 7) === month)
        if (alive) setAuditData({ cases: filtered.length, theoretical, recorded: recorded.length, movesInMonth })
      } catch {
        if (alive) setAuditData({ cases: 0, theoretical: 0, recorded: 0, movesInMonth: [] })
      }
    }
    load()
    return () => { alive = false }
  }, [month, authority, usage, moves])

  async function saveAudit() {
    setBusy(true)
    try {
      const lines = (items || []).map((i) => {
        const phys = counts[i.id] === '' || counts[i.id] == null ? null : Number(counts[i.id])
        return {
          itemId: i.id,
          name: i.name,
          system: Number(i.balance) || 0,
          physical: phys,
          diff: phys == null ? null : phys - (Number(i.balance) || 0),
        }
      })
      const diffs = lines.filter((l) => l.diff != null && l.diff !== 0)
      if (diffs.length && !explain.trim()) { toast('اكتب تفسيراً للفروق قبل الحفظ', 'error'); setBusy(false); return }
      await db.insertShared(
        'inventoryAudits',
        {
          month,
          authority: authority || 'الكل',
          cases: auditData?.cases || 0,
          theoretical: auditData?.theoretical || 0,
          recorded: auditData?.recorded || 0,
          lines,
          discrepancies: diffs.length,
          explanation: explain,
          byName: s.personName,
          at: new Date().toISOString(),
          groupId: s.groupId,
        },
        undefined,
        { groupId: s.groupId, visibleTo: 'group' },
      )
      setExplain('')
      setCounts({})
      toast('تم حفظ محضر الجرد الشهري', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر حفظ الجرد', 'error')
    } finally { setBusy(false) }
  }

  async function exportAudit() {
    try {
      const file = await docs.xlsx({
        sheets: [
          {
            name: 'الأصناف',
            columns: [
              { header: 'الصنف', key: 'name' }, { header: 'التصنيف', key: 'cat' },
              { header: 'الرصيد', key: 'balance' }, { header: 'حد الطلب', key: 'reorder' },
              { header: 'الصلاحية', key: 'expiry' },
            ],
            rows: (items || []).map((i) => ({
              name: i.name,
              cat: INVENTORY_CATEGORY_MAP[i.category] || i.category,
              balance: Number(i.balance) || 0,
              reorder: Number(i.reorderLevel) || 0,
              expiry: i.expiry || '',
            })),
          },
          {
            name: 'الحركات',
            columns: [
              { header: 'التاريخ', key: 'at' }, { header: 'الصنف', key: 'item' },
              { header: 'النوع', key: 'type' }, { header: 'الكمية', key: 'qty' },
              { header: 'القضية', key: 'rep' }, { header: 'المنفّذ', key: 'by' },
            ],
            rows: (moves || []).map((m) => ({
              at: (m.at || '').slice(0, 16).replace('T', ' '),
              item: m.itemName,
              type: m.type,
              qty: m.qty,
              rep: m.reportNo || '',
              by: m.byName || '',
            })),
          },
          {
            name: 'الجرد الشهري',
            columns: [
              { header: 'الشهر', key: 'month' }, { header: 'الجهة', key: 'auth' },
              { header: 'عدد القضايا', key: 'cases' }, { header: 'بطاقات نظرية', key: 'theo' },
              { header: 'بطاقات مستهلكة', key: 'rec' }, { header: 'فروق', key: 'd' },
              { header: 'التفسير', key: 'exp' },
            ],
            rows: (audits || []).map((a) => ({
              month: a.month, auth: a.authority, cases: a.cases, theo: a.theoretical,
              rec: a.recorded, d: a.discrepancies, exp: a.explanation || '',
            })),
          },
        ],
      }, { filename: `inventory-audit-${month}.xlsx` })
      await download.saveFile(file, `inventory-audit-${month}.xlsx`)
      toast('تم تصدير ملف Excel', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر التصدير', 'error')
    }
  }

  return (
    <div className="max-w-7xl mx-auto w-full px-4 md:px-8 py-5 md:py-7">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="font-display font-semibold text-[20px] md:text-[24px] text-primary leading-tight">المخزون والجرد</h1>
          <p className="text-[12.5px] text-slate-500 mt-0.5">بطاقات التحليل والكواشف والمستهلكات — خصم تلقائي عند تأكيد الاستهلاك فقط</p>
        </div>
        <div className="flex gap-2">
          {canManage && <button className="btn-ghost" onClick={() => setItemModal({ category: 'card7', unit: 'بطاقة', opening: 0 })}><Plus size={16} /> صنف جديد</button>}
          <button className="btn-primary" onClick={exportAudit}><FileSpreadsheet size={16} /> تصدير Excel</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <Stat label="أصناف مسجّلة" value={(items || []).length} icon={Boxes} sub="كل أصناف المخزن" />
        <Stat label="تحت حد الطلب" value={lowStock.length} icon={AlertTriangle} tone="teal" sub="تحتاج إعادة تزويد" />
        <Stat label="قاربت الانتهاء" value={expiring.length} icon={CalendarClock} sub="خلال ٦٠ يوماً" />
        <Stat label="حركات هذا الشهر" value={(auditData?.movesInMonth || []).length} icon={Layers} tone="teal" sub="صرف / توريد / استهلاك" />
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1 mb-4">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12.5px] font-medium transition ${
              tab === t.key ? 'bg-primary text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}>
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'items' && (
        <div className="card overflow-hidden">
          <div className="p-3.5 md:p-4 border-b border-slate-100">
            <div className="relative">
              <Search size={17} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className="inp pr-10" value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث بالصنف أو المورد أو رقم التشغيلة…" />
            </div>
          </div>
          {loading ? <Spinner /> : !list.length ? (
            <EmptyState icon={Boxes} title="لا توجد أصناف" desc="أضف بطاقات التحليل والكواشف لبدء تتبع المخزون." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px]">
                <thead>
                  <tr>
                    <th className="th">الصنف</th>
                    <th className="th">التصنيف</th>
                    <th className="th">افتتاحي</th>
                    <th className="th">وارد</th>
                    <th className="th">مستهلك</th>
                    <th className="th">الرصيد</th>
                    <th className="th">حد الطلب</th>
                    <th className="th">التشغيلة</th>
                    <th className="th">الصلاحية</th>
                    <th className="th"></th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((i) => {
                    const low = Number(i.balance) <= Number(i.reorderLevel || 0)
                    return (
                      <tr key={i.id} className="hover:bg-slate-50/70">
                        <td className="td font-medium text-slate-800">{i.name}<span className="block text-[11px] text-slate-400">{i.supplier || '—'} · {i.location || '—'}</span></td>
                        <td className="td text-slate-500">{INVENTORY_CATEGORY_MAP[i.category] || i.category}</td>
                        <td className="td tabular-nums text-slate-500">{i.opening ?? 0}</td>
                        <td className="td tabular-nums text-slate-500">{i.received ?? 0}</td>
                        <td className="td tabular-nums text-slate-500">{i.used ?? 0}</td>
                        <td className={`td tabular-nums font-semibold ${low ? 'text-rose-700' : 'text-primary'}`}>{i.balance ?? 0} <span className="text-[11px] font-normal text-slate-400">{i.unit}</span></td>
                        <td className="td tabular-nums text-slate-500">{i.reorderLevel ?? 0}</td>
                        <td className="td text-slate-500 text-[12px]" style={{ direction: 'ltr', textAlign: 'right' }}>{i.lot || '—'}</td>
                        <td className="td text-slate-500 tabular-nums">{i.expiry || '—'}</td>
                        <td className="td">
                          <div className="flex gap-1.5">
                            <button className="btn-ghost btn-sm" onClick={() => setMoveModal({ type: 'receive', item: i, qty: 1 })}><PackagePlus size={13} /> توريد</button>
                            <button className="btn-ghost btn-sm" onClick={() => setMoveModal({ type: 'consume', item: i, qty: 1 })}><PackageMinus size={13} /> استهلاك</button>
                            {canManage && <button className="btn-ghost btn-sm" onClick={() => setItemModal({ ...i })}>تعديل</button>}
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
      )}

      {tab === 'usage' && (
        <div className="grid lg:grid-cols-[1fr_1.2fr] gap-4">
          <div className="card p-4">
            <SectionHeader title="اختر القضية" icon={Search} desc="تُخصم البطاقة من المخزون مرة واحدة عند تأكيد الاستهلاك الفعلي" />
            {pickedCase ? (
              <div className="flex items-center gap-2 rounded-xl border border-secondary/40 bg-secondary/5 px-3 py-2">
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-medium text-primary">{pickedCase.patientName}</div>
                  <div className="text-[11.5px] text-slate-500 tabular-nums">{pickedCase.reportNo} · {pickedCase.authority || '—'}</div>
                </div>
                <button className="text-slate-400" onClick={() => setPickedCase(null)}><Trash2 size={14} /></button>
              </div>
            ) : (
              <>
                <input className="inp" value={caseQuery} onChange={(e) => setCaseQuery(e.target.value)} placeholder="ابحث بالاسم أو رقم التقرير…" />
                {caseHits && (
                  <div className="mt-1.5 rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-56 overflow-y-auto">
                    {caseHits.length === 0 && <div className="px-3 py-2 text-[12.5px] text-slate-400">لا نتائج</div>}
                    {caseHits.map((c) => (
                      <button key={c.id} className="w-full text-right px-3 py-2 hover:bg-slate-50" onClick={() => { setPickedCase(c); setCaseHits(null) }}>
                        <div className="text-[12.5px] text-slate-700">{c.patientName}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums">{c.reportNo}</div>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {pickedCase && (
              <div className="mt-3">
                <div className="text-[12px] font-medium text-slate-500 mb-1.5">بطاقات القضية</div>
                {!(pickedCase.testIds || []).length && <p className="text-[12.5px] text-slate-400">لم تُحدَّد طرق فحص لهذه القضية بعد.</p>}
                <div className="space-y-2">
                  {(pickedCase.testIds || []).map((code) => {
                    const cur = caseUsage.find((u) => u.cardCode === code)
                    const st = cur?.status || 'selected'
                    return (
                      <div key={code} className="rounded-xl border border-slate-200 p-2.5">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[12.5px] text-slate-700">{TEST_MAP[code]?.nameAr || code}</span>
                          {cur?.deducted && <span className="chip bg-emerald-50 text-emerald-700 text-[10.5px]">خُصمت من المخزون</span>}
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                          {CARD_USAGE_STATES.map((stt) => (
                            <button key={stt.key} disabled={busy}
                              onClick={() => setUsageState(code, stt.key)}
                              className={`rounded-lg border px-1.5 py-1.5 text-[11px] transition ${
                                st === stt.key ? 'border-secondary bg-secondary/10 text-secondary font-medium' : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                              }`}>
                              {stt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="card overflow-hidden">
            <div className="px-4 pt-4"><SectionHeader title="سجل صرف البطاقات" icon={Layers} desc="مختارة ← مصروفة ← مستهلكة / تالفة" /></div>
            {!(usage || []).length ? (
              <EmptyState icon={Layers} title="لا حركات صرف" desc="ستظهر هنا حالة بطاقات كل قضية." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px]">
                  <thead>
                    <tr><th className="th">القضية</th><th className="th">البطاقة</th><th className="th">الحالة</th><th className="th">المنفّذ</th><th className="th">التاريخ</th></tr>
                  </thead>
                  <tbody>
                    {usage.slice(0, 60).map((u) => {
                      const st = CARD_USAGE_STATES.find((x) => x.key === u.status) || CARD_USAGE_STATES[0]
                      return (
                        <tr key={u.id}>
                          <td className="td tabular-nums text-[12px]" style={{ direction: 'ltr', textAlign: 'right' }}>{u.reportNo || '—'}</td>
                          <td className="td text-slate-600">{u.cardLabel || u.cardCode}</td>
                          <td className="td"><span className={`chip ${st.tone}`}>{st.label}</span></td>
                          <td className="td text-slate-500">{u.byName || '—'}</td>
                          <td className="td text-slate-500 tabular-nums text-[12px]">{u.at ? new Date(u.at).toLocaleDateString('ar-EG-u-nu-latn') : '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="space-y-4">
          <div className="card p-4">
            <SectionHeader title="الجرد الشهري والمطابقة" icon={ClipboardList} desc="مقارنة الاستهلاك النظري مقابل المسجّل فعلياً مقابل الجرد الفعلي" />
            <div className="grid sm:grid-cols-3 gap-3 mb-4">
              <Field label="الشهر">
                <input type="month" className="inp" value={month} onChange={(e) => setMonth(e.target.value)} />
              </Field>
              <Field label="الجهة المحيلة">
                <select className="inp" value={authority} onChange={(e) => setAuthority(e.target.value)}>
                  <option value="">الكل (مدني + نيابة + طوارئ)</option>
                  <option value="مدني">مدني</option>
                  <option value="نيابة">نيابة</option>
                  <option value="طوارئ">طوارئ</option>
                </select>
              </Field>
              <div className="rounded-xl bg-slate-50 px-3 py-2 self-end">
                <div className="text-[11px] text-slate-500">بطاقات مُسجَّلة كمستهلكة</div>
                <div className="font-semibold text-primary tabular-nums">{auditData?.recorded ?? '—'}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Stat label="قضايا الشهر" value={auditData?.cases ?? '—'} icon={ClipboardList} sub={authority || 'كل الجهات'} />
              <Stat label="بطاقات نظرية" value={auditData?.theoretical ?? '—'} icon={Layers} tone="teal" sub="مجموع طرق الفحص للقضايا" />
              <Stat label="مستهلك مسجَّل" value={auditData?.recorded ?? '—'} icon={Check} sub="بتأكيد الاستهلاك" />
              <Stat label="فرق" value={auditData ? Math.abs((auditData.theoretical || 0) - (auditData.recorded || 0)) : '—'} icon={AlertTriangle} tone="teal" sub="يحتاج تفسيراً" />
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="px-4 pt-4"><SectionHeader title="الجرد الفعلي" icon={Boxes} desc="أدخل العدد الموجود فعلياً — الفرق يُحسب آلياً ويحتاج تفسيراً مكتوباً" /></div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead>
                  <tr><th className="th">الصنف</th><th className="th">رصيد النظام</th><th className="th">الجرد الفعلي</th><th className="th">الفرق</th></tr>
                </thead>
                <tbody>
                  {(items || []).map((i) => {
                    const v = counts[i.id]
                    const diff = v === '' || v == null ? null : Number(v) - (Number(i.balance) || 0)
                    return (
                      <tr key={i.id}>
                        <td className="td text-slate-700">{i.name}</td>
                        <td className="td tabular-nums text-slate-500">{i.balance ?? 0}</td>
                        <td className="td">
                          <input className="inp py-1 text-[13px] tabular-nums w-24" type="number" value={v ?? ''}
                            onChange={(e) => setCounts({ ...counts, [i.id]: e.target.value })} placeholder="—" />
                        </td>
                        <td className={`td tabular-nums font-medium ${diff === 0 ? 'text-emerald-700' : diff ? 'text-rose-700' : 'text-slate-400'}`}>
                          {diff == null ? '—' : diff > 0 ? `+${diff}` : diff}
                        </td>
                      </tr>
                    )
                  })}
                  {!(items || []).length && <tr><td className="td text-slate-400" colSpan={4}>لا أصناف مسجلة.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="p-4 border-t border-slate-100">
              <Field label="تفسير الفروق (إلزامي عند وجود فرق)">
                <textarea className="inp min-h-[70px]" value={explain} onChange={(e) => setExplain(e.target.value)} placeholder="اذكر سبب الفروق: تلف، خطأ تسجيل، فرق تشغيلة…" />
              </Field>
              <div className="flex gap-2 mt-3">
                <button className="btn-primary" onClick={saveAudit} disabled={busy || !canManage}><Check size={15} /> حفظ محضر الجرد</button>
                {!canManage && <span className="text-[12px] text-slate-400 self-center">الحفظ متاح لكيميائي المراجعة أو المدير.</span>}
              </div>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="px-4 pt-4"><SectionHeader title="محاضر الجرد السابقة" icon={ClipboardList} /></div>
            {!(audits || []).length ? (
              <EmptyState icon={ClipboardList} title="لا محاضر جرد" desc="احفظ أول محضر بعد إدخال الجرد الفعلي." />
            ) : (
              <div className="divide-y divide-slate-100">
                {audits.map((a) => (
                  <div key={a.id} className="px-4 py-2.5 flex flex-wrap items-center gap-3">
                    <span className="font-medium text-primary tabular-nums">{a.month}</span>
                    <span className="chip bg-slate-100 text-slate-600">{a.authority}</span>
                    <span className="text-[12px] text-slate-500">قضايا {a.cases} · نظري {a.theoretical} · مسجّل {a.recorded}</span>
                    <span className={`chip ${a.discrepancies ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                      {a.discrepancies ? `${a.discrepancies} فرق` : 'مطابق'}
                    </span>
                    <span className="text-[11.5px] text-slate-400 flex-1 min-w-[120px] truncate">{a.explanation || '—'}</span>
                    <span className="text-[11px] text-slate-400">{a.byName}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <Modal open={!!itemModal} onClose={() => setItemModal(null)} title={itemModal?.id ? 'تعديل صنف' : 'صنف جديد'} size="md"
        footer={<><button className="btn-ghost" onClick={() => setItemModal(null)}>إلغاء</button><button className="btn-primary" onClick={saveItem} disabled={busy}>حفظ</button></>}>
        {itemModal && (
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="اسم الصنف" className="sm:col-span-2">
              <input className="inp" value={itemModal.name || ''} onChange={(e) => setItemModal({ ...itemModal, name: e.target.value })} />
            </Field>
            <Field label="التصنيف">
              <select className="inp" value={itemModal.category || 'consumable'} onChange={(e) => setItemModal({ ...itemModal, category: e.target.value })}>
                {INVENTORY_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </Field>
            <Field label="الوحدة">
              <input className="inp" value={itemModal.unit || ''} onChange={(e) => setItemModal({ ...itemModal, unit: e.target.value })} />
            </Field>
            <Field label="الرصيد الافتتاحي">
              <input className="inp tabular-nums" type="number" value={itemModal.opening ?? 0} onChange={(e) => setItemModal({ ...itemModal, opening: e.target.value })} />
            </Field>
            <Field label="حد إعادة الطلب">
              <input className="inp tabular-nums" type="number" value={itemModal.reorderLevel ?? 0} onChange={(e) => setItemModal({ ...itemModal, reorderLevel: e.target.value })} />
            </Field>
            <Field label="رقم التشغيلة / LOT">
              <input className="inp" value={itemModal.lot || ''} onChange={(e) => setItemModal({ ...itemModal, lot: e.target.value })} />
            </Field>
            <Field label="تاريخ الصلاحية">
              <input type="date" className="inp" value={itemModal.expiry || ''} onChange={(e) => setItemModal({ ...itemModal, expiry: e.target.value })} />
            </Field>
            <Field label="المورد">
              <input className="inp" value={itemModal.supplier || ''} onChange={(e) => setItemModal({ ...itemModal, supplier: e.target.value })} />
            </Field>
            <Field label="موقع التخزين">
              <input className="inp" value={itemModal.location || ''} onChange={(e) => setItemModal({ ...itemModal, location: e.target.value })} />
            </Field>
          </div>
        )}
      </Modal>

      <Modal open={!!moveModal} onClose={() => setMoveModal(null)} title={moveModal?.type === 'receive' ? 'توريد كمية' : 'تسجيل استهلاك'} size="sm"
        footer={<><button className="btn-ghost" onClick={() => setMoveModal(null)}>إلغاء</button><button className="btn-primary" onClick={doMove} disabled={busy}>حفظ الحركة</button></>}>
        {moveModal && (
          <div className="space-y-3">
            <div className="text-[13px] text-slate-600">{moveModal.item?.name}</div>
            <div className="text-[12px] text-slate-400">الرصيد الحالي: {moveModal.item?.balance ?? 0}</div>
            <Field label="الكمية">
              <input className="inp tabular-nums" type="number" min="0" value={moveModal.qty} onChange={(e) => setMoveModal({ ...moveModal, qty: e.target.value })} />
            </Field>
            <Field label="ملاحظة">
              <input className="inp" value={moveModal.note || ''} onChange={(e) => setMoveModal({ ...moveModal, note: e.target.value })} />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  )
}
