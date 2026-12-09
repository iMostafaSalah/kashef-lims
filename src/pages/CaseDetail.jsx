import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowRight, UserRound, Beaker, FlaskConical, ClipboardCheck, FileText, Save,
  Search, Check, X, AlertTriangle, Lock, History, Trash2, Plus, Printer, Sparkles,
  Paperclip, Wallet, Route as RouteIcon, ChevronLeft, QrCode,
} from 'lucide-react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { useSession } from '../hooks/useSession'
import { CASE_STATUS, RESULT_OPTIONS, TEST_CARDS, TEST_MAP, ROLE_LABEL, TRACKING_STATES, TRACKING_LABEL, TRACKING_MAP } from '../constants'
import {
  Field, SectionHeader, Spinner, StatusPill, ResultPill, Modal,
  DangerConfirm, EmptyState, toast,
} from '../components/ui'
import ResultsTable from '../components/ResultsTable'
import PaymentPanel from '../components/PaymentPanel'
import CaseDocuments from '../components/CaseDocuments'
import SampleLabelModal from '../components/SampleLabelModal'
import {
  addComment, addResultRows, deleteCase, deleteComment, ensureSeed, loadConfig,
  listResults, maskNationalId, removeResultRow, saveReportSnapshot, setResultValue,
  suggestComments, summarizeResults, updateCase, updateComment, getGroupId,
} from '../data'

const TABS = [
  { key: 'info', label: 'البيانات', icon: UserRound },
  { key: 'samples', label: 'العينات والفحوص', icon: Beaker },
  { key: 'tests', label: 'اختيار المواد', icon: FlaskConical },
  { key: 'results', label: 'النتائج', icon: ClipboardCheck },
  { key: 'review', label: 'المراجعة', icon: Check },
  { key: 'docs', label: 'المستندات', icon: Paperclip },
  { key: 'payment', label: 'الحساب', icon: Wallet },
  { key: 'tracking', label: 'المتابعة', icon: RouteIcon },
  { key: 'report', label: 'التقرير', icon: FileText },
]

export default function CaseDetail() {
  const { id } = useParams()
  const s = useSession()
  const nav = useNavigate()
  const [tab, setTab] = useState('info')
  const [row, setRow] = useState(null)
  const [cfg, setCfg] = useState(null)
  const [loadErr, setLoadErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const { data: results } = useLiveShared('labResults', { filters: { caseId: id } })
  const { data: comments } = useLiveShared('labComments', { filters: { caseId: id } })
  const { data: catalog } = useLiveShared('substances', { order: 'nameEn' })
  const [form, setForm] = useState(null)
  const [samples, setSamples] = useState([])
  const [query, setQuery] = useState('')
  const [confirmApprove, setConfirmApprove] = useState(false)
  const [preliminary, setPreliminary] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [labelOpen, setLabelOpen] = useState(false)
  const [history, setHistory] = useState(null)
  const [newComment, setNewComment] = useState('')

  async function reload() {
    try {
      const r = await db.getShared('labCases', id)
      if (!r) { setLoadErr('القضية غير موجودة أو لا تملك صلاحية قراءتها'); return }
      setRow(r)
      setForm({
        patientName: r.patientName || '',
        patientAge: r.patientAge || '',
        gender: r.gender || '',
        nationalId: r.nationalId || '',
        regDate: r.regDate || '',
        authority: r.authority || '',
        caseNo: r.caseNo || '',
        notes: r.notes || '',
        refNo: r.refNo || '',
        refDate: r.refDate || '',
        org: r.org || '',
      })
      setSamples(r.samples || [])
    } catch (e) {
      setLoadErr(e?.say || 'تعذّر تحميل القضية')
    }
  }

  useEffect(() => { reload() }, [id])
  useEffect(() => {
    ensureSeed(s.groupId).catch((err) => console.error('[CaseDetail] ensureSeed failed:', err))
    loadConfig()
      .then(setCfg)
      .catch((err) => {
        console.error('[CaseDetail] loadConfig failed:', err)
        toast(err?.say || 'تعذّر تحميل إعدادات المعمل', 'error')
      })
  }, [s.groupId])
  useEffect(() => {
    if (tab !== 'review' || !row) return
    db.history('labCases', id, { limit: 12 })
      .then(setHistory)
      .catch((err) => {
        console.error('[CaseDetail] history load failed:', err)
        setHistory([])
      })
  }, [tab, row?.status, row?.updatedAt, id])

  const frozen = row?.status === 'approved'
  const editable = !frozen && s.canWrite
  const selected = useMemo(() => new Set((results || []).map((r) => r.substanceCode)), [results])
  const summary = useMemo(() => summarizeResults(results || []), [results])
  const pendingCount = summary.pending
  const suggestions = useMemo(() => suggestComments(results || []), [results])

  if (loadErr) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <EmptyState icon={AlertTriangle} title="تعذّر فتح القضية" desc={loadErr} action={<button className="btn-ghost" onClick={() => nav('/cases')}>العودة للأرشيف</button>} />
      </div>
    )
  }
  if (!row || !form) return <Spinner />

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const reveal = s.canApprove && cfg?.lab?.showFullId

  async function saveInfo() {
    setBusy(true)
    try {
      await updateCase(id, { ...form, samples })
      await reload()
      toast('تم حفظ البيانات', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر الحفظ — قد تكون القضية معتمدة أو صلاحيتك لا تسمح', 'error')
    } finally { setBusy(false) }
  }

  async function saveSamples(next) {
    setSamples(next)
    try {
      await updateCase(id, { samples: next })
      await reload()
    } catch (e) {
      toast(e?.say || 'تعذّر حفظ العينات', 'error')
    }
  }

  async function toggleTestCard(code) {
    const cur = row.testIds || []
    const next = cur.includes(code) ? cur.filter((x) => x !== code) : [...cur, code]
    try {
      await updateCase(id, { testIds: next })
      await reload()
    } catch (e) {
      toast(e?.say || 'تعذّر تحديث طرق الفحص', 'error')
    }
  }

  async function toggleSubstance(sub) {
    setBusy(true)
    try {
      if (selected.has(sub.code)) {
        const r = (results || []).find((x) => x.substanceCode === sub.code)
        if (r) await removeResultRow(r.id)
      } else {
        await addResultRows(s.groupId, id, [sub])
      }
    } catch (e) {
      toast(e?.say || 'تعذّر تحديث المواد المختارة', 'error')
    } finally { setBusy(false) }
  }

  async function patchResult(r, patch) {
    try {
      await setResultValue(r.id, patch)
    } catch (e) {
      toast(e?.say || 'تعذّر حفظ النتيجة', 'error')
    }
  }

  async function setStatus(status, extra = {}) {
    setBusy(true)
    try {
      if (status === 'approved') {
        const toFreeze = (results || []).filter((r) => !r.frozen)
        if (toFreeze.length) {
          await db.batch(
            toFreeze.map((r) => ({
              action: 'updateShared', collection: 'labResults', id: r.id, data: { frozen: true },
            })),
          )
        }
        await updateCase(id, {
          status,
          summary: summary,
          reviewedByName: s.personName,
          resultsStatus: pendingCount ? 'in_progress' : 'complete',
          pendingCount,
          preliminary: !!extra.preliminary,
        })
        try {
          await saveReportSnapshot(s.groupId, { ...row, status, summary }, results || [], comments || [], cfg?.lab || {})
          toast('تم اعتماد التقرير نهائياً وقفل النتائج من التعديل', 'success')
        } catch (snapErr) {
          console.error('[CaseDetail] saveReportSnapshot failed:', snapErr)
          toast(snapErr?.say || 'تم اعتماد القضية، لكن تعذّر حفظ نسخة التقرير في السجل', 'error')
        }
        setTab('report')
      } else {
        await updateCase(id, { status, submittedByName: s.personName })
        toast('تم تحديث حالة القضية', 'success')
      }
      await reload()
    } catch (e) {
      console.error('[CaseDetail] setStatus failed:', e)
      toast(e?.say || 'تعذّر تغيير حالة القضية وقفل النتائج', 'error')
    } finally { setBusy(false) }
  }

  async function addApprovedComment(text, ruleId) {
    if (!text.trim()) return
    setBusy(true)
    try {
      const c = await addComment(s.groupId, id, text.trim(), ruleId)
      await updateComment(c.id, { approved: true, approvedByName: s.personName })
      setNewComment('')
      toast('أُضيف التعليق واعتُمد', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر إضافة التعليق — يحتاج صلاحية كيميائي مراجع', 'error')
    } finally { setBusy(false) }
  }

  async function doDelete() {
    try {
      await db.batch([
        ...(results || []).map((r) => ({ action: 'deleteShared', collection: 'labResults', id: r.id })),
        ...(comments || []).map((c) => ({ action: 'deleteShared', collection: 'labComments', id: c.id })),
        { action: 'deleteShared', collection: 'labCases', id },
      ])
      toast('تم حذف القضية', 'success')
      nav('/cases')
    } catch (e) {
      toast(e?.say || 'تعذّر حذف القضية (متاح للمدير على المسودات فقط)', 'error')
    }
  }

  const filteredCatalog = (catalog || []).filter((sub) => {
    const q = query.trim().toLowerCase()
    if (q && !(`${sub.nameAr} ${sub.nameEn} ${sub.group}`).toLowerCase().includes(q)) return false
    const cards = row.testIds || []
    if (cards.length && !sub.tests?.some((t) => cards.includes(t))) return false
    return true
  })

  return (
    <div className="max-w-6xl mx-auto w-full px-4 md:px-8 py-6 md:py-8">
      <button
        onClick={() => nav('/cases')}
        className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#E2E8F0] px-3 py-1.5 text-[13px] font-medium text-slate-700 shadow-sm hover:bg-slate-50 transition mb-4"
      >
        <ArrowRight size={15} /> الأرشيف
      </button>

      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5 mb-5">
        <div className="flex flex-wrap items-start gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-display font-bold text-[20px] text-[#0B192C] tabular-nums" style={{ direction: 'ltr' }}>{row.reportNo}</span>
              <StatusPill status={row.status} />
              {row.preliminary && <span className="chip bg-amber-50 text-amber-800 border border-amber-200/80">تقرير مبدئي</span>}
              {row.demo && <span className="chip bg-[#C89D3C]/15 text-[#9A7420] border border-[#C89D3C]/30">بيانات تجريبية</span>}
              {row.batchId && (
                <Link to={`/intake/${row.batchId}/monitor`} className="chip bg-[#0F766E]/10 text-[#0F766E] hover:underline">
                  دفعة {row.batchNo || ''}
                </Link>
              )}
            </div>
            <h1 className="font-display font-semibold text-[19px] md:text-[22px] text-[#0B192C] mt-1.5">{row.patientName}</h1>
            <p className="text-[13px] text-slate-500 mt-1 tabular-nums">
              {row.authority || '—'} · {row.caseNo || 'بدون رقم قضية'} · {row.regDate || '—'} ·{' '}
              <span style={{ direction: 'ltr' }}>{row.internalId}</span>
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setLabelOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#E2E8F0] hover:bg-slate-50 text-[#0B192C] px-3.5 py-2 text-[13px] font-medium shadow-sm transition"
            >
              <QrCode size={15} className="text-[#0F766E]" /> طباعة استيكر العينة
            </button>
            <Link
              to={`/report/${id}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white px-3.5 py-2 text-[13px] font-medium shadow-sm transition"
            >
              <Printer size={15} /> معاينة التقرير
            </Link>
            {s.isAdmin && row.status === 'draft' && (
              <button className="btn-ghost btn-sm text-rose-600 border-rose-200 hover:bg-rose-50" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={15} /> حذف
              </button>
            )}
          </div>
        </div>

        {frozen && (
          <div className="mt-4 flex items-center gap-2 text-[12.5px] text-emerald-900 bg-emerald-50/80 border border-emerald-200 rounded-xl px-3.5 py-2.5">
            <Lock size={15} className="text-emerald-700 shrink-0" /> تقرير معتمد ونهائي — النتائج مقفلة ولا يمكن تعديلها. أي تعديل لاحق يتم بقضية/نسخة جديدة.
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 mt-4">
          <div className="rounded-xl bg-[#F6F8FA] border border-[#E2E8F0]/70 px-3.5 py-2.5">
            <div className="text-[11.5px] text-slate-500">مواد مختارة</div>
            <div className="font-display font-semibold text-[17px] text-[#0B192C] tabular-nums mt-0.5">{results.length}</div>
          </div>
          <div className="rounded-xl bg-rose-50/70 border border-rose-200/70 px-3.5 py-2.5">
            <div className="text-[11.5px] text-rose-700">نتائج موجبة</div>
            <div className="font-display font-semibold text-[17px] text-rose-700 tabular-nums mt-0.5">{summary.positive}</div>
          </div>
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 px-3.5 py-2.5">
            <div className="text-[11.5px] text-emerald-700">نتائج سالبة</div>
            <div className="font-display font-semibold text-[17px] text-emerald-700 tabular-nums mt-0.5">{summary.negative}</div>
          </div>
          <div className="rounded-xl bg-[#F6F8FA] border border-[#E2E8F0]/70 px-3.5 py-2.5">
            <div className="text-[11.5px] text-slate-500">لم تُسجَّل بعد</div>
            <div className="font-display font-semibold text-[17px] text-[#0B192C] tabular-nums mt-0.5">{summary.pending}</div>
          </div>
        </div>
      </div>

      {/* التبويبات */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 mb-5 -mx-1 px-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-medium transition ${
              tab === t.key
                ? 'bg-[#0F766E] text-white shadow-sm'
                : 'bg-white text-slate-600 border border-[#E2E8F0] hover:bg-slate-50'
            }`}
          >
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'info' && (
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
          <SectionHeader title="بيانات المفحوص والقضية" icon={UserRound} desc={editable ? 'يمكن التعديل حتى اعتماد التقرير' : 'غير قابل للتعديل في الحالة الحالية'} />
          <div className="grid sm:grid-cols-2 gap-3.5">
            <Field label="اسم المفحوص" className="sm:col-span-2">
              <input className="inp" value={form.patientName} onChange={set('patientName')} disabled={!editable} />
            </Field>
            <Field label="العمر">
              <input className="inp tabular-nums" value={form.patientAge} onChange={set('patientAge')} disabled={!editable} />
            </Field>
            <Field label="الجنس">
              <select className="inp" value={form.gender} onChange={set('gender')} disabled={!editable}>
                <option value="">— اختر —</option>
                <option value="male">ذكر</option>
                <option value="female">أنثى</option>
              </select>
            </Field>
            <Field label="الرقم القومي" hint={reveal ? 'يظهر كاملاً وفق إعدادات المعمل وصلاحيتك' : 'مقنّع افتراضياً'}>
              <input
                className="inp tabular-nums"
                value={reveal ? form.nationalId : maskNationalId(form.nationalId, false)}
                onChange={set('nationalId')}
                readOnly={!reveal}
                disabled={!editable && !reveal}
                style={{ direction: 'ltr', textAlign: 'right' }}
              />
            </Field>
            <Field label="تاريخ التسجيل">
              <input type="date" className="inp" value={form.regDate} onChange={set('regDate')} disabled={!editable} />
            </Field>
            <Field label="الجهة المحيلة">
              <select className="inp" value={form.authority} onChange={set('authority')} disabled={!editable}>
                <option value="">— اختر —</option>
                {(cfg?.options?.authorities || ['مدني', 'نيابة', 'طوارئ']).map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </Field>
            <Field label="رقم القضية / التحقيق">
              <input className="inp" value={form.caseNo} onChange={set('caseNo')} disabled={!editable} />
            </Field>
            {(form.refNo || form.refDate || form.org || form.authority === 'نيابة') && (
              <>
                <Field label="رقم الإحالة الرسمي">
                  <input className="inp" value={form.refNo} onChange={set('refNo')} disabled={!editable} />
                </Field>
                <Field label="تاريخ الإحالة">
                  <input type="date" className="inp" value={form.refDate} onChange={set('refDate')} disabled={!editable} />
                </Field>
                <Field label="الجهة / الإدارة">
                  <input className="inp" value={form.org} onChange={set('org')} disabled={!editable} />
                </Field>
              </>
            )}
            <Field label="ملاحظات إدارية" className="sm:col-span-2">
              <textarea className="inp min-h-[80px]" value={form.notes} onChange={set('notes')} disabled={!editable} />
            </Field>
          </div>
          {editable && (
            <button
              className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-medium text-[14px] px-5 py-2.5 shadow-sm transition disabled:opacity-50"
              onClick={saveInfo}
              disabled={busy}
            >
              <Save size={16} /> حفظ البيانات
            </button>
          )}
        </div>
      )}

      {tab === 'samples' && (
        <div className="grid md:grid-cols-2 gap-5">
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
            <SectionHeader title="العينات" icon={Beaker} desc="يمكن ربط أكثر من عينة بالقضية" />
            <div className="flex flex-wrap gap-2">
              {(cfg?.options?.sampleTypes || []).map((t) => {
                const on = samples.includes(t)
                return (
                  <button
                    key={t}
                    disabled={!editable}
                    onClick={() => saveSamples(on ? samples.filter((x) => x !== t) : [...samples, t])}
                    className={`rounded-xl border px-3.5 py-2 text-[13px] transition ${
                      on ? 'border-secondary bg-secondary/10 text-secondary font-medium' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    } ${!editable ? 'opacity-60' : ''}`}
                  >
                    {t}
                  </button>
                )
              })}
            </div>
            <div className="mt-4">
              <div className="text-[12px] text-slate-500">العينات المسجلة حالياً</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {samples.length ? samples.map((x) => <span key={x} className="chip bg-primary/10 text-primary">{x}</span>) : <span className="text-[13px] text-slate-400">لا توجد عينات</span>}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
            <SectionHeader title="طرق / بطاقات الفحص المنفذة" icon={FlaskConical} desc="حدّد الطرق التي أُجريت فعلياً — لا تفترض أن كل بطاقة تكشف كل المواد" />
            <div className="space-y-2">
              {TEST_CARDS.map((t) => {
                const on = (row.testIds || []).includes(t.code)
                return (
                  <button
                    key={t.code}
                    disabled={!editable}
                    onClick={() => toggleTestCard(t.code)}
                    className={`w-full flex items-center gap-3 rounded-xl border px-3 py-2.5 text-right transition ${
                      on ? 'border-secondary bg-secondary/5' : 'border-slate-200 hover:bg-slate-50'
                    } ${!editable ? 'opacity-60' : ''}`}
                  >
                    <span className={`w-5 h-5 rounded-md border grid place-items-center shrink-0 ${on ? 'bg-secondary border-secondary text-white' : 'border-slate-300'}`}>
                      {on && <Check size={13} />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[13px] font-medium text-slate-700">{t.nameAr}</span>
                      <span className="block text-[11px] text-slate-400" style={{ direction: 'ltr', textAlign: 'right' }}>{t.nameEn}</span>
                    </span>
                    <span className="chip bg-slate-100 text-slate-500">{t.abbr}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'tests' && (
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
          <SectionHeader
            title="اختيار المواد المراد فحصها"
            icon={FlaskConical}
            desc={`${results.length} مادة مختارة • تُعرض المواد القابلة للكشف بطرق الفحص المحددة${(row.testIds || []).length ? '' : ' (لم تُحدَّد طرق — تُعرض كل المواد)'}`}
          />
          <div className="relative mb-3">
            <Search size={17} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="inp pr-10" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="بحث بالاسم العربي أو العلمي…" />
          </div>
          <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-100">
            {filteredCatalog.length === 0 && <div className="p-6 text-center text-[13px] text-slate-400">لا توجد مواد مطابقة</div>}
            {filteredCatalog.map((sub) => {
              const on = selected.has(sub.code)
              return (
                <button
                  key={sub.code}
                  disabled={!editable || busy}
                  onClick={() => toggleSubstance(sub)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-right transition ${on ? 'bg-secondary/5' : 'hover:bg-slate-50'}`}
                >
                  <span className={`w-5 h-5 rounded-md border grid place-items-center shrink-0 ${on ? 'bg-secondary border-secondary text-white' : 'border-slate-300'}`}>
                    {on && <Check size={13} />}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13.5px] font-medium text-slate-800">{sub.nameAr}</span>
                    <span className="block text-[11.5px] text-slate-400" style={{ direction: 'ltr', textAlign: 'right' }}>{sub.nameEn}</span>
                  </span>
                  <span className="hidden sm:flex gap-1">
                    {(sub.tests || []).map((t) => <span key={t} className="chip bg-slate-100 text-slate-500 text-[10.5px]">{TEST_MAP[t]?.abbr || t}</span>)}
                  </span>
                  <span className="chip bg-primary/10 text-primary text-[10.5px] hidden md:inline">{sub.group}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {tab === 'results' && (
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm overflow-hidden">
          <div className="p-4 md:p-5 pb-0">
            <SectionHeader title="إدخال النتائج" icon={ClipboardCheck} desc="كل نتيجة تُسجَّل يدوياً بواسطة المستخدم المخوّل — لا يوجد توليد تلقائي" />
          </div>
          {results.length === 0 ? (
            <EmptyState icon={FlaskConical} title="لم تُختر مواد بعد" desc="انتقل إلى تبويب اختيار المواد لتحديد ما سيُفحص." action={<button className="btn-primary" onClick={() => setTab('tests')}>اختيار المواد</button>} />
          ) : (
            <ResultsTable
              results={results || []}
              editable={editable}
              groupId={s.groupId}
              personName={s.personName}
              caseId={id}
              onChanged={reload}
            />
          )}
          {results.length > 0 && editable && (
            <div className="p-4 border-t border-slate-100 flex flex-wrap gap-2 items-center justify-between">
              <div className="text-[12.5px] text-slate-500">
                {summary.recorded} نتيجة مسجّلة من {results.length} مادة • {summary.pending} لم تُسجَّل بعد
              </div>
              <button className="btn-teal" onClick={() => setStatus('results_entered')} disabled={busy}>
                <Check size={16} /> إتمام الإدخال وإرسال للمراجعة
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'review' && (
        <div className="grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
              <SectionHeader title="التعليقات المخبرية" icon={Sparkles} desc="نصوص مقترحة آلياً وفق قواعد المعمل — لا تُعتمد إلا بمراجعة الكيميائي وتعديله" />
              {suggestions.length > 0 && (
                <div className="space-y-2 mb-4">
                  <div className="text-[12px] font-medium text-slate-500">اقتراحات مبنية على النتائج المسجلة</div>
                  {suggestions.map((sg) => {
                    const added = (comments || []).some((c) => c.ruleId === sg.id)
                    return (
                      <div key={sg.id} className="rounded-xl border border-dashed border-secondary/40 bg-secondary/[0.04] p-3">
                        <p className="text-[12.5px] text-slate-600 leading-relaxed">{sg.text}</p>
                        <button
                          className="btn-ghost btn-sm mt-2"
                          disabled={added || busy || !s.canApprove || frozen}
                          onClick={() => addApprovedComment(sg.text, sg.id)}
                        >
                          {added ? <><Check size={13} /> مضاف</> : <><Plus size={13} /> إضافة واعتماد</>}
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}

              <div className="space-y-2">
                <div className="text-[12px] font-medium text-slate-500">ملاحظات معتمدة على التقرير ({comments.filter((c) => c.approved).length})</div>
                {comments.length === 0 && <div className="text-[13px] text-slate-400 py-2">لا توجد تعليقات.</div>}
                {comments.map((c) => (
                  <div key={c.id} className={`rounded-xl border p-3 ${c.approved ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-white'}`}>
                    <div className="flex items-start gap-2">
                      <p className="flex-1 text-[12.5px] text-slate-700 leading-relaxed">{c.text}</p>
                      {!c.approved && s.canApprove && (
                        <button className="text-emerald-600 p-1" onClick={() => updateComment(c.id, { approved: true, approvedByName: s.personName }).catch(() => toast('تعذّر', 'error'))} title="اعتماد">
                          <Check size={15} />
                        </button>
                      )}
                      {!frozen && (c.approved ? false : s.canApprove) && (
                        <button className="text-slate-400 p-1 hover:text-rose-600" onClick={() => deleteComment(c.id).catch(() => toast('تعذّر الحذف', 'error'))} title="حذف">
                          <X size={15} />
                        </button>
                      )}
                      {c.approved && <span className="chip bg-emerald-100 text-emerald-700 text-[10.5px]">معتمد</span>}
                    </div>
                  </div>
                ))}
              </div>

              {s.canApprove && !frozen && (
                <div className="mt-4">
                  <Field label="إضافة تعليق مخصص">
                    <textarea className="inp min-h-[70px]" value={newComment} onChange={(e) => setNewComment(e.target.value)} placeholder="اكتب ملاحظة المعمل بصياغتك…" />
                  </Field>
                  <button className="btn-primary mt-2" onClick={() => addApprovedComment(newComment, null)} disabled={busy || !newComment.trim()}>
                    <Plus size={15} /> إضافة واعتماد
                  </button>
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
              <SectionHeader title="سجل التغييرات على القضية" icon={History} desc="سجل غير قابل للتعديل يُحفظ تلقائياً بواسطة قاعدة البيانات" />
              {history == null ? (
                <div className="text-[13px] text-slate-400 py-2">جارٍ التحميل…</div>
              ) : history.length === 0 ? (
                <div className="text-[13px] text-slate-400 py-2">لا توجد تغييرات مسجلة بعد.</div>
              ) : (
                <ol className="space-y-2">
                  {history.map((h, i) => (
                    <li key={i} className="flex gap-2.5 text-[12px]">
                      <span className="w-1.5 h-1.5 rounded-full bg-secondary mt-1.5 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="text-slate-700">
                          {h.op === 'create' ? 'إنشاء القضية' : h.op === 'update' ? `تعديل: ${Object.keys(h.changes || {}).join('، ')}` : h.op === 'delete' ? 'حذف' : h.op}
                          <span className="text-slate-400"> · {new Date(h.at).toLocaleString('ar-EG-u-nu-latn')}</span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {h.by?.self ? 'مالك التطبيق' : h.by?.via === 'app' ? 'من داخل التطبيق' : h.by?.via || '—'}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>

          <div className="space-y-5">
            <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
              <SectionHeader title="مسار الاعتماد" />
              <div className="space-y-2">
                {[
                  { key: 'draft', label: 'مسجلة (مسودة)' },
                  { key: 'results_entered', label: 'تم إدخال النتائج' },
                  { key: 'reviewed', label: 'مراجعة الكيميائي' },
                  { key: 'approved', label: 'اعتماد نهائي' },
                ].map((st, i) => {
                  const order = ['draft', 'results_entered', 'reviewed', 'approved']
                  const cur = order.indexOf(row.status)
                  const done = i <= cur
                  return (
                    <div key={st.key} className="flex items-center gap-2.5">
                      <span className={`w-6 h-6 rounded-full grid place-items-center text-[11px] font-semibold shrink-0 ${done ? 'bg-secondary text-white' : 'bg-slate-100 text-slate-400'}`}>
                        {done ? <Check size={13} /> : i + 1}
                      </span>
                      <span className={`text-[12.5px] ${done ? 'text-slate-800 font-medium' : 'text-slate-400'}`}>{st.label}</span>
                    </div>
                  )
                })}
              </div>

              {s.canApprove && !frozen && (
                <div className="mt-4 space-y-2">
                  {row.status !== 'reviewed' && row.status !== 'results_entered' && (
                    <button className="btn-ghost w-full" onClick={() => setStatus('results_entered')} disabled={busy}>
                      تسجيل النتائج كمكتملة
                    </button>
                  )}
                  {row.status !== 'reviewed' && (
                    <button className="btn-teal w-full" onClick={() => setStatus('reviewed')} disabled={busy}>
                      <Check size={15} /> اعتماد المراجعة
                    </button>
                  )}
                  <button
                    className="btn-primary w-full"
                    onClick={() => setConfirmApprove(true)}
                    disabled={busy || summary.performed === 0 || (pendingCount > 0 && !preliminary)}
                  >
                    <Lock size={15} /> اعتماد نهائي وقفل التقرير
                  </button>
                  {summary.performed === 0 && <p className="text-[11.5px] text-amber-600 text-center">لا يمكن الاعتماد قبل تسجيل نتيجة واحدة على الأقل.</p>}
                  {pendingCount > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5">
                      <p className="text-[11.5px] text-amber-800 leading-relaxed">
                        توجد {pendingCount} مادة لم تُسجَّل نتيجتها بعد. لا يصح إصدار تقرير نهائي قبل استكمالها،
                        إلا إذا صدر صراحةً كتقرير مبدئي غير مكتمل.
                      </p>
                      <label className="flex items-center gap-2 mt-2 text-[11.5px] text-amber-900 font-medium">
                        <input type="checkbox" className="w-4 h-4 accent-amber-600" checked={preliminary} onChange={(e) => setPreliminary(e.target.checked)} />
                        إصدار التقرير كـ «مبدئي — نتائج معلّقة»
                      </label>
                    </div>
                  )}
                </div>
              )}
              {!s.canApprove && !frozen && (
                <p className="text-[11.5px] text-slate-400 mt-3 leading-relaxed">الاعتماد النهائي متاح لدور «كيميائي مراجع» أو مدير النظام.</p>
              )}
            </div>

            <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
              <SectionHeader title="ملخص النتائج" />
              <div className="divide-y divide-slate-100">
                {RESULT_OPTIONS.map((o) => {
                  const n = (results || []).filter((r) => (r.result || '') === o.value).length
                  return (
                    <div key={o.value} className="flex items-center justify-between py-1.5 text-[12.5px]">
                      <span className="text-slate-600">{o.label}</span>
                      <span className="tabular-nums font-medium text-primary">{n}</span>
                    </div>
                  )
                })}
                <div className="flex items-center justify-between py-1.5 text-[12.5px]">
                  <span className="text-slate-500">لم تُسجَّل بعد</span>
                  <span className="tabular-nums font-medium text-slate-600">{summary.pending}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'docs' && <CaseDocuments caseRow={row} s={s} />}

      {tab === 'payment' && <PaymentPanel caseRow={row} s={s} />}

      {tab === 'tracking' && (
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
            <SectionHeader title="مسار القضية" icon={RouteIcon} desc="حدّد المرحلة الحالية لتوثيق تقدم العمل" />
            <div className="space-y-2">
              {TRACKING_STATES.map((t) => {
                const cur = row.tracking || (row.status === 'approved' ? 'report_ready' : row.status === 'reviewed' ? 'chemist_review' : 'registered')
                const active = cur === t.key
                return (
                  <button
                    key={t.key}
                    disabled={!s.canWrite || busy || row.tracking === 'collected'}
                    onClick={async () => {
                      try {
                        await updateCase(id, { tracking: t.key, ...(t.key === 'notified' ? { notifiedAt: new Date().toISOString() } : {}) })
                        await reload()
                        toast('تم تحديث مسار القضية', 'success')
                      } catch (e) {
                        toast(e?.say || 'تعذّر تحديث المسار', 'error')
                      }
                    }}
                    className={`w-full flex items-center gap-2.5 rounded-xl border px-3 py-2 text-right transition ${
                      active ? 'border-secondary bg-secondary/5' : 'border-slate-200 hover:bg-slate-50'
                    } ${!s.canWrite ? 'opacity-60' : ''}`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${t.dot}`} />
                    <span className={`text-[13px] flex-1 ${active ? 'font-semibold text-secondary' : 'text-slate-700'}`}>{t.label}</span>
                    {active && <Check size={14} className="text-secondary" />}
                  </button>
                )
              })}
            </div>
            {row.tracking === 'collected' && (
              <p className="text-[11.5px] text-slate-400 mt-2">القضية موثّقة كمسلَّمة — تُدار إعادة التسليم من شاشة المتابعة.</p>
            )}
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-5">
            <SectionHeader title="توثيق الاستلام" icon={ChevronLeft} desc="يُسجَّل اسم المستلم وصفته وطريقة التسليم" />
            {row.handover ? (
              <div className="space-y-1.5 text-[12.5px]">
                {[
                  ['المستلم', row.handover.receiverName],
                  ['الصفة', row.handover.relation || '—'],
                  ['الطريقة', row.handover.methodLabel || row.handover.method],
                  ['المنفّذ', row.handover.operatorName],
                  ['التاريخ', new Date(row.handover.at).toLocaleString('ar-EG-u-nu-latn')],
                  ['ملاحظة', row.handover.note || '—'],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between border-b border-slate-100 py-1 last:border-0">
                    <span className="text-slate-500">{k}</span>
                    <span className="font-medium text-slate-800">{v}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[12.5px] text-slate-500 leading-relaxed">
                لم يُوثَّق استلام هذه النتيجة بعد. يُسجَّل التسليم من شاشة «المتابعة» بعد جاهزية التقرير،
                مع اسم المستلم وصفته وطريقة التسليم.
              </p>
            )}
            <Link to="/tracking" className="btn-ghost btn-sm mt-3 inline-flex">فتح شاشة المتابعة</Link>
          </div>
        </div>
      )}

      {tab === 'report' && (
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-6 text-center">
          <SectionHeader title="تقرير نتيجة الفحص المعملي" icon={FileText} desc="معاينة A4 كاملة مع الطباعة وتصدير PDF" />
          <div className="grid sm:grid-cols-3 gap-3 mt-4 text-right">
            <div className="rounded-xl bg-[#F6F8FA] border border-[#E2E8F0] p-3.5">
              <div className="text-[11.5px] text-slate-500">رقم التقرير</div>
              <div className="font-display font-semibold text-[#0B192C] tabular-nums mt-0.5" style={{ direction: 'ltr' }}>{row.reportNo}</div>
            </div>
            <div className="rounded-xl bg-[#F6F8FA] border border-[#E2E8F0] p-3.5">
              <div className="text-[11.5px] text-slate-500">الحالة</div>
              <div className="mt-1"><StatusPill status={row.status} /></div>
            </div>
            <div className="rounded-xl bg-[#F6F8FA] border border-[#E2E8F0] p-3.5">
              <div className="text-[11.5px] text-slate-500">التعليقات المعتمدة</div>
              <div className="font-display font-semibold text-[#0B192C] tabular-nums mt-0.5">{comments.filter((c) => c.approved).length}</div>
            </div>
          </div>
          <Link
            to={`/report/${id}`}
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-medium text-[14px] px-5 py-2.5 shadow-sm transition"
          >
            <FileText size={16} /> فتح معاينة التقرير والطباعة
          </Link>
          {row.status !== 'approved' && (
            <p className="text-[12px] text-amber-600 mt-3">التقرير بمسودة حتى الاعتماد النهائي — تُطبع النسخة المسودة بعلامة مائية نصية أسفل الصفحة.</p>
          )}
        </div>
      )}

      <Modal
        open={confirmApprove}
        onClose={() => setConfirmApprove(false)}
        title="تأكيد الاعتماد النهائي"
        size="sm"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setConfirmApprove(false)}>إلغاء</button>
            <button className="btn-primary" onClick={() => { setConfirmApprove(false); setStatus('approved', { preliminary }) }}>نعم، اعتمد</button>
          </>
        }
      >
        <p className="text-[13.5px] text-slate-600 leading-relaxed">
          سيتم اعتماد التقرير رقم <strong style={{ direction: 'ltr' }}>{row.reportNo}</strong> وقفل كل النتائج نهائياً.
          لن يمكن تعديل البيانات أو النتائج أو التعليقات بعد ذلك، وسيُحفظ سجل بالاعتماد.
        </p>
        {preliminary && pendingCount > 0 && (
          <p className="text-[12.5px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3 mt-3 leading-relaxed">
            سيصدر التقرير كـ <strong>مبدئي / غير مكتمل</strong> مع الإشارة إلى {pendingCount} مادة لم تُسجَّل نتيجتها،
            ويُحفظ ذلك في التقرير وسجل التدقيق.
          </p>
        )}
      </Modal>

      <DangerConfirm
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => { setConfirmDelete(false); doDelete() }}
        title="حذف القضية"
        body="سيتم حذف القضية وكل نتائجها وتعليقاتها نهائياً. الحذف متاح للمدير على المسودات فقط."
        confirmLabel="حذف نهائي"
      />
      <SampleLabelModal open={labelOpen} onClose={() => setLabelOpen(false)} caseRow={row} />
    </div>
  )
}
