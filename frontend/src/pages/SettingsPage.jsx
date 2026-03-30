import { useState, useEffect } from 'react'
import { Settings, Save, RefreshCw, Info, CheckCircle } from 'lucide-react'
import clsx from 'clsx'
import { api } from '../services/api'

function Toggle({ checked, onChange, label, description }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <p className="text-sm font-semibold text-white">{label}</p>
        {description && <p className="text-xs text-steel-400 mt-0.5">{description}</p>}
      </div>
      <button
        onClick={() => onChange(!checked)}
        className={clsx('toggle shrink-0', checked ? 'toggle-on' : 'toggle-off')}
      >
        <span className="toggle-knob" />
      </button>
    </div>
  )
}

function SliderField({ label, description, value, onChange, min = 0, max = 1, step = 0.05, format }) {
  return (
    <div>
      <div className="flex justify-between mb-1">
        <label className="label mb-0">{label}</label>
        <span className="text-xs font-mono text-amber-400">
          {format ? format(value) : value}
        </span>
      </div>
      {description && <p className="text-xs text-steel-500 mb-2">{description}</p>}
      <input
        type="range" min={min} max={max} step={step}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="w-full h-1.5 bg-steel-700 rounded appearance-none cursor-pointer
          [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4
          [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full
          [&::-webkit-slider-thumb]:bg-amber-400 [&::-webkit-slider-thumb]:cursor-pointer"
      />
    </div>
  )
}

export default function SettingsPage() {
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [sysStatus, setSysStatus] = useState(null)

  useEffect(() => {
    Promise.all([api.getSettings(), api.getStatus()])
      .then(([s, st]) => { setSettings(s); setSysStatus(st) })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const set = (k, v) => setSettings(p => ({ ...p, [k]: v }))

  const handleSave = async () => {
    setSaving(true)
    try {
      const saved = await api.updateSettings(settings)
      setSettings(saved)
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch (e) {
      alert('Ошибка: ' + e.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) return (
    <div className="text-center py-16 text-steel-500 font-mono">Загрузка...</div>
  )

  return (
    <div className="space-y-6 animate-in max-w-2xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-white tracking-wider">НАСТРОЙКИ</h1>
          <p className="text-steel-400 text-sm font-mono">Параметры системы детекции</p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className={clsx('btn', saved ? 'btn-safe' : 'btn-primary')}
        >
          {saved
            ? <><CheckCircle className="w-4 h-4" /> Сохранено</>
            : <><Save className="w-4 h-4" /> {saving ? 'Сохранение...' : 'Сохранить'}</>
          }
        </button>
      </div>

      {/* Detection */}
      <div className="panel p-5 space-y-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-steel-400 flex items-center gap-2">
          <Settings className="w-3.5 h-3.5 text-amber-400" /> Параметры детекции
        </h2>

        <SliderField
          label="Порог уверенности (основной)"
          description="Минимальная уверенность для обнаружения человека"
          value={settings.confidence_threshold}
          onChange={v => set('confidence_threshold', v)}
          format={v => `${Math.round(v * 100)}%`}
        />

        <SliderField
          label="Порог уверенности (СИЗ)"
          description="Минимальная уверенность для детекции СИЗ"
          value={settings.ppe_confidence_threshold}
          onChange={v => set('ppe_confidence_threshold', v)}
          format={v => `${Math.round(v * 100)}%`}
        />

        <SliderField
          label="Буфер записи"
          description="Секунд до нарушения, которые будут сохранены"
          value={settings.buffer_seconds}
          onChange={v => set('buffer_seconds', v)}
          min={2} max={15} step={1}
          format={v => `${v} сек`}
        />

        <SliderField
          label="Запись после нарушения"
          description="Секунд записи после окончания нарушения"
          value={settings.post_violation_seconds}
          onChange={v => set('post_violation_seconds', v)}
          min={1} max={15} step={1}
          format={v => `${v} сек`}
        />

        <div>
          <label className="label">Индекс камеры по умолчанию</label>
          <input
            type="number" min={0} max={10}
            className="input w-24"
            value={settings.camera_index}
            onChange={e => set('camera_index', +e.target.value)}
          />
        </div>
      </div>

      {/* Toggles */}
      <div className="panel p-5 space-y-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-steel-400">
          Функции системы
        </h2>

        <Toggle
          checked={settings.enhanced_detection}
          onChange={v => set('enhanced_detection', v)}
          label="Улучшенная детекция"
          description="CLAHE-предобработка + повышение резкости. Лучше для плохого освещения"
        />

        <div className="border-t border-steel-700" />

        <Toggle
          checked={settings.recording_enabled}
          onChange={v => set('recording_enabled', v)}
          label="Запись нарушений"
          description="Автоматическая запись видеоклипов при обнаружении нарушений"
        />

        <div className="border-t border-steel-700" />

        <Toggle
          checked={settings.sound_enabled}
          onChange={v => set('sound_enabled', v)}
          label="Звуковые уведомления"
          description="Голосовые предупреждения через TTS при обнаружении нарушений"
        />
      </div>

      {/* System info */}
      {sysStatus && (
        <div className="panel p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-steel-400 mb-3 flex items-center gap-2">
            <Info className="w-3.5 h-3.5 text-cyan-400" /> Информация о системе
          </h2>
          <div className="grid grid-cols-2 gap-3 text-xs font-mono">
            {[
              ['Платформа', sysStatus.platform],
              ['Модель загружена', sysStatus.processor?.model_loaded ? 'Да ✓' : 'Нет ✗'],
              ['PPE детектор', sysStatus.processor?.ppe_detector || 'Недоступен'],
              ['Мониторинг', sysStatus.processor?.running ? 'Активен' : 'Остановлен'],
              ['FPS', sysStatus.processor?.fps ?? '—'],
              ['Нарушений всего', sysStatus.processor?.violation_count ?? '—'],
            ].map(([k, v]) => (
              <div key={k} className="bg-steel-800 rounded p-2">
                <div className="text-steel-400 mb-0.5">{k}</div>
                <div className={clsx('text-white font-semibold',
                  v === 'Да ✓' || v === 'Активен' ? 'text-safe-400' :
                  v === 'Нет ✗' ? 'text-danger-400' : ''
                )}>{String(v)}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
