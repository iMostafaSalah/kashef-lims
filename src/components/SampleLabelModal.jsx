import React, { useRef } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Printer, QrCode } from 'lucide-react'
import { Modal } from './ui'
import { print } from '../lib/print'

export default function SampleLabelModal({ open, onClose, caseRow }) {
  const stickerRef = useRef(null)
  if (!caseRow) return null

  const qrValue = `KASHEF:CASE:${caseRow.id}`
  const samplesText = (caseRow.samples || []).join('، ') || 'عينة غير محددة'

  function handlePrint() {
    if (!stickerRef.current) return
    print.printElement(stickerRef.current, {
      title: `استيكر ${caseRow.reportNo || caseRow.internalId || ''}`,
      size: '50mm 30mm',
      margin: '0',
    })
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="استيكر العينة (QR)"
      subtitle="مقاس حراري قياسي 50 × 30 مم — جاهز للطباعة المباشرة"
      size="sm"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            إغلاق
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white px-4 py-2 text-[13.5px] font-medium shadow-sm transition"
          >
            <Printer size={16} /> طباعة الاستيكر
          </button>
        </>
      }
    >
      <div className="bg-[#F6F8FA] rounded-xl border border-[#E2E8F0] p-4 flex flex-col items-center justify-center">
        {/* Print-ready thermal sticker container (50mm x 30mm) */}
        <div
          ref={stickerRef}
          dir="rtl"
          className="bg-white border border-slate-300 rounded-md shadow-sm flex items-center gap-2.5 p-2 box-border overflow-hidden"
          style={{ width: '50mm', minHeight: '30mm', maxWidth: '100%' }}
        >
          <div className="shrink-0 bg-white p-0.5 border border-slate-200 rounded">
            <QRCodeSVG value={qrValue} size={68} level="M" includeMargin={false} />
          </div>
          <div className="flex-1 min-w-0 flex flex-col justify-between leading-tight text-right">
            <div className="text-[8.5px] font-semibold text-[#0F766E] truncate">
              كَاشِف · السموم الشرعية
            </div>
            <div
              className="text-[12px] font-bold text-[#0B192C] tabular-nums truncate mt-0.5"
              style={{ direction: 'ltr', textAlign: 'right' }}
            >
              {caseRow.reportNo || '—'}
            </div>
            <div
              className="text-[8.5px] text-slate-500 tabular-nums truncate"
              style={{ direction: 'ltr', textAlign: 'right' }}
            >
              {caseRow.internalId || caseRow.id}
            </div>
            <div className="text-[9px] font-medium text-slate-800 truncate mt-0.5" title={samplesText}>
              {samplesText}
            </div>
            <div className="text-[8.5px] text-slate-500 tabular-nums mt-0.5">
              {caseRow.regDate || '—'}
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500" dir="ltr">
          <QrCode size={13} className="text-[#0F766E] shrink-0" />
          <span className="font-mono truncate max-w-[260px]">{qrValue}</span>
        </div>
      </div>
    </Modal>
  )
}
