-- MVP: extend existing evening schedules from 8 p.m. to 10 p.m. (America/Lima).
-- TIME columns store local wall-clock hours; no timezone conversion is needed.
-- Preserve morning blocks, appointment durations, and existing appointments.
UPDATE horario_medico
SET hora_fin = TIME '22:00:00'
WHERE hora_fin = TIME '20:00:00';
