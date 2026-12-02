import React, { useRef, useState } from 'react'
import {
  Microscope, Upload, Play, Save, Check, AlertTriangle, ShieldQuestion, Plus, Trash2, Ruler, Sparkles,
} from 'lucide-react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { storage } from '../lib/storage'
import { useSession } from '../hooks/useSession'
import { Field, SectionHeader, Spinner, EmptyState, toast, Modal } from '../components/ui'
import { TLC_CLASSES, TLC_CLASS_MAP, TEST_MAP } from '../constants'

// تحليل مساعد لصور كروماتوغرافيا الطبقة الرقيقة — معالجة صورة حقيقية على البكسل،
// ولا يُصدر أي نتيجة رسمية: الناتج «مرشّح مبدئي» يلزمه اعتماد كيميائي.
export default function Tlc() {
  const s = useSession()
  const fileRef = useRef(null)
  const canvasRef = useRef(null)
  const imgRef = useRef(null)
  const [src, setSrc] = useState(null)
  const [originY, setOriginY] = useState(78)
  const [frontY, setFrontY] = useState(14)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [refs, setRefs] = useState([{ name: '', rf: '' }])
  const [caseQuery, setCaseQuery] = useState('')
  const [caseHits, setCaseHits] = useState(null)
  const [picked, setPicked] = useState(null)
  const [saveOpen, setSaveOpen] = useState(false)
  const [note, setNote] = useState('')
  const { data: analyses } = useLiveShared('tlcAnalyses', { order: '-createdAt', limit: 60 })

  function onFile(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (!f.type.startsWith('image/')) { toast('اختر صورة للوحة TLC', 'error'); return }
    const rd = new FileReader()
    rd.onload = () => {
      setSrc(String(rd.result))
      setResult(null)
    }
    rd.readAsDataURL(f)
  }

  function loadImage(dataUrl) {
    return new Promise((res, rej) => {
      const im = new Image()
      im.onload = () => res(im)
      im.onerror = rej
      im.src = dataUrl
    })
  }

  // ── تحليل الصورة: كشف البقع وحساب Rf من البكسل الفعلي ────────────────
  async function analyze() {
    if (!src) { toast('ارفع صورة اللوحة أولاً', 'error'); return }
    if (frontY >= originY - 4) { toast('خط المذيب يجب أن يكون أعلى من خط البداية', 'error'); return }
    setBusy(true)
    try {
      const im = await loadImage(src)
      const maxW = 820
      const scale = Math.min(1, maxW / im.width)
      const w = Math.max(1, Math.round(im.width * scale))
      const h = Math.max(1, Math.round(im.height * scale))
      const canvas = canvasRef.current
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(im, 0, 0, w, h)
      const { data } = ctx.getImageData(0, 0, w, h)

      const gray = new Float32Array(w * h)
      let sum = 0
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        const g = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
        gray[p] = g
        sum += g
      }
      const meanGray = sum / (w * h)
      let varSum = 0
      for (let p = 0; p < gray.length; p++) varSum += (gray[p] - meanGray) ** 2
      const std = Math.sqrt(varSum / gray.length)

      const y0 = Math.round((originY / 100) * h)
      const y1 = Math.round((frontY / 100) * h)
      const x0 = Math.round(w * 0.08)
      const x1 = Math.round(w * 0.92)

      // ملف شدّة الظلام لكل صف بين خط البداية وخط المذيب
      const prof = []
      for (let y = y1; y <= y0; y++) {
        let acc = 0
        for (let x = x0; x < x1; x++) acc += 255 - gray[y * w + x]
        prof.push({ y, v: acc / Math.max(1, x1 - x0) })
      }
      const vals = prof.map((p) => p.v).sort((a, b) => a - b)
      const median = vals[Math.floor(vals.length / 2)] || 0
      const max = vals[vals.length - 1] || 0
      const threshold = median + Math.max(10, (max - median) * 0.34)

      // تجميع الصفوف المتجاورة فوق العتبة في «نطاقات»
      const bands = []
      let cur = null
      for (const p of prof) {
        if (p.v >= threshold) {
          if (!cur) cur = { rows: [p] }
          else cur.rows.push(p)
        } else if (cur) {
          bands.push(cur)
          cur = null
        }
      }
      if (cur) bands.push(cur)

      const spots = bands
        .filter((b) => b.rows.length >= 1)
        .map((b) => {
          const total = b.rows.reduce((n, r) => n + r.v, 0) || 1
          const cy = b.rows.reduce((n, r) => n + r.y * r.v, 0) / total
          // مركز أفقي مرجّح داخل النطاق
          const ry0 = Math.max(0, Math.round(cy) - 2)
          const ry1 = Math.min(h - 1, Math.round(cy) + 2)
          let bestX = x0
          let bestV = -1
          for (let x = x0; x < x1; x++) {
            let acc = 0
            for (let y = ry0; y <= ry1; y++) acc += 255 - gray[y * w + x]
            if (acc > bestV) { bestV = acc; bestX = x }
          }
          const rf = (y0 - cy) / Math.max(1, y0 - y1)
          return {
            rf: Number(Math.max(0, Math.min(1.2, rf)).toFixed(3)),
            y: Number((cy / h).toFixed(4)),
            x: Number((bestX / w).toFixed(4)),
            strength: Math.round(Math.min(100, ((b.rows.reduce((n, r) => n + r.v, 0) / b.rows.length) / 255) * 100)),
            height: Number((b.rows.length / h).toFixed(4)),
          }
        })
        .filter((sp) => sp.rf >= -0.05 && sp.rf <= 1.1)
        .sort((a, b) => b.rf - a.rf)

      // تصنيف مبدئي وفق معايير مرجعية يدخلها الكيميائي — لا تُخترع نتائج
      const refList = refs.filter((r) => r.name && r.rf !== '').map((r) => ({ name: r.name, rf: Number(r.rf) }))
      const matches = []
      for (const rf of refList) {
        const hit = spots.find((sp) => Math.abs(sp.rf - rf.rf) <= 0.06)
        if (hit) matches.push({ ...rf, spotRf: hit.rf })
      }

      let classification = 'inconclusive'
      if (w < 300 || h < 300 || std < 12) classification = 'poor_quality'
      else if (spots.some((sp) => sp.rf < 0 || sp.rf > 1)) classification = 'out_of_distribution'
      else if (!refList.length) classification = 'inconclusive'
      else if (matches.length) classification = 'candidate_positive'
      else if (spots.length) classification = 'candidate_negative'

      setResult({
        spots,
        matches,
        classification,
        quality: Math.min(100, Math.round(std * 2.2)),
        originPx: y0,
        frontPx: y1,
        width: w,
        height: h,
        analyzedAt: new Date().toISOString(),
      })
    } catch (e) {
      toast('تعذّر تحليل الصورة', 'error')
    } finally { setBusy(false) }
  }

  async function saveAnalysis() {
    if (!picked) { toast('اختر القضية أولاً', 'error'); return }
    if (!result) return
    setBusy(true)
    try {
      let url = ''
      const blob = await new Promise((res) => canvasRef.current.toBlob(res, 'image/jpeg', 0.9))
      if (blob) {
        const up = await storage.upload(blob, `tlc-${picked.reportNo || picked.id}-${Date.now()}.jpg`, { private: true })
        url = up.url
      }
      await db.insertShared(
        'tlcAnalyses',
        {
          caseId: picked.id,
          reportNo: picked.reportNo,
          patientName: picked.patientName,
          imageUrl: url,
          spots: result.spots,
          refs,
          originY,
          frontY,
          quality: result.quality,
          classification: result.classification,
          status: 'preliminary',
          analyzedByName: s.personName,
          analyzedAt: result.analyzedAt,
          note,
          groupId: s.groupId,
        },
        undefined,
        { groupId: s.groupId, visibleTo: 'group' },
      )
      setSaveOpen(false)
      setNote('')
      toast('حُفظ التحليل كمرشّح مبدئي — يلزم اعتماد كيميائي', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر حفظ التحليل', 'error')
    } finally { setBusy(false) }
  }

  async function verify(a) {
    try {
      await db.updateShared('tlcAnalyses', a.id, { status: 'verified', verifiedByName: s.personName, verifiedAt: new Date().toISOString() })
      toast('تم اعتماد القراءة من الكيميائي — لا تزال النتيجة مساعدة لا تُدرج آلياً في التقرير', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر الاعتماد — يحتاج صلاحية مراجعة', 'error')
    }
  }

  return (
    <div className="max-w-7xl mx-auto w-full px-4 md:px-8 py-5 md:py-7">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="font-display font-semibold text-[20px] md:text-[24px] text-primary leading-tight">التحليل المساعد لصور TLC</h1>
          <p className="text-[12.5px] text-slate-500 mt-0.5">كشف البقع وحساب Rf من الصورة — نتيجة مبدئية تحتاج اعتماد الكيميائي دائماً</p>
        </div>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12px] text-amber-900 leading-relaxed mb-4 flex gap-2">
        <AlertTriangle size={16} className="shrink-0 mt-0.5" />
        <div>
          هذه الوحدة مساعدة تقنية تجريبية: تعتمد على معالجة صورة اللوحة (كشف نطاقات داكنة وحساب مسافات الهجرة)،
          ولا يوجد نموذج مُدرَّب أو قاعدة بيانات مرجعية معتمدة. لا تُصدر أي نتيجة رسمية من هنا، ولا تُنقل النتائج
          آلياً إلى تقرير القضية — الإدخال الرسمي يبقى بيد الكيميائي في شاشة النتائج.
        </div>
      </div>

      <div className="grid lg:grid-cols-[1.3fr_1fr] gap-4 items-start">
        <div className="card p-4">
          <SectionHeader title="لوحة الكروماتوغرافيا" icon={Microscope} desc="صورة واضحة بإضاءة موحّدة — كلما كانت الحدّة أعلى كان الكشف أدق" />
          <div className="flex flex-wrap gap-2 mb-3">
            <button className="btn-primary btn-sm" onClick={() => fileRef.current?.click()}><Upload size={15} /> رفع صورة اللوحة</button>
            <input ref={fileRef} type="file" accept="image/*" onChange={onFile} className="hidden" />
            {src && <button className="btn-ghost btn-sm" onClick={() => { setSrc(null); setResult(null) }}>إزالة الصورة</button>}
          </div>

          {src ? (
            <div className="relative rounded-xl overflow-hidden bg-slate-900">
              <img ref={imgRef} src={src} alt="TLC" className="w-full block" />
              <div className="absolute inset-x-0 pointer-events-none" style={{ top: `${frontY}%` }}>
                <div className="border-t-2 border-dashed border-cyan-300" />
                <span className="absolute right-2 -top-5 text-[10px] bg-cyan-300 text-slate-900 px-1.5 rounded">خط المذيب</span>
              </div>
              <div className="absolute inset-x-0 pointer-events-none" style={{ top: `${originY}%` }}>
                <div className="border-t-2 border-solid border-amber-300" />
                <span className="absolute right-2 -top-5 text-[10px] bg-amber-300 text-slate-900 px-1.5 rounded">خط البداية</span>
              </div>
              {result?.spots?.map((sp, i) => (
                <div key={i} className="absolute w-3 h-3 rounded-full border-2 border-rose-400 bg-rose-400/40 -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${sp.x * 100}%`, top: `${sp.y * 100}%` }} title={`Rf ${sp.rf}`} />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border-2 border-dashed border-slate-200 py-14 grid place-items-center text-slate-400">
              <Microscope size={30} />
              <span className="text-[12.5px] mt-2">لم تُرفع صورة بعد</span>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3 mt-3">
            <Field label="خط البداية (أعلى/أسفل الصورة)">
              <input type="range" min="30" max="98" value={originY} onChange={(e) => setOriginY(Number(e.target.value))} className="w-full accent-[rgb(var(--color-secondary))]" />
            </Field>
            <Field label="خط المذيب">
              <input type="range" min="1" max="70" value={frontY} onChange={(e) => setFrontY(Number(e.target.value))} className="w-full accent-[rgb(var(--color-secondary))]" />
            </Field>
          </div>

          <div className="flex gap-2 mt-3">
            <button className="btn-teal" onClick={analyze} disabled={busy || !src}>
              {busy ? <Sparkles size={16} className="animate-pulse" /> : <Play size={16} />} {busy ? 'جارٍ التحليل…' : 'تشغيل الكشف'}
            </button>
            {result && <button className="btn-ghost" onClick={() => setSaveOpen(true)}><Save size={16} /> حفظ النتيجة</button>}
          </div>
          <canvas ref={canvasRef} className="hidden" />
        </div>

        <div className="space-y-4">
          <div className="card p-4">
            <SectionHeader title="المعايير المرجعية" icon={Ruler} desc="أدخل Rf لكل مادة مرجعية على نفس اللوحة — بدونها لا يمكن التصنيف" />
            <div className="space-y-2">
              {refs.map((r, i) => (
                <div key={i} className="flex gap-2">
                  <input className="inp text-[13px]" value={r.name} placeholder="اسم المادة المرجعية"
                    onChange={(e) => setRefs(refs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  <input className="inp w-24 text-[13px] tabular-nums" type="number" step="0.01" min="0" max="1" value={r.rf} placeholder="Rf"
                    onChange={(e) => setRefs(refs.map((x, j) => (j === i ? { ...x, rf: e.target.value } : x)))} />
                  <button className="btn-ghost btn-sm px-2" onClick={() => setRefs(refs.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
                </div>
              ))}
            </div>
            <button className="btn-ghost btn-sm mt-2" onClick={() => setRefs([...refs, { name: '', rf: '' }])}><Plus size={14} /> معيار آخر</button>
          </div>

          {result && (
            <div className="card p-4">
              <SectionHeader title="نتيجة الكشف المبدئية" icon={ShieldQuestion} desc="معالجة صورة — ليست نتيجة تحليل معتمدة" />
              <div className="flex items-center justify-between mb-3">
                <span className={`chip border ${TLC_CLASS_MAP[result.classification]?.tone}`}>{TLC_CLASS_MAP[result.classification]?.label}</span>
                <span className="text-[11.5px] text-slate-400 tabular-nums">جودة الصورة {result.quality}%</span>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2 text-[12px] text-slate-600 mb-3 leading-relaxed">
                {result.classification === 'candidate_positive' && `وُجدت بقع تطابق ${result.matches.length} معياراً مرجعياً ضمن تفاوت 0.06 من Rf. يلزم تأكيد بصري وكيميائي.`}
                {result.classification === 'candidate_negative' && 'لم تُطابق أي بقعة المعايير المُدخلة، مع وجود بقع أخرى غير مطابقة. لا تُعد سلبية نهائية.'}
                {result.classification === 'inconclusive' && 'لا يمكن التصنيف: لم تُدخل معايير مرجعية كافية أو أن الإشارات غير حاسمة.'}
                {result.classification === 'poor_quality' && 'حدّة الصورة أو تباينها منخفض — أعد التصوير بإضاءة أفضل قبل أي استنتاج.'}
                {result.classification === 'out_of_distribution' && 'توجد نطاقات خارج نطاق الهجرة المتوقع — تحقّق من خط البداية وخط المذيب.'}
              </div>
              <div className="text-[12px] font-medium text-slate-500 mb-1.5">البقع المكتشفة ({result.spots.length})</div>
              <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-48 overflow-y-auto">
                {result.spots.length === 0 && <div className="px-3 py-2 text-[12.5px] text-slate-400">لم تُكتشف بقع.</div>}
                {result.spots.map((sp, i) => (
                  <div key={i} className="flex items-center justify-between px-3 py-1.5 text-[12.5px]">
                    <span className="text-slate-600 tabular-nums">Rf {sp.rf}</span>
                    <span className="text-slate-400 tabular-nums">شدّة {sp.strength}%</span>
                  </div>
                ))}
              </div>
              {result.matches.length > 0 && (
                <div className="mt-2 space-y-1">
                  {result.matches.map((m, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-[12px] text-rose-700">
                      <Check size={13} /> {m.name} — Rf {m.rf} ≈ {m.spotRf}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="card overflow-hidden mt-4">
        <div className="px-4 pt-4"><SectionHeader title="تحليلات TLC المحفوظة" icon={Microscope} desc="حالة كل تحليل: مبدئي حتى يعتمده كيميائي" /></div>
        {!(analyses || []).length ? (
          <EmptyState icon={Microscope} title="لا تحليلات محفوظة" desc="ارفع صورة لوحة واحفظ النتيجة لربطها بقضية." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead>
                <tr><th className="th">القضية</th><th className="th">التصنيف المبدئي</th><th className="th">البقع</th><th className="th">الجودة</th><th className="th">الحالة</th><th className="th">المحلّل</th><th className="th"></th></tr>
              </thead>
              <tbody>
                {(analyses || []).map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="td tabular-nums text-[12px]" style={{ direction: 'ltr', textAlign: 'right' }}>{a.reportNo || '—'}<span className="block text-[11px] text-slate-400">{a.patientName}</span></td>
                    <td className="td"><span className={`chip border ${TLC_CLASS_MAP[a.classification]?.tone}`}>{TLC_CLASS_MAP[a.classification]?.label || a.classification}</span></td>
                    <td className="td tabular-nums text-slate-500">{(a.spots || []).length}</td>
                    <td className="td tabular-nums text-slate-500">{a.quality ?? '—'}%</td>
                    <td className="td">
                      <span className={`chip ${a.status === 'verified' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                        {a.status === 'verified' ? 'معتمد من كيميائي' : 'مبدئي'}
                      </span>
                    </td>
                    <td className="td text-slate-500 text-[12px]">{a.analyzedByName || '—'}</td>
                    <td className="td">
                      {a.status !== 'verified' && s.canApprove && (
                        <button className="btn-ghost btn-sm" onClick={() => verify(a)}><Check size={13} /> اعتماد</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={saveOpen} onClose={() => setSaveOpen(false)} title="حفظ نتيجة التحليل" size="md"
        footer={<><button className="btn-ghost" onClick={() => setSaveOpen(false)}>إلغاء</button><button className="btn-primary" onClick={saveAnalysis} disabled={busy || !picked}>حفظ</button></>}>
        <div className="space-y-3">
          <Field label="ربط بقضية">
            {picked ? (
              <div className="flex items-center gap-2 rounded-xl border border-secondary/40 bg-secondary/5 px-3 py-2">
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-medium text-primary">{picked.patientName}</div>
                  <div className="text-[11.5px] text-slate-500 tabular-nums">{picked.reportNo}</div>
                </div>
                <button className="text-slate-400" onClick={() => setPicked(null)}><Trash2 size={14} /></button>
              </div>
            ) : (
              <>
                <input className="inp" value={caseQuery} onChange={(e) => setCaseQuery(e.target.value)} placeholder="ابحث بالاسم أو رقم التقرير…" />
                {caseQuery.trim().length >= 2 && (
                  <CaseHits term={caseQuery} onPick={(c) => { setPicked(c); setCaseHits(null) }} />
                )}
              </>
            )}
          </Field>
          <Field label="ملاحظة الكيميائي">
            <textarea className="inp min-h-[70px]" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <p className="text-[11.5px] text-slate-400 leading-relaxed">
            تُحفظ الصورة كملف خاص مرتبط بالقضية، ويُسجَّل اسمك ووقت التحليل. لا تُدرج أي نتيجة تلقائياً في تقرير القضية.
          </p>
        </div>
      </Modal>
    </div>
  )
}

function CaseHits({ term, onPick }) {
  const [rows, setRows] = useState(null)
  React.useEffect(() => {
    let alive = true
    const t = setTimeout(async () => {
      try {
        const { db } = await import('../lib/db')
        const res = await db.searchShared('labCases', term, { fields: ['patientName', 'reportNo', 'caseNo'] })
        if (alive) setRows(res.slice(0, 6))
      } catch { if (alive) setRows([]) }
    }, 320)
    return () => { alive = false; clearTimeout(t) }
  }, [term])
  if (!rows) return null
  return (
    <div className="mt-1.5 rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-40 overflow-y-auto">
      {rows.length === 0 && <div className="px-3 py-2 text-[12.5px] text-slate-400">لا نتائج</div>}
      {rows.map((c) => (
        <button key={c.id} className="w-full text-right px-3 py-2 hover:bg-slate-50" onClick={() => onPick(c)}>
          <div className="text-[12.5px] text-slate-700">{c.patientName}</div>
          <div className="text-[11px] text-slate-400 tabular-nums">{c.reportNo}</div>
        </button>
      ))}
    </div>
  )
}
