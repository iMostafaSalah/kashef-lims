import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowRight, Plus, Trash2, Save, Upload, ClipboardPaste, Download, Copy, ArrowUp, ArrowDown,
  AlertTriangle, CheckCircle2, Search, X, Sliders, FlaskConical, Keyboard, Layers,
  ChevronDown, Eye, Loader2, ShieldAlert,
} from 'lucide-react'
import { db } from '../lib/db'
import { download } from '../lib/download'
import { readSpreadsheet } from '../lib/spreadsheet'
import { useSession } from '../hooks/useSession'
import { Field, Modal, DangerConfirm, Spinner, toast } from '../components/ui'
import SubstancePicker from '../components/SubstancePicker'
import { TEST_CARDS, TEST_MAP, DEFAULT_PROFILES, authorityProfileKey } from '../constants'
import { ensureSeed, loadConfig, formatSerial, loadProfiles } from '../data'
import {
  CATEGORIES, CATEGORY_LABEL, CATEGORY_TONE, DEFAULT_FIELDS, DEFAULT_LABEL, DEFAULT_TEMPLATES,
  autoMap, buildCaseIndex, buildTemplateFile, commitBatchRows, emptyRow, fieldsForCategory,
  findDuplicates, genderLabel, isBlankRow, loadTemplates, normalizeDate, parsePastedText,
  requiredForCategory, rowIssues, rowsFromMapped,
} from '../intake'

const today = () => new Date().toISOString().slice(0, 10)
const AUTOSAVE_MS = 2500

export default function IntakeBatch() {
  const { id } = useParams()
  const s = useSession()
  const nav = useNavigate()

  const [loading, setLoading] = useState(true)
  const [batch, setBatch] = useState(null)
  const [rows, setRows] = useState([])
  const [cfg, setCfg] = useState(null)
  const [templates, setTemplates] = useState(DEFAULT_TEMPLATES)
  const [substances, setSubstances] = useState([])
  const [profiles, setProfiles] = useState(DEFAULT_PROFILES)
  const [caseIndex, setCaseIndex] = useState(() => buildCaseIndex([]))
  const [selected, setSelected] = useState(() => new Set())
  const [saveState, setSaveState] = useState('saved')
  const [committing, setCommitting] = useState(false)
  const [progress, setProgress] = useState(null)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [importData, setImportData] = useState(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [confirmCommit, setConfirmCommit] = useState(null)
  const [dupRowId, setDupRowId] = useState(null)
  const [pickerPanel, setPickerPanel] = useState(null)
  const [result, setResult] = useState(null)
  const [importing, setImporting] = useState(false)

  const rowsRef = useRef([])
  const dirtyRef = useRef(false)
  const timerRef = useRef(null)
  const fileRef = useRef(null)
  const cellRefs = useRef({})

  rowsRef.current = rows

  const canEdit = s.canWrite && batch?.status !== 'closed'

  // ── تحميل الدفعة والبيانات المساندة ────────────────────────────────
  const boot = useCallback(async () => {
    if (!s.groupId) return
    setLoading(true)
    try {
      const b = await db.getShared('intakeBatches', id)
      if (!b) {
        toast('الدفعة غير موجودة', 'error')
        nav('/intake')
        return
      }
      await ensureSeed(s.groupId)
      const [c, t, subs, cases, pf] = await Promise.all([
        loadConfig(),
        loadTemplates(),
        db.selectShared('substances', {}, { limit: 500, order: 'nameEn' }).catch(() => []),
        db.selectShared('labCases', {}, { limit: 1000, order: '-createdAt' }).catch(() => []),
        loadProfiles().catch(() => ({ profiles: DEFAULT_PROFILES })),
      ])
      setBatch(b)
      setRows(Array.isArray(b.rows) ? b.rows : [])
      setCfg(c)
      setTemplates(t)
      setSubstances(subs || [])
      setProfiles({ ...DEFAULT_PROFILES, ...(pf?.profiles || {}) })
      setCaseIndex(buildCaseIndex(cases || []))
    } catch (e) {
      toast(e?.say || 'تعذّر تحميل الدفعة', 'error')
    } finally {
      setLoading(false)
    }
  }, [s.groupId, id, nav])

  useEffect(() => { boot() }, [boot])

  // ── حفظ تلقائي للصفوف (لا يكتب إلا عند التوقف عن الكتابة) ──────────
  const persist = useCallback(async (list) => {
    const target = list ?? rowsRef.current
    if (!batch?.id) return
    setSaveState('saving')
    try {
      await db.updateShared('intakeBatches', batch.id, { rows: target, totalRows: target.length }, { groupId: s.groupId })
      dirtyRef.current = false
      setSaveState('saved')
    } catch (e) {
      setSaveState('error')
      toast(e?.say || 'تعذّر حفظ المسودة — تحقق من الاتصال', 'error')
    }
  }, [batch?.id, s.groupId])

  useEffect(() => {
    if (!dirtyRef.current) return
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => { if (dirtyRef.current) persist() }, AUTOSAVE_MS)
    return () => clearTimeout(timerRef.current)
  }, [rows, persist])

  // مغادرة الشاشة مع تعديلات غير محفوظة — تُحفظ مرة واحدة بدل الضياع
  useEffect(() => () => {
    if (dirtyRef.current) {
      dirtyRef.current = false
      db.updateShared('intakeBatches', id, { rows: rowsRef.current, totalRows: rowsRef.current.length }, { groupId: s.groupId }).catch(() => {})
    }
  }, [id, s.groupId])

  const markDirty = () => { dirtyRef.current = true; setSaveState('dirty') }

  // ── تعديل الصفوف ────────────────────────────────────────────────────
  const patchRow = useCallback((rowId, key, value) => {
    setRows((rs) => rs.map((r) => (
      r.rowId === rowId ? { ...r, [key]: value, over: { ...(r.over || {}), [key]: true } } : r
    )))
    markDirty()
  }, [])

  const addRows = useCallback((count = 1, opts = {}) => {
    setRows((rs) => {
      const fresh = Array.from({ length: count }, () => {
        const r = emptyRow(opts.defaults || {})
        if (opts.template) Object.assign(r, opts.template, { over: { ...(opts.template.over || {}) } })
        return r
      })
      return [...rs, ...fresh]
    })
    markDirty()
  }, [])

  const removeRow = useCallback((rowId) => {
    setRows((rs) => rs.filter((r) => r.rowId !== rowId))
    setSelected((prev) => { const n = new Set(prev); n.delete(rowId); return n })
    markDirty()
  }, [])

  const moveRow = useCallback((rowId, dir) => {
    setRows((rs) => {
      const i = rs.findIndex((r) => r.rowId === rowId)
      const j = i + dir
      if (i < 0 || j < 0 || j >= rs.length) return rs
      const copy = rs.slice()
      const [item] = copy.splice(i, 1)
      copy.splice(j, 0, item)
      return copy
    })
    markDirty()
  }, [])

  const toggleRow = useCallback((rowId) => {
    setSelected((prev) => {
      const n = new Set(prev)
      if (n.has(rowId)) n.delete(rowId)
      else n.add(rowId)
      return n
    })
  }, [])

  const similarRow = useCallback((row) => {
    // ننسخ إعدادات الفحص والعينة فقط — لا بيانات هوية ولا نتائج ولا أرقام قضايا
    addRows(1, {
      template: {
        sampleType: row.sampleType,
        regDate: row.regDate,
        authority: row.authority,
        over: { sampleType: true },
      },
    })
    toast('أُضيف صف مشابه — أدخل بيانات المفحوص الجديد', 'success')
  }, [addRows])

  // ── قيم الدفعة المشتركة ─────────────────────────────────────────────
  async function saveBatchField(key, value) {
    let extra = null
    // تغيير الجهة المحيلة يتبع ملف الفحص المعتمد لها — ما لم تكن لوحة المواد قد عُدّلت يدوياً
    if (key === 'authority') {
      const prev = profiles[authorityProfileKey(batch.authority)] || []
      const next = profiles[authorityProfileKey(value)] || []
      const current = batch.substanceCodes || []
      const untouched = current.length === 0 || (current.length === prev.length && current.every((c, i) => c === prev[i]))
      if (untouched && next.length) extra = { substanceCodes: next }
    }
    const patch = { [key]: value, ...(extra || {}) }
    setBatch((b) => ({ ...b, [key]: value, ...(extra || {}) }))
    setRows((rs) => rs.map((r) => (r.over?.[key] ? r : { ...r, [key]: value })))
    markDirty()
    try {
      await db.updateShared('intakeBatches', batch.id, patch, { groupId: s.groupId })
      if (extra) toast('حُدّثت لوحة المواد حسب ملف فحص الجهة — ويمكنك تعديلها يدوياً', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر حفظ الإعداد المشترك', 'error')
    }
  }

  async function saveBatchList(key, value) {
    setBatch((b) => ({ ...b, [key]: value }))
    try {
      await db.updateShared('intakeBatches', batch.id, { [key]: value }, { groupId: s.groupId })
    } catch (e) {
      toast(e?.say || 'تعذّر حفظ إعدادات الفحص', 'error')
    }
  }

  function applyDefaults(scope) {
    const keys = DEFAULT_FIELDS.filter((k) => fieldsForCategory(batch.category).some((f) => f.key === k))
    const values = Object.fromEntries(keys.map((k) => [k, batch[k] || '']))
    setRows((rs) => rs.map((r) => {
      if (scope === 'selected' && !selected.has(r.rowId)) return r
      const patch = {}
      keys.forEach((k) => { if (scope !== 'unmodified' || !r.over?.[k]) patch[k] = values[k] })
      const over = { ...(r.over || {}) }
      if (scope !== 'unmodified') keys.forEach((k) => delete over[k])
      return { ...r, ...patch, over }
    }))
    markDirty()
    toast(
      scope === 'all' ? 'طُبّقت الإعدادات على كل الصفوف' : scope === 'selected' ? 'طُبّقت الإعدادات على الصفوف المحددة' : 'طُبّقت الإعدادات على الصفوف غير المعدّلة',
      'success',
    )
  }

  function resetRows() {
    const ids = selected.size ? selected : new Set(rows.map((r) => r.rowId))
    setRows((rs) => rs.map((r) => {
      if (!ids.has(r.rowId)) return r
      const fresh = emptyRow(batch)
      return { ...fresh, rowId: r.rowId, dupOk: false }
    }))
    markDirty()
    toast('أُعيد ضبط الصفوف إلى القيم الافتراضية للدفعة', 'success')
  }

  function deleteSelected() {
    if (!selected.size) return
    setRows((rs) => rs.filter((r) => !selected.has(r.rowId)))
    setSelected(new Set())
    markDirty()
  }

  // صفوف تجريبية لاستعراض آلية العمل (لا تحتوي أي بيانات حقيقية)
  function fillDemo(count = 30) {
    const opts = cfg?.options?.sampleTypes || ['بول', 'دم']
    const list = Array.from({ length: count }, (_, i) => {
      const n = i + 1
      const r = emptyRow(batch)
      r.patientName = `مفحوص تجريبي ${n}`
      r.patientAge = String(20 + ((n * 7) % 40))
      r.gender = n % 2 ? 'male' : 'female'
      r.nationalId = `29${String(1000000 + n * 137).padStart(12, '0')}`
      if (batch.category === 'prosecution') {
        r.caseNo = `جنح تجريبية 2026/${1000 + n}`
        r.refNo = `إحالة تجريبية 2026/${500 + n}`
        r.refDate = batch.regDate || today()
      }
      if (n % 5 === 0) {
        r.sampleType = opts[1] || r.sampleType
        r.over = { sampleType: true }
      }
      return r
    })
    setRows((rs) => [...rs, ...list])
    markDirty()
    toast(`أُضيف ${count} صفاً تجريبياً — عدّلها أو احذفها قبل الحفظ`, 'success')
  }

  // ── تحليل الصفوف: التحقق والتكرار ──────────────────────────────────
  const required = useMemo(() => requiredForCategory(batch?.category || 'civilian', templates), [batch?.category, templates])
  const fields = useMemo(() => fieldsForCategory(batch?.category || 'civilian'), [batch?.category])

  const analysis = useMemo(() => {
    const map = new Map()
    for (const r of rows) {
      if (isBlankRow(r)) {
        map.set(r.rowId, { blank: true, missing: [], invalid: [], dups: [] })
        continue
      }
      const iss = rowIssues(r, { required, sampleTypes: cfg?.options?.sampleTypes, authorities: cfg?.options?.authorities })
      const dups = findDuplicates(r, caseIndex, rows)
      map.set(r.rowId, { blank: false, missing: iss.missing, invalid: iss.invalid, dups, ok: iss.ok })
    }
    return map
  }, [rows, required, caseIndex, cfg])

  const summary = useMemo(() => {
    let total = 0, valid = 0, missing = 0, invalid = 0, dups = 0, ready = 0
    for (const r of rows) {
      const a = analysis.get(r.rowId)
      if (!a || a.blank) continue
      total += 1
      const bad = a.missing.length > 0 || a.invalid.length > 0
      const dupBlocked = a.dups.length > 0 && !r.dupOk
      if (a.missing.length) missing += 1
      if (a.invalid.length) invalid += 1
      if (dupBlocked) dups += 1
      if (!bad) valid += 1
      if (!bad && !dupBlocked) ready += 1
    }
    return { total, valid, missing, invalid, dups, ready, blanks: rows.length - total }
  }, [rows, analysis])

  const eligibleRows = useMemo(
    () => rows.filter((r) => {
      const a = analysis.get(r.rowId)
      if (!a || a.blank) return false
      return !a.missing.length && !a.invalid.length && (a.dups.length === 0 || r.dupOk)
    }),
    [rows, analysis],
  )

  // ── لوحة المفاتيح: تنقّل بين الخلايا ────────────────────────────────
  const focusCell = useCallback((rowIndex, fieldKey) => {
    const el = cellRefs.current[`${rowIndex}:${fieldKey}`]
    if (el) { el.focus(); if (el.select) try { el.select() } catch { /* select غير مدعوم */ } }
  }, [])

  const registerRef = useCallback((rowIndex, fieldKey) => (el) => {
    const key = `${rowIndex}:${fieldKey}`
    if (el) cellRefs.current[key] = el
    else delete cellRefs.current[key]
  }, [])

  const onCellKeyDown = useCallback((e, rowIndex, fieldKey) => {
    const isDown = e.key === 'Enter' || (e.key === 'ArrowDown' && e.altKey)
    const isUp = (e.key === 'Enter' && e.shiftKey) || (e.key === 'ArrowUp' && e.altKey)
    if (isDown) {
      e.preventDefault()
      if (rowIndex === rowsRef.current.length - 1) {
        addRows(1, { defaults: batch || {} })
        setTimeout(() => focusCell(rowIndex + 1, fieldKey), 40)
      } else {
        focusCell(rowIndex + 1, fieldKey)
      }
    } else if (isUp) {
      e.preventDefault()
      focusCell(Math.max(0, rowIndex - 1), fieldKey)
    }
  }, [addRows, batch, focusCell])

  // ── الاستيراد ───────────────────────────────────────────────────────
  async function onPickFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setImporting(true)
    try {
      const data = await readSpreadsheet(file)
      if (!data?.rows?.length) {
        toast('الملف لا يحتوي على صفوف', 'error')
        return
      }
      setImportData({ columns: data.columns || Object.keys(data.rows[0] || {}), rows: data.rows, source: 'file' })
    } catch (err) {
      toast(err?.say || err?.message || 'تعذّر قراءة الملف — تأكد أنه Excel أو CSV', 'error')
    } finally {
      setImporting(false)
    }
  }

  function applyImport(mapping) {
    const defaults = {
      regDate: batch.regDate || today(),
      sampleType: batch.sampleType || '',
      authority: batch.authority || '',
      org: batch.org || '',
    }
    const fresh = rowsFromMapped(importData.rows, mapping, defaults, batch.category).filter((r) => !isBlankRow(r))
    if (!fresh.length) {
      toast('لم يُعثر على قيم قابلة للاستيراد — راجع ربط الأعمدة', 'error')
      return
    }
    setRows((rs) => [...rs, ...fresh])
    markDirty()
    setImportData(null)
    toast(`أُضيف ${fresh.length} صفاً للمراجعة قبل الحفظ`, 'success')
  }

  async function downloadTemplate() {
    try {
      const file = await buildTemplateFile(batch.category)
      await download.saveFile(file, `قالب-تسجيل-${CATEGORY_LABEL[batch.category] || 'حالات'}.xlsx`)
      toast('تم تنزيل القالب', 'success')
    } catch (e) {
      toast(e?.say || 'تعذّر إنشاء القالب', 'error')
    }
  }

  // ── الحفظ النهائي ───────────────────────────────────────────────────
  async function doCommit(targetRows, leftoverCount) {
    setConfirmCommit(null)
    setCommitting(true)
    setProgress({ done: 0, total: targetRows.length, created: 0, errors: 0 })
    try {
      const out = await commitBatchRows({
        batch,
        rows: targetRows,
        groupId: s.groupId,
        numbering: cfg.numbering,
        personName: s.personName,
        substances,
        panelCodes: batch.substanceCodes || [],
        testCodes: batch.testCodes || [],
        onProgress: setProgress,
      })
      const createdIds = new Set(out.created.map((c) => c.batchRowId))
      const nextRows = rowsRef.current.filter((r) => !createdIds.has(r.rowId))
      const committedCount = (Number(batch.committedCount) || 0) + out.created.length
      const status = nextRows.length ? 'draft' : 'committed'
      try {
        await db.updateShared(
          'intakeBatches',
          batch.id,
          { rows: nextRows, totalRows: nextRows.length, committedCount, status },
          { groupId: s.groupId },
        )
      } catch {
        /* الصفوف محفوظة بالفعل كقضايا — تحديث حالة الدفعة يمكن إعادته */
      }
      setRows(nextRows)
      setBatch((b) => ({ ...b, rows: nextRows, totalRows: nextRows.length, committedCount, status }))
      dirtyRef.current = false
      setSaveState('saved')
      setResult({ created: out.created, errors: out.errors, skipped: out.skipped, leftover: nextRows.length })
      // تحديث فهرس التكرار بالقضايا الجديدة
      const cases = await db.selectShared('labCases', {}, { limit: 1000, order: '-createdAt' }).catch(() => [])
      setCaseIndex(buildCaseIndex(cases || []))
    } catch (e) {
      toast(e?.say || 'توقف الحفظ — أعد المحاولة، الصفوف المسجّلة لن تتكرر', 'error')
    } finally {
      setCommitting(false)
      setProgress(null)
    }
  }

  function requestCommit() {
    if (!eligibleRows.length) {
      toast('لا توجد صفوف مكتملة وجاهزة للحفظ', 'error')
      return
    }
    const leftover = summary.total - eligibleRows.length
    if (leftover > 0) {
      setConfirmCommit({ count: eligibleRows.length, leftover })
    } else {
      doCommit(eligibleRows, 0)
    }
  }

  if (loading) return <Spinner />
  if (!batch) return null

  const authorities = cfg?.options?.authorities || ['مدني', 'نيابة', 'طوارئ']
  const sampleTypes = cfg?.options?.sampleTypes || ['بول', 'دم']
  const panelNames = (batch.substanceCodes || []).slice(0, 6).map((code) => substances.find((x) => x.code === code)?.nameAr || code)

  return (
    <div className="max-w-[1500px] mx-auto w-full px-3 md:px-6 py-4 md:py-6">
      {/* الترويسة */}
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="flex items-start gap-3 min-w-0">
          <button onClick={() => nav('/intake')} className="btn-ghost btn-sm shrink-0" aria-label="رجوع">
            <ArrowRight size={15} />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display font-semibold text-[18px] md:text-[22px] text-primary leading-tight" style={{ direction: 'ltr' }}>
                {batch.batchNo}
              </h1>
              <span className={`chip border ${CATEGORY_TONE[batch.category]}`}>{CATEGORY_LABEL[batch.category]}</span>
              {batch.label && <span className="text-[12.5px] text-slate-500 truncate">{batch.label}</span>}
            </div>
            <div className="text-[12px] text-slate-500 mt-0.5 flex items-center gap-3 flex-wrap">
              <span>{rows.length} صف في المحرر</span>
              <span>· {Number(batch.committedCount) || 0} قضية مسجّلة</span>
              <span className="flex items-center gap-1">
                {saveState === 'saving' ? <><Loader2 size={12} className="animate-spin" /> جارٍ الحفظ…</>
                  : saveState === 'dirty' ? <><AlertTriangle size={12} className="text-amber-500" /> تعديلات غير محفوظة</>
                  : saveState === 'error' ? <><ShieldAlert size={12} className="text-rose-500" /> فشل الحفظ</>
                  : <><CheckCircle2 size={12} className="text-emerald-500" /> محفوظة</>}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link to={`/intake/${batch.id}/monitor`} className="btn-ghost btn-sm">
            <Layers size={14} /> المتابعة
          </Link>
          <button className="btn-ghost btn-sm" onClick={() => persist()} disabled={!canEdit}>
            <Save size={14} /> حفظ المسودة
          </button>
          <button className="btn-teal btn-sm" onClick={requestCommit} disabled={!canEdit || committing || !summary.ready}>
            {committing ? <><Loader2 size={14} className="animate-spin" /> جارٍ التسجيل…</> : <><CheckCircle2 size={14} /> حفظ {summary.ready} قضية</>}
          </button>
        </div>
      </div>

      {progress && (
        <div className="card p-3 mb-3">
          <div className="flex items-center justify-between text-[12.5px] text-slate-600 mb-1.5">
            <span>جارٍ إنشاء القضايا… {progress.done} من {progress.total}</span>
            <span className="tabular-nums">{progress.created} مسجّلة {progress.errors ? `· ${progress.errors} خطأ` : ''}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full bg-secondary transition-all" style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }} />
          </div>
        </div>
      )}

      {/* إعدادات الدفعة المشتركة */}
      <div className="card p-3.5 md:p-4 mb-3">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Sliders size={16} className="text-secondary" />
            <h2 className="font-display font-semibold text-[14.5px] text-primary">الإعدادات المشتركة للدفعة</h2>
          </div>
          <div className="hidden md:flex items-center gap-1.5 text-[11.5px] text-slate-500">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-200 border border-amber-300" /> خلية ملوّنة = قيمة معدّلة يدوياً
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Field label={DEFAULT_LABEL.regDate}>
            <input type="date" className="inp py-2" value={batch.regDate || ''} onChange={(e) => saveBatchField('regDate', e.target.value)} disabled={!canEdit} />
          </Field>
          <Field label={DEFAULT_LABEL.sampleType}>
            <select className="inp py-2" value={batch.sampleType || ''} onChange={(e) => saveBatchField('sampleType', e.target.value)} disabled={!canEdit}>
              <option value="">— بدون —</option>
              {sampleTypes.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label={DEFAULT_LABEL.authority}>
            <select className="inp py-2" value={batch.authority || ''} onChange={(e) => saveBatchField('authority', e.target.value)} disabled={!canEdit}>
              <option value="">— بدون —</option>
              {authorities.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </Field>
          {batch.category === 'prosecution' ? (
            <Field label={DEFAULT_LABEL.org}>
              <input className="inp py-2" value={batch.org || ''} onChange={(e) => saveBatchField('org', e.target.value)} placeholder="نيابة / إدارة" disabled={!canEdit} />
            </Field>
          ) : (
            <Field label="عدد الصفوف">
              <div className="inp py-2 bg-slate-50 text-slate-600 tabular-nums">{rows.length}</div>
            </Field>
          )}
        </div>

        <div className="mt-3 grid lg:grid-cols-2 gap-3">
          <div>
            <span className="lbl">طرق الفحص المطبَّقة على كل قضية</span>
            <div className="flex flex-wrap gap-1.5">
              {TEST_CARDS.map((t) => {
                const on = (batch.testCodes || []).includes(t.code)
                return (
                  <button
                    key={t.code}
                    disabled={!canEdit}
                    onClick={() => saveBatchList('testCodes', on ? (batch.testCodes || []).filter((c) => c !== t.code) : [...(batch.testCodes || []), t.code])}
                    className={`rounded-lg border px-2.5 py-1 text-[12px] transition ${
                      on ? 'border-secondary bg-secondary/10 text-secondary font-medium' : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    {t.abbr}
                  </button>
                )
              })}
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between">
              <span className="lbl mb-0">لوحة المواد الافتراضية</span>
              <button className="text-[12px] text-secondary font-medium" onClick={() => setPickerOpen(true)} disabled={!canEdit}>
                تعديل
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {panelNames.length ? panelNames.map((n) => <span key={n} className="chip bg-secondary/10 text-secondary">{n}</span>) : (
                <span className="text-[12px] text-slate-400">لم تُختر مواد — تُضاف لكل قضية عند التسجيل</span>
              )}
              {(batch.substanceCodes || []).length > 6 && (
                <span className="chip bg-slate-100 text-slate-500">+{batch.substanceCodes.length - 6}</span>
              )}
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <span className="text-[12.5px] text-slate-500">تطبيق الإعدادات على:</span>
          <button className="btn-ghost btn-sm" onClick={() => applyDefaults('all')} disabled={!canEdit}>الجميع</button>
          <button className="btn-ghost btn-sm" onClick={() => applyDefaults('selected')} disabled={!canEdit || !selected.size}>
            المحدد ({selected.size})
          </button>
          <button className="btn-ghost btn-sm" onClick={() => applyDefaults('unmodified')} disabled={!canEdit}>غير المعدّلة</button>
          <button className="btn-ghost btn-sm" onClick={resetRows} disabled={!canEdit}>
            <X size={13} /> إعادة ضبط القيم الافتراضية
          </button>
        </div>
      </div>

      {/* شريط الأدوات والملخّص */}
      <div className="card p-3 md:p-3.5 mb-3">
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-ghost btn-sm" onClick={() => addRows(1, { defaults: batch })} disabled={!canEdit}>
            <Plus size={14} /> صف
          </button>
          <button className="btn-ghost btn-sm" onClick={() => addRows(10, { defaults: batch })} disabled={!canEdit}>+10 صفوف</button>
          <button className="btn-ghost btn-sm" onClick={() => fillDemo(30)} disabled={!canEdit}>+30 تجريبية</button>
          <span className="w-px h-5 bg-slate-200 mx-1" />
          <button className="btn-ghost btn-sm" onClick={() => fileRef.current?.click()} disabled={!canEdit || importing}>
            {importing ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} استيراد Excel / CSV
          </button>
          <button className="btn-ghost btn-sm" onClick={() => setPasteOpen(true)} disabled={!canEdit}>
            <ClipboardPaste size={14} /> لصق من الحافظة
          </button>
          <button className="btn-ghost btn-sm" onClick={downloadTemplate}>
            <Download size={14} /> تنزيل القالب
          </button>
          <span className="w-px h-5 bg-slate-200 mx-1" />
          <button className="btn-ghost btn-sm" onClick={() => setSelected(new Set(rows.map((r) => r.rowId)))} disabled={!rows.length}>تحديد الكل</button>
          <button className="btn-ghost btn-sm" onClick={() => setSelected(new Set())} disabled={!selected.size}>مسح التحديد</button>
          <button className="btn-ghost btn-sm text-rose-600" onClick={deleteSelected} disabled={!canEdit || !selected.size}>
            <Trash2 size={14} /> حذف المحدد
          </button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={onPickFile} />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 mt-2.5 text-[11.5px]">
          <span className="chip bg-slate-100 text-slate-600">{summary.total} صف</span>
          <span className="chip bg-emerald-50 text-emerald-700 border border-emerald-200">{summary.valid} صحيح</span>
          {summary.missing > 0 && <span className="chip bg-amber-50 text-amber-700 border border-amber-200">{summary.missing} ناقص بيانات</span>}
          {summary.invalid > 0 && <span className="chip bg-rose-50 text-rose-700 border border-rose-200">{summary.invalid} قيمة غير صالحة</span>}
          {summary.dups > 0 && <span className="chip bg-violet-50 text-violet-700 border border-violet-200">{summary.dups} تكرار محتمل</span>}
          <span className="chip bg-teal-50 text-teal-700 border border-teal-200">{summary.ready} جاهز للحفظ</span>
          <span className="hidden md:flex items-center gap-1 text-slate-400 ms-auto">
            <Keyboard size={13} /> Enter: الصف التالي · Tab: الخلية التالية · Alt+↑/↓: تنقّل
          </span>
        </div>
      </div>

      {/* الجدول */}
      <div className="card overflow-hidden">
        <div className="overflow-auto max-h-[calc(100dvh-21rem)] md:max-h-[calc(100dvh-19rem)]">
          <table className="w-full border-separate border-spacing-0" style={{ minWidth: 1000 }}>
            <thead className="sticky top-0 z-10">
              <tr>
                <th className="th sticky top-0 z-10 bg-slate-50 w-10 text-center">
                  <input
                    type="checkbox"
                    className="accent-[rgb(var(--color-secondary))]"
                    checked={rows.length > 0 && selected.size === rows.length}
                    onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.rowId)) : new Set())}
                  />
                </th>
                <th className="th sticky top-0 z-10 bg-slate-50 w-8 text-center">#</th>
                {fields.map((f) => (
                  <th key={f.key} className="th sticky top-0 z-10 bg-slate-50" style={{ minWidth: f.width }}>
                    {f.label}
                    {required.includes(f.key) && <span className="text-rose-500 ms-0.5">*</span>}
                  </th>
                ))}
                <th className="th sticky top-0 z-10 bg-slate-50 w-24 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {!rows.length && (
                <tr>
                  <td colSpan={fields.length + 3} className="px-4 py-12 text-center">
                    <p className="font-display font-semibold text-slate-700">لا توجد صفوف في هذه الدفعة</p>
                    <p className="text-[13px] text-slate-500 mt-1">
                      أضف صفوفاً يدوياً، أو الصق من Excel، أو استورد ملفاً — القيم الافتراضية أعلاه تُطبَّق تلقائياً.
                    </p>
                    <div className="flex justify-center gap-2 mt-3">
                      <button className="btn-teal btn-sm" onClick={() => addRows(10, { defaults: batch })}><Plus size={14} /> إضافة 10 صفوف</button>
                      <button className="btn-ghost btn-sm" onClick={() => setPasteOpen(true)}><ClipboardPaste size={14} /> لصق من الحافظة</button>
                    </div>
                  </td>
                </tr>
              )}
              {rows.map((row, index) => {
                const a = analysis.get(row.rowId) || { blank: true, missing: [], invalid: [], dups: [] }
                return (
                  <GridRow
                    key={row.rowId}
                    row={row}
                    index={index}
                    fields={fields}
                    required={required}
                    authorities={authorities}
                    sampleTypes={sampleTypes}
                    checked={selected.has(row.rowId)}
                    disabled={!canEdit}
                    missingCount={a.missing.length}
                    invalidCount={a.invalid.length}
                    dupCount={a.dups.length}
                    dupOk={!!row.dupOk}
                    onPatch={patchRow}
                    onToggle={toggleRow}
                    onMove={moveRow}
                    onSimilar={similarRow}
                    onRemove={removeRow}
                    onShowIssues={setDupRowId}
                    registerRef={registerRef}
                    onKeyDown={onCellKeyDown}
                  />
                )
              })}
            </tbody>
          </table>
        </div>
        {rows.length > 0 && (
          <div className="flex items-center justify-between px-3 py-2.5 border-t border-slate-100 bg-slate-50/60">
            <button className="btn-ghost btn-sm" onClick={() => addRows(10, { defaults: batch })} disabled={!canEdit}>
              <Plus size={14} /> إضافة 10 صفوف
            </button>
            <span className="text-[12px] text-slate-500">{rows.length} صف · {summary.ready} جاهز للحفظ</span>
          </div>
        )}
      </div>

      {/* لصق من الحافظة */}
      <PasteModal
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        onParsed={(parsed) => {
          setPasteOpen(false)
          setImportData({ ...parsed, source: 'paste' })
        }}
      />

      {/* معالج ربط الأعمدة */}
      {importData && (
        <ImportWizard
          open={!!importData}
          data={importData}
          category={batch.category}
          onClose={() => setImportData(null)}
          onApply={applyImport}
        />
      )}

      {/* لوحة المواد */}
      <SubstancePicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        substances={substances}
        selected={batch.substanceCodes || []}
        onSave={(codes) => saveBatchList('substanceCodes', codes)}
        title="لوحة مواد الدفعة"
      />

      {/* تفاصيل مشاكل الصف / التكرار */}
      <RowIssuesModal
        open={!!dupRowId}
        rowId={dupRowId}
        rows={rows}
        analysis={analysis}
        onClose={() => setDupRowId(null)}
        onConfirmNew={(rowId) => {
          setRows((rs) => rs.map((r) => (r.rowId === rowId ? { ...r, dupOk: true } : r)))
          markDirty()
          toast('تم تأكيد أن الصف قضية جديدة', 'success')
        }}
        onRemove={(rowId) => { removeRow(rowId); setDupRowId(null) }}
      />

      {/* تأكيد الحفظ الجزئي */}
      <DangerConfirm
        open={!!confirmCommit}
        onClose={() => setConfirmCommit(null)}
        onConfirm={() => doCommit(eligibleRows, confirmCommit?.leftover || 0)}
        title="حفظ القضايا الجاهزة"
        confirmLabel={`حفظ ${confirmCommit?.count || 0} قضية`}
        body={`سيتم حفظ ${confirmCommit?.count || 0} قضية مكتملة بأرقام تقارير متسلسلة، وتبقى ${confirmCommit?.leftover || 0} صفاً في الدفعة لاستكمال البيانات الناقصة. لا تُحذف الصفوف غير المكتملة.`}
      />

      {/* نتيجة الحفظ */}
      <Modal
        open={!!result}
        onClose={() => setResult(null)}
        title="نتيجة حفظ الدفعة"
        size="md"
        footer={<button className="btn-teal" onClick={() => setResult(null)}>تم</button>}
      >
        {result && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3">
                <div className="font-display font-semibold text-[22px] text-emerald-700 tabular-nums">{result.created.length}</div>
                <div className="text-[11.5px] text-emerald-700">قضية مسجّلة</div>
              </div>
              <div className="rounded-xl bg-amber-50 border border-amber-100 p-3">
                <div className="font-display font-semibold text-[22px] text-amber-700 tabular-nums">{result.leftover}</div>
                <div className="text-[11.5px] text-amber-700">صف بحاجة لاستكمال</div>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <div className="font-display font-semibold text-[22px] text-slate-700 tabular-nums">{result.errors.length}</div>
                <div className="text-[11.5px] text-slate-600">خطأ</div>
              </div>
            </div>
            {result.created.length > 0 && (
              <div>
                <div className="text-[12.5px] font-medium text-slate-600 mb-1.5">أرقام التقارير المخصّصة</div>
                <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                  {result.created.map((c) => (
                    <div key={c.id} className="flex items-center justify-between px-3 py-1.5 text-[12.5px]">
                      <span className="text-slate-700 truncate">{c.patientName}</span>
                      <Link to={`/case/${c.id}`} className="text-secondary font-medium tabular-nums" style={{ direction: 'ltr' }}>
                        {c.reportNo}
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {result.errors.length > 0 && (
              <div className="rounded-xl bg-rose-50 border border-rose-100 p-3 text-[12.5px] text-rose-800 space-y-1">
                {result.errors.map((e, i) => <div key={i}>• {e.name || 'صف'}: {e.message}</div>)}
              </div>
            )}
            <div className="flex gap-2">
              <Link to={`/intake/${batch.id}/monitor`} className="btn-ghost flex-1">
                <Layers size={15} /> متابعة الدفعة
              </Link>
              <Link to="/cases" className="btn-ghost flex-1">
                <Search size={15} /> الأرشيف
              </Link>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

// ── صف الجدول (memoized لسرعة الإدخال) ─────────────────────────────────
const GridRow = React.memo(function GridRow({
  row, index, fields, required, authorities, sampleTypes, checked, disabled,
  missingCount, invalidCount, dupCount, dupOk,
  onPatch, onToggle, onMove, onSimilar, onRemove, onShowIssues, registerRef, onKeyDown,
}) {
  const hasIssues = missingCount || invalidCount
  return (
    <tr className={`group ${checked ? 'bg-secondary/[0.04]' : 'hover:bg-slate-50/60'}`}>
      <td className="td text-center w-10">
        <input
          type="checkbox"
          className="accent-[rgb(var(--color-secondary))]"
          checked={checked}
          onChange={() => onToggle(row.rowId)}
        />
      </td>
      <td className="td text-center text-slate-400 text-[11.5px] tabular-nums">{index + 1}</td>
      {fields.map((f) => (
        <td key={f.key} className="p-0 border-t border-slate-100">
          <Cell
            field={f}
            row={row}
            index={index}
            disabled={disabled}
            required={required.includes(f.key)}
            authorities={authorities}
            sampleTypes={sampleTypes}
            onPatch={onPatch}
            registerRef={registerRef}
            onKeyDown={onKeyDown}
          />
        </td>
      ))}
      <td className="td">
        <div className="flex items-center justify-center gap-0.5">
          {(hasIssues > 0 || (dupCount > 0)) && (
            <button
              onClick={() => onShowIssues(row.rowId)}
              className={`p-1 rounded ${dupCount && !dupOk ? 'text-violet-600' : 'text-amber-600'}`}
              title={`${missingCount ? `${missingCount} حقل ناقص · ` : ''}${invalidCount ? `${invalidCount} قيمة غير صالحة · ` : ''}${dupCount ? `${dupCount} تكرار محتمل` : ''}`}
            >
              <AlertTriangle size={14} />
            </button>
          )}
          <button onClick={() => onMove(row.rowId, -1)} className="p-1 rounded text-slate-400 hover:bg-slate-100" title="أعلى">
            <ArrowUp size={13} />
          </button>
          <button onClick={() => onMove(row.rowId, 1)} className="p-1 rounded text-slate-400 hover:bg-slate-100" title="أسفل">
            <ArrowDown size={13} />
          </button>
          <button onClick={() => onSimilar(row)} className="p-1 rounded text-slate-400 hover:bg-slate-100" title="تسجيل قضية مشابهة">
            <Copy size={13} />
          </button>
          <button onClick={() => onRemove(row.rowId)} disabled={disabled} className="p-1 rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="حذف">
            <Trash2 size={13} />
          </button>
        </div>
      </td>
    </tr>
  )
})

function Cell({ field, row, index, disabled, required, authorities, sampleTypes, onPatch, registerRef, onKeyDown }) {
  const value = row[field.key] || ''
  const overridden = !!row.over?.[field.key]
  const missing = required && !String(value).trim()
  const base = `w-full bg-transparent px-2.5 py-2 text-[13px] outline-none border-0 focus:ring-2 focus:ring-secondary/30 focus:bg-white ${
    overridden ? 'bg-amber-50/60' : ''
  } ${missing ? 'bg-rose-50/60' : ''} ${field.ltr ? 'tabular-nums' : ''}`

  const common = {
    ref: registerRef(index, field.key),
    disabled,
    className: base,
    onKeyDown: (e) => onKeyDown(e, index, field.key),
    style: field.ltr ? { direction: 'ltr', textAlign: 'right' } : undefined,
  }

  if (field.type === 'select' && field.key === 'gender') {
    return (
      <select {...common} value={value} onChange={(e) => onPatch(row.rowId, field.key, e.target.value)}>
        <option value="">—</option>
        <option value="male">ذكر</option>
        <option value="female">أنثى</option>
      </select>
    )
  }
  if (field.type === 'select') {
    const options = field.key === 'sampleType' ? sampleTypes : field.key === 'authority' ? authorities : []
    const extra = value && !options.includes(value) ? [value] : []
    return (
      <select {...common} value={value} onChange={(e) => onPatch(row.rowId, field.key, e.target.value)}>
        <option value="">—</option>
        {[...extra, ...options].map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    )
  }
  if (field.type === 'date') {
    return <input {...common} type="date" value={value} onChange={(e) => onPatch(row.rowId, field.key, e.target.value)} />
  }
  return (
    <input
      {...common}
      value={value}
      inputMode={field.type === 'number' ? 'numeric' : undefined}
      placeholder={field.key === 'patientName' ? 'الاسم الكامل' : ''}
      onChange={(e) => onPatch(row.rowId, field.key, e.target.value)}
    />
  )
}

// ── لصق من الحافظة ─────────────────────────────────────────────────────
function PasteModal({ open, onClose, onParsed }) {
  const [text, setText] = useState('')
  useEffect(() => { if (open) setText('') }, [open])
  const preview = useMemo(() => (text.trim() ? parsePastedText(text) : null), [text])
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="لصق صفوف من Excel أو جدول"
      subtitle="انسخ الأعمدة من Excel ثم الصقها هنا — تُكتشف الترويسة تلقائياً"
      size="lg"
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>إلغاء</button>
          <button
            className="btn-teal"
            disabled={!preview?.rows?.length}
            onClick={() => onParsed(preview)}
          >
            متابعة ({preview?.rows?.length || 0} صف)
          </button>
        </>
      }
    >
      <textarea
        className="inp h-48 font-mono text-[12.5px]"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={'الاسم الكامل\tالعمر\tالجنس\tالرقم القومي\nاسم تجريبي\t30\tذكر\t29001011234567'}
        style={{ direction: 'ltr', textAlign: 'left' }}
      />
      {preview && (
        <div className="mt-3 text-[12.5px] text-slate-600">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="chip bg-slate-100 text-slate-600">{preview.rows.length} صف</span>
            <span className="chip bg-slate-100 text-slate-600">{preview.columns.length} عمود</span>
            {preview.hasHeader && <span className="chip bg-emerald-50 text-emerald-700 border border-emerald-200">ترويسة مكتشفة</span>}
          </div>
          <div className="text-[11.5px] text-slate-500">ستُعرض شاشة ربط الأعمدة قبل الإضافة.</div>
        </div>
      )}
    </Modal>
  )
}

// ── معالج ربط الأعمدة والاستيراد ───────────────────────────────────────
function ImportWizard({ open, data, category, onClose, onApply }) {
  const fields = useMemo(() => fieldsForCategory(category), [category])
  const [mapping, setMapping] = useState(() => autoMap(data.columns))
  const [onlyMapped, setOnlyMapped] = useState(false)

  useEffect(() => { setMapping(autoMap(data.columns)) }, [data])

  const preview = useMemo(() => {
    const sample = data.rows.slice(0, 5)
    return sample.map((rec) => {
      const out = {}
      for (const f of fields) {
        const col = mapping[f.key]
        out[f.key] = col ? String(rec[col] ?? '').trim() : ''
      }
      return out
    })
  }, [data, mapping, fields])

  const mappedCount = Object.values(mapping).filter(Boolean).length

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`ربط الأعمدة — ${data.source === 'file' ? 'ملف مستورد' : 'نص ملصوق'}`}
      subtitle={`${data.rows.length} صف · ${data.columns.length} عمود · ${mappedCount} عمود مرتبط`}
      size="xl"
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>إلغاء</button>
          <button className="btn-teal" onClick={() => onApply(mapping)} disabled={!mappedCount}>
            <Plus size={15} /> إضافة {data.rows.length} صف للمراجعة
          </button>
        </>
      }
    >
      <div className="grid md:grid-cols-2 gap-2.5 mb-4">
        {fields.map((f) => (
          <div key={f.key} className="flex items-center gap-2">
            <span className="text-[12.5px] text-slate-600 w-32 shrink-0 truncate">{f.label}</span>
            <select
              className="inp py-1.5 text-[12.5px]"
              value={mapping[f.key] || ''}
              onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value || undefined }))}
            >
              <option value="">— غير مرتبط —</option>
              {data.columns.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[12.5px] font-medium text-slate-600">معاينة أول {preview.length} صف</span>
        <label className="flex items-center gap-1.5 text-[11.5px] text-slate-500">
          <input type="checkbox" checked={onlyMapped} onChange={(e) => setOnlyMapped(e.target.checked)} />
          إظهار الأعمدة المرتبطة فقط
        </label>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full">
          <thead>
            <tr>
              {fields.filter((f) => !onlyMapped || mapping[f.key]).map((f) => <th key={f.key} className="th">{f.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {preview.map((p, i) => (
              <tr key={i}>
                {fields.filter((f) => !onlyMapped || mapping[f.key]).map((f) => (
                  <td key={f.key} className="td text-[12px] whitespace-nowrap">{p[f.key] || <span className="text-slate-300">—</span>}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-start gap-2 text-[11.5px] text-slate-500 bg-slate-50 border border-slate-100 rounded-xl p-2.5 leading-relaxed">
        <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-500" />
        <span>لا تُحفظ القيم مباشرة: تُضاف الصفوف إلى الجدول لمراجعتها، وتُفحص الحقول الناقصة والتكرار قبل الحفظ النهائي.</span>
      </div>
    </Modal>
  )
}

// ── تفاصيل مشاكل الصف والتكرار ─────────────────────────────────────────
function RowIssuesModal({ open, rowId, rows, analysis, onClose, onConfirmNew, onRemove }) {
  const row = rows.find((r) => r.rowId === rowId)
  const a = rowId ? analysis.get(rowId) : null
  if (!open || !row) return null
  const dups = a?.dups || []
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`مراجعة الصف — ${row.patientName || 'بدون اسم'}`}
      size="md"
      footer={<button className="btn-ghost" onClick={onClose}>إغلاق</button>}
    >
      <div className="space-y-3">
        {a?.missing?.length > 0 && (
          <div className="rounded-xl bg-amber-50 border border-amber-100 p-3">
            <div className="text-[12.5px] font-medium text-amber-800 mb-1">حقول إلزامية ناقصة</div>
            <div className="text-[12.5px] text-amber-800">{a.missing.join('، ')}</div>
          </div>
        )}
        {a?.invalid?.length > 0 && (
          <div className="rounded-xl bg-rose-50 border border-rose-100 p-3">
            <div className="text-[12.5px] font-medium text-rose-800 mb-1">قيم غير صالحة</div>
            <ul className="text-[12.5px] text-rose-800 space-y-0.5">
              {a.invalid.map((m, i) => <li key={i}>• {m}</li>)}
            </ul>
          </div>
        )}
        {dups.length > 0 && (
          <div className="rounded-xl bg-violet-50 border border-violet-100 p-3">
            <div className="text-[12.5px] font-medium text-violet-800 mb-1.5">
              تكرار محتمل ({dups.length}) — لا يُدمج أي سجل تلقائياً
            </div>
            <div className="space-y-1.5">
              {dups.map((d, i) => (
                <div key={i} className="flex items-center justify-between gap-2 text-[12.5px]">
                  <span className="text-violet-900">
                    {d.reason}
                    {d.caseRow ? ` — ${d.caseRow.patientName} · ${d.caseRow.reportNo}` : ` — صف ${d.name || 'داخل الدفعة'}`}
                  </span>
                  {d.caseRow && (
                    <Link to={`/case/${d.caseRow.id}`} className="flex items-center gap-1 text-secondary font-medium shrink-0">
                      <Eye size={13} /> عرض
                    </Link>
                  )}
                </div>
              ))}
            </div>
            {!row.dupOk ? (
              <div className="flex gap-2 mt-2.5">
                <button className="btn-ghost btn-sm" onClick={() => onConfirmNew(row.rowId)}>
                  <CheckCircle2 size={13} /> تأكيد: قضية جديدة
                </button>
                <button className="btn-ghost btn-sm text-rose-600" onClick={() => onRemove(row.rowId)}>
                  <Trash2 size={13} /> حذف الصف
                </button>
              </div>
            ) : (
              <div className="text-[12px] text-violet-700 mt-2 flex items-center gap-1">
                <CheckCircle2 size={13} /> تم تأكيد أن الصف قضية مستقلة
              </div>
            )}
          </div>
        )}
        {!a?.missing?.length && !a?.invalid?.length && !dups.length && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3 text-[12.5px] text-emerald-800 flex items-center gap-2">
            <CheckCircle2 size={15} /> الصف مكتمل وجاهز للحفظ
          </div>
        )}
      </div>
    </Modal>
  )
}
