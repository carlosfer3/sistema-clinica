import { useEffect, useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import { api, ApiError } from './api'
import type { Session } from './api'

type Order = {
  id: number
  estado: 'pendiente' | 'completada'
  solicitadaEn: string
  indicaciones: string | null
  items: { estudio: { id: number; nombre: string; tipo: string } }[]
  resultado: { texto: string; registradoEn: string } | null
  solicitante: { nombres: string; apellidos: string }
  paciente: { tipoDocumento: string; numeroDocumento: string; nombres: string; apellidos: string }
}
type Tray = { ordenes: Order[]; pagina: number; hayMas: boolean }
const date = (value: string) => new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))

export function Laboratory({ session, onExpired, onBusyChange }: { session: Session; onExpired: () => void; onBusyChange: (busy: boolean) => void }) {
  const [estado, setEstado] = useState<'pendiente' | 'completada'>('pendiente')
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [tray, setTray] = useState<Tray | null>(null)
  const [selected, setSelected] = useState<Order | null>(null)
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const lock = useRef(false)
  useEffect(() => {
    const controller = new AbortController()
    api<Tray>(`/laboratory/orders?estado=${estado}&pagina=${page}&limite=20`, { token: session.token, signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setTray(data) })
      .catch(cause => {
        if (controller.signal.aborted) return
        if (cause instanceof ApiError && cause.status === 401) onExpired()
        else setError('No se pudo cargar la bandeja de órdenes.')
      })
    return () => controller.abort()
  }, [estado, page, revision, session.token, onExpired])
  function reload() { setTray(null); setError(''); setRevision(v => v + 1) }
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || !texto.trim() || lock.current) return
    lock.current = true; setSaving(true); onBusyChange(true); setError('')
    try {
      await api(`/laboratory/orders/${selected.id}/results`, { token: session.token, body: { texto: texto.trim() } })
      setNotice(`Resultado de la orden #${selected.id} registrado. La orden está completada.`)
      setSelected(null); reload()
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) onExpired()
      else if (cause instanceof ApiError && cause.status === 409) { setSelected(null); setError('La orden ya tenía un resultado registrado.'); reload() }
      else setError('No se pudo registrar el resultado. Revisa el texto y vuelve a intentar.')
    } finally { lock.current = false; setSaving(false); onBusyChange(false) }
  }
  return <section>
    <h2>Bandeja de laboratorio</h2>
    <p>Órdenes de laboratorio e imágenes solicitadas desde la consulta. Horario de Lima.</p>
    <div className="daily-pagination">
      <label htmlFor="lab-estado">Estado</label>
      <select id="lab-estado" value={estado} disabled={saving} onChange={e => { setEstado(e.target.value as 'pendiente' | 'completada'); setPage(1); setSelected(null); reload() }}>
        <option value="pendiente">Pendientes</option>
        <option value="completada">Completadas</option>
      </select>
      <button className="secondary" disabled={saving} onClick={reload}>Actualizar bandeja</button>
    </div>
    {notice && <p role="status" className="notice success">{notice}</p>}
    {error && <p role="alert" className="notice error">{error}</p>}
    {!tray ? !error && <p role="status">Cargando órdenes…</p> : <div className="daily-table-wrap">
      <table className="daily-table"><thead><tr><th>Orden</th><th>Paciente</th><th>Documento</th><th>Estudios</th><th>Solicitante</th><th>Fecha</th><th>{estado === 'pendiente' ? 'Acciones' : 'Resultado'}</th></tr></thead>
        <tbody>{tray.ordenes.map(o => <tr key={o.id}>
          <td data-label="Orden">#{o.id}</td>
          <td data-label="Paciente">{o.paciente.nombres} {o.paciente.apellidos}</td>
          <td data-label="Documento">{o.paciente.tipoDocumento} {o.paciente.numeroDocumento}</td>
          <td data-label="Estudios">{o.items.map(i => i.estudio.nombre).join(', ')}{o.indicaciones && <p>{o.indicaciones}</p>}</td>
          <td data-label="Solicitante">{o.solicitante.nombres} {o.solicitante.apellidos}</td>
          <td data-label="Fecha">{date(o.solicitadaEn)}</td>
          <td data-label={estado === 'pendiente' ? 'Acciones' : 'Resultado'}>{o.resultado ? <p>{o.resultado.texto}</p> : <button className="primary" disabled={saving} onClick={() => { setSelected(o); setTexto(''); setNotice(''); setError('') }}>Registrar resultado</button>}</td>
        </tr>)}</tbody>
      </table>
      {!tray.ordenes.length && <p className="empty">No hay órdenes {estado === 'pendiente' ? 'pendientes' : 'completadas'}.</p>}
      <nav className="daily-pagination" aria-label="Páginas de la bandeja"><button className="secondary" disabled={page === 1} onClick={() => { setPage(page - 1); reload() }}>Anterior</button><span>Página {page}</span><button className="secondary" disabled={!tray.hayMas} onClick={() => { setPage(page + 1); reload() }}>Siguiente</button></nav>
    </div>}
    {selected && <form className="card" onSubmit={e => void submit(e)} aria-labelledby="lab-result-title">
      <h2 id="lab-result-title">Resultado de la orden #{selected.id}</h2>
      <p>{selected.paciente.nombres} {selected.paciente.apellidos} · {selected.items.map(i => i.estudio.nombre).join(', ')}</p>
      <label htmlFor="lab-result">Resultado (valores y referencias)</label>
      <textarea id="lab-result" required maxLength={5000} rows={5} value={texto} disabled={saving} onChange={e => setTexto(e.target.value)} />
      <div className="daily-pagination"><button type="button" className="secondary" disabled={saving} onClick={() => setSelected(null)}>Cancelar</button><button className="primary" disabled={saving || !texto.trim()}>{saving ? 'Guardando…' : 'Guardar resultado'}</button></div>
    </form>}
  </section>
}
