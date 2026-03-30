import { useState, useEffect } from 'react'
import { Video, Trash2, ExternalLink, RefreshCw, Film } from 'lucide-react'
import clsx from 'clsx'
import { api } from '../services/api'

export default function RecordingsPage() {
  const [recordings, setRecordings] = useState([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const load = async () => {
    setLoading(true)
    try { setRecordings(await api.getRecordings()) }
    catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  const handleDelete = async (fn) => {
    if (!confirm(`Удалить запись ${fn}?`)) return
    setDeleting(fn)
    try {
      await api.deleteRecording(fn)
      setRecordings(rs => rs.filter(r => r.filename !== fn))
      if (selected?.filename === fn) setSelected(null)
    } catch {}
    finally { setDeleting(null) }
  }

  const formatSize = (mb) => mb < 1 ? `${Math.round(mb * 1024)} КБ` : `${mb.toFixed(1)} МБ`

  return (
    <div className="space-y-6 animate-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-white tracking-wider">
            ЗАПИСИ НАРУШЕНИЙ
          </h1>
          <p className="text-steel-400 text-sm font-mono">{recordings.length} файлов</p>
        </div>
        <button onClick={load} className="btn-ghost text-xs">
          <RefreshCw className="w-3 h-3" /> Обновить
        </button>
      </div>

      {recordings.length === 0 && !loading ? (
        <div className="panel flex flex-col items-center py-16 text-steel-500">
          <Film className="w-12 h-12 mb-3 opacity-30" />
          <p className="font-mono text-sm">Записей нет</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {/* List */}
          <div className="xl:col-span-1 panel overflow-hidden">
            <div className="panel-header">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-steel-400">Файлы</h3>
            </div>
            <div className="overflow-y-auto max-h-[500px]">
              {loading
                ? <div className="py-8 text-center text-steel-500 font-mono text-sm">Загрузка...</div>
                : recordings.map(r => (
                  <button
                    key={r.filename}
                    onClick={() => setSelected(r)}
                    className={clsx(
                      'w-full text-left px-4 py-3 border-b border-steel-800 hover:bg-steel-800/50 transition-colors',
                      selected?.filename === r.filename && 'bg-amber-500/10 border-l-2 border-l-amber-500'
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <Video className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="text-xs text-white font-mono truncate">{r.filename}</span>
                    </div>
                    <div className="mt-1 text-xs text-steel-500 flex justify-between">
                      <span>{formatSize(r.size_mb)}</span>
                      <span>{new Date(r.modified * 1000).toLocaleDateString('ru-RU')}</span>
                    </div>
                  </button>
                ))
              }
            </div>
          </div>

          {/* Preview */}
          <div className="xl:col-span-2 panel overflow-hidden">
            <div className="panel-header">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-steel-400">Просмотр</h3>
              {selected && (
                <div className="flex gap-2">
                  <a href={selected.path} target="_blank" rel="noreferrer"
                    className="btn-ghost text-xs py-1">
                    <ExternalLink className="w-3 h-3" /> Открыть
                  </a>
                  <button
                    onClick={() => handleDelete(selected.filename)}
                    disabled={deleting === selected.filename}
                    className="btn-danger text-xs py-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    {deleting === selected.filename ? '...' : 'Удалить'}
                  </button>
                </div>
              )}
            </div>
            {selected ? (
              <div className="p-4">
                <video
                  key={selected.filename}
                  src={selected.path}
                  controls
                  className="w-full rounded border border-steel-700 bg-black"
                  style={{ maxHeight: '400px' }}
                >
                  Ваш браузер не поддерживает видео.
                </video>
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs font-mono">
                  <div className="bg-steel-800 rounded p-2">
                    <div className="text-steel-400 mb-1">Файл</div>
                    <div className="text-white break-all">{selected.filename}</div>
                  </div>
                  <div className="bg-steel-800 rounded p-2">
                    <div className="text-steel-400 mb-1">Размер</div>
                    <div className="text-amber-400">{formatSize(selected.size_mb)}</div>
                  </div>
                  <div className="bg-steel-800 rounded p-2">
                    <div className="text-steel-400 mb-1">Создан</div>
                    <div className="text-white">
                      {new Date(selected.modified * 1000).toLocaleString('ru-RU')}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-20 text-steel-500">
                <Film className="w-12 h-12 mb-3 opacity-30" />
                <p className="font-mono text-sm">Выберите запись из списка</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
