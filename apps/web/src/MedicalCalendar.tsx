import { useCallback, useEffect, useRef, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import listPlugin from '@fullcalendar/list'
import luxonPlugin from '@fullcalendar/luxon3'
import esLocale from '@fullcalendar/core/locales/es'
import { api, ApiError } from './api'
import type { Session } from './api'
import './MedicalCalendar.css'

type Appointment = {
  id: number; inicio: string; fin: string
  estado: 'programada' | 'confirmada' | 'reprogramada'
  modalidad: string; llegadaEn: string | null; preparacionCompletadaEn: string | null
  paciente: { id: number; nombres: string; apellidos: string; tipoDocumento: string; numeroDocumento: string }
  especialidad: string
}
const labels = { programada: 'Programada', confirmada: 'Confirmada', reprogramada: 'Reprogramada' }
const colors = { programada: '#245f85', confirmada: '#176b50', reprogramada: '#79500f' }
const localDate = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10)
const dateTime = (value: string) => new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima', dateStyle: 'full', timeStyle: 'short',
}).format(new Date(value))
const time = (value: string) => new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit', hour12: false,
}).format(new Date(value))

export function MedicalCalendar({ session, onExpired }: { session: Session; onExpired: () => void }) {
  const calendar = useRef<FullCalendar>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const request = useRef<AbortController | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [count, setCount] = useState(0)
  const [selected, setSelected] = useState<Appointment | null>(null)
  const [date, setDate] = useState(localDate)
  const [initialView] = useState(() => window.matchMedia('(max-width: 700px)').matches ? 'listMonth' : 'dayGridMonth')
  const loadEvents = useCallback(async (range: { startStr: string; endStr: string }) => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setError('')
    try {
      const params = new URLSearchParams({ desde: range.startStr.slice(0, 10), hasta: range.endStr.slice(0, 10) })
      const data = await api<{ citas: Appointment[] }>(`/agenda/medical-calendar?${params}`, {
        token: session.token, signal: controller.signal,
      })
      if (controller.signal.aborted) return []
      setCount(data.citas.length)
      setSelected(previous => previous ? data.citas.find(item => item.id === previous.id) ?? null : null)
      return data.citas.map(appointment => ({
        id: String(appointment.id), start: appointment.inicio, end: appointment.fin,
        title: `${appointment.paciente.nombres} ${appointment.paciente.apellidos}`,
        backgroundColor: colors[appointment.estado], borderColor: colors[appointment.estado],
        extendedProps: { appointment },
      }))
    } catch (cause) {
      if (!controller.signal.aborted) {
        setCount(0)
        setSelected(null)
        if (cause instanceof ApiError && cause.status === 401) onExpired()
        else setError('No pudimos cargar tu agenda. Intenta actualizar las citas.')
      }
      return []
    }
  }, [session.token, onExpired])
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') calendar.current?.getApi().refetchEvents()
    }
    const timer = setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
      request.current?.abort()
    }
  }, [])
  useEffect(() => {
    if (selected) dialog.current?.showModal()
    else dialog.current?.close()
  }, [selected])
  return <section className="medical-panel medical-calendar" aria-labelledby="medical-calendar-title">
    <div className="medical-calendar-heading">
      <div><p className="eyebrow">PLANIFICA TUS ATENCIONES</p><h2 id="medical-calendar-title">Mi agenda</h2>
        <p>Tus citas programadas, confirmadas y reprogramadas. Hora de Lima.</p></div>
      <button className="secondary" disabled={loading} onClick={() => calendar.current?.getApi().refetchEvents()}>Actualizar citas</button>
    </div>
    <div className="medical-calendar-controls">
      <label>Ir a fecha<input type="date" value={date} onChange={event => {
        setDate(event.target.value)
        if (event.target.value) calendar.current?.getApi().gotoDate(event.target.value)
      }} /></label>
      <div className="medical-calendar-legend" aria-label="Estados de citas">
        {Object.entries(labels).map(([key, label]) => <span key={key}><i style={{ background: colors[key as keyof typeof colors] }} />{label}</span>)}
      </div>
    </div>
    <p role="status" aria-live="polite">{loading ? 'Cargando agenda…' : error ? 'Agenda no disponible.' : `${count} ${count === 1 ? 'cita' : 'citas'} en el período visible.`}</p>
    {error && <p className="notice error" role="alert">{error}</p>}
    <FullCalendar ref={calendar} plugins={[dayGridPlugin, timeGridPlugin, listPlugin, luxonPlugin]}
      locale={esLocale} timeZone="America/Lima" initialDate={localDate()} initialView={initialView}
      headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,timeGridDay,listMonth' }}
      buttonText={{ today: 'Hoy', month: 'Mes', week: 'Semana', day: 'Día', list: 'Lista' }}
      buttonHints={{ prev: 'Período anterior', next: 'Período siguiente', today: 'Ir a hoy' }}
      firstDay={1} height="auto" fixedWeekCount={false} dayMaxEvents={3}
      datesSet={info => setDate(new Date(info.view.calendar.getDate().getTime() - 5 * 3600000).toISOString().slice(0, 10))}
      slotMinTime="00:00:00" slotMaxTime="24:00:00" scrollTime="08:00:00" allDaySlot={false}
      nowIndicator displayEventEnd eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
      slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
      editable={false} eventInteractive events={loadEvents} loading={setLoading}
      noEventsContent={error ? 'No se pudo consultar la agenda.' : 'No tienes citas programadas en este período.'}
      eventClick={info => setSelected(info.event.extendedProps.appointment as Appointment)}
      eventDidMount={info => {
        const appointment = info.event.extendedProps.appointment as Appointment
        info.el.setAttribute('aria-label', `${info.event.title}, ${dateTime(appointment.inicio)}, ${labels[appointment.estado]}`)
        info.el.title = `${labels[appointment.estado]} · ${appointment.especialidad}`
      }}
    />
    <dialog ref={dialog} className="medical-calendar-dialog" aria-labelledby="calendar-detail-title" onCancel={() => setSelected(null)} onClose={() => setSelected(null)}>
      {selected && <>
        <div className="medical-calendar-heading"><h2 id="calendar-detail-title">Detalle de la cita #{selected.id}</h2>
          <button className="secondary" onClick={() => setSelected(null)} aria-label="Cerrar detalle de cita">Cerrar</button></div>
        <h3>{selected.paciente.nombres} {selected.paciente.apellidos}</h3>
        <p>{selected.paciente.tipoDocumento}: {selected.paciente.numeroDocumento}</p>
        <dl><dt>Fecha y hora</dt><dd>{dateTime(selected.inicio)} – {time(selected.fin)} (Lima)</dd>
          <dt>Especialidad</dt><dd>{selected.especialidad}</dd>
          <dt>Estado</dt><dd>{labels[selected.estado]}</dd>
          <dt>Modalidad</dt><dd>{selected.modalidad === 'presencial' ? 'Presencial' : 'Virtual'}</dd>
          <dt>Preparación</dt><dd>{selected.preparacionCompletadaEn ? 'Triaje completado' : selected.llegadaEn ? 'Llegada registrada · pendiente de triaje' : 'Pendiente de llegada'}</dd></dl>
      </>}
    </dialog>
  </section>
}
