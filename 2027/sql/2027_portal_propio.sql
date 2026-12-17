-- ================================================================
-- MedStudents · Portal de alumnos 2027 con funciones propias
-- El portal 2027 (2027/reportar.html) usa estas funciones, fijas al
-- panel 2027 (fila 'ms2027', ciclo '2027'). El portal 2026 sigue usando
-- las ms_portal_* de siempre, así que los dos funcionan a la vez y ya
-- no hace falta el "cambio de ciclo" para recibir pagos del 2027.
-- Es seguro correrlo varias veces. No borra ni cambia datos.
-- ================================================================

-- Buscar alumno (solo nombre y una pista del correo / WhatsApp)
CREATE OR REPLACE FUNCTION ms27_portal_buscar(q TEXT)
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
  WHERE s.id = 'ms2027'
    AND (
      lower(coalesce(a->>'nombre','') || ' ' || coalesce(a->>'apellido','')) LIKE '%' || lower(trim(q)) || '%'
      OR lower(coalesce(a->>'email','')) = lower(trim(q))
      OR regexp_replace(coalesce(a->>'whatsapp',''),'\D','','g') = regexp_replace(trim(q),'\D','','g')
    )
  LIMIT 8;
END; $$;

-- Cursos abiertos del 2027 (nombre y precio)
CREATE OR REPLACE FUNCTION ms27_portal_cursos()
RETURNS TABLE(id BIGINT, nombre TEXT, precio NUMERIC)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN QUERY
  SELECT (c->>'id')::BIGINT, c->>'nombre', (c->>'precio')::NUMERIC
  FROM ms_state s, jsonb_array_elements(s.data->'cursos') c
  WHERE s.id = 'ms2027' AND coalesce(c->>'estatus','') <> 'Cerrado';
END; $$;

-- Cursos en los que está inscrito un alumno del 2027
CREATE OR REPLACE FUNCTION ms27_portal_cursos_alumno(aid BIGINT)
RETURNS TABLE(insc_id BIGINT, curso_id BIGINT, curso TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN QUERY
  SELECT (i->>'id')::BIGINT, (i->>'cursoId')::BIGINT, x.c->>'nombre'
  FROM ms_state s,
       jsonb_array_elements(s.data->'insc') i
       LEFT JOIN LATERAL (
         SELECT cc FROM ms_state s2, jsonb_array_elements(s2.data->'cursos') cc
         WHERE s2.id = 'ms2027' AND (cc->>'id') = (i->>'cursoId') LIMIT 1
       ) x(c) ON true
  WHERE s.id = 'ms2027'
    AND (i->>'alumnoId')::BIGINT = aid
    AND coalesce(i->>'estado','') = 'Activa';
END; $$;

-- Anti-fraude: la referencia bancaria no se puede repetir dentro del 2027
CREATE OR REPLACE FUNCTION ms27_portal_ref_existe(ref TEXT)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n INT; nref TEXT;
BEGIN
  IF ref IS NULL OR trim(ref) = '' THEN RETURN false; END IF;
  nref := ltrim(lower(regexp_replace(ref,'[\s\-\/#.]','','g')),'0');
  SELECT count(*) INTO n FROM ms_pagos_reportados
   WHERE estado <> 'rechazado'
     AND ciclo = '2027'
     AND ltrim(lower(regexp_replace(coalesce(referencia,''),'[\s\-\/#.]','','g')),'0') = nref;
  RETURN n > 0;
END; $$;

-- Guardar el reporte de pago marcado como ciclo 2027 y devolver el folio
CREATE OR REPLACE FUNCTION ms27_portal_reportar(p JSONB)
RETURNS BIGINT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE nid BIGINT;
BEGIN
  IF coalesce(trim(p->>'nombre'),'') = '' OR coalesce((p->>'monto')::NUMERIC,0) <= 0 THEN
    RAISE EXCEPTION 'Faltan nombre o monto';
  END IF;
  INSERT INTO ms_pagos_reportados
    (alumno_id, insc_id, nombre, email, whatsapp, curso, monto, metodo, referencia, fecha_pago, comprobante, nota, estado, ciclo)
  VALUES (
    nullif(p->>'alumno_id','')::BIGINT, nullif(p->>'insc_id','')::BIGINT,
    left(p->>'nombre',160), left(p->>'email',160), left(p->>'whatsapp',30), left(p->>'curso',200),
    (p->>'monto')::NUMERIC, coalesce(nullif(p->>'metodo',''),'Transferencia'), left(p->>'referencia',80),
    nullif(p->>'fecha_pago','')::DATE, left(p->>'comprobante',600), left(p->>'nota',600), 'pendiente', '2027')
  RETURNING id INTO nid;
  RETURN nid;
END; $$;

GRANT EXECUTE ON FUNCTION ms27_portal_buscar(TEXT)          TO anon;
GRANT EXECUTE ON FUNCTION ms27_portal_cursos()              TO anon;
GRANT EXECUTE ON FUNCTION ms27_portal_cursos_alumno(BIGINT) TO anon;
GRANT EXECUTE ON FUNCTION ms27_portal_ref_existe(TEXT)      TO anon;
GRANT EXECUTE ON FUNCTION ms27_portal_reportar(JSONB)       TO anon;
