#!/usr/bin/env python3
"""Genera el Panel MedStudents 2027 a partir del panel v94 (2026B).

Uso:  python3 build_2027.py <ruta/index_v94.html> <ruta/salida/index.html>

Conserva el motor probado del v94 y aplica:
  * separación total de datos del 2026B (otra clave local, otra fila en Supabase,
    otras fotos diarias, otro candado del Forms, reportes y morosos por ciclo)
  * nada de migraciones de un solo uso del 2026 (se marcan como ya hechas)
  * Forms / Apps Script del 2027 configurables (sin URL del 2026 por defecto)
  * interfaz "Editorial claro" (Propuesta A del Panel v2) + tarjeta "Hoy"
  * aviso de versión nueva, módulo "Traer datos del 2026B"
"""
import pathlib, re, sys

src, dst = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
html = src.read_text(encoding='utf-8')
APP_VER = '2027.12'


def rep(old, new, count=1):
    global html
    n = html.count(old)
    if n != count:
        raise SystemExit(f'ERROR: se esperaban {count} coincidencias y hay {n}:\n{old[:160]}')
    html = html.replace(old, new)


# ---------------------------------------------------------------- identidad
rep('<title>MedStudents · Panel de Control</title>', '<title>MedStudents · Panel 2027</title>')
rep('console.log("MedStudents Panel v86 cargado");', 'console.log("MedStudents Panel ' + APP_VER + ' cargado");')
import re as _re
_m = _re.findall(r"b\.textContent='v9\d+';", html)
if len(_m) != 1:
    raise SystemExit('ERROR: no encontré la etiqueta de versión del panel base')
rep(_m[0], "b.textContent='" + APP_VER + "';")

rep('Panel administrativo 2026', 'Panel administrativo 2027')

# ---------------------------------------------------------------- datos separados
rep("const DB_KEY='medstudents_admin_v1';",
    "const APP_VER='" + APP_VER + "', MS_CICLO='2027', STATE_ID='ms2027', SEM_TXT='ENE–JUN 2027';\n"
    "const DB_KEY='medstudents_admin_2027';\n"
    "const DB_KEY_2026='medstudents_admin_v1';\n"
    "/* migraciones de un solo uso del 2026: en el 2027 NO deben correr */\n"
    "const MS27_FLAGS=['seedInt26B','limpExtraSem','seedGlobExt26','seedIntNov26','rmInt1','bioq2Precio','marcoAcceso1012','rmIncluidos'];")
# ids altos: nunca chocan con los del 2026 (reportes, morosos y portal comparten Supabase)
rep("let db={cursos:[],alumnos:[],insc:[],pagos:[],egresos:[],seq:1};",
    "let db={cursos:[],alumnos:[],insc:[],pagos:[],egresos:[],seq:2700001,cfg:{ciclo:'2027',seedInt26B:1,limpExtraSem:1,seedGlobExt26:1,seedIntNov26:1,rmInt1:1,bioq2Precio:1,marcoAcceso1012:1,rmIncluidos:1}};")

# claves del navegador propias del 2027 (mismo dominio github.io que el 2026)
for k in ['msadm_srv', 'msadm_lastsnap', 'msadm_autobk', 'msadm_ok', 'msadm_rol']:
    n = html.count("'" + k + "'")
    rep("'" + k + "'", "'" + k.replace('msadm_', 'msadm27_') + "'", n)

# fila de estado en Supabase
rep("filter:'id=eq.main'", "filter:'id=eq.'+STATE_ID")
n = html.count(".eq('id','main')")
rep(".eq('id','main')", ".eq('id',STATE_ID)", n)
n = html.count("id:'main',data:db")
rep("id:'main',data:db", "id:STATE_ID,data:db", n)
rep("id TEXT PRIMARY KEY DEFAULT 'main',", "id TEXT PRIMARY KEY DEFAULT 'ms2027',")
rep("VALUES ('main', '{}', 0)", "VALUES ('ms2027', '{}', 0)")
if "'main'" in html:
    left = [l.strip()[:120] for l in html.splitlines() if "'main'" in l]
    raise SystemExit('Quedan referencias a main: ' + repr(left))

# fotos diarias en su propia tabla
n = html.count("from('ms_snapshots')")
rep("from('ms_snapshots')", "from('ms27_snapshots')", n)
# candado del import del Forms
n = html.count("'import_forms'")
rep("'import_forms'", "'import_forms_2027'", n)

# reportes de pago: solo los del ciclo 2027
rep("""const{data,error}=await sbClient.from('ms_pagos_reportados')
      .select('*').order('created_at',{ascending:false}).limit(200);""",
    """const{data,error}=await sbClient.from('ms_pagos_reportados')
      .select('*').eq('ciclo',MS_CICLO).order('created_at',{ascending:false}).limit(200);""")
rep("on('postgres_changes',{event:'*',schema:'public',table:'ms_pagos_reportados'},payload=>{",
    "on('postgres_changes',{event:'*',schema:'public',table:'ms_pagos_reportados',filter:'ciclo=eq.'+MS_CICLO},payload=>{")
rep("from('ms_pagos_reportados').select('*').eq('estado','aprobado')",
    "from('ms_pagos_reportados').select('*').eq('ciclo',MS_CICLO).eq('estado','aprobado')")
# comprobantes leídos del Forms → se guardan con ciclo
rep("let{error}=await sbClient.from('ms_pagos_reportados').insert(fila);",
    "fila.ciclo=MS_CICLO;let{error}=await sbClient.from('ms_pagos_reportados').insert(fila);")

# morosos (suspensión de acceso) por ciclo
rep("nombre:nombreA(x.a),curso:nombreInsc(x.i),saldo:x.r,dias:x.d,activo:true,updated_at:new Date().toISOString()",
    "nombre:nombreA(x.a),curso:nombreInsc(x.i),saldo:x.r,dias:x.d,activo:true,ciclo:MS_CICLO,updated_at:new Date().toISOString()")
rep("await sbClient.from('ms_morosos').select('alumno_id').eq('activo',true);",
    "await sbClient.from('ms_morosos').select('alumno_id').eq('activo',true).eq('ciclo',MS_CICLO);")
rep(".update({activo:false,updated_at:new Date().toISOString()}).in('alumno_id',liberar);",
    ".update({activo:false,updated_at:new Date().toISOString()}).in('alumno_id',liberar).eq('ciclo',MS_CICLO);")

# ---------------------------------------------------------------- servidor / Forms 2027
rep("const SRV_URL_DEF='https://script.google.com/macros/s/",
    "const SRV_URL_2026='https://script.google.com/macros/s/")
rep("let srv={url:SRV_URL_DEF,key:''}",
    "const SRV_URL_DEF=''; /* el Apps Script del 2027 se pega en Google Forms → Servidor */\nlet srv={url:SRV_URL_DEF,key:''}")
rep("const FORMS_FILE_ID='1cDlHA4EKbW9CjFr6-UmJOHT6WZ4WzrXXQ-RBU-H8AOI';",
    "const FORMS_FILE_ID_2026='1cDlHA4EKbW9CjFr6-UmJOHT6WZ4WzrXXQ-RBU-H8AOI';")
rep("const FORMS_NAME='2026B SEMESTRAL MEDSTUDENTS FORMATO DE INSCRIPCIÓN (Respuestas)';",
    "const FORMS_NAME='2027 SEMESTRAL MEDSTUDENTS FORMATO DE INSCRIPCIÓN (Respuestas)';")
n = html.count('FORMS_FILE_ID') - html.count('FORMS_FILE_ID_2026')
if n:
    html = re.sub(r'FORMS_FILE_ID(?!_2026)', "((db.cfg&&db.cfg.formsFileId)||'')", html)
# filtro de fecha: nunca importar respuestas anteriores al ciclo 2027
rep("""    window._syncOkAt=arr?Date.now():(window._syncOkAt||0);
    if(!arr||!arr.length)return;""",
    """    window._syncOkAt=arr?Date.now():(window._syncOkAt||0);
    if(arr)arr=ms27FiltrarFilas(arr);
    if(!arr||!arr.length)return;""")

# ---------------------------------------------------------------- fuente: CRM de Odoo (no Google)
i0 = html.index("    if(!srv.url)return;\n    _syncUltima=Date.now();\n    let arr=null;\n    for(let intento=0;intento<3&&!arr;intento++){")
i1 = html.index("\n    }\n", i0) + len("\n    }\n")
html = html[:i0] + "    _syncUltima=Date.now();\n    let arr=await ms27LeerOdoo(); /* inscripciones del CRM de Odoo vía Supabase */\n" + html[i1:]
rep('<span class="tx">Google Forms</span>', '<span class="tx">Inscripciones Odoo</span>')
rep("else if(view==='forms')M.innerHTML=vForms();", "else if(view==='forms')M.innerHTML=ms27VistaOdoo();")
rep("cardSinMapa()+vBloqueados()+cardExAlumnos();", "cardSinMapa()+vBloqueados();")
rep("return base+cardExImport();", "return base;")
rep("toast('Forms sincronizado: '+nuevos+' alumno(s) nuevo(s), '+insN+' inscripción(es) creada(s) automáticamente.');",
    "toast('Odoo: '+nuevos+' alumno(s) nuevo(s), '+insN+' inscripción(es) creada(s) automáticamente.');")
rep("logA('AUTO-Forms: '+nuevos+' alumno(s) nuevos, '+insN+' inscripción(es)');",
    "logA('AUTO-Odoo: '+nuevos+' alumno(s) nuevos, '+insN+' inscripción(es)');")
rep("toast('Hay '+sinMapa+' respuesta(s) del Forms con una opción de curso sin mapear. Ve a Google Forms para asignarles curso (solo la primera vez).','err');",
    "toast('Hay '+sinMapa+' inscripción(es) de Odoo con un curso que no reconozco. Revisa Inscripciones Odoo.','err');")

rep("nota:'Inscrito automáticamente vía Google Forms ('+cursoTxt+')'", "nota:'Inscrito automáticamente desde Odoo ('+cursoTxt+')'")
rep("nota:'Alta automática vía Google Forms'", "nota:'Alta automática desde Odoo (formulario /inscripcion)'")
rep("nota:'Alta vía Forms · curso sin mapear: '+cursoTxt", "nota:'Alta desde Odoo · curso sin reconocer: '+cursoTxt")

rep("async function syncForms(silent){\n", "async function syncForms(silent){\n  return autoImportForms(); /* 2027: la única fuente es el CRM de Odoo */\n")

rep("              fecha:hoy(),proxPago:addMonth(hoy()),profesor:'Dr. Abdi',estado:'Activa',",
    "              fecha:(ms27FechaFila(r)||hoy()),proxPago:addMonth(ms27FechaFila(r)||hoy()),profesor:'Dr. Abdi',estado:'Activa',")
rep("b:false,alta:hoy(),nota:'Alta automática desde Odoo", "b:false,alta:(ms27FechaFila(r)||hoy()),nota:'Alta automática desde Odoo")

# ---------------------------------------------------------------- calendario 2027
n = html.count("'2026-08-03'")
rep("'2026-08-03'", "'2027-01-11'", n)
rep("{id:'santiago',nombre:'Santiago',activo:true,tarifas:[{desde:'2026-08-01',monto:1750}]},",
    "{id:'santiago',nombre:'Santiago',activo:true,tarifas:[{desde:'2027-01-01',monto:1750}]},")
rep("{id:'annya',nombre:'Annya',activo:true,tarifas:[{desde:'2026-08-01',monto:1600},{desde:'2026-09-01',monto:1200}]}",
    "{id:'annya',nombre:'Annya',activo:true,tarifas:[{desde:'2027-01-01',monto:1200}]}")
rep("db.cfg.nominaInicio='2026-08-01';", "db.cfg.nominaInicio='2027-01-09';")
rep("sabadosDesde(db.cfg.nominaInicio||'2026-08-01',hasta)", "sabadosDesde(db.cfg.nominaInicio||'2027-01-09',hasta)")
rep("card('Meta del semestre · 2026B'", "card('Meta del semestre · '+SEM_TXT")
rep("'Catálogo y programación de cursos · intensivos 2026B precargados'",
    "'Catálogo y programación de cursos · ciclo '+SEM_TXT")
rep("'Ej. Anatomía-Histología Semestral 2026'", "'Ej. Anatomía-Histología Semestral 2027'")
rep("Use AAAA-MM-DD, ej. 2026-08-15", "Use AAAA-MM-DD, ej. 2027-01-15")

# comparativa: semestre anterior = 2026B (se llena al traer los datos del 2026B)
rep("const SEM_ANT={\n  label:'Sem. 2026A (Ene–Jun 2026)',", "let SEM_ANT={\n  label:'Sem. 2026A (Ene–Jun 2026)',")
rep("Referencia: el semestre 2026A (Ene–Jun) se cobraron $791,387 en total según su control de Excel importado como referencia fija. Conforme avance el semestre actual la brecha se irá cerrando.",
    "Referencia: '+esc(SEM_ANT.label)+' cobró '+money(SEM_ANT.total)+' en total ('+esc(SEM_ANT.fuente||'control de Excel')+'). Conforme avance el semestre actual la brecha se irá cerrando.")

# ex-alumnos: textos genéricos
rep("card('📢 Ex-alumnos 2026A · '+ex.length+' en base'", "card('📢 Ex-alumnos · '+ex.length+' en base'")
rep("card('🗂 Ex-alumnos 2026A (base de remarketing)'", "card('🗂 Ex-alumnos (base de remarketing)'")
rep("logA('Importó base de '+d.length+' ex-alumnos 2026A');", "logA('Importó base de '+d.length+' ex-alumnos');")

# bienvenida: URLs de plataforma configurables (las del 2026 quedan como respaldo)
for mat, url in re.findall(r"(Anatomia|Histologia|Embriologia|Bioquimica): (https://www\.medstudents\.page/slides/[a-z0-9\-]+)", html):
    key = {'Anatomia': 'ANATOMÍA', 'Histologia': 'HISTOLOGÍA', 'Embriologia': 'EMBRIOLOGÍA', 'Bioquimica': 'BIOQUÍMICA'}[mat]
    old = mat + ': ' + url
    if html.count(old) == 1:
        rep(old, mat + ": '+ms27Plat('" + key + "')+'")

# ---------------------------------------------------------------- render: preparar 2027
rep("function render(){", "function render(){try{ms27Prep();}catch(e){console.log('ms27Prep',e);}", 1)

# Dashboard: tarjeta "Hoy" + aviso de traer 2026B
rep("""  hero+
  '<div class="kpis">'+
    kpi('Egresos totales',moneyH(egr),'','red')+""",
    """  ms27Bienvenida()+hero+ms27Hoy()+ms27Semestres()+
  '<div class="kpis">'+
    kpi('Egresos totales',moneyH(egr),'','red')+""")
rep("""  return topbar('Dashboard','Resumen general del negocio · '+new Date().toLocaleDateString('es-MX',{day:'numeric',month:'long',year:'numeric'}),""",
    """  return topbar('Dashboard','Semestre '+SEM_TXT+' · '+new Date().toLocaleDateString('es-MX',{day:'numeric',month:'long',year:'numeric'}),""")

# ---------------------------------------------------------------- CSS + módulo 2027
css = pathlib.Path(__file__).with_name('skin_2027.css').read_text(encoding='utf-8')
# la piel va al final para ganarle a los 9 bloques de estilo del v94
rep('</div><!-- /msadm -->', '<style id="ms27Skin">' + css + '</style>\n</div><!-- /msadm -->')

# ---------------------------------------------------------------- Liquid Glass: usuarios, roles, tema
rep('title="Trae ahora mismo las respuestas nuevas del Google Forms" onclick="MSADM.sincronizarYa()">🔄 Sincronizar Forms</button>',
    'title="Trae ahora mismo las inscripciones nuevas del CRM de Odoo" onclick="MSADM.ms27SyncOdoo()">🔄 Sincronizar Odoo</button>')
rep("""  const objetivo=(db.cfg&&db.cfg.pinHash)||PIN_DEF;
  const i=document.getElementById('msadmPin')""", """  const objetivo=ms27PinObjetivo();
  const i=document.getElementById('msadmPin')""")
rep("""  if(pinHash(v)===objetivo){
    pinGuardar();""", """  if(pinHash(v)===objetivo){
    pinGuardar();try{ms27Entrar();}catch(e){}""")
rep("""function rolActual(){
  if(!(db.cfg&&db.cfg.adminPin))return 'admin';""", """function rolActual(){
  if(window.__ms27Rol)return window.__ms27Rol();
  if(!(db.cfg&&db.cfg.adminPin))return 'admin';""")
rep("""  document.body.classList.toggle('msadmAsis',asis);
}""", """  document.body.classList.toggle('msadmAsis',asis);
  try{ms27RolMenu();}catch(e){}
}""")
rep("""  if(!currentUser){
    const n=prompt(""", """  if(!currentUser){try{const y=ms27Yo();if(y){currentUser=y.nombre;localStorage.setItem('msadm_user',currentUser);}}catch(e){}}
  if(!currentUser){
    const n=prompt(""")
rep("family=Playfair+Display:wght@600;700;800&", "family=Bebas+Neue&family=Playfair+Display:wght@600;700;800&")

mod = pathlib.Path(__file__).with_name('modulo_2027.js').read_text(encoding='utf-8')
rep("setTimeout(function(){try{chkAutoRespaldo();}catch(e){}},4000);\nload();\n})();",
    "setTimeout(function(){try{chkAutoRespaldo();}catch(e){}},4000);\n" + mod + "\nload();\n})();")

dst.write_text(html, encoding='utf-8')
print('OK', dst, len(html), 'bytes')
