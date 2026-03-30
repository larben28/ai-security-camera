import { useState, useEffect, useRef, useCallback } from 'react'
import { Play, Square, Camera, Upload, Wifi, WifiOff,
  AlertTriangle, Shield, HardHat, Shirt, Glasses, Hand,
  RefreshCw, Settings2 } from 'lucide-react'
import clsx from 'clsx'
import { useVideoStream } from '../hooks/useVideoStream'
import { api } from '../services/api'

const PPE_ITEMS = [
  { key: 'helmet',  icon: HardHat,  label: 'Каска'     },
  { key: 'vest',    icon: Shirt,    label: 'Жилет'     },
  { key: 'gloves',  icon: Hand,     label: 'Перчатки'  },
  { key: 'glasses', icon: Glasses,  label: 'Очки'      },
]

const VIOLATION_LABELS = {
  zone_intrusion: 'Вторжение в зону',
  ppe_violation:  'Нарушение СИЗ',
  no_helmet: 'Нет каски',
  no_vest: 'Нет жилета',
  no_gloves: 'Нет перчаток',
  no_glasses: 'Нет очков',
}

export default function MonitorPage() {
  const {
    connected, running, frame, metadata, status, violations,
    startMonitoring, stopMonitoring, updateSettings, reloadZones,
  } = useVideoStream()

  const [cameras, setCameras] = useState([])
  const [sourceType, setSourceType] = useState('camera')
  const [cameraIndex, setCameraIndex] = useState(0)
  const [videoFile, setVideoFile] = useState(null)
  const [alertActive, setAlertActive] = useState(false)
  const fileInputRef = useRef(null)
  const prevViolCount = useRef(0)

  useEffect(() => {
    api.getCameras().then(setCameras).catch(() => {})
  }, [])

  // Flash alert on new violation
  useEffect(() => {
    if (violations.length > prevViolCount.current) {
      setAlertActive(true)
      const t = setTimeout(() => setAlertActive(false), 2500)
      prevViolCount.current = violations.length
      return () => clearTimeout(t)
    }
  }, [violations.length])

  const handleStart = () => {
    if (running) {
      stopMonitoring()
      return
    }
    const source = sourceType === 'camera'
      ? { type: 'camera', index: cameraIndex }
      : { type: 'video', path: videoFile }
    startMonitoring(source)
  }

  const persons = metadata.persons || []
  const violations_now = metadata.violations || []

  return (
    <div className="space-y-4 animate-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-white tracking-wider">
            МОНИТОРИНГ В РЕАЛЬНОМ ВРЕМЕНИ
          </h1>
          <p className="text-steel-400 text-sm font-mono">
            {connected
              ? <span className="text-safe-400">● ПОДКЛЮЧЕНО</span>
              : <span className="text-danger-400">● ОТКЛЮЧЕНО</span>
            }
            {running && <span className="ml-3 text-danger-400 animate-pulse">▶ ЗАПИСЬ</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={reloadZones} className="btn-ghost text-xs">
            <RefreshCw className="w-3 h-3" /> Обновить зоны
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
        {/* ── Video panel ── */}
        <div className="xl:col-span-3 space-y-3">
          {/* Alert banner */}
          {alertActive && violations_now.length > 0 && (
            <div className="alert-danger animate-violation">
              <AlertTriangle className="w-5 h-5 shrink-0 animate-pulse" />
              <div>
                <p className="font-bold text-sm">НАРУШЕНИЕ БЕЗОПАСНОСТИ</p>
                <p className="text-xs opacity-80">
                  {violations_now.map(v =>
                    `${VIOLATION_LABELS[v.violation_type] || v.violation_type} — ${v.zone_name}`
                  ).join(' • ')}
                </p>
              </div>
            </div>
          )}

          {/* Video feed */}
          <div className={clsx(
            'panel relative overflow-hidden hud-corner transition-all duration-300',
            alertActive ? 'border-danger-500 shadow-glow-red' : 'border-steel-700'
          )}>
            {/* Top HUD bar */}
            <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between
              px-3 py-2 bg-gradient-to-b from-black/70 to-transparent">
              <div className="flex items-center gap-2 text-xs font-mono">
                {running && <span className="live-dot" />}
                <span className="text-white/80">{running ? 'LIVE' : 'OFFLINE'}</span>
                {status.fps > 0 && <span className="text-steel-400">{status.fps} FPS</span>}
              </div>
              <div className="flex items-center gap-3 text-xs font-mono">
                <span className="text-steel-400">
                  Обнаружено: <span className="text-amber-400">{persons.length}</span>
                </span>
                {status.recording && (
                  <span className="text-danger-400 flex items-center gap-1">
                    <span className="live-dot" /> REC
                  </span>
                )}
              </div>
            </div>

            {/* Frame */}
            {frame ? (
              <img
                src={frame}
                alt="video feed"
                className="w-full block"
                style={{ minHeight: '360px', objectFit: 'contain', background: '#000' }}
              />
            ) : (
              <div className="flex flex-col items-center justify-center bg-steel-950"
                style={{ minHeight: '400px' }}>
                <div className="w-16 h-16 rounded-full border-2 border-steel-700 flex items-center justify-center mb-4">
                  <Camera className="w-8 h-8 text-steel-600" />
                </div>
                <p className="text-steel-500 font-mono text-sm">НЕТ СИГНАЛА</p>
                <p className="text-steel-600 text-xs mt-1">Запустите мониторинг для начала работы</p>
              </div>
            )}

            {/* Bottom overlay — persons info */}
            {persons.length > 0 && (
              <div className="absolute bottom-0 left-0 right-0
                bg-gradient-to-t from-black/80 to-transparent px-3 pt-6 pb-2">
                <div className="flex flex-wrap gap-2">
                  {persons.map((p, i) => (
                    <div key={i} className={clsx(
                      'text-xs font-mono px-2 py-1 rounded border',
                      p.in_danger
                        ? 'bg-danger-600/30 border-danger-500/50 text-danger-300'
                        : 'bg-steel-800/60 border-steel-600/50 text-steel-300'
                    )}>
                      #{i + 1} {Math.round(p.confidence * 100)}%
                      {p.in_danger && <span className="ml-1 text-danger-400">⚠ {p.zone}</span>}
                      {p.missing_ppe?.length > 0 && (
                        <span className="ml-1 text-warning-400">
                          [{p.missing_ppe.join(',')}]
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="panel p-4">
            <div className="flex flex-wrap items-end gap-4">
              {/* Source selector */}
              <div>
                <label className="label">Источник</label>
                <div className="flex gap-2">
                  {['camera', 'video'].map(t => (
                    <button
                      key={t}
                      onClick={() => setSourceType(t)}
                      className={clsx('btn text-xs py-1.5',
                        sourceType === t ? 'btn-primary' : 'btn-ghost'
                      )}
                    >
                      {t === 'camera' ? <Camera className="w-3 h-3" /> : <Upload className="w-3 h-3" />}
                      {t === 'camera' ? 'Камера' : 'Видеофайл'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Camera / file */}
              {sourceType === 'camera' ? (
                <div>
                  <label className="label">Камера</label>
                  <select
                    className="select w-40"
                    value={cameraIndex}
                    onChange={e => setCameraIndex(Number(e.target.value))}
                  >
                    {cameras.length > 0
                      ? cameras.map(c => (
                          <option key={c.index} value={c.index}>{c.name}</option>
                        ))
                      : <option value={0}>Камера 0</option>
                    }
                  </select>
                </div>
              ) : (
                <div>
                  <label className="label">Видеофайл</label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={e => setVideoFile(e.target.files[0]?.name)}
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-ghost text-xs"
                  >
                    <Upload className="w-3 h-3" />
                    {videoFile || 'Выбрать файл'}
                  </button>
                </div>
              )}

              {/* Start/stop */}
              <div className="ml-auto">
                <button
                  onClick={handleStart}
                  disabled={!connected}
                  className={clsx('btn text-sm px-6 py-2',
                    running ? 'btn-danger' : 'btn-safe',
                    !connected && 'opacity-40 cursor-not-allowed'
                  )}
                >
                  {running
                    ? <><Square className="w-4 h-4" /> Остановить</>
                    : <><Play className="w-4 h-4" /> Запустить</>
                  }
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ── Right panel ── */}
        <div className="space-y-4">
          {/* PPE Status */}
          <div className="panel p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-steel-400 mb-3 flex items-center gap-2">
              <Shield className="w-3.5 h-3.5 text-amber-400" /> Статус СИЗ
            </h3>
            {persons.length === 0 ? (
              <p className="text-steel-500 text-xs font-mono text-center py-4">Людей не обнаружено</p>
            ) : (
              <div className="space-y-3">
                {persons.map((person, pi) => (
                  <div key={pi} className={clsx(
                    'p-2 rounded border text-xs',
                    person.in_danger
                      ? 'bg-danger-600/10 border-danger-600/30'
                      : 'bg-steel-800/50 border-steel-700'
                  )}>
                    <div className="flex justify-between mb-2 font-mono">
                      <span className="text-white">Человек #{pi + 1}</span>
                      {person.in_danger
                        ? <span className="text-danger-400">В ЗОНЕ</span>
                        : <span className="text-safe-400">ВНЕ ЗОНЫ</span>
                      }
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {PPE_ITEMS.map(({ key, icon: Icon, label }) => {
                        const missing = person.missing_ppe?.includes(key)
                        return (
                          <div key={key} className={clsx(
                            'flex items-center gap-1 px-1.5 py-1 rounded text-xs',
                            missing ? 'text-danger-400' : 'text-safe-400'
                          )}>
                            <Icon className="w-3 h-3 shrink-0" />
                            <span>{label}</span>
                            <span className="ml-auto">{missing ? '✗' : '✓'}</span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent events */}
          <div className="panel">
            <div className="panel-header">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-steel-400 flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-danger-400" /> События
              </h3>
            </div>
            <div className="max-h-72 overflow-y-auto">
              {violations.length === 0 ? (
                <p className="text-steel-500 text-xs font-mono text-center py-6">Нарушений нет</p>
              ) : (
                <div className="divide-y divide-steel-800">
                  {violations.slice(0, 20).map(v => (
                    <div key={v.id} className="px-3 py-2 hover:bg-steel-800/30 transition-colors">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-white font-semibold truncate">
                            {VIOLATION_LABELS[v.violation_type] || v.violation_type}
                          </p>
                          <p className="text-xs text-amber-400 truncate">{v.zone_name}</p>
                        </div>
                        <span className="text-xs font-mono text-steel-500 shrink-0">{v.time}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
