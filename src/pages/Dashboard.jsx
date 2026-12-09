import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  FilePlus2, FolderSearch, Clock3, CheckCircle2, FlaskConical, ArrowLeft, TrendingUp,
  Database, ShieldCheck, Settings as SettingsIcon, Sparkles, Table2, Wallet, Microscope,
  PackageCheck, Boxes, Filter, X, Users,
} from 'lucide-react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { useSession } from '../hooks/useSession'
import { CASE_STATUS, ROLE_LABEL, TRACKING_STATES } from '../constants'
import { Stat, StatusPill, Spinner, EmptyState, SectionHeader, toast } from '../components/ui'
import { ensureSeed, loadConfig, seedDemoCases } from '../data'
import { financeTotals, EGP } from '../finance'

const arDate = new Date().toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export default function Dashboard() {
  const s = useSession()
  const nav = useNavigate()
  const { data: recent, loading } = useLiveShared('labCases', { order: '-createdAt', limit: 8 })
  const { data: allCases } = useLiveShared('labCases', { order: '-createdAt', limit: 500 })
  const { data: payments } = useLiveShared('payments', { order: '-createdAt', limit: 500 })
  const { data: analyses } = useLiveShared('tlcAnalyses', { order: '-createdAt', limit: 100 })
  const { data: moves } = useLiveShared('inventoryMoves', { order: '-at', limit: 200 })
  const [tests, setTests] = useState(null)
  const [seeding, setSeeding] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [authority, setAuthority] = useState('')
  const [status, setStatus] = useState('')

  const sig = (recent || []).map((r) => `${r.id}:${r.updatedAt || ''}`).join('|')

  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const [total, byResult, resultCount] = await Promise.all([
          db.countShared('labResults'),
          db.groupByShared('labResults', 'result').catch(() => []),
          db.countShared('labResults', { frozen: true }).catch(() => 0),
        ])
        if (!alive) return
        const done = (byResult || []).filter((g) => g.key).reduce((n, g) => n + g.count, 0)
        setTests({ total, done, pending: Math.max(0, total - done), frozen: resultCount })
      } catch {
        if (alive) setTests({ total: 0, done: 0, pending: 0, frozen: 0 })
      }
    }
    load()
    return () => { alive = false }
  }, [sig])

  const filtered = useMemo(() => {
    let base = allCases || []
    if (from) base = base.filter((c) => (c.regDate || '') >= from)
    if (to) base = base.filter((c) => (c.regDate || '') <= to)
    if (authority) base = base.filter((c) => c.authority === authority)
    if (status) base = base.filter((c) => c.status === status)
    return base
  }, [allCases, from, to, authority, status])

  const byStatus = useMemo(() => {
    const m = {}
    for (const c of filtered) m[c.status] = (m[c.status] || 0) + 1
    return m
  }, [filtered])

  const byAuthority = useMemo(() => {
    const m = { 'مدني': 0, 'نيابة': 0, 'طوارئ': 0 }
    for (const c of filtered) {
      const k = c.authority || 'أخرى'
      m[k] = (m[k] || 0) + 1
    }
    return m
  }, [filtered])

  const uncollected = useMemo(
    () => filtered.filter((c) => c.status === 'approved' && c.tracking !== 'collected'),
    [filtered],
  )
  const finance = useMemo(() => financeTotals(payments || []), [payments])
  const tlcPending = (analyses || []).filter((a) => a.status !== 'verified').length
  const consumedThisMonth = (moves || []).filter((m) => m.type === 'consume' && (m.at || '').slice(0, 7) === new Date().toISOString().slice(0, 7))

  const statusList = Object.keys(CASE_STATUS).map((k) => ({ key: k, ...CASE_STATUS[k], count: byStatus[k] || 0 }))
  const maxStatus = Math.max(1, ...statusList.map((x) => x.count))
  const filtersOn = [from, to, authority, status].filter(Boolean).length

  async function onDemo() {
    if (!s.groupId) return
    setSeeding(true)
    try {
      const { numbering } = await loadConfig()
      await ensureSeed(s.groupId)
      const n = await seedDemoCases(s.groupId, s.personName, numbering)
      toast(`تم إنشاء ${n} قضايا تجريبية للعرض`, 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر إنشاء البيانات التجريبية', 'error')
    } finally { setSeeding(false) }
  }

  return (
    <div className="max-w-7xl mx-auto w-full px-4 md:px-8 py-6 md:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-[12px] text-slate-500 mb-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#C89D3C]" />
            <span>{arDate}</span>
          </div>
          <h1 className="font-display font-semibold text-[22px] md:text-[27px] text-[#0B192C] leading-snug">
            أهلاً، {s.personName}
          </h1>
          <p className="text-[13px] text-slate-500 mt-1 leading-relaxed">
            {s.canApprove ? 'لديك صلاحية المراجعة والاعتماد' : s.canWrite ? 'لديك صلاحية التسجيل وإدخال النتائج' : 'وضع الاطلاع فقط'} ·{' '}
            <span className="font-medium text-slate-700">{ROLE_LABEL[s.role] || (s.isOwner ? 'مالك التطبيق' : '—')}</span>
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            to="/cases"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-white border border-[#E2E8F0] px-4 py-2.5 text-[13.5px] font-medium text-slate-700 shadow-sm hover:bg-slate-50 transition"
          >
            <FolderSearch size={16} className="text-slate-500" /> الأرشيف
          </Link>
          {s.canWrite && (
            <Link
              to="/new"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white px-4 py-2.5 text-[13.5px] font-medium shadow-sm transition active:scale-[0.99]"
            >
              <FilePlus2 size={16} /> قضية جديدة
            </Link>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-3.5 md:p-4">
        <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center">
          <div className="flex items-center gap-2 text-[12.5px] font-medium text-slate-600 whitespace-nowrap pl-2">
            <Filter size={15} className="text-[#0F766E]" /> تصفية الإحصاءات
          </div>
          <div className="grid grid-cols-2 md:flex gap-2 flex-1">
            <input type="date" className="inp md:w-40 text-[13.5px]" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="من تاريخ" />
            <input type="date" className="inp md:w-40 text-[13.5px]" value={to} onChange={(e) => setTo(e.target.value)} aria-label="إلى تاريخ" />
            <select className="inp md:w-36 text-[13.5px]" value={authority} onChange={(e) => setAuthority(e.target.value)}>
              <option value="">كل الجهات</option>
              <option value="مدني">مدني</option>
              <option value="نيابة">نيابة</option>
              <option value="طوارئ">طوارئ</option>
            </select>
            <select className="inp md:w-44 text-[13.5px]" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">كل الحالات</option>
              {Object.entries(CASE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          {filtersOn > 0 && (
            <button
              className="text-[12px] text-[#0F766E] hover:text-[#115E59] font-medium flex items-center gap-1 whitespace-nowrap px-2 py-1 rounded-lg hover:bg-[#0F766E]/5 transition"
              onClick={() => { setFrom(''); setTo(''); setAuthority(''); setStatus('') }}
            >
              <X size={13} /> مسح {filtersOn} مُرشِّح
            </button>
          )}
        </div>
      </div>

      {/* Primary 4 KPI Summary Cards */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[12.5px] font-semibold text-slate-500">ملخص الأداء المعملي</h2>
          {filtersOn > 0 && <span className="text-[11.5px] text-[#0F766E] font-medium">مُرشَّح حسب الاختيار</span>}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-4">
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-4 md:p-5 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[12.5px] font-medium text-slate-500">إجمالي القضايا</div>
              <div className="font-display font-bold text-[26px] text-[#0B192C] tabular-nums mt-1.5 leading-none">
                {filtered.length}
              </div>
              <div className="text-[11.5px] text-slate-400 mt-2">{filtersOn ? 'حسب التصفية الحالية' : 'كل السجلات المسجلة'}</div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#0B192C]/5 text-[#0B192C] grid place-items-center shrink-0">
              <Database size={19} />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-4 md:p-5 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[12.5px] font-medium text-slate-500">فحوص مكتملة</div>
              <div className="font-display font-bold text-[26px] text-[#0F766E] tabular-nums mt-1.5 leading-none">
                {tests?.done ?? '—'}
              </div>
              <div className="text-[11.5px] text-slate-400 mt-2 tabular-nums">من {tests?.total ?? 0} نتيجة</div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#0F766E]/10 text-[#0F766E] grid place-items-center shrink-0">
              <CheckCircle2 size={19} />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-4 md:p-5 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[12.5px] font-medium text-slate-500">فحوص معلّقة</div>
              <div className="font-display font-bold text-[26px] text-[#0B192C] tabular-nums mt-1.5 leading-none">
                {tests?.pending ?? '—'}
              </div>
              <div className="text-[11.5px] text-slate-400 mt-2">لم تُسجَّل نتيجتها بعد</div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 grid place-items-center shrink-0">
              <Clock3 size={19} />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-4 md:p-5 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[12.5px] font-medium text-slate-500">تقارير غير مستلمة</div>
              <div className="font-display font-bold text-[26px] text-[#0B192C] tabular-nums mt-1.5 leading-none">
                {uncollected.length}
              </div>
              <div className="text-[11.5px] text-slate-400 mt-2">معتمدة وبانتظار التسليم</div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#C89D3C]/15 text-[#9A7420] grid place-items-center shrink-0">
              <PackageCheck size={19} />
            </div>
          </div>
        </div>

        {/* Secondary Breakdown Strip (Authorities & TLC) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
          <div className="bg-white rounded-xl border border-[#E2E8F0] px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <Users size={15} className="text-slate-400 shrink-0" />
              <span className="text-[12.5px] text-slate-600 truncate">قضايا مدني</span>
            </div>
            <span className="font-display font-semibold text-[15px] text-[#0B192C] tabular-nums">{byAuthority['مدني'] || 0}</span>
          </div>
          <div className="bg-white rounded-xl border border-[#E2E8F0] px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck size={15} className="text-[#0F766E] shrink-0" />
              <span className="text-[12.5px] text-slate-600 truncate">قضايا نيابة</span>
            </div>
            <span className="font-display font-semibold text-[15px] text-[#0B192C] tabular-nums">{byAuthority['نيابة'] || 0}</span>
          </div>
          <div className="bg-white rounded-xl border border-[#E2E8F0] px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <Clock3 size={15} className="text-rose-500 shrink-0" />
              <span className="text-[12.5px] text-slate-600 truncate">قضايا طوارئ</span>
            </div>
            <span className="font-display font-semibold text-[15px] text-[#0B192C] tabular-nums">{byAuthority['طوارئ'] || 0}</span>
          </div>
          <div className="bg-white rounded-xl border border-[#E2E8F0] px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <Microscope size={15} className="text-[#0F766E] shrink-0" />
              <span className="text-[12.5px] text-slate-600 truncate">TLC معلّقة</span>
            </div>
            <span className="font-display font-semibold text-[15px] text-[#0B192C] tabular-nums">{tlcPending}</span>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid lg:grid-cols-3 gap-4 md:gap-5">
        <div className="lg:col-span-2 space-y-4 md:space-y-5">
          {/* Recent Cases Table */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm overflow-hidden">
            <div className="px-5 pt-5 pb-3 border-b border-slate-100">
              <SectionHeader
                title="أحدث القضايا"
                desc="آخر ما تم تسجيله في المختبر"
                action={
                  <Link to="/cases" className="text-[12.5px] text-[#0F766E] hover:text-[#115E59] font-medium flex items-center gap-1 transition">
                    عرض الكل <ArrowLeft size={14} />
                  </Link>
                }
              />
            </div>
            {loading ? <Spinner /> : !(recent || []).length ? (
              <EmptyState
                icon={FlaskConical}
                title="لا توجد قضايا مسجلة بعد"
                desc="ابدأ بتسجيل أول قضية، أو حمّل بيانات تجريبية للتعرف على سير العمل الكامل."
                action={
                  <div className="flex flex-wrap gap-2 justify-center">
                    {s.canWrite && (
                      <Link
                        to="/new"
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white px-4 py-2.5 text-[13.5px] font-medium shadow-sm transition"
                      >
                        <FilePlus2 size={16} /> تسجيل قضية
                      </Link>
                    )}
                    {s.isAdmin && (
                      <button className="btn-ghost" onClick={onDemo} disabled={seeding}>
                        <Sparkles size={16} /> {seeding ? 'جارٍ الإنشاء…' : 'بيانات تجريبية'}
                      </button>
                    )}
                  </div>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px]">
                  <thead>
                    <tr className="bg-[#F6F8FA]">
                      <th className="th">رقم التقرير</th>
                      <th className="th">المفحوص</th>
                      <th className="th">الجهة</th>
                      <th className="th">التاريخ</th>
                      <th className="th">الحالة</th>
                      <th className="th"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recent.map((c) => (
                      <tr
                        key={c.id}
                        className="hover:bg-[#F6F8FA]/80 cursor-pointer transition-colors"
                        onClick={() => nav(`/case/${c.id}`)}
                      >
                        <td className="px-3.5 py-3 text-[13.5px] font-semibold text-[#0B192C] tabular-nums align-middle" style={{ direction: 'ltr', textAlign: 'right' }}>
                          {c.reportNo}
                        </td>
                        <td className="px-3.5 py-3 text-[13.5px] font-medium text-slate-800 align-middle">
                          {c.patientName}
                        </td>
                        <td className="px-3.5 py-3 text-[13px] text-slate-500 align-middle">
                          {c.authority || '—'}
                        </td>
                        <td className="px-3.5 py-3 text-[13px] text-slate-500 tabular-nums align-middle">
                          {c.regDate || '—'}
                        </td>
                        <td className="px-3.5 py-3 align-middle">
                          <StatusPill status={c.status} />
                        </td>
                        <td className="px-3.5 py-3 text-slate-300 align-middle">
                          <ArrowLeft size={15} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Finance Card */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
            <SectionHeader
              title="الحسابات (منفصلة عن التحليل)"
              icon={Wallet}
              desc="لا تؤثر حالة السداد على أي نتيجة أو تقرير"
              action={
                <Link to="/payments" className="text-[12.5px] text-[#0F766E] hover:text-[#115E59] font-medium transition">
                  التفاصيل
                </Link>
              }
            />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl bg-[#F6F8FA] border border-[#E2E8F0]/70 px-3.5 py-3">
                <div className="text-[11.5px] text-slate-500">إجمالي المستحق</div>
                <div className="font-display font-semibold text-[15px] text-[#0B192C] tabular-nums mt-1">{EGP(finance.billed)}</div>
              </div>
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 px-3.5 py-3">
                <div className="text-[11.5px] text-emerald-700">المحصَّل</div>
                <div className="font-display font-semibold text-[15px] text-emerald-700 tabular-nums mt-1">{EGP(finance.collected)}</div>
              </div>
              <div className="rounded-xl bg-rose-50/70 border border-rose-200/70 px-3.5 py-3">
                <div className="text-[11.5px] text-rose-700">متأخرات</div>
                <div className="font-display font-semibold text-[15px] text-rose-700 tabular-nums mt-1">{EGP(finance.outstanding)}</div>
              </div>
              <div className="rounded-xl bg-[#F6F8FA] border border-[#E2E8F0]/70 px-3.5 py-3">
                <div className="text-[11.5px] text-slate-500">فواتير</div>
                <div className="font-display font-semibold text-[15px] text-[#0B192C] tabular-nums mt-1">{finance.count}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Side Column */}
        <div className="space-y-4 md:space-y-5">
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
            <SectionHeader title="توزيع الحالات" desc="حسب مرحلة سير العمل" />
            <div className="space-y-3.5">
              {statusList.map((st) => (
                <div key={st.key}>
                  <div className="flex items-center justify-between text-[12.5px] mb-1.5">
                    <span className="flex items-center gap-2 text-slate-600">
                      <span className={`w-2 h-2 rounded-full ${st.dot}`} /> {st.label}
                    </span>
                    <span className="tabular-nums font-semibold text-[#0B192C]">{st.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F6F8FA] overflow-hidden border border-slate-100">
                    <div className={`h-full rounded-full transition-all ${st.dot}`} style={{ width: `${(st.count / maxStatus) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
            <SectionHeader
              title="المخزون هذا الشهر"
              icon={Boxes}
              desc="استهلاك البطاقات والكواشف"
              action={
                <Link to="/inventory" className="text-[12.5px] text-[#0F766E] hover:text-[#115E59] font-medium transition">
                  المخزون
                </Link>
              }
            />
            <div className="divide-y divide-slate-100">
              <div className="flex items-center justify-between text-[13px] py-2">
                <span className="text-slate-500">حركات استهلاك</span>
                <span className="font-semibold text-[#0B192C] tabular-nums">{consumedThisMonth.length}</span>
              </div>
              <div className="flex items-center justify-between text-[13px] py-2">
                <span className="text-slate-500">إجمالي الحركات</span>
                <span className="font-semibold text-[#0B192C] tabular-nums">{(moves || []).length}</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
            <SectionHeader title="إجراءات سريعة" />
            <div className="grid grid-cols-1 gap-2">
              {s.canWrite && (
                <Link to="/intake" className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 hover:bg-[#F6F8FA] transition">
                  <span className="w-8 h-8 rounded-lg bg-[#0F766E]/10 text-[#0F766E] grid place-items-center"><Table2 size={16} /></span>
                  <span className="text-[13px] font-medium text-slate-700 flex-1">التسجيل الجماعي للحالات</span>
                  <ArrowLeft size={14} className="text-slate-300" />
                </Link>
              )}
              <Link to="/tracking" className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 hover:bg-[#F6F8FA] transition">
                <span className="w-8 h-8 rounded-lg bg-[#0F766E]/10 text-[#0F766E] grid place-items-center"><PackageCheck size={16} /></span>
                <span className="text-[13px] font-medium text-slate-700 flex-1">النتائج غير المستلمة</span>
                <ArrowLeft size={14} className="text-slate-300" />
              </Link>
              <Link to="/payments" className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 hover:bg-[#F6F8FA] transition">
                <span className="w-8 h-8 rounded-lg bg-[#0F766E]/10 text-[#0F766E] grid place-items-center"><Wallet size={16} /></span>
                <span className="text-[13px] font-medium text-slate-700 flex-1">الحسابات والمدفوعات</span>
                <ArrowLeft size={14} className="text-slate-300" />
              </Link>
              <Link to="/tlc" className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 hover:bg-[#F6F8FA] transition">
                <span className="w-8 h-8 rounded-lg bg-[#0F766E]/10 text-[#0F766E] grid place-items-center"><Microscope size={16} /></span>
                <span className="text-[13px] font-medium text-slate-700 flex-1">تحليل صور TLC</span>
                <ArrowLeft size={14} className="text-slate-300" />
              </Link>
              <Link to="/cases" className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 hover:bg-[#F6F8FA] transition">
                <span className="w-8 h-8 rounded-lg bg-[#0F766E]/10 text-[#0F766E] grid place-items-center"><FolderSearch size={16} /></span>
                <span className="text-[13px] font-medium text-slate-700 flex-1">البحث في الأرشيف</span>
                <ArrowLeft size={14} className="text-slate-300" />
              </Link>
              {s.isAdmin && (
                <>
                  <Link to="/settings" className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 hover:bg-[#F6F8FA] transition">
                    <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 grid place-items-center"><SettingsIcon size={16} /></span>
                    <span className="text-[13px] font-medium text-slate-700 flex-1">إعدادات المعمل والترقيم</span>
                    <ArrowLeft size={14} className="text-slate-300" />
                  </Link>
                  <Link to="/audit" className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 hover:bg-[#F6F8FA] transition">
                    <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 grid place-items-center"><ShieldCheck size={16} /></span>
                    <span className="text-[13px] font-medium text-slate-700 flex-1">سجل التدقيق</span>
                    <ArrowLeft size={14} className="text-slate-300" />
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
