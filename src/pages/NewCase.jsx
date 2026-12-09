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
    <div className="max-w-5xl mx-auto w-full px-4 md:px-8 py-6 md:py-8">
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => nav(-1)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#E2E8F0] px-3 py-1.5 text-[13px] font-medium text-slate-700 shadow-sm hover:bg-slate-50 transition"
        >
          <ArrowRight size={15} /> رجوع
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="font-display font-semibold text-[21px] md:text-[24px] text-[#0B192C] leading-tight">تسجيل قضية جديدة</h1>
          <p className="text-[13px] text-slate-500 mt-0.5">البيانات الإدارية والتعريفية للمفحوص — تُستكمل الفحوص والنتائج في شاشة القضية</p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="grid lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2 space-y-5">
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
            <SectionHeader title="بيانات المفحوص" icon={UserRound} />
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="الاسم الكامل للمفحوص *" className="sm:col-span-2">
                <input
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-[14.5px] text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10"
                  value={form.patientName}
                  onChange={set('patientName')}
                  placeholder="الاسم الرباعي"
                  required
                />
              </Field>
              <Field label="العمر">
                <input
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-[14.5px] text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10 tabular-nums"
                  value={form.patientAge}
                  onChange={set('patientAge')}
                  inputMode="numeric"
                  placeholder="بالسنوات"
                />
              </Field>
              <Field label="الجنس">
                <select
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-[14.5px] text-slate-800 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10"
                  value={form.gender}
                  onChange={set('gender')}
                >
                  <option value="">— اختر —</option>
                  <option value="male">ذكر</option>
                  <option value="female">أنثى</option>
                </select>
              </Field>
              <Field label="الرقم القومي" hint="يُخزَّن كنص ويظهر مقنّعاً افتراضياً" className="sm:col-span-2">
                <input
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-[14.5px] text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10 tabular-nums"
                  value={form.nationalId}
                  onChange={set('nationalId')}
                  inputMode="numeric"
                  placeholder="14 رقماً"
                />
              </Field>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
            <SectionHeader title="بيانات القضية" icon={ClipboardList} />
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="تاريخ التسجيل">
                <input
                  type="date"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-[14.5px] text-slate-800 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10 tabular-nums"
                  value={form.regDate}
                  onChange={set('regDate')}
                />
              </Field>
              <Field label="الجهة المحيلة">
                <select
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-[14.5px] text-slate-800 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10"
                  value={form.authority}
                  onChange={set('authority')}
                >
                  <option value="">— اختر —</option>
                  {cfg.options.authorities.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </Field>
              <Field label="رقم القضية / التحقيق">
                <input
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-[14.5px] text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10 tabular-nums"
                  value={form.caseNo}
                  onChange={set('caseNo')}
                  placeholder="مثال: جنح 2026/1187"
                />
              </Field>
              <Field label="ملاحظات إدارية">
                <input
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-[14.5px] text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10"
                  value={form.notes}
                  onChange={set('notes')}
                  placeholder="ملاحظات الاستلام"
                />
              </Field>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
            <SectionHeader title="العينات المسحوبة" icon={Beaker} desc="يمكن اختيار أكثر من عينة لنفس القضية" />
            <div className="flex flex-wrap gap-2">
              {cfg.options.sampleTypes.map((t) => {
                const on = samples.includes(t)
                return (
                  <button
                    type="button"
                    key={t}
                    onClick={() => toggleSample(t)}
                    className={`rounded-lg border px-3.5 py-2 text-[13px] transition ${
                      on
                        ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] font-medium'
                        : 'border-[#E2E8F0] text-slate-600 hover:bg-[#F6F8FA]'
                    }`}
                  >
                    {t}
                  </button>
                )
              })}
            </div>
            <div className="flex gap-2 mt-3.5">
              <input
                className="flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-[14px] text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10"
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
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {samples.filter((x) => !cfg.options.sampleTypes.includes(x)).map((x) => (
                  <span key={x} className="chip bg-[#0F766E]/10 text-[#0F766E]">
                    {x}
                    <button type="button" onClick={() => toggleSample(x)} className="text-[#0F766E]/70 hover:text-[#0F766E]">×</button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 lg:sticky lg:top-6">
          <div className="relative overflow-hidden rounded-xl bg-[#0B192C] text-white p-5 shadow-sm border border-[#0B192C]">
            <div className="h-1 bg-[#C89D3C]/85 absolute top-0 left-0 right-0" />
            <div className="flex items-center gap-2 text-slate-300 text-[12.5px] mb-2">
              <Hash size={14} className="text-[#C89D3C]" /> رقم التقرير
            </div>
            <div className="font-display font-bold text-[28px] tabular-nums text-white" style={{ direction: 'ltr', textAlign: 'right' }}>
              {cfg.numbering.prefix} {nextNo != null ? formatSerial(nextNo, cfg.numbering) : '—'}
            </div>
            <p className="text-[11.5px] text-slate-300/80 mt-2.5 leading-relaxed">
              يُخصَّص الرقم تلقائياً عند الحفظ من تسلسل {cfg.numbering.monthly === false ? 'عام' : 'شهري'} يبدأ من{' '}
              <span className="tabular-nums">{formatSerial(cfg.numbering.start, cfg.numbering)}</span> وينتهي عند{' '}
              <span className="tabular-nums">{formatSerial(cfg.numbering.end, cfg.numbering)}</span>، ولا يُعاد استخدامه.
            </p>
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
            <div className="flex items-center gap-2 mb-3">
              <span className="w-7 h-7 rounded-lg bg-[#0F766E]/10 text-[#0F766E] grid place-items-center shrink-0">
                <FlaskConical size={15} />
              </span>
              <span className="text-[13px] font-semibold text-[#0B192C]">
                المواد الافتراضية — {PROFILE_LABEL[profileKey] || 'مدني'}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {profileList.length ? (
                profileList.map((sub) => (
                  <span key={sub.code} className="chip bg-[#0F766E]/10 text-[#0F766E]">{sub.nameAr}</span>
                ))
              ) : (
                <span className="text-[12px] text-slate-400">لا توجد مواد افتراضية لهذه الجهة — تُضاف يدوياً من شاشة القضية.</span>
              )}
            </div>
            <p className="text-[11.5px] text-slate-400 mt-2.5 leading-relaxed">
              تُضاف تلقائياً عند الحفظ كصفوف نتائج حالتها «لم تُسجَّل بعد» — لا تُولَّد أي نتيجة تلقائياً.
            </p>
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
            <div className="flex items-start gap-2 text-[12px] text-amber-800 bg-amber-50/90 border border-amber-200/80 rounded-xl p-3 leading-relaxed">
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-700" />
              <span>لا تُسجَّل أي نتائج تلقائياً. كل نتيجة تُدخل يدوياً وتُراجع من الكيميائي المختص قبل الاعتماد.</span>
            </div>
            <button
              type="submit"
              className="w-full mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-medium text-[14.5px] py-2.5 px-4 shadow-sm transition active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none"
              disabled={saving || !s.canWrite}
            >
              <Save size={16} /> {saving ? 'جارٍ الحفظ…' : 'حفظ القضية ومتابعة الفحوص'}
            </button>
            {!s.canWrite && <p className="text-[11.5px] text-slate-400 text-center mt-2">دورك الحالي لا يسمح بتسجيل قضايا</p>}
          </div>
        </div>
      </form>
    </div>
  )
}
