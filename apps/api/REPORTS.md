# Indicadores de gestión (HU15)

Solo rol `gerencia`. Módulo de solo lectura `src/reports/`; cada consulta queda auditada.

- `GET /api/reports/specialties`: lista `{id, nombre}` para el filtro.
- `GET /api/reports/indicators?desde=YYYY-MM-DD&hasta=YYYY-MM-DD&especialidadId=`: fechas locales
  America/Lima (UTC-5), `hasta` inclusive, máximo 92 días. Devuelve una fila por especialidad y un `total`.

## Fórmulas (por especialidad; el total suma numeradores y denominadores)

- `citas`: citas con inicio en el rango y estado distinto de `cancelada`.
- `atendidas` / `noAsistio`: citas con estado `atendida` / `no_asistio`.
- `inasistenciaPct = noAsistio / (atendidas + noAsistio) * 100`; `null` si el denominador es 0.
- `ocupacionPct = minutos reservados / minutos de capacidad * 100`.
  - Minutos reservados: suma de `fechaHoraFin - fechaHoraInicio` de las citas no canceladas.
  - Capacidad: por cada día del rango y cada `horario_medico` con ese día ISO de la semana,
    `horaFin - horaInicio`. `null` si no hay capacidad.
- `esperaPromedioMin`: promedio de `consulta.fechaHora - cita.llegadaEn` en minutos, solo citas
  atendidas con llegada y consulta; `null` si no hay ninguna.

Porcentajes y minutos se redondean a 1 decimal.

## Alcance y límites

- La capacidad no descuenta feriados ni ausencias: el sistema no los modela.
- `no_asistio` se asigna hoy al consultar el portal del paciente (citas vencidas sin llegada);
  no existe un proceso automático ni una acción de admisión. Mientras no se consulte el portal,
  esas citas siguen como programadas y no cuentan como inasistencia.
