# MedStudents · Panel 2027 (ENE–JUN 2027)

Panel de inscripciones, cobranza y finanzas del ciclo 2027. Usa el mismo motor que el panel v94 del 2026B
(Forms, pagos por validar, comprobantes con IA, checklist, cobranza, intensivos, nómina, respaldos) con
los datos **totalmente separados** del 2026B y la interfaz "Editorial claro" del Panel v2.

| Archivo | Para qué |
|---|---|
| `index.html` | Panel 2027 (versión `2027.1`, visible abajo a la izquierda) |
| `reportar.html` | Portal "Reportar mi pago" para alumnos (sirve al ciclo activo) |
| `consulta.html` | Consulta de saldo (sin cambios) |
| `sql/2027_setup.sql` | Lo único que hay que correr en Supabase |
| `sql/2026_*.sql` | Copias del 2026, **sin la clave de equipo** |
| `tools/` | Generador: `python3 tools/build_2027.py <index_v94.html> index.html` |

## Qué cambió respecto al v94

**Separación del 2026B**
- Datos locales en `medstudents_admin_2027` (el 2026B sigue en `medstudents_admin_v1`).
- Supabase: fila `ms2027` en `ms_state`, fotos diarias en `ms27_snapshots`, candado `import_forms_2027`.
- `ms_pagos_reportados` y `ms_morosos` tienen columna `ciclo`; el panel 2027 solo ve y toca los del `2027`.
- No trae la URL del Apps Script del 2026B y se niega a usarla. Solo importa respuestas del Forms desde la fecha que tú configures.
- No corre ninguna precarga ni corrección de un solo uso del 2026B (intensivos 2026B, extraordinarios, etc.).
- Calendario: el semestre empieza el 11 de enero de 2027; la nómina, desde el 9 de enero de 2027.

**Funciones nuevas**
- **Traer datos del 2026B** (botón en el Dashboard): pasa los alumnos del 2026B a la base de ex-alumnos con su
  adeudo, copia el catálogo de cursos como *Programado* (renombrado a 2027), la configuración (tarifas, nómina,
  datos de pago, grupos) y los bloqueados del Forms, y arma la comparativa contra lo cobrado en el 2026B.
  No copia inscripciones ni pagos: el 2027 arranca en cero.
- **Ciclo 2027** (menú lateral): URL del Apps Script 2027, fecha desde la que se importa el Forms, inicio de
  clases, enlaces de plataforma por materia (se usan en el mensaje de bienvenida) y grupo de WhatsApp.
- **Hoy** en el Dashboard: comprobantes por aprobar, por vencer en 7 días, vencidos y cursos sin reconocer, con un clic a cada lista.
- Aviso **"Hay una versión nueva, toca para recargar"** cuando GitHub Pages publica una versión nueva.
- Primera vez en un navegador donde ya usas el panel 2026: copia solo la conexión a Supabase y el PIN.
- Portal: el folio sale de una función segura (`ms_portal_reportar`), así el alumno nunca puede leer la tabla de reportes.

**Interfaz (Propuesta A · Editorial claro)**: fondo crema, títulos en Bebas Neue, opción activa del menú en blanco,
tarjetas planas y la columna de acciones fija a la derecha en tablas anchas, para que el botón Aprobar nunca quede fuera de pantalla.

## Cómo ponerlo en marcha

1. **Supabase**: abre el SQL Editor y corre `sql/2027_setup.sql` completo. No toca datos del 2026B: el portal sigue apuntando al 2026B.
2. **GitHub Pages**: sube esta carpeta a un repositorio (por ejemplo `medstudents-panel-2027`) → Settings → Pages →
   *Deploy from branch* `main` / root. Abre `https://<usuario>.github.io/medstudents-panel-2027/?v=2027.1`.
3. **Forms 2027**: haz una copia del Forms y de su hoja de respuestas para el 2027. En el Apps Script de la copia:
   **Implementar → Nueva implementación → Aplicación web** y pega esa URL en **Ciclo 2027** dentro del panel.
4. En el panel 2027: **Traer datos del 2026B** y luego **Configurar ciclo 2027** (enlaces de plataforma 2027).
5. **En enero, cuando arranque el 2027:**
   - En Supabase, corre las 2 líneas del bloque 6 de `2027_setup.sql` (CAMBIO DE CICLO): a partir de ahí el portal busca alumnos y cursos del 2027.
   - En el panel 2026B: apaga *Sincronización automática* y *Suspensión automática (morosos)*.
   - Apaga los activadores (recordatorios, bienvenida) del Apps Script del 2026B.

## Seguridad: hazlo antes de publicar
- El repositorio público `medstudents-panel` tiene la **clave de equipo escrita en `blindaje_rls.sql`**.
  Con esa clave cualquiera puede leer y modificar el panel. Cámbiala con el bloque 7 de `2027_setup.sql`,
  escribe la nueva en cada panel (Respaldo → Supabase) y borra esa línea del repositorio.
- Nunca subas a GitHub respaldos JSON ni `exalumnos-*.json`, porque contienen datos personales.
- El panel (como el v94) incluye los datos bancarios de cobro y el hash del PIN; cambia el PIN desde el panel si lo compartiste.
