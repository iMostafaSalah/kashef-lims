import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search, Filter, FolderSearch, FileText, ArrowLeft, X } from 'lucide-react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { useSession } from '../hooks/useSession'
import { CASE_STATUS } from '../constants'
import { StatusPill, EmptyState, Spinner, toast } from '../components/ui'
import { paymentSummaryByCase } from '../finance'
import { PaymentBadge } from '../components/PaymentPanel'
import { loadConfig, maskNationalId } from '../data'

export default function Cases() {
  const s = useSession()
  const nav = useNavigate()
  const { data: rows, loading } = useLiveShared('labCases', { order: '-createdAt', limit: 400 })
  const { data: payments } = useLiveShared('payments', { order: '-createdAt', limit: 800 })
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [authority, setAuthority] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [hits, setHits] = useState(null)
  const [cfg, setCfg] = useState(null)
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    loadConfig()
      .then(setCfg)
      .catch((err) => {
        console.error('[Cases] loadConfig failed:', err)
        toast(err?.say || 'تعذّر تحميل إعدادات المعمل', 'error')
      })
  }, [])

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) { setHits(null); return }
    let alive = true
    setSearching(true)
    const t = setTimeout(async () => {
      try {
        const res = await db.searchShared('labCases', term, { fields: ['patientName', 'caseNo', 'reportNo', 'nationalId', 'internalId'] })
        if (alive) setHits(res)
      } catch {
        if (alive) setHits([])
      } finally {
        if (alive) setSearching(false)
      }
    }, 350)
    return () => { alive = false; clearTimeout(t) }
  }, [q])

  const list = useMemo(() => {
    let base = hits ?? rows
    if (status) base = base.filter((r) => r.status === status)
    if (authority) base = base.filter((r) => r.authority === authority)
    if (from) base = base.filter((r) => (r.regDate || '') >= from)
    if (to) base = base.filter((r) => (r.regDate || '') <= to)
    return [...base].sort((a, b) => String(b.reportNo || '').localeCompare(String(a.reportNo || '')))
  }, [rows, hits, status, authority, from, to])

  const authorities = cfg?.options?.authorities || ['مدني', 'نيابة', 'طوارئ']
  const payMap = useMemo(() => paymentSummaryByCase(payments || []), [payments])
  const reveal = s.canApprove && cfg?.lab?.showFullId
  const activeFilters = [status, authority, from, to].filter(Boolean).length

  return (
    <div className="max-w-7xl mx-auto w-full px-4 md:px-8 py-6 md:py-8 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display font-semibold text-[21px] md:text-[25px] text-[#0B192C] leading-tight">أرشيف القضايا</h1>
          <p className="text-[13px] text-slate-500 mt-1">بحث وتصفية في كل القضايا المسجلة بالمختبر</p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#E2E8F0] px-3.5 py-1.5 text-[12.5px] text-slate-600 shadow-sm tabular-nums">
          <span className="w-2 h-2 rounded-full bg-[#0F766E]" />
          {list.length} قضية معروضة
        </div>
      </div>

      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-4">
        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search size={17} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              className="w-full rounded-lg border border-[#CBD5E1] bg-white pr-10 pl-9 py-2.5 text-[14px] text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="بحث بالاسم، رقم القضية، رقم التقرير، الرقم القومي…"
            />
            {q && (
              <button onClick={() => setQ('')} className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition">
                <X size={16} />
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 md:flex gap-2">
            <select
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2.5 text-[13.5px] text-slate-700 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10 md:w-40"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">كل الحالات</option>
              {Object.entries(CASE_STATUS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
            <select
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2.5 text-[13.5px] text-slate-700 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10 md:w-36"
              value={authority}
              onChange={(e) => setAuthority(e.target.value)}
            >
              <option value="">كل الجهات</option>
              {authorities.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            <input
              type="date"
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2.5 text-[13.5px] text-slate-700 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10 md:w-40 tabular-nums"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              aria-label="من تاريخ"
            />
            <input
              type="date"
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2.5 text-[13.5px] text-slate-700 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10 md:w-40 tabular-nums"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              aria-label="إلى تاريخ"
            />
          </div>
        </div>
        {activeFilters > 0 && (
          <button
            className="text-[12px] text-[#0F766E] hover:text-[#115E59] font-medium mt-2.5 inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[#0F766E]/5 transition"
            onClick={() => { setStatus(''); setAuthority(''); setFrom(''); setTo('') }}
          >
            <X size={13} /> مسح {activeFilters} مُرشِّح
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm overflow-hidden">
        {loading || searching ? (
          <Spinner />
        ) : !list.length ? (
          <EmptyState
            icon={FolderSearch}
            title="لا توجد نتائج مطابقة"
            desc={q ? 'جرّب كلمة بحث أخرى أو أعد ضبط المُرشِّحات.' : 'لم تُسجَّل قضايا بعد.'}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead>
                <tr className="bg-[#F6F8FA]">
                  <th className="th">رقم التقرير</th>
                  <th className="th">المفحوص</th>
                  <th className="th">الرقم القومي</th>
                  <th className="th">الجهة</th>
                  <th className="th">رقم القضية</th>
                  <th className="th">العينات</th>
                  <th className="th">التاريخ</th>
                  <th className="th">الحالة</th>
                  <th className="th">السداد</th>
                  <th className="th"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F6F8FA]/80 cursor-pointer transition-colors" onClick={() => nav(`/case/${c.id}`)}>
                    <td className="px-3.5 py-3 text-[13.5px] font-semibold text-[#0B192C] tabular-nums align-middle" style={{ direction: 'ltr', textAlign: 'right' }}>{c.reportNo}</td>
                    <td className="px-3.5 py-3 text-[13.5px] font-medium text-slate-800 align-middle">{c.patientName}</td>
                    <td className="px-3.5 py-3 text-[13px] text-slate-500 tabular-nums align-middle" style={{ direction: 'ltr', textAlign: 'right' }}>{maskNationalId(c.nationalId, reveal)}</td>
                    <td className="px-3.5 py-3 text-[13px] text-slate-600 align-middle">{c.authority || '—'}</td>
                    <td className="px-3.5 py-3 text-[13px] text-slate-500 tabular-nums align-middle">{c.caseNo || '—'}</td>
                    <td className="px-3.5 py-3 text-[12.5px] text-slate-500 align-middle">{(c.samples || []).join('، ') || '—'}</td>
                    <td className="px-3.5 py-3 text-[13px] text-slate-500 tabular-nums align-middle">{c.regDate || '—'}</td>
                    <td className="px-3.5 py-3 align-middle"><StatusPill status={c.status} /></td>
                    <td className="px-3.5 py-3 align-middle"><PaymentBadge summary={payMap.get(c.id)} /></td>
                    <td className="px-3.5 py-3 align-middle">
                      <Link
                        to={`/report/${c.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-[12.5px] text-[#0F766E] hover:text-[#115E59] font-medium hover:underline"
                      >
                        <FileText size={14} /> التقرير
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="text-[11.5px] text-slate-400 mt-3">
        تنبيه: تُعرض الرقم القومي مقنّعاً افتراضياً، ولا يظهر كاملاً إلا لمن لديه صلاحية المراجعة ومع تشغيل الخيار من الإعدادات.
      </p>
    </div>
  )
}
