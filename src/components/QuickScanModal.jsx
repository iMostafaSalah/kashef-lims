import React, { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { QrCode, Search, Camera, AlertTriangle, Loader2 } from 'lucide-react'
import { Modal, toast } from './ui'
import BarcodeScanner from './BarcodeScanner'
import { db } from '../lib/db'

export default function QuickScanModal({ open, onClose }) {
  const nav = useNavigate()
  const [manualCode, setManualCode] = useState('')
  const [cameraOn, setCameraOn] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const lastCodeRef = useRef('')

  async function lookupAndNavigate(rawValue) {
    const raw = String(rawValue || '').trim()
    if (!raw || busy) return
    setErr('')
    setBusy(true)

    try {
      const prefix = 'KASHEF:CASE:'
      const isPrefixed = raw.toUpperCase().startsWith(prefix)
      const token = isPrefixed ? raw.slice(prefix.length).trim() : raw

      let hit = await db.getShared('labCases', token).catch(() => null)

      if (!hit) {
        const candidates = await db
          .searchShared('labCases', token, { fields: ['reportNo', 'internalId', 'caseNo'] })
          .catch(() => [])
        const norm = token.toLowerCase()
        hit =
          candidates.find(
            (c) =>
              String(c.id || '').toLowerCase() === norm ||
              String(c.internalId || '').toLowerCase() === norm ||
              String(c.reportNo || '').toLowerCase() === norm ||
              String(c.caseNo || '').toLowerCase() === norm,
          ) || candidates[0] || null
      }

      if (!hit) {
        const msg = 'لم يُعثر على قضية مطابقة لهذا الكود أو رقم التقرير'
        setErr(msg)
        toast(msg, 'error')
        return
      }

      toast(`تم فتح القضية ${hit.reportNo || ''}`, 'success')
      setManualCode('')
      lastCodeRef.current = ''
      onClose?.()
      nav(`/case/${hit.id}`)
    } catch (e) {
      const msg = e?.say || 'تعذّر البحث عن القضية'
      setErr(msg)
      toast(msg, 'error')
    } finally {
      setBusy(false)
    }
  }

  function handleCameraScan(scan) {
    const val = String(scan?.value || '').trim()
    if (!val || val === lastCodeRef.current) return
    lastCodeRef.current = val
    lookupAndNavigate(val)
  }

  function handleManualSubmit(e) {
    e.preventDefault()
    lookupAndNavigate(manualCode)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="مسح عينة (QR / باركود)"
      subtitle="وجّه الكاميرا نحو استيكر العينة أو أدخل رقم التقرير يدوياً"
      size="md"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-[12.5px] font-medium text-[#0B192C] flex items-center gap-1.5">
            <Camera size={15} className="text-[#0F766E]" /> المسح بالكاميرا
          </span>
          <button
            type="button"
            onClick={() => setCameraOn((v) => !v)}
            className="text-[12px] text-[#0F766E] hover:text-[#115E59] font-medium"
          >
            {cameraOn ? 'إيقاف الكاميرا' : 'تشغيل الكاميرا'}
          </button>
        </div>

        {cameraOn && (
          <div className="rounded-xl overflow-hidden border border-[#E2E8F0] bg-[#0B192C]">
            <BarcodeScanner
              onScan={handleCameraScan}
              camera="back"
              style={{ height: '240px' }}
            />
          </div>
        )}

        <form onSubmit={handleManualSubmit} className="pt-2 border-t border-slate-100">
          <label className="block text-[12.5px] font-medium text-slate-700 mb-1.5">
            أو أدخل رقم التقرير / الكود يدوياً
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <QrCode size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                className="w-full rounded-lg border border-[#CBD5E1] bg-white pr-9 pl-3 py-2 text-[13.5px] text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10 tabular-nums"
                value={manualCode}
                onChange={(e) => { setManualCode(e.target.value); if (err) setErr('') }}
                placeholder="مثال: No. 059863 أو KASHEF:CASE:..."
                dir="ltr"
                style={{ textAlign: 'right' }}
              />
            </div>
            <button
              type="submit"
              disabled={busy || !manualCode.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white px-4 py-2 text-[13.5px] font-medium shadow-sm transition disabled:opacity-50"
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
              بحث
            </button>
          </div>
        </form>

        {err && (
          <div className="flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-[12.5px] text-rose-700">
            <AlertTriangle size={15} className="shrink-0" />
            <span>{err}</span>
          </div>
        )}
      </div>
    </Modal>
  )
}
