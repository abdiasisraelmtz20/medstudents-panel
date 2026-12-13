# Conectar el CRM de Odoo con el Panel 2027

Flujo: **formulario `/inscripcion` → CRM de Odoo (Pendiente → Inscrito) → webhook → Supabase → Panel 2027**.
No usa Google Forms ni Sheets. El panel crea solo al alumno y su ficha de cobro con los cursos que eligió
(combo si eligió 2 o más), y lo marca con acceso a la plataforma cuando la oportunidad pasa a **Inscrito**.

Tiempo: unos 15 minutos. Se hace una sola vez.

## 1 · Supabase: tabla
Corre `sql/2027_setup.sql` completo (SQL Editor › New query › Run). Crea, entre otras, la tabla
`ms_odoo_inscripciones`, que solo el panel puede leer con la clave de equipo.

## 2 · Supabase: función que recibe a Odoo
1. **Edge Functions › Deploy a new function › Via Editor**. Nombre: `odoo-inscripcion`.
2. Borra el ejemplo, pega `supabase/functions/odoo-inscripcion/index.ts` y despliega.
3. **Edge Functions › Secrets › Add new secret**: nombre `ODOO_WEBHOOK_TOKEN`, valor: una frase larga
   que solo tú conozcas (ej. 30 letras y números al azar). No la subas a GitHub.
4. Abre la función › **Details** y **apaga "Enforce JWT verification"**: Odoo no puede mandar ese
   encabezado. La protección es el token de la URL.
5. Tu URL queda así (cámbiale el token):
   `https://rxmwygxlrepqnhrpcqlk.supabase.co/functions/v1/odoo-inscripcion?token=TU_TOKEN`

## 3 · Odoo: regla de automatización con webhook  ✅ ya creada (13-dic-2026)
**Ajustes › Técnico › Automatización › Reglas de automatización › "Inscripción · enviar al panel 2027"**:

| Campo | Valor |
|---|---|
| Modelo | **Lead/Oportunidad** |
| Activador | **Al actualizar** (no "al crear": el formulario web escribe los cursos un instante después de crear la oportunidad) |
| Aplicar en | *Oportunidad* contiene `Inscripción` |
| Al actualizar | *Notas*, *Etapa*, *Activo* |
| Acción | **Enviar notificación webhook** "Enviar inscripción al panel 2027" |
| Campos | Oportunidad, Nombre del contacto, Correo electrónico, Teléfono, Nombre de la compañía, Etapa, Notas, Activo, Creado el |

El token ya está puesto al final del URL y en el secreto `ODOO_WEBHOOK_TOKEN` de Supabase (deben ser iguales).
Probado el 13-dic-2026: la inscripción llega con cursos y semestre como *Pendiente* y se actualiza a *Inscrito*.

Odoo manda la etapa como número; la función lo traduce (5 = Pendiente, 6 = Inscrito). Si algún día
creas otra etapa, agrégala en `ETAPAS` dentro de `index.ts`.

> Las inscripciones que ya existían antes de crear la regla no se mandan solas. Para enviarlas,
> ábrelas en el CRM y guarda cualquier cambio menor (por ejemplo, una etiqueta). Con eso se disparan.

## 4 · Panel 2027
1. Respaldo › Supabase: URL, llave publishable y **clave de equipo** (si abres el panel en el mismo
   navegador del panel 2026, las toma solas).
2. **Ciclo 2027** (menú): fecha desde la que se toman inscripciones de Odoo (por omisión 1 de diciembre
   de 2026) y el texto que debe contener la oportunidad (`Inscripción`).
3. Menú **Inscripciones Odoo**: ahí ves lo que llegó del CRM, si ya está Inscrito o Pendiente y la ficha
   creada. El panel revisa cada minuto; el botón **Actualizar ahora** lo hace al instante.

## Prueba
1. Llena el formulario `/inscripcion` con un correo de prueba y 2 cursos.
2. En Supabase › Table editor › `ms_odoo_inscripciones` debe aparecer una fila con *cursos* y *etapa*.
3. En el panel 2027 › Inscripciones Odoo, la fila aparece y el alumno tiene una ficha de combo.
4. Si no llega: Supabase › Edge Functions › `odoo-inscripcion` › **Logs**. Un `401` significa que el
   token de la URL no coincide con el secreto.

## Qué hace el panel con cada inscripción
- **Alumno**: si el correo o WhatsApp ya existe en 2027, usa el mismo; si no, lo crea.
- **Cursos**: "Anatomía Semestral", "Histología Semestral", "Embriología Semestral", "Bioquímica Semestral"
  (y sus versiones *Irregular*) se convierten en una sola ficha semestral con esas materias; los combos
  Anatomía + Histología y Embriología + Bioquímica toman su precio de combo.
- **Catálogo**: la primera vez crea los 4 cursos semestrales 2027 con los precios de referencia
  (3,800 · 3,000 · 3,600 · 3,600; combos 6,000 y 6,200). Cámbialos en **Ciclo 2027 › Precios 2027**: aplican a las fichas nuevas; las ya creadas conservan su costo (editable en cada ficha).
- **Etapa Inscrito**: marca "acceso a plataforma" en la ficha del alumno.
- **Bajas**: si das de baja a un alumno en el panel, Odoo no lo vuelve a inscribir por sí solo.
