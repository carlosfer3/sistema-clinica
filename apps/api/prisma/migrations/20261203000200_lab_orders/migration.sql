CREATE TABLE estudio (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(150) NOT NULL UNIQUE CHECK (length(btrim(nombre)) > 0),
  tipo VARCHAR(15) NOT NULL CHECK (tipo IN ('laboratorio', 'imagenes'))
);
INSERT INTO estudio (nombre, tipo) VALUES
  ('Hemograma completo', 'laboratorio'),
  ('Glucosa en ayunas', 'laboratorio'),
  ('Perfil lipídico', 'laboratorio'),
  ('Creatinina sérica', 'laboratorio'),
  ('Urea', 'laboratorio'),
  ('Examen completo de orina', 'laboratorio'),
  ('Hemoglobina glicosilada', 'laboratorio'),
  ('Perfil hepático', 'laboratorio'),
  ('TSH', 'laboratorio'),
  ('Proteína C reactiva', 'laboratorio'),
  ('Radiografía de tórax', 'imagenes'),
  ('Ecografía abdominal', 'imagenes'),
  ('Electrocardiograma', 'imagenes'),
  ('Tomografía de cráneo', 'imagenes'),
  ('Ecografía pélvica', 'imagenes');

CREATE TABLE orden_estudio (
  id SERIAL PRIMARY KEY,
  consulta_id INTEGER NOT NULL REFERENCES consulta(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  solicitada_por INTEGER NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  solicitada_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  estado VARCHAR(15) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'completada')),
  indicaciones VARCHAR(500)
);
CREATE INDEX orden_estudio_consulta_id_idx ON orden_estudio(consulta_id);
CREATE INDEX orden_estudio_estado_solicitada_en_idx ON orden_estudio(estado, solicitada_en);

CREATE TABLE orden_item (
  id SERIAL PRIMARY KEY,
  orden_id INTEGER NOT NULL REFERENCES orden_estudio(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  estudio_id INTEGER NOT NULL REFERENCES estudio(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE (orden_id, estudio_id)
);

CREATE TABLE resultado (
  id SERIAL PRIMARY KEY,
  orden_id INTEGER NOT NULL UNIQUE REFERENCES orden_estudio(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  texto TEXT NOT NULL CHECK (length(btrim(texto)) > 0 AND length(texto) <= 5000),
  registrado_por INTEGER NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  registrado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Orders keep their request data; the only allowed transition is pendiente -> completada.
CREATE FUNCTION conservar_orden_estudio() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.consulta_id, NEW.solicitada_por, NEW.solicitada_en, NEW.indicaciones)
       IS DISTINCT FROM ROW(OLD.consulta_id, OLD.solicitada_por, OLD.solicitada_en, OLD.indicaciones)
     OR (OLD.estado = 'completada' AND NEW.estado <> 'completada') THEN
    RAISE EXCEPTION 'Lab orders are immutable; only pendiente -> completada is allowed';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER orden_estudio_inmutable BEFORE UPDATE ON orden_estudio FOR EACH ROW EXECUTE FUNCTION conservar_orden_estudio();
CREATE TRIGGER orden_estudio_sin_borrado BEFORE DELETE ON orden_estudio FOR EACH ROW EXECUTE FUNCTION rechazar_borrado_clinico();
CREATE TRIGGER orden_estudio_sin_truncate BEFORE TRUNCATE ON orden_estudio FOR EACH STATEMENT EXECUTE FUNCTION rechazar_borrado_clinico();
CREATE TRIGGER orden_item_inmutable BEFORE UPDATE OR DELETE ON orden_item FOR EACH ROW EXECUTE FUNCTION rechazar_borrado_clinico();
CREATE TRIGGER orden_item_sin_truncate BEFORE TRUNCATE ON orden_item FOR EACH STATEMENT EXECUTE FUNCTION rechazar_borrado_clinico();
CREATE TRIGGER resultado_inmutable BEFORE UPDATE OR DELETE ON resultado FOR EACH ROW EXECUTE FUNCTION rechazar_borrado_clinico();
CREATE TRIGGER resultado_sin_truncate BEFORE TRUNCATE ON resultado FOR EACH STATEMENT EXECUTE FUNCTION rechazar_borrado_clinico();
