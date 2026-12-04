-- RNF01 pide hasta 8 000 pacientes: el formato P001-P999 se agotaba en 999.
-- Se conservan los códigos de 3 dígitos; al agotarse un prefijo se emiten códigos de 6 dígitos.
ALTER TABLE actor_codigo_reservado DROP CONSTRAINT actor_codigo_reservado_codigo_check;
ALTER TABLE actor_codigo_reservado ALTER COLUMN codigo TYPE VARCHAR(7);
ALTER TABLE actor_codigo_reservado ADD CONSTRAINT actor_codigo_reservado_codigo_check
  CHECK (codigo ~ '^[PEDALCGT]([0-9]{3}|[0-9]{6})$');
ALTER TABLE usuario ALTER COLUMN codigo TYPE VARCHAR(7);
ALTER TABLE paciente ALTER COLUMN codigo TYPE VARCHAR(7);
ALTER TABLE medico ALTER COLUMN codigo TYPE VARCHAR(7);

CREATE OR REPLACE FUNCTION generar_codigo_actor(prefijo TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE candidato TEXT; intentos INTEGER := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(81724, ascii(prefijo));
  IF (SELECT count(*) FROM actor_codigo_reservado WHERE left(codigo, 1) = prefijo AND length(codigo) = 4) >= 999 THEN
    LOOP
      candidato := prefijo || lpad((1 + floor(random() * 999999)::integer)::text, 6, '0');
      INSERT INTO actor_codigo_reservado(codigo) VALUES (candidato) ON CONFLICT DO NOTHING;
      IF FOUND THEN RETURN candidato; END IF;
    END LOOP;
  END IF;
  LOOP
    candidato := prefijo || lpad((1 + floor(random() * 999)::integer)::text, 3, '0');
    INSERT INTO actor_codigo_reservado(codigo) VALUES (candidato) ON CONFLICT DO NOTHING;
    IF FOUND THEN RETURN candidato; END IF;
    intentos := intentos + 1;
    IF intentos >= 100 THEN
      SELECT prefijo || lpad(n::text, 3, '0') INTO candidato
      FROM generate_series(1, 999) n
      WHERE NOT EXISTS (SELECT 1 FROM actor_codigo_reservado r WHERE r.codigo = prefijo || lpad(n::text, 3, '0'))
      ORDER BY random() LIMIT 1;
      INSERT INTO actor_codigo_reservado(codigo) VALUES (candidato);
      RETURN candidato;
    END IF;
  END LOOP;
END;
$$;
