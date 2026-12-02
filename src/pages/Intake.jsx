import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Layers, Plus, Table2, ArrowLeft, ClipboardList, FlaskConical, Settings2,
  CalendarDays, Beaker, Building2, ShieldCheck, CheckCircle2, AlertTriangle, Users,
} from 'lucide-react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { useSession } from '../hooks/useSession'
import { Field, Modal, SectionHeader, Stat, Spinner, toast } from '../components/ui'
import SubstancePicker from '../components/SubstancePicker'
import { TEST_CARDS, TEST_MAP, DEFAULT_PROFILES } from '../constants'
import { ensureSeed, loadConfig, loadProfiles } from '../data'
import {
  CATEGORIES, CATEGORY_LABEL, CATEGORY_TONE, DEFAULT_TEMPLATES, FIELD_DEFS,
  fieldsForCategory, loadTemplates, makeBatchNo, saveTemplates,
} from '../intake'

const today = () => new Date().toISOString().slice(0, 10)
const BATCH_STATUS = {
  draft: { label: 'قيد التسجيل', tone: 'bg-amber-50 text-amber-700 border-amber-200' },
  committed: { label: 'محفوظة', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  closed: { label: 'مغلقة', tone: 'bg-slate-100 text-slate-600 border-slate-200' },
}

export default function Intake() {
  const s = useSession()
  const nav = useNavigate()
  const { data: batches, loading } = useLiveShared('intakeBatches', { order: '-createdAt', limit: 100 })
  const { data: substances } = useLiveShared('substances', { order: 'nameEn' })
  const [cfg, setCfg] = useState(null)
  const [templates, setTemplates] = useState(DEFAULT_TEMPLATES)
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [showTemplates, setShowTemplates] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [profiles, setProfiles] = useState(DEFAULT_PROFILES)
  const [form, setForm] = useState({
    label: '',
    category: 'civilian',
    regDate: today(),
    sampleType: '',
    authority: '',
    org: '',
    testCodes: ['tlc', 'immuno'],
    substanceCodes: [],
  })

  useEffect(() => {
    if (!s.groupId) return
    let alive = true
    ;(async () => {
      try {
        await ensureSeed(s.groupId)
        const c = await loadConfig()
        const t = await loadTemplates()
        const pf = await loadProfiles().catch(() => ({ profiles: DEFAULT_PROFILES }))
        if (!alive) return
        setCfg(c)
        setTemplates(t)
        setProfiles({ ...DEFAULT_PROFILES, ...(pf?.profiles || {}) })
        setForm((f) => ({ ...f, sampleType: f.sampleType || c.options.sampleTypes[0] || '', authority: f.authority || c.options.authorities[0] || '' }))
      } catch (e) {
        if (alive) toast(e?.say || 'تعذّر تحميل إعدادات المختبر', 'error')
      }
    })()
    return () => { alive = false }
  }, [s.groupId])

  // ملف الفحص الافتراضي يتبع فئة الدفعة — يُطبَّق على الصفوف الجديدة في الدفعة
  useEffect(() => {
    const codes = profiles[form.category] || []
    const authority = form.category === 'prosecution' ? 'نيابة' : form.category === 'emergency' ? 'طوارئ' : 'مدني'
    setForm((f) => ({ ...f, substanceCodes: codes, authority }))
  }, [form.category, profiles])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const toggleTest = (code) =>
    setForm((f) => ({
      ...f,
      testCodes: f.testCodes.includes(code) ? f.testCodes.filter((c) => c !== code) : [...f.testCodes, code],
    }))

  async function createBatch() {
    if (!s.groupId) return
    setBusy(true)
    try {
      const row = await db.insertShared(
        'intakeBatches',
        {
          batchNo: makeBatchNo(),
          label: form.label.trim(),
          category: form.category,
          regDate: form.regDate,
          sampleType: form.sampleType,
          authority: form.authority,
          org: form.org.trim(),
          testCodes: form.testCodes,
          substanceCodes: form.substanceCodes,
          rows: [],
          totalRows: 0,
          committedCount: 0,
          status: 'draft',
          createdByName: s.personName,
        },
        undefined,
        { groupId: s.groupId, visibleTo: 'group', writableBy: 'members' },
      )
      toast('تم إنشاء الدفعة — أضف الحالات الآن', 'success')
      nav(`/intake/${row.id}`)
    } catch (e) {
      toast(e?.say || 'تعذّر إنشاء الدفعة. تحقق من صلاحياتك أو الاتصال.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const stats = useMemo(() => {
    const list = batches || []
    return {
      batches: list.length,
      registered: list.reduce((n, b) => n + (Number(b.committedCount) || 0), 0),
      drafts: list.filter((b) => b.status === 'draft').length,
      pending: list.reduce((n, b) => n + Math.max(0, (b.rows?.length || 0)), 0),
    }
  }, [batches])

  const authorities = cfg?.options?.authorities || ['مدني', 'نيابة', 'طوارئ']
  const sampleTypes = cfg?.options?.sampleTypes || ['بول', 'دم']

  return (
    <div className="max-w-7xl mx-auto w-full px-4 md:px-8 py-5 md:py-7">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-secondary/10 text-secondary grid place-items-center shrink-0">
            <Table2 size={21} />
          </div>
          <div>
            <h1 className="font-display font-semibold text-[20px] md:text-[24px] text-primary leading-tight">
              التسجيل الجماعي للحالات
            </h1>
            <p className="text-[12.5px] text-slate-500 mt-0.5">
              دفعات استلام كبيرة من المدني والنيابة — جدول إدخال سريع مع ترقيم وحفظ آمن لكل قضية على حدة
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          {s.isAdmin && (
            <button className="btn-ghost" onClick={() => setShowTemplates(true)}>
              <Settings2 size={15} /> قوالب التسجيل
            </button>
          )}
          <button className="btn-teal" onClick={() => setCreating(true)} disabled={!s.canWrite}>
            <Plus size={16} /> دفعة جديدة
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-5">
        <Stat label="عدد الدفعات" value={stats.batches} icon={Layers} tone="teal" />
        <Stat label="قضايا مسجّلة" value={stats.registered} icon={CheckCircle2} sub="من التسجيل الجماعي" />
        <Stat label="دفعات قيد التسجيل" value={stats.drafts} icon={ClipboardList} />
        <Stat label="صفوف تنتظر الحفظ" value={stats.pending} icon={AlertTriangle} />
      </div>

      <div className="card overflow-hidden">
        <div className="px-4 md:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers size={16} className="text-secondary" />
            <h2 className="font-display font-semibold text-[15px] text-primary">الدفعات</h2>
          </div>
          <span className="text-[12px] text-slate-400">{(batches || []).length} دفعة</span>
        </div>
        {loading ? (
          <Spinner />
        ) : !(batches || []).length ? (
          <div className="py-12 px-6 text-center">
            <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 grid place-items-center mx-auto mb-3">
              <Table2 size={24} />
            </div>
            <p className="font-display font-semibold text-slate-700">لا توجد دفعات بعد</p>
            <p className="text-[13px] text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
              ابدأ دفعة جديدة لتسجيل عشرات الحالات في جدول واحد، مع إعدادات مشتركة للعينة وطرق الفحص، واستيراد من Excel.
            </p>
            <button className="btn-teal mt-4" onClick={() => setCreating(true)} disabled={!s.canWrite}>
              <Plus size={16} /> إنشاء دفعة
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead>
                <tr>
                  <th className="th">رقم الدفعة</th>
                  <th className="th">الفئة</th>
                  <th className="th">التاريخ</th>
                  <th className="th">الصفوف</th>
                  <th className="th">قضايا مسجّلة</th>
                  <th className="th">الحالة</th>
                  <th className="th">أنشأها</th>
                  <th className="th"></th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => {
                  const st = BATCH_STATUS[b.status] || BATCH_STATUS.draft
                  const rowsLeft = b.rows?.length || 0
                  return (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="td">
                        <div className="font-medium text-primary" style={{ direction: 'ltr', textAlign: 'right' }}>{b.batchNo}</div>
                        {b.label && <div className="text-[11.5px] text-slate-400">{b.label}</div>}
                      </td>
                      <td className="td">
                        <span className={`chip border ${CATEGORY_TONE[b.category] || CATEGORY_TONE.civilian}`}>
                          {CATEGORY_LABEL[b.category] || 'مدني'}
                        </span>
                      </td>
                      <td className="td text-slate-500 tabular-nums">{b.regDate || '—'}</td>
                      <td className="td tabular-nums text-slate-600">{rowsLeft + (Number(b.committedCount) || 0)}</td>
                      <td className="td">
                        <span className="font-medium text-emerald-700 tabular-nums">{Number(b.committedCount) || 0}</span>
                        {rowsLeft > 0 && <span className="text-[11.5px] text-amber-700"> · {rowsLeft} بحاجة لاستكمال</span>}
                      </td>
                      <td className="td"><span className={`chip border ${st.tone}`}>{st.label}</span></td>
                      <td className="td text-slate-500 text-[12.5px]">{b.createdByName || '—'}</td>
                      <td className="td">
                        <div className="flex items-center gap-3">
                          <Link to={`/intake/${b.id}`} className="text-[12.5px] text-secondary font-medium hover:underline whitespace-nowrap">
                            المحرر
                          </Link>
                          <Link to={`/intake/${b.id}/monitor`} className="text-[12.5px] text-slate-500 hover:underline whitespace-nowrap">
                            المتابعة
                          </Link>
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

      <div className="mt-4 grid md:grid-cols-3 gap-3">
        <div className="card p-4 md:col-span-2">
          <SectionHeader title="قواعد ثابتة في التسجيل الجماعي" icon={ShieldCheck} desc="التسجيل الجماعي ينظّم الاستلام فقط" />
          <ul className="text-[12.5px] text-slate-600 space-y-1.5 leading-relaxed">
            <li>• كل صف يُنشئ قضية مستقلة برقم تقرير خاص بها، ولا يُنسخ أي نتيجة أو تعليق بين الحالات.</li>
            <li>• لا تُولَّد أي نتائج معملية تلقائياً — تُدخل يدوياً وتُراجع لكل قضية على حدة.</li>
            <li>• لا يُصنَّف أي صف كموجب أو سالب إلا بعد إدخال النتائج واعتمادها من الكيميائي المراجع.</li>
            <li>• حفظ الدفعة قابل للتكرار بأمان: الصفوف المسجّلة سابقاً تُتجاهل ولا تتكرر.</li>
          </ul>
        </div>
        <div className="card p-4">
          <SectionHeader title="آخر دفعة" icon={FlaskConical} />
          {batches?.[0] ? (
            <div className="text-[13px] text-slate-600 space-y-1.5">
              <div className="font-medium text-primary" style={{ direction: 'ltr', textAlign: 'right' }}>{batches[0].batchNo}</div>
              <div className="flex items-center gap-1.5"><Users size={13} className="text-slate-400" /> {batches[0].committedCount || 0} قضية مسجّلة</div>
              <div className="flex items-center gap-1.5"><Beaker size={13} className="text-slate-400" /> {batches[0].sampleType || 'بدون نوع عينة افتراضي'}</div>
              <Link to={`/intake/${batches[0].id}/monitor`} className="btn-ghost btn-sm mt-2 w-full">
                فتح المتابعة <ArrowLeft size={13} />
              </Link>
            </div>
          ) : (
            <p className="text-[13px] text-slate-500">لم تُنشأ دفعات بعد.</p>
          )}
        </div>
      </div>

      {/* إنشاء دفعة */}
      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="دفعة تسجيل جديدة"
        subtitle="الإعدادات المشتركة تُورَّث لكل صف ويمكن تجاوزها لكل قضية"
        size="lg"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setCreating(false)}>إلغاء</button>
            <button className="btn-teal" onClick={createBatch} disabled={busy}>
              <Plus size={16} /> {busy ? 'جارٍ الإنشاء…' : 'إنشاء الدفعة'}
            </button>
          </>
        }
      >
        <div className="grid sm:grid-cols-2 gap-3.5">
          <Field label="فئة الدفعة *">
            <div className="flex gap-2">
              {CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  onClick={() => setForm((f) => ({ ...f, category: c.key }))}
                  className={`flex-1 rounded-xl border px-3 py-2 text-[13px] transition ${
                    form.category === c.key ? 'border-secondary bg-secondary/10 text-secondary font-medium' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </Field>
          <Field label="وصف الدفعة (اختياري)">
            <input className="inp" value={form.label} onChange={set('label')} placeholder="مثال: استلام النيابة — دفعة الأحد" />
          </Field>
          <Field label="تاريخ التسجيل الافتراضي">
            <input type="date" className="inp" value={form.regDate} onChange={set('regDate')} />
          </Field>
          <Field label="نوع العينة الافتراضي">
            <select className="inp" value={form.sampleType} onChange={set('sampleType')}>
              <option value="">— بدون —</option>
              {sampleTypes.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="الجهة المحيلة الافتراضية">
            <select className="inp" value={form.authority} onChange={set('authority')}>
              <option value="">— بدون —</option>
              {authorities.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </Field>
          {form.category === 'prosecution' && (
            <Field label="الجهة / الإدارة (نيابة)">
              <input className="inp" value={form.org} onChange={set('org')} placeholder="مثال: نيابة وسط القاهرة" />
            </Field>
          )}
        </div>

        <div className="mt-4">
          <span className="lbl">طرق الفحص المستخدمة في الدفعة</span>
          <div className="flex flex-wrap gap-2">
            {TEST_CARDS.map((t) => {
              const on = form.testCodes.includes(t.code)
              return (
                <button
                  key={t.code}
                  onClick={() => toggleTest(t.code)}
                  className={`rounded-xl border px-3 py-1.5 text-[12.5px] transition ${
                    on ? 'border-secondary bg-secondary/10 text-secondary font-medium' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {t.nameAr} <span className="text-[11px] opacity-70">({t.abbr})</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[13px] font-medium text-slate-700">لوحة المواد الافتراضية</div>
              <div className="text-[11.5px] text-slate-500">
                {form.substanceCodes.length ? `${form.substanceCodes.length} مادة ستُضاف كصفوف نتائج فارغة لكل قضية` : 'لم تُختر مواد — يمكن اختيارها لكل قضية على حدة'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                مصدرها ملف الفحص الافتراضي لفئة «{CATEGORY_LABEL[form.category]}» — يمكن تعديلها لهذه الدفعة دون تغيير الملف
              </div>
            </div>
            <button className="btn-ghost btn-sm" onClick={() => setPickerOpen(true)}>
              <FlaskConical size={14} /> اختيار
            </button>
          </div>
          {form.substanceCodes.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2.5">
              {form.substanceCodes.slice(0, 12).map((code) => {
                const sub = (substances || []).find((x) => x.code === code)
                return <span key={code} className="chip bg-secondary/10 text-secondary">{sub?.nameAr || code}</span>
              })}
              {form.substanceCodes.length > 12 && <span className="chip bg-slate-100 text-slate-500">+{form.substanceCodes.length - 12}</span>}
            </div>
          )}
        </div>

        <div className="mt-4 flex items-start gap-2 text-[12px] text-slate-500 bg-slate-50 border border-slate-100 rounded-xl p-3 leading-relaxed">
          <CalendarDays size={15} className="mt-0.5 shrink-0 text-slate-400" />
          <span>لن تُسجَّل أي قضية الآن. تُحفظ الدفعة كمسودة، وتُنشأ القضايا بأرقام تقارير متسلسلة عند اعتماد الحفظ.</span>
        </div>
      </Modal>

      <SubstancePicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        substances={substances}
        selected={form.substanceCodes}
        onSave={(codes) => setForm((f) => ({ ...f, substanceCodes: codes }))}
      />

      <TemplatesModal
        open={showTemplates}
        onClose={() => setShowTemplates(false)}
        groupId={s.groupId}
        templates={templates}
        onSaved={setTemplates}
      />
    </div>
  )
}

// ── إعداد الحقول الإلزامية لكل فئة ──────────────────────────────────────
function TemplatesModal({ open, onClose, groupId, templates, onSaved }) {
  const [draft, setDraft] = useState(templates)
  const [saving, setSaving] = useState(false)
  const [cat, setCat] = useState('civilian')

  useEffect(() => { if (open) setDraft(templates) }, [open, templates])

  const fields = fieldsForCategory(cat)
  const required = draft?.[cat]?.required || []

  const toggle = (key) => {
    const next = required.includes(key) ? required.filter((k) => k !== key) : [...required, key]
    setDraft((d) => ({ ...d, [cat]: { required: next } }))
  }

  async function save() {
    setSaving(true)
    try {
      await saveTemplates(groupId, draft)
      onSaved(draft)
      toast('تم حفظ قوالب التسجيل', 'success')
      onClose()
    } catch (e) {
      toast(e?.say || 'تعذّر حفظ القوالب', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="قوالب التسجيل لكل فئة"
      subtitle="حدّد الحقول الإلزامية — لا تُفرض نفس الحقول الإدارية على كل الفئات"
      size="md"
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>إلغاء</button>
          <button className="btn-teal" onClick={save} disabled={saving}>{saving ? 'جارٍ الحفظ…' : 'حفظ القوالب'}</button>
        </>
      }
    >
      <div className="flex gap-2 mb-4">
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            onClick={() => setCat(c.key)}
            className={`flex-1 rounded-xl border px-3 py-2 text-[13px] transition ${
              cat === c.key ? 'border-secondary bg-secondary/10 text-secondary font-medium' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div className="grid sm:grid-cols-2 gap-1.5">
        {fields.map((f) => {
          const on = required.includes(f.key)
          return (
            <button
              key={f.key}
              onClick={() => toggle(f.key)}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[13px] text-start transition ${
                on ? 'border-secondary bg-secondary/5 text-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span className={`w-4 h-4 rounded border grid place-items-center shrink-0 ${on ? 'bg-secondary border-secondary text-white' : 'border-slate-300'}`}>
                {on && <CheckCircle2 size={11} />}
              </span>
              {f.label}
            </button>
          )
        })}
      </div>
      <p className="text-[11.5px] text-slate-400 mt-3 leading-relaxed">
        الحقول غير الاختيارية تُعرض في الجدول لكن لا تمنع الحفظ. رقم التقرير يُخصَّص تلقائياً لكل قضية ولا يظهر هنا.
      </p>
    </Modal>
  )
}
