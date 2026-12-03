# Indicadores de gestión (HU15)

Solo rol `gerencia`. Módulo de solo lectura `src/reports/`; cada consulta queda auditada.

- `GET /api/reports/specialties`: lista `{id, nombre}` para el filtro.
- `GET /api/reports/indicators?desde=YYYY-MM-DD&hasta=YYYY-MM-DD&especialidadId=`: fechas locales
  America/Lima (UTC-5), `hasta` inclusive, máximo 92 días. Devuelve una fila por especialidad y un `total`.

## Fórmulas (por especialidad; el total suma numeradores y denominadores)

- `citas`: citas con inicio en el rango y estado distinto de `cancelada` y de `pendiente_confirmacion` (las solicitudes del portal sin confirmar no ocupan agenda).
- `atendidas`: citas con estado `atendida`. `noAsistio`: estado `no_asistio` o cita ya terminada (programada, confirmada o reprogramada) sin llegada registrada. Se cuenta al final del turno, no al inicio, para no marcar a quien llega tarde.
- `inasistenciaPct = noAsistio / (atendidas + noAsistio) * 100`; `null` si el denominador es 0.
- `ocupacionPct = minutos reservados / minutos de capacidad * 100`.
  - Minutos reservados: suma de `fechaHoraFin - fechaHoraInicio` de esas mismas citas.
  - Capacidad: por cada día del rango y cada `horario_medico` con ese día ISO de la semana, solo de médicos y consultorios activos (igual que la agenda),
    `horaFin - horaInicio`. `null` si no hay capacidad.
- `esperaPromedioMin`: promedio de `consulta.fechaHora - cita.llegadaEn` en minutos, solo citas
  atendidas con llegada y consulta; `null` si no hay ninguna.

Porcentajes y minutos se redondean a 1 decimal.

## Alcance y límites

- La capacidad no descuenta feriados ni ausencias: el sistema no los modela.
- El estado `no_asistio` solo se persiste cuando el paciente abre su portal; por eso el reporte deriva la inasistencia de las citas vencidas sin llegada y no depende de esa actualización.
