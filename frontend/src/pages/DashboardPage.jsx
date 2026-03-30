import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, Shield, Video, TrendingUp,
  Clock, Activity, ArrowRight, CheckCircle, XCircle
} from 'lucide-react'
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis,
  ResponsiveContainer, Tooltip, PieChart, Pie, Cell
} from 'recharts'
import clsx from 'clsx'
import { api } from '../services/api'

const COLORS = ['#ef4444', '#f59e0b', '#f97316', '#22c55e', '#06b6d4']

const PPE_LABEL = {
  zone_intrusion: 'Вторжение в зону',
  no_helmet:      'Нет каски',
  no_vest:        'Нет жилета',
  no_gloves:      'Нет перчаток',
  no_glasses:     'Нет очков',
  ppe_violation:  'Нарушение СИЗ',
}

function StatCard({ icon: Icon, label, value, sub, color = 'amber', trend }) {
  const colors = {
    amber:  'text-amber-400 bg-amber-500/10 border-amber-500/20',
    red:    'text-danger-400 bg-danger-600/10 border-danger-600/20',
    green:  'text-safe-400 bg-safe-600/10 border-safe-600/20',
    cyan:   'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
  }
  return (
    <div className="stat-card hud-corner">
      <div className="flex items-start justify-between">
        <div className={clsx('p-2 rounded-lg border', colors[color])}>
          <Icon className="w-4 h-4" />
        </div>
        {trend !== undefined && (
          <span className={clsx('text-xs font-mono', trend > 0 ? 'text-danger-400' : 'text-safe-400')}>
            {trend > 0 ? '+' : ''}{trend}%
          </span>
        )}
      </div>
      <div>
        <div className={clsx('text-2xl font-display font-bold mt-2', {
          'text-amber-400 glow-text-amber': color === 'amber',
          'text-danger-400 glow-text-red':  color === 'red',
          'text-safe-400 glow-text-green':  color === 'green',
          'text-cyan-400 glow-text-cyan':   color === 'cyan',
        })}>{value ?? '—'}</div>
        <div className="text-xs text-steel-400 font-semibold uppercase tracking-wider mt-0.5">{label}</div>
        {sub && <div className="text-xs text-steel-500 font-mono mt-0.5">{sub}</div>}
      </div>
    </div>
  )
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-steel-800 border border-steel-600 rounded px-3 py-2 text-xs font-mono shadow-panel">
      <p className="text-steel-400 mb-1">{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color }}>{p.name}: {p.value}</p>
      ))}
    </div>
  )
}

export default function DashboardPage() {
  const [stats, setStats] = useState(null)
  const [violations, setViolations] = useState([])
  const [loading, setLoading] = useState(true)
  const [days, setDays] = useState(7)

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const [s, v] = await Promise.all([
          api.getStatistics(days),
          api.getViolations({ limit: 8, days }),
        ])
        setStats(s)
        setViolations(v.results || [])
      } catch (e) {
        console.error(e)
      } finally {
        setLoading(false)
      }
    }
    load()
    const t = setInterval(load, 30000)
    return () => clearInterval(t)
  }, [days])

  return (
    <div className="space-y-6 animate-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-white tracking-wider">
            ПАНЕЛЬ УПРАВЛЕНИЯ
          </h1>
          <p className="text-steel-400 text-sm font-mono mt-0.5">
            Обзор системы безопасности производства
          </p>
        </div>
        <div className="flex gap-2">
          {[7, 14, 30].map(d => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={clsx('btn text-xs py-1.5 px-3',
                days === d ? 'btn-primary' : 'btn-ghost'
              )}
            >{d}д</button>
          ))}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard icon={AlertTriangle} label="Нарушений" value={stats?.total}
          color="red" sub={`за ${days} дней`} />
        <StatCard icon={Shield} label="Активных зон" value={stats?.zone_count}
          color="amber" />
        <StatCard icon={XCircle} label="Не решено" value={stats?.unresolved}
          color="red" sub="требуют внимания" />
        <StatCard icon={CheckCircle} label="Решено"
          value={stats ? (stats.total - stats.unresolved) : null}
          color="green" />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Daily violations */}
        <div className="xl:col-span-2 panel p-4">
          <div className="panel-header mb-4 px-0 pt-0">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-steel-300 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-amber-400" /> Нарушения по дням
            </h2>
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={stats?.daily || []}>
              <defs>
                <linearGradient id="violGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <XAxis dataKey="date" tick={{ fill: '#506480', fontSize: 11, fontFamily: 'monospace' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#506480', fontSize: 11, fontFamily: 'monospace' }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="count" stroke="#ef4444" fill="url(#violGrad)"
                strokeWidth={2} dot={{ fill: '#ef4444', r: 3 }} name="Нарушений" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* By type pie */}
        <div className="panel p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-steel-300 flex items-center gap-2 mb-4">
            <Activity className="w-4 h-4 text-amber-400" /> По типу
          </h2>
          {stats?.by_type?.length > 0 ? (
            <div className="flex flex-col gap-2">
              <ResponsiveContainer width="100%" height={120}>
                <PieChart>
                  <Pie data={stats.by_type} dataKey="count" nameKey="violation_type"
                    cx="50%" cy="50%" innerRadius={30} outerRadius={55}>
                    {stats.by_type.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1 text-xs font-mono">
                {stats.by_type.map((item, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full shrink-0"
                        style={{ background: COLORS[i % COLORS.length] }} />
                      <span className="text-steel-400">{PPE_LABEL[item.violation_type] || item.violation_type}</span>
                    </div>
                    <span className="text-white font-semibold">{item.count}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-32 text-steel-500 text-sm">
              Нет данных
            </div>
          )}
        </div>
      </div>

      {/* Bottom row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Recent violations */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-steel-300 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-400" /> Последние нарушения
            </h2>
            <Link to="/violations" className="text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1">
              Все <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="overflow-auto">
            {violations.length === 0 ? (
              <div className="py-8 text-center text-steel-500 text-sm">Нарушений нет</div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Время</th>
                    <th>Зона</th>
                    <th>Тип</th>
                    <th>Статус</th>
                  </tr>
                </thead>
                <tbody>
                  {violations.map(v => (
                    <tr key={v.id}>
                      <td className="text-steel-400 text-xs">
                        {new Date(v.timestamp).toLocaleTimeString('ru-RU', { hour:'2-digit', minute:'2-digit' })}
                      </td>
                      <td className="text-amber-400">{v.zone_name}</td>
                      <td>
                        <span className={clsx('badge text-xs',
                          v.violation_type === 'zone_intrusion' ? 'badge-danger' : 'badge-warn'
                        )}>
                          {PPE_LABEL[v.violation_type] || v.violation_type}
                        </span>
                      </td>
                      <td>
                        <span className={v.is_resolved ? 'badge-safe badge' : 'badge-danger badge'}>
                          {v.is_resolved ? '✓' : '!'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Top zones */}
        <div className="panel p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-steel-300 flex items-center gap-2 mb-4">
            <Shield className="w-4 h-4 text-amber-400" /> Топ зон по нарушениям
          </h2>
          {stats?.by_zone?.length > 0 ? (
            <div className="space-y-3">
              {stats.by_zone.map((z, i) => {
                const max = stats.by_zone[0].count
                const pct = Math.round((z.count / max) * 100)
                return (
                  <div key={i}>
                    <div className="flex justify-between text-xs mb-1 font-mono">
                      <span className="text-white">{z.zone__name || 'Неизвестно'}</span>
                      <span className="text-danger-400">{z.count}</span>
                    </div>
                    <div className="progress-bar">
                      <div className="progress-fill bg-gradient-to-r from-danger-700 to-danger-500"
                        style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="flex items-center justify-center h-32 text-steel-500 text-sm">
              Нет данных
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
