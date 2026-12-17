/* ======================================================================
   MÓDULO CICLO 2027
   · Inscripciones desde el CRM de Odoo (vía Supabase), sin Google Sheets
   · Arranca desde cero: no guarda alumnos de semestres pasados
   · Estadísticas por semestre (solo números) y "cómo vamos"
   ====================================================================== */
const MS27_2026A={sem:'2026A',label:'Ene–Jun 2026',alumnos:194,ingresos:791387,
  grupos:{'Anato-Histo':62,'Embrio-Bioca':107,'Parciales':25},fuente:'control de Excel'};

function ms27Prep(){
  db.cfg=db.cfg||{};
  if(!db.cfg.ciclo)db.cfg.ciclo=MS_CICLO;
  MS27_FLAGS.forEach(f=>{if(!db.cfg[f])db.cfg[f]=1;});
  if(!db.cfg.formsDesde)db.cfg.formsDesde='2026-12-01';
  if(!db.cfg.odooFiltro)db.cfg.odooFiltro='Inscripción';
  /* primera vez en este navegador: reutiliza la conexión a Supabase y el PIN del panel 2026 */
  if(!db.cfg.ms27Con){
    db.cfg.ms27Con=1;
    try{
      const old=JSON.parse(localStorage.getItem(DB_KEY_2026)||'null');const oc=(old&&old.cfg)||{};
      ['sbUrl','sbKey','sbClave','pinHash'].forEach(k=>{if(oc[k]&&!db.cfg[k])db.cfg[k]=oc[k];});
    }catch(e){}
  }
  /* el 2027 no usa Google Forms/Sheets */
  if(srv&&srv.url){srv={url:'',key:''};try{store.set('msadm27_srv',JSON.stringify(srv));}catch(e){}}
  if(db.cfg.srv)delete db.cfg.srv;
  /* IA que lee comprobantes: la misma Edge Function del 2026B */
  if(!db.cfg.edgeUrl)db.cfg.edgeUrl='https://rxmwygxlrepqnhrpcqlk.supabase.co/functions/v1/leer-comprobante-ts';
  /* nada de bases de alumnos de semestres pasados */
  if(db.exAlumnos&&db.exAlumnos.length)db.exAlumnos=[];
  /* precios de preventa 2027 indicados por el Dr. Abdi (vigentes hasta el 25 de diciembre de 2026) */
  if(!db.cfg.precios27v){
    db.cfg.precios27v=1;
    db.cfg.precios27=Object.assign({},db.cfg.precios27||{},{'ANATOMÍA':3800,'HISTOLOGÍA':3300,'EMBRIOLOGÍA':3400,'BIOQUÍMICA':3600});
    if(!db.cfg.preciosHasta)db.cfg.preciosHasta='2026-12-25';
    ms27Precios();
    (db.cursos||[]).forEach(cu=>{if(!cursoEsIntensivo(cu)&&!cursoEsEspecial(cu)&&/2027/.test(cu.nombre||'')&&db.cfg.precios27[cu.materia])cu.precio=db.cfg.precios27[cu.materia];});
  }
  /* combos: $6,000 hasta el 25-dic-2026 y $6,500 desde el 26 (indicado por el Dr. Abdi) */
  if((db.cfg.precios27v||0)<2){
    db.cfg.precios27v=2;
    db.cfg.precios27=Object.assign({},db.cfg.precios27||{},{AH:6000,EB:6000});
    db.cfg.combosDespues={AH:6500,EB:6500};
  }
  /* preventa extendida al 1 de enero de 2027 (indicado por el Dr. Abdi el 17-dic) */
  if((db.cfg.precios27v||0)<3){db.cfg.precios27v=3;db.cfg.preciosHasta='2027-01-01';}
  ms27Precios();
  const h=ms27Hist().find(x=>x.sem==='2026B')||MS27_2026A;
  SEM_ANT={label:'Sem. '+h.sem+' ('+h.label+')',ingresos:{},alumnos:{['Alumnos '+h.sem]:h.alumnos},total:h.ingresos,fuente:h.fuente};
}
/* fecha de hoy en la hora local (no UTC) */
function ms27HoyLocal(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
/* precios del ciclo desde la configuración (se sincroniza entre usuarios) */
function ms27Precios(){
  const pr=(db.cfg&&db.cfg.precios27)||null;if(!pr)return;
  MATS_ORDEN.forEach(m=>{if(+pr[m]>0)PRECIO_MAT[m]=+pr[m];});
  const ph=db.cfg.preciosHasta,cd=db.cfg.combosDespues||{},vencio=!!(ph&&ms27HoyLocal()>ph);
  COMBOS.forEach(cb=>{const v=vencio&&+cd[cb.id]>0?+cd[cb.id]:+pr[cb.id];if(v>0)cb.precio=v;});
}
function ms27Hist(){db.cfg=db.cfg||{};if(!Array.isArray(db.cfg.hist))db.cfg.hist=[Object.assign({},MS27_2026A)];return db.cfg.hist;}
function ms27FechaFila(r){
  const v=r&&(r.t||r.ts||r.fecha);if(!v)return '';
  const d=new Date(String(v).replace(' ','T'));return isNaN(d)?String(v).slice(0,10):d.toISOString().slice(0,10);
}
function ms27FiltrarFilas(arr){
  const d=(db.cfg||{}).formsDesde;if(!d||!Array.isArray(arr))return arr;
  return arr.filter(r=>{const f=ms27FechaFila(r);return !f||f>=d;});
}
function ms27Plat(mat){
  const p=(db.cfg&&db.cfg.plat27)||{};
  return p[mat]||(db.cfg&&db.cfg.platUrl)||'https://www.medstudents.page/slides';
}

/* ---------- Catálogo 2027 (4 semestrales; precios editables en Cursos) ---------- */
function ms27Catalogo(){
  let n=0;
  MATS_ORDEN.forEach(m=>{
    if(db.cursos.some(c=>c.materia===m&&!cursoEsIntensivo(c)&&!cursoEsEspecial(c)))return;
    const nom=m.charAt(0)+m.slice(1).toLowerCase();
    db.cursos.push({id:uid(),nombre:nom+' Semestral 2027',materia:m,tipo:'Semestral',profesor:'Dr. Abdi',
      precio:PRECIO_MAT[m]||0,estatus:'Activo',inicio:(db.cfg&&db.cfg.semIni)||'2027-01-11',nota:'Creado para el ciclo 2027'});
    n++;
  });
  if(n)logA('Creó el catálogo 2027 ('+n+' cursos semestrales)');
  return n;
}

/* ---------- Lectura del CRM de Odoo (tabla ms_odoo_inscripciones) ---------- */
function ms27Partir(nom){
  const w=String(nom||'').trim().split(/\s+/).filter(Boolean);
  if(w.length<=1)return [w[0]||'',''];
  const k=w.length>=4?2:1;
  return [w.slice(0,k).join(' '),w.slice(k).join(' ')];
}
async function ms27LeerOdoo(){
  if(!sbClient||!sbInited){window._syncErr='Supabase sin conectar';return null;}
  const desde=(db.cfg||{}).formsDesde||'2026-12-01';
  const{data,error}=await sbClient.from('ms_odoo_inscripciones').select('*')
    .gte('creado',desde).eq('activo',true).order('creado',{ascending:true}).limit(3000);
  if(error){window._syncErr=error.message;return null;}
  const filtro=String((db.cfg||{}).odooFiltro||'').toLowerCase();
  const filas=(data||[]).filter(r=>!filtro||String(r.oportunidad||'').toLowerCase().indexOf(filtro)>=0);
  window._odooFilas=filas;window._odooLeido=Date.now();
  if(filas.length&&ms27Catalogo()){save();}
  return filas.filter(r=>String(r.cursos||'').trim()).map(r=>{
    const p=ms27Partir(r.nombre);
    return {n:p[0],a:p[1],e:r.correo||'',w:r.whatsapp||'',c:r.cursos,
      s:/irregular/i.test(r.cursos)?'Irregular':'Regular',od:r.etapa==='Inscrito'?'joined':'',t:r.creado};
  });
}

/* ---------- Vista "Inscripciones Odoo" ---------- */
function ms27VistaOdoo(){
  const f=window._odooFilas||[];
  const ins=f.filter(r=>r.etapa==='Inscrito').length,pen=f.length-ins;
  const err=window._syncErr?'<div class="pill bad" style="margin-bottom:12px">Error: '+esc(window._syncErr)+'</div>':'';
  const cuando=window._odooLeido?new Date(window._odooLeido).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'}):'—';
  const filas=f.slice().reverse().slice(0,300).map(r=>{
    const a=db.alumnos.find(x=>(x.email&&r.correo&&x.email.toLowerCase()===r.correo)||(r.whatsapp&&digits(x.whatsapp).slice(-10)===r.whatsapp));
    return '<tr><td>'+fdate(String(r.creado||'').slice(0,10))+'</td><td><b>'+esc(r.nombre||'')+'</b><div class="tsub">'+esc(r.correo||'')+' · '+esc(r.whatsapp||'')+'</div></td>'+
      '<td>'+esc(r.cursos||'—')+'</td><td>'+esc(r.universidad||'')+'</td>'+
      '<td><span class="pill '+(r.etapa==='Inscrito'?'ok':'gold')+'">'+esc(r.etapa||'—')+'</span></td>'+
      '<td>'+(a?'<button class="btn sm" onclick="MSADM.ficha('+a.id+')">Ver ficha</button>':'<span class="tsub">'+(String(r.cursos||'').trim()?'pendiente':'sin curso')+'</span>')+'</td></tr>';
  }).join('');
  return topbar('Inscripciones Odoo','Formulario /inscripcion → CRM de Odoo → este panel · última lectura '+cuando,
      '<button class="btn navy" onclick="MSADM.ms27SyncOdoo()">Actualizar ahora</button>')+err+
    '<div class="kpis">'+kpi('Recibidas en Odoo',f.length,'desde '+fdate((db.cfg||{}).formsDesde),'')+kpi('Inscritas',ins,'con acceso a la plataforma','ok')+kpi('Pendientes',pen,'sin comprobante validado','red')+'</div>'+
    card('Últimas inscripciones del CRM','',f.length?'<div class="tbl-wrap"><table><thead><tr><th>Fecha</th><th>Alumno</th><th>Cursos</th><th>Universidad</th><th>Etapa</th><th></th></tr></thead><tbody>'+filas+'</tbody></table></div>'
      :'<div class="empty"><div class="big">📭</div><b>Aún no llegan inscripciones de Odoo</b><p>Revisa que el webhook de Odoo esté activo (ver ODOO_CONEXION.md) y que Supabase esté conectado en Respaldo.</p></div>');
}
async function ms27SyncOdoo(){_syncUltima=0;await autoImportForms();render();toast('Inscripciones de Odoo actualizadas ✓');}

/* ---------- Estadísticas por semestre (solo números) ---------- */
function ms27Agregar(){
  const insc=db.insc||[];
  const ids=new Set(insc.map(i=>i.alumnoId));
  const activos=new Set(insc.filter(i=>i.estado!=='Baja').map(i=>i.alumnoId));
  const porMat={};MATS_ORDEN.forEach(m=>porMat[m]=0);const visto={};
  insc.forEach(i=>{if(esIntensivo(i))return;matsDe(i).forEach(m=>{const k=m+'|'+i.alumnoId;if(!visto[k]){visto[k]=1;porMat[m]=(porMat[m]||0)+1;}});});
  const intensivos=insc.filter(i=>esIntensivo(i)).length;
  const ingresos=(db.pagos||[]).filter(p=>!p.anulado).reduce((s,p)=>s+numMX(p.monto),0);
  const pf={};insc.forEach(i=>{const f=String(i.fecha||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(f))return;if(!pf[i.alumnoId]||f<pf[i.alumnoId])pf[i.alumnoId]=f;});
  const fs=Object.values(pf).sort();const ini=fs[0]||'';const curva=[];
  fs.forEach((f,k)=>{const d=Math.round((new Date(f)-new Date(ini))/864e5);if(curva.length&&curva[curva.length-1][0]===d)curva[curva.length-1][1]=k+1;else curva.push([d,k+1]);});
  return {alumnos:ids.size,activos:activos.size,bajas:ids.size-activos.size,porMat,intensivos,ingresos:Math.round(ingresos),inicio:ini,curva};
}
function ms27EnDia(curva,dia){let v=0;(curva||[]).forEach(p=>{if(p[0]<=dia)v=p[1];});return v;}
async function ms27TraerEstadisticas(){
  let old=null,fuente='';
  if(sbClient&&sbInited){
    try{const{data}=await sbClient.from('ms_state').select('data').eq('id','ma'+'in').single();if(data&&data.data&&data.data.insc){old=data.data;fuente='Supabase';}}catch(e){}
  }
  if(!old){try{const o=JSON.parse(localStorage.getItem(DB_KEY_2026)||'null');if(o&&o.insc&&o.insc.length){old=o;fuente='este navegador';}}catch(e){}}
  if(!old){toast('No encontré el panel 2026B. Conecta Supabase (Respaldo) o abre el panel 2026 en este navegador.','err');return;}
  const cur=db;let st;
  try{db=old;['cursos','alumnos','insc','pagos','egresos'].forEach(k=>{db[k]=db[k]||[];});st=ms27Agregar();}
  finally{db=cur;old=null;}
  if(!st||!st.alumnos){toast('El panel 2026B que encontré está vacío (0 alumnos). Conecta Supabase en Respaldo y vuelve a intentarlo.','err');return;}
  const h=ms27Hist().filter(x=>x.sem!=='2026B');
  h.push(Object.assign({sem:'2026B',label:'Ago–Dic 2026',fuente:'panel 2026B ('+fuente+')',tomado:hoy()},st));
  db.cfg.hist=h;
  logA('Guardó estadísticas del 2026B: '+st.alumnos+' alumnos, '+money(st.ingresos)+' cobrados (sin datos personales)');
  save();render();toast('Estadísticas 2026B guardadas ✓ '+st.alumnos+' alumnos · '+money(st.ingresos)+'. No se copió ningún alumno.');
}
function ms27EditarSemestre(){
  const lista=ms27Hist().slice().sort((a,b)=>a.sem.localeCompare(b.sem));
  openModal('Semestres anteriores',
    '<div class="tsub" style="white-space:normal;margin-bottom:10px">Solo se guardan números, nunca alumnos. Para agregar o corregir un semestre escribe su clave (ej. 2025B); si ya existe, se reemplaza.</div>'+
    '<div style="margin-bottom:12px">'+lista.map(x=>'<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--line)"><span><b>'+esc(x.sem)+'</b> · '+x.alumnos+' alumnos · '+money(x.ingresos)+'</span><button type="button" class="btn sm ghost" onclick="MSADM.ms27BorrarSem(\''+esc(x.sem)+'\')">Quitar</button></div>').join('')+'</div>'+
    '<div class="fld"><label>Semestre</label><input name="sem" placeholder="2025B"></div>'+
    '<div class="fld"><label>Periodo</label><input name="label" placeholder="Ago–Dic 2025"></div>'+
    '<div class="fld"><label>Alumnos</label><input name="alumnos" type="number" min="0"></div>'+
    '<div class="fld"><label>Cobrado (MXN)</label><input name="ingresos" type="number" min="0"></div>',
  fd=>{
    const sem=String(fd.get('sem')||'').trim().toUpperCase();if(!/^20\d\d[AB]$/.test(sem)){toast('Escribe el semestre como 2025A o 2025B.','err');return;}
    const h=ms27Hist().filter(x=>x.sem!==sem);
    h.push({sem,label:String(fd.get('label')||'').trim(),alumnos:+fd.get('alumnos')||0,ingresos:+fd.get('ingresos')||0,fuente:'captura manual'});
    db.cfg.hist=h;logA('Registró estadísticas del semestre '+sem);save();closeModal();render();
  },'Guardar');
}
function ms27BorrarSem(sem){if(!confirm('¿Quitar las estadísticas de '+sem+'?'))return;db.cfg.hist=ms27Hist().filter(x=>x.sem!==sem);save();closeModal();render();}

function ms27Semestres(){
  const act=ms27Agregar();
  const hist=ms27Hist().slice().sort((a,b)=>a.sem.localeCompare(b.sem));
  const prev=hist.filter(x=>x.sem<'2027A').slice(-1)[0];
  const filas=hist.concat([Object.assign({sem:'2027A',label:'Ene–Jun 2027 · en curso',actual:true},act)]);
  const mx=Math.max(1,...filas.map(x=>x.alumnos||0));
  const mats=MATS_ORDEN.map(m=>m.slice(0,4));
  const tabla='<div class="tbl-wrap"><table><thead><tr><th>Semestre</th><th class="num">Alumnos</th>'+mats.map(m=>'<th class="num">'+m.charAt(0)+m.slice(1).toLowerCase()+'.</th>').join('')+'<th class="num">Intensivos</th><th class="num">Cobrado</th><th style="width:30%"></th></tr></thead><tbody>'+
    filas.map(x=>'<tr'+(x.actual?' class="ms27-actual"':'')+'><td><b>'+esc(x.sem)+'</b><div class="tsub">'+esc(x.label||'')+'</div></td>'+
      '<td class="num"><b>'+(x.alumnos||0)+'</b></td>'+
      MATS_ORDEN.map(m=>'<td class="num">'+(x.porMat?(x.porMat[m]||0):'—')+'</td>').join('')+
      '<td class="num">'+(x.intensivos!=null?x.intensivos:'—')+'</td><td class="num">'+money(x.ingresos||0)+'</td>'+
      '<td><div class="bar-track" style="height:12px"><div class="bar-fill'+(x.actual?'':' gold')+'" style="width:'+Math.round((x.alumnos||0)/mx*100)+'%"></div></div></td></tr>').join('')+
    '</tbody></table></div>';
  let ritmo='';
  if(prev){
    const ini=act.inicio||(db.cfg||{}).formsDesde||hoy();
    const dia=Math.max(0,Math.round((new Date(hoy())-new Date(ini))/864e5));
    const antes=prev.curva&&prev.curva.length?ms27EnDia(prev.curva,dia):null;
    const pctTot=prev.alumnos?Math.round(act.alumnos/prev.alumnos*100):0;
    ritmo='<div style="display:flex;gap:22px;flex-wrap:wrap;padding:14px 18px;border-bottom:1px solid var(--line)">'+
      '<div><div class="tsub">Llevas en 2027</div><div class="ms27-num" style="font-size:34px;color:var(--navy)">'+act.alumnos+(act.alumnos===1?' alumno':' alumnos')+'</div><div class="tsub">'+pctTot+'% del total de '+esc(prev.sem)+' ('+prev.alumnos+')</div></div>'+
      (antes!=null?'<div><div class="tsub">'+esc(prev.sem)+' al día '+(dia+1)+' de inscripciones</div><div class="ms27-num" style="font-size:34px;color:var(--ink-soft)">'+antes+(antes===1?' alumno':' alumnos')+'</div><div class="tsub" style="font-weight:700;color:'+(act.alumnos>=antes?'var(--ok)':'var(--red)')+'">'+(act.alumnos>=antes?'Vas '+(act.alumnos-antes)+' arriba':'Vas '+(antes-act.alumnos)+' abajo')+' al mismo ritmo</div></div>':'')+
      '<div><div class="tsub">Cobrado 2027</div><div class="ms27-num" style="font-size:34px;color:var(--navy)">'+money(act.ingresos)+'</div><div class="tsub">'+(prev.ingresos?Math.round(act.ingresos/prev.ingresos*100):0)+'% de lo cobrado en '+esc(prev.sem)+'</div></div></div>';
  }
  const tiene26B=hist.some(x=>x.sem==='2026B');
  return card('Semestres · cómo vamos',
    (tiene26B?'':'<button class="btn sm pri" onclick="MSADM.ms27TraerEstadisticas()">Traer números del 2026B</button> ')+'<button class="btn sm" onclick="MSADM.ms27EditarSemestre()">Editar semestres</button>',
    ms27MetaHtml(act)+ritmo+tabla+'<div class="tsub" style="padding:10px 18px;white-space:normal">Solo se guardan totales por semestre; ningún nombre ni contacto de semestres pasados.</div>');
}

/* ---------- Tarjeta "Hoy" ---------- */
function ms27Hoy(){
  const hh=hoy();const en7=new Date(Date.now()+7*864e5).toISOString().slice(0,10);
  const act=db.insc.filter(i=>i.estado==='Activa'&&resto(i)>0);
  const vencer=act.filter(i=>{const d=dueDate(i);return d&&d>=hh&&d<=en7;}).length;
  const venc=act.filter(i=>{const d=dueDate(i);return d&&d<hh;}).length;
  const comp=(typeof repPend!=='undefined'?repPend:[]).filter(r=>r.estado==='pendiente').length;
  const pend=(window._odooFilas||[]).filter(r=>r.etapa!=='Inscrito').length;
  const it=(t,n,v,al)=>'<a class="'+(al&&n?'alerta':'')+'" onclick="MSADM.go(\''+v+'\')"><span>'+t+'</span><b>'+n+'</b></a>';
  return '<div class="ms27-hoy" aria-label="Hoy">'+
    it('Comprobantes por aprobar',comp,'validar',1)+
    it('Pendientes en Odoo',pend,'forms',1)+
    it('Por vencer en 7 días',vencer,'chkmes',0)+
    it('Pagos vencidos',venc,'cobranza',1)+'</div>';
}

/* ---------- Bienvenida al ciclo ---------- */
function ms27Bienvenida(){
  const falta=[];
  if(!sbCfg())falta.push('conectar Supabase (Respaldo)');
  else if(!(window._odooFilas||[]).length)falta.push('activar el webhook de Odoo (ODOO_CONEXION.md)');
  if(!ms27Hist().some(x=>x.sem==='2026B'&&x.alumnos>0))falta.push('traer los números del 2026B');
  const ph=(db.cfg||{}).preciosHasta;if(ph&&ms27HoyLocal()>ph)falta.push('revisar los precios por materia (la preventa terminó el '+ph.split('-').reverse().join('/')+')');
  if(!falta.length)return '';
  return '<div class="ms27-banner"><div><span class="ms27-ciclo">CICLO '+esc(SEM_TXT)+'</span><div style="margin-top:8px;font-size:14px">Para arrancar falta: <b>'+falta.map(esc).join(' · ')+'</b></div></div>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" onclick="MSADM.ms27Config()">Configurar ciclo 2027</button></div></div>';
}

/* ---------- Configuración del ciclo ---------- */
function ms27Config(){
  const c=db.cfg||{};const p=c.plat27||{};
  const f=(n,l,v,ph,t)=>'<div class="fld full"><label>'+l+'</label><input name="'+n+'" type="'+(t||'text')+'" value="'+esc(v||'')+'" placeholder="'+esc(ph||'')+'"></div>';
  openModal('Ciclo '+SEM_TXT+' · configuración',
    '<div class="tsub" style="white-space:normal;margin-bottom:10px">Las inscripciones llegan del CRM de Odoo (formulario /inscripcion). El 2027 arranca desde cero y vive aparte del 2026B.</div>'+
    f('formsDesde','Tomar inscripciones de Odoo creadas desde',c.formsDesde,'','date')+
    f('odooFiltro','Nombre de la oportunidad contiene',c.odooFiltro,'Inscripción')+
    f('semIni','Inicio de clases',c.semIni||'2027-01-11','','date')+
    f('meta27','Meta de ingresos del semestre (MXN)',c.meta27||'','ej. 900000','number')+
    '<div class="fld full"><button type="button" class="btn" onclick="MSADM.ms27Usuarios()">👥 Usuarios y PIN de cada quien</button> <button type="button" class="btn" onclick="MSADM.ms27CrearCursos()">📚 Crear los 4 cursos semestrales 2027</button></div>'+
    '<div class="tsub" style="margin:10px 0 4px;font-weight:700">Precios 2027 (fichas nuevas)</div>'+
    f('preciosHasta','Estos precios valen hasta',c.preciosHasta||'','','date')+
    MATS_ORDEN.map((m,ix)=>f('pr'+ix,m.charAt(0)+m.slice(1).toLowerCase()+' semestral',PRECIO_MAT[m],'','number')).join('')+
    COMBOS.map(cb=>{const nm='Combo '+cb.mats.map(x=>x.charAt(0)+x.slice(1).toLowerCase()).join(' + ');const pr0=(c.precios27||{})[cb.id]||cb.precio;return f('pc'+cb.id,nm+' (hasta esa fecha)',pr0,'','number')+f('pd'+cb.id,nm+' (desde el día siguiente)',(c.combosDespues||{})[cb.id]||'','vacío = no cambia','number');}).join('')+
    f('pANA','Plataforma · Anatomía',p['ANATOMÍA'],'https://www.medstudents.page/slides/…')+
    f('pHIS','Plataforma · Histología',p['HISTOLOGÍA'],'https://www.medstudents.page/slides/…')+
    f('pEMB','Plataforma · Embriología',p['EMBRIOLOGÍA'],'https://www.medstudents.page/slides/…')+
    f('pBIO','Plataforma · Bioquímica',p['BIOQUÍMICA'],'https://www.medstudents.page/slides/…'),
  fd=>{
    const g=k=>String(fd.get(k)||'').trim();
    db.cfg.formsDesde=g('formsDesde')||db.cfg.formsDesde;
    db.cfg.odooFiltro=g('odooFiltro');
    db.cfg.semIni=g('semIni')||db.cfg.semIni;
    db.cfg.meta27=+g('meta27')||0;
    db.cfg.preciosHasta=g('preciosHasta');
    const pr={};MATS_ORDEN.forEach((m,ix)=>{const v=+g('pr'+ix);if(v>0)pr[m]=v;});COMBOS.forEach(cb=>{const v=+g('pc'+cb.id);if(v>0)pr[cb.id]=v;});
    const cd={};COMBOS.forEach(cb=>{const v=+g('pd'+cb.id);if(v>0)cd[cb.id]=v;});db.cfg.combosDespues=cd;
    db.cfg.precios27=pr;ms27Precios();
    db.cursos.forEach(cu=>{if(!cursoEsIntensivo(cu)&&!cursoEsEspecial(cu)&&pr[cu.materia]&&/2027/.test(cu.nombre||''))cu.precio=pr[cu.materia];});
    db.cfg.plat27={'ANATOMÍA':g('pANA'),'HISTOLOGÍA':g('pHIS'),'EMBRIOLOGÍA':g('pEMB'),'BIOQUÍMICA':g('pBIO')};
    logA('Configuró el ciclo '+MS_CICLO);save();closeModal();render();toast('Ciclo 2027 configurado ✓');
    setTimeout(()=>{try{ms27SyncOdoo();}catch(e){}},300);
  },'Guardar');
}

/* ---------- Ciclo visible y menú ---------- */
function ms27Shell(){
  try{
    const br=document.querySelector('.msadm .brand');
    if(br&&!document.getElementById('ms27Chip')){const s=document.createElement('div');s.id='ms27Chip';s.className='ms27-ciclo';s.style.marginTop='10px';s.textContent='CICLO '+SEM_TXT;br.appendChild(s);}
    const nav=document.getElementById('msadmNav');
    if(nav&&!document.getElementById('ms27NavCfg')){const b=document.createElement('button');b.type='button';b.id='ms27NavCfg';b.innerHTML='<span class="ic">📅</span><span class="tx">Ciclo 2027</span>';b.onclick=()=>ms27Config();nav.appendChild(b);}
  }catch(e){}
}
setTimeout(ms27Shell,300);


/* ======================================================================
   LIQUID GLASS (prototipo "Panel MedStudents v2")
   · Entrar eligiendo usuario + PIN (propio o el del equipo)
   · Asistente: no ve Dashboard, Respaldo/bitácora, Finanzas ni Ciclo 2027
   · Modo claro / oscuro, fondo con luces, meta del semestre
   ====================================================================== */
const MS27_USU_DEF=[
  {nombre:'Abdi',rol:'Administrador',activo:true,foto:1},
  {nombre:'Keren Saldaña',rol:'Asistente',activo:true},
  {nombre:'Santy',rol:'Asistente',activo:true},
  {nombre:'Annya',rol:'Asistente',activo:true}];
const MS27_FOTO='https://www.medstudents.page/web/image/86985-c2baba5c/C83DEFFF-D3AE-47A1-BEED-D33E465EE69D.webp';
function ms27Usu(){db.cfg=db.cfg||{};if(!Array.isArray(db.cfg.usuarios27)||!db.cfg.usuarios27.length)db.cfg.usuarios27=MS27_USU_DEF.map(u=>Object.assign({},u));return db.cfg.usuarios27;}
function ms27Ini(n){return String(n||'?').split(/\s+/).filter(Boolean).slice(0,2).map(x=>x.charAt(0).toUpperCase()).join('');}
function ms27Av(u){return u&&u.foto?'<img class="ms27-av" src="'+MS27_FOTO+'" alt="">':'<span class="ms27-av">'+esc(ms27Ini(u&&u.nombre))+'</span>';}
function ms27Yo(){
  const us=ms27Usu().filter(u=>u.activo!==false);
  let n='';try{n=localStorage.getItem('msadm27_yo')||'';}catch(e){}
  return us.find(u=>u.nombre===n)||us.find(u=>u.rol==='Administrador')||us[0]||null;
}
function ms27Rol(){const y=ms27Yo();return y&&y.rol==='Asistente'?'asis':'admin';}
window.__ms27Rol=ms27Rol;
function ms27PinObjetivo(){const y=ms27Yo();return (y&&y.pin)||(db.cfg&&db.cfg.pinHash)||PIN_DEF;}

/* pantalla de entrada: tarjetas de usuario sobre el PIN */
function ms27LockUsuarios(){
  const der=document.querySelector('#msadmLock .lk-der');if(!der)return;
  let box=document.getElementById('ms27Users');
  if(!box){
    box=document.createElement('div');box.id='ms27Users';
    const sub=der.querySelector('.lk-sub');(sub||der.firstChild).insertAdjacentElement('afterend',box);
    const b=der.querySelector('.lk-bien');if(b)b.textContent='Panel MedStudents';
    if(sub)sub.textContent='Elige tu usuario para entrar';
  }
  const yo=ms27Yo();
  box.innerHTML='<div class="ms27-users">'+ms27Usu().filter(u=>u.activo!==false).map(u=>
    '<button type="button" class="'+(yo&&yo.nombre===u.nombre?'on':'')+'" data-u="'+esc(u.nombre)+'">'+ms27Av(u)+'<span><b>'+esc(u.nombre)+'</b><small>'+esc(u.rol)+'</small></span></button>').join('')+'</div>'+
    '<div class="ms27-lkhint">'+(yo&&yo.pin?'Escribe tu PIN personal':((db.cfg||{}).pinObligatorio?'Primera vez: escribe el PIN del equipo y luego crearás el tuyo':'Escribe el PIN del equipo'))+'</div>'+
    '<button type="button" class="ms27-olvide" onclick="MSADM.ms27OlvidePin()">¿Olvidaste el PIN?</button>';
  box.querySelectorAll('button[data-u]').forEach(b=>b.onclick=()=>{
    try{localStorage.setItem('msadm27_yo',b.dataset.u);}catch(e){}
    ms27LockUsuarios();const i=document.getElementById('msadmPin');if(i){i.value='';i.focus();}
    document.querySelectorAll('#msadmDots i').forEach(x=>x.className='');
    const e=document.getElementById('msadmPinErr');if(e)e.textContent='';
  });
}
/* PIN olvidado: se restablece demostrando la clave de equipo de Supabase (solo la tiene el administrador).
   De paso deja conectado este navegador a la nube. */
const MS27_SB_URL='https://rxmwygxlrepqnhrpcqlk.supabase.co';
async function ms27ClaveValida(url,key,clave){
  const h={apikey:key,Authorization:'Bearer '+key,'x-ms-clave':clave,'Content-Type':'application/json'};
  try{
    const r=await fetch(url+'/rest/v1/rpc/ms_debug_header',{method:'POST',headers:h,body:'{}'});
    if(r.ok){const d=await r.json();if(Array.isArray(d)&&d.length&&'coincide' in d[0])return d[0].coincide===true;}
  }catch(e){}
  try{
    const r=await fetch(url+'/rest/v1/ms_state?select=id&limit=1',{headers:h});
    if(!r.ok)return false;const d=await r.json();return Array.isArray(d)&&d.length>0;
  }catch(e){return false;}
}
function ms27OlvidePin(){
  const c=db.cfg||{};
  const f=(n,l,v,t,ph)=>'<div class="fld full"><label>'+l+'</label><input name="'+n+'" type="'+(t||'text')+'" value="'+esc(v||'')+'" placeholder="'+esc(ph||'')+'" autocomplete="off"></div>';
  openModal('Restablecer el PIN del equipo',
    '<div class="tsub" style="grid-column:1/-1;white-space:normal;margin-bottom:6px">Solo el administrador puede hacerlo: escribe la <b>clave de equipo</b> de Supabase. Si es correcta, eliges el PIN nuevo y este navegador queda conectado a la nube.</div>'+
    f('url','URL del proyecto Supabase',c.sbUrl||MS27_SB_URL)+
    f('key','Llave publishable (anon) de Supabase',c.sbKey||'','text','sb_publishable_…')+
    f('clave','Clave de equipo','','password')+
    '<div class="fld"><label>PIN nuevo</label><input name="p1" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" placeholder="····"></div>'+
    '<div class="fld"><label>Repítelo</label><input name="p2" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" placeholder="····"></div>',
  async fd=>{
    const g=k=>String(fd.get(k)||'').trim();
    const url=g('url').replace(/\/+$/,''),key=g('key'),clave=g('clave'),a=g('p1'),b=g('p2');
    if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)){toast('Revisa la URL de Supabase.','err');return;}
    if(!key||!clave){toast('Falta la llave publishable o la clave de equipo.','err');return;}
    if(!/^\d{4}$/.test(a)){toast('El PIN debe ser de 4 dígitos.','err');return;}
    if(a!==b){toast('Los dos PIN no coinciden.','err');return;}
    toast('Verificando la clave con Supabase…');
    if(!(await ms27ClaveValida(url,key,clave))){toast('Supabase no aceptó esa clave de equipo (o la llave). No se cambió nada.','err');return;}
    db.cfg=db.cfg||{};
    db.cfg.sbUrl=url;db.cfg.sbKey=key;db.cfg.sbClave=clave;
    const nuevo=pinHash(a);db.cfg.pinHash=nuevo;
    const adm=ms27Usu().find(u=>u.rol==='Administrador');if(adm&&adm.pin)delete adm.pin;
    try{localStorage.setItem('msadm27_yo',adm?adm.nombre:'Abdi');}catch(e){}
    logA('Restableció el PIN del equipo con la clave de Supabase');
    save();closeModal();pinGuardar();
    try{ms27Entrar();}catch(e){}
    const lk=document.getElementById('msadmLock');if(lk)lk.classList.add('oculto');
    try{await initSupabase();}catch(e){}
    if(db.cfg.pinHash!==nuevo){db.cfg.pinHash=nuevo;save();}
    render();
    toast((/^(\d)\1{3}$/.test(a)||a==='1234'?'PIN restablecido ✓ Ojo: es muy fácil de adivinar; cámbialo cuando puedas. ':'PIN restablecido ✓ ')+'Este navegador ya quedó conectado a Supabase.');
  },'Verificar y guardar');
}
/* al entrar: identidad, rol y vista permitida */
function ms27Entrar(){
  const y=ms27Yo();if(!y)return;
  try{currentUser=y.nombre;localStorage.setItem('msadm_user',y.nombre);}catch(e){}
  try{if(sbPresCh)sbPresCh.track({user:currentUser,view:view,t:Date.now(),online:true}).catch(()=>{});}catch(e){}
  try{aplicarRol();}catch(e){}
  ms27Pie();
  if(ms27Rol()==='asis'&&['dash','ajustes','fin','egresos','conciliacion'].includes(view))go('alumnos');
  if(!y.pin&&(db.cfg||{}).pinObligatorio)setTimeout(()=>{try{ms27MiPin(true);}catch(e){}},700);
}
/* cada usuario elige su PIN (se sincroniza con la nube junto con la configuración) */
function ms27MiPin(primera){
  const y=ms27Yo();if(!y)return;
  const inp=(n,l)=>'<div class="fld full"><label>'+l+'</label><input name="'+n+'" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" placeholder="····"></div>';
  openModal(primera?'Hola, '+y.nombre+' · crea tu PIN':'Cambiar mi PIN',
    '<div class="tsub" style="grid-column:1/-1;white-space:normal;margin-bottom:6px">'+(primera?'Es la primera vez que entras con tu usuario. Elige un PIN de 4 dígitos que solo tú sepas; desde ahora entrarás con él.':'Escribe tu nuevo PIN de 4 dígitos.')+' Evita 1234, 0000 o el año.</div>'+
    inp('p1','Nuevo PIN')+inp('p2','Repítelo'),
  fd=>{
    const a=String(fd.get('p1')||'').trim(),b=String(fd.get('p2')||'').trim();
    if(!/^\d{4}$/.test(a)){toast('El PIN debe ser de 4 dígitos.','err');return;}
    if(a!==b){toast('Los dos PIN no coinciden.','err');return;}
    if(/^(\d)\1{3}$/.test(a)||['1234','4321','2026','2027'].includes(a)){toast('Ese PIN es muy fácil de adivinar. Elige otro.','err');return;}
    const u=ms27Usu().find(x=>x.nombre===y.nombre);if(!u)return;
    u.pin=pinHash(a);logA(u.nombre+' '+(primera?'creó':'cambió')+' su PIN');
    save();closeModal();ms27LockUsuarios();toast('Listo, '+u.nombre+': tu PIN quedó guardado ✓');
  },'Guardar mi PIN');
}
function ms27Salir(){try{bloquear();}catch(e){}ms27LockUsuarios();}

/* pie del menú: quién soy, tema y salir */
function ms27Tema(t){
  try{if(t)localStorage.setItem('msadm27_tema',t);}catch(e){}
  let v='';try{v=localStorage.getItem('msadm27_tema')||'';}catch(e){}
  if(!v){try{v=window.matchMedia('(prefers-color-scheme: dark)').matches?'oscuro':'claro';}catch(e){v='claro';}}
  const root=document.querySelector('.msadm');if(root)root.classList.toggle('ms27-dark',v==='oscuro');
  document.querySelectorAll('.ms27-tema button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===v?'true':'false'));
}
function ms27Pie(){
  const foot=document.querySelector('.msadm .side-foot');if(!foot)return;
  let d=document.getElementById('ms27Me');
  if(!d){d=document.createElement('div');d.id='ms27Me';foot.insertBefore(d,foot.firstChild);}
  const y=ms27Yo();
  d.innerHTML='<div class="ms27-me">'+ms27Av(y)+'<span><b>'+esc(y?y.nombre:'')+'</b><small>'+esc(y?y.rol:'')+'</small></span>'+
    '<button type="button" class="btn" onclick="MSADM.ms27MiPin()">Mi PIN</button><button type="button" class="btn" onclick="MSADM.ms27Salir()">Salir</button></div>'+
    '<div class="ms27-tema" role="group" aria-label="Tema"><button type="button" data-t="claro" onclick="MSADM.ms27Tema(\'claro\')">☀ Claro</button><button type="button" data-t="oscuro" onclick="MSADM.ms27Tema(\'oscuro\')">☾ Oscuro</button></div>';
  ms27Tema();
}
/* asistente: también oculta Dashboard, Respaldo y Ciclo 2027 */
function ms27RolMenu(){
  const asis=ms27Rol()==='asis';
  document.querySelectorAll('.msadm .side button[data-v="dash"],.msadm .side button[data-v="ajustes"],#ms27NavCfg').forEach(b=>{b.style.display=asis?'none':'';});
}

/* gestión de usuarios (Ciclo 2027 › Usuarios) */
function ms27Usuarios(){
  if(ms27Rol()==='asis'){toast('Solo el administrador gestiona usuarios.','err');return;}
  const us=ms27Usu();
  openModal('Usuarios del panel',
    '<div class="tsub" style="grid-column:1/-1;white-space:normal;margin-bottom:10px">Por ahora todos entran con el PIN del equipo. Cuando el equipo esté confirmado, activa «Pedir PIN propio» y cada quien creará el suyo al entrar. Si alguien lo olvida, pulsa «Quitar PIN propio» y lo vuelve a crear al entrar. Al desactivar a alguien pierde el acceso, pero su nombre se conserva en la bitácora. El asistente no ve Dashboard, Respaldo, Finanzas ni Ciclo 2027.</div>'+
    us.map((u,ix)=>'<div style="grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 12px;margin-bottom:8px;border-radius:18px;border:1px solid var(--lg-edge);background:var(--lg-inner)">'+
      ms27Av(u)+'<div style="flex:1;min-width:140px"><b>'+esc(u.nombre)+'</b><div class="tsub">'+esc(u.rol)+(u.pin?' · PIN propio':' · PIN del equipo')+(u.activo===false?' · desactivado':'')+'</div></div>'+
      '<button type="button" class="btn sm" onclick="MSADM.ms27UsuPin('+ix+')">'+(u.pin?'Quitar PIN propio':'Poner PIN propio')+'</button>'+
      (u.rol==='Administrador'?'':'<button type="button" class="btn sm" onclick="MSADM.ms27UsuActivo('+ix+')">'+(u.activo===false?'Activar':'Desactivar')+'</button>')+'</div>').join('')+
    '<div class="fld full" style="margin-top:12px"><label>Nuevo usuario (rol asistente)</label><input name="nuevo" placeholder="Nombre"></div>'+
    '<div class="fld full"><label style="display:flex;gap:8px;align-items:center;text-transform:none;letter-spacing:0"><input type="checkbox" name="pinObl" style="width:auto"'+((db.cfg||{}).pinObligatorio?' checked':'')+'> Pedir PIN propio: cada quien crea el suyo la próxima vez que entre</label></div>',
  fd=>{
    db.cfg.pinObligatorio=!!fd.get('pinObl');
    const n=String(fd.get('nuevo')||'').trim();
    if(n){if(us.some(u=>u.nombre.toLowerCase()===n.toLowerCase())){toast('Ya existe ese usuario.','err');return;}us.push({nombre:n,rol:'Asistente',activo:true});logA('Agregó al usuario '+n);}
    save();closeModal();ms27LockUsuarios();toast(n?'Usuario agregado ✓':'Listo ✓');
  },'Guardar');
}
function ms27UsuPin(ix){
  const u=ms27Usu()[ix];if(!u)return;
  if(u.pin){delete u.pin;logA('Quitó el PIN propio de '+u.nombre);}
  else{const p=prompt('PIN propio de '+u.nombre+' (4 dígitos):');if(p===null)return;if(!/^\d{4}$/.test(p)){toast('El PIN debe ser de 4 dígitos.','err');return;}u.pin=pinHash(p);logA('Puso PIN propio a '+u.nombre);}
  save();closeModal();ms27Usuarios();
}
function ms27UsuActivo(ix){
  const u=ms27Usu()[ix];if(!u||u.rol==='Administrador')return;
  u.activo=u.activo===false;logA((u.activo?'Activó':'Desactivó')+' a '+u.nombre);save();closeModal();ms27Usuarios();
}

/* meta del semestre (Configuración del ciclo) */
function ms27MetaHtml(act){
  const m=+(db.cfg&&db.cfg.meta27)||0;if(!m)return '';
  const pct=Math.min(100,Math.round((act.ingresos||0)/m*100));
  return '<div class="ms27-meta" style="padding:4px 0 14px"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><span class="tsub">Meta del semestre</span><b>'+pct+'% de '+money(m)+'</b></div><div class="t"><i style="width:'+pct+'%"></i></div></div>';
}

/* fondo con luces + brillo que sigue al cursor */
function ms27Glass(){
  const root=document.querySelector('.msadm');if(!root)return;
  if(!root.querySelector('.ms27-blobs')){const b=document.createElement('div');b.className='ms27-blobs';b.innerHTML='<i></i><i></i><i></i><i></i>';root.insertBefore(b,root.firstChild);}
  let raf=0;
  root.addEventListener('pointermove',e=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;root.style.setProperty('--mx',e.clientX+'px');root.style.setProperty('--my',e.clientY+'px');});},{passive:true});
  const nav=document.getElementById('msadmNav'),main=document.getElementById('msadmMain');
  if(nav&&main)nav.addEventListener('click',()=>{main.classList.remove('ms27-anim');void main.offsetWidth;main.classList.add('ms27-anim');setTimeout(()=>main.classList.remove('ms27-anim'),600);});
  ms27Tema();ms27LockUsuarios();ms27Pie();
  if(pinOK())ms27Entrar();
}
setTimeout(ms27Glass,250);
setInterval(()=>{try{ms27RolMenu();}catch(e){}},1500);
Object.assign(window.MSADM,{ms27OlvidePin,ms27MiPin,ms27Salir,ms27Tema,ms27Usuarios,ms27UsuPin,ms27UsuActivo});

/* ---------- Aviso de versión nueva (GitHub Pages tarda en publicar) ---------- */
function ms27ChecarVersion(){
  if(!/^https?:/.test(location.protocol))return;
  fetch(location.pathname+'?v='+Date.now(),{cache:'no-store'}).then(r=>r.text()).then(t=>{
    const m=t.match(/APP_VER='([^']+)'/);
    if(m&&m[1]!==APP_VER&&!document.getElementById('ms27Nueva')){
      const d=document.createElement('div');d.id='ms27Nueva';d.textContent='Hay una versión nueva del panel ('+m[1]+'). Toca para recargar.';
      d.onclick=()=>{location.href=location.pathname+'?v='+m[1];};document.body.appendChild(d);
    }
  }).catch(()=>{});
}
setTimeout(ms27ChecarVersion,15000);setInterval(ms27ChecarVersion,10*60*1000);
function ms27CrearCursos(){const n=ms27Catalogo();save();render();toast(n?('Se crearon '+n+' cursos semestrales 2027 ✓'):'Los 4 cursos semestrales 2027 ya existen.');}
Object.assign(window.MSADM,{ms27CrearCursos,ms27Catalogo,ms27Config,ms27Hoy,ms27SyncOdoo,ms27TraerEstadisticas,ms27EditarSemestre,ms27BorrarSem});

/* antes de cualquier temporizador del v94 */
try{ms27Prep();}catch(e){}
