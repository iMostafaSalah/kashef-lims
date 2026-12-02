import React, { useMemo, useRef, useState } from 'react'
import {
  Paperclip, ScanLine, Fingerprint, Upload, Camera, Trash2, Eye, Download, Sparkles,
  ShieldCheck, AlertTriangle, Check, FileText, X, Plus, History,
} from 'lucide-react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { storage } from '../lib/storage'
import { ai } from '../lib/ai'
import { download } from '../lib/download'
import { Field, Modal, SectionHeader, Spinner, toast, EmptyState } from '../components/ui'
import PhotoCapture from '../components/PhotoCapture'
import { DOC_KINDS, DOC_KIND_MAP, LEGAL_BASES, BIOMETRIC_KINDS } from '../constants'
import { updateCase } from '../data'

const TABS = [
  { key: 'docs', label: 'المستندات المرفقة', icon: Paperclip },
  { key: 'scan', label: 'مسح الهوية', icon: ScanLine },
  { key: 'bio', label: 'التوثيق البيومتري', icon: Fingerprint },
]

const fmt = (iso) => (iso ? new Date(iso).toLocaleString('ar-EG-u-nu-latn') : '—')

export default function CaseDocuments({ caseRow, s }) {
  const [tab, setTab] = useState('docs')
  const { data: docs, loading } = useLiveShared('caseDocuments', { filters: { caseId: caseRow.id }, order: '-createdAt' })
  const { data: bios } = useLiveShared('biometricRecords', { filters: { caseId: caseRow.id }, order: '-createdAt' })
  const [busy, setBusy] = useState(false)
  const [viewer, setViewer] = useState(null)
  const [ocrRow, setOcrRow] = useState(null)
  const [captureKind, setCaptureKind] = useState('national_id')
  const [label, setLabel] = useState('')
  const [note, setNote] = useState('')
  const [bioForm, setBioForm] = useState({ kind: 'face', legalBasis: 'referral', note: '' })
  const fileRef = useRef(null)
  const pdfRef = useRef(null)

  const canAdd = s.canWrite
  const canDelete = s.canApprove

  const versions = useMemo(() => {
    const map = new Map()
    for (const d of docs || []) {
      const key = d.kind || 'other'
      map.set(key, (map.get(key) || 0) + 1)
    }
    return map
  }, [docs])

  async function saveDoc(blob, dataUrl, meta, kind, extra = {}) {
    if (!canAdd) { toast('لا تملك صلاحية إضافة مستندات', 'error'); return }
    setBusy(true)
    try {
      const name = `${caseRow.reportNo || caseRow.id}-${kind}-${Date.now()}.jpg`.replace(/[^\w.-]/g, '_')
      const { url } = await storage.upload(blob, name, { private: true })
      await db.insertShared(
        'caseDocuments',
        {
          caseId: caseRow.id,
          kind,
          kindLabel: DOC_KIND_MAP[kind]?.label || 'مستند',
          label: extra.label || label || DOC_KIND_MAP[kind]?.label || 'مستند',
          note: extra.note || note || '',
          url,
          fileName: name,
          mime: 'image/jpeg',
          size: blob.size || 0,
          version: (versions.get(kind) || 0) + 1,
          quality: meta?.sharpness ?? null,
          uploadedByName: s.personName,
          at: new Date().toISOString(),
          groupId: s.groupId,
        },
        undefined,
        { groupId: s.groupId, visibleTo: 'group' },
      )
      setLabel('')
      setNote('')
      toast('تم حفظ المستند بشكل آمن', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر رفع المستند', 'error')
    } finally { setBusy(false) }
  }

  async function savePdf(file) {
    if (!canAdd) return
    setBusy(true)
    try {
      const name = `${caseRow.reportNo || caseRow.id}-${captureKind}-${Date.now()}-${file.name}`.replace(/[^\w.-]/g, '_')
      const { url } = await storage.upload(file, name, { private: true })
      await db.insertShared(
        'caseDocuments',
        {
          caseId: caseRow.id,
          kind: captureKind,
          kindLabel: DOC_KIND_MAP[captureKind]?.label,
          label: label || file.name,
          note,
          url,
          fileName: file.name,
          mime: file.type || 'application/pdf',
          size: file.size || 0,
          version: (versions.get(captureKind) || 0) + 1,
          uploadedByName: s.personName,
          at: new Date().toISOString(),
          groupId: s.groupId,
        },
        undefined,
        { groupId: s.groupId, visibleTo: 'group' },
      )
      setLabel('')
      setNote('')
      toast('تم حفظ الملف المرفق', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر رفع الملف', 'error')
    } finally { setBusy(false) }
  }

  async function removeDoc(d) {
    try {
      await db.deleteShared('caseDocuments', d.id)
      toast('تم حذف المستند', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر الحذف — يحتاج صلاحية مراجعة', 'error')
    }
  }

  async function runOcr(doc) {
    setBusy(true)
    try {
      const { json } = await ai.run(
        `استخرج بيانات الهوية/المستند من هذه الصورة وأعد JSON بالمفاتيح التالية حصراً:
fullName (الاسم الكامل)، nationalId (الرقم القومي 14 رقماً إن وُجد)، passportNo (رقم الجواز إن وُجد)،
birthDate (تاريخ الميلاد بصيغة YYYY-MM-DD إن ظهر)، expiryDate (تاريخ الانتهاء بصيغة YYYY-MM-DD إن ظهر)،
documentType (نوع المستند)، confidence (رقم من 0 إلى 100 يعبّر عن ثقتك في القراءة).
استخدم null لأي قيمة غير مقروءة بوضوح. لا تخمّن أي رقم.`,
        { images: [doc.url], json: true },
      )
      if (!json) { toast('لم تُقرأ بيانات واضحة من الصورة — جرّب صورة أوضح', 'error'); return }
      await db.updateShared('caseDocuments', doc.id, { ocr: json, ocrAt: new Date().toISOString() })
      setOcrRow({ doc, json })
    } catch (e) {
      toast(e?.say || 'تعذّر استخراج البيانات — يمكنك إدخالها يدوياً', 'error')
    } finally { setBusy(false) }
  }

  async function applyOcr(fields) {
    if (!s.canWrite) return
    setBusy(true)
    try {
      const patch = {}
      if (fields.fullName) patch.patientName = fields.fullName
      if (fields.nationalId) patch.nationalId = String(fields.nationalId).replace(/\D/g, '')
      await updateCase(caseRow.id, patch)
      toast('تم تحديث بيانات القضية بعد تأكيدك', 'success')
      setOcrRow(null)
    } catch (e) {
      toast(e?.say || 'تعذّر التحديث — قد تكون القضية معتمدة', 'error')
    } finally { setBusy(false) }
  }

  async function saveBiometric(blob, dataUrl, meta, kind, legalBasis, extraNote) {
    if (!s.canApprove) { toast('التوثيق البيومتري يحتاج صلاحية كيميائي أو مدير', 'error'); return }
    if (!legalBasis) { toast('يجب تحديد السند القانوني قبل الحفظ', 'error'); return }
    setBusy(true)
    try {
      const name = `bio-${caseRow.reportNo || caseRow.id}-${kind}-${Date.now()}.jpg`.replace(/[^\w.-]/g, '_')
      const { url } = await storage.upload(blob, name, { private: true })
      await db.insertShared(
        'biometricRecords',
        {
          caseId: caseRow.id,
          kind,
          kindLabel: BIOMETRIC_KINDS.find((b) => b.key === kind)?.label,
          imageUrl: url,
          quality: meta?.sharpness ?? null,
          device: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 160) : '',
          legalBasis,
          legalBasisLabel: LEGAL_BASES.find((l) => l.key === legalBasis)?.label,
          operatorName: s.personName,
          capturedAt: new Date().toISOString(),
          status: 'captured',
          note: extraNote || '',
          groupId: s.groupId,
        },
        undefined,
        { groupId: s.groupId, visibleTo: 'group' },
      )
      toast('تم تسجيل التوثيق البيومتري', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر حفظ السجل البيومتري', 'error')
    } finally { setBusy(false) }
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12.5px] font-medium transition ${
              tab === t.key ? 'bg-primary text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}>
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'docs' && (
        <>
          <div className="card p-4 md:p-5">
            <SectionHeader title="إضافة مستند للقضية" icon={Paperclip} desc="صور أو PDF — تُخزَّن كملفات خاصة لا تُفتح إلا لمن يملك صلاحية قراءة القضية" />
            <div className="grid sm:grid-cols-2 gap-3 mb-3">
              <Field label="نوع المستند">
                <select className="inp" value={captureKind} onChange={(e) => setCaptureKind(e.target.value)}>
                  {DOC_KINDS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
                </select>
              </Field>
              <Field label="وصف قصير (اختياري)">
                <input className="inp" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="مثال: صورة الوجه الأمامي للبطاقة" />
              </Field>
            </div>
            <Field label="ملاحظة (اختياري)">
              <input className="inp mb-3" value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            {canAdd ? (
              <>
                <PhotoCapture kind={captureKind === 'face' ? 'face' : 'doc'} facing="environment"
                  onDone={(blob, dataUrl, meta) => saveDoc(blob, dataUrl, meta, captureKind)} />
                <div className="flex items-center gap-2 mt-2">
                  <button className="btn-ghost btn-sm" onClick={() => pdfRef.current?.click()} disabled={busy}>
                    <Upload size={14} /> رفع ملف PDF / صورة كاملة
                  </button>
                  <input ref={pdfRef} type="file" accept="application/pdf,image/*" className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      if (f) savePdf(f)
                    }} />
                  {busy && <span className="text-[11.5px] text-slate-400">جارٍ الرفع…</span>}
                </div>
              </>
            ) : (
              <p className="text-[12.5px] text-slate-400">إضافة المستندات متاحة لأدوار الإدخال والمراجعة.</p>
            )}
          </div>

          <div className="card overflow-hidden">
            <div className="px-4 pt-4"><SectionHeader title="المستندات المحفوظة" icon={History} desc="كل مستند مسجّل باسم مُدخِله وتاريخه وإصداره" /></div>
            {loading ? <Spinner /> : !(docs || []).length ? (
              <EmptyState icon={Paperclip} title="لا توجد مستندات" desc="أضف صورة البطاقة أو مستند الإحالة لتوثيق القضية." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px]">
                  <thead>
                    <tr>
                      <th className="th">النوع</th>
                      <th className="th">الوصف</th>
                      <th className="th">الإصدار</th>
                      <th className="th">الجودة</th>
                      <th className="th">أُضيف بواسطة</th>
                      <th className="th">التاريخ</th>
                      <th className="th"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {docs.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50/70">
                        <td className="td text-slate-600">{d.kindLabel || DOC_KIND_MAP[d.kind]?.label || d.kind}</td>
                        <td className="td">{d.label || '—'}{d.ocr && <span className="chip bg-secondary/10 text-secondary text-[10.5px] ms-2">بيانات مستخرجة</span>}</td>
                        <td className="td tabular-nums text-slate-500">v{d.version || 1}</td>
                        <td className="td tabular-nums text-slate-500">{d.quality != null ? `${d.quality}%` : '—'}</td>
                        <td className="td text-slate-500">{d.uploadedByName || '—'}</td>
                        <td className="td text-slate-500 tabular-nums text-[12px]">{fmt(d.at || d.createdAt)}</td>
                        <td className="td">
                          <div className="flex gap-1.5 flex-wrap">
                            <button className="btn-ghost btn-sm" onClick={() => setViewer(d)}><Eye size={13} /> عرض</button>
                            <button className="btn-ghost btn-sm" disabled={busy} onClick={() => runOcr(d)}><Sparkles size={13} /> استخراج</button>
                            {canDelete && <button className="btn-ghost btn-sm text-rose-600" onClick={() => removeDoc(d)}><Trash2 size={13} /></button>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'scan' && (
        <div className="card p-4 md:p-5">
          <SectionHeader title="ماسح الهوية والمستندات" icon={ScanLine} desc="قراءة الاسم والرقم القومي وبيانات الجواز من صورة — لا تُطبَّق أي بيانات تلقائياً قبل تأكيدك" />
          <div className="grid sm:grid-cols-2 gap-3 mb-3">
            <Field label="نوع المستند المراد مسحه">
              <select className="inp" value={captureKind} onChange={(e) => setCaptureKind(e.target.value)}>
                {DOC_KINDS.filter((d) => ['national_id', 'passport', 'referral', 'criminal_print', 'face'].includes(d.key)).map((d) => (
                  <option key={d.key} value={d.key}>{d.label}</option>
                ))}
              </select>
            </Field>
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11.5px] text-amber-800 leading-relaxed self-end">
              الاستخراج مساعد تقني فقط: كل قيمة تُقرأ تحتاج مراجعتك، ولا تُستبدل بيانات المفحوص المسجلة إلا بموافقتك الصريحة.
            </div>
          </div>
          {canAdd ? (
            <PhotoCapture kind="doc" facing="environment"
              onDone={(blob, dataUrl, meta) => saveDoc(blob, dataUrl, meta, captureKind, { label: label || DOC_KIND_MAP[captureKind]?.label })} />
          ) : <p className="text-[12.5px] text-slate-400">المسح متاح لأدوار الإدخال والمراجعة.</p>}
          <div className="mt-4 rounded-xl border border-slate-200 p-3">
            <div className="text-[12.5px] font-medium text-slate-600 mb-1.5">أحدث المستندات الممسوحة</div>
            {(docs || []).slice(0, 4).map((d) => (
              <div key={d.id} className="flex items-center gap-2 py-1.5 border-b border-slate-100 last:border-0">
                <FileText size={14} className="text-slate-400" />
                <span className="flex-1 text-[12.5px] text-slate-600 truncate">{d.label || d.fileName}</span>
                <button className="btn-ghost btn-sm" disabled={busy} onClick={() => runOcr(d)}><Sparkles size={13} /> استخراج</button>
              </div>
            ))}
            {!(docs || []).length && <p className="text-[12.5px] text-slate-400">لا مستندات بعد.</p>}
          </div>
        </div>
      )}

      {tab === 'bio' && (
        <>
          <div className="card p-4 md:p-5">
            <SectionHeader title="التوثيق البيومتري" icon={Fingerprint} desc="بصمة أو صورة وجه — بسند قانوني مسجّل وصلاحية مراجعة فقط" />
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-[11.5px] text-slate-600 leading-relaxed mb-3">
              لا يوجد مطابقة آلية مع أي قاعدة بيانات جنائية. تُحفظ الصور كملفات خاصة مربوطة بالسجل، ويُسجَّل معها
              اسم المنفّذ والجهاز وتاريخ الالتقاط وجودة الصورة. الإتلاف أو الاحتفاظ يتم وفق سياسة المعمل ({LEGAL_BASES.length} سندات معتمدة أدناه).
            </div>
            <div className="grid sm:grid-cols-3 gap-3 mb-3">
              <Field label="نوع التوثيق">
                <select className="inp" value={bioForm.kind} onChange={(e) => setBioForm({ ...bioForm, kind: e.target.value })}>
                  {BIOMETRIC_KINDS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
                </select>
              </Field>
              <Field label="السند القانوني (إلزامي)">
                <select className="inp" value={bioForm.legalBasis} onChange={(e) => setBioForm({ ...bioForm, legalBasis: e.target.value })}>
                  {LEGAL_BASES.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
                </select>
              </Field>
              <Field label="ملاحظة">
                <input className="inp" value={bioForm.note} onChange={(e) => setBioForm({ ...bioForm, note: e.target.value })} />
              </Field>
            </div>
            {s.canApprove ? (
              <>
                <PhotoCapture kind={bioForm.kind === 'face' ? 'face' : 'doc'} facing={bioForm.kind === 'face' ? 'user' : 'environment'}
                  onDone={(blob, dataUrl, meta) => saveBiometric(blob, dataUrl, meta, bioForm.kind, bioForm.legalBasis, bioForm.note)} />
                <div className="mt-2 text-[11.5px] text-slate-500 flex items-center gap-1.5">
                  <Upload size={13} /> لبصمة من ماسح خارجي: صدّر الصورة من برنامج الجهاز ثم ارفعها من زر «رفع صورة».
                </div>
                <div className="mt-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-[11.5px] text-slate-500 leading-relaxed">
                  طبقة الربط مع أجهزة البصمات (SDK / مشغّلات USB) مؤجَّلة للمرحلة القادمة، ولم تُحاكَ هنا.
                </div>
              </>
            ) : <p className="text-[12.5px] text-slate-400">التوثيق البيومتري يحتاج صلاحية كيميائي مراجع أو مدير.</p>}
          </div>

          <div className="card overflow-hidden">
            <div className="px-4 pt-4"><SectionHeader title="سجلات التوثيق" icon={ShieldCheck} /></div>
            {!(bios || []).length ? (
              <EmptyState icon={Fingerprint} title="لا توجد سجلات بيومترية" desc="لم يُسجَّل أي توثيق بيومتري لهذه القضية." />
            ) : (
              <div className="divide-y divide-slate-100">
                {bios.map((b) => (
                  <div key={b.id} className="flex items-center gap-3 px-4 py-2.5">
                    {b.imageUrl ? (
                      <img src={b.imageUrl} alt="" className="w-10 h-10 rounded-lg object-cover bg-slate-100" />
                    ) : <div className="w-10 h-10 rounded-lg bg-slate-100" />}
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] text-slate-700">{b.kindLabel || b.kind}</div>
                      <div className="text-[11px] text-slate-400">
                        {b.legalBasisLabel || b.legalBasis} · {b.operatorName} · {fmt(b.capturedAt)}
                      </div>
                    </div>
                    <span className="chip bg-slate-100 text-slate-600 tabular-nums">جودة {b.quality ?? '—'}%</span>
                    <button className="btn-ghost btn-sm" onClick={() => setViewer({ url: b.imageUrl, label: b.kindLabel, mime: 'image/jpeg' })}><Eye size={13} /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* عارض المستند */}
      <Modal open={!!viewer} onClose={() => setViewer(null)} title={viewer?.label || 'مستند'} size="xl"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setViewer(null)}>إغلاق</button>
            {viewer?.url && (
              <button className="btn-primary" onClick={async () => {
                try { await download.saveFile(viewer.url, viewer.fileName || 'document.jpg') }
                catch { toast('تعذّر حفظ الملف', 'error') }
              }}><Download size={15} /> تنزيل</button>
            )}
          </>
        }>
        {viewer?.url && (viewer.mime || '').startsWith('image') ? (
          <img src={viewer.url} alt="" className="w-full rounded-xl bg-slate-100" />
        ) : viewer?.url ? (
          <iframe src={viewer.url} title="document" className="w-full h-[65vh] rounded-xl border border-slate-200" />
        ) : null}
      </Modal>

      {/* مراجعة البيانات المستخرجة */}
      <Modal open={!!ocrRow} onClose={() => setOcrRow(null)} title="مراجعة البيانات المستخرجة" size="md"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setOcrRow(null)}>إلغاء</button>
            <button className="btn-primary" disabled={busy} onClick={() => applyOcr(ocrRow?.json || {})}>
              <Check size={15} /> تطبيق على القضية
            </button>
          </>
        }>
        {ocrRow && (
          <div className="space-y-2">
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[12px] text-amber-800 leading-relaxed flex gap-2">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              هذه قراءة آلية مساعدة، قد تكون خاطئة. راجعها مقابل الصورة قبل التطبيق — البيانات الحالية لن تتغير إلا بضغطك على «تطبيق».
            </div>
            {[
              ['الاسم الكامل', 'fullName'],
              ['الرقم القومي', 'nationalId'],
              ['رقم الجواز', 'passportNo'],
              ['تاريخ الميلاد', 'birthDate'],
              ['تاريخ الانتهاء', 'expiryDate'],
              ['نوع المستند', 'documentType'],
              ['درجة الثقة', 'confidence'],
            ].map(([lab, key]) => (
              <div key={key} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-1.5 text-[12.5px]">
                <span className="text-slate-500">{lab}</span>
                <span className="font-medium text-slate-800 tabular-nums" style={{ direction: key === 'nationalId' || key === 'passportNo' ? 'ltr' : 'rtl' }}>
                  {ocrRow.json?.[key] ?? '—'}
                </span>
              </div>
            ))}
            <div className="text-[11.5px] text-slate-400">
              الحالي في القضية: {caseRow.patientName} — الرقم القومي محفوظ ومقنّع في كل الشاشات.
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
