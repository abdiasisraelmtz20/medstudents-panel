/* ======================================================================
   MÓDULO CICLO 2027 · separación del 2026B, puente de datos y "Hoy"
   ====================================================================== */
let _ms27Aviso2026=false;
function ms27Prep(){
  db.cfg=db.cfg||{};
  if(!db.cfg.ciclo)db.cfg.ciclo=MS_CICLO;
  MS27_FLAGS.forEach(f=>{if(!db.cfg[f])db.cfg[f]=1;});
  if(!db.cfg.formsDesde)db.cfg.formsDesde='2026-12-01';
  /* primera vez en este navegador: reutiliza la conexión a Supabase y el PIN del panel 2026 */
  if(!db.cfg.ms27Con){
    db.cfg.ms27Con=1;
    try{
      const old=JSON.parse(localStorage.getItem(DB_KEY_2026)||'null');const oc=(old&&old.cfg)||{};
      ['sbUrl','sbKey','sbClave','pinHash'].forEach(k=>{if(oc[k]&&!db.cfg[k])db.cfg[k]=oc[k];});
    }catch(e){}
  }
  if(db.cfg.semAnt&&db.cfg.semAnt.total)SEM_ANT=db.cfg.semAnt;
  /* nunca leer el Apps Script del 2026 desde el panel 2027 */
  if(srv&&srv.url&&srv.url===SRV_URL_2026){
    srv={url:'',key:''};try{store.set('msadm27_srv',JSON.stringify(srv));}catch(e){}
    if(db.cfg.srv&&db.cfg.srv.url===SRV_URL_2026)delete db.cfg.srv;
    if(!_ms27Aviso2026){_ms27Aviso2026=true;setTimeout(()=>toast('El panel 2027 no lee el Forms del 2026B. Pega la URL del Apps Script 2027 en Google Forms.','err'),800);}
  }
}
function ms27FechaFila(r){
  const v=r&&(r.t||r.ts||r.fecha||r.marca||r.time||r.timestamp);if(!v)return '';
  const m=String(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if(m)return m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
  const d=new Date(v);return isNaN(d)?'':d.toISOString().slice(0,10);
}
function ms27FiltrarFilas(arr){
  const d=(db.cfg||{}).formsDesde;if(!d||!Array.isArray(arr))return arr;
  return arr.filter(r=>{const f=ms27FechaFila(r);return !f||f>=d;});
}
function ms27Plat(mat){
  const p=(db.cfg&&db.cfg.plat27)||{};
  return p[mat]||(db.cfg&&db.cfg.platUrl)||'https://www.medstudents.page/slides';
}

/* ---------- Tarjeta "Hoy" (Propuesta A) ---------- */
function ms27Hoy(){
  const hh=hoy();const en7=new Date(Date.now()+7*864e5).toISOString().slice(0,10);
  const act=db.insc.filter(i=>i.estado==='Activa'&&resto(i)>0);
  const vencer=act.filter(i=>{const d=dueDate(i);return d&&d>=hh&&d<=en7;}).length;
  const venc=act.filter(i=>{const d=dueDate(i);return d&&d<hh;}).length;
  const comp=(typeof repPend!=='undefined'?repPend:[]).filter(r=>r.estado==='pendiente').length;
  const sinMapa=db.alumnos.filter(a=>a.sinMapa&&!db.insc.some(i=>i.alumnoId===a.id&&i.estado!=='Baja')).length;
  const it=(t,n,v,al)=>'<a class="'+(al&&n?'alerta':'')+'" onclick="MSADM.go(\''+v+'\')"><span>'+t+'</span><b>'+n+'</b></a>';
  return '<div class="ms27-hoy" aria-label="Hoy">'+
    it('Comprobantes por aprobar',comp,'validar',1)+
    it('Por vencer en 7 días',vencer,'chkmes',0)+
    it('Pagos vencidos',venc,'cobranza',1)+
    it('Curso sin reconocer',sinMapa,'alumnos',1)+'</div>';
}

/* ---------- Bienvenida al ciclo ---------- */
function ms27Bienvenida(){
  const c=db.cfg||{};const falta=[];
  if(!c.imp2026)falta.push('traer catálogo, configuración y ex-alumnos del 2026B');
  if(!srv||!srv.url)falta.push('conectar el Apps Script del Forms 2027');
  if(!sbCfg())falta.push('conectar Supabase');
  if(!falta.length)return '';
  return '<div class="ms27-banner"><div><span class="ms27-ciclo">CICLO '+esc(SEM_TXT)+'</span><div style="margin-top:8px;font-size:14px">Para arrancar el 2027 falta: <b>'+falta.map(esc).join(' · ')+'</b></div></div>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap">'+
    (!c.imp2026?'<button class="btn" onclick="MSADM.ms27Importar()">Traer datos del 2026B</button>':'')+
    '<button class="btn" onclick="MSADM.ms27Config()">Configurar ciclo 2027</button></div></div>';
}

/* ---------- Configuración del ciclo ---------- */
function ms27Config(){
  const c=db.cfg||{};const p=c.plat27||{};
  const f=(n,l,v,ph,t)=>'<div class="fld full"><label>'+l+'</label><input name="'+n+'" type="'+(t||'text')+'" value="'+esc(v||'')+'" placeholder="'+esc(ph||'')+'"></div>';
  openModal('Ciclo '+SEM_TXT+' · configuración',
    '<div class="tsub" style="white-space:normal;margin-bottom:10px">Todo lo del 2027 vive aparte del 2026B: datos locales, fila <b>'+STATE_ID+'</b> en Supabase, fotos diarias y reportes de pago marcados con ciclo '+MS_CICLO+'.</div>'+
    f('srvUrl','URL del Apps Script 2027 (implementación web)',srv.url,'https://script.google.com/macros/s/…/exec')+
    f('srvKey','Token del Apps Script (si lo usa)',srv.key,'')+
    f('formsDesde','Importar respuestas del Forms desde',c.formsDesde,'','date')+
    f('semIni','Inicio de clases',c.semIni||'2027-01-11','','date')+
    f('pANA','Plataforma · Anatomía',p['ANATOMÍA'],'https://www.medstudents.page/slides/…')+
    f('pHIS','Plataforma · Histología',p['HISTOLOGÍA'],'https://www.medstudents.page/slides/…')+
    f('pEMB','Plataforma · Embriología',p['EMBRIOLOGÍA'],'https://www.medstudents.page/slides/…')+
    f('pBIO','Plataforma · Bioquímica',p['BIOQUÍMICA'],'https://www.medstudents.page/slides/…')+
    f('waGroup','Grupo de WhatsApp general (opcional)',c.waGroup,'https://chat.whatsapp.com/…'),
  fd=>{
    const g=k=>String(fd.get(k)||'').trim();
    const url=g('srvUrl');
    if(url&&url===SRV_URL_2026){toast('Esa es la URL del Apps Script 2026B. Publica una implementación nueva para el 2027.','err');return;}
    srv={url:url,key:g('srvKey')};store.set('msadm27_srv',JSON.stringify(srv));
    db.cfg.srv={url:srv.url,key:srv.key};
    db.cfg.formsDesde=g('formsDesde')||db.cfg.formsDesde;
    db.cfg.semIni=g('semIni')||db.cfg.semIni;
    db.cfg.plat27={'ANATOMÍA':g('pANA'),'HISTOLOGÍA':g('pHIS'),'EMBRIOLOGÍA':g('pEMB'),'BIOQUÍMICA':g('pBIO')};
    if(g('waGroup'))db.cfg.waGroup=g('waGroup');
    logA('Configuró el ciclo '+MS_CICLO);save();closeModal();render();toast('Ciclo 2027 configurado ✓');
    if(srv.url)setTimeout(()=>{try{autoImportForms();}catch(e){}},500);
  },'Guardar');
}

/* ---------- Traer datos del 2026B ---------- */
async function ms27Importar(){
  let old=null,fuente='';
  if(sbClient&&sbInited){
    try{const{data}=await sbClient.from('ms_state').select('data').eq('id','ma'+'in').single();if(data&&data.data&&data.data.alumnos){old=data.data;fuente='Supabase';}}catch(e){}
  }
  if(!old){try{const o=JSON.parse(localStorage.getItem(DB_KEY_2026)||'null');if(o&&o.alumnos){old=o;fuente='este navegador';}}catch(e){}}
  if(!old){toast('No encontré los datos del 2026B. Conecta Supabase (Respaldo) o abre el panel 2026 en este navegador.','err');return;}
  const cur=db;let ex=[],total=0,ingresos={},cursos=[],deudores=0;
  try{
    db=old;db.insc=db.insc||[];db.pagos=db.pagos||[];db.cursos=db.cursos||[];
    db.pagos.filter(p=>!p.anulado).forEach(p=>{
      const m=numMX(p.monto);total+=m;
      const i=insc(p.inscId),c=i?curso(i.cursoId):null;const k=c?c.nombre:'Otros';ingresos[k]=(ingresos[k]||0)+m;
    });
    db.alumnos.forEach(a=>{
      const ins=db.insc.filter(i=>i.alumnoId===a.id);if(!ins.length)return;
      const debe=ins.filter(i=>i.estado==='Activa').reduce((s,i)=>s+resto(i),0);if(debe>0)deudores++;
      ex.push({n:String(a.nombre||'').trim(),a:String(a.apellido||'').trim(),e:String(a.email||'').toLowerCase().trim(),w:digits(a.whatsapp).slice(-10),
        s:a.estatus||'',c:ins.map(i=>{const c=curso(i.cursoId);return c?c.nombre:'';}).filter(Boolean).join(', '),t:'2026B',d:Math.round(debe)});
    });
    cursos=db.cursos.map(c=>Object.assign({},c));
  }finally{db=cur;}
  const nCur=db.cursos.length?0:cursos.length;
  if(!confirm('TRAER DATOS DEL 2026B ('+fuente+')\n\n· '+ex.length+' alumnos pasan a la base de ex-alumnos (campañas y detección de recurrentes)\n· '+deudores+' con adeudo del 2026B quedan marcados\n· Comparativa: '+money(total)+' cobrados en 2026B\n· '+(nCur?nCur+' cursos del catálogo (como Programado)':'Catálogo: ya tienes cursos 2027, no se copia')+'\n· Configuración: tarifas, nómina, datos de pago, grupos y bloqueados del Forms\n\nNo se copian inscripciones ni pagos: el 2027 arranca en cero.\n¿Continuar?'))return;
  /* ex-alumnos: une con la base existente (2026A) sin duplicar */
  const base={};(db.exAlumnos||[]).forEach(x=>{base[x.e||x.w||(x.n+x.a)]=x;});
  ex.forEach(x=>{const k=x.e||x.w||(x.n+x.a);base[k]=Object.assign({},base[k]||{},x,{lc:(base[k]&&base[k].lc)||x.lc});});
  db.exAlumnos=Object.values(base);
  /* catálogo */
  if(nCur){
    cursos.forEach(c=>{c.id=uid();c.estatus='Programado';c.nombre=String(c.nombre||'').replace(/2026\s*B/gi,'2027').replace(/2026/g,'2027');db.cursos.push(c);});
  }
  /* configuración reutilizable */
  const no=new Set(['sbUrl','sbKey','sbClave','pinHash','srv','formsComp','morUltSync','nominaInicio','semIni','semSem','ciclo','semAnt','imp2026','ms27Con','formsFileId','formsDesde','plat27','bloqBajas','campMsg'].concat(MS27_FLAGS));
  const oc=old.cfg||{};Object.keys(oc).forEach(k=>{if(!no.has(k)&&db.cfg[k]==null)db.cfg[k]=JSON.parse(JSON.stringify(oc[k]));});
  db.bloqueoForms=Object.assign({},old.bloqueoForms||{},db.bloqueoForms||{});
  /* comparativa */
  const top={};Object.keys(ingresos).sort((a,b)=>ingresos[b]-ingresos[a]).slice(0,12).forEach(k=>top[k]=Math.round(ingresos[k]));
  db.cfg.semAnt={label:'Sem. 2026B (Ago–Dic 2026)',ingresos:top,alumnos:{'Inscritos 2026B':ex.length},total:Math.round(total),fuente:'panel 2026B, '+fuente};
  SEM_ANT=db.cfg.semAnt;
  db.cfg.imp2026=hoy();
  logA('Trajo datos del 2026B: '+ex.length+' ex-alumnos, '+nCur+' cursos, comparativa '+money(total));
  save();render();toast('Listo ✓ '+ex.length+' ex-alumnos y '+nCur+' cursos traídos del 2026B.');
}
/* adeudo del 2026B visible al abrir la ficha de un recurrente */
function ms27Adeudo2026(a){const m=a&&exMatch(a.email,a.whatsapp);return m&&m.t==='2026B'&&m.d>0?m.d:0;}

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
Object.assign(window.MSADM,{ms27Config,ms27Importar,ms27Hoy,ms27Adeudo2026});

/* antes de cualquier temporizador del v94 */
try{ms27Prep();}catch(e){}
