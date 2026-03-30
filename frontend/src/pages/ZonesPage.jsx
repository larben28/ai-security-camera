import { useState, useEffect, useRef } from 'react'
import { Plus, Edit2, Trash2, Shield, HardHat, Shirt, Hand, Glasses, Save, X } from 'lucide-react'
import clsx from 'clsx'
import { api } from '../services/api'

const ZONE_TYPES = [
  { value: 'machine',    label: 'Станок' },
  { value: 'press',      label: 'Пресс' },
  { value: 'conveyor',   label: 'Конвейер' },
  { value: 'storage',    label: 'Склад' },
  { value: 'chemical',   label: 'Хим. зона' },
  { value: 'electrical', label: 'Электрощит' },
  { value: 'other',      label: 'Другое' },
]

const ZONE_COLORS = ['#ef4444', '#f59e0b', '#f97316', '#06b6d4', '#8b5cf6', '#ec4899']

function ZoneForm({ zone, onSave, onCancel }) {
  const [form, setForm] = useState({
    name: zone?.name || '',
    zone_type: zone?.zone_type || 'machine',
    shape: zone?.shape || 'circle',
    center_x: zone?.center_x || 320,
    center_y: zone?.center_y || 240,
    radius: zone?.radius || 80,
    x1: zone?.x1 || 100, y1: zone?.y1 || 100,
    x2: zone?.x2 || 300, y2: zone?.y2 || 300,
    requires_helmet: zone?.requires_helmet ?? true,
    requires_vest: zone?.requires_vest ?? true,
    requires_gloves: zone?.requires_gloves ?? false,
    requires_glasses: zone?.requires_glasses ?? false,
    color: zone?.color || '#ef4444',
  })

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const PPE_TOGGLES = [
    { key: 'requires_helmet',  icon: HardHat, label: 'Каска' },
    { key: 'requires_vest',    icon: Shirt,   label: 'Жилет' },
    { key: 'requires_gloves',  icon: Hand,    label: 'Перчатки' },
    { key: 'requires_glasses', icon: Glasses, label: 'Очки' },
  ]

  return (
    <div className="panel p-5 animate-in">
      <h3 className="font-display text-sm font-bold text-white tracking-wider mb-4">
        {zone ? 'РЕДАКТИРОВАТЬ ЗОНУ' : 'НОВАЯ ЗОНА'}
      </h3>

      <div className="grid grid-cols-2 gap-4 mb-4">
        <div className="col-span-2">
          <label className="label">Название зоны</label>
          <input className="input" value={form.name} placeholder="Например: Пресс №1"
            onChange={e => set('name', e.target.value)} />
        </div>

        <div>
          <label className="label">Тип</label>
          <select className="select" value={form.zone_type} onChange={e => set('zone_type', e.target.value)}>
            {ZONE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>

        <div>
          <label className="label">Форма</label>
          <select className="select" value={form.shape} onChange={e => set('shape', e.target.value)}>
            <option value="circle">Круг</option>
            <option value="rectangle">Прямоугольник</option>
          </select>
        </div>
      </div>

      {/* Coordinates */}
      {form.shape === 'circle' && (
        <div className="grid grid-cols-3 gap-3 mb-4">
          <div>
            <label className="label">Центр X</label>
            <input className="input" type="number" value={form.center_x}
              onChange={e => set('center_x', +e.target.value)} />
          </div>
          <div>
            <label className="label">Центр Y</label>
            <input className="input" type="number" value={form.center_y}
              onChange={e => set('center_y', +e.target.value)} />
          </div>
          <div>
            <label className="label">Радиус</label>
            <input className="input" type="number" value={form.radius}
              onChange={e => set('radius', +e.target.value)} />
          </div>
        </div>
      )}

      {form.shape === 'rectangle' && (
        <div className="grid grid-cols-4 gap-3 mb-4">
          {['x1','y1','x2','y2'].map(k => (
            <div key={k}>
              <label className="label">{k.toUpperCase()}</label>
              <input className="input" type="number" value={form[k]}
                onChange={e => set(k, +e.target.value)} />
            </div>
          ))}
        </div>
      )}

      {/* PPE Requirements */}
      <div className="mb-4">
        <label className="label mb-2">Требования СИЗ</label>
        <div className="grid grid-cols-2 gap-2">
          {PPE_TOGGLES.map(({ key, icon: Icon, label }) => (
            <button
              key={key}
              onClick={() => set(key, !form[key])}
              className={clsx(
                'flex items-center gap-2 px-3 py-2 rounded border text-sm font-semibold transition-all',
                form[key]
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                  : 'bg-steel-800 border-steel-600 text-steel-400 hover:border-steel-500'
              )}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {label}
              <span className="ml-auto text-xs">{form[key] ? 'ВКЛ' : 'ВЫКЛ'}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Color */}
      <div className="mb-5">
        <label className="label">Цвет зоны</label>
        <div className="flex gap-2">
          {ZONE_COLORS.map(c => (
            <button
              key={c}
              onClick={() => set('color', c)}
              className={clsx('w-7 h-7 rounded-full border-2 transition-transform',
                form.color === c ? 'border-white scale-110' : 'border-transparent'
              )}
              style={{ background: c }}
            />
          ))}
        </div>
      </div>

      <div className="flex gap-2 justify-end">
        <button onClick={onCancel} className="btn-ghost">
          <X className="w-4 h-4" /> Отмена
        </button>
        <button
          onClick={() => onSave(form)}
          disabled={!form.name.trim()}
          className="btn-primary disabled:opacity-40"
        >
          <Save className="w-4 h-4" /> Сохранить
        </button>
      </div>
    </div>
  )
}

function ZoneCard({ zone, onEdit, onDelete }) {
  const typeLabel = ZONE_TYPES.find(t => t.value === zone.zone_type)?.label || zone.zone_type
  const ppe = [
    zone.requires_helmet  && 'Каска',
    zone.requires_vest    && 'Жилет',
    zone.requires_gloves  && 'Перчатки',
    zone.requires_glasses && 'Очки',
  ].filter(Boolean)

  return (
    <div className="panel p-4 hover:border-steel-600 transition-all group">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full shrink-0 border border-white/20"
            style={{ background: zone.color }} />
          <h3 className="font-bold text-white text-sm">{zone.name}</h3>
        </div>
        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button onClick={onEdit}
            className="p-1.5 rounded hover:bg-steel-700 text-steel-400 hover:text-amber-400 transition-colors">
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          <button onClick={onDelete}
            className="p-1.5 rounded hover:bg-danger-600/20 text-steel-400 hover:text-danger-400 transition-colors">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-2 text-xs font-mono">
        <div className="flex justify-between text-steel-400">
          <span>Тип</span>
          <span className="text-white">{typeLabel}</span>
        </div>
        <div className="flex justify-between text-steel-400">
          <span>Форма</span>
          <span className="text-white">
            {zone.shape === 'circle' ? `Круг r=${zone.radius}` :
             zone.shape === 'rectangle' ? `Прямоугольник` : 'Полигон'}
          </span>
        </div>
        {zone.shape === 'circle' && (
          <div className="flex justify-between text-steel-400">
            <span>Центр</span>
            <span className="text-white">{zone.center_x}, {zone.center_y}</span>
          </div>
        )}
      </div>

      {ppe.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1">
          {ppe.map(p => (
            <span key={p} className="badge badge-warn text-xs">{p}</span>
          ))}
        </div>
      )}
    </div>
  )
}

export default function ZonesPage() {
  const [zones, setZones] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editZone, setEditZone] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      setZones(await api.getZones())
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const handleSave = async (data) => {
    setSaving(true)
    try {
      if (editZone) {
        await api.updateZone(editZone.id, data)
      } else {
        await api.createZone(data)
      }
      setShowForm(false)
      setEditZone(null)
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    if (!confirm('Удалить зону?')) return
    try {
      await api.deleteZone(id)
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <div className="space-y-6 animate-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-white tracking-wider">
            УПРАВЛЕНИЕ ЗОНАМИ
          </h1>
          <p className="text-steel-400 text-sm font-mono">
            {zones.length} активных зон
          </p>
        </div>
        <button
          onClick={() => { setEditZone(null); setShowForm(true) }}
          className="btn-primary"
        >
          <Plus className="w-4 h-4" /> Добавить зону
        </button>
      </div>

      {error && (
        <div className="alert-danger">
          <X className="w-4 h-4" /> {error}
          <button onClick={() => setError('')} className="ml-auto"><X className="w-3 h-3" /></button>
        </div>
      )}

      {/* Form */}
      {(showForm || editZone) && (
        <ZoneForm
          zone={editZone}
          onSave={handleSave}
          onCancel={() => { setShowForm(false); setEditZone(null) }}
        />
      )}

      {/* Zones grid */}
      {loading ? (
        <div className="text-center py-16 text-steel-500 font-mono">Загрузка...</div>
      ) : zones.length === 0 ? (
        <div className="panel flex flex-col items-center justify-center py-16 text-steel-500">
          <Shield className="w-12 h-12 mb-3 opacity-30" />
          <p className="font-mono text-sm">Зоны не настроены</p>
          <p className="text-xs mt-1">Добавьте опасную зону для начала мониторинга</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {zones.map(z => (
            <ZoneCard
              key={z.id}
              zone={z}
              onEdit={() => { setEditZone(z); setShowForm(false) }}
              onDelete={() => handleDelete(z.id)}
            />
          ))}
        </div>
      )}
    </div>
  )
}
