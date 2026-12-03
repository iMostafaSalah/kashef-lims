import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { HashRouter, Routes, Route, NavLink, useLocation, Navigate } from 'react-router-dom'
import {
  LayoutDashboard, FilePlus2, FolderSearch, BarChart3, Settings as SettingsIcon,
  ShieldCheck, LogOut, FlaskConical, UserCog, Table2, ClipboardCheck, Wallet, Microscope,
  PackageCheck, Boxes, MoreHorizontal, X, ArrowLeft,
} from 'lucide-react'
import { auth } from './lib/auth'
import { team } from './lib/team'
import { SessionProvider, useSession } from './hooks/useSession'
import { ROLES, ROLE_LABEL, APP_NAME, APP_SUB, APP_TAGLINE, LOGO_URL } from './constants'
import TeamLogin from './components/TeamLogin'
import { Toaster } from './components/ui'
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

function Shell() {
  const s = useSession()
  const scrollRef = useRef(null)
  const { pathname } = useLocation()
  const isReport = pathname.startsWith('/report/')
  const [moreOpen, setMoreOpen] = useState(false)
  const [paymentsEnabled, setPaymentsEnabled] = useState(true)

  useEffect(() => {
    if (!s.ready || !s.user) return
    let alive = true
    const refresh = () => {
      loadConfig()
        .then((cfg) => { if (alive) setPaymentsEnabled(cfg?.lab?.paymentsEnabled !== false) })
        .catch(() => {})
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
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] transition ${
      isActive ? 'bg-secondary text-white font-semibold shadow-sm' : 'text-white/75 hover:bg-white/10 hover:text-white'
    }`

  return (
    <div className="h-full flex bg-[rgb(var(--color-bg))]" dir="rtl">
      <aside className="hidden md:flex w-64 shrink-0 flex-col bg-primary text-white">
        <div className="h-1 shrink-0 bg-gold/80" />
        <div className="px-5 pt-6 pb-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Brand size={40} radius={12} />
            <div className="min-w-0">
              <div className="font-display font-semibold text-[16px] leading-tight">{APP_NAME}</div>
              <div className="text-[10.5px] text-white/55 truncate">{APP_SUB}</div>
              <div className="text-[10px] text-gold/90 truncate">{APP_TAGLINE}</div>
            </div>
          </div>
        </div>
        <nav className="side-nav flex-1 py-3 px-2.5 overflow-y-auto">
          {groups.map((g) => (
            <div key={g.title} className="side-group mb-3">
              <div className="side-group-label px-3 pb-1 text-[10.5px] font-medium tracking-wide text-white/35">{g.title}</div>
              <div className="space-y-0.5">
                {g.items.map((n) => (
                  <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => linkClass(isActive)}>
                    <n.icon size={17} />
                    {n.label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="p-3 border-t border-white/10">
          <div className="rounded-xl bg-white/5 px-3 py-2.5">
            <div className="text-[13px] font-medium truncate">{s.personName}</div>
            <div className="text-[11px] text-white/55">{ROLE_LABEL[s.role] || (s.isOwner ? 'مالك التطبيق' : 'مستخدم')}</div>
            <div className="flex gap-1.5 mt-2">
              {s.canManage && (
                <button onClick={() => team.openAdmin({ roles: ROLES })}
                  className="flex-1 text-[11.5px] rounded-lg bg-white/10 hover:bg-white/20 py-1.5 flex items-center justify-center gap-1">
                  <UserCog size={13} /> الفريق
                </button>
              )}
              <button onClick={() => auth.signOut()}
                className="flex-1 text-[11.5px] rounded-lg bg-white/10 hover:bg-white/20 py-1.5 flex items-center justify-center gap-1">
                <LogOut size={13} /> خروج
              </button>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="md:hidden shrink-0 bg-primary text-white pt-[env(safe-area-inset-top,0px)]">
          <div className="px-4 py-3 flex items-center gap-3">
            <Brand size={36} radius={11} />
            <div className="flex-1 min-w-0">
              <div className="font-display font-semibold text-[14.5px] leading-tight truncate">{APP_NAME}</div>
              <div className="text-[10.5px] text-white/60 truncate">
                {s.personName} · {ROLE_LABEL[s.role] || (s.isOwner ? 'مالك التطبيق' : 'مستخدم')}
              </div>
            </div>
            {s.canManage && (
              <button onClick={() => team.openAdmin({ roles: ROLES })} className="p-2 rounded-lg bg-white/10" aria-label="الفريق">
                <UserCog size={17} />
              </button>
            )}
            <button onClick={() => auth.signOut()} className="p-2 rounded-lg bg-white/10" aria-label="خروج">
              <LogOut size={17} />
            </button>
          </div>
        </header>

        <main ref={scrollRef}
          className={`flex-1 min-h-0 overflow-y-auto ${isReport ? '' : 'pb-[calc(4.6rem+env(safe-area-inset-bottom,0px))] md:pb-8'}`}>
          <ScrollReset scrollRef={scrollRef} />
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/new" element={<NewCase />} />
            <Route path="/intake" element={<Intake />} />
            <Route path="/intake/:id" element={<IntakeBatch />} />
            <Route path="/intake/:id/monitor" element={<IntakeMonitor />} />
            <Route path="/cases" element={<Cases />} />
            <Route path="/case/:id" element={<CaseDetail />} />
            <Route path="/results" element={<BulkResults />} />
            <Route path="/report/:id" element={<ReportPreview />} />
            <Route path="/stats" element={<Statistics />} />
            <Route path="/payments" element={<Payments />} />
            <Route path="/inventory" element={<InventoryPage />} />
            <Route path="/tlc" element={<Tlc />} />
            <Route path="/tracking" element={<Tracking />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/audit" element={<AuditLog />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 pb-[env(safe-area-inset-bottom,0px)]">
          <div className="flex items-stretch">
            {mobileItems.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end}
                className={({ isActive }) => `flex-1 flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-medium transition ${isActive ? 'text-secondary' : 'text-slate-400'}`}>
                {({ isActive }) => (
                  <>
                    <n.icon size={20} strokeWidth={isActive ? 2.4 : 1.9} />
                    {n.short || n.label}
                  </>
                )}
              </NavLink>
            ))}
            <button onClick={() => setMoreOpen(true)}
              className="flex-1 flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-medium text-slate-400">
              <MoreHorizontal size={20} />
              المزيد
            </button>
          </div>
        </nav>
      </div>

      {moreOpen && createPortal(
        <div className="fixed inset-0 z-50 bg-primary/40 backdrop-blur-[2px] flex items-end"
          style={{ height: 'var(--visual-height, 100dvh)' }} onClick={() => setMoreOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full bg-white rounded-t-3xl p-4 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]">
            <div className="flex items-center justify-between mb-3">
              <span className="font-display font-semibold text-[15px] text-primary">كل الشاشات</span>
              <button onClick={() => setMoreOpen(false)} className="p-1.5 text-slate-400"><X size={18} /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {moreItems.map((n) => (
                <NavLink key={n.to} to={n.to} onClick={() => setMoreOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5 text-[13px] text-slate-700">
                  <n.icon size={16} className="text-secondary" />
                  {n.label}
                </NavLink>
              ))}
            </div>
          </div>
        </div>,
        document.getElementById('app-shell') || document.body,
      )}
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
