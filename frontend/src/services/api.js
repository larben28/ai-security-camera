const BASE = '/api'

async function request(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...opts.headers },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error(err.error || res.statusText)
  }
  if (res.status === 204) return null
  return res.json()
}

export const api = {
  // Zones
  getZones:        ()        => request('/zones/'),
  createZone:      (data)    => request('/zones/', { method: 'POST', body: data }),
  updateZone:      (id, d)   => request(`/zones/${id}/`, { method: 'PUT', body: d }),
  deleteZone:      (id)      => request(`/zones/${id}/`, { method: 'DELETE' }),

  // Violations
  getViolations:   (p = {})  => request(`/violations/?${new URLSearchParams(p)}`),
  resolveViolation:(id)      => request(`/violations/${id}/resolve/`, { method: 'PUT' }),

  // Statistics
  getStatistics:   (days=7)  => request(`/statistics/?days=${days}`),

  // Settings
  getSettings:     ()        => request('/settings/'),
  updateSettings:  (d)       => request('/settings/', { method: 'PUT', body: d }),

  // Recordings
  getRecordings:   ()        => request('/recordings/'),
  deleteRecording: (fn)      => request(`/recordings/${fn}/`, { method: 'DELETE' }),

  // System
  getStatus:       ()        => request('/status/'),
  getCameras:      ()        => request('/cameras/'),
}
