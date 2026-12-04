import { PatientLogin } from './PatientLogin'
import { Cashier } from './Cashier'
import { PatientPortal } from './PatientPortal'
import { Medical } from './Medical'
import { Nursing } from './Nursing'
import { Laboratory } from './Laboratory'
import { Admission } from './Admission'
import { Reports } from './Reports'
import { useCallback, useEffect, useState } from 'react'
import { Login } from './Login'
import type { Session } from './api'
import { api } from './api'
import './App.css'
import './Typography.css'

function App() {
  const patientAccess = /^\/pacientes(?:\/login)?\/?$/.test(window.location.pathname)
  const [session, updateSession] = useState<Session | null>(null)
  const [storedToken] = useState(() => {
    if (patientAccess) return null
    try { return sessionStorage.getItem('siges.staff.token') } catch { return null }
  })
  const [restoring, setRestoring] = useState(Boolean(storedToken))
  const setSession = useCallback((value: Session | null) => {
    updateSession(value)
    try {
      if (value && value.user.rol !== 'paciente') sessionStorage.setItem('siges.staff.token', value.token)
      else sessionStorage.removeItem('siges.staff.token')
    } catch { /* The session can still work in memory when storage is unavailable. */ }
  }, [])
  useEffect(() => {
    if (patientAccess) return
    const controller = new AbortController()
    const token = storedToken
    if (!token) return
    api<Session['user']>('/auth/me', { token, signal: controller.signal })
      .then(user => {
        if (controller.signal.aborted) return
        if (['admision', 'enfermeria', 'medico', 'cajero', 'laboratorio', 'gerencia'].includes(user.rol)) setSession({ token, user })
        else setSession(null)
      })
      .catch(() => { if (!controller.signal.aborted) setSession(null) })
      .finally(() => { if (!controller.signal.aborted) setRestoring(false) })
    return () => controller.abort()
  }, [patientAccess, setSession, storedToken])
  const [booking, setBooking] = useState(false)
  const [expired, setExpired] = useState(false)
  const [medicalSection, setMedicalSection] = useState('Pacientes preparados')
  const onExpired = useCallback(() => { setSession(null); setBooking(false); setExpired(true) }, [setSession])
  useEffect(() => { document.title = patientAccess ? 'Acceso Pacientes | Clínica San Rafael S.A.C.' : 'Personal | Clínica San Rafael' }, [patientAccess])
  if (restoring) return <main><p role="status">Restaurando sesión…</p></main>
  if (!session && patientAccess) return <PatientLogin expired={expired} onLogin={value => { setExpired(false); setSession(value) }} />
  if (session?.user.rol === 'paciente') return <PatientPortal session={session} onExpired={onExpired} onLogout={() => { setSession(null); setExpired(false) }} />
  if (session?.user.rol === 'admision') return <Admission session={session} onExpired={onExpired} onLogout={() => { setSession(null); setExpired(false) }} />
  return (
    <div className="app">
      <header className="topbar">
        {session?.user.rol === 'medico' && <div className="medical-topbar-title"><h1 id="medical-title">Portal del médico</h1><p>{medicalSection}</p></div>}
        {session?.user.rol !== 'medico' && <a className="brand" href="/" aria-label="Clínica San Rafael S.A.C., inicio">
          <img className="brand-logo" src="/clinic-logo.png" alt="Clínica San Rafael S.A.C." width="64" height="58" />
          <span>San Rafael S.A.C.<small>Sistema de gestión clínica</small></span>
        </a>}
        <div className="session-actions">
          <span className="badge">{session ? session.user.rol === 'cajero' ? 'Caja' : session.user.rol === 'medico' ? 'Médico' : session.user.rol === 'enfermeria' ? 'Enfermería' : session.user.rol === 'laboratorio' ? 'Laboratorio' : session.user.rol === 'gerencia' ? 'Gerencia' : 'Admisión' : 'Personal'}</span>
          {session && <button className="secondary" disabled={booking} onClick={() => { setSession(null); setExpired(false) }}>Cerrar sesión</button>}
        </div>
      </header>
      <main>
        {!session ? <>{expired && <p role="alert" className="notice error">Tu sesión venció o perdió acceso. Inicia sesión nuevamente.</p>}<Login onLogin={value => { setExpired(false); setSession(value) }} /></> : session.user.rol === 'cajero' ? <Cashier session={session} onExpired={onExpired} onBusyChange={setBooking} /> : session.user.rol === 'medico' ? <Medical session={session} onExpired={onExpired} onBusyChange={setBooking} onSectionChange={setMedicalSection} /> : session.user.rol === 'enfermeria' ? <Nursing session={session} onExpired={onExpired} onBusyChange={setBooking} /> : session.user.rol === 'gerencia' ? <Reports session={session} onExpired={onExpired} /> : session.user.rol === 'laboratorio' ? <Laboratory session={session} onExpired={onExpired} onBusyChange={setBooking} /> : <p>Tu cuenta no tiene un módulo habilitado.</p>}
      </main>
      <footer>SIGES SR · Clínica San Rafael<span>Uso exclusivo del personal autorizado</span></footer>
    </div>
  )
}

export default App
