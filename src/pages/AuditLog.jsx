import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck, RefreshCw, History, Lock } from 'lucide-react'
import { db } from '../lib/db'
import { useSession } from '../hooks/useSession'
import { SectionHeader, Spinner, EmptyState, toast } from '../components/ui'

const OP_LABEL = { create: 'إنشاء', update: 'تعديل', delete: 'حذف', restore: 'استعادة' }

export default function AuditLog() {
  const s = useSession()
  const [events, setEvents] = useState(null)
  const [loading, setLoading] = useState(false)
  const [scope, setScope] = useState('cases')

  async function load() {
    setLoading(true)
    try {
      const collections = scope === 'cases' ? ['labCases'] : ['labCases', 'labResults', 'labComments']
      const cases = await db.selectShared('labCases', {}, { order: '-updatedAt', limit: 12 })
      const out = []
      for (const c of cases) {
        const label = { title: c.reportNo, patient: c.patientName, caseId: c.id }
        for (const col of collections) {
          const idFor = col === 'labCases' ? c.id : null
          if (!idFor) continue
          const hist = await db.history(col, idFor, { limit: 12 }).catch(() => [])
          for (const h of hist) out.push({ ...h, ...label, collection: col })
        }
      }
      // سجل النتائج والتعليقات (أحدث القضايا فقط للأداء)
      if (scope === 'all') {
        for (const c of cases.slice(0, 6)) {
          const results = await db.selectShared('labResults', { caseId: c.id }, { limit: 8 }).catch(() => [])
          for (const r of results.slice(0, 4)) {
            const hist = await db.history('labResults', r.id, { limit: 4 }).catch(() => [])
            for (const h of hist) out.push({ ...h, title: c.reportNo, patient: `${c.patientName} — ${r.nameAr}`, caseId: c.id, collection: 'labResults' })
          }
        }
      }
      out.sort((a, b) => new Date(b.at) - new Date(a.at))
      setEvents(out)
    } catch (e) {
      toast(e?.say || 'تعذّر تحميل سجل التدقيق', 'error')
      setEvents([])
    } finally { setLoading(false) }
  }

  useEffect(() => { load() }, [scope])

  if (!s.isAdmin) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10 text-center">
        <Lock size={34} className="mx-auto text-slate-300 mb-3" />
        <h1 className="font-display font-semibold text-[18px] text-primary">سجل التدقيق متاح لمدير النظام فقط</h1>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto w-full px-4 md:px-8 py-5 md:py-7">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="font-display font-semibold text-[20px] md:text-[24px] text-primary leading-tight">سجل التدقيق</h1>
          <p className="text-[12.5px] text-slate-500 mt-0.5">سجل تغييرات يُحفظ تلقائياً على مستوى قاعدة البيانات ولا يمكن تعديله أو حذفه</p>
        </div>
        <div className="flex gap-2">
          <select className="inp w-auto text-[13px]" value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="cases">القضايا فقط</option>
            <option value="all">القضايا والنتائج</option>
          </select>
          <button className="btn-ghost btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> تحديث
          </button>
        </div>
      </div>

      <div className="card p-4 md:p-5">
        <SectionHeader title="أحدث العمليات" icon={History} desc="آخر 12 قضية تم التعامل معها — الأحدث أولاً" />
        {events == null || loading ? (
          <Spinner />
        ) : events.length === 0 ? (
          <EmptyState icon={ShieldCheck} title="لا توجد عمليات مسجلة بعد" desc="ستظهر هنا كل عمليات الإنشاء والتعديل على القضايا والنتائج." />
        ) : (
          <ol className="relative border-r border-slate-200 mr-2">
            {events.map((e, i) => (
              <li key={i} className="mb-4 mr-4">
                <span className="absolute -right-[5px] w-2.5 h-2.5 rounded-full bg-secondary mt-1.5" />
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`chip ${e.op === 'create' ? 'bg-emerald-50 text-emerald-700' : e.op === 'delete' ? 'bg-rose-50 text-rose-700' : 'bg-sky-50 text-sky-700'}`}>
                    {OP_LABEL[e.op] || e.op}
                  </span>
                  <Link to={`/case/${e.caseId}`} className="text-[13px] font-medium text-primary hover:underline tabular-nums" style={{ direction: 'ltr' }}>
                    {e.title}
                  </Link>
                  <span className="text-[12.5px] text-slate-600">{e.patient}</span>
                  <span className="text-[11.5px] text-slate-400 mr-auto tabular-nums">
                    {new Date(e.at).toLocaleString('ar-EG-u-nu-latn')}
                  </span>
                </div>
                <div className="text-[12px] text-slate-500 mt-1">
                  {e.collection === 'labResults' ? 'نتيجة مادة · ' : e.collection === 'labComments' ? 'تعليق مخبري · ' : 'قضية · '}
                  {e.changes && Object.keys(e.changes).length > 0 ? (
                    <span>
                      الحقول: {Object.entries(e.changes).map(([k, v]) => `${k} (${v.from ?? '—'} ← ${v.to ?? '—'})`).join(' · ')}
                    </span>
                  ) : (
                    <span>{OP_LABEL[e.op] || e.op} السجل</span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {e.by?.self ? 'مالك التطبيق' : e.by?.via === 'app' ? 'من داخل التطبيق' : e.by?.via === 'chat' ? 'من لوحة التطبيق' : e.by?.via || 'غير معروف'}
                  {e.by?.device ? ' · جهاز غير مسجل' : ''}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      <p className="text-[11.5px] text-slate-400 mt-3 leading-relaxed">
        السجل الزمني لكل قضية يظهر أيضاً داخل شاشة القضية في تبويب «المراجعة». السجل يُحفظ بواسطة قاعدة البيانات لكل عملية
        إنشاء أو تعديل أو حذف، مع تحديد المستخدم والحقول المتغيرة.
      </p>
    </div>
  )
}
