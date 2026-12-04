-- HU14: convenio del paciente y tarifa por especialidad. Copago = precio - cobertura.
CREATE TABLE convenio (
  id SMALLINT PRIMARY KEY,
  nombre VARCHAR(60) NOT NULL UNIQUE,
  tipo VARCHAR(12) NOT NULL CHECK (tipo IN ('particular', 'eps', 'soat')),
  cobertura_pct SMALLINT NOT NULL CHECK (cobertura_pct BETWEEN 0 AND 100)
);
-- Nombres y coberturas ficticios para demostración.
INSERT INTO convenio (id, nombre, tipo, cobertura_pct) VALUES
  (1, 'Particular', 'particular', 0),
  (2, 'EPS Andina', 'eps', 80),
  (3, 'EPS Pacífico Sur', 'eps', 80),
  (4, 'EPS Salud Total', 'eps', 70),
  (5, 'EPS Vida Plena', 'eps', 75),
  (6, 'EPS Horizonte', 'eps', 90),
  (7, 'SOAT', 'soat', 100);

ALTER TABLE especialidad ADD COLUMN tarifa_centimos INTEGER NOT NULL DEFAULT 12000 CHECK (tarifa_centimos > 0);
ALTER TABLE paciente ADD COLUMN convenio_id SMALLINT NOT NULL DEFAULT 1 REFERENCES convenio(id);

ALTER TABLE cobro
  ADD COLUMN cita_id INTEGER UNIQUE REFERENCES cita(id),
  ADD COLUMN convenio_id SMALLINT REFERENCES convenio(id),
  ADD COLUMN precio_centimos INTEGER CHECK (precio_centimos > 0),
  ADD CONSTRAINT ck_cobro_cita_tarifa CHECK (cita_id IS NULL OR (convenio_id IS NOT NULL AND precio_centimos >= monto_centimos));
