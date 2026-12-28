-- PENDIENTE DE APLICAR. Ejecutar en Supabase (proyecto vjgemxbrlgacjemunbys).
-- Historial de correcciones: cada vez que el panel edita un contrato pagado se guarda aquí la
-- versión anterior, para poder demostrar qué se entregó y cuándo cambió.
-- Aditiva: no toca datos existentes. El código funciona sin ella (solo registra el faltante).

CREATE TABLE IF NOT EXISTS contrato_versiones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contrato_id UUID NOT NULL REFERENCES contratos(id) ON DELETE CASCADE,
  contract_data JSONB NOT NULL,
  motivo TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS contrato_versiones_contrato_id_idx ON contrato_versiones(contrato_id, created_at DESC);

ALTER TABLE contrato_versiones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON contrato_versiones FROM anon, authenticated;
