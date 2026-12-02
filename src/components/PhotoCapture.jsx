import React, { useEffect, useRef, useState } from 'react'
import { Camera, Upload, RotateCw, RotateCcw, ZoomIn, Check, X, RefreshCw, Maximize } from 'lucide-react'
import { toast } from './ui'

// التقاط/رفع صورة مستند أو وجه مع قص وتدوير قبل الحفظ
const FRAMES = {
  doc: { w: 840, h: 540 },
  face: { w: 520, h: 520 },
}

// تقدير حدّة الصورة (تباين لابلاسيان) — مؤشر جودة حقيقي من البكسل
export function sharpnessOf(canvas) {
  try {
    const ctx = canvas.getContext('2d')
    const { width, height } = canvas
    const step = Math.max(1, Math.floor(Math.min(width, height) / 120))
    const data = ctx.getImageData(0, 0, width, height).data
    const gray = []
    for (let y = 0; y < height; y += step) {
      const row = []
      for (let x = 0; x < width; x += step) {
        const i = (y * width + x) * 4
        row.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])
      }
      gray.push(row)
    }
    let sum = 0
    let sumSq = 0
    let n = 0
    for (let y = 1; y < gray.length - 1; y++) {
      for (let x = 1; x < gray[y].length - 1; x++) {
        const v = 4 * gray[y][x] - gray[y - 1][x] - gray[y + 1][x] - gray[y][x - 1] - gray[y][x + 1]
        sum += v
        sumSq += v * v
        n++
      }
    }
    if (!n) return 0
    const mean = sum / n
    const variance = sumSq / n - mean * mean
    // تحويل تقريبي إلى 0–100
    return Math.max(0, Math.min(100, Math.round(Math.sqrt(Math.max(0, variance)) / 3)))
  } catch {
    return 0
  }
}

export default function PhotoCapture({ kind = 'doc', facing = 'environment', onDone, compact = false }) {
  const frame = FRAMES[kind] || FRAMES.doc
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const fileRef = useRef(null)
  const [phase, setPhase] = useState('idle')
  const [img, setImg] = useState(null)
  const [rot, setRot] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [off, setOff] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)

  function stopCamera() {
    streamRef.current?.getTracks?.().forEach((t) => t.stop())
    streamRef.current = null
  }

  useEffect(() => () => stopCamera(), [])

  async function startCamera() {
    setErr(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      })
      streamRef.current = stream
      setPhase('camera')
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play().catch(() => {})
        }
      })
    } catch (e) {
      setErr('تعذّر تشغيل الكاميرا — يمكنك رفع صورة من الجهاز بدلاً منها.')
    }
  }

  function capture() {
    const v = videoRef.current
    if (!v) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth || 1280
    c.height = v.videoHeight || 720
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height)
    setImg(c.toDataURL('image/jpeg', 0.95))
    stopCamera()
    setRot(0)
    setZoom(1)
    setOff({ x: 0, y: 0 })
    setPhase('crop')
  }

  function onFile(e) {
    const f = e.target.files?.[0]
    if (!f) return
    if (!f.type.startsWith('image/')) { toast('اختر ملف صورة', 'error'); return }
    const rd = new FileReader()
    rd.onload = () => {
      setImg(String(rd.result))
      setRot(0)
      setZoom(1)
      setOff({ x: 0, y: 0 })
      setPhase('crop')
    }
    rd.readAsDataURL(f)
    e.target.value = ''
  }

  // رسم الإطار النهائي (يعمل كمعاينة وقصّ في نفس الوقت)
  useEffect(() => {
    if (phase !== 'crop' || !img || !canvasRef.current) return
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const image = new Image()
    image.onload = () => {
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      const rad = (rot * Math.PI) / 180
      const rotated = rot % 180 !== 0
      const iw = rotated ? image.height : image.width
      const ih = rotated ? image.width : image.height
      const cover = Math.max(canvas.width / iw, canvas.height / ih)
      const scale = cover * zoom
      ctx.save()
      ctx.translate(canvas.width / 2 + off.x, canvas.height / 2 + off.y)
      ctx.rotate(rad)
      ctx.drawImage(image, (-image.width * scale) / 2, (-image.height * scale) / 2, image.width * scale, image.height * scale)
      ctx.restore()
    }
    image.src = img
  }, [phase, img, rot, zoom, off])

  function pointerDown(e) {
    if (phase !== 'crop') return
    setDragging({ x: e.clientX ?? e.touches?.[0]?.clientX, y: e.clientY ?? e.touches?.[0]?.clientY, ox: off.x, oy: off.y })
  }
  function pointerMove(e) {
    if (!dragging) return
    const cx = e.clientX ?? e.touches?.[0]?.clientX
    const cy = e.clientY ?? e.touches?.[0]?.clientY
    setOff({ x: dragging.ox + (cx - dragging.x), y: dragging.oy + (cy - dragging.y) })
  }
  function pointerUp() { setDragging(null) }

  async function confirm() {
    const canvas = canvasRef.current
    if (!canvas) return
    setBusy(true)
    try {
      const sharp = sharpnessOf(canvas)
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.92))
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
      onDone?.(blob, dataUrl, { sharpness: sharp, width: canvas.width, height: canvas.height })
      setPhase('idle')
      setImg(null)
    } catch {
      toast('تعذّر تجهيز الصورة', 'error')
    } finally { setBusy(false) }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      {phase === 'idle' && (
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-primary btn-sm" onClick={startCamera}><Camera size={15} /> تصوير بالكاميرا</button>
          <button className="btn-ghost btn-sm" onClick={() => fileRef.current?.click()}><Upload size={15} /> رفع صورة</button>
          <input ref={fileRef} type="file" accept="image/*" capture={facing} className="hidden" onChange={onFile} />
          <span className="text-[11.5px] text-slate-400">بعد التصوير يمكنك التدوير والقص قبل الحفظ</span>
        </div>
      )}

      {phase === 'camera' && (
        <div>
          <div className="relative rounded-xl overflow-hidden bg-black">
            <video ref={videoRef} playsInline muted className="w-full max-h-[46vh] object-contain" />
            <div className="absolute inset-4 border-2 border-white/40 rounded-lg pointer-events-none" />
          </div>
          <div className="flex gap-2 mt-2">
            <button className="btn-primary btn-sm flex-1" onClick={capture}><Check size={15} /> التقاط</button>
            <button className="btn-ghost btn-sm" onClick={() => { stopCamera(); setPhase('idle') }}><X size={15} /> إلغاء</button>
          </div>
        </div>
      )}

      {phase === 'crop' && (
        <div>
          <div
            className="rounded-xl overflow-hidden bg-slate-900 grid place-items-center touch-none"
            onPointerDown={pointerDown}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
            onPointerLeave={pointerUp}
          >
            <canvas
              ref={canvasRef}
              width={frame.w}
              height={frame.h}
              className="w-full cursor-move"
              style={{ maxHeight: '46vh', aspectRatio: `${frame.w}/${frame.h}` }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <button className="btn-ghost btn-sm" onClick={() => setRot((r) => (r + 270) % 360)}><RotateCcw size={15} /> تدوير</button>
            <button className="btn-ghost btn-sm" onClick={() => setRot((r) => (r + 90) % 360)}><RotateCw size={15} /> تدوير</button>
            <label className="flex items-center gap-1.5 text-[11.5px] text-slate-500 flex-1 min-w-[140px]">
              <ZoomIn size={14} />
              <input type="range" min="1" max="3" step="0.05" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="flex-1 accent-[rgb(var(--color-secondary))]" />
            </label>
            <button className="btn-ghost btn-sm" onClick={() => { setZoom(1); setOff({ x: 0, y: 0 }); setRot(0) }}>
              <Maximize size={14} /> إعادة ضبط
            </button>
          </div>
          <div className="flex gap-2 mt-2">
            <button className="btn-primary btn-sm flex-1" onClick={confirm} disabled={busy}>
              {busy ? <RefreshCw size={15} className="animate-spin" /> : <Check size={15} />} استخدام الصورة
            </button>
            <button className="btn-ghost btn-sm" onClick={() => { setPhase('idle'); setImg(null) }}><X size={15} /> إلغاء</button>
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">اسحب الصورة داخل الإطار لتحديد الجزء المطلوب قبل الحفظ.</p>
        </div>
      )}

      {err && <p className="text-[11.5px] text-amber-700 mt-2">{err}</p>}
    </div>
  )
}
