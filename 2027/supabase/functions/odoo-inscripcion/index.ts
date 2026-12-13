// =====================================================================
//  MedStudents · Edge Function "odoo-inscripcion"
//  Recibe el webhook de Odoo (CRM › oportunidad "Inscripción …") y guarda
//  la inscripción en la tabla ms_odoo_inscripciones. El panel 2027 la lee.
//
//  Secreto requerido (Edge Functions › Secrets):  ODOO_WEBHOOK_TOKEN
//  URL para Odoo:
//    https://<proyecto>.supabase.co/functions/v1/odoo-inscripcion?token=<ODOO_WEBHOOK_TOKEN>
//  En la configuración de la función, apaga "Enforce JWT verification"
//  (Odoo no manda encabezados de autorización; el token va en la URL).
// =====================================================================
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

// many2one de Odoo llega como [id, "nombre"], {id, display_name} o id
function m2oNombre(v: unknown): string {
  if (Array.isArray(v)) return String(v[1] ?? "");
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return String(o.display_name ?? o.name ?? "");
  }
  return "";
}
// El webhook de Odoo 19 manda stage_id solo como número (crm.stage de MedStudents)
const ETAPAS: Record<number, string> = { 1: "New", 5: "Pendiente", 6: "Inscrito" };
function etapaNombre(v: unknown): string {
  if (typeof v === "number") return ETAPAS[v] ?? String(v);
  return m2oNombre(v);
}
function txt(v: unknown): string {
  return v === false || v === null || v === undefined ? "" : String(v).trim();
}
// "Descripción" del formulario web: "Cursos : A,B<br>Semestre : 3 …" (HTML)
function campoDesc(desc: string, etiqueta: string): string {
  const plano = desc
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
  const m = plano.match(new RegExp("(^|\\n)\\s*" + etiqueta + "\\s*:\\s*([^\\n]*)", "i"));
  return m ? m[2].trim() : "";
}
function fechaOdoo(v: unknown): string | null {
  const s = txt(v);
  if (!s) return null;
  // Odoo manda "2026-12-12 10:31:05" en UTC
  return /^\d{4}-\d{2}-\d{2} /.test(s) ? s.replace(" ", "T") + "Z" : s;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const token = Deno.env.get("ODOO_WEBHOOK_TOKEN") ?? "";
  if (!token || url.searchParams.get("token") !== token) {
    return new Response("no autorizado", { status: 401 });
  }
  if (req.method !== "POST") return new Response("ok", { status: 200 });

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return new Response("json inválido", { status: 400 }); }

  const leadId = Number(b._id ?? b.id);
  if (!leadId) return new Response("sin id", { status: 400 });

  const desc = txt(b.description);
  const fila = {
    lead_id: leadId,
    oportunidad: txt(b.name),
    nombre: txt(b.contact_name) || m2oNombre(b.partner_id) || txt(b.name),
    correo: txt(b.email_from).toLowerCase(),
    whatsapp: txt(b.phone || b.mobile).replace(/\D/g, "").slice(-10),
    universidad: txt(b.partner_name),
    semestre: campoDesc(desc, "Semestre"),
    cursos: campoDesc(desc, "Cursos"),
    etapa: etapaNombre(b.stage_id),
    activo: b.active !== false,
    creado: fechaOdoo(b.create_date) ?? new Date().toISOString(),
    actualizado: new Date().toISOString(),
    raw: b,
  };

  const { error } = await sb.from("ms_odoo_inscripciones").upsert(fila, { onConflict: "lead_id" });
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, lead_id: leadId });
});
