import React from 'react'
import { APP_NAME, APP_SUB, APP_TAGLINE, LOGO_URL, PAYMENT_METHOD_MAP, PAYMENT_STATUS } from '../constants'
import { EGP, formatPct } from '../finance'

// إيصال دفع — يُطبع ويُصدَّر PDF من نفس العنصر
export default function ReceiptSheet({ payment, lab = {}, caseRow = null }) {
  const p = payment || {}
  const st = PAYMENT_STATUS[p.status] || PAYMENT_STATUS.unpaid
  const paid = Number(p.paidAmount) || 0
  const fin = Number(p.finalAmount) || 0
  const base = Number(p.basePrice) || 0
  const discount = Math.max(0, base - fin)
  const date = p.paidAt ? new Date(p.paidAt) : new Date()

  return (
    <div
      dir="rtl"
      style={{
        width: '210mm',
        minHeight: '148mm',
        padding: '14mm 15mm',
        background: '#fff',
        color: '#0f2d4e',
        fontFamily: "'IBM Plex Sans Arabic', sans-serif",
        fontSize: '10.5pt',
        lineHeight: 1.7,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px', borderBottom: '2px solid #0f2d4e', paddingBottom: '10px' }}>
        {lab.logoUrl ? (
          <img src={lab.logoUrl} alt="" style={{ width: '58px', height: '58px', objectFit: 'contain' }} />
        ) : (
          <img src={LOGO_URL} alt="" style={{ width: 58, height: 58, objectFit: 'contain' }} />
        )}
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '15pt', fontWeight: 700, letterSpacing: '-0.2px' }}>{APP_NAME}</div>
          <div style={{ fontSize: '9.5pt', color: '#476b8f' }}>{APP_SUB} — {APP_TAGLINE}</div>
          <div style={{ fontSize: '8.5pt', color: '#6b8299', marginTop: 2 }}>
            {[lab.deptName, lab.address, lab.phone].filter(Boolean).join(' · ')}
          </div>
        </div>
        <div style={{ textAlign: 'left' }}>
          <div style={{ display: 'inline-block', border: '1px solid #0f2d4e', borderRadius: 8, padding: '4px 10px', fontSize: '9pt', fontWeight: 600 }}>
            إيصال دفع
          </div>
          <div style={{ marginTop: 6, fontSize: '11pt', fontWeight: 700, direction: 'ltr', textAlign: 'left' }}>{p.receiptNo || '—'}</div>
          <div style={{ fontSize: '8.5pt', color: '#6b8299' }}>
            {date.toLocaleDateString('ar-EG-u-nu-latn')} — {date.toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' })}
          </div>
        </div>
      </div>

      <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 12, fontSize: '9.5pt' }}>
        <tbody>
          <tr>
            <td style={{ width: '25%', color: '#6b8299', padding: '4px 0' }}>اسم المفحوص</td>
            <td style={{ fontWeight: 600 }}>{p.patientName || caseRow?.patientName || '—'}</td>
            <td style={{ width: '22%', color: '#6b8299', padding: '4px 0' }}>رقم التقرير</td>
            <td style={{ fontWeight: 600, direction: 'ltr', textAlign: 'right' }}>{p.reportNo || caseRow?.reportNo || '—'}</td>
          </tr>
          <tr>
            <td style={{ color: '#6b8299', padding: '4px 0' }}>نوع البطاقة</td>
            <td style={{ fontWeight: 600 }}>{p.cardLabel || '—'}</td>
            <td style={{ color: '#6b8299', padding: '4px 0' }}>طريقة الدفع</td>
            <td style={{ fontWeight: 600 }}>{PAYMENT_METHOD_MAP[p.method] || p.method || '—'}</td>
          </tr>
        </tbody>
      </table>

      <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 12, fontSize: '9.5pt' }}>
        <thead>
          <tr style={{ background: '#eef2f7' }}>
            <th style={{ border: '1px solid #cfdbe7', padding: '5px 8px', textAlign: 'right' }}>البند</th>
            <th style={{ border: '1px solid #cfdbe7', padding: '5px 8px', textAlign: 'left', width: '22%' }}>المبلغ</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={{ border: '1px solid #cfdbe7', padding: '5px 8px' }}>السعر الأساسي للبطاقة</td>
            <td style={{ border: '1px solid #cfdbe7', padding: '5px 8px', textAlign: 'left' }}>{EGP(base)}</td>
          </tr>
          <tr>
            <td style={{ border: '1px solid #cfdbe7', padding: '5px 8px' }}>
              الخصم المطبَّق — {p.tierLabel || 'بدون'}
              {discount > 0 && <span style={{ color: '#0d6e64' }}> ({formatPct(p.discountPct)})</span>}
            </td>
            <td style={{ border: '1px solid #cfdbe7', padding: '5px 8px', textAlign: 'left' }}>{discount > 0 ? `− ${EGP(discount)}` : '—'}</td>
          </tr>
          <tr style={{ background: '#f6f9fc', fontWeight: 700 }}>
            <td style={{ border: '1px solid #cfdbe7', padding: '6px 8px' }}>المبلغ المستحق</td>
            <td style={{ border: '1px solid #cfdbe7', padding: '6px 8px', textAlign: 'left' }}>{EGP(fin)}</td>
          </tr>
          <tr>
            <td style={{ border: '1px solid #cfdbe7', padding: '5px 8px' }}>المسدد</td>
            <td style={{ border: '1px solid #cfdbe7', padding: '5px 8px', textAlign: 'left', fontWeight: 600, color: '#0d6e64' }}>{EGP(paid)}</td>
          </tr>
          <tr>
            <td style={{ border: '1px solid #cfdbe7', padding: '5px 8px' }}>المتبقي</td>
            <td style={{ border: '1px solid #cfdbe7', padding: '5px 8px', textAlign: 'left', fontWeight: 600, color: '#b91c1c' }}>{EGP(Math.max(0, fin - paid))}</td>
          </tr>
        </tbody>
      </table>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
        <div style={{ fontSize: '9pt' }}>
          حالة السداد: <span style={{ fontWeight: 700 }}>{st.label}</span>
        </div>
        <div style={{ fontSize: '8.5pt', color: '#6b8299' }}>المُحصِّل: {p.operatorName || '—'}</div>
      </div>

      {p.note ? (
        <div style={{ marginTop: 8, fontSize: '9pt', border: '1px dashed #cfdbe7', borderRadius: 8, padding: '6px 8px', color: '#476b8f' }}>
          {p.note}
        </div>
      ) : null}

      <div style={{ marginTop: 16, borderTop: '1px solid #cfdbe7', paddingTop: 8, display: 'flex', justifyContent: 'space-between', fontSize: '8pt', color: '#8ba0b5' }}>
        <span>هذا الإيصال يوثّق سداد مقابل الخدمة المعملية فقط، ولا يعبّر عن نتيجة الفحص.</span>
        <span>{APP_NAME} — {p.receiptNo || ''}</span>
      </div>
    </div>
  )
}
