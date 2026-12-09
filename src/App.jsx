import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { HashRouter, Routes, Route, NavLink, useLocation, Navigate } from 'react-router-dom'
import {
  LayoutDashboard, FilePlus2, FolderSearch, BarChart3, Settings as SettingsIcon,
  ShieldCheck, LogOut, FlaskConical, UserCog, Table2, ClipboardCheck, Wallet, Microscope,
  PackageCheck, Boxes, MoreHorizontal, X, ArrowLeft, QrCode,
} from 'lucide-react'
import { auth } from './lib/auth'
import { team } from './lib/team'
import { SessionProvider, useSession } from './hooks/useSession'
import { ROLES, ROLE_LABEL, APP_NAME, APP_SUB, APP_TAGLINE, LOGO_URL } from './constants'
import TeamLogin from './components/TeamLogin'
import QuickScanModal from './components/QuickScanModal'
import { Toaster, toast } from './components/ui'
import { loadConfig } from './data'

import Dashboard from './pages/Dashboard'
import NewCase from './pages/NewCase'
import Intake from './pages/Intake'
import IntakeBatch from './pages/IntakeBatch'
import IntakeMonitor from './pages/IntakeMonitor'
import Cases from './pages/Cases'
import BulkResults from './pages/BulkResults'
import CaseDetail from './pages/CaseDetail'
import ReportPreview from './pages/ReportPreview'
import Statistics from './pages/Statistics'
import SettingsPage from './pages/Settings'
import AuditLog from './pages/AuditLog'
import Payments from './pages/Payments'
import InventoryPage from './pages/Inventory'
import Tlc from './pages/Tlc'
import Tracking from './pages/Tracking'

if (typeof document !== 'undefined') {
  document.documentElement.lang = 'ar'
  document.documentElement.dir = 'rtl'
  document.title = `${APP_NAME} — ${APP_SUB}`
}

// مجموعات التنقل — تُعرض في الشريط الجانبي، ويظهر منها خمسة في شريط الجوال
const NAV_GROUPS = [
  {
    title: 'العمل اليومي',
    items: [
      { to: '/', label: 'الرئيسية', icon: LayoutDashboard, end: true, mobile: true },
      { to: '/cases', label: 'الأرشيف', icon: FolderSearch, mobile: true },
      { to: '/results', label: 'إدخال النتائج', short: 'النتائج', icon: ClipboardCheck, mobile: true, write: true },
      { to: '/intake', label: 'تسجيل جماعي', short: 'جماعي', icon: Table2, mobile: true },
      { to: '/new', label: 'قضية جديدة', icon: FilePlus2, write: true },
      { to: '/tracking', label: 'متابعة القضايا', icon: PackageCheck },
    ],
  },
  {
    title: 'المختبر',
    items: [
      { to: '/tlc', label: 'تحليل صور TLC', icon: Microscope },
      { to: '/inventory', label: 'المخزون والجرد', icon: Boxes },
      { to: '/payments', label: 'الحسابات والمدفوعات', icon: Wallet, payments: true },
    ],
  },
  {
    title: 'الإدارة',
    items: [
      { to: '/stats', label: 'الإحصائيات', icon: BarChart3 },
      { to: '/settings', label: 'الإعدادات', icon: SettingsIcon, admin: true },
      { to: '/audit', label: 'سجل التدقيق', icon: ShieldCheck, admin: true },
    ],
  },
]

function ScrollReset({ scrollRef }) {
  const { pathname } = useLocation()
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }, [pathname, scrollRef])
  return null
}

// شعار «كَاشِف» يُعرض على خلفية بيضاء ليظهر فوق الشريط الكحلي الفاتح
function Brand({ size = 44, radius = 14 }) {
  const [broken, setBroken] = useState(false)
  return (
    <div
      className="relative grid place-items-center bg-white shrink-0 overflow-hidden ring-1 ring-black/5"
      style={{ width: size, height: size, borderRadius: radius }}
    >
      {broken ? (
        <FlaskConical size={size * 0.46} style={{ color: '#0f2d4e' }} />
      ) : (
        <img
          src={LOGO_URL}
          alt="شعار كَاشِف"
          width={size}
          height={size}
          style={{ width: size * 0.94, height: size * 0.94, objectFit: 'contain' }}
          onError={() => setBroken(true)}
        />
      )}
    </div>
  )
}

function Splash() {
  return (
    <div className="h-full grid place-items-center bg-[rgb(var(--color-bg))]">
      <div className="flex flex-col items-center gap-3">
        <Brand size={58} radius={18} />
        <div className="text-center">
          <div className="font-display font-semibold text-primary">{APP_NAME}</div>
          <div className="text-[11.5px] text-slate-500">{APP_SUB}</div>
          <div className="text-[11px] text-gold mt-0.5">{APP_TAGLINE}</div>
        </div>
        <div className="w-5 h-5 rounded-full border-2 border-primary/20 border-t-primary animate-spin" />
      </div>
    </div>
  )
}

function SignInGate() {
  return (
    <TeamLogin
      fullScreen
      appName={APP_NAME}
      bgClassName="bg-[rgb(var(--color-bg))]"
      brand={
        <div className="flex flex-col items-center gap-2.5">
          <Brand size={64} radius={20} />
          <div className="text-center">
            <div className="font-display font-semibold text-primary text-[19px]">{APP_NAME}</div>
            <div className="text-[12.5px] text-slate-500">{APP_SUB}</div>
            <div className="text-[11.5px] text-gold mt-0.5">{APP_TAGLINE}</div>
          </div>
        </div>
      }
      labels={{
        title: 'تسجيل الدخول',
        subtitle: 'أدخل بيانات حسابك للوصول إلى نظام المعمل',
        username: 'اسم المستخدم',
        usernamePlaceholder: 'اسم المستخدم',
        password: 'كلمة المرور',
        passwordPlaceholder: 'كلمة المرور',
        submit: 'دخول',
        busy: 'جارٍ الدخول…',
        owner: 'مالك التطبيق',
        ownerButton: 'الدخول كمالك',
        ownerHint: 'لصاحب النظام / مدير المعمل',
      }}
      onSignedIn={() => { window.location.hash = '#/' }}
    />
  )
}

function NoAccess() {
  return (
    <div className="h-full overflow-y-auto bg-[rgb(var(--color-bg))] flex items-center justify-center p-6">
      <div className="card max-w-md w-full p-6 text-center">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 grid place-items-center mx-auto mb-4">
          <UserCog size={26} />
        </div>
        <h2 className="font-display font-semibold text-[17px] text-primary">لا يوجد دور مُسنَد لحسابك</h2>
        <p className="text-[13.5px] text-slate-600 leading-relaxed mt-2">
          تم تسجيل دخولك بنجاح، لكن حسابك غير مرتبط بفريق المعمل أو لم يُسنَد إليه دور بعد.
          يرجى من مدير النظام إضافتك إلى الفريق وتحديد دورك (مدخل بيانات / كيميائي مراجع).
        </p>
        <button className="btn-ghost mt-5 w-full" onClick={() => auth.signOut()}>
          <LogOut size={16} /> تسجيل الخروج
        </button>
      </div>
    </div>
  )
}

function RequireRole({ allow, reason, children }) {
  const s = useSession()
  if (!s.ready) return <Splash />
  if (!allow(s)) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm p-6 text-center">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 grid place-items-center mx-auto mb-3">
            <ShieldCheck size={24} />
          </div>
          <h2 className="font-display font-semibold text-[17px] text-[#0B192C]">غير مصرح بالوصول</h2>
          <p className="text-[13px] text-slate-600 mt-1.5 leading-relaxed">
            {reason || 'لا تملك الصلاحية الكافية للوصول إلى هذه الصفحة.'}
          </p>
          <NavLink
            to="/"
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white px-4 py-2 text-[13px] font-medium transition"
          >
            العودة إلى الرئيسية
          </NavLink>
        </div>
      </div>
    )
  }
  return children
}

function Shell() {
  const s = useSession()
  const scrollRef = useRef(null)
  const { pathname } = useLocation()
  const isReport = pathname.startsWith('/report/')
  const [moreOpen, setMoreOpen] = useState(false)
  const [scanOpen, setScanOpen] = useState(false)
  const [paymentsEnabled, setPaymentsEnabled] = useState(true)

  useEffect(() => {
    if (!s.ready || !s.user) return
    let alive = true
    const refresh = () => {
      loadConfig()
        .then((cfg) => { if (alive) setPaymentsEnabled(cfg?.lab?.paymentsEnabled !== false) })
        .catch((err) => {
          console.error('[App] Failed to load lab config:', err)
          if (alive) toast(err?.say || 'تعذّر تحميل إعدادات المعمل', 'error')
        })
    }
    refresh()
    window.addEventListener('kashef:config', refresh)
    return () => {
      alive = false
      window.removeEventListener('kashef:config', refresh)
    }
  }, [s.ready, s.user, s.groupId])

  if (!s.ready) return <Splash />
  if (!s.user) return <SignInGate />
  const hasRole = ['admin', 'chemist', 'data_entry', 'viewer'].includes(s.role)
  if (!s.isOwner && !hasRole) return <NoAccess />

  const allow = (n) => {
    if (n.admin && !s.isAdmin) return false
    if (n.write && !s.canWrite) return false
    if (n.payments && !paymentsEnabled) return false
    return true
  }
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter(allow) })).filter((g) => g.items.length)
  const allItems = groups.flatMap((g) => g.items)
  const mobileItems = allItems.filter((n) => n.mobile).slice(0, 4)
  const moreItems = allItems.filter((n) => !mobileItems.includes(n))

  const linkClass = (isActive) =>
    `group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13.5px] transition-all ${
      isActive
        ? 'bg-[#0F766E] text-white font-semibold shadow-sm'
        : 'text-slate-200/80 hover:bg-white/[0.07] hover:text-white'
    }`

  return (
    <div className="h-full flex bg-[#F6F8FA]" dir="rtl">
      <aside className="hidden md:flex w-64 shrink-0 flex-col bg-[#0B192C] text-white border-l border-[#0B192C]">
        <div className="h-1 shrink-0 bg-[#C89D3C]/85" />
        <div className="px-5 pt-5 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Brand size={42} radius={12} />
            <div className="min-w-0">
              <div className="font-display font-semibold text-[16.5px] text-white leading-tight">{APP_NAME}</div>
              <div className="text-[10.5px] text-slate-300/75 truncate mt-0.5">{APP_SUB}</div>
              <div className="text-[10px] text-[#C89D3C] truncate mt-0.5">{APP_TAGLINE}</div>
            </div>
          </div>
        </div>
        <nav className="side-nav flex-1 py-4 px-3 overflow-y-auto">
          {groups.map((g) => (
            <div key={g.title} className="side-group mb-4 last:mb-0">
              <div className="side-group-label px-3.5 pb-1.5 text-[10.5px] font-semibold tracking-wide text-slate-400/70">
                {g.title}
              </div>
              <div className="space-y-1">
                {g.items.map((n) => (
                  <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => linkClass(isActive)}>
                    {({ isActive }) => (
                      <>
                        <span
                          className={`absolute right-1 top-2 bottom-2 w-1 rounded-full transition-opacity ${
                            isActive ? 'bg-[#C89D3C] opacity-100' : 'opacity-0'
                          }`}
                        />
                        <n.icon size={17} className={isActive ? 'text-white' : 'text-slate-300/80 group-hover:text-white'} />
                        <span className="truncate">{n.label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="p-3.5 border-t border-white/10">
          <div className="rounded-xl bg-white/[0.06] border border-white/10 px-3.5 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[13px] font-medium text-white truncate">{s.personName}</div>
              <span className="shrink-0 w-2 h-2 rounded-full bg-[#0F766E]" title="نشط" />
            </div>
            <div className="text-[11px] text-slate-300/75 mt-0.5">
              {ROLE_LABEL[s.role] || (s.isOwner ? 'مالك التطبيق' : 'مستخدم')}
            </div>
            <div className="flex gap-1.5 mt-2.5">
              <button
              onClick={() => setScanOpen(true)}
              className="p-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white transition"
              aria-label="مسح عينة"
              title="مسح عينة"
            >
              <QrCode size={17} />
            </button>
            {s.canManage && (
                <button
                  onClick={() => team.openAdmin({ roles: ROLES })}
                  className="flex-1 text-[11.5px] rounded-lg bg-white/10 hover:bg-white/20 text-slate-100 py-1.5 flex items-center justify-center gap-1 transition"
                >
                  <UserCog size={13} /> الفريق
                </button>
              )}
              <button
                onClick={() => auth.signOut()}
                className="flex-1 text-[11.5px] rounded-lg bg-white/10 hover:bg-white/20 text-slate-100 py-1.5 flex items-center justify-center gap-1 transition"
              >
                <LogOut size={13} /> خروج
              </button>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col bg-[#F6F8FA]">
        <header className="md:hidden shrink-0 bg-[#0B192C] text-white pt-[env(safe-area-inset-top,0px)] border-b border-[#C89D3C]/40">
          <div className="px-4 py-3 flex items-center gap-3">
            <Brand size={36} radius={11} />
            <div className="flex-1 min-w-0">
              <div className="font-display font-semibold text-[15px] text-white leading-tight truncate">{APP_NAME}</div>
              <div className="text-[10.5px] text-slate-300/80 truncate mt-0.5">
                {s.personName} · {ROLE_LABEL[s.role] || (s.isOwner ? 'مالك التطبيق' : 'مستخدم')}
              </div>
            </div>
            <button
              onClick={() => setScanOpen(true)}
              className="p-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white transition"
              aria-label="مسح عينة"
              title="مسح عينة"
            >
              <QrCode size={17} />
            </button>
            {s.canManage && (
              <button
                onClick={() => team.openAdmin({ roles: ROLES })}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
                aria-label="الفريق"
              >
                <UserCog size={17} />
              </button>
            )}
            <button
              onClick={() => auth.signOut()}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
              aria-label="خروج"
            >
              <LogOut size={17} />
            </button>
          </div>
        </header>

        {!isReport && (
          <div className="hidden md:flex shrink-0 h-12 bg-white/90 backdrop-blur border-b border-[#E2E8F0] px-8 items-center justify-between">
            <div className="flex items-center gap-2 text-[12px] text-slate-500">
              <span className="w-2 h-2 rounded-full bg-[#0F766E]" />
              <span className="font-medium text-[#0B192C]">{APP_NAME}</span>
              <span className="text-slate-300">/</span>
              <span>{APP_SUB}</span>
            </div>
            <div className="flex items-center gap-2.5 text-[11.5px] text-slate-500">
              <button
                type="button"
                onClick={() => setScanOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white px-3 py-1.5 text-[12px] font-medium shadow-sm transition"
              >
                <QrCode size={14} /> مسح عينة
              </button>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F8FA] border border-[#E2E8F0] px-2.5 py-1 text-slate-600">
                <span className="w-1.5 h-1.5 rounded-full bg-[#C89D3C]" />
                {ROLE_LABEL[s.role] || (s.isOwner ? 'مالك التطبيق' : 'مستخدم')}
              </span>
            </div>
          </div>
        )}

        <main
          ref={scrollRef}
          className={`flex-1 min-h-0 overflow-y-auto ${isReport ? '' : 'pb-[calc(4.8rem+env(safe-area-inset-bottom,0px))] md:pb-8'}`}
        >
          <ScrollReset scrollRef={scrollRef} />
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/new" element={<RequireRole allow={(s) => s.canWrite}><NewCase /></RequireRole>} />
            <Route path="/intake" element={<RequireRole allow={(s) => s.canWrite}><Intake /></RequireRole>} />
            <Route path="/intake/:id" element={<RequireRole allow={(s) => s.canWrite}><IntakeBatch /></RequireRole>} />
            <Route path="/intake/:id/monitor" element={<RequireRole allow={(s) => s.canWrite}><IntakeMonitor /></RequireRole>} />
            <Route path="/cases" element={<Cases />} />
            <Route path="/case/:id" element={<CaseDetail />} />
            <Route path="/results" element={<RequireRole allow={(s) => s.canWrite}><BulkResults /></RequireRole>} />
            <Route path="/report/:id" element={<ReportPreview />} />
            <Route path="/stats" element={<Statistics />} />
            <Route
              path="/payments"
              element={
                <RequireRole
                  allow={(s) => s.canWrite && paymentsEnabled}
                  reason="وحدة الحسابات غير متاحة لدورك أو معطّلة في إعدادات المعمل."
                >
                  <Payments />
                </RequireRole>
              }
            />
            <Route path="/inventory" element={<InventoryPage />} />
            <Route path="/tlc" element={<Tlc />} />
            <Route path="/tracking" element={<Tracking />} />
            <Route path="/settings" element={<RequireRole allow={(s) => s.isAdmin} reason="الإعدادات متاحة لمدير النظام فقط."><SettingsPage /></RequireRole>} />
            <Route path="/audit" element={<RequireRole allow={(s) => s.isAdmin} reason="سجل التدقيق متاح لمدير النظام فقط."><AuditLog /></RequireRole>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-t border-[#E2E8F0] pb-[env(safe-area-inset-bottom,0px)]">
          <div className="flex items-stretch">
            {mobileItems.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `relative flex-1 flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-medium transition ${
                    isActive ? 'text-[#0F766E]' : 'text-slate-400 hover:text-slate-600'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[#0F766E]" />}
                    <n.icon size={20} strokeWidth={isActive ? 2.3 : 1.85} />
                    {n.short || n.label}
                  </>
                )}
              </NavLink>
            ))}
            <button
              onClick={() => setMoreOpen(true)}
              className="flex-1 flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-medium text-slate-400 hover:text-slate-600 transition"
            >
              <MoreHorizontal size={20} />
              المزيد
            </button>
          </div>
        </nav>
      </div>

      {moreOpen && createPortal(
        <div
          className="fixed inset-0 z-50 bg-[#0B192C]/45 backdrop-blur-[2px] flex items-end"
          style={{ height: 'var(--visual-height, 100dvh)' }}
          onClick={() => setMoreOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-white rounded-t-3xl border-t border-[#E2E8F0] shadow-lg p-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)]"
          >
            <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto mb-3" />
            <div className="flex items-center justify-between mb-3.5">
              <span className="font-display font-semibold text-[15.5px] text-[#0B192C]">كل الشاشات</span>
              <button
                onClick={() => setMoreOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
                aria-label="إغلاق"
              >
                <X size={18} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {moreItems.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-[13px] font-medium transition ${
                      isActive
                        ? 'border-[#0F766E]/40 bg-[#0F766E]/5 text-[#0F766E]'
                        : 'border-[#E2E8F0] bg-white text-slate-700 hover:bg-[#F6F8FA]'
                    }`
                  }
                >
                  <n.icon size={16} className="text-[#0F766E] shrink-0" />
                  <span className="truncate">{n.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        </div>,
        document.getElementById('app-shell') || document.body,
      )}
      <QuickScanModal open={scanOpen} onClose={() => setScanOpen(false)} />
      <Toaster />
    </div>
  )
}

export default function App() {
  useEffect(() => {
    document.documentElement.lang = 'ar'
    document.documentElement.dir = 'rtl'
    document.title = `${APP_NAME} — ${APP_SUB}`
  }, [])
  return (
    <HashRouter>
      <SessionProvider>
        <Shell />
      </SessionProvider>
    </HashRouter>
  )
}
