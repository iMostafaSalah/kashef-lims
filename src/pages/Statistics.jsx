import React, { useEffect, useState } from 'react'
import { BarChart3, FileSpreadsheet, Download, Database, FlaskConical, Users } from 'lucide-react'
import { db } from '../lib/db'
import { docs } from '../lib/docs'
import { download } from '../lib/download'
import { storage } from '../lib/storage'
import Chart from '../components/Chart'
import { useSession } from '../hooks/useSession'
import { CASE_STATUS, ROLE_LABEL } from '../constants'
import { SectionHeader, Spinner, Stat, toast } from '../components/ui'
import { maskNationalId } from '../data'

export default function Statistics() {
  const s = useSession()
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const [total, byStatus, byAuthority, byGender, byMonth, topPositive] = await Promise.all([
          db.countShared('labCases'),
          db.groupByShared('labCases', 'status'),
          db.groupByShared('labCases', 'authority'),
          db.groupByShared('labCases', 'gender'),
          db.groupByShared('labCases', { month: 'regDate' }),
          db.groupByShared('labResults', 'nameAr', { filters: { result: 'positive' }, limit: 12 }),
        ])
        if (!alive) return
        setData({ total, byStatus, byAuthority, byGender, byMonth, topPositive })
      } catch (e) {
        if (alive) toast(e?.say || 'تعذّر تحميل الإحصائيات', 'error')
      }
    }
    load()
    return () => { alive = false }
  }, [])

  async function exportExcel() {
    setBusy(true)
    try {
      const [cases, positives] = await Promise.all([
        db.selectAllShared('labCases'),
        db.groupByShared('labResults', 'caseId', { filters: { result: 'positive' }, limit: 20000 }).catch(() => []),
      ])
      const posMap = Object.fromEntries((positives || []).map((g) => [g.key, g.count]))
      const rows = cases.map((c) => ({
        'رقم التقرير': c.reportNo || '',
        'المعرّف الداخلي': c.internalId || '',
        'اسم المفحوص': c.patientName || '',
        'العمر': c.patientAge || '',
        'الجنس': c.gender === 'male' ? 'ذكر' : c.gender === 'female' ? 'أنثى' : '',
        'الرقم القومي': maskNationalId(c.nationalId, s.canApprove && (s.isAdmin || false)),
        'الجهة المحيلة': c.authority || '',
        'رقم القضية': c.caseNo || '',
        'تاريخ التسجيل': c.regDate || '',
        'العينات': (c.samples || []).join('، '),
        'الحالة': CASE_STATUS[c.status]?.label || c.status || '',
        'نتائج موجبة': posMap[c.id] || 0,
      }))
      const file = await docs.xlsx({
        sheets: [{
          name: 'القضايا',
          headerColor: '#0f2d4e',
          columns: [
            { header: 'رقم التقرير', key: 'رقم التقرير', align: 'center' },
            { header: 'المعرّف الداخلي', key: 'المعرّف الداخلي' },
            { header: 'اسم المفحوص', key: 'اسم المفحوص' },
            { header: 'العمر', key: 'العمر', align: 'center' },
            { header: 'الجنس', key: 'الجنس', align: 'center' },
            { header: 'الرقم القومي', key: 'الرقم القومي', align: 'center' },
            { header: 'الجهة المحيلة', key: 'الجهة المحيلة' },
            { header: 'رقم القضية', key: 'رقم القضية' },
            { header: 'تاريخ التسجيل', key: 'تاريخ التسجيل', align: 'center' },
            { header: 'العينات', key: 'العينات' },
            { header: 'الحالة', key: 'الحالة', align: 'center' },
            { header: 'نتائج موجبة', key: 'نتائج موجبة', align: 'center' },
          ],
          rows,
          totals: { 'اسم المفحوص': `الإجمالي: ${rows.length}` },
        }],
      })
      await download.saveFile(file, `kashif-cases-${new Date().toISOString().slice(0, 10)}.xlsx`)
      toast('تم تصدير ملف Excel', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر التصدير', 'error')
    } finally { setBusy(false) }
  }

  async function exportJson() {
    setBusy(true)
    try {
      const [cases, results, comments] = await Promise.all([
        db.selectAllShared('labCases'),
        db.selectAllShared('labResults'),
        db.selectAllShared('labComments'),
      ])
      const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), cases, results, comments }, null, 2)], { type: 'application/json' })
      // النسخة الاحتياطية تحتوي بيانات مرضى — تُرفع كملف خاص لا يُفتح برابط عام
      const { url } = await storage.upload(blob, `kashif-backup-${Date.now()}.json`, { private: true })
      await download.saveFile(url, `kashif-backup-${new Date().toISOString().slice(0, 10)}.json`)
      toast('تم تصدير نسخة احتياطية JSON', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر التصدير', 'error')
    } finally { setBusy(false) }
  }

  if (!data) return <Spinner />

  const statusLabels = (data.byStatus || []).map((g) => CASE_STATUS[g.key]?.label || g.key)
  const monthMap = Object.fromEntries((data.byMonth || []).map((g) => [g.key, g.count]))
  const months = (() => {
    const out = []
    const d = new Date()
    d.setDate(1)
    for (let i = 5; i >= 0; i--) {
      const x = new Date(d.getFullYear(), d.getMonth() - i, 1)
      const key = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`
      out.push({ key, label: x.toLocaleDateString('ar-EG-u-nu-latn', { month: 'short', year: '2-digit' }), count: monthMap[key] || 0 })
    }
    return out
  })()
  const top = [...(data.topPositive || [])].sort((a, b) => b.count - a.count).slice(0, 8)
  const approved = (data.byStatus || []).find((g) => g.key === 'approved')?.count || 0

  return (
    <div className="max-w-7xl mx-auto w-full px-4 md:px-8 py-5 md:py-7">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="font-display font-semibold text-[20px] md:text-[24px] text-primary leading-tight">الإحصائيات والتصدير</h1>
          <p className="text-[12.5px] text-slate-500 mt-0.5">أرقام محسوبة على الخادم من كل السجلات — لا تُقتطع عند زيادة البيانات</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost btn-sm" onClick={exportJson} disabled={busy}><Database size={15} /> نسخة JSON</button>
          <button className="btn-primary btn-sm" onClick={exportExcel} disabled={busy}><FileSpreadsheet size={15} /> تصدير Excel</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-5">
        <Stat label="إجمالي القضايا" value={data.total} icon={BarChart3} />
        <Stat label="تقارير معتمدة" value={approved} icon={Download} tone="teal" />
        <Stat label="مواد مفحوصة (أنواع)" value={(data.topPositive || []).length} icon={FlaskConical} sub="ظهرت موجبة مرة على الأقل" />
        <Stat label="جهات محيلة" value={(data.byAuthority || []).length} icon={Users} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4 md:gap-5">
        <div className="card p-4 md:p-5">
          <SectionHeader title="القضايا خلال الأشهر الستة الماضية" desc="حسب تاريخ التسجيل" />
          <Chart spec={{
            kind: 'bar',
            labels: months.map((m) => m.label),
            series: [{ name: 'قضايا', data: months.map((m) => m.count), color: '#0d6e64' }],
            options: {},
          }} />
        </div>

        <div className="card p-4 md:p-5">
          <SectionHeader title="توزيع حالات القضايا" />
          {statusLabels.length ? (
            <Chart spec={{
              kind: 'donut',
              labels: statusLabels,
              series: [{
                name: 'قضايا',
                data: (data.byStatus || []).map((g) => g.count),
                color: '#0f2d4e',
              }],
            }} />
          ) : (
            <p className="text-[13px] text-slate-400 py-8 text-center">لا توجد بيانات</p>
          )}
        </div>

        <div className="card p-4 md:p-5">
          <SectionHeader title="الجهات المحيلة" />
          {(data.byAuthority || []).length ? (
            <Chart spec={{
              kind: 'hbar',
              labels: (data.byAuthority || []).map((g) => g.key || 'غير محدد'),
              series: [{ name: 'قضايا', data: (data.byAuthority || []).map((g) => g.count), color: '#0f2d4e' }],
            }} />
          ) : (
            <p className="text-[13px] text-slate-400 py-8 text-center">لا توجد بيانات</p>
          )}
        </div>

        <div className="card p-4 md:p-5">
          <SectionHeader title="أكثر المواد ظهوراً بالإيجاب" desc="مرتبة حسب تكرار النتيجة الموجبة" />
          {top.length ? (
            <div className="space-y-2.5">
              {top.map((t) => {
                const max = top[0].count || 1
                return (
                  <div key={t.key}>
                    <div className="flex items-center justify-between text-[12.5px] mb-1">
                      <span className="text-slate-700">{t.key || 'غير معروف'}</span>
                      <span className="tabular-nums font-medium text-primary">{t.count}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-rose-400" style={{ width: `${(t.count / max) * 100}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="text-[13px] text-slate-400 py-8 text-center">لا توجد نتائج موجبة مسجلة</p>
          )}
        </div>
      </div>

      <div className="card p-4 md:p-5 mt-4 md:mt-5">
        <SectionHeader title="ملاحظات التصدير" />
        <ul className="text-[12.5px] text-slate-600 space-y-1.5 leading-relaxed list-disc pr-5">
          <li>ملف Excel يحتوي كل القضايا مع عدد النتائج الموجبة لكل قضية.</li>
          <li>نسخة JSON تحتوي القضايا والنتائج والتعليقات كاملة للاسترجاع المستقبلي.</li>
          <li>الرقم القومي يظهر مقنّعاً في التصدير افتراضياً.</li>
          <li>لإدارة السجلات وحذفها واستعادتها يمكن للمالك استخدام صفحة البيانات في لوحة التطبيق.</li>
          <li>صلاحيتك الحالية: {ROLE_LABEL[s.role] || (s.isOwner ? 'مالك التطبيق' : '—')}.</li>
        </ul>
      </div>
    </div>
  )
}
