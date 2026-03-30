import { Outlet, NavLink, useLocation } from 'react-router-dom'
import { useState, useEffect } from 'react'
import {
  LayoutDashboard, Monitor, Shield, AlertTriangle,
  Video, Settings, ChevronLeft, ChevronRight,
  Wifi, WifiOff, Activity
} from 'lucide-react'
import clsx from 'clsx'
import { api } from '../../services/api'

const NAV = [
  { to: '/',           icon: LayoutDashboard, label: 'Дашборд',    exact: true },
  { to: '/monitor',    icon: Monitor,         label: 'Мониторинг'  },
  { to: '/zones',      icon: Shield,          label: 'Зоны'        },
  { to: '/violations', icon: AlertTriangle,   label: 'Нарушения'   },
  { to: '/recordings', icon: Video,           label: 'Записи'      },
  { to: '/settings',   icon: Settings,        label: 'Настройки'   },
]

export default function Layout() {
  const [collapsed, setCollapsed] = useState(false)
  const [sysStatus, setSysStatus] = useState(null)
  const [time, setTime] = useState(new Date())

  useEffect(() => {
    const load = () => api.getStatus().then(setSysStatus).catch(() => {})
    load()
    const t1 = setInterval(load, 5000)
    const t2 = setInterval(() => setTime(new Date()), 1000)
    return () => { clearInterval(t1); clearInterval(t2) }
  }, [])

  return (
    <div className="flex h-screen bg-steel-950 overflow-hidden">
      {/* ── Sidebar ── */}
      <aside className={clsx(
        'flex flex-col bg-steel-900 border-r border-steel-700 transition-all duration-300 shrink-0',
        collapsed ? 'w-16' : 'w-56'
      )}>
        {/* Logo */}
        <div className="flex items-center gap-3 px-4 py-5 border-b border-steel-700">
          <div className="w-8 h-8 rounded bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4 text-amber-400" />
          </div>
          {!collapsed && (
            <div>
              <div className="font-display text-sm font-bold text-white tracking-widest glow-text-amber">
                SAFEGUARD
              </div>
              <div className="text-xs text-steel-400 font-mono">v2.0 INDUSTRIAL</div>
            </div>
          )}
        </div>

        {/* Nav */}
        <nav className="flex-1 py-4 space-y-1 px-2">
          {NAV.map(({ to, icon: Icon, label, exact }) => (
            <NavLink
              key={to}
              to={to}
              end={exact}
              className={({ isActive }) => clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all duration-150',
                isActive
                  ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                  : 'text-steel-400 hover:text-white hover:bg-steel-700/60'
              )}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{label}</span>}
            </NavLink>
          ))}
        </nav>

        {/* Status */}
        {!collapsed && sysStatus && (
          <div className="mx-2 mb-2 p-3 bg-steel-800 rounded-lg border border-steel-700 text-xs space-y-1">
            <div className="flex justify-between text-steel-400">
              <span>Зон активных</span>
              <span className="text-amber-400 font-mono">{sysStatus.zones_count ?? '—'}</span>
            </div>
            <div className="flex justify-between text-steel-400">
              <span>Нарушений сегодня</span>
              <span className={clsx('font-mono', sysStatus.violations_today > 0 ? 'text-danger-400' : 'text-safe-400')}>
                {sysStatus.violations_today ?? '—'}
              </span>
            </div>
            <div className="flex justify-between text-steel-400">
              <span>Модель</span>
              <span className={clsx('font-mono', sysStatus.processor?.model_loaded ? 'text-safe-400' : 'text-danger-400')}>
                {sysStatus.processor?.model_loaded ? 'OK' : 'НЕТ'}
              </span>
            </div>
          </div>
        )}

        {/* Clock */}
        {!collapsed && (
          <div className="px-4 py-3 border-t border-steel-700 text-center">
            <div className="font-mono text-lg text-amber-400 glow-text-amber tracking-widest">
              {time.toLocaleTimeString('ru-RU')}
            </div>
            <div className="text-xs text-steel-500 font-mono">
              {time.toLocaleDateString('ru-RU', { weekday: 'short', day: '2-digit', month: '2-digit' })}
            </div>
          </div>
        )}

        {/* Collapse btn */}
        <button
          onClick={() => setCollapsed(p => !p)}
          className="flex items-center justify-center h-10 border-t border-steel-700 text-steel-500 hover:text-amber-400 transition-colors"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </aside>

      {/* ── Main ── */}
      <div className="flex flex-col flex-1 overflow-hidden">
        {/* Topbar */}
        <header className="flex items-center justify-between px-6 py-3 bg-steel-900 border-b border-steel-700 shrink-0">
          <div className="flex items-center gap-2 text-steel-400 text-sm">
            <Activity className="w-4 h-4 text-amber-400" />
            <span className="font-mono text-xs">
              СИСТЕМА МОНИТОРИНГА БЕЗОПАСНОСТИ НА ПРОИЗВОДСТВЕ
            </span>
          </div>
          <div className="flex items-center gap-4">
            {sysStatus?.processor?.running ? (
              <span className="flex items-center gap-2 text-xs font-mono">
                <span className="live-dot" />
                <span className="text-danger-400">МОНИТОРИНГ АКТИВЕН</span>
              </span>
            ) : (
              <span className="flex items-center gap-2 text-xs font-mono text-steel-500">
                <span className="w-2 h-2 rounded-full bg-steel-600 inline-block" />
                ОЖИДАНИЕ
              </span>
            )}
            <span className={clsx(
              'flex items-center gap-1.5 text-xs font-mono px-2 py-1 rounded border',
              sysStatus
                ? 'text-safe-400 border-safe-600/30 bg-safe-600/10'
                : 'text-danger-400 border-danger-600/30 bg-danger-600/10'
            )}>
              {sysStatus ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {sysStatus ? 'API OK' : 'API OFFLINE'}
            </span>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-auto bg-steel-950 bg-grid-pattern bg-grid">
          <div className="min-h-full p-6">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
