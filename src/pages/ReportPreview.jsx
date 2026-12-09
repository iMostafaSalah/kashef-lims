import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import {
  ArrowRight, Printer, FileDown, ZoomIn, ZoomOut, Eye, EyeOff, Save, History, Lock, Maximize2,
} from 'lucide-react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { print } from '../lib/print'
import { docs } from '../lib/docs'
import { download } from '../lib/download'
import { useSession } from '../hooks/useSession'
import { Spinner, EmptyState, toast, SectionHeader } from '../components/ui'
import ReportSheet from '../components/ReportSheet'
import { loadConfig, saveReportSnapshot } from '../data'

export default function ReportPreview() {
  const { id } = useParams()
  const nav = useNavigate()
  const s = useSession()
  const sheetRef = useRef(null)
  const boxRef = useRef(null)
  const [row, setRow] = useState(null)
  const [cfg, setCfg] = useState(null)
  const [zoom, setZoom] = useState(1)
  const [err, setErr] = useState(null)
  const [reveal, setReveal] = useState(false)
  const [filename, setFilename] = useState('')
  const [busy, setBusy] = useState(false)
  const [snapshots, setSnapshots] = useState([])
  const [viewSnap, setViewSnap] = useState(null)
  const { data: results } = useLiveShared('labResults', { filters: { caseId: id } })
  const { data: comments } = useLiveShared('labComments', { filters: { caseId: id } })

  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const r = await db.getShared('labCases', id)
        if (!r) { setErr('القضية غير موجودة أو لا تملك صلاحية قراءتها'); return }
        const c = await loadConfig().catch((err) => {
          console.error('[ReportPreview] loadConfig failed:', err)
          toast(err?.say || 'تعذّر تحميل إعدادات المعمل', 'error')
          return { lab: {} }
        })
        const snaps = await db
          .selectShared('labReports', { caseId: id }, { order: '-createdAt', limit: 20 })
          .catch((err) => {
            console.error('[ReportPreview] load snapshots failed:', err)
            toast(err?.say || 'تعذّر تحميل سجل نسخ التقرير', 'error')
            return []
          })
        if (!alive) return
        setRow(r); setCfg(c); setSnapshots(snaps)
        setFilename(`report-${String(r.reportNo || '').replace(/[^\dA-Za-z-]/g, '') || r.id}.pdf`)
      } catch (e) {
        if (alive) setErr(e?.say || 'تعذّر تحميل التقرير')
      }
    }
    load()
    return () => { alive = false }
  }, [id])

  // مقياس يناسب عرض الشاشة (A4 = 210mm ≈ 794px)
  useEffect(() => {
    function fit() {
      const w = boxRef.current?.clientWidth || 794
      setZoom(Math.min(1, Math.max(0.35, (w - 24) / 794)))
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [row])

  const data = viewSnap?.snapshot || null
  const caseRow = data?.case || row
  const shownResults = data?.results || results
  const shownComments = data?.comments || comments
  const lab = data?.lab || cfg?.lab || {}

  const canReveal = s.canApprove && (cfg?.lab?.showFullId || false)
  const isApproved = row?.status === 'approved'

  const doPrint = () => {
    if (!sheetRef.current) return
    print.printElement(sheetRef.current, { title: `تقرير ${row?.reportNo || ''}`, size: 'A4', margin: '0', fit: 'page' })
  }

  async function doPdf() {
    if (!sheetRef.current) return
    setBusy(true)
    try {
      const file = await docs.pdfFromElement(sheetRef.current, {
        size: 'A4',
        margin: '0',
        fit: 'page',
        filename: filename || 'report.pdf',
      })
      await download.saveFile(file, filename || 'report.pdf')
      toast('تم تصدير ملف PDF', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر تصدير PDF', 'error')
    } finally { setBusy(false) }
  }

  async function doSnapshot() {
    if (!s.groupId || !row) return
    setBusy(true)
    try {
      await saveReportSnapshot(s.groupId, row, results || [], comments || [], cfg?.lab || {})
      const snaps = await db.selectShared('labReports', { caseId: id }, { order: '-createdAt', limit: 20 })
      setSnapshots(snaps)
      toast('تم حفظ نسخة من التقرير في السجل', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر حفظ النسخة — يحتاج صلاحية كيميائي/مدير', 'error')
    } finally { setBusy(false) }
  }

  if (err) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-10">
        <EmptyState icon={Lock} title="تعذّر فتح التقرير" desc={err} action={<button className="btn-ghost" onClick={() => nav('/cases')}>الأرشيف</button>} />
      </div>
    )
  }
  if (!row || !cfg) return <Spinner />

  return (
    <div className="min-h-full bg-[#F6F8FA] pb-24 md:pb-6">
      <div className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E2E8F0] shadow-sm">
        <div className="max-w-[1400px] mx-auto px-3 md:px-6 py-3 flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => nav(`/case/${id}`)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#E2E8F0] px-3 py-1.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            <ArrowRight size={15} /> القضية
          </button>
          <div className="flex-1 min-w-0">
            <div className="text-[13.5px] font-semibold text-[#0B192C] truncate">
              تقرير <span className="tabular-nums" style={{ direction: 'ltr' }}>{caseRow?.reportNo}</span> — {caseRow?.patientName}
            </div>
            <div className="text-[11.5px] text-slate-500 flex items-center gap-1.5 mt-0.5">
              <span className={`w-1.5 h-1.5 rounded-full ${isApproved ? 'bg-[#0F766E]' : 'bg-[#C89D3C]'}`} />
              <span>{isApproved ? 'نسخة معتمدة' : 'مسودة غير معتمدة'}</span>
              {viewSnap && <span>· عرض نسخة محفوظة</span>}
            </div>
          </div>
          <div className="flex items-center gap-1 rounded-xl bg-[#F6F8FA] border border-[#E2E8F0] px-1.5 py-0.5">
            <button className="p-1.5 rounded-lg text-slate-500 hover:text-[#0B192C] hover:bg-white transition" onClick={() => setZoom((z) => Math.max(0.35, +(z - 0.1).toFixed(2)))} aria-label="تصغير"><ZoomOut size={16} /></button>
            <span className="text-[11.5px] font-medium tabular-nums w-10 text-center text-slate-600">{Math.round(zoom * 100)}%</span>
            <button className="p-1.5 rounded-lg text-slate-500 hover:text-[#0B192C] hover:bg-white transition" onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.1).toFixed(2)))} aria-label="تكبير"><ZoomIn size={16} /></button>
            <button className="p-1.5 rounded-lg text-slate-500 hover:text-[#0B192C] hover:bg-white transition" onClick={() => setZoom(1)} aria-label="الحجم الأصلي"><Maximize2 size={15} /></button>
          </div>
          {canReveal && (
            <button className="btn-ghost btn-sm" onClick={() => setReveal((v) => !v)}>
              {reveal ? <EyeOff size={15} /> : <Eye size={15} />} {reveal ? 'إخفاء الرقم القومي' : 'إظهار الرقم القومي'}
            </button>
          )}
          <button className="btn-ghost btn-sm" onClick={doPrint}><Printer size={15} /> طباعة</button>
          <button
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white px-3.5 py-1.5 text-[13px] font-medium shadow-sm transition disabled:opacity-50"
            onClick={doPdf}
            disabled={busy}
          >
            <FileDown size={15} /> {busy ? 'جارٍ…' : 'تصدير PDF'}
          </button>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto px-3 md:px-6 py-5 grid lg:grid-cols-[1fr_300px] gap-5 items-start">
        <div ref={boxRef} className="overflow-auto rounded-xl border border-[#E2E8F0] bg-slate-200/60 p-3 md:p-5 shadow-inner" style={{ maxHeight: 'calc(100vh - 130px)' }}>
          <div style={{ transform: `scale(${zoom})`, transformOrigin: 'top right', width: '210mm' }}>
            <div ref={sheetRef} style={{ width: '210mm', background: '#fff', boxShadow: '0 10px 40px -12px rgba(15,45,78,0.35)' }}>
              <ReportSheet
                caseRow={caseRow}
                results={shownResults || []}
                comments={shownComments || []}
                lab={{ ...lab, showFullId: reveal }}
                revealId={reveal}
                draft={!isApproved && !viewSnap}
              />
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-4">
            <SectionHeader title="تصدير وطباعة" />
            <label className="lbl">اسم الملف</label>
            <input
              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-[13px] text-slate-800 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              style={{ direction: 'ltr', textAlign: 'right' }}
            />
            <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
              يُحفظ الملف عبر نافذة النظام، ويمكنك اختيار مكان الحفظ من هناك. الطباعة تُخرِج الصفحة بمقاس A4.
            </p>
            <div className="grid grid-cols-2 gap-2 mt-3">
              <button className="btn-ghost btn-sm" onClick={doPrint}><Printer size={14} /> طباعة</button>
              <button
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white px-3 py-1.5 text-[13px] font-medium shadow-sm transition disabled:opacity-50"
                onClick={doPdf}
                disabled={busy}
              >
                <FileDown size={14} /> PDF
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-4">
            <SectionHeader title="سجل نسخ التقرير" desc="النسخ المحفوظة لا تتغير بعد حفظها" />
            {s.canApprove && (
              <button
                className="w-full mb-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white px-3 py-2 text-[13px] font-medium shadow-sm transition disabled:opacity-50"
                onClick={doSnapshot}
                disabled={busy}
              >
                <Save size={14} /> حفظ نسخة الآن
              </button>
            )}
            {snapshots.length === 0 ? (
              <p className="text-[12.5px] text-slate-400">لا توجد نسخ محفوظة لهذه القضية.</p>
            ) : (
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {snapshots.map((sn) => (
                  <button
                    key={sn.id}
                    onClick={() => setViewSnap(viewSnap?.id === sn.id ? null : sn)}
                    className={`w-full text-right rounded-lg border px-2.5 py-2 text-[12px] transition ${
                      viewSnap?.id === sn.id
                        ? 'border-[#0F766E] bg-[#0F766E]/5 text-[#0F766E]'
                        : 'border-[#E2E8F0] hover:bg-[#F6F8FA] text-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <History size={13} />
                      <span className="tabular-nums">{new Date(sn.generatedAt || sn.createdAt).toLocaleString('ar-EG-u-nu-latn')}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">{(sn.snapshot?.results || []).length} نتيجة محفوظة</div>
                  </button>
                ))}
              </div>
            )}
            {viewSnap && (
              <button className="btn-ghost btn-sm w-full mt-2" onClick={() => setViewSnap(null)}>العودة للنسخة الحالية</button>
            )}
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-4">
            <SectionHeader title="حالة التقرير" />
            <div className="flex items-center justify-between text-[12.5px] py-1.5 border-b border-slate-100">
              <span className="text-slate-500">الحالة</span>
              <span className={`font-medium ${isApproved ? 'text-[#0F766E]' : 'text-[#0B192C]'}`}>
                {isApproved ? 'معتمد ونهائي' : 'مسودة'}
              </span>
            </div>
            <div className="flex items-center justify-between text-[12.5px] py-1.5 border-b border-slate-100">
              <span className="text-slate-500">رقم التقرير</span>
              <span className="font-semibold text-[#0B192C] tabular-nums" style={{ direction: 'ltr' }}>{caseRow?.reportNo}</span>
            </div>
            <div className="flex items-center justify-between text-[12.5px] py-1.5">
              <span className="text-slate-500">المعرّف الداخلي</span>
              <span className="text-[11px] text-slate-400 tabular-nums" style={{ direction: 'ltr' }}>{caseRow?.internalId}</span>
            </div>
            {!isApproved && (
              <Link to={`/case/${id}`} className="btn-ghost btn-sm w-full mt-3">استكمال المراجعة والاعتماد</Link>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
