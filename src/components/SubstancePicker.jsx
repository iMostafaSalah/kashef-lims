import React, { useMemo, useState } from 'react'
import { Search, CheckCheck, X, FlaskConical } from 'lucide-react'
import { Modal } from './ui'

// منتقي المواد المرجعية — يُستخدم لاختيار لوحة المواد الافتراضية للدفعة
export default function SubstancePicker({ open, onClose, substances = [], selected = [], onSave, title = 'لوحة المواد الافتراضية' }) {
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState(() => new Set(selected))

  React.useEffect(() => {
    if (open) {
      setPicked(new Set(selected))
      setQ('')
    }
  }, [open, selected])

  const groups = useMemo(() => {
    const term = q.trim().toLowerCase()
    const map = new Map()
    for (const s of substances) {
      if (term && !`${s.nameAr} ${s.nameEn} ${s.group}`.toLowerCase().includes(term)) continue
      const arr = map.get(s.group) || []
      arr.push(s)
      map.set(s.group, arr)
    }
    return [...map.entries()]
  }, [substances, q])

  const total = substances.length

  const toggle = (code) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(code)) next.delete(code)
      else next.add(code)
      return next
    })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle={`${picked.size} مادة مختارة من ${total}`}
      size="lg"
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>إلغاء</button>
          <button className="btn-teal" onClick={() => { onSave([...picked]); onClose() }}>
            <CheckCheck size={16} /> اعتماد الاختيار
          </button>
        </>
      }
    >
      <div className="flex flex-col md:flex-row gap-2 mb-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="inp pr-9 py-2 text-[14px]" value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث بالاسم العربي أو العلمي…" />
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost btn-sm" onClick={() => setPicked(new Set(substances.map((s) => s.code)))}>الكل</button>
          <button className="btn-ghost btn-sm" onClick={() => setPicked(new Set())}>
            <X size={13} /> مسح
          </button>
        </div>
      </div>

      <div className="space-y-3 max-h-[52vh] overflow-y-auto pl-1">
        {!groups.length && <p className="text-[13px] text-slate-500 py-6 text-center">لا توجد مواد مطابقة</p>}
        {groups.map(([group, items]) => (
          <div key={group}>
            <div className="flex items-center gap-2 mb-1.5 sticky top-0 bg-white/95 backdrop-blur py-1">
              <FlaskConical size={13} className="text-secondary" />
              <span className="text-[12.5px] font-semibold text-primary">{group}</span>
              <span className="text-[11px] text-slate-400">({items.length})</span>
              <button
                className="text-[11px] text-secondary ms-auto hover:underline"
                onClick={() =>
                  setPicked((prev) => {
                    const next = new Set(prev)
                    const all = items.every((i) => next.has(i.code))
                    items.forEach((i) => (all ? next.delete(i.code) : next.add(i.code)))
                    return next
                  })
                }
              >
                تبديل المجموعة
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-1">
              {items.map((s) => {
                const on = picked.has(s.code)
                return (
                  <button
                    key={s.code}
                    onClick={() => toggle(s.code)}
                    className={`text-start rounded-lg border px-2.5 py-1.5 transition ${
                      on ? 'border-secondary bg-secondary/5' : 'border-transparent hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`w-4 h-4 rounded border grid place-items-center shrink-0 ${on ? 'bg-secondary border-secondary text-white' : 'border-slate-300'}`}>
                        {on && <CheckCheck size={11} />}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[12.5px] text-slate-800 truncate">{s.nameAr}</div>
                        <div className="text-[11px] text-slate-400 truncate" style={{ direction: 'ltr', textAlign: 'right' }}>{s.nameEn}</div>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  )
}
