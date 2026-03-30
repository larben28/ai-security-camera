import { Routes, Route } from 'react-router-dom'
import Layout from './components/layout/Layout'
import DashboardPage from './pages/DashboardPage'
import MonitorPage from './pages/MonitorPage'
import ZonesPage from './pages/ZonesPage'
import ViolationsPage from './pages/ViolationsPage'
import RecordingsPage from './pages/RecordingsPage'
import SettingsPage from './pages/SettingsPage'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="monitor" element={<MonitorPage />} />
        <Route path="zones" element={<ZonesPage />} />
        <Route path="violations" element={<ViolationsPage />} />
        <Route path="recordings" element={<RecordingsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  )
}
