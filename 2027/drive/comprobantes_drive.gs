/* =====================================================================
 *  MedStudents · Comprobantes 2027 → Google Drive
 *  Guarda en tu Drive una copia de cada comprobante que el alumno sube en
 *  el formulario de inscripción de Odoo.
 *
 *  Carpeta:  Mi unidad › MedStudents · Comprobantes 2027 › AAAA-MM
 *  Archivo:  2026-12-17 · Nombre del alumno · opp 16.jpg
 *
 *  Seguridad: solo copia archivos que ya están en el almacenamiento
 *  "comprobantes" de Supabase de MedStudents; cualquier otra dirección se
 *  rechaza. No guarda contraseñas ni claves.
 *
 *  Instalación (una sola vez):
 *   1. script.google.com › Nuevo proyecto › pega este código › Guardar.
 *   2. Ejecuta la función "autorizar" y acepta los permisos de Drive.
 *   3. Implementar › Nueva implementación › Tipo: Aplicación web
 *        Ejecutar como: Yo   ·   Quién tiene acceso: Cualquier usuario
 *   4. Copia la URL de la aplicación web (termina en /exec).
 * ===================================================================== */
const BUCKET = 'https://rxmwygxlrepqnhrpcqlk.supabase.co/storage/v1/object/public/comprobantes/';
const CARPETA = 'MedStudents · Comprobantes 2027';
const ZONA = 'America/Monterrey';

function doPost(e) {
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const url = String(b.url || '');
    if (url.indexOf(BUCKET) !== 0) return out_({ ok: false, error: 'origen no permitido' });

    const nombre = String(b.nombre || url.split('/').pop())
      .replace(/[\\/:*?"<>|#]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150);
    const raiz = carpeta_(CARPETA, DriveApp.getRootFolder());
    const mes = carpeta_(Utilities.formatDate(new Date(), ZONA, 'yyyy-MM'), raiz);

    const ya = mes.getFilesByName(nombre);
    if (ya.hasNext()) {
      const f = ya.next();
      return out_({ ok: true, id: f.getId(), url: f.getUrl(), repetido: true });
    }
    const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return out_({ ok: false, error: 'no se pudo descargar' });
    const f = mes.createFile(r.getBlob().setName(nombre));
    if (b.descripcion) f.setDescription(String(b.descripcion).slice(0, 900));
    return out_({ ok: true, id: f.getId(), url: f.getUrl() });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}

function doGet() {
  return out_({ ok: true, servicio: 'MedStudents · comprobantes a Drive' });
}

/* Ejecútala una vez desde el editor para dar los permisos. */
function autorizar() {
  const c = carpeta_(CARPETA, DriveApp.getRootFolder());
  UrlFetchApp.fetch('https://rxmwygxlrepqnhrpcqlk.supabase.co', { muteHttpExceptions: true });
  Logger.log('Listo. Carpeta: ' + c.getUrl());
}

function carpeta_(nombre, padre) {
  const it = padre.getFoldersByName(nombre);
  return it.hasNext() ? it.next() : padre.createFolder(nombre);
}
function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
