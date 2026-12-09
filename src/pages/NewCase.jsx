import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { UserRound, ClipboardList, Beaker, Save, ArrowRight, Hash, AlertTriangle, FlaskConical } from 'lucide-react'
import { db } from '../lib/db'
import { useSession } from '../hooks/useSession'
import { Field, SectionHeader, Spinner, toast } from '../components/ui'
import {
  addResultRows,
  createCase,
  ensureSeed,
  formatSerial,
  loadConfig,
  loadProfiles,
  profileSubstances,
  serialPeriod,
} from '../data'
import { DEFAULT_PROFILES, PROFILE_LABEL, authorityProfileKey } from '../constants'

const today = () => new Date().toISOString().slice(0, 10)

export default function NewCase() {
  const s = useSession()
  const nav = useNavigate()
  const [cfg, setCfg] = useState(null)
  const [nextNo, setNextNo] = useState(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    patientName: '',
    patientAge: '',
    gender: '',
    nationalId: '',
    regDate: today(),
    authority: '',
    caseNo: '',
    notes: '',
  })
  const [samples, setSamples] = useState([])
  const [custom, setCustom] = useState('')
  const [profiles, setProfiles] = useState(DEFAULT_PROFILES)
  const [catalog, setCatalog] = useState([])

  useEffect(() => {
    let alive = true
    async function boot() {
      if (!s.groupId) return
      try {
        await ensureSeed(s.groupId)
        const c = await loadConfig()
        const pf = await loadProfiles().catch((err) => {
          console.error('[NewCase] loadProfiles failed:', err)
          toast(err?.say || 'تعذّر تحميل ملفات الفحص الافتراضية', 'error')
          return { profiles: DEFAULT_PROFILES }
        })
        const subs = await db.selectShared('substances', {}, { order: 'nameEn' }).catch((err) => {
          console.error('[NewCase] load substances failed:', err)
          toast(err?.say || 'تعذّر تحميل قائمة المواد', 'error')
          return []
        })
        if (!alive) return
        setCfg(c)
        setProfiles(pf?.profiles || DEFAULT_PROFILES)
        setCatalog(subs || [])
        setForm((f) => ({ ...f, authority: f.authority || c.options.authorities[0] || '' }))
        const period = serialPeriod(c.numbering)
        const row = await db.getShared('labCounters', `counter-${period}`)
        const next = row ? Number(row.last) + 1 : Number(c.numbering.start || 1)
        if (!row && Number(c.numbering.start)) setNextNo(Number(c.numbering.start))
        else setNextNo(next)
      } catch (e) {
        console.error('[NewCase] boot failed:', e)
        if (alive) toast(e?.say || 'تعذّر تحميل إعدادات الترقيم', 'error')
      }
    }
    boot()
    return () => { alive = false }
  }, [s.groupId])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const toggleSample = (v) =>
    setSamples((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]))

  async function onSubmit(e) {
    e.preventDefault()
    if (!form.patientName.trim()) return toast('اسم المفحوص مطلوب', 'error')
    if (!s.groupId) return
    setSaving(true)
    try {
      const { row, num } = await createCase(
        s.groupId,
        {
          ...form,
          patientName: form.patientName.trim(),
          samples,
          submittedByName: s.personName,
          submittedAt: new Date().toISOString(),
        },
        cfg.numbering,
      )
      // ملف الفحص الافتراضي حسب الجهة المحيلة — صفوف نتائج فارغة حالتها «لم تُسجَّل بعد»
      const defaults = profileSubstances(profiles, catalog, form.authority)
      if (defaults.length) {
        try {
          await addResultRows(s.groupId, row.id, defaults)
        } catch (err) {
          toast(err?.say || 'سُجّلت القضية، لكن تعذّر إضافة المواد الافتراضية — أضفها من تبويب اختيار المواد', 'error')
        }
      }
      toast(`تم تسجيل القضية برقم ${num.reportNo} و ${defaults.length} مادة افتراضية`, 'success')
      nav(`/case/${row.id}`)
    } catch (err) {
      toast(err?.say || (err?.code === 'SERIAL_EXHAUSTED' ? err.message : 'تعذّر حفظ القضية. تحقق من الصلاحيات أو الاتصال.'), 'error')
    } finally {
      setSaving(false)
    }
  }

  if (!cfg) return <Spinner />

  const profileList = profileSubstances(profiles, catalog, form.authority)
  const profileKey = authorityProfileKey(form.authority)

  return (
    <div className="max-w-5xl mx-auto w-full px-4 md:px-8 py-5 md:py-7">
      <div className="flex items-center gap-3 mb-5">
        <button onClick={() => nav(-1)} className="btn-ghost btn-sm"><ArrowRight size={15} /> رجوع</button>
        <div className="flex-1">
          <h1 className="font-display font-semibold text-[20px] md:text-[23px] text-primary leading-tight">تسجيل قضية جديدة</h1>
          <p className="text-[12.5px] text-slate-500 mt-0.5">البيانات الإدارية والتعريفية للمفحوص — تُستكمل الفحوص والنتائج في شاشة القضية</p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="grid lg:grid-cols-3 gap-4 md:gap-5">
        <div className="lg:col-span-2 space-y-4 md:space-y-5">
          <div className="card p-4 md:p-5">
            <SectionHeader title="بيانات المفحوص" icon={UserRound} />
            <div className="grid sm:grid-cols-2 gap-3.5">
              <Field label="الاسم الكامل للمفحوص *" className="sm:col-span-2">
                <input className="inp" value={form.patientName} onChange={set('patientName')} placeholder="الاسم الرباعي" required />
              </Field>
              <Field label="العمر">
                <input className="inp tabular-nums" value={form.patientAge} onChange={set('patientAge')} inputMode="numeric" placeholder="بالسنوات" />
              </Field>
              <Field label="الجنس">
                <select className="inp" value={form.gender} onChange={set('gender')}>
                  <option value="">— اختر —</option>
                  <option value="male">ذكر</option>
                  <option value="female">أنثى</option>
                </select>
              </Field>
              <Field label="الرقم القومي" hint="يُخزَّن كنص ويظهر مقنّعاً افتراضياً" className="sm:col-span-2">
                <input className="inp tabular-nums" value={form.nationalId} onChange={set('nationalId')} inputMode="numeric" placeholder="14 رقماً" />
              </Field>
            </div>
          </div>

          <div className="card p-4 md:p-5">
            <SectionHeader title="بيانات القضية" icon={ClipboardList} />
            <div className="grid sm:grid-cols-2 gap-3.5">
              <Field label="تاريخ التسجيل">
                <input type="date" className="inp" value={form.regDate} onChange={set('regDate')} />
              </Field>
              <Field label="الجهة المحيلة">
                <select className="inp" value={form.authority} onChange={set('authority')}>
                  <option value="">— اختر —</option>
                  {cfg.options.authorities.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </Field>
              <Field label="رقم القضية / التحقيق">
                <input className="inp" value={form.caseNo} onChange={set('caseNo')} placeholder="مثال: جنح 2026/1187" />
              </Field>
              <Field label="ملاحظات إدارية">
                <input className="inp" value={form.notes} onChange={set('notes')} placeholder="ملاحظات الاستلام" />
              </Field>
            </div>
          </div>

          <div className="card p-4 md:p-5">
            <SectionHeader title="العينات المسحوبة" icon={Beaker} desc="يمكن اختيار أكثر من عينة لنفس القضية" />
            <div className="flex flex-wrap gap-2">
              {cfg.options.sampleTypes.map((t) => {
                const on = samples.includes(t)
                return (
                  <button
                    type="button"
                    key={t}
                    onClick={() => toggleSample(t)}
                    className={`rounded-xl border px-3.5 py-2 text-[13px] transition ${
                      on ? 'border-secondary bg-secondary/10 text-secondary font-medium' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {t}
                  </button>
                )
              })}
            </div>
            <div className="flex gap-2 mt-3">
              <input
                className="inp flex-1"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                placeholder="إضافة نوع عينة آخر…"
              />
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  const v = custom.trim()
                  if (!v) return
                  if (!samples.includes(v)) setSamples([...samples, v])
                  setCustom('')
                }}
              >
                إضافة
              </button>
            </div>
            {samples.filter((x) => !cfg.options.sampleTypes.includes(x)).length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {samples.filter((x) => !cfg.options.sampleTypes.includes(x)).map((x) => (
                  <span key={x} className="chip bg-secondary/10 text-secondary">
                    {x}
                    <button type="button" onClick={() => toggleSample(x)} className="text-secondary/60 hover:text-secondary">×</button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-4 md:p-5 bg-primary text-white border-primary">
            <div className="flex items-center gap-2 text-white/70 text-[12.5px] mb-2"><Hash size={14} /> رقم التقرير</div>
            <div className="font-display font-bold text-[28px] tabular-nums" style={{ direction: 'ltr', textAlign: 'right' }}>
              {cfg.numbering.prefix} {nextNo != null ? formatSerial(nextNo, cfg.numbering) : '—'}
            </div>
            <p className="text-[11.5px] text-white/60 mt-2 leading-relaxed">
              يُخصَّص الرقم تلقائياً عند الحفظ من تسلسل {cfg.numbering.monthly === false ? 'عام' : 'شهري'} يبدأ من{' '}
              {formatSerial(cfg.numbering.start, cfg.numbering)} وينتهي عند {formatSerial(cfg.numbering.end, cfg.numbering)}، ولا يُعاد استخدامه.
            </p>
          </div>

          <div className="card p-4 md:p-5">
            <div className="flex items-center gap-2 mb-2">
              <span className="w-7 h-7 rounded-lg bg-secondary/10 text-secondary grid place-items-center shrink-0">
                <FlaskConical size={15} />
              </span>
              <span className="text-[12.5px] font-semibold text-primary">
                المواد الافتراضية — {PROFILE_LABEL[profileKey] || 'مدني'}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {profileList.length ? (
                profileList.map((sub) => (
                  <span key={sub.code} className="chip bg-secondary/10 text-secondary">{sub.nameAr}</span>
                ))
              ) : (
                <span className="text-[12px] text-slate-400">لا توجد مواد افتراضية لهذه الجهة — تُضاف يدوياً من شاشة القضية.</span>
              )}
            </div>
            <p className="text-[11.5px] text-slate-400 mt-2 leading-relaxed">
              تُضاف تلقائياً عند الحفظ كصفوف نتائج حالتها «لم تُسجَّل بعد» — لا تُولَّد أي نتيجة تلقائياً.
            </p>
          </div>

          <div className="card p-4 md:p-5">
            <div className="flex items-start gap-2 text-[12px] text-amber-700 bg-amber-50 border border-amber-100 rounded-xl p-3 leading-relaxed">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>لا تُسجَّل أي نتائج تلقائياً. كل نتيجة تُدخل يدوياً وتُراجع من الكيميائي المختص قبل الاعتماد.</span>
            </div>
            <button type="submit" className="btn-primary w-full mt-4" disabled={saving || !s.canWrite}>
              <Save size={16} /> {saving ? 'جارٍ الحفظ…' : 'حفظ القضية ومتابعة الفحوص'}
            </button>
            {!s.canWrite && <p className="text-[11.5px] text-slate-400 text-center mt-2">دورك الحالي لا يسمح بتسجيل قضايا</p>}
          </div>
        </div>
      </form>
    </div>
  )
}
