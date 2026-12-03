import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

// ── Keep the browser chrome colour in sync with the app background ─────────
;(() => {
  function sync() {
    try {
      const style = getComputedStyle(document.documentElement)
      let raw = style.getPropertyValue('--color-bg').trim()
      if (!raw) raw = style.getPropertyValue('--color-primary').trim()
      if (!raw) return
      const rgb = raw.split(/\s+/).map(Number)
      if (rgb.length === 3 && rgb.every((n) => !isNaN(n))) {
        const hex = '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('')
        const meta = document.querySelector('meta[name="theme-color"]')
        if (meta) meta.setAttribute('content', hex)
      }
    } catch { /* cosmetic */ }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(sync))
  } else {
    requestAnimationFrame(sync)
  }
})()

// ── iOS keyboard fix: keep #root inside the visible viewport ───────────────
;(() => {
  const vv = window.visualViewport
  const root = document.getElementById('root')
  if (!vv || !root) return
  const doc = document.documentElement
  const sync = () => {
    const kbH = Math.max(0, Math.round(window.innerHeight - vv.height))
    doc.style.setProperty('--keyboard-height', kbH + 'px')
    doc.style.setProperty('--visual-height', vv.height + 'px')
    if (vv.offsetTop === 0 && vv.height >= window.innerHeight - 1) root.style.height = ''
    else root.style.height = vv.height + 'px'
  }
  vv.addEventListener('resize', sync)
  vv.addEventListener('scroll', sync)
  const pin = () => {
    if (window.scrollY !== 0) window.scrollTo(0, 0)
    if (document.documentElement.scrollTop !== 0) document.documentElement.scrollTop = 0
    if (document.body.scrollTop !== 0) document.body.scrollTop = 0
  }
  window.addEventListener('scroll', pin, { passive: false })
  document.addEventListener('touchend', (e) => {
    const el = e.target
    if (!el || !el.tagName) return
    const dominated = el.tagName === 'TEXTAREA' ||
      (el.tagName === 'INPUT' && /^(text|search|url|email|password|number|tel)$/.test(el.type))
    if (!dominated || document.activeElement === el) return
    e.preventDefault()
    el.focus({ preventScroll: true })
  }, false)
  sync()
})()

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error, info) {
    // Keep the console useful during the conference if something slips through.
    console.error('[kashef] UI error', error, info)
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div dir="rtl" style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, background: '#F6F8FA', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ maxWidth: 440, background: '#fff', borderRadius: 18, padding: 24, boxShadow: '0 20px 50px -30px rgba(15,23,42,.45)', textAlign: 'center' }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: '#0B192C' }}>حدث خطأ غير متوقع</div>
          <p style={{ fontSize: 13, color: '#64748b', lineHeight: 1.8, marginTop: 8 }}>
            بياناتك محفوظة على هذا الجهاز. أعد تحميل الصفحة للمتابعة.
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{ marginTop: 16, width: '100%', border: 0, borderRadius: 12, background: '#0B192C', color: '#fff', padding: '11px 16px', fontSize: 13.5, fontWeight: 600, cursor: 'pointer' }}
          >
            إعادة التحميل
          </button>
        </div>
      </div>
    )
  }
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
)

// ── Offline service worker (production build only) ─────────────────────────
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* offline caching is best-effort */ })
  })
}

// Warm the lazily-loaded team manager chunk so it also opens offline.
if (import.meta.env.PROD) {
  const warm = () => import('./components/TeamAdmin.jsx').catch(() => {})
  if ('requestIdleCallback' in window) window.requestIdleCallback(warm, { timeout: 4000 })
  else window.setTimeout(warm, 2500)
}
