CREATE TABLE lectura_notificacion (
  usuario_id INTEGER NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  notificacion_id VARCHAR(64) NOT NULL,
  leida_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, notificacion_id)
);
