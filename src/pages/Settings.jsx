import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Settings as SettingsIcon, Building2, Hash, ListChecks, FlaskConical, Users, Database,
  Plus, Trash2, Save, Upload, X, Search, ExternalLink, ShieldCheck, Pencil, ArrowUp, ArrowDown, Download,
} from 'lucide-react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { storage } from '../lib/storage'
import { team } from '../lib/team'
import { useSession } from '../hooks/useSession'
import { ROLES, ROLE_LABEL, TEST_CARDS, TEST_MAP, DEFAULT_PROFILES, PROFILE_KEYS } from '../constants'
import { Field, SectionHeader, Modal, Spinner, toast, DangerConfirm } from '../components/ui'
import SubstancePicker from '../components/SubstancePicker'
import { ensureSeed, loadConfig, loadProfiles, saveConfigRow, saveProfiles, serialPeriod } from '../data'
import { exportAllData, importAllData } from '../lib/local/backup'

function ChipsEditor({ items, onChange, placeholder }) {
  const [val, setVal] = useState('')
  return (
    <div>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {items.map((x) => (
          <span key={x} className="chip bg-slate-100 text-slate-700">
            {x}
            <button type="button" onClick={() => onChange(items.filter((y) => y !== x))} className="text-slate-400 hover:text-rose-600"><X size={12} /></button>
          </span>
        ))}
        {!items.length && <span className="text-[12.5px] text-slate-400">لا توجد عناصر</span>}
      </div>
      <div className="flex gap-2">
        <input className="inp flex-1" value={val} onChange={(e) => setVal(e.target.value)} placeholder={placeholder} />
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            const v = val.trim()
            if (!v || items.includes(v)) return
            onChange([...items, v])
            setVal('')
          }}
        >
          إضافة
        </button>
      </div>
    </div>
  )
}

export default function SettingsPage() {
  const s = useSession()
  const [cfg, setCfg] = useState(null)
  const [lab, setLab] = useState(null)
  const [numbering, setNumbering] = useState(null)
  const [options, setOptions] = useState(null)
  const [counter, setCounter] = useState(null)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef(null)
  const [subQuery, setSubQuery] = useState('')
  const [editing, setEditing] = useState(null)
  const [savingSub, setSavingSub] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [profiles, setProfiles] = useState(DEFAULT_PROFILES)
  const [profileTab, setProfileTab] = useState('civilian')
  const [profilePicker, setProfilePicker] = useState(false)
  const [backupBusy, setBackupBusy] = useState(false)
  const importRef = useRef(null)
  const { data: substances } = useLiveShared('substances', { order: 'nameEn' })

  async function load() {
    const c = await loadConfig()
    setCfg(c); setLab(c.lab); setNumbering(c.numbering); setOptions(c.options)
    const pf = await loadProfiles().catch(() => ({ profiles: DEFAULT_PROFILES }))
    setProfiles({ ...DEFAULT_PROFILES, ...(pf?.profiles || {}) })
    const row = await db.getShared('labCounters', `counter-${serialPeriod(c.numbering)}`).catch(() => null)
    setCounter(row)
  }

  function moveProfile(key, index, delta) {
    setProfiles((p) => {
      const list = [...(p[key] || [])]
      const j = index + delta
      if (j < 0 || j >= list.length) return p
      const tmp = list[index]
      list[index] = list[j]
      list[j] = tmp
      return { ...p, [key]: list }
    })
  }

  function removeProfileCode(key, code) {
    setProfiles((p) => ({ ...p, [key]: (p[key] || []).filter((c) => c !== code) }))
  }

  function resetProfile(key) {
    setProfiles((p) => ({ ...p, [key]: [...(DEFAULT_PROFILES[key] || [])] }))
  }

  async function saveProfileSection() {
    setBusy(true)
    try {
      await saveProfiles(s.groupId, profiles)
      toast('تم حفظ ملفات الفحص — تُطبَّق على القضايا والدفعات الجديدة فقط', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر حفظ ملفات الفحص', 'error')
    } finally { setBusy(false) }
  }

  useEffect(() => {
    if (!s.groupId) return
    ensureSeed(s.groupId).then(load).catch((e) => toast(e?.say || 'تعذّر تحميل الإعدادات', 'error'))
  }, [s.groupId])

  const filteredSubs = useMemo(() => {
    const q = subQuery.trim().toLowerCase()
    const list = substances || []
    if (!q) return list
    return list.filter((x) => `${x.nameAr} ${x.nameEn} ${x.group}`.toLowerCase().includes(q))
  }, [substances, subQuery])

  if (!s.isAdmin) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10 text-center">
        <ShieldCheck size={34} className="mx-auto text-slate-300 mb-3" />
        <h1 className="font-display font-semibold text-[18px] text-primary">الإعدادات متاحة لمدير النظام فقط</h1>
        <p className="text-[13px] text-slate-500 mt-2">تواصل مع مدير النظام لتعديل إعدادات المعمل والترقيم وقائمة المواد.</p>
      </div>
    )
  }
  if (!lab || !numbering || !options) return <Spinner />

  async function saveSection(id, patch) {
    setBusy(true)
    try {
      await saveConfigRow(s.groupId, id, patch)
      await load()
      window.dispatchEvent(new Event('kashef:config'))
      toast('تم حفظ الإعدادات', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر حفظ الإعدادات', 'error')
    } finally { setBusy(false) }
  }

  async function onLogo(file) {
    if (!file) return
    setUploading(true)
    try {
      const { url } = await storage.upload(file, `lab-logo-${Date.now()}.${(file.name.split('.').pop() || 'png')}`)
      setLab((l) => ({ ...l, logoUrl: url }))
      await saveConfigRow(s.groupId, 'lab', { logoUrl: url })
      toast('تم رفع الشعار', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر رفع الشعار', 'error')
    } finally { setUploading(false) }
  }

  async function saveSub() {
    if (!editing?.nameEn?.trim() || !editing?.nameAr?.trim()) return toast('الاسم العربي والإنجليزي مطلوبان', 'error')
    setSavingSub(true)
    try {
      const code = editing.code || `custom_${Date.now().toString(36)}`
      const payload = {
        code,
        nameEn: editing.nameEn.trim(),
        nameAr: editing.nameAr.trim(),
        group: editing.group || 'مواد مضافة',
        tests: editing.tests || [],
      }
      await db.upsertShared('substances', payload, code, { groupId: s.groupId, visibleTo: 'group' })
      toast('تم حفظ المادة', 'success')
      setEditing(null)
    } catch (e) {
      toast(e?.say || 'تعذّر حفظ المادة', 'error')
    } finally { setSavingSub(false) }
  }

  async function removeSub() {
    if (!deleting) return
    try {
      await db.deleteShared('substances', deleting.code)
      toast('تم حذف المادة من القائمة', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر الحذف', 'error')
    } finally { setDeleting(null) }
  }

  async function exportBackup() {
    if (backupBusy) return
    setBackupBusy(true)
    try {
      const payload = await exportAllData()
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
      a.href = url
      a.download = `kashef-backup-${stamp}.json`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      toast('تم تصدير نسخة JSON كاملة', 'success')
    } catch (e) {
      toast(e?.message || 'تعذّر تصدير النسخة الاحتياطية', 'error')
    } finally {
      setBackupBusy(false)
    }
  }

  async function importBackup(file) {
    if (!file || backupBusy) return
    setBackupBusy(true)
    try {
      const text = await file.text()
      const payload = JSON.parse(text)
      const ok = window.confirm(
        'سيتم دمج بيانات الملف مع البيانات الحالية (السجلات ذات نفس المعرّف تُستبدل).\n\nهل تريد المتابعة؟',
      )
      if (!ok) return
      const res = await importAllData(payload, { replace: false })
      await load()
      toast(`تم استيراد ${res.count} سجلاً من النسخة الاحتياطية`, 'success')
    } catch (e) {
      toast(e?.message || 'تعذّر استيراد النسخة الاحتياطية', 'error')
    } finally {
      setBackupBusy(false)
      if (importRef.current) importRef.current.value = ''
    }
  }

  const nextSeq = counter ? Number(counter.last) + 1 : Number(numbering.start || 1)

  return (
    <div className="max-w-6xl mx-auto w-full px-4 md:px-8 py-5 md:py-7">
      <div className="mb-5">
        <h1 className="font-display font-semibold text-[20px] md:text-[24px] text-primary leading-tight">إعدادات النظام</h1>
        <p className="text-[12.5px] text-slate-500 mt-0.5">هوية المعمل، ترقيم التقارير، الجهات والعينات، وقائمة المواد المرجعية</p>
      </div>

      <div className="grid lg:grid-cols-2 gap-4 md:gap-5">
        {/* هوية المعمل */}
        <div className="card p-4 md:p-5">
          <SectionHeader title="هوية المعمل والتقرير" icon={Building2} desc="تظهر في ترويسة التقرير الرسمي" />
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="اسم الإدارة / الجهة" className="sm:col-span-2">
              <input className="inp" value={lab.labName || ''} onChange={(e) => setLab({ ...lab, labName: e.target.value })} />
            </Field>
            <Field label="اسم المعمل / القسم" className="sm:col-span-2">
              <input className="inp" value={lab.deptName || ''} onChange={(e) => setLab({ ...lab, deptName: e.target.value })} />
            </Field>
            <Field label="العنوان">
              <input className="inp" value={lab.address || ''} onChange={(e) => setLab({ ...lab, address: e.target.value })} />
            </Field>
            <Field label="الهاتف">
              <input className="inp" value={lab.phone || ''} onChange={(e) => setLab({ ...lab, phone: e.target.value })} />
            </Field>
            <Field label="عنوان التقرير">
              <input className="inp" value={lab.reportTitle || ''} onChange={(e) => setLab({ ...lab, reportTitle: e.target.value })} />
            </Field>
            <Field label="مسؤول التوقيع ١">
              <input className="inp" value={lab.signature1 || ''} onChange={(e) => setLab({ ...lab, signature1: e.target.value })} />
            </Field>
            <Field label="مسؤول التوقيع ٢">
              <input className="inp" value={lab.signature2 || ''} onChange={(e) => setLab({ ...lab, signature2: e.target.value })} />
            </Field>
            <Field label="مسؤول التوقيع ٣">
              <input className="inp" value={lab.signature3 || ''} onChange={(e) => setLab({ ...lab, signature3: e.target.value })} />
            </Field>
          </div>

          <div className="mt-3 rounded-xl border border-slate-200 p-3">
            <div className="text-[12.5px] font-medium text-slate-600 mb-2">شعار المعمل / القسم</div>
            <div className="flex items-center gap-3">
              {lab.logoUrl ? (
                <img src={lab.logoUrl} alt="شعار" className="w-16 h-16 object-contain rounded-lg border border-slate-200 bg-white" />
              ) : (
                <div className="w-16 h-16 rounded-lg border border-dashed border-slate-300 grid place-items-center text-slate-300"><Building2 size={22} /></div>
              )}
              <div className="flex gap-2">
                <button className="btn-ghost btn-sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
                  <Upload size={14} /> {uploading ? 'جارٍ الرفع…' : 'رفع شعار'}
                </button>
                {lab.logoUrl && (
                  <button className="btn-ghost btn-sm text-rose-600" onClick={() => { setLab({ ...lab, logoUrl: '' }); saveConfigRow(s.groupId, 'lab', { logoUrl: '' }) }}>
                    <Trash2 size={14} /> إزالة
                  </button>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onLogo(e.target.files?.[0])} />
            </div>
          </div>

          <label className="flex items-center gap-2.5 mt-3 text-[12.5px] text-slate-600">
            <input
              type="checkbox"
              className="w-4 h-4 accent-[rgb(var(--color-secondary))]"
              checked={!!lab.showFullId}
              onChange={(e) => setLab({ ...lab, showFullId: e.target.checked })}
            />
            السماح للمراجع بإظهار الرقم القومي كاملاً (يبقى مقنّعاً افتراضياً)
          </label>

          <label className="flex items-start gap-2.5 mt-3 text-[12.5px] text-slate-600">
            <input
              type="checkbox"
              className="w-4 h-4 mt-0.5 accent-[rgb(var(--color-secondary))]"
              checked={lab.paymentsEnabled !== false}
              onChange={(e) => setLab({ ...lab, paymentsEnabled: e.target.checked })}
            />
            <span>
              إظهار وحدة «الحسابات والمدفوعات»
              <span className="block text-[11px] text-slate-400 mt-0.5">
                أوقفها للعروض الحكومية والجامعية؛ تبقى البيانات والوحدة محفوظة ويمكن إعادة تفعيلها في أي وقت.
              </span>
            </span>
          </label>

          <button className="btn-primary mt-4" onClick={() => saveSection('lab', lab)} disabled={busy}><Save size={15} /> حفظ هوية المعمل</button>
        </div>

        {/* الترقيم */}
        <div className="card p-4 md:p-5">
          <SectionHeader title="ترقيم التقارير" icon={Hash} desc="تسلسل لا يُكرَّر ولا يُعاد استخدامه" />
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="بادئة الرقم">
              <input className="inp" value={numbering.prefix || ''} onChange={(e) => setNumbering({ ...numbering, prefix: e.target.value })} />
            </Field>
            <Field label="عدد الخانات" hint="مثال: 6 ← 059863">
              <input className="inp tabular-nums" inputMode="numeric" value={numbering.length} onChange={(e) => setNumbering({ ...numbering, length: Number(e.target.value) || 1 })} />
            </Field>
            <Field label="رقم البداية">
              <input className="inp tabular-nums" inputMode="numeric" value={numbering.start} onChange={(e) => setNumbering({ ...numbering, start: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="رقم النهاية">
              <input className="inp tabular-nums" inputMode="numeric" value={numbering.end} onChange={(e) => setNumbering({ ...numbering, end: Number(e.target.value) || 0 })} />
            </Field>
          </div>
          <label className="flex items-center gap-2.5 mt-3 text-[12.5px] text-slate-600">
            <input
              type="checkbox"
              className="w-4 h-4 accent-[rgb(var(--color-secondary))]"
              checked={numbering.monthly !== false}
              onChange={(e) => setNumbering({ ...numbering, monthly: e.target.checked })}
            />
            ترقيم شهري (يبدأ التسلسل من جديد كل شهر)
          </label>

          <div className="mt-4 rounded-xl bg-primary/[0.04] border border-primary/10 p-3 flex items-center justify-between">
            <div>
              <div className="text-[11.5px] text-slate-500">الرقم التالي المتوقع</div>
              <div className="font-display font-bold text-[20px] text-primary tabular-nums" style={{ direction: 'ltr', textAlign: 'right' }}>
                {numbering.prefix} {String(nextSeq).padStart(Math.max(1, Number(numbering.length) || 6), '0')}
              </div>
            </div>
            <div className="text-[11.5px] text-slate-400 text-left">
              آخر رقم مستخدم
              <div className="tabular-nums text-slate-600 font-medium" style={{ direction: 'ltr' }}>{counter ? counter.last : '—'}</div>
            </div>
          </div>
          <p className="text-[11.5px] text-slate-400 mt-2 leading-relaxed">
            تغيير البداية يؤثر على الفترات الجديدة فقط؛ الأرقام المستخدمة في قضايا محفوظة لا تتغير أبداً.
          </p>

          <button className="btn-primary mt-4" onClick={() => saveSection('numbering', numbering)} disabled={busy}><Save size={15} /> حفظ إعدادات الترقيم</button>
        </div>

        {/* الجهات والعينات */}
        <div className="card p-4 md:p-5">
          <SectionHeader title="الجهات المحيلة" icon={ListChecks} desc="تُستخدم في نموذج التسجيل والتصفية" />
          <ChipsEditor items={options.authorities} onChange={(v) => setOptions({ ...options, authorities: v })} placeholder="إضافة جهة محيلة…" />
          <button className="btn-primary mt-4" onClick={() => saveSection('options', { ...options })} disabled={busy}><Save size={15} /> حفظ</button>
        </div>

        <div className="card p-4 md:p-5">
          <SectionHeader title="أنواع العينات" icon={ListChecks} desc="خيارات العينات المتاحة عند التسجيل" />
          <ChipsEditor items={options.sampleTypes} onChange={(v) => setOptions({ ...options, sampleTypes: v })} placeholder="إضافة نوع عينة…" />
          <button className="btn-primary mt-4" onClick={() => saveSection('options', { ...options })} disabled={busy}><Save size={15} /> حفظ</button>
        </div>

        {/* المواد */}
        <div className="card p-4 md:p-5 lg:col-span-2">
          <SectionHeader
            title="قائمة المواد المرجعية"
            icon={FlaskConical}
            desc={`${(substances || []).length} مادة — الاسم العلمي الإنجليزي والطرق القادرة على كشف كل مادة`}
            action={<button className="btn-ghost btn-sm" onClick={() => setEditing({ nameAr: '', nameEn: '', group: 'مواد مضافة', tests: [] })}><Plus size={14} /> مادة جديدة</button>}
          />
          <div className="relative mb-3">
            <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="inp pr-10" value={subQuery} onChange={(e) => setSubQuery(e.target.value)} placeholder="بحث في المواد…" />
          </div>
          <div className="max-h-[420px] overflow-y-auto rounded-xl border border-slate-100 divide-y divide-slate-100">
            {filteredSubs.map((sub) => (
              <div key={sub.code} className="flex items-center gap-3 px-3 py-2.5">
                <div className="flex-1 min-w-0">
                  <div className="text-[13.5px] font-medium text-slate-800">{sub.nameAr}</div>
                  <div className="text-[11.5px] text-slate-400" style={{ direction: 'ltr', textAlign: 'right' }}>{sub.nameEn}</div>
                </div>
                <div className="hidden sm:flex gap-1 flex-wrap">
                  {(sub.tests || []).map((t) => <span key={t} className="chip bg-slate-100 text-slate-500 text-[10.5px]">{TEST_MAP[t]?.abbr || t}</span>)}
                </div>
                <span className="chip bg-primary/10 text-primary text-[10.5px] hidden md:inline">{sub.group}</span>
                <button className="p-1.5 text-slate-400 hover:text-primary" onClick={() => setEditing({ ...sub })} aria-label="تعديل"><Pencil size={14} /></button>
                <button className="p-1.5 text-slate-400 hover:text-rose-600" onClick={() => setDeleting(sub)} aria-label="حذف"><Trash2 size={14} /></button>
              </div>
            ))}
            {!filteredSubs.length && <div className="p-6 text-center text-[13px] text-slate-400">لا توجد مواد مطابقة</div>}
          </div>
        </div>

        {/* ملفات الفحص الافتراضية */}
        <div className="card p-4 md:p-5 lg:col-span-2">
          <SectionHeader
            title="ملفات الفحص الافتراضية"
            icon={FlaskConical}
            desc="المواد التي تُضاف تلقائياً لكل قضية أو دفعة جديدة حسب الجهة المحيلة — تعديل الملف لا يمسّ أي قضية مسجّلة"
          />
          <div className="flex flex-wrap gap-2 mb-3">
            {PROFILE_KEYS.map((p) => {
              const n = (profiles[p.key] || []).length
              return (
                <button
                  key={p.key}
                  onClick={() => setProfileTab(p.key)}
                  className={`rounded-xl border px-3.5 py-2 text-[13px] transition ${
                    profileTab === p.key ? 'border-secondary bg-secondary/10 text-secondary font-semibold' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {p.label} <span className="text-[11px] opacity-70 tabular-nums">({n})</span>
                </button>
              )
            })}
          </div>

          <div className="space-y-1.5">
            {(profiles[profileTab] || []).map((code, i, arr) => {
              const sub = (substances || []).find((x) => x.code === code)
              return (
                <div key={code} className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2">
                  <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-500 grid place-items-center text-[11px] tabular-nums shrink-0">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-medium text-slate-800 truncate">{sub?.nameAr || code}</div>
                    <div className="text-[11px] text-slate-400 truncate" style={{ direction: 'ltr', textAlign: 'right' }}>{sub?.nameEn || '—'}</div>
                  </div>
                  <button className="p-1.5 text-slate-400 hover:text-primary disabled:opacity-30" onClick={() => moveProfile(profileTab, i, -1)} disabled={i === 0} aria-label="أعلى">
                    <ArrowUp size={14} />
                  </button>
                  <button className="p-1.5 text-slate-400 hover:text-primary disabled:opacity-30" onClick={() => moveProfile(profileTab, i, 1)} disabled={i === arr.length - 1} aria-label="أسفل">
                    <ArrowDown size={14} />
                  </button>
                  <button className="p-1.5 text-slate-400 hover:text-rose-600" onClick={() => removeProfileCode(profileTab, code)} aria-label="إزالة">
                    <X size={14} />
                  </button>
                </div>
              )
            })}
            {!(profiles[profileTab] || []).length && (
              <p className="text-[12.5px] text-slate-400 py-2">لا توجد مواد في هذا الملف — أضفها من زر «إضافة مواد».</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2 mt-3">
            <button className="btn-ghost btn-sm" onClick={() => setProfilePicker(true)}><Plus size={14} /> إضافة مواد</button>
            <button className="btn-ghost btn-sm" onClick={() => resetProfile(profileTab)}>استعادة الافتراضي</button>
            <button className="btn-primary btn-sm ms-auto" onClick={saveProfileSection} disabled={busy}><Save size={14} /> حفظ الملفات</button>
          </div>
          <p className="text-[11.5px] text-slate-400 mt-2 leading-relaxed">
            ترتيب المواد هنا هو ترتيب ظهورها في شاشة إدخال النتائج والتقرير. القضايا المسجّلة سابقاً تحتفظ بموادها كما هي،
            وتغيير اسم مادة من قائمة المواد المرجعية ينعكس على الملفات الجديدة.
          </p>
        </div>

        {/* الفريق */}
        <div className="card p-4 md:p-5">
          <SectionHeader title="المستخدمون والصلاحيات" icon={Users} desc="الحساب والأدوار تُدار من شاشة الفريق" />
          <div className="space-y-1.5">
            {ROLES.map((r) => (
              <div key={r.name} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                <span className="text-[13px] text-slate-700">{r.label}</span>
                <span className="text-[11.5px] text-slate-400">
                  {r.admin ? 'كل الصلاحيات' : r.powers?.includes('write') ? 'قراءة وتعديل' : 'قراءة فقط'}
                </span>
              </div>
            ))}
          </div>
          <p className="text-[11.5px] text-slate-400 mt-2 leading-relaxed">
            الصلاحيات مطبَّقة محليًا على هذا الجهاز — دورك الحالي: {ROLE_LABEL[s.role] || 'مالك التطبيق'}.
          </p>
          <button className="btn-ghost w-full mt-3" onClick={() => team.openAdmin({ roles: ROLES })}>
            <Users size={15} /> إدارة الفريق والأدوار
          </button>
        </div>

        {/* النسخ الاحتياطي */}
        <div className="card p-4 md:p-5">
          <SectionHeader title="النسخ الاحتياطي والاسترجاع" icon={Database} />
          <p className="text-[12.5px] text-slate-600 leading-relaxed">
            نسخة JSON واحدة تحتوي كل القضايا والنتائج والتعليقات والإعدادات. احتفظ بها على فلاشة أو
            في مكان آمن بعد كل يوم عمل — الاسترجاع يدمج السجلات ذات نفس المعرّف.
            لا تُصدَّر كلمات المرور؛ الحسابات تبقى على هذا الجهاز.
          </p>
          <div className="flex flex-wrap gap-2 mt-3">
            <button className="btn-primary btn-sm" onClick={exportBackup} disabled={backupBusy}>
              <Download size={14} /> {backupBusy ? 'جارٍ التنفيذ…' : 'تصدير نسخة JSON'}
            </button>
            <button className="btn-ghost btn-sm" onClick={() => importRef.current?.click()} disabled={backupBusy}>
              <Upload size={14} /> استيراد نسخة
            </button>
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => importBackup(e.target.files?.[0])}
            />
            <Link to="/stats" className="btn-ghost btn-sm"><ExternalLink size={14} /> الإحصائيات والتصدير</Link>
            <Link to="/audit" className="btn-ghost btn-sm"><ShieldCheck size={14} /> سجل التدقيق</Link>
          </div>
          <div className="mt-3 rounded-xl bg-primary/[0.04] border border-primary/10 px-3 py-2 text-[11px] text-slate-500 leading-relaxed">
            الجهاز وحده يحمل البيانات. اعمل نسخة احتياطية قبل تحديث المتصفح أو تغيير الجهاز.
          </div>
        </div>
      </div>

      {/* نافذة تعديل مادة */}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.code ? 'تعديل مادة' : 'إضافة مادة جديدة'}
        footer={
          <>
            <button className="btn-ghost" onClick={() => setEditing(null)}>إلغاء</button>
            <button className="btn-primary" onClick={saveSub} disabled={savingSub}>{savingSub ? 'جارٍ الحفظ…' : 'حفظ'}</button>
          </>
        }
      >
        {editing && (
          <div className="space-y-3">
            <Field label="الاسم العربي *">
              <input className="inp" value={editing.nameAr} onChange={(e) => setEditing({ ...editing, nameAr: e.target.value })} />
            </Field>
            <Field label="الاسم العلمي بالإنجليزية *">
              <input className="inp" style={{ direction: 'ltr', textAlign: 'right' }} value={editing.nameEn} onChange={(e) => setEditing({ ...editing, nameEn: e.target.value })} />
            </Field>
            <Field label="المجموعة">
              <input className="inp" value={editing.group} onChange={(e) => setEditing({ ...editing, group: e.target.value })} />
            </Field>
            <div>
              <span className="lbl">طرق الفحص القادرة على كشف المادة</span>
              <div className="flex flex-wrap gap-1.5">
                {TEST_CARDS.map((t) => {
                  const on = (editing.tests || []).includes(t.code)
                  return (
                    <button
                      key={t.code}
                      type="button"
                      onClick={() => setEditing({ ...editing, tests: on ? editing.tests.filter((x) => x !== t.code) : [...(editing.tests || []), t.code] })}
                      className={`rounded-lg border px-2.5 py-1.5 text-[12px] transition ${on ? 'border-secondary bg-secondary/10 text-secondary' : 'border-slate-200 text-slate-500'}`}
                    >
                      {t.abbr}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <SubstancePicker
        open={profilePicker}
        onClose={() => setProfilePicker(false)}
        substances={substances || []}
        selected={profiles[profileTab] || []}
        title={`مواد ملف ${PROFILE_KEYS.find((p) => p.key === profileTab)?.label || ''}`}
        onSave={(codes) => setProfiles((p) => ({ ...p, [profileTab]: codes }))}
      />

      <DangerConfirm
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={removeSub}
        title="حذف مادة من القائمة"
        body={`سيتم حذف «${deleting?.nameAr}» من قائمة المواد المتاحة. النتائج المسجلة سابقاً بهذه المادة لا تتأثر.`}
        confirmLabel="حذف"
      />
    </div>
  )
}
