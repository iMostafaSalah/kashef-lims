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
    <div className="max-w-7xl mx-auto w-full px-4 md:px-8 py-5 md:py-7">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <div className="text-[12px] text-slate-400 mb-1">{arDate}</div>
          <h1 className="font-display font-semibold text-[22px] md:text-[26px] text-primary leading-tight">
            أهلاً، {s.personName}
          </h1>
          <p className="text-[13px] text-slate-500 mt-1">
            {s.canApprove ? 'لديك صلاحية المراجعة والاعتماد' : s.canWrite ? 'لديك صلاحية التسجيل وإدخال النتائج' : 'وضع الاطلاع فقط'} ·{' '}
            {ROLE_LABEL[s.role] || (s.isOwner ? 'مالك التطبيق' : '—')}
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/cases" className="btn-ghost"><FolderSearch size={16} /> الأرشيف</Link>
          {s.canWrite && <Link to="/new" className="btn-primary"><FilePlus2 size={16} /> قضية جديدة</Link>}
        </div>
      </div>

      {/* مُرشِّحات موحّدة */}
      <div className="card p-3 md:p-3.5 mb-5">
        <div className="flex flex-col md:flex-row gap-2.5 items-stretch">
          <div className="flex items-center gap-1.5 text-[12.5px] text-slate-500 whitespace-nowrap">
            <Filter size={15} /> تصفية الإحصاءات
          </div>
          <div className="grid grid-cols-2 md:flex gap-2 flex-1">
            <input type="date" className="inp md:w-40" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="من تاريخ" />
            <input type="date" className="inp md:w-40" value={to} onChange={(e) => setTo(e.target.value)} aria-label="إلى تاريخ" />
            <select className="inp md:w-36" value={authority} onChange={(e) => setAuthority(e.target.value)}>
              <option value="">كل الجهات</option>
              <option value="مدني">مدني</option>
              <option value="نيابة">نيابة</option>
              <option value="طوارئ">طوارئ</option>
            </select>
            <select className="inp md:w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">كل الحالات</option>
              {Object.entries(CASE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          {filtersOn > 0 && (
            <button className="text-[12px] text-secondary font-medium flex items-center gap-1"
              onClick={() => { setFrom(''); setTo(''); setAuthority(''); setStatus('') }}>
              <X size={13} /> مسح {filtersOn} مُرشِّح
            </button>
          )}
        </div>
      </div>

      {/* المؤشرات التحليلية */}
      <div className="mb-2 text-[12px] font-semibold text-slate-500">المؤشرات التحليلية</div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-4">
        <Stat label="إجمالي القضايا" value={filtered.length} icon={Database} sub={filtersOn ? 'حسب التصفية الحالية' : 'كل السجلات'} />
        <Stat label="قضايا مدني" value={byAuthority['مدني'] || 0} icon={Users} sub="طلبات الأفراد" />
        <Stat label="قضايا نيابة" value={byAuthority['نيابة'] || 0} icon={ShieldCheck} tone="teal" sub="إحالات قضائية" />
        <Stat label="قضايا طوارئ" value={byAuthority['طوارئ'] || 0} icon={Clock3} sub="حالات عاجلة" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-5">
        <Stat label="فحوص مكتملة" value={tests?.done ?? '—'} icon={CheckCircle2} tone="teal" sub={`من ${tests?.total ?? 0} نتيجة`} />
        <Stat label="فحوص معلّقة" value={tests?.pending ?? '—'} icon={Clock3} sub="لم تُسجَّل نتيجتها بعد" />
        <Stat label="تقارير غير مستلمة" value={uncollected.length} icon={PackageCheck} sub="جاهزة ولم تُسلَّم" />
        <Stat label="تحليلات TLC معلّقة" value={tlcPending} icon={Microscope} tone="teal" sub="تنتظر اعتماد كيميائي" />
      </div>

      <div className="grid lg:grid-cols-3 gap-4 md:gap-5">
        <div className="lg:col-span-2 space-y-4 md:space-y-5">
          <div className="card overflow-hidden">
            <div className="px-4 md:px-5 pt-4 md:pt-5">
              <SectionHeader
                title="أحدث القضايا"
                desc="آخر ما تم تسجيله في المختبر"
                action={<Link to="/cases" className="text-[12.5px] text-secondary font-medium flex items-center gap-1">عرض الكل <ArrowLeft size={14} /></Link>}
              />
            </div>
            {loading ? <Spinner /> : !(recent || []).length ? (
              <EmptyState
                icon={FlaskConical}
                title="لا توجد قضايا مسجلة بعد"
                desc="ابدأ بتسجيل أول قضية، أو حمّل بيانات تجريبية للتعرف على سير العمل الكامل."
                action={
                  <div className="flex flex-wrap gap-2 justify-center">
                    {s.canWrite && <Link to="/new" className="btn-primary"><FilePlus2 size={16} /> تسجيل قضية</Link>}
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
                    <tr>
                      <th className="th">رقم التقرير</th>
                      <th className="th">المفحوص</th>
                      <th className="th">الجهة</th>
                      <th className="th">التاريخ</th>
                      <th className="th">الحالة</th>
                      <th className="th"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70 cursor-pointer" onClick={() => nav(`/case/${c.id}`)}>
                        <td className="td font-medium text-primary tabular-nums" style={{ direction: 'ltr', textAlign: 'right' }}>{c.reportNo}</td>
                        <td className="td">{c.patientName}</td>
                        <td className="td text-slate-500">{c.authority || '—'}</td>
                        <td className="td text-slate-500 tabular-nums">{c.regDate || '—'}</td>
                        <td className="td"><StatusPill status={c.status} /></td>
                        <td className="td text-slate-300"><ArrowLeft size={15} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* مؤشرات مالية منفصلة */}
          <div className="card p-4 md:p-5">
            <SectionHeader
              title="الحسابات (منفصلة عن التحليل)"
              icon={Wallet}
              desc="لا تؤثر حالة السداد على أي نتيجة أو تقرير"
              action={<Link to="/payments" className="text-[12.5px] text-secondary font-medium">التفاصيل</Link>}
            />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                <div className="text-[11px] text-slate-500">إجمالي المستحق</div>
                <div className="font-semibold text-primary tabular-nums">{EGP(finance.billed)}</div>
              </div>
              <div className="rounded-xl bg-emerald-50 px-3 py-2.5">
                <div className="text-[11px] text-emerald-700">المحصَّل</div>
                <div className="font-semibold text-emerald-700 tabular-nums">{EGP(finance.collected)}</div>
              </div>
              <div className="rounded-xl bg-rose-50 px-3 py-2.5">
                <div className="text-[11px] text-rose-700">متأخرات</div>
                <div className="font-semibold text-rose-700 tabular-nums">{EGP(finance.outstanding)}</div>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                <div className="text-[11px] text-slate-500">فواتير</div>
                <div className="font-semibold text-primary tabular-nums">{finance.count}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4 md:space-y-5">
          <div className="card p-4 md:p-5">
            <SectionHeader title="توزيع الحالات" desc="حسب مرحلة سير العمل" />
            <div className="space-y-3">
              {statusList.map((st) => (
                <div key={st.key}>
                  <div className="flex items-center justify-between text-[12.5px] mb-1">
                    <span className="flex items-center gap-1.5 text-slate-600">
                      <span className={`w-2 h-2 rounded-full ${st.dot}`} /> {st.label}
                    </span>
                    <span className="tabular-nums font-medium text-primary">{st.count}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-full ${st.dot}`} style={{ width: `${(st.count / maxStatus) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-4 md:p-5">
            <SectionHeader title="المخزون هذا الشهر" icon={Boxes} desc="استهلاك البطاقات والكواشف" action={<Link to="/inventory" className="text-[12.5px] text-secondary font-medium">المخزون</Link>} />
            <div className="flex items-center justify-between text-[12.5px] py-1">
              <span className="text-slate-500">حركات استهلاك</span>
              <span className="font-semibold text-primary tabular-nums">{consumedThisMonth.length}</span>
            </div>
            <div className="flex items-center justify-between text-[12.5px] py-1">
              <span className="text-slate-500">إجمالي الحركات</span>
              <span className="font-semibold text-primary tabular-nums">{(moves || []).length}</span>
            </div>
          </div>

          <div className="card p-4 md:p-5">
            <SectionHeader title="إجراءات سريعة" />
            <div className="grid grid-cols-1 gap-2">
              {s.canWrite && (
                <Link to="/intake" className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 hover:bg-slate-50 transition">
                  <span className="w-8 h-8 rounded-lg bg-secondary/10 text-secondary grid place-items-center"><Table2 size={16} /></span>
                  <span className="text-[13px] text-slate-700 flex-1">التسجيل الجماعي للحالات</span>
                  <ArrowLeft size={14} className="text-slate-300" />
                </Link>
              )}
              <Link to="/tracking" className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 hover:bg-slate-50 transition">
                <span className="w-8 h-8 rounded-lg bg-secondary/10 text-secondary grid place-items-center"><PackageCheck size={16} /></span>
                <span className="text-[13px] text-slate-700 flex-1">النتائج غير المستلمة</span>
                <ArrowLeft size={14} className="text-slate-300" />
              </Link>
              <Link to="/payments" className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 hover:bg-slate-50 transition">
                <span className="w-8 h-8 rounded-lg bg-secondary/10 text-secondary grid place-items-center"><Wallet size={16} /></span>
                <span className="text-[13px] text-slate-700 flex-1">الحسابات والمدفوعات</span>
                <ArrowLeft size={14} className="text-slate-300" />
              </Link>
              <Link to="/tlc" className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 hover:bg-slate-50 transition">
                <span className="w-8 h-8 rounded-lg bg-secondary/10 text-secondary grid place-items-center"><Microscope size={16} /></span>
                <span className="text-[13px] text-slate-700 flex-1">تحليل صور TLC</span>
                <ArrowLeft size={14} className="text-slate-300" />
              </Link>
              <Link to="/cases" className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 hover:bg-slate-50 transition">
                <span className="w-8 h-8 rounded-lg bg-secondary/10 text-secondary grid place-items-center"><FolderSearch size={16} /></span>
                <span className="text-[13px] text-slate-700 flex-1">البحث في الأرشيف</span>
                <ArrowLeft size={14} className="text-slate-300" />
              </Link>
              {s.isAdmin && (
                <>
                  <Link to="/settings" className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 hover:bg-slate-50 transition">
                    <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 grid place-items-center"><SettingsIcon size={16} /></span>
                    <span className="text-[13px] text-slate-700 flex-1">إعدادات المعمل والترقيم</span>
                    <ArrowLeft size={14} className="text-slate-300" />
                  </Link>
                  <Link to="/audit" className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 hover:bg-slate-50 transition">
                    <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 grid place-items-center"><ShieldCheck size={16} /></span>
                    <span className="text-[13px] text-slate-700 flex-1">سجل التدقيق</span>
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
