import { useState, useEffect, useRef, useCallback } from 'react'

const WS_URL = `ws://${window.location.host}/ws/video/`

export function useVideoStream() {
  const [connected, setConnected] = useState(false)
  const [running, setRunning] = useState(false)
  const [frame, setFrame] = useState(null)
  const [metadata, setMetadata] = useState({})
  const [status, setStatus] = useState({})
  const [violations, setViolations] = useState([])

  const wsRef = useRef(null)
  const reconnectTimer = useRef(null)

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return

    const ws = new WebSocket(WS_URL)
    wsRef.current = ws

    ws.onopen = () => {
      setConnected(true)
      ws.send(JSON.stringify({ command: 'get_status' }))
    }

    ws.onclose = () => {
      setConnected(false)
      reconnectTimer.current = setTimeout(connect, 3000)
    }

    ws.onerror = () => {
      ws.close()
    }

    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data)

        if (msg.type === 'frame') {
          setFrame(`data:image/jpeg;base64,${msg.frame}`)
          setMetadata(msg.metadata || {})

          // Collect new violations
          if (msg.metadata?.violations?.length > 0) {
            setViolations(prev => {
              const newViolations = msg.metadata.violations.map(v => ({
                ...v,
                id: Date.now() + Math.random(),
                time: new Date().toLocaleTimeString('ru-RU'),
              }))
              return [...newViolations, ...prev].slice(0, 50)
            })
          }
        } else if (msg.type === 'status') {
          setStatus(msg.data || {})
          setRunning(msg.data?.running || false)
        }
      } catch {}
    }
  }, [])

  useEffect(() => {
    connect()
    return () => {
      clearTimeout(reconnectTimer.current)
      wsRef.current?.close()
    }
  }, [connect])

  const send = useCallback((data) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data))
    }
  }, [])

  const startMonitoring = useCallback((source) => {
    send({ command: 'start', source })
  }, [send])

  const stopMonitoring = useCallback(() => {
    send({ command: 'stop' })
    setFrame(null)
  }, [send])

  const updateSettings = useCallback((settings) => {
    send({ command: 'update_settings', settings })
  }, [send])

  const reloadZones = useCallback(() => {
    send({ command: 'update_zones' })
  }, [send])

  return {
    connected, running, frame, metadata, status, violations,
    startMonitoring, stopMonitoring, updateSettings, reloadZones,
  }
}
