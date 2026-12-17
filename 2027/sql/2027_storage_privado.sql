-- MedStudents · cierra la lista pública del bucket "comprobantes" (aplicado 2026-12-17)
-- Antes, con la clave publicable (pública en reportar.html) cualquiera podía listar
-- y descargar todos los comprobantes. Ahora cada foto solo se abre con su enlace
-- exacto (bucket público) y el portal sigue pudiendo subir (política "subir comprobantes").
DROP POLICY IF EXISTS "ver comprobantes" ON storage.objects;
