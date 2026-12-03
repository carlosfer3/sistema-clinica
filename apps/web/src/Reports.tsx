import { useEffect, useState } from 'react'
import { api, ApiError } from './api'
import type { Session } from './api'
import './Reports.css'

type Indicator = { citas: number; atendidas: number; noAsistio: number; inasistenciaPct: number | null; ocupacionPct: number | null; esperaPromedioMin: number | null }
type Report = { desde: string; hasta: string; especialidades: (Indicator & { id: number; nombre: string })[]; total: Indicator }
const pct = (v: number | null) => (v === null ? 'Sin datos' : `${v.toFixed(1)} %`)
const min = (v: number | null) => (v === null ? 'Sin datos' : `${v.toFixed(1)} min`)
const daysAgo = (n: number) => new Date(Date.now() - 5 * 3600000 - n * 86400000).toISOString().slice(0, 10)

export function Reports({ session, onExpired }: { session: Session; onExpired: () => void }) {
  const [desde, setDesde] = useState(() => daysAgo(30))
  const [hasta, setHasta] = useState(() => daysAgo(0))
  const [especialidadId, setEspecialidadId] = useState('')
  const [specialties, setSpecialties] = useState<{ id: number; nombre: string }[]>([])
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api<{ id: number; nombre: string }[]>('/reports/specialties', { token: session.token })
      .then(setSpecialties)
      .catch(cause => { if (cause instanceof ApiError && cause.status === 401) onExpired() })
  }, [session.token, onExpired])
  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ desde, hasta })
    if (especialidadId) params.set('especialidadId', especialidadId)
    api<Report>(`/reports/indicators?${params}`, { token: session.token, signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) { setReport(data); setError('') } })
      .catch(cause => {
        if (controller.signal.aborted) return
        if (cause instanceof ApiError && cause.status === 401) onExpired()
        else { setReport(null); setError('No se pudieron cargar los indicadores. Revisa que el rango sea de 1 a 92 días.') }
      })
    return () => controller.abort()
  }, [desde, hasta, especialidadId, session.token, onExpired])
  const total = report?.total
  return (
    <section>
      <div className="page-heading"><h2>Indicadores de gestión</h2></div>
      <div className="report-filters">
        <div><label htmlFor="rep-desde">Desde</label><input id="rep-desde" type="date" value={desde} onChange={e => setDesde(e.target.value)} /></div>
        <div><label htmlFor="rep-hasta">Hasta</label><input id="rep-hasta" type="date" value={hasta} onChange={e => setHasta(e.target.value)} /></div>
        <div><label htmlFor="rep-esp">Especialidad</label>
          <select id="rep-esp" value={especialidadId} onChange={e => setEspecialidadId(e.target.value)}>
            <option value="">Todas</option>
            {specialties.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
          </select></div>
      </div>
      {error && <p role="alert" className="notice error">{error}</p>}
      {total && <div className="report-tiles">
        <div className="card"><strong>{pct(total.ocupacionPct)}</strong><span>Ocupación de consultorios</span></div>
        <div className="card"><strong>{min(total.esperaPromedioMin)}</strong><span>Espera promedio</span></div>
        <div className="card"><strong>{pct(total.inasistenciaPct)}</strong><span>Inasistencia</span></div>
        <div className="card"><strong>{total.citas}</strong><span>Citas no canceladas</span></div>
      </div>}
      {report && <div className="daily-table-wrap"><table className="daily-table report-table">
        <thead><tr><th>Especialidad</th><th>Citas</th><th>Atendidas</th><th>No asistió</th><th>Inasistencia</th><th>Ocupación</th><th>Espera promedio</th></tr></thead>
        <tbody>{report.especialidades.map(r => <tr key={r.id}>
          <td data-label="Especialidad">{r.nombre}</td><td data-label="Citas">{r.citas}</td><td data-label="Atendidas">{r.atendidas}</td><td data-label="No asistió">{r.noAsistio}</td>
          <td data-label="Inasistencia">{pct(r.inasistenciaPct)}</td><td data-label="Ocupación">{pct(r.ocupacionPct)}</td><td data-label="Espera promedio">{min(r.esperaPromedioMin)}</td>
        </tr>)}</tbody>
      </table></div>}
    </section>
  )
}
