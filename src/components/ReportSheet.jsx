import React from 'react'
import { RESULT_MAP, PENDING_LABEL, LOGO_URL, APP_NAME, APP_TAGLINE } from '../constants'
import { maskNationalId, summarizeResults } from '../data'

const fmtDate = (iso) => {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

function Cell({ label, value, wide }) {
  return (
    <tr>
      <th
        scope="row"
        style={{ background: '#eef2f7', fontWeight: 600, width: '18mm', textAlign: 'right', padding: '1.6mm 2mm', border: '1px solid #b8c4d2', fontSize: '9.5pt', color: '#1b3450', whiteSpace: 'nowrap' }}
      >
        {label}
      </th>
      <td
        colSpan={3}
        style={{ padding: '1.6mm 2mm', border: '1px solid #b8c4d2', fontSize: '10pt', color: '#12263a' }}
      >
        {value || '—'}
      </td>
    </tr>
  )
}

// ورقة التقرير المعملي A4 — تُطبع وتُصدَّر كما هي
export default function ReportSheet({ caseRow, results, comments, lab, revealId = false, draft = false }) {
  const c = caseRow || {}
  const l = lab || {}
  const sum = summarizeResults(results || [])
  const allRows = results || []
  const approvedComments = (comments || []).filter((x) => x.approved)
  const methods = [...new Set(allRows.map((r) => r.method).filter(Boolean))]
  const testLabel = (code) => code || '—'

  return (
    <div className="sheet" dir="rtl">
      {/* الترويسة */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6mm' }}>
        <div style={{ flex: 1, display: 'flex', gap: '3mm', alignItems: 'center' }}>
          {l.logoUrl ? (
            <img src={l.logoUrl} alt="" style={{ width: '20mm', height: '20mm', objectFit: 'contain' }} />
          ) : (
            <img src={LOGO_URL} alt="" style={{ width: '18mm', height: '18mm', objectFit: 'contain' }} />
          )}
          <div>
            <div style={{ fontSize: '10pt', color: '#4a5a6d' }}>{l.labName || 'الإدارة العامة للمختبرات'}</div>
            <div style={{ fontSize: '13pt', fontWeight: 700, color: '#0f2d4e', fontFamily: "'Readex Pro', sans-serif" }}>
              {l.deptName || 'معمل السموم الجنائية'}
            </div>
            <div style={{ fontSize: '8pt', color: '#6b7a8c', marginTop: '0.5mm' }}>
              {[l.address, l.phone ? `ت: ${l.phone}` : ''].filter(Boolean).join(' — ')}
            </div>
          </div>
        </div>
        <div style={{ textAlign: 'left', minWidth: '48mm' }}>
          <div style={{ border: '1.4pt solid #b91c1c', borderRadius: '1.5mm', padding: '1.5mm 2mm', textAlign: 'center' }}>
            <div style={{ fontSize: '7.5pt', color: '#b91c1c', letterSpacing: '0.5px' }}>SERIAL</div>
            <div style={{ fontSize: '16pt', fontWeight: 700, color: '#c1121f', fontFamily: "'Readex Pro', sans-serif", direction: 'ltr' }}>
              {c.reportNo || '—'}
            </div>
          </div>
          <div style={{ fontSize: '8pt', color: '#6b7a8c', marginTop: '1.2mm', textAlign: 'center' }}>
            تاريخ التسجيل: {fmtDate(c.regDate)}
          </div>
        </div>
      </div>

      <div style={{ borderTop: '2.4pt solid #0f2d4e', marginTop: '3mm' }} />
      <div style={{ borderTop: '0.7pt solid #0f2d4e', marginTop: '0.7mm' }} />

      {/* العنوان */}
      <div style={{ display: 'flex', justifyContent: 'center', margin: '4mm 0 3mm' }}>
        <div style={{ border: '1pt solid #0f2d4e', borderRadius: '1.5mm', padding: '1.2mm 10mm', background: '#f4f7fa' }}>
          <span style={{ fontSize: '14pt', fontWeight: 700, color: '#0f2d4e', fontFamily: "'Readex Pro', sans-serif" }}>
            {l.reportTitle || 'نتيجة الفحص المعملي'}
          </span>
        </div>
      </div>

      {(c.preliminary || draft) && (
        <div
          style={{
            textAlign: 'center',
            marginBottom: '2.5mm',
            fontSize: '8.5pt',
            color: '#a16207',
            border: '1px solid #f0d9a8',
            background: '#fffbeb',
            borderRadius: '1.5mm',
            padding: '1.2mm',
          }}
        >
          {c.preliminary
            ? 'تقرير مبدئي — يحتوي نتائج غير مكتملة ولم يُعتمد نهائياً'
            : 'نسخة مسودة — غير معتمدة'}
        </div>
      )}

      {/* بيانات الحالة */}
      <table style={{ marginBottom: '3mm' }}>
        <tbody>
          <Cell label="اسم المفحوص" value={c.patientName} />
          <tr>
            <th style={thStyle}>العمر</th>
            <td style={tdStyle}>{c.patientAge ? `${c.patientAge} سنة` : '—'}</td>
            <th style={thStyle}>الجنس</th>
            <td style={tdStyle}>{c.gender === 'male' ? 'ذكر' : c.gender === 'female' ? 'أنثى' : '—'}</td>
          </tr>
          <tr>
            <th style={thStyle}>الرقم القومي</th>
            <td style={tdStyle}>{maskNationalId(c.nationalId, revealId)}</td>
            <th style={thStyle}>الجهة المحيلة</th>
            <td style={tdStyle}>{c.authority || '—'}</td>
          </tr>
          <tr>
            <th style={thStyle}>رقم القضية</th>
            <td style={tdStyle}>{c.caseNo || '—'}</td>
            <th style={thStyle}>تاريخ السحب / الاستلام</th>
            <td style={tdStyle}>{fmtDate(c.regDate)}</td>
          </tr>
        </tbody>
      </table>

      {/* العينات وطرق الفحص */}
      <table style={{ marginBottom: '3mm' }}>
        <tbody>
          <Cell label="نوع العينة" value={(c.samples || []).join(' — ')} />
          <Cell
            label="طرق الفحص"
            value={methods.length ? methods.join(' — ') : (c.testIds || []).join(' — ')}
          />
        </tbody>
      </table>

      {/* جدول النتائج */}
      <div style={{ fontSize: '10pt', fontWeight: 600, color: '#0f2d4e', marginBottom: '1.5mm' }}>نتائج الفحص التفصيلية</div>
      <table>
        <thead>
          <tr>
            <th style={{ ...headStyle, width: '8mm' }}>م</th>
            <th style={headStyle}>المادة / المجموعة</th>
            <th style={{ ...headStyle, width: '42mm' }}>طريقة الفحص</th>
            <th style={{ ...headStyle, width: '24mm' }}>النتيجة</th>
          </tr>
        </thead>
        <tbody>
          {allRows.length === 0 && (
            <tr>
              <td colSpan={4} style={{ ...tdStyle, textAlign: 'center', color: '#7b8a9c' }}>
                لا توجد مواد مفحوصة مسجّلة
              </td>
            </tr>
          )}
          {allRows.map((r, i) => {
            const color = r.result === 'positive'
              ? '#b91c1c'
              : r.result === 'negative'
                ? '#0f766e'
                : r.result
                  ? '#a16207'
                  : '#64748b'
            const label = r.result ? (RESULT_MAP[r.result]?.label || r.result) : PENDING_LABEL
            return (
              <tr key={r.id || i} style={{ background: i % 2 ? '#f8fafc' : '#fff' }}>
                <td style={{ ...tdStyle, textAlign: 'center' }}>{i + 1}</td>
                <td style={tdStyle}>
                  <div style={{ fontWeight: 600 }}>{r.nameAr}</div>
                  <div style={{ direction: 'ltr', textAlign: 'right', fontSize: '8.5pt', color: '#5b6b7d' }}>{r.nameEn}</div>
                </td>
                <td style={{ ...tdStyle, fontSize: '9pt', direction: 'ltr', textAlign: 'right' }}>{testLabel(r.method)}</td>
                <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 700, color }}>{label}</td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {/* الخلاصة */}
      <div style={{ marginTop: '4mm', display: 'flex', gap: '3mm' }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '10pt', fontWeight: 600, color: '#0f2d4e', marginBottom: '1.5mm' }}>الخلاصة والنتائج الموجبة</div>
          <div style={{ border: '1px solid #b8c4d2', borderRadius: '1.5mm', padding: '2.5mm', minHeight: '18mm', fontSize: '9.5pt', lineHeight: 1.7 }}>
            {sum.positive > 0 ? (
              <span>
                أسفر الفحص عن إيجابية {sum.positive} من أصل {sum.performed} مادة مفحوصة، وهي:{' '}
                <strong>{sum.positiveNames.join('، ')}</strong>.
              </span>
            ) : sum.performed > 0 ? (
              <span>لم يُكشف عن أي من المواد المشمولة بالفحص في العينات المفحوصة (جميع النتائج المسجلة سالبة).</span>
            ) : (
              <span style={{ color: '#7b8a9c' }}>لم تُسجَّل نتائج بعد.</span>
            )}
            {sum.pending > 0 && (
              <span style={{ display: 'block', marginTop: '1.5mm', color: '#a16207' }}>
                تنبيه: {sum.pending} مادة لم تُسجَّل نتيجتها بعد، ولم تُحسب إيجابية أو سلبية في هذه الخلاصة.
              </span>
            )}
          </div>
        </div>
        <div style={{ width: '52mm' }}>
          <div style={{ fontSize: '10pt', fontWeight: 600, color: '#0f2d4e', marginBottom: '1.5mm' }}>إحصائية النتائج</div>
          <table>
            <tbody>
              <tr><th style={thStyle}>إيجابي</th><td style={{ ...tdStyle, textAlign: 'center', fontWeight: 700, color: '#b91c1c' }}>{sum.positive}</td></tr>
              <tr><th style={thStyle}>سلبي</th><td style={{ ...tdStyle, textAlign: 'center', fontWeight: 700, color: '#0f766e' }}>{sum.negative}</td></tr>
              <tr><th style={thStyle}>غير حاسم / غير صالح</th><td style={{ ...tdStyle, textAlign: 'center' }}>{sum.inconclusive + sum.invalid}</td></tr>
              <tr><th style={thStyle}>لم تُسجَّل بعد</th><td style={{ ...tdStyle, textAlign: 'center', color: '#64748b' }}>{sum.pending}</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* التعليقات المعتمدة */}
      <div style={{ marginTop: '3.5mm' }}>
        <div style={{ fontSize: '10pt', fontWeight: 600, color: '#0f2d4e', marginBottom: '1.5mm' }}>ملاحظات وتفسيرات المعمل المعتمدة</div>
        <div style={{ border: '1px solid #b8c4d2', borderRadius: '1.5mm', padding: '2.5mm', minHeight: '16mm' }}>
          {approvedComments.length === 0 ? (
            <div style={{ fontSize: '9pt', color: '#7b8a9c' }}>لا توجد ملاحظات معتمدة على هذا التقرير.</div>
          ) : (
            <ol style={{ margin: 0, paddingInlineStart: '5mm', fontSize: '9.5pt', lineHeight: 1.75 }}>
              {approvedComments.map((x, i) => (
                <li key={i} style={{ marginBottom: '1mm' }}>{x.text}</li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {/* التوقيعات */}
      <div style={{ marginTop: '6mm', display: 'flex', gap: '4mm' }}>
        {[l.signature1 || 'الكيميائي المسؤول', l.signature2 || 'مدير المعمل', l.signature3 || 'الاستلام والتسجيل'].map((role, i) => (
          <div key={i} style={{ flex: 1, textAlign: 'center' }}>
            <div style={{ fontSize: '9pt', fontWeight: 600, color: '#1b3450' }}>{role}</div>
            <div style={{ borderBottom: '1px dotted #64748b', height: '11mm' }} />
            <div style={{ fontSize: '8pt', color: '#6b7a8c', marginTop: '1mm' }}>التوقيع والخاتم</div>
          </div>
        ))}
      </div>

      {/* التذييل */}
      <div style={{ marginTop: '5mm', borderTop: '0.7pt solid #cbd5e1', paddingTop: '1.5mm', display: 'flex', justifyContent: 'space-between', fontSize: '7.5pt', color: '#6b7a8c' }}>
        <span>المعرّف الداخلي: {c.internalId || '—'}</span>
        <span>{draft ? 'نسخة مسودة — غير معتمدة' : 'تقرير معتمد — لا يُعدّل بعد الاعتماد'}</span>
        <span>تاريخ الاعتماد: {fmtDate(c.approvedAt || c.updatedAt)}</span>
      </div>
      <div style={{ marginTop: '1.5mm', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1.5mm', fontSize: '7pt', color: '#94a3b8' }}>
        <img src={LOGO_URL} alt="" style={{ width: '4.5mm', height: '4.5mm', objectFit: 'contain' }} />
        <span>{APP_NAME} — {APP_TAGLINE}</span>
      </div>
    </div>
  )
}

const thStyle = {
  background: '#eef2f7',
  fontWeight: 600,
  width: '30mm',
  textAlign: 'right',
  padding: '1.6mm 2mm',
  border: '1px solid #b8c4d2',
  fontSize: '9.5pt',
  color: '#1b3450',
  whiteSpace: 'nowrap',
}
const tdStyle = { padding: '1.6mm 2mm', border: '1px solid #b8c4d2', fontSize: '10pt', color: '#12263a' }
const headStyle = {
  background: '#0f2d4e',
  color: '#ffffff',
  fontSize: '9.5pt',
  fontWeight: 600,
  padding: '1.8mm 2mm',
  border: '1px solid #0f2d4e',
  textAlign: 'right',
}
