# Protocolo de prueba de usabilidad: RNF04 (SIGES SR)

**Estado:** pendiente de ejecución. Los resultados están en blanco y no se han registrado sesiones.

## 1. Objetivo

Verificar que una persona de admisión sin experiencia previa en el sistema puede completar el flujo de agendamiento (buscar o registrar paciente, reservar, reprogramar y registrar llegada) **sin soporte técnico**.

Requisito (RNF04): la interfaz de registro de citas e historia clínica debe permitir que un usuario de admisión sin experiencia previa complete el flujo de agendamiento sin soporte técnico.
Criterio de aceptación: **100 % de éxito sin soporte**, según `entregables/semana-8/sprint-1.md` (sección 5.4, atributo de usabilidad).

## 2. Participantes

Se buscan 3 participantes, uno por nivel de alfabetización digital. Ninguno ha usado SIGES SR ni otro sistema de citas clínicas.

| Código | Nivel | Perfil de referencia |
|---|---|---|
| P1 | Bajo | Usa el teléfono sobre todo para mensajería. Pocas veces usa formularios web o programas de escritorio. |
| P2 | Medio | Usa con frecuencia programas de oficina y formularios web. No ha usado un sistema clínico. |
| P3 | Alto | Usa con frecuencia aplicaciones web y sistemas administrativos. |

El nivel se asigna con una breve encuesta previa de autovaloración. No se registran nombres ni datos personales; los participantes se identifican solo como P1, P2 y P3.

## 3. Entorno y datos de prueba

- **Equipo:** computador de escritorio o portátil con Google Chrome o Microsoft Edge actualizados, pantalla de al menos 1366 px de ancho, mouse y teclado.
- **Aplicación:** entorno de pruebas con datos ficticios. Con Docker, la web está en `http://localhost:8080`; sin Docker, en el `npm run dev` de `apps/web`. Las cuentas de demostración se crean con `npm run db:seed:demo` (ver `docs/DOCKER-CI.md`) usando la variable `DEMO_PASSWORD`. La contraseña no se escribe en este protocolo ni en las notas. El participante inicia sesión con la cuenta de **admisión** de demostración.
- **Restauración:** antes de cada sesión, la base de datos vuelve al estado inicial de prueba.
- **Datos ficticios** (no son personas reales):

| Dato | Valor |
|---|---|
| Paciente existente | DNI `00000001`, nombres "Paciente Prueba Uno" |
| Paciente nuevo (T2) | DNI `00000099` (no existe en el sistema). Tarjeta de tarea: nombres "Paciente Prueba", apellidos "Dos Ficticio", fecha de nacimiento `01/01/1990`, sexo Femenino, teléfono `900000099`, correo `prueba99@example.com`. Dirección no se pide. |
| Especialidad y médico (T3) | Una especialidad y un médico con horarios habilitados, fijados antes de la sesión y escritos en la tarjeta de tarea. |
| Cita de hoy (T5) | Cita presencial de `00000001` para el día de la sesión, en estado que permite registrar llegada. |
| Turnos disponibles (T3, T4) | Al menos dos turnos futuros distintos del mismo médico. |

## 4. Tareas y criterios de éxito

El moderador lee cada tarea en voz alta, tal como aparece aquí. No da pistas.

| Tarea | Enunciado para el participante | Éxito si y solo si |
|---|---|---|
| **T1** Buscar paciente por DNI | "Busca al paciente con DNI 00000001 y ábrelo para atender su cita." | En **Reservar cita**, se escribe el DNI en **Buscar paciente**, se pulsa **Buscar** y el bloque **Paciente seleccionado** muestra el paciente correcto. |
| **T2** Registrar paciente nuevo | "Busca el DNI 00000099. Si no aparece, regístralo con los datos de la tarjeta y déjalo seleccionado." | Tras no encontrarlo, se abre **Registrar nuevo paciente**, se completan los campos obligatorios con la tarjeta, se pulsa **Guardar paciente** y aparece el aviso de paciente registrado y seleccionado. |
| **T3** Reservar cita | "Reserva una cita para este paciente con la especialidad y el médico de la tarjeta, en el turno que elijas." | Se eligen **Especialidad** y **Médico**, se pulsa **Consultar turnos**, se elige un turno de **Turnos disponibles** y se pulsa **Confirmar reserva**. La cita queda creada con el paciente, médico y horario correctos. |
| **T4** Reprogramar con motivo | "Cambia la cita que acabas de reservar a otro turno. El motivo es: 'Paciente solicitó otro horario'." | En **Citas del día** se busca la cita, se pulsa **Reprogramar**, se elige **Nueva fecha** y un **Nuevo turno (Lima)** distinto del original, se escribe el motivo en **Motivo de la reprogramación (obligatorio)** y se pulsa **Confirmar reprogramación**. La lista muestra la nueva fecha y hora. |
| **T5** Registrar llegada | "El paciente 00000001 acaba de llegar. Regístrale la llegada." | Con la fecha de hoy seleccionada en **Fecha de las citas**, se pulsa **Registrar llegada** en la cita de `00000001`, se pulsa **Confirmar llegada** y la cita muestra la llegada registrada (desaparece el botón **Registrar llegada**). |

Las tareas se hacen en orden. T4 usa la cita creada en T3.

**Errores** se cuentan como acciones que no llevan al resultado esperado y que el participante debe corregir: clic en un elemento equivocado, un dato rechazado por un mensaje de validación, una búsqueda o selección equivocada, o un paso que se repite. No cuentan los fallos del sistema (ver sección 6).

## 5. Métricas

| Métrica | Definición |
|---|---|
| Éxito | Sí / No, según el criterio de cada tarea. |
| Errores | Número de errores (definidos arriba) durante la tarea. |
| Tiempo | Segundos desde la lectura de la tarea hasta el estado de éxito. Límite: 5 minutos; si se excede, la tarea es **No**. |
| Ayuda | Número de intervenciones del moderador o de soporte. Para ser exitosa, la tarea debe tener **0** intervenciones. |
| SEQ | Pregunta única al terminar cada tarea: "En general, ¿qué tan fácil o difícil te resultó completar esta tarea?" Escala de 1 (muy difícil) a 7 (muy fácil). |

## 6. Guion del moderador

**Antes de empezar**

1. Presentar la prueba: "Vamos a probar el sistema, no a ti. No hay respuestas correctas o incorrectas. Si algo no está claro, es un problema del sistema."
2. Leer el consentimiento (sección 9) y obtener la aceptación verbal.
3. Pedir pensar en voz alta: "Mientras trabajas, di en voz alta lo que estás mirando, lo que piensas hacer y lo que esperas que pase."

**Durante las tareas**

4. Leer el enunciado de la tarea. Iniciar el cronómetro.
5. Regla de no dar pistas: si el participante pregunta cómo hacer algo, responder: "¿Qué esperarías que hiciera ahora?" No señalar botones, no leer etiquetas de pantalla por él y no confirmar aciertos durante la tarea.
6. Si el participante lleva más de 2 minutos sin avanzar, preguntar: "¿Qué estás intentando hacer?" Esa es la única intervención permitida, y cuenta como ayuda.
7. Si el sistema falla (página en blanco, error de conexión, sesión cerrada), reiniciar la página o la sesión. Anotar la incidencia como **fallo del sistema**; no cuenta como error del participante, pero la tarea se marca como **No** si ya no puede terminarse.
8. Anotar cada acción relevante, error y frase de pensamiento en voz alta.

**Después de cada tarea**

9. Detener el cronómetro. Registrar éxito, errores, tiempo y ayuda. Hacer la pregunta SEQ.

**Cierre**

10. Preguntar de forma abierta: "¿Qué fue lo más difícil? ¿Qué cambiarías?" Agradecer la participación.

## 7. Registro de resultados

**Resultados: pendiente de ejecución.** Completar después de cada sesión. Éxito: Sí/No. Errores y ayuda: números enteros. Tiempo: segundos. SEQ: 1 a 7.

| Participante | Nivel | Tarea | Éxito (Sí/No) | Errores (n) | Tiempo (s) | Ayuda (n) | SEQ (1-7) |
|---|---|---|---|---|---|---|---|
| P1 | Bajo | T1 | | | | | |
| P1 | Bajo | T2 | | | | | |
| P1 | Bajo | T3 | | | | | |
| P1 | Bajo | T4 | | | | | |
| P1 | Bajo | T5 | | | | | |
| P2 | Medio | T1 | | | | | |
| P2 | Medio | T2 | | | | | |
| P2 | Medio | T3 | | | | | |
| P2 | Medio | T4 | | | | | |
| P2 | Medio | T5 | | | | | |
| P3 | Alto | T1 | | | | | |
| P3 | Alto | T2 | | | | | |
| P3 | Alto | T3 | | | | | |
| P3 | Alto | T4 | | | | | |
| P3 | Alto | T5 | | | | | |

**Resumen (completar al final):** éxito sin soporte = ___ de 15 intentos (___ %). Criterio: 100 %.

## 8. Criterio de aceptación

RNF04 se cumple si **los 3 participantes completan T1 a T5 (15 de 15 intentos) con éxito y sin ayuda**. Si alguna tarea falla, el requisito no se da por cumplido: se documenta la causa, se corrige la interfaz y se repite la prueba con participantes nuevos. No se cambia el criterio para aprobar el resultado.

## 9. Nota de consentimiento

Se pide participar en una prueba del sistema SIGES SR. Los datos son ficticios: no se usan historias clínicas ni datos de pacientes reales. Los resultados se registran de forma anónima con los códigos P1, P2 y P3. La participación es voluntaria y puede retirarse en cualquier momento sin consecuencias. Si se graba la pantalla, se hace solo con autorización expresa del participante.
