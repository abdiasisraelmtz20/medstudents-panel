// =====================================================================
//  MedStudents · Edge Function "odoo-inscripcion"
//  Recibe el webhook de Odoo (CRM › oportunidad "Inscripción …") y guarda
//  la inscripción en la tabla ms_odoo_inscripciones. El panel 2027 la lee.
//  También recibe el COMPROBANTE que el alumno sube en el formulario
//  (adjunto ir.attachment de la oportunidad): lo descarga de Odoo con su
//  enlace privado, lo guarda en el bucket "comprobantes" y en Google Drive
//  (drive/comprobantes_drive.gs), lo lee con la IA (leer-comprobante-ts) y
//  lo deja en ms_pagos_reportados (ciclo 2027) en "Pagos por validar".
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


// ---------- comprobante adjunto en el formulario de Odoo ----------
// Odoo manda: id, name, mimetype, res_model, res_id, res_name y description,
// donde la regla deja el enlace privado ("ms27:<token>"). Con él se descarga
// la imagen real.
const IA_URL = (Deno.env.get("SUPABASE_URL") ?? "") + "/functions/v1/leer-comprobante-ts";
const ODOO_URL = Deno.env.get("ODOO_URL") ?? "https://www.medstudents.page";
// Script de Google (comprobantes_drive.gs) que guarda la copia en Drive.
// Puede ponerse también como secreto DRIVE_WEBAPP_URL.
const DRIVE_URL = Deno.env.get("DRIVE_WEBAPP_URL") ?? "";
const IA_MAX = 4_800_000; // bytes; más pesado se captura a mano

function numMX(v: unknown): number {
  const n = Number(String(v ?? "").replace(/[^0-9.]/g, ""));
  return isFinite(n) ? n : 0;
}
function fechaISO(v: unknown): string | null {
  const t = txt(v);
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  const m = t.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
}
function base64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const hoyMX = () => new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 10);

async function comprobante(b: Record<string, unknown>): Promise<Record<string, unknown>> {
  const attId = Number(b._id ?? b.id);
  const leadId = Number(b.res_id);
  // la regla de Odoo deja el enlace privado en la descripción: "ms27:<token>"
  const token = txt(b.access_token) || ((txt(b.description).match(/ms27:(\S+)/) || [])[1] ?? "");
  const tipo = txt(b.mimetype) || "image/jpeg";
  if (!attId || !leadId) return { ok: false, error: "adjunto incompleto" };
  if (!/^image\/|pdf/i.test(tipo)) return { ok: true, omitido: "no es imagen ni PDF" };
  const fileId = "odoo-" + attId;

  // 1) no repetir: el mismo adjunto solo se registra una vez
  const { data: ya } = await sb.from("ms_pagos_reportados").select("id").eq("file_id", fileId).limit(1);
  if (ya && ya.length) return { ok: true, repetido: true };

  // 2) datos del alumno (la inscripción puede llegar unos segundos después)
  let ins: Record<string, unknown> | null = null;
  for (let k = 0; k < 5; k++) {
    const { data } = await sb.from("ms_odoo_inscripciones").select("*").eq("lead_id", leadId).maybeSingle();
    if (data) ins = data as Record<string, unknown>;
    if (ins && txt(ins.cursos)) break;
    if (k < 4) await espera(2500);
  }
  if (!ins) return { ok: true, omitido: "la oportunidad no es una inscripción" };
  const alumno = txt(ins.nombre) || txt(b.res_name) || ("Oportunidad " + leadId);
  const notas: string[] = ["Comprobante del formulario de inscripción de Odoo (oportunidad #" + leadId + ")"];

  // 3) descargar la imagen real desde Odoo con el enlace privado
  let bytes: Uint8Array | null = null;
  if (token) {
    try {
      const r = await fetch(`${ODOO_URL}/web/content/${attId}?access_token=${encodeURIComponent(token)}`);
      if (r.ok) bytes = new Uint8Array(await r.arrayBuffer());
    } catch (_) { /* se queda sin archivo */ }
  }
  if (!bytes || !bytes.length) notas.push("no se pudo descargar el archivo: ábrelo en Odoo");

  // 4) copia en Supabase (vista previa en el panel)
  const ext = /pdf/i.test(tipo) ? "pdf" : (tipo.split("/")[1] || "jpg").replace("jpeg", "jpg");
  const limpio = alumno.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "_").slice(0, 40);
  // parte aleatoria: el enlace no se puede adivinar
  const azar = crypto.randomUUID().replace(/-/g, "");
  const ruta = `odoo_${leadId}_${azar}_${limpio}.${ext}`;
  let url = "";
  if (bytes && bytes.length) {
    const { error: eUp } = await sb.storage.from("comprobantes").upload(ruta, bytes, { contentType: tipo, upsert: true });
    if (!eUp) url = sb.storage.from("comprobantes").getPublicUrl(ruta).data.publicUrl;
    else notas.push("no se guardó la copia: " + eUp.message);
  }

  // 5) leer con la IA (solo imágenes)
  let d: Record<string, unknown> = {};
  if (bytes && bytes.length) {
    if (/^image\//i.test(tipo) && bytes.length <= IA_MAX) {
      try {
        const r = await fetch(IA_URL, { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageBase64: base64(bytes), mediaType: tipo }) });
        const j = await r.json();
        if (j && j.ok && j.datos) { d = j.datos; notas.push("leído con IA"); }
        else notas.push("la IA no pudo leerlo: captura el monto a mano");
      } catch (_) { notas.push("la IA no respondió: captura el monto a mano"); }
    } else notas.push(/pdf/i.test(tipo) ? "es PDF: ábrelo y captura el monto" : "imagen muy pesada: captura el monto a mano");
  }

  // 6) copia en Google Drive
  let drive = "";
  if (url && DRIVE_URL) {
    try {
      const r = await fetch(DRIVE_URL, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, nombre: `${hoyMX()} · ${alumno} · opp ${leadId}.${ext}`,
          descripcion: `Comprobante de ${alumno} · ${txt(ins.cursos)} · Odoo #${leadId}` }) });
      const j = await r.json();
      if (j && j.ok && j.url) drive = String(j.url);
      else notas.push("no se guardó en Drive");
    } catch (_) { notas.push("no se guardó en Drive"); }
  }
  if (drive) notas.push("Drive: " + drive);

  // 7) dejarlo en "Pagos por validar" del panel 2027
  const fila = {
    nombre: alumno, email: txt(ins.correo), whatsapp: txt(ins.whatsapp),
    curso: txt(ins.cursos) || "Inscripción 2027",
    monto: numMX(d.monto), metodo: "Transferencia",
    referencia: txt(d.ref), folio: txt(d.folio), banco: txt(d.banco),
    fecha_pago: fechaISO(d.fecha) ?? hoyMX(),
    comprobante: url || drive || `${ODOO_URL}/odoo/crm/${leadId}`,
    nota: notas.join(" · "), estado: "pendiente", ciclo: "2027", file_id: fileId,
  };
  const { data: nuevo, error } = await sb.from("ms_pagos_reportados").insert(fila).select("id").single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, reporte: nuevo?.id, monto: fila.monto, drive: !!drive };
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

  // adjunto (comprobante) de una oportunidad
  if (txt(b.res_model) === "crm.lead" && "mimetype" in b) {
    // se responde a Odoo al instante y el trabajo sigue en segundo plano
    const tarea = comprobante(b).then((r) => console.log("comprobante", JSON.stringify(r)))
      .catch((e) => console.error("comprobante", String(e)));
    // deno-lint-ignore no-explicit-any
    const er = (globalThis as any).EdgeRuntime;
    if (er && typeof er.waitUntil === "function") { er.waitUntil(tarea); return Response.json({ ok: true, enProceso: true }); }
    await tarea;
    return Response.json({ ok: true });
  }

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
