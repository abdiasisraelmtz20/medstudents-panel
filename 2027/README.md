# MedStudents · Panel 2027 (ENE–JUN 2027)

Panel de inscripciones, cobranza y finanzas del ciclo 2027, versión `2027.12` (visible abajo en el menú).
Interfaz **Liquid Glass** del prototipo "Panel MedStudents v2".

- **Las inscripciones llegan del CRM de Odoo** (formulario `/inscripcion` del sistema de inscripción
  automatizado). No usa Google Forms ni Google Sheets.
- **Arranca desde cero**: no guarda alumnos de semestres pasados.
- **Estadísticas por semestre**: solo totales (alumnos, por materia, intensivos, cobrado) y "cómo vamos"
  contra el semestre anterior al mismo día de inscripciones.

Publicado en: https://abdiasisraelmtz20.github.io/medstudents-panel/2027/

| Archivo | Para qué |
|---|---|
| `index.html` | Panel 2027 |
| `ODOO_CONEXION.md` | **Paso a paso** para conectar Odoo → Supabase → panel |
| `supabase/functions/odoo-inscripcion/index.ts` | Función que recibe el webhook de Odoo |
| `sql/2027_setup.sql` | Lo único que hay que correr en Supabase |
| `reportar.html` | Portal "Reportar mi pago" (sirve al ciclo activo) |
| `consulta.html` | Consulta de saldo |
| `sql/2026_*.sql` | Copias del 2026, sin la clave de equipo |
| `tools/` | Generador: `python3 tools/build_2027.py <index_v94.html> index.html` |

## Cómo funciona
```
Alumno llena /inscripcion ─► CRM de Odoo (Pendiente → Inscrito, matrícula, correo, eLearning)
                                   │ webhook (regla de automatización)
                                   ▼
                     Supabase · ms_odoo_inscripciones
                                   │ cada minuto
                                   ▼
          Panel 2027: alumno + ficha de cobro (combo si eligió 2 o más materias)
```
El panel convierte los cursos de Odoo (Anatomía, Histología, Embriología o Bioquímica Semestral, y sus
versiones *Irregular*) en una sola ficha semestral con precio de combo cuando aplica. Cuando la
oportunidad pasa a **Inscrito**, marca al alumno con acceso a la plataforma.

## Qué tiene el panel
- **Lectura IA del comprobante** (la misma del 2026B, `leer-comprobante-ts`): en el portal
  `reportar.html` lee monto, fecha y referencia de la foto, avisa al alumno si no coincide con lo que
  escribió y deja la lectura en la nota del reporte para quien valida.
- **Entrada por usuario** (Abdi, Keren Saldaña, Santy, Annya): cada quien elige su nombre. La primera vez
  entra con el PIN del equipo. Cuando el equipo esté confirmado, en Ciclo 2027 › Usuarios se activa
  «Pedir PIN propio» y cada quien crea el suyo al entrar (botón «Mi PIN» para cambiarlo). El asistente no ve Dashboard, Respaldo, Finanzas ni Ciclo 2027.
  Usuarios y PIN: Ciclo 2027 › Usuarios.
- **Modo claro / oscuro** (abajo en el menú), vidrio translúcido y menú en píldoras.
- **Meta del semestre** (Ciclo 2027) con avance en la tarjeta Semestres.
- **Dashboard**: ingresos, pendiente por cobrar, tarjeta **Hoy** (comprobantes por aprobar, pendientes en
  Odoo, por vencer en 7 días, vencidos) y **Semestres · cómo vamos**.
- **Inscripciones Odoo**: lo que llegó del CRM, su etapa y la ficha creada; botón *Actualizar ahora*.
- **Ciclo 2027**: desde qué fecha tomar inscripciones de Odoo, **precios 2027** (materias y combos),
  inicio de clases y enlaces de plataforma.
- Todo lo del v94: pagos por validar con lectura de comprobantes, checklist del mes, cobranza por
  WhatsApp, intensivos, finanzas y nómina, estado grupal, respaldos diarios y bitácora.
- Datos separados del 2026B (navegador, fila `ms2027` en Supabase, fotos diarias propias, reportes y
  morosos por ciclo). Aviso de "hay versión nueva".

## Estadísticas de semestres
- **2026A** viene precargado con el total de tu control de Excel (194 alumnos, $791,387).
- **2026B**: botón *Traer números del 2026B* en la tarjeta Semestres. Lee el panel 2026B, cuenta y guarda
  solo totales (alumnos, por materia, intensivos, cobrado y el ritmo de inscripción por día). No copia
  nombres, correos ni teléfonos.
- *Editar semestres* para capturar a mano otros semestres (ej. 2025B).

## Puesta en marcha
1. Supabase: corre `sql/2027_setup.sql`.
2. Sigue `ODOO_CONEXION.md` (función `odoo-inscripcion` + regla con webhook en Odoo).
3. Abre el panel en el mismo navegador del panel 2026 (toma la conexión y el PIN), pulsa
   *Traer números del 2026B* y revisa **Ciclo 2027** (precios y fechas).
4. En enero: corre el bloque 6 de `2027_setup.sql` (el portal de pagos pasa al 2027) y apaga la
   sincronización y la suspensión automática del panel 2026B.

## Seguridad
- Cambia la clave de equipo (bloque 7 de `2027_setup.sql`): la actual está escrita en
  `blindaje_rls.sql` del repositorio público. Bórrala de ahí.
- El token del webhook de Odoo (`ODOO_WEBHOOK_TOKEN`) va solo en Supabase y en Odoo, nunca en GitHub.
