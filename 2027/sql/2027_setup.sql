-- ================================================================
-- MedStudents · CICLO 2027 · Supabase
-- Se corre UNA vez en SQL Editor → New query → Run (es idempotente).
-- Va en el MISMO proyecto de Supabase que el 2026B: no borra ni
-- modifica datos del 2026B. Requiere que ya existan las tablas y
-- funciones de setup_supabase.sql y blindaje_rls.sql (ms_clave_ok, ms_auth).
-- ================================================================

-- ============ 1) CICLO ACTIVO (lo usa el portal reportar.html) ============
CREATE TABLE IF NOT EXISTS ms_config (
  clave      TEXT PRIMARY KEY,
  valor      TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE ms_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ms_config_all ON ms_config;
CREATE POLICY ms_config_all ON ms_config FOR ALL TO anon
  USING (ms_auth()) WITH CHECK (ms_auth());

-- Mientras siga el 2026B, el portal apunta al 2026B ('main').
-- En enero ejecuta el bloque 6 (CAMBIO DE CICLO) para pasarlo al 2027.
INSERT INTO ms_config (clave, valor) VALUES
  ('estado_activo', 'main'),
  ('ciclo_activo',  '2026B')
ON CONFLICT (clave) DO NOTHING;

CREATE OR REPLACE FUNCTION ms_estado_activo()
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT valor FROM ms_config WHERE clave = 'estado_activo'), 'main');
$$;
CREATE OR REPLACE FUNCTION ms_ciclo_activo()
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT valor FROM ms_config WHERE clave = 'ciclo_activo'), '2026B');
$$;

-- ============ 2) ESTADO DEL PANEL 2027 (fila propia) ============
INSERT INTO ms_state (id, data, rev) VALUES ('ms2027', '{}', 0)
ON CONFLICT (id) DO NOTHING;

-- ============ 3) FOTOS DIARIAS DEL 2027 (máquina del tiempo) ============
CREATE TABLE IF NOT EXISTS ms27_snapshots (
  fecha      DATE PRIMARY KEY,
  data       JSONB NOT NULL,
  rev        BIGINT DEFAULT 0,
  resumen    TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE ms27_snapshots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ms27_snap_all ON ms27_snapshots;
CREATE POLICY ms27_snap_all ON ms27_snapshots FOR ALL TO anon
  USING (ms_auth()) WITH CHECK (ms_auth());

-- ============ 4) REPORTES DE PAGO Y MOROSOS POR CICLO ============
ALTER TABLE ms_pagos_reportados ADD COLUMN IF NOT EXISTS ciclo TEXT;
ALTER TABLE ms_pagos_reportados ADD COLUMN IF NOT EXISTS file_id TEXT;
ALTER TABLE ms_pagos_reportados ADD COLUMN IF NOT EXISTS folio TEXT;
ALTER TABLE ms_pagos_reportados ADD COLUMN IF NOT EXISTS banco TEXT;
-- Todo lo que ya existe es del 2026B
UPDATE ms_pagos_reportados SET ciclo = '2026B' WHERE ciclo IS NULL;
CREATE INDEX IF NOT EXISTS ms_pagos_rep_ciclo_idx ON ms_pagos_reportados(ciclo, estado, created_at DESC);

-- Si un reporte llega sin ciclo (portal, Apps Script, panel 2026), toma el ciclo activo
CREATE OR REPLACE FUNCTION ms_set_ciclo()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.ciclo IS NULL OR NEW.ciclo = '' THEN NEW.ciclo := ms_ciclo_activo(); END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS ms_rep_ciclo ON ms_pagos_reportados;
CREATE TRIGGER ms_rep_ciclo BEFORE INSERT ON ms_pagos_reportados
  FOR EACH ROW EXECUTE FUNCTION ms_set_ciclo();

-- ms_morosos (suspensión de acceso): solo si la tabla ya existe
DO $$
BEGIN
  IF to_regclass('public.ms_morosos') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE ms_morosos ADD COLUMN IF NOT EXISTS ciclo TEXT';
    EXECUTE 'UPDATE ms_morosos SET ciclo = ''2026B'' WHERE ciclo IS NULL';
    EXECUTE 'DROP TRIGGER IF EXISTS ms_mor_ciclo ON ms_morosos';
    EXECUTE 'CREATE TRIGGER ms_mor_ciclo BEFORE INSERT ON ms_morosos FOR EACH ROW EXECUTE FUNCTION ms_set_ciclo()';
  END IF;
END $$;


-- ============ 4b) INSCRIPCIONES QUE LLEGAN DEL CRM DE ODOO ============
-- Las escribe la Edge Function "odoo-inscripcion" (webhook de Odoo).
-- El panel 2027 las lee con la clave de equipo. Nadie más puede leerlas.
CREATE TABLE IF NOT EXISTS ms_odoo_inscripciones (
  lead_id      BIGINT PRIMARY KEY,          -- id de la oportunidad en Odoo
  oportunidad  TEXT,                        -- "Inscripción Semestral 2027"
  nombre       TEXT,
  correo       TEXT,
  whatsapp     TEXT,                        -- 10 dígitos
  universidad  TEXT,
  semestre     TEXT,
  cursos       TEXT,                        -- "Embriología Semestral, Bioquímica Semestral"
  etapa        TEXT,                        -- Pendiente | Inscrito
  activo       BOOLEAN DEFAULT true,
  creado       TIMESTAMPTZ DEFAULT now(),
  actualizado  TIMESTAMPTZ DEFAULT now(),
  raw          JSONB
);
CREATE INDEX IF NOT EXISTS ms_odoo_insc_creado_idx ON ms_odoo_inscripciones(creado);
ALTER TABLE ms_odoo_inscripciones ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ms_odoo_sel ON ms_odoo_inscripciones;
CREATE POLICY ms_odoo_sel ON ms_odoo_inscripciones FOR SELECT TO anon USING (ms_auth());

-- ============ 5) FUNCIONES DEL PORTAL: leen el ciclo activo ============
CREATE OR REPLACE FUNCTION ms_portal_buscar(q TEXT)
RETURNS TABLE(id BIGINT, nombre TEXT, apellido TEXT, pista TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF q IS NULL OR length(trim(q)) < 3 THEN RETURN; END IF;
  RETURN QUERY
  SELECT (a->>'id')::BIGINT, a->>'nombre', a->>'apellido',
         CASE WHEN coalesce(a->>'email','') <> ''
              THEN left(a->>'email',3) || '***@' || split_part(a->>'email','@',2)
              ELSE '***' || right(coalesce(a->>'whatsapp',''),4) END
  FROM ms_state s, jsonb_array_elements(s.data->'alumnos') a
  WHERE s.id = ms_estado_activo()
    AND (
      lower(coalesce(a->>'nombre','') || ' ' || coalesce(a->>'apellido','')) LIKE '%' || lower(trim(q)) || '%'
      OR lower(coalesce(a->>'email','')) = lower(trim(q))
      OR regexp_replace(coalesce(a->>'whatsapp',''),'\D','','g') = regexp_replace(trim(q),'\D','','g')
    )
  LIMIT 8;
END; $$;

CREATE OR REPLACE FUNCTION ms_portal_cursos()
RETURNS TABLE(id BIGINT, nombre TEXT, precio NUMERIC)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN QUERY
  SELECT (c->>'id')::BIGINT, c->>'nombre', (c->>'precio')::NUMERIC
  FROM ms_state s, jsonb_array_elements(s.data->'cursos') c
  WHERE s.id = ms_estado_activo() AND coalesce(c->>'estatus','') <> 'Cerrado';
END; $$;

CREATE OR REPLACE FUNCTION ms_portal_cursos_alumno(aid BIGINT)
RETURNS TABLE(insc_id BIGINT, curso_id BIGINT, curso TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid TEXT := ms_estado_activo();
BEGIN
  RETURN QUERY
  SELECT (i->>'id')::BIGINT, (i->>'cursoId')::BIGINT, x.c->>'nombre'
  FROM ms_state s,
       jsonb_array_elements(s.data->'insc') i
       LEFT JOIN LATERAL (
         SELECT cc FROM ms_state s2, jsonb_array_elements(s2.data->'cursos') cc
         WHERE s2.id = sid AND (cc->>'id') = (i->>'cursoId') LIMIT 1
       ) x(c) ON true
  WHERE s.id = sid
    AND (i->>'alumnoId')::BIGINT = aid
    AND coalesce(i->>'estado','') = 'Activa';
END; $$;

-- Anti-fraude: la referencia solo se compara dentro del ciclo activo
CREATE OR REPLACE FUNCTION ms_portal_ref_existe(ref TEXT)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n INT; nref TEXT;
BEGIN
  IF ref IS NULL OR trim(ref) = '' THEN RETURN false; END IF;
  nref := ltrim(lower(regexp_replace(ref,'[\s\-\/#.]','','g')),'0');
  SELECT count(*) INTO n FROM ms_pagos_reportados
   WHERE estado <> 'rechazado'
     AND coalesce(ciclo, ms_ciclo_activo()) = ms_ciclo_activo()
     AND ltrim(lower(regexp_replace(coalesce(referencia,''),'[\s\-\/#.]','','g')),'0') = nref;
  RETURN n > 0;
END; $$;

-- Folio para el portal sin abrir lectura de la tabla (el alumno no puede leer reportes)
CREATE OR REPLACE FUNCTION ms_portal_reportar(p JSONB)
RETURNS BIGINT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE nid BIGINT;
BEGIN
  IF coalesce(trim(p->>'nombre'),'') = '' OR coalesce((p->>'monto')::NUMERIC,0) <= 0 THEN
    RAISE EXCEPTION 'Faltan nombre o monto';
  END IF;
  INSERT INTO ms_pagos_reportados
    (alumno_id, insc_id, nombre, email, whatsapp, curso, monto, metodo, referencia, fecha_pago, comprobante, nota, estado)
  VALUES (
    nullif(p->>'alumno_id','')::BIGINT, nullif(p->>'insc_id','')::BIGINT,
    left(p->>'nombre',160), left(p->>'email',160), left(p->>'whatsapp',30), left(p->>'curso',200),
    (p->>'monto')::NUMERIC, coalesce(nullif(p->>'metodo',''),'Transferencia'), left(p->>'referencia',80),
    nullif(p->>'fecha_pago','')::DATE, left(p->>'comprobante',600), left(p->>'nota',600), 'pendiente')
  RETURNING id INTO nid;
  RETURN nid;
END; $$;

GRANT EXECUTE ON FUNCTION ms_portal_buscar(TEXT)          TO anon;
GRANT EXECUTE ON FUNCTION ms_portal_cursos()              TO anon;
GRANT EXECUTE ON FUNCTION ms_portal_cursos_alumno(BIGINT) TO anon;
GRANT EXECUTE ON FUNCTION ms_portal_ref_existe(TEXT)      TO anon;
GRANT EXECUTE ON FUNCTION ms_portal_reportar(JSONB)       TO anon;

-- ================================================================
-- 6) CAMBIO DE CICLO · correr SOLO cuando arranque el 2027 (enero).
--    Descomenta las 2 líneas y ejecuta. Para regresar, pon 'main' y '2026B'.
-- ================================================================
-- UPDATE ms_config SET valor = 'ms2027', updated_at = now() WHERE clave = 'estado_activo';
-- UPDATE ms_config SET valor = '2027',   updated_at = now() WHERE clave = 'ciclo_activo';

-- ================================================================
-- 7) (RECOMENDADO) ROTAR LA CLAVE DE EQUIPO
--    La clave actual quedó escrita en blindaje_rls.sql en tu repositorio
--    PÚBLICO de GitHub. Cámbiala aquí (no la subas a GitHub) y luego
--    escríbela en cada panel: Respaldo → Supabase → Clave de equipo.
-- ================================================================
-- CREATE OR REPLACE FUNCTION ms_clave_ok(clave TEXT)
-- RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
--   SELECT clave = 'ESCRIBE-AQUI-TU-CLAVE-NUEVA-LARGA';
-- $$;
