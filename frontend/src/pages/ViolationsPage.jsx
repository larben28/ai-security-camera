import { useState, useEffect } from 'react'
import { AlertTriangle, Filter, CheckCircle, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react'
import clsx from 'clsx'
import { api } from '../services/api'

const TYPE_LABELS = {
  zone_intrusion: 'Вторжение в зону',
  ppe_violation:  'Нарушение СИЗ',
  no_helmet:      'Нет каски',
  no_vest:        'Нет жилета',
  no_gloves:      'Нет перчаток',
  no_glasses:     'Нет очков',
}

const PPE_LABELS = {
  helmet: 'Каска', vest: 'Жилет', gloves: 'Перчатки', glasses: 'Очки'
}

export default function ViolationsPage() {
  const [violations, setViolations] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(0)
  const [days, setDays] = useState(7)
  const [typeFilter, setTypeFilter] = useState('')
  const limit = 20

  const load = async () => {
    setLoading(true)
    try {
      const res = await api.getViolations({
        limit, offset: page * limit,
        days, type: typeFilter || undefined,
      })
      setViolations(res.results || [])
      setTotal(res.total || 0)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [page, days, typeFilter])

  const handleResolve = async (id) => {
    try {
      await api.resolveViolation(id)
      setViolations(vs => vs.map(v => v.id === id ? { ...v, is_resolved: true } : v))
    } catch {}
  }

  const totalPages = Math.ceil(total / limit)

  return (
    <div className="space-y-6 animate-in">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-white tracking-wider">
            ЖУРНАЛ НАРУШЕНИЙ
          </h1>
          <p className="text-steel-400 text-sm font-mono">
            Всего: <span className="text-amber-400">{total}</span>
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <select className="select w-44 text-xs"
            value={typeFilter} onChange={e => { setTypeFilter(e.target.value); setPage(0) }}>
            <option value="">Все типы</option>
            {Object.entries(TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>

          <div className="flex gap-1">
            {[1, 7, 30].map(d => (
              <button key={d} onClick={() => { setDays(d); setPage(0) }}
                className={clsx('btn text-xs py-1.5 px-3',
                  days === d ? 'btn-primary' : 'btn-ghost')}>
                {d === 1 ? 'Сегодня' : `${d}д`}
              </button>
            ))}
          </div>

          <button onClick={load} className="btn-ghost text-xs">
            <RefreshCw className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="panel overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-steel-500 font-mono">Загрузка...</div>
        ) : violations.length === 0 ? (
          <div className="py-16 text-center">
            <AlertTriangle className="w-12 h-12 mx-auto mb-3 text-steel-600" />
            <p className="text-steel-500 font-mono">Нарушений не найдено</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Дата / Время</th>
                  <th>Зона</th>
                  <th>Тип нарушения</th>
                  <th>Отсутствующие СИЗ</th>
                  <th>Кол-во</th>
                  <th>Статус</th>
                  <th>Действие</th>
                </tr>
              </thead>
              <tbody>
                {violations.map((v, i) => (
                  <tr key={v.id}>
                    <td className="text-steel-500 text-xs">{page * limit + i + 1}</td>
                    <td className="text-steel-300 text-xs">
                      <div>{new Date(v.timestamp).toLocaleDateString('ru-RU')}</div>
                      <div className="text-steel-500">{new Date(v.timestamp).toLocaleTimeString('ru-RU')}</div>
                    </td>
                    <td>
                      <span className="text-amber-400 font-semibold">{v.zone_name}</span>
                    </td>
                    <td>
                      <span className={clsx('badge',
                        v.violation_type === 'zone_intrusion' ? 'badge-danger' : 'badge-warn'
                      )}>
                        {TYPE_LABELS[v.violation_type] || v.violation_type}
                      </span>
                    </td>
                    <td>
                      {v.ppe_missing?.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {v.ppe_missing.map(p => (
                            <span key={p} className="badge badge-warn text-xs">
                              {PPE_LABELS[p] || p}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-steel-600 text-xs">—</span>
                      )}
                    </td>
                    <td className="text-center">
                      <span className="font-mono text-white">{v.person_count}</span>
                    </td>
                    <td>
                      <span className={v.is_resolved ? 'badge badge-safe' : 'badge badge-danger'}>
                        {v.is_resolved ? 'Решено' : 'Активно'}
                      </span>
                    </td>
                    <td>
                      {!v.is_resolved && (
                        <button
                          onClick={() => handleResolve(v.id)}
                          className="p-1.5 rounded hover:bg-safe-600/20 text-steel-500 hover:text-safe-400 transition-colors"
                          title="Отметить решённым"
                        >
                          <CheckCircle className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-steel-700">
            <span className="text-xs text-steel-500 font-mono">
              Стр. {page + 1} из {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setPage(p => Math.max(0, p - 1))}
                disabled={page === 0}
                className="btn-ghost py-1 px-2 text-xs disabled:opacity-30"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                disabled={page >= totalPages - 1}
                className="btn-ghost py-1 px-2 text-xs disabled:opacity-30"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
