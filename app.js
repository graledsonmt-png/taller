window.APP_OK=true;
window.onerror=function(m,src,l,c){var v=document.getElementById('view');if(v)v.insertAdjacentHTML('afterbegin','<div class="status">Error en la página: '+String(m).replace(/</g,'&lt;')+' (línea '+l+')</div>')};
var LIBS={pdf:'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',xlsx:'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',zxing:'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js'},LIBP={};
function need(k){if((k==='pdf'&&window.jspdf)||(k==='xlsx'&&window.XLSX)||(k==='zxing'&&window.ZXing))return Promise.resolve();if(!LIBP[k])LIBP[k]=new Promise(function(ok,ko){var e=document.createElement('script');e.src=LIBS[k];e.onload=ok;e.onerror=function(){LIBP[k]=null;ko(new Error('No se pudo cargar la librería, revisa tu internet'))};document.head.appendChild(e)});return LIBP[k]}
{
const LOGO=document.querySelector('header img').src;
const CODIGOS=['INS-2-35','INS-2-40','INS-2-50','INS-24-40','INS-24-50','INS-24-70','INS-24-100','INS-48-90','INS-48-100','PCS-36-160','PCS-48-200','PCS-72-240','PCM-24-100','PCM-48-100','PCM-48-200','PBS-48-150','IAL-12-50'];
const DRIVERS=['Praha 800 mA','Praha 900 mA','Praha 1050 mA','Osram 1250 mA','Sosem SS75H-042','Moso X6-60V57','Moso XCP-60M062-F','Moso X6-060M062-F','Moso XCP-042M062-F','Invertronix 75 W','Invertronix 160 W','Philips 55 W','Philips 100 W','Advance 100 W','Advance Xitanium XI180C180V144BSF2','Otro'];
const PIEZAS=['Driver','Placa LED','Óptica','Perno','Tapa','Empaque','Carcasa','Cable','Receptáculo / fotocelda','Brazo / abrazadera','Tornillería','Prensaestopas'];
const famVieja=c=>{c=c||'';if(/^INS-2-/.test(c))return 'Iron Micro';if(/^INS-(24|48)-/.test(c))return 'IRON 2';return (c.match(/^[A-Z]+/)||[''])[0]};
const fam=c=>{const m=modelos.find(x=>x.codigo===String(c||'').trim().toUpperCase());return m?(m.familia||'Sin familia'):famVieja(c)};
const modeloDe=c=>modelos.find(x=>x.codigo===String(c||'').trim().toUpperCase());
const potDe=c=>{const m=modeloDe(c);if(m&&m.potencia)return String(m.potencia);const x=String(c||'').match(/(\d+)\s*$/);return x?x[1]:''};
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const $=s=>document.querySelector(s);
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fFecha=f=>{if(!f)return '';const [y,m,d]=f.split('-');return d+'/'+m+'/'+y.slice(2)};
const toast=t=>{const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on'),2600)};
const EN_GOOGLE=!!(window.google&&google.script&&google.script.run);
const LIMITE={getData:30000,uploadFoto:120000,guardarDoc:120000};
const conLimite=(p,ms,ac)=>new Promise((ok,ko)=>{const t=setTimeout(()=>{try{ac&&ac.abort()}catch(e){}ko(new Error('Google no respondió en '+Math.round(ms/1000)+' segundos. Puede ser el internet o que Google esté lento.'))},ms);p.then(v=>{clearTimeout(t);ok(v)},e=>{clearTimeout(t);ko(e)})});
const API=(fn,...a)=>{const ms=LIMITE[fn]||60000;if(EN_GOOGLE)return conLimite(new Promise((ok,ko)=>google.script.run.withSuccessHandler(ok).withFailureHandler(ko)[fn](...a)),ms);
  const ac=window.AbortController?new AbortController():null;
  return conLimite(fetch(window.SERVIDOR,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({fn,args:a}),redirect:'follow',signal:ac?ac.signal:undefined})
    .catch(e=>{if(e&&e.name==='AbortError')throw e;throw new Error('Sin conexión con el servidor. Revisa tu internet.')})
    .then(r=>r.text()).then(t=>{let j;try{j=JSON.parse(t)}catch(e){throw new Error('El servidor no respondió bien. Revisa que el enlace en config.js termine en /exec y que el acceso sea "Cualquier persona".')}if(!j.ok)throw new Error(j.error||'Error del servidor');return j.r}),ms,ac)};
const IMG=(id,w)=>'https://drive.google.com/thumbnail?id='+encodeURIComponent(id)+'&sz=w'+(w||400);
let modelos=[],drivers=[];
let CLAVE='',USR=null,db=true,vales=[],fichas=[],view='inicio',filtro='todos',buscar='',loaded={v:false,f:false},draft=null;

/* ---------- cálculos ---------- */
const lumItems=v=>(v.items||[]).filter(i=>!i.pieza&&Number(i.cant)>0);
const signo=v=>v.tipo==='entrega'?-1:1;
function stock(){const m={};for(const v of vales)for(const i of lumItems(v)){const c=(i.codigo||'S/C').trim().toUpperCase();m[c]=(m[c]||0)+signo(v)*Number(i.cant)}return m}
function fichasDe(vid,cod){return fichas.filter(f=>f.valeId===vid&&(!cod||String(f.codigo).toUpperCase()===cod))}
/* estados de cada luminaria */
const esPend=f=>!f.estado||f.estado==='Pendiente';
const esLista=f=>f.estado==='Lista para entregar'||f.estado==='Reparada';
const esFuera=f=>f.estado==='Entregada'||f.estado==='Devuelta sin reparar';
const enDiag=f=>f.estado==='Diagnosticada'||f.estado==='En reparación'||f.estado==='Donante';
const estTxt=f=>esPend(f)?'Falta registrar':f.estado==='Reparada'?'Lista para entregar':f.estado;
const estCol=f=>esPend(f)?'var(--red)':esFuera(f)?'var(--mut)':esLista(f)?'var(--grn)':f.estado==='Donante'?'#8a4fd1':f.estado==='Sin reparación'?'#8a6d00':'#c77700';
const fRec=f=>(vales.find(x=>x.id===f.valeId)||{}).fecha||'';const fEnt=f=>f.entregaId?(vales.find(x=>x.id===f.entregaId)||{}).fecha||'':'';
const difDias=(a,b)=>Math.round((new Date(b)-new Date(a))/864e5);
/** Reincidencia: la misma serie vuelve al taller en menos de 3 meses (90 días) desde que se entregó. */
function vuelta(f){const s=String(f.serie||'').trim();const fr=fRec(f);if(!s||!fr)return null;
  const prev=fichas.filter(x=>x.id!==f.id&&String(x.serie||'').trim()===s&&x.estado==='Entregada'&&fEnt(x)&&fEnt(x)<=fr).sort((a,b)=>fEnt(b).localeCompare(fEnt(a)))[0];
  if(!prev)return null;const dias=difDias(fEnt(prev),fr);return dias<=90?{prev,dias}:null}
function diasEnTaller(f){const v=vales.find(x=>x.id===f.valeId);if(!v||!v.fecha)return null;let fin=today();if(f.entregaId){const e=vales.find(x=>x.id===f.entregaId);if(e&&e.fecha)fin=e.fecha}return Math.max(0,Math.round((new Date(fin)-new Date(v.fecha))/864e5))}
function progreso(v){if(v.tipo==='entrega')return null;const fs=fichasDe(v.id);let tot=0,dg=0;
  if(fs.length){tot=fs.length;dg=fs.filter(f=>!esPend(f)).length;return{tot,dg,ent:fs.filter(esFuera).length}}
  for(const i of lumItems(v)){tot+=Number(i.cant)}return{tot,dg,ent:0}}
function totales(){const s=stock();const enTaller=Object.values(s).reduce((a,b)=>a+b,0);const activas=fichas.filter(f=>!esFuera(f));const diag=activas.filter(f=>!esPend(f)).length;let falt=0;for(const f of activas.filter(enDiag))for(const k in f.faltantes||{})falt+=Number(f.faltantes[k])||0;return{s,enTaller,diag,porDiag:Math.max(0,enTaller-diag),falt,listas:activas.filter(esLista).length}}
function nextNum(tipo){let mx=0;for(const v of vales)if(v.tipo===tipo&&/^\d+$/.test(v.numero||''))mx=Math.max(mx,parseInt(v.numero,10));return String(mx+1).padStart(3,'0')}
const sortVales=a=>a.slice().sort((x,y)=>(y.fecha||'').localeCompare(x.fecha||'')||(y.creado||0)-(x.creado||0));

/* ---------- vistas ---------- */
function render(){
  document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.v===view));
  const t=totales();$('#sub').textContent=db?`${t.enTaller} luminarias en taller`:'Sin conexión a la base de datos';
  const V=$('#view');
  if(!db){V.innerHTML='<div class="status">No se pudo abrir la base de datos.</div>';return}
  if(!loaded.v||!loaded.f){V.innerHTML='<p class="mut">Cargando datos…</p>';return}
  if(view==='inicio')V.innerHTML=vInicio(t);
  if(view==='vales')V.innerHTML=vVales();
  if(view==='nuevo'){V.innerHTML=vNuevo();resumenEntrega()}
  if(view==='pedido')V.innerHTML=vPedido();
  if(view==='almacen')V.innerHTML=vAlmacen();
  if(view==='reporte')V.innerHTML=vReporte();
  if(view==='ajustes')V.innerHTML=vAjustes();
}
function vInicio(t){
  const rows=Object.entries(t.s).filter(([,n])=>n!==0).sort((a,b)=>b[1]-a[1]);
  const dPor={};for(const f of fichas)if(f.estado!=='Entregada')dPor[f.codigo]=(dPor[f.codigo]||0)+1;
  const pend=sortVales(vales).filter(v=>{const p=progreso(v);return p&&p.dg<p.tot}).slice(0,6);
  const bajos=stockBajo();
  return `${bajos.length?`<button class="warn" data-go="almacen" style="width:100%;text-align:left;font:inherit;cursor:pointer;margin-bottom:12px"><b>Stock bajo en el almacén:</b> ${bajos.slice(0,4).map(c=>esc((c.np||c.desc)+' ('+stockDe(c.id)+')')).join(', ')}${bajos.length>4?' y '+(bajos.length-4)+' más':''}. Toca para ver.</button>`:''}<h2>Lo que hay en taller</h2>
  <div class="kpis"><div class="kpi a"><b>${t.enTaller}</b><span>en taller</span></div><div class="kpi r"><b>${t.porDiag}</b><span>por diagnosticar</span></div><div class="kpi g"><b>${t.diag}</b><span>diagnosticadas</span></div><div class="kpi"><b>${t.falt}</b><span>piezas faltantes</span></div><div class="kpi g"><b>${t.listas}</b><span>listas para entregar</span></div></div>
  <div class="btns" style="margin:0 0 12px"><button class="sm" id="resbtn">Resumen en PDF (para WhatsApp)</button></div>
  <div class="grid2"><div class="card"><h3 style="margin-top:0">Por modelo</h3><table><thead><tr><th>Código</th><th>Modelo</th><th class="n">En taller</th><th class="n">Diag.</th></tr></thead><tbody>
  ${rows.map(([c,n])=>`<tr><td>${esc(c)}</td><td class="mut">${esc(fam(c))}</td><td class="n"><b>${n}</b></td><td class="n" style="color:${(dPor[c]||0)>=n?'var(--grn)':'var(--red)'}">${dPor[c]||0}</td></tr>`).join('')||'<tr><td colspan="4" class="mut">Aún no hay vales.</td></tr>'}
  </tbody><tfoot><tr><th>Total</th><th></th><th class="n">${t.enTaller}</th><th class="n">${t.diag}</th></tr></tfoot></table></div>
  <div><h3 style="margin-top:0">Recepciones con diagnóstico pendiente</h3>${pend.map(valeRow).join('')||'<p class="mut">Todo diagnosticado.</p>'}<button class="sm" data-go="vales">Ver todos los vales</button></div></div>`;
}
function valeRow(v){
  const p=progreso(v);const cls=v.tipo==='entrega'?'e':(p.dg>=p.tot?'g':'r');
  const cant=lumItems(v).reduce((a,i)=>a+Number(i.cant),0);
  const cods=[...new Set((v.items||[]).map(i=>i.codigo))].slice(0,3).join(', ');
  const pill=v.tipo==='entrega'?`<span class="pill e">${esc(v.destino||'Entrega')} · ${cant}</span>`:`<span class="pill ${cls}">${p.dg}/${p.tot} diag.${p.ent?' · '+p.ent+' entreg.':''}</span>`;
  return `<button class="vale ${cls}" data-open="${esc(v.id)}"><span class="bar"></span><span><strong>${v.tipo==='entrega'?'NE':v.tipo==='inicial'?'Inventario':'NR'} ${esc(v.numero)}</strong> ${v.ot?`· OT ${esc(v.ot)}`:''}<br><span class="meta">${esc(fFecha(v.fecha))} · ${esc(v.persona||v.proyecto||'')} · ${esc(cods)}</span></span>${pill}</button>`;
}
function vVales(){
  const q=buscar.toLowerCase();
  let l=sortVales(vales).filter(v=>{if(filtro==='recepcion'&&v.tipo==='entrega')return false;if(filtro==='entrega'&&v.tipo!=='entrega')return false;if(filtro==='pend'){const p=progreso(v);if(!p||p.dg>=p.tot)return false}
    if(!q)return true;return JSON.stringify([v.numero,v.ot,v.persona,v.proyecto,v.items]).toLowerCase().includes(q)||fichasDe(v.id).some(f=>(f.serie||'').toLowerCase().includes(q)||(f.idLum||'').toLowerCase().includes(q))});
  const b=(k,t)=>`<button data-f="${k}" class="${filtro===k?'on':''}">${t}</button>`;
  return `<h2>Vales</h2><div class="seg">${b('todos','Todos')}${b('pend','Pendientes')}${b('recepcion','Recepción')}${b('entrega','Entrega')}</div>
  <input id="q" placeholder="Buscar OT, código, persona o N° de serie" value="${esc(buscar)}" style="margin-bottom:12px">
  ${l.map(valeRow).join('')||'<p class="mut">No hay vales con ese filtro.</p>'}`;
}
const CHIPS=['sin pernos','sin Omega','sin pernos y Omega','sin tapa','sin protector LED','sin driver'];
const obsDe=i=>[...(i.faltas||[]).map(x=>x.n+' '+x.t),i.obs].filter(Boolean).join(', ');
function itemHTML(i,k){return `<div class="item" data-i="${k}"><div class="row"><div><label>Cant.</label><input type="number" min="0" inputmode="numeric" data-k="cant" value="${esc(i.cant)}"></div><div><label>Código</label><input list="dlc" data-k="codigo" value="${esc(i.codigo)}" placeholder="INS-24-70" autocapitalize="characters"></div><div style="align-self:end"><button type="button" class="sm d" data-rmi="${k}" aria-label="Quitar ítem">✕</button></div></div>
<label>Lo que se ve a simple vista (no va al pedido, solo de referencia)</label><div class="chips">${CHIPS.map(c=>`<button type="button" class="chip" data-fadd="${k}|${esc(c)}">+ ${esc(c)}</button>`).join('')}<button type="button" class="chip" data-fotra="${k}">+ otra…</button></div>
<div class="fl">${(i.faltas||[]).map((x,j)=>`<span class="fal"><b>${x.n}</b> ${esc(x.t)}<button type="button" data-fmn="${k}|${j}" aria-label="Menos">−</button><button type="button" data-fmas="${k}|${j}" aria-label="Más">+</button></span>`).join('')}</div>
<label>Otra observación</label><input data-k="obs" value="${esc(i.obs)}">
<label>Detalle (lugar - ubicación)</label><input data-k="detalle" value="${esc(i.detalle)}" placeholder="OTB, distrito, poste">
<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-k="pieza" ${i.pieza?'checked':''} style="width:22px;min-height:22px"> Es repuesto o pieza suelta (no se cuenta como luminaria)</label></div>`}
function idsPrevios(d){const ot=otDe(d);let mx=0;for(const f of fichas){const m=String(f.idLum||'');if(m.indexOf(ot+'-')===0){const k=Number(m.slice(ot.length+1));if(k>mx)mx=k}}
  const n=(d.items||[]).filter(i=>!i.pieza&&i.codigo).reduce((a,i)=>a+(Number(i.cant)||0),0);const ya=d.id?fichasDe(d.id).length:0;const nuevos=Math.max(0,n-ya);
  const p=x=>ot+'-'+String(x).padStart(2,'0');return nuevos?(nuevos===1?p(mx+1):p(mx+1)+' a '+p(mx+nuevos)):''}

function sigOT(fecha){const yy=String(fecha||today()).slice(2,4);let mx=0;for(const v of vales){const m=String(v.ot||'').match(/^(\d\d)-(\d+)$/);if(m&&m[1]===yy)mx=Math.max(mx,Number(m[2]))}return yy+'-'+String(mx+1).padStart(3,'0')}
function vNuevo(){
  if(draft&&USR&&USR.rol==='ayudante'&&!draft.id&&draft.tipo!=='recepcion'){draft.tipo='recepcion';draft.numero=nextNum('recepcion')}
  if(!draft)draft={tipo:'recepcion',numero:nextNum('recepcion'),fecha:today(),ot:'',proyecto:'Cochabamba',taller:'Cochabamba',persona:'',diagnostico:'',items:[{cant:1,codigo:'',detalle:'',obs:''}],fotoId:'',fotos:[]};
  const d=draft,e=d.tipo==='entrega';
  if(e&&!d.id)return vEntregaNueva();
  const tot=(d.items||[]).filter(i=>!i.pieza).reduce((a,i)=>a+(Number(i.cant)||0),0);const ids=idsPrevios(d);
  return `<h2>${d.id?'Editar vale':'Nuevo vale'}</h2>
  ${d.id?'':`<div class="seg"><button data-tipo="recepcion" class="${!e?'on':''}">Nota de recepción</button><button data-tipo="entrega" class="${e?'on':''}">Nota de entrega</button></div>`}
  <form id="fv" class="card"><div class="row"><div><label>Fecha</label><input type="date" name="fecha" value="${esc(d.fecha)}" required></div><div><label>N° de ${e?'entrega':'recepción'}</label><input name="numero" value="${esc(d.numero)}" placeholder="automático"></div><div><label>OT</label><input name="ot" value="${esc(d.ot)}" placeholder="${esc(sigOT(d.fecha))}"></div></div>
  <div class="row"><div><label>Taller</label><input name="taller" value="${esc(tallerDe(d))}"></div><div><label>Proyecto</label><input name="proyecto" value="${esc(d.proyecto)}"></div></div>
  <label>${e?'Recibido por':'Entregado por'}</label><input name="persona" value="${esc(d.persona)}" placeholder="Nombre / empresa">
  <h3>Ítems (por cantidad, como en el vale de papel)</h3><div id="its">${d.items.map(itemHTML).join('')}</div><button type="button" class="sm" id="addi">+ Agregar ítem</button>
  ${!e?`<p class="mut" style="margin-top:8px">Total: <b>${tot}</b> luminarias.${ids?` Al guardar se reservan los IDs <b>${esc(ids)}</b>; la serie y la foto de cada una se registran después, una por una.`:''}</p>`:''}
  <label>Diagnóstico</label><textarea name="diagnostico">${esc(d.diagnostico)}</textarea>
  <label>Fotos de recepción: cómo llegan las luminarias y el vale en papel</label><div class="ph" id="ph-vale">${[d.fotoId,...(d.fotos||[])].filter(Boolean).map(id=>`<img src="${IMG(id)}" alt="Foto">`).join('')}${thumbsPend('vale').replace(/<img /g,'<img class="nueva" ')}</div><div class="cams">${camBtn('vale','Tomar foto',true)}</div><div class="mut">Se guardan en Drive: Taller PRAhA Bolivia → Taller ${esc(tallerDe(d))} → Folio → Recepción.</div>
  <div class="btns"><button class="p" type="submit">Guardar vale</button>${d.id?'<button type="button" id="cancel">Cancelar</button>':''}</div></form>
  <datalist id="dlc">${[...new Set([...modelos.map(m=>m.codigo),...CODIGOS])].map(c=>`<option value="${esc(c)}">${esc(fam(c))}</option>`).join('')}</datalist>`;
}
let repAnio='Todos';
function datosReporte(){
  const diag=fichas.filter(f=>f.driver||f.resultado);const anios=[...new Set(diag.map(anioFab))].sort();
  const grupo=lista=>{const m={};for(const f of lista){const d=(f.driver||'Sin driver anotado').trim();const g=m[d]||(m[d]={driver:d,total:0,danado:0,filt:0,eventos:0});g.total++;const dn=f.driverEstado==='Dañado';const fl=esFiltrada(f);if(dn)g.danado++;if(fl)g.filt++;if(dn||fl)g.eventos++}
    return Object.values(m).sort((a,b)=>b.danado/b.total-a.danado/a.total||b.total-a.total)};
  const sel=repAnio==='Todos'?diag:diag.filter(f=>anioFab(f)===repAnio);
  const res={};for(const f of sel){const r=f.resultado||'Sin resultado';res[r]=(res[r]||0)+1}
  return{anios,filas:grupo(sel),res,n:sel.length}}
const pct=(a,b)=>b?(100*a/b).toFixed(1).replace('.',',')+' %':'—';
function vReporte(){
  const D=datosReporte();const T=D.filas.reduce((a,g)=>({total:a.total+g.total,danado:a.danado+g.danado,filt:a.filt+g.filt,eventos:a.eventos+g.eventos}),{total:0,danado:0,filt:0,eventos:0});
  const b=(k)=>`<button data-anio="${esc(k)}" class="${repAnio===k?'on':''}">${esc(k)}</button>`;
  return `<h2>% de falla por driver</h2><p class="mut">Como el REP COCHABAMBA de México. % falla = drivers dañados ÷ luminarias diagnosticadas con ese driver. Año = fabricación de la luminaria (o año del driver).</p>
  <div class="seg">${b('Todos')}${D.anios.map(b).join('')}</div>
  <div class="card scroll"><table><thead><tr><th>Modelo de driver</th><th class="n">Driver dañado</th><th class="n">Filtración</th><th class="n">Eventos</th><th class="n">Total</th><th class="n">% falla</th></tr></thead><tbody>
  ${D.filas.map(g=>`<tr><td>${esc(g.driver)}</td><td class="n">${g.danado}</td><td class="n">${g.filt}</td><td class="n">${g.eventos}</td><td class="n">${g.total}</td><td class="n"><b style="color:${g.danado/g.total>=.2?'var(--red)':'inherit'}">${pct(g.danado,g.total)}</b></td></tr>`).join('')||'<tr><td colspan="6" class="mut">Todavía no hay diagnósticos con driver o resultado.</td></tr>'}
  </tbody>${D.filas.length?`<tfoot><tr><th>Total</th><th class="n">${T.danado}</th><th class="n">${T.filt}</th><th class="n">${T.eventos}</th><th class="n">${T.total}</th><th class="n">${pct(T.danado,T.total)}</th></tr></tfoot>`:''}</table></div>
  <h3>Resultado del diagnóstico</h3><div class="card">${[...RES.map(r=>r[0]),'Sin resultado'].filter(r=>D.res[r]).map(r=>`<div class="falt" style="grid-template-columns:minmax(0,1fr) 84px"><span>${resDot(r)} ${esc(r)}</span><b class="n" style="text-align:right">${D.res[r]} · ${pct(D.res[r],D.n)}</b></div>`).join('')||'<p class="mut">Sin datos.</p>'}</div>
  ${(()=>{const cf={},cc={};for(const f of fichas){(f.fallas||[]).forEach(x=>cf[x]=(cf[x]||0)+1);if(f.causa)cc[f.causa]=(cc[f.causa]||0)+1}const li=m=>Object.entries(m).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`<div class="falt" style="grid-template-columns:minmax(0,1fr) 84px"><span>${esc(k)}</span><b class="n" style="text-align:right">${n}</b></div>`).join('')||'<p class="mut">Todavía no hay datos. Se llenan al tocar las fallas y la causa en cada diagnóstico.</p>';return `<h3>Fallas encontradas</h3><div class="card">${li(cf)}</div><h3>Causas</h3><div class="card">${li(cc)}</div>`})()}
  <div class="btns"><button class="p" id="xlsr">Descargar en Excel</button><button id="pdfr">Descargar en PDF</button></div>`;
}
function reportePDF(){
  const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'pt',format:'letter'});const M=40,W=612;let y=40;
  doc.addImage(LOGO,'JPEG',M,y,110,42);doc.setFont('helvetica','bold');doc.setFontSize(14);doc.setTextColor(84,37,29);doc.text('% DE FALLA POR MODELO DE DRIVER',W-M,y+18,{align:'right'});
  doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(90);doc.text('Taller reparación CBBA · Año: '+repAnio+' · '+fFecha(today()),W-M,y+32,{align:'right'});doc.setTextColor(0);y+=70;
  const D=datosReporte();const cols=[[M,'MODELO DE DRIVER'],[M+250,'DAÑADO'],[M+310,'FILTRACIÓN'],[M+380,'EVENTOS'],[M+440,'TOTAL'],[M+490,'% FALLA']];
  doc.setFillColor(240,234,230);doc.rect(M,y,W-2*M,18,'F');doc.setFont('helvetica','bold');doc.setFontSize(8.5);cols.forEach(c=>doc.text(c[1],c[0]+4,y+12));y+=18;doc.setFont('helvetica','normal');
  let T={total:0,danado:0,filt:0,eventos:0};
  D.filas.forEach(g=>{if(y>740){doc.addPage();y=40}doc.text(doc.splitTextToSize(g.driver,240)[0],M+4,y+12);[g.danado,g.filt,g.eventos,g.total].forEach((v,i)=>doc.text(String(v),cols[i+1][0]+40,y+12,{align:'right'}));doc.text(pct(g.danado,g.total),W-M-4,y+12,{align:'right'});doc.line(M,y+17,W-M,y+17);y+=18;for(const k in T)T[k]+=g[k]});
  doc.setFont('helvetica','bold');doc.text('TOTAL',M+4,y+14);[T.danado,T.filt,T.eventos,T.total].forEach((v,i)=>doc.text(String(v),cols[i+1][0]+40,y+14,{align:'right'}));doc.text(pct(T.danado,T.total),W-M-4,y+14,{align:'right'});y+=40;
  doc.text('RESULTADO DEL DIAGNÓSTICO',M,y);y+=8;doc.setFont('helvetica','normal');
  const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
  [...RES,['Sin resultado','#aaaaaa']].forEach(r=>{const n=D.res[r[0]];if(!n)return;y+=16;doc.setFillColor(...hex(r[1]));doc.circle(M+6,y-3,4,'F');doc.text(r[0],M+16,y);doc.text(n+'  ('+pct(n,D.n)+')',W-M-4,y,{align:'right'})});
  return doc.output('blob');
}
function excelReporte(){
  const wb=XLSX.utils.book_new();const D=datosReporte();
  XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(D.filas.map(g=>({'Modelo de driver':g.driver,'Driver dañado':g.danado,'Filtración':g.filt,Eventos:g.eventos,Total:g.total,'% falla':g.total?+(g.danado/g.total).toFixed(4):0}))),'% falla '+String(repAnio).slice(0,20));
  const det=fichas.filter(f=>f.driver||f.resultado).map(f=>({Color:(resInfo(f.resultado)||['','',''])[2],Resultado:f.resultado||'',ID:f.idLum||'',Modelo:f.codigo,Serie:f.serie,'Año':anioFab(f),Driver:f.driver||'','Estado driver':f.driverEstado||'',Filtracion:esFiltrada(f)?'Sí':'No',Tarjeta:f.tarjeta||'',Optica:f.optica||'',Observacion:f.obs||f.falla||''}));
  XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(det.length?det:[{'':'(vacío)'}]),'Diagnosticos');
  guardarArchivo('Falla_drivers_'+repAnio+'_'+today()+'.xlsx',new Blob([XLSX.write(wb,{bookType:'xlsx',type:'array'})]));
}
function vPedido(){
  const L=lineasPedido();const tot=L.reduce((a,l)=>a+l.pedir,0);
  return `<h2>Pedido de piezas</h2><p class="mut">Sale solo de las piezas faltantes anotadas en los diagnósticos (luminarias diagnosticadas o en reparación). <b>A pedir</b> = lo que hace falta menos lo que ya hay en el almacén.</p>
  <div class="card scroll"><table><thead><tr><th>Pieza</th><th>Familia</th><th class="n">Hace falta</th><th class="n">Almacén</th><th class="n">A pedir</th></tr></thead><tbody>
  ${L.map(l=>`<tr><td>${l.np?`<b>${esc(l.np)}</b> `:'<span class="pill r">NP pendiente</span> '}${esc(l.desc)}${l.marca?` <span class="mut">· ${esc(l.marca)}</span>`:''}<div class="mut" style="font-size:13px">Para: ${esc(l.para)}</div><div class="mut" style="font-size:12px">${l.det.map(d=>esc((d.id||d.serie||'s/ID')+(d.n>1?' ×'+d.n:''))).join(', ')}</div>${(()=>{const c=l.key.indexOf('cat:')===0?catPor(l.key.slice(4)):null;const fo=c&&String(c.foto||'').split(',').filter(Boolean)[0];return fo?`<div style="margin-top:4px"><img src="${IMG(fo)}" alt="Foto de la pieza" data-big="${esc(fo)}" style="width:64px;height:64px;object-fit:cover;border-radius:8px"> <span class="mut" style="font-size:12px">foto de la pieza</span></div>`:''})()}${l.fotos.length?`<div class="ph" style="margin-top:4px">${l.fotos.slice(0,6).map(id=>`<img src="${IMG(id)}" alt="Foto" data-big="${esc(id)}" style="width:48px;height:48px">`).join('')}</div>`:''}</td><td>${esc(l.familia)}</td><td class="n">${l.cant}</td><td class="n">${l.alm==null?'—':l.alm}</td><td class="n"><b style="color:${l.pedir?'var(--red)':'var(--grn)'}">${l.pedir}</b></td></tr>`).join('')||'<tr><td colspan="5" class="mut">Todavía no hay piezas faltantes. Se anotan al diagnosticar cada luminaria.</td></tr>'}
  </tbody>${L.length?`<tfoot><tr><th colspan="4">Total a pedir</th><th class="n">${tot}</th></tr></tfoot>`:''}</table></div>
  ${L.some(l=>!l.np)?'<p class="mut">Las piezas con <b>NP pendiente</b> no tienen número de parte todavía. Puedes completarlo en la pestaña Catalogo de la hoja de cálculo.</p>':''}
  <div class="btns"><button class="p" id="xlsp">Descargar pedido en Excel</button><button id="pdfp">Descargar pedido en PDF</button></div>`;
}

/* ---------- almacén de piezas ---------- */
var buscarCat=t=>{t=String(t||'').trim().toLowerCase();if(!t)return null;return catalogo.find(c=>((c.np||'NP pendiente')+' · '+c.desc).toLowerCase()===t)||catalogo.find(c=>c.np&&c.np.toLowerCase()===t)||(catalogo.filter(c=>((c.np||'')+' '+c.desc+' '+(c.marca||'')).toLowerCase().includes(t)).length===1?catalogo.find(c=>((c.np||'')+' '+c.desc+' '+(c.marca||'')).toLowerCase().includes(t)):null)};
const stockDe=id=>movimientos.reduce((a,m)=>a+(m.cat===id?m.cant:0),0);
const necesitan=()=>{const m={};for(const f of fichas)if(enDiag(f))for(const [k,n] of Object.entries(f.faltantes||{}))if(k.indexOf('cat:')===0)m[k.slice(4)]=(m[k.slice(4)]||0)+(Number(n)||0);return m};
const esBajo=c=>{const st=stockDe(c.id);return (c.min!==''&&c.min!=null&&!isNaN(c.min)&&st<=Number(c.min))||st<0};
const stockBajo=()=>catalogo.filter(c=>esBajo(c)&&(c.min!==''||stockDe(c.id)<0));
let almTodo=false,almBus='';
function vAlmacen(){
  const nec=necesitan();const usados=new Set(movimientos.map(m=>m.cat));
  const q=almBus.toLowerCase();
  const lista=catalogo.filter(c=>(almTodo||usados.has(c.id)||nec[c.id]||(c.min!==''&&c.min!=null))&&(!q||(c.np+' '+c.desc+' '+(c.marca||'')).toLowerCase().includes(q)))
    .sort((a,b)=>(esBajo(b)-esBajo(a))||((a.np?0:1)-(b.np?0:1))||String(a.desc).localeCompare(String(b.desc)));
  const bajos=stockBajo();const rec=movimientos.slice().sort((a,b)=>b.creado-a.creado).slice(0,12);
  const est=c=>{const st=stockDe(c.id),n=nec[c.id]||0;const k=esBajo(c)?'r':n>st?'e':st>0?'g':'';return k?`<span class="pill ${k}" title="${k==='r'?'Stock bajo':k==='e'?'No alcanza para lo diagnosticado':'OK'}"><b>${st}</b></span>`:`<b>${st}</b>`};
  return `<h2>Almacén de piezas</h2>
  ${bajos.length?`<div class="warn"><b>${bajos.length} pieza${bajos.length>1?'s':''} con stock bajo.</b> Están arriba en la lista, en rojo.</div>`:''}
  <div class="btns soloreg" style="margin-top:0"><button class="p" id="lleg">Registrar llegada de piezas</button><button class="soloadm" id="inv0">Inventario inicial</button></div>
  <p class="mut">Stock = lo que llegó − lo usado en reparaciones. <b>Necesitan</b> = piezas anotadas en diagnósticos que aún no están reparadas. Rojo = stock bajo, ámbar = no alcanza para lo diagnosticado. Toca una pieza para ver sus movimientos${USR&&USR.rol==='admin'?', poner el mínimo o corregir el conteo':''}.</p>
  <div class="srow"><input id="almq" placeholder="Buscar por NP o descripción" value="${esc(almBus)}" autocomplete="off"><button class="sm" id="almtodo">${almTodo?'Solo con movimiento':'Ver todo el catálogo'}</button></div>
  <div class="card scroll" style="margin-top:8px"><table><thead><tr><th>NP</th><th>Descripción</th><th class="n">Stock</th><th class="n">Mín.</th><th class="n">Necesitan</th></tr></thead><tbody>
  ${lista.map(c=>`<tr data-pieza="${esc(c.id)}" style="cursor:pointer${esBajo(c)?';background:color-mix(in srgb,var(--red) 10%,transparent)':''}"><td>${c.np?`<b>${esc(c.np)}</b>`:'<span class="pill r">NP pendiente</span>'}</td><td>${esc(c.desc)}${c.marca?` <span class="mut">· ${esc(c.marca)}</span>`:''}</td><td class="n">${est(c)}</td><td class="n">${c.min===''||c.min==null?'—':esc(c.min)}</td><td class="n">${nec[c.id]||''}</td></tr>`).join('')||'<tr><td colspan="5" class="mut">Todavía no hay piezas en el almacén. Registra la llegada del pedido o el inventario inicial.</td></tr>'}
  </tbody></table></div>
  <h3>Últimos movimientos</h3>${rec.length?`<div class="card scroll"><table><thead><tr><th>Fecha</th><th>Movimiento</th><th>Pieza</th><th class="n">Cant.</th></tr></thead><tbody>${rec.map(movRow).join('')}</tbody></table></div>`:'<p class="mut">Sin movimientos todavía.</p>'}`;
}
const movRow=m=>`<tr><td>${esc(fFecha(m.fecha))}</td><td>${esc(m.tipo)}${m.ref?`<div class="mut" style="font-size:13px">${esc(m.ref)}</div>`:''}${m.persona?`<div class="mut" style="font-size:13px">${esc(m.persona)}</div>`:''}</td><td>${esc(m.np||'')} ${esc(m.desc||'')}${m.fotos&&m.fotos.length?`<div class="ph">${m.fotos.map(id=>`<img src="${IMG(id)}" alt="Foto" data-big="${esc(id)}" style="width:48px;height:48px">`).join('')}</div>`:''}</td><td class="n" style="color:${m.cant<0?'var(--red)':'var(--grn)'}"><b>${m.cant>0?'+':''}${m.cant}</b></td></tr>`;
function vPieza(id){
  const c=catPor(id);if(!c)return;const st=stockDe(id),n=necesitan()[id]||0;const adm=USR&&USR.rol==='admin';
  const ms=movimientos.filter(m=>m.cat===id).sort((a,b)=>b.creado-a.creado);
  openModal(`<h2>${esc(c.np||'NP pendiente')}</h2><p>${esc(c.desc)}${c.marca?' · '+esc(c.marca):''}</p>
  <div class="kpis"><div class="kpi ${esBajo(c)?'r':'g'}"><b>${st}</b><span>en almacén</span></div><div class="kpi"><b>${n}</b><span>necesitan (sin reparar)</span></div></div>
  ${adm?`<div class="card"><label>Stock mínimo (avisa cuando quede esto o menos)</label><div class="srow"><input id="pmin" type="number" min="0" inputmode="numeric" value="${c.min===''||c.min==null?'':esc(c.min)}" placeholder="Sin mínimo"><button class="sm p" id="pminok" data-cat="${esc(id)}">Guardar</button></div>
  <label>Conteo físico: cuántas hay de verdad</label><div class="srow"><input id="preal" type="number" min="0" inputmode="numeric" placeholder="${st}"><button class="sm" id="prealok" data-cat="${esc(id)}">Corregir stock</button></div></div>`:''}
  <h3>Movimientos</h3>${ms.length?`<div class="scroll"><table><tbody>${ms.map(m=>movRow(m).replace('</tr>',adm&&!/^Uso /.test(m.ref)?`<td><button class="sm d" data-delmov="${esc(m.id)}">Borrar</button></td></tr>`:'<td></td></tr>')).join('')}</tbody></table></div>`:'<p class="mut">Sin movimientos.</p>'}
  <div class="btns"><button data-close>Cerrar</button></div>`);
}
function vLlegada(tipo,lineas){
  for(const k in PEND)if(k==='lleg')delete PEND[k];
  const inv=tipo==='Inventario inicial';const FL=[];
  openModal(`<h2>${inv?'Inventario inicial del almacén':'Llegada de piezas'}</h2><p class="mut">${inv?'Anota las piezas que ya tienes en el taller hoy.':'Anota lo que llegó del pedido. Se suma al almacén.'}</p>
  <form id="fll"><div class="row"><div><label>Fecha</label><input type="date" name="fecha" value="${today()}"></div><div><label>${inv?'Referencia':'Pedido / OT de México'}</label><input name="ref" placeholder="${inv?'Conteo inicial':'Ej.: OT 4392'}" value="${inv?'Conteo inicial':''}"></div></div>
  <h3>Piezas</h3><div id="llist"></div>
  <div class="srow" style="margin-top:8px"><input id="lladd" list="dlcat2" placeholder="Buscar: AI60DUH036, driver 60, tapa…" autocomplete="off"><button type="button" class="sm p" id="lladdb">Agregar</button></div>
  <datalist id="dlcat2">${catalogo.map(c=>`<option value="${esc((c.np||'NP pendiente')+' · '+c.desc)}">`).join('')}</datalist>
  ${inv?'':'<button type="button" class="sm" id="llped" style="margin-top:8px">Llenar con el pedido pendiente</button> '}<button type="button" class="sm" id="llnueva" style="margin-top:8px">No está en el catálogo: pieza nueva</button><div id="llnf"></div>
  <label>Observación</label><textarea name="obs"></textarea>
  <h3>Foto de la guía o de las piezas</h3><div class="ph" id="ph-lleg"></div><div class="cams">${camBtn('lleg','Tomar foto',true)}</div>
  <div class="btns"><button class="p" type="submit">Guardar en el almacén</button><button type="button" data-close>Cancelar</button></div></form>`);
  const fila=id=>{if(FL.includes(id)){const e=document.querySelector(`#llist [data-lc="${CSS.escape(id)}"]`);if(e)e.focus();return}FL.push(id);const c=catPor(id)||{};
    $('#llist').insertAdjacentHTML('beforeend',`<div class="falt2"><span>${c.np?`<b>${esc(c.np)}</b> `:'<span class="pill r">NP pendiente</span> '}${esc(c.desc||'')} <span class="mut">· hay ${stockDe(id)}</span></span><input type="number" min="0" inputmode="numeric" data-lc="${esc(id)}" placeholder="0"></div>`)};
  const agregar=()=>{const c=buscarCat($('#lladd').value);if(!c){toast('Elige una pieza de la lista');return}fila(c.id);$('#lladd').value='';const e=document.querySelector(`#llist [data-lc="${CSS.escape(c.id)}"]`);if(e)e.focus()};
  $('#lladdb').onclick=agregar;$('#lladd').addEventListener('change',()=>{if(buscarCat($('#lladd').value))agregar()});
  $('#lladd').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();agregar()}});
  (lineas||[]).forEach(l=>{fila(l.cat);const e=document.querySelector(`#llist [data-lc="${CSS.escape(l.cat)}"]`);if(e&&l.cant)e.value=l.cant});
  const bp=$('#llped');if(bp)bp.onclick=()=>{const L=lineasPedido().filter(l=>l.key.indexOf('cat:')===0);if(!L.length){toast('No hay pedido pendiente');return}L.forEach(l=>{const id=l.key.slice(4);fila(id);const e=document.querySelector(`#llist [data-lc="${CSS.escape(id)}"]`);if(e&&!e.value)e.value=l.cant});toast('Revisa y corrige las cantidades que llegaron')};
  $('#llnueva').onclick=()=>{$('#llnf').innerHTML=`<div class="card" style="margin-top:8px"><label>Descripción de la pieza</label><input id="ln_d"><div class="row"><div><label>NP (si lo sabes)</label><input id="ln_n" autocapitalize="characters"></div><div><label>Marca</label><input id="ln_m"></div></div><div class="btns"><button type="button" class="p sm" id="ln_ok">Agregar al catálogo</button></div></div>`;
    $('#ln_ok').onclick=async()=>{const d=$('#ln_d').value.trim();if(!d){toast('Escribe la descripción');return}const b=$('#ln_ok');b.disabled=true;b.textContent='Guardando…';
      try{const id=await API('saveCatalogo',CLAVE,{desc:d,np:$('#ln_n').value.trim(),marca:$('#ln_m').value.trim(),tipo:'',aplica:''});const r=await API('getData',CLAVE);catalogo=r.catalogo||catalogo;fila(id);$('#llnf').innerHTML='';toast('Pieza agregada')}catch(e){b.disabled=false;b.textContent='Agregar al catálogo';toast('No se pudo: '+(e.message||e))}}};
  $('#fll').onsubmit=async ev=>{ev.preventDefault();const fd=new FormData(ev.target);const lin=[...document.querySelectorAll('#llist [data-lc]')].map(i=>({cat:i.dataset.lc,cant:parseInt(i.value,10)||0})).filter(x=>x.cant>0);
    if(!lin.length){toast('Pon la cantidad de al menos una pieza');return}const btn=ev.target.querySelector('[type=submit]');btn.disabled=true;btn.textContent='Guardando…';
    try{const fecha=String(fd.get('fecha')||today());const fotos=await subirPend('lleg',(inv?'inventario_':'llegada_')+fecha,['Almacén',inv?'Inventario':'Llegadas']);
      await API('saveLlegada',CLAVE,{tipo,fecha,ref:String(fd.get('ref')||'').trim(),obs:String(fd.get('obs')||'').trim(),lineas:lin,fotos});await recargar();closeModal();view='almacen';render();toast('Guardado en el almacén');if(!inv)avisoLlegada(lin)}
    catch(e){btn.disabled=false;btn.textContent='Guardar en el almacén';toast('No se pudo guardar: '+(e.message||e))}};
}
async function aDrive(blob,nombre,ruta){if(!USR||USR.rol==='ingeniero')return;try{const b64=await new Promise((ok,ko)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]);r.onerror=ko;r.readAsDataURL(blob)});await API('guardarDoc',CLAVE,b64,nombre,ruta,'application/pdf');toast('También quedó guardado en Drive')}catch(e){}}

/* ---------- detalle de vale y ficha (modal) ---------- */
function openModal(h){$('#min').innerHTML=h;$('#modal').classList.add('on')}
function closeModal(){$('#modal').classList.remove('on');$('#min').innerHTML=''}
function resumenOT(ot){const us=unidadesOT(ot);if(!us.length)return '';const n=us.length,pend=us.filter(esPend).length,lis=us.filter(esLista).length,ent=us.filter(esFuera).length,dg=n-pend;
  const recs=vales.filter(v=>v.tipo!=='entrega'&&otDe(v)===ot).map(v=>v.fecha).filter(Boolean).sort();const dias=recs.length?Math.round((new Date(ent===n?(vales.filter(v=>v.tipo==='entrega'&&v.ot===ot).map(v=>v.fecha).sort().pop()||today()):today())-new Date(recs[0]))/864e5):null;
  return `<div class="card" style="margin:8px 0"><b>OT ${esc(ot)}</b> · ${n} luminarias${recs.length>1?' en '+recs.length+' recepciones':''}<br><span class="mut">${dg} con diagnóstico · ${lis} listas para entregar · <b>${ent} de ${n} entregadas</b>${dias!=null?' · '+dias+' días en taller':''}</span></div>`}
function vDetalle(id){
  const v=vales.find(x=>x.id===id);if(!v)return closeModal();
  const e=v.tipo==='entrega';const adm=USR&&USR.rol==='admin';
  const its=(v.items||[]).map((i,k)=>{const cod=(i.codigo||'').toUpperCase();const fs=e||i.pieza?[]:fichasDe(v.id,cod).sort((a,b)=>String(a.idLum).localeCompare(String(b.idLum)));const hechas=fs.filter(f=>!esPend(f)).length;const ok=fs.length&&hechas>=fs.length;
    return `<tr><td class="n">${k+1}</td><td class="n">${esc(i.cant)}</td><td><b>${esc(i.codigo)}</b> <span class="mut">${esc(fam(i.codigo))}</span>${i.pieza?' <span class="mut">(pieza)</span>':''}<br><span class="mut">${esc(i.detalle)}${obsDe(i)?' · '+esc(obsDe(i)):''}</span>
    ${!e&&!i.pieza?`<div style="margin-top:6px">${fs.map(f=>`<button class="sm" data-ficha="${esc(f.id)}" title="${esc(estTxt(f))}" style="margin:2px;border-left:6px solid ${resInfo(f.resultado)?resInfo(f.resultado)[1]:estCol(f)}">${resDot(f.resultado)}<b>${esc(f.idLum||'s/ID')}</b> · ${esc(f.serie||'sin serie')} · <span style="color:${estCol(f)}">${esc(estTxt(f))}</span></button>`).join('')}
    ${fs.length<Number(i.cant)?`<button class="sm p" data-diag="${esc(v.id)}|${esc(cod)}">Diagnosticar (${fs.length}/${esc(i.cant)})</button>`:''}</div>`:''}</td><td>${e||i.pieza?'':`<span class="pill ${ok?'g':'r'}">${hechas}/${fs.length||i.cant}</span>`}</td></tr>`}).join('');
  const ot=otDe(v);
  openModal(`<h2>${e?'Nota de entrega':v.tipo==='inicial'?'Inventario inicial':'Nota de recepción'} ${esc(v.numero)}</h2>
  <p class="mut">${esc(fFecha(v.fecha))}${v.ot?' · OT '+esc(v.ot):''} · ${esc(v.proyecto||'')}${e&&v.destino?' · Destino: <b>'+esc(v.destino)+'</b>':''}<br>${e?'Recibido por':'Entregado por'}: ${esc(v.persona||'—')}${v.registradoPor?'<br>Registrado en la app por: '+esc(v.registradoPor):''}</p>
  ${resumenOT(e?(v.ot||''):ot)}
  ${!e?'<p class="mut" style="margin:0">Toca cada luminaria para anotar su serie y foto, y luego el diagnóstico. Rojo = falta registrar.</p>':''}
  <div class="scroll"><table><thead><tr><th class="n">Ítem</th><th class="n">Cant.</th><th>Código / detalle</th><th></th></tr></thead><tbody>${its}</tbody></table></div>
  ${v.diagnostico?`<p><b>${e?'Observación':'Diagnóstico'}:</b> ${esc(v.diagnostico)}</p>`:''}
  ${[v.fotoId,...(v.fotos||[])].filter(Boolean).length?`<div class="ph">${[v.fotoId,...(v.fotos||[])].filter(Boolean).map(id=>`<img src="${IMG(id)}" alt="Foto" data-big="${esc(id)}">`).join('')}</div>`:''}
  <div class="btns"><button class="p" data-pdf="${esc(v.id)}">Imprimir nota (PDF)</button>${e&&(v.unidades||[]).length?'':`<button data-edit="${esc(v.id)}">Editar</button>`}<button class="d" data-del="${esc(v.id)}">Borrar</button><button data-close>Cerrar</button></div>`);
}
let catalogo=[],movimientos=[];
const FALLAS=['Fisura en carcasa','Fisura en óptica','Óptica rota','Entró agua','Driver quemado','Placa LED quemada','LEDs apagados','Sin tapa','Golpe','Cable o conector dañado','Sin falla aparente'];
const CAUSAS=['Fábrica','Rayo o sobretensión','Agua','Golpe o vandalismo','Desgaste','Sin falla'];
const APROV=['Driver','Óptica','Placa LED','Tapa','Omega','Pernos'];
function fallasHTML(f){const fs=f.fallas||[];const extra=fs.filter(x=>!FALLAS.includes(x));const ch=(a,k,on)=>`<button type="button" class="chip${on?' on':''}" data-${k}="${esc(a)}">${esc(a)}</button>`;
  return `<label>Fallas encontradas (toca todas las que tenga)</label><div class="chips" id="fallas">${[...FALLAS,...extra].map(a=>ch(a,'falla',fs.includes(a))).join('')}<button type="button" class="chip" id="fotra">+ otra…</button></div>
  <div id="fisura"></div>
  <label>Causa más probable</label><div class="chips" id="causas">${CAUSAS.map(a=>ch(a,'causa',f.causa===a)).join('')}</div>`}
const RES=[['Sin falla aparente','#1e9e4a','🟢','g'],['Garantía LED','#e6b800','🟡','y'],['Garantía LED y driver','#ef7d1a','🟠','o'],['Sin garantía (manipulada, sin tapa, sin tierra)','#d33a2c','🔴','r'],['Filtrada (entró agua)','#2b8fd6','🔵','b']];
const resInfo=r=>RES.find(x=>x[0]===r)||null;
const resDot=r=>{const i=resInfo(r);return i?`<span class="dot" style="background:${i[1]}" title="${esc(r)}"></span>`:''};
const esFiltrada=f=>f.filtracion==='Sí'||f.resultado===RES[4][0];
const anioFab=f=>{const y=String(f.fabricacion||'').slice(0,4);if(/^20\d\d$/.test(y))return y;const a=String(f.anio||'').trim();if(/^20\d\d$/.test(a))return a;if(/^\d\d$/.test(a))return '20'+a;return 'Sin año'};
const catPor=id=>catalogo.find(c=>c.id===id);
function lineaDe(k,f){if(k.indexOf('cat:')===0){const c=catPor(k.slice(4))||{};return{key:k,np:c.np||'',desc:c.desc||'(pieza borrada del catálogo)',marca:c.marca||''}}
  return{key:k+(k==='Driver'&&f&&f.driver?'|'+f.driver:''),np:'',desc:k==='Driver'&&f&&f.driver?'Driver '+f.driver:k,marca:''}}
function avisoLlegada(lin){const fv=f=>(vales.find(v=>v.id===f.valeId)||{}).fecha||'';
  const bl=lin.map(l=>{const c=catPor(l.cat)||{};const esp=fichas.filter(f=>enDiag(f)&&Number((f.faltantes||{})['cat:'+l.cat])>0).sort((a,b)=>String(fv(a)).localeCompare(String(fv(b))));if(!esp.length)return '';let q=l.cant;
    return `<div class="card"><b>Llegaron ${l.cant} · ${esc(c.desc||'pieza')}</b><p class="mut" style="margin:4px 0">Las esperan ${esp.length} luminaria${esp.length>1?'s':''}, primero la que lleva más tiempo:</p>${esp.map(f=>{const n=Number(f.faltantes['cat:'+l.cat]);const alc=q>=n;q-=n;return `<div class="falt2" style="grid-template-columns:1fr auto"><span><b>${esc(f.idLum||'')}</b> · ${esc(f.codigo)} · ${n} ${n>1?'piezas':'pieza'}${fv(f)?' · desde '+esc(fFecha(fv(f))):''}${f.estado==='Donante'?' · <span style="color:#8a4fd1">donante</span>':''}</span><span class="pill ${alc?'g':'r'}">${alc?'alcanza':'no alcanza'}</span></div>`}).join('')}</div>`}).filter(Boolean);
  if(!bl.length)return;openModal(`<h2>¿Quién espera estas piezas?</h2>${bl.join('')}<div class="btns"><button type="button" id="cerrarav">Cerrar</button></div>`);$('#cerrarav').onclick=closeModal}
function lineasPedido(){const m={};for(const f of fichas.filter(enDiag))for(const [k,n] of Object.entries(f.faltantes||{})){const q=Number(n)||0;if(!q)continue;const l=lineaDe(k,f);const g=m[l.key]||(m[l.key]={...l,cant:0,fotos:[],det:[],mod:{}});g.cant+=q;g.mod[f.codigo]=(g.mod[f.codigo]||0)+q;g.fotos=g.fotos.concat((f.fotosPiezas||{})[k]||[]);g.det.push({id:f.idLum||'',modelo:f.codigo,serie:f.serie||'',vale:(vales.find(v=>v.id===f.valeId)||{}).numero||'',n:q})}
  for(const g of Object.values(m)){const c=g.key.indexOf('cat:')===0?catPor(g.key.slice(4)):null;g.familia=(c&&c.familia)||[...new Set(Object.keys(g.mod).map(fam))].join(', ');g.alm=c?stockDe(c.id):null;g.pedir=Math.max(0,g.cant-(g.alm>0?g.alm:0));g.para=Object.entries(g.mod).map(([c,n])=>c+' ×'+n).join(', ')}
  return Object.values(m).sort((a,b)=>String(a.familia).localeCompare(String(b.familia))||(a.np?0:1)-(b.np?0:1)||a.desc.localeCompare(b.desc))}
const otDe=v=>{v=v||{};const o=String(v.ot||'').trim();return o&&!/^(S\/|0+$|-)/i.test(o)?o:(v.tipo==='entrega'?'NE':'NR')+String(v.numero||'').replace(/[^\w-]/g,'')};
const tallerDe=v=>(v&&v.taller)||'Cochabamba';
function idPrevio(v){const ot=otDe(v);let mx=0;for(const f of fichas){const m=String(f.idLum||'').match(/-(\d+)$/);if(m&&String(f.idLum).startsWith(ot+'-'))mx=Math.max(mx,+m[1])}return ot+'-'+String(mx+1).padStart(2,'0')}
const MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
function fabDe(serie){const m=String(serie||'').match(/^(\d{2})(\d{2})\d{4,}$/);if(!m)return '';const mm=+m[2];if(mm<1||mm>12)return '';return '20'+m[1]+'-'+m[2]}
function fabTxt(f){if(!f)return '';const [y,m]=f.split('-');return (MESES[+m-1]||'')+' '+y}
function serieDeTexto(t){t=String(t||'').trim();const d10=t.match(/\d{10}/);if(d10)return d10[0];const runs=t.match(/\d{6,}/g);if(runs)return runs.sort((a,b)=>b.length-a.length)[0];return t.replace(/^https?:\/\/\S*[\/=]/,'').slice(0,40)}
function repetidas(serie,yo){serie=String(serie||'').trim();if(serie.length<4)return [];return fichas.filter(x=>x.id!==yo&&String(x.serie||'').trim()===serie)}
const CAM='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
function camBtn(id,txt,multi){return `<label class="cam"><input type="file" accept="image/*" capture="environment" ${multi?'multiple':''} data-cam="${id}" hidden>${CAM}<span>${txt}</span></label><label class="gal"><input type="file" accept="image/*" ${multi?'multiple':''} data-cam="${id}" hidden>o elegir de la galería</label>`}
const PEND={};// fotos elegidas aún no subidas: id -> [dataURL jpeg ya achicada]
function thumbsPend(id){return (PEND[id]||[]).map(u=>`<img src="${u}" alt="Foto nueva" style="outline:2px solid var(--amb)">`).join('')}
function pintarPend(id){const box=document.getElementById('ph-'+id);if(box){box.querySelectorAll('.nueva').forEach(n=>n.remove());box.insertAdjacentHTML('beforeend',thumbsPend(id).replace(/<img /g,'<img class="nueva" '))}}
async function achicar(file){let img=null;try{img=await createImageBitmap(file)}catch(e){}
  if(!img){img=await new Promise(ok=>{const u=URL.createObjectURL(file),i=new Image();i.onload=()=>ok(i);i.onerror=()=>ok(null);i.src=u})}
  if(!img)return '';const w=img.width,h=img.height,sc=Math.min(1,1400/Math.max(w,h));const c=document.createElement('canvas');c.width=Math.round(w*sc);c.height=Math.round(h*sc);c.getContext('2d').drawImage(img,0,0,c.width,c.height);if(img.close)img.close();const u=c.toDataURL('image/jpeg',.8);c.width=c.height=0;return u}
/* ---------- borrador: si el celular recarga la página al abrir la cámara, se recupera lo llenado ---------- */
let CUR=null;
const IDB=()=>new Promise((ok,no)=>{try{const r=indexedDB.open('tallerPraha',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}catch(e){no(e)}});
async function kvSet(k,v){try{const d=await IDB();await new Promise((ok,no)=>{const t=d.transaction('kv','readwrite');v===null?t.objectStore('kv').delete(k):t.objectStore('kv').put(v,k);t.oncomplete=ok;t.onerror=()=>no(t.error)})}catch(e){try{v===null?localStorage.removeItem('tb_'+k):localStorage.setItem('tb_'+k,JSON.stringify(v))}catch(x){}}}
async function kvGet(k){try{const d=await IDB();return await new Promise((ok,no)=>{const r=d.transaction('kv').objectStore('kv').get(k);r.onsuccess=()=>ok(r.result||null);r.onerror=()=>no(r.error)})}catch(e){try{return JSON.parse(localStorage.getItem('tb_'+k)||'null')}catch(x){return null}}}
function guardarBorrador(){
  if(CUR&&$('#ff')){const fd=new FormData($('#ff'));const o={...CUR};for(const k of ['serie','fecha','fabricacion','driver','driverSerie','driverUpc','driverEstado','anio','estado','falla','obs','tarjeta','optica','resultado'])o[k]=String(fd.get(k)||'');o.filtracion=fd.get('filtracion')?'Sí':'No';
    o.faltantes={};const pp={};document.querySelectorAll('#ff .falt2').forEach(r=>{const i=r.querySelector('[data-p]');if(!i)return;o.faltantes[i.dataset.p]=parseInt(i.value,10)||0;if((PEND['p'+r.dataset.row]||[]).length)pp[i.dataset.p]=PEND['p'+r.dataset.row]});
    return kvSet('borrador',{t:Date.now(),clave:CLAVE,tipo:'ficha',f:o,falla:PEND.falla||[],piezas:pp})}
  if(view==='nuevo'&&draft&&$('#fv')){syncDraft();return kvSet('borrador',{t:Date.now(),clave:CLAVE,tipo:'vale',draft,vale:PEND.vale||[]})}
}
function borrarBorrador(){CUR=null;return kvSet('borrador',null)}
let tBor=0;document.addEventListener('input',e=>{if(e.target.closest('#ff,#fv')){clearTimeout(tBor);tBor=setTimeout(guardarBorrador,400)}});
document.addEventListener('change',e=>{if(e.target.closest('#ff,#fv')&&!(e.target.dataset&&e.target.dataset.cam)){clearTimeout(tBor);tBor=setTimeout(guardarBorrador,300)}});
document.addEventListener('click',e=>{if(e.target.closest('label.cam,label.gal,label.pcam,label.scanb'))guardarBorrador()},true);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')guardarBorrador()});
async function recuperarBorrador(){const b=await kvGet('borrador');if(!b)return;if(Date.now()-b.t>12*3600e3||b.clave!==CLAVE){borrarBorrador();return}
  if(b.tipo==='ficha'){const base=b.f.id?fichas.find(x=>x.id===b.f.id):null;if(b.f.id&&!base){borrarBorrador();return}
    vFicha({...(base||{}),...b.f});PEND.falla=b.falla||[];pintarPend('falla');
    for(const k in b.piezas||{}){const i=document.querySelector(`#ff [data-p="${CSS.escape(k)}"]`);const r=i&&i.closest('.falt2');if(r){PEND['p'+r.dataset.row]=b.piezas[k];pintarPend('p'+r.dataset.row)}}
    toast('Se recuperó el diagnóstico que estabas llenando')}
  else if(b.tipo==='vale'&&b.draft){draft=b.draft;PEND.vale=b.vale||[];view='nuevo';render();toast('Se recuperó el vale que estabas llenando')}}
document.addEventListener('change',async e=>{const pz=e.target.dataset&&e.target.dataset.pzfoto;if(!pz)return;const fl=e.target.files[0];e.target.value='';if(!fl)return;
  const c=catPor(pz)||{};try{const u=await achicar(fl);if(!u){toast('No se pudo leer la foto');return}toast('Subiendo foto…');const fid=await API('uploadFoto',CLAVE,u,'pieza_'+String(c.desc||pz).replace(/\s+/g,'-'),['Catálogo de piezas',c.familia||'Sin familia']);
    await API('setFotoPieza',CLAVE,pz,fid);await recargar();render();toast('Foto guardada')}catch(err){toast('No se pudo subir: '+(err.message||err))}});
document.addEventListener('change',e=>{const id=e.target.dataset&&e.target.dataset.cam;if(!id)return;if(id==='scan'||id==='scandrv'){escanear(e.target.files[0],id==='scandrv'?'drv':'serie');e.target.value='';return}
  const fs=[...e.target.files];e.target.value='';(async()=>{for(const fl of fs){const u=await achicar(fl);if(!u){toast('No se pudo leer la foto');continue}PEND[id]=(PEND[id]||[]).concat([u]);pintarPend(id)}await guardarBorrador()})()});
async function subirPend(id,nombre,ruta){const out=[];for(const fl of PEND[id]||[]){const r=await subir(fl,nombre,ruta);if(r)out.push(r)}delete PEND[id];return out}

/* ---- lector de códigos (foto de la etiqueta) ---- */
async function leerCodigo(file){
  const img=await createImageBitmap(file);
  if('BarcodeDetector' in window){try{const bd=new BarcodeDetector();const r=await bd.detect(img);if(r&&r.length)return r[0].rawValue}catch(e){}}
  await need('zxing');const Z=window.ZXing;
  const hints=new Map();hints.set(Z.DecodeHintType.TRY_HARDER,true);
  hints.set(Z.DecodeHintType.POSSIBLE_FORMATS,[Z.BarcodeFormat.QR_CODE,Z.BarcodeFormat.CODE_128,Z.BarcodeFormat.CODE_39,Z.BarcodeFormat.EAN_13,Z.BarcodeFormat.ITF,Z.BarcodeFormat.DATA_MATRIX]);
  const rd=new Z.MultiFormatReader();rd.setHints(hints);
  for(const maxS of [1600,1000,2400])for(const rot of [0,90]){
    const sc=Math.min(1,maxS/Math.max(img.width,img.height));const w=Math.round(img.width*sc),h=Math.round(img.height*sc);
    const c=document.createElement('canvas');c.width=rot?h:w;c.height=rot?w:h;const g=c.getContext('2d');
    if(rot){g.translate(h,0);g.rotate(Math.PI/2)}g.drawImage(img,0,0,w,h);
    try{const bm=new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(c)));return rd.decode(bm).getText()}catch(e){}
  }
  return null;
}
async function escanear(file,tg='serie'){
  if(!file)return;const st=$(tg==='drv'?'#scandst':'#scanst');st.innerHTML='<span class="pill e">Leyendo el código…</span>';
  try{const t=await leerCodigo(file);escanearTexto(t,tg)}catch(e){st.innerHTML='<span class="pill r">No se pudo leer: '+esc(e.message||e)+'</span>'}}
function escanearTexto(t,tg='serie'){if(tg==='drv')return escanearDriver(t);const st=$('#scanst');if(!st)return;
  {
    if(!t){st.innerHTML='<span class="pill r">No se encontró código.</span> <span class="mut">Toma la foto más cerca, de frente y con buena luz, o escribe la serie.</span>';return}
    const s=serieDeTexto(t);const inp=$('#ff [name=serie]');inp.value=s;inp.dispatchEvent(new Event('input',{bubbles:true}));
    st.innerHTML=`<span class="pill g">Leído: ${esc(s)}</span>${t!==s?` <span class="mut">(el código decía: ${esc(t.slice(0,80))})</span>`:''}`;
  }
}
function escanearDriver(t){const st=$('#scandst');const inp=$('#ff [name=driverSerie]');if(!st||!inp)return;
  if(!t){st.innerHTML='<span class="pill r">No se encontró código.</span> <span class="mut">Acércate a la etiqueta del driver, con buena luz, o escribe la serie.</span>';return}
  const s=String(t).replace(/\s+/g,'').slice(0,60).toUpperCase();
  if(/^\d{12,14}$/.test(s)){ // código del MODELO (UPC/EAN, igual en todos los drivers de ese modelo), no es la serie
    const up=$('#ff [name=driverUpc]');if(up)up.value=s;const dv=drivers.find(d=>String(d.codigo||'')===s);const ds=$('#drvsel');
    if(dv&&ds){ds.value=dv.nombre;ds.dispatchEvent(new Event('change',{bubbles:true}));st.innerHTML=`<span class="pill g">Driver: ${esc(dv.nombre)}</span> <span class="mut">Ahora escanea el código chico del costado para la serie.</span>`}
    else st.innerHTML=`<span class="pill e">Código del modelo ${esc(s)}</span> <span class="mut">Todavía no sé qué driver es. Elígelo arriba en "Driver" y al guardar lo recuerdo: la próxima vez se llena solo. Para la serie, escanea el código chico del costado.</span>`;
    return}
  inp.value=s;let msg=`<span class="pill g">Leído: ${esc(s)}</span>`;
  const otra=fichas.find(x=>x.id!==(CUR&&CUR.id)&&String(x.driverSerie||'').toUpperCase()===s);
  if(otra){msg+=` <div class="warn" style="margin-top:6px"><b>Este driver ya está registrado</b> en ${esc(otra.idLum||'otra luminaria')}${otra.driver?' como <b>'+esc(otra.driver)+'</b>':''}${otra.fecha?' ('+esc(fFecha(otra.fecha))+')':''}.</div>`;
    const ds=$('#drvsel');if(otra.driver&&ds&&!ds.value){if(![...ds.options].some(o=>o.value===otra.driver||o.text===otra.driver)){const op=document.createElement('option');op.textContent=otra.driver;ds.insertBefore(op,ds.querySelector('option[value=__otro]'))}ds.value=otra.driver;ds.dispatchEvent(new Event('change',{bubbles:true}))}
    const an=$('#ff [name=anio]');if(an&&otra.anio)an.value=otra.anio}
  else{const an=$('#ff [name=anio]');const m=s.match(/^(\d\d)/);const y=m?Number(m[1]):0;if(an&&y>=15&&y<=Number(today().slice(2,4))){an.value='20'+m[1];msg+=` <span class="mut">Año del driver puesto como 20${m[1]} según la serie: revísalo.</span>`}}
  st.innerHTML=msg}
/* ---- cámara dentro de la app (solo en la app instalada; en la página de Google se usa la cámara del celular) ---- */
const CAM_VIVA=!EN_GOOGLE&&!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia);
async function camaraViva(modo,id){
  let stream;try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false})}
  catch(e){toast('No se pudo abrir la cámara. Dale permiso a la app o usa la galería.');return false}
  const ov=document.createElement('div');ov.id='camov';
  ov.innerHTML=`<video playsinline autoplay muted></video>${modo==='scan'?'<div class="mira"></div>':''}<div class="camtx">${modo==='scan'?'Apunta al código de barras o al QR':'Toca el botón para sacar la foto'}</div><div class="cambar"><button type="button" class="camx">${modo==='scan'?'Cancelar':'Listo'}</button>${modo==='scan'?'':'<button type="button" class="camshot" aria-label="Sacar foto"></button><span class="camn"></span>'}</div>`;
  document.body.appendChild(ov);document.body.style.overflow='hidden';const vid=ov.querySelector('video');vid.srcObject=stream;let fin=false,n=0;
  const cerrar=()=>{fin=true;stream.getTracks().forEach(t=>t.stop());ov.remove();document.body.style.overflow=''};
  ov.querySelector('.camx').onclick=cerrar;
  const cuadro=maxS=>{const w=vid.videoWidth,h=vid.videoHeight;if(!w)return null;const sc=Math.min(1,maxS/Math.max(w,h));const c=document.createElement('canvas');c.width=Math.round(w*sc);c.height=Math.round(h*sc);c.getContext('2d').drawImage(vid,0,0,c.width,c.height);return c};
  if(modo==='scan'){
    let bd=null;if('BarcodeDetector' in window){try{bd=new BarcodeDetector()}catch(e){}}
    let rd=null,Z=null;if(!bd){try{await need('zxing');Z=window.ZXing;const hints=new Map();hints.set(Z.DecodeHintType.TRY_HARDER,true);hints.set(Z.DecodeHintType.POSSIBLE_FORMATS,[Z.BarcodeFormat.QR_CODE,Z.BarcodeFormat.CODE_128,Z.BarcodeFormat.CODE_39,Z.BarcodeFormat.EAN_13,Z.BarcodeFormat.ITF,Z.BarcodeFormat.DATA_MATRIX]);rd=new Z.MultiFormatReader();rd.setHints(hints)}catch(e){toast(e.message);cerrar();return true}}
    const paso=async()=>{if(fin)return;const c=cuadro(1280);let t=null;
      if(c){if(bd){try{const r=await bd.detect(c);if(r&&r.length)t=r[0].rawValue}catch(e){}}
        else{try{t=rd.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(c)))).getText()}catch(e){}}}
      if(t&&!fin){if(navigator.vibrate)navigator.vibrate(80);cerrar();escanearTexto(t,id==='scandrv'?'drv':'serie');return}
      setTimeout(paso,250)};
    vid.onloadedmetadata=()=>paso();
  }else{
    ov.querySelector('.camshot').onclick=()=>{const c=cuadro(1400);if(!c)return;const u=c.toDataURL('image/jpeg',.8);c.width=c.height=0;
      PEND[id]=(PEND[id]||[]).concat([u]);pintarPend(id);n++;ov.querySelector('.camn').textContent=n+(n>1?' fotos':' foto');ov.classList.add('flash');setTimeout(()=>ov.classList.remove('flash'),120);guardarBorrador()};
  }
  return true;
}
document.addEventListener('click',e=>{if(!CAM_VIVA)return;const lb=e.target.closest('label.cam,label.pcam,label.scanb');if(!lb)return;const inp=lb.querySelector('input[data-cam]');if(!inp)return;
  e.preventDefault();e.stopPropagation();camaraViva(/^scan/.test(inp.dataset.cam)?'scan':'foto',inp.dataset.cam)},true);
function pintarSerie(f){
  const s=$('#ff [name=serie]').value.trim();const fab=fabDe(s);const fi=$('#ff [name=fabricacion]');
  if(fab&&!fi.dataset.manual){fi.value=fab}
  $('#fabtxt').textContent=fi.value?fabTxt(fi.value):'';
  const rep=repetidas(s,f.id);const box=$('#repe');
  if(!rep.length||box.dataset.ok===s){box.innerHTML='';return}
  const r=rep[0],v=vales.find(x=>x.id===r.valeId)||{};
  box.innerHTML=`<div class="warn"><b>Serie repetida.</b> La ${esc(s)} ya está registrada: <b>${esc(r.idLum||'')}</b> de la OT ${esc(otDe(v))}, vale ${v.tipo==='entrega'?'NE':'NR'} ${esc(v.numero||'?')}${v.fecha?' (llegó el '+esc(fFecha(v.fecha))+')':''}, diagnóstico ${esc(r.fecha?fFecha(r.fecha):'')} · ${esc(r.estado||'')}${rep.length>1?' y '+(rep.length-1)+' más':''}.
  <div class="btns" style="margin-top:8px"><button type="button" class="sm" data-ficha="${esc(r.id)}">Ver ese registro</button><button type="button" class="sm" id="repok">Es otra, seguir</button></div></div>`;
  $('#repok').onclick=()=>{box.dataset.ok=s;box.innerHTML=''};
}
const PZCHIP={'sin pernos':['Pernos'],'sin Omega':['Omega'],'sin pernos y Omega':['Pernos','Omega'],'sin tapa':['Tapa'],'sin protector LED':['Protector LED|Óptica'],'sin óptica':['Óptica|Protector LED'],'sin driver':['Driver']};
function pzFam(fm,nombre){if(nombre==='Driver')return 'Driver';if(nombre.includes('|')){for(const n of nombre.split('|')){const r=pzFam(fm,n);if(r)return r}return null}const n=nombre.toLowerCase(),de=catalogo.filter(x=>x.familia&&x.familia===fm);const TIPO={'omega':'Brazo / mordaza','pernos':'Tornillería','placa led':'Placa LED','protector led':'Óptica','óptica':'Óptica','tapa':'Tapa / carcasa'};
  const c=de.find(x=>String(x.desc).toLowerCase().indexOf(n)===0)||de.find(x=>String(x.desc).toLowerCase().includes(n))||(TIPO[n]?de.find(x=>x.tipo===TIPO[n]):null);return c?'cat:'+c.id:null}
function driverSelect(f){const pot=potDe(f.codigo);const nombres=[...new Set([...drivers.map(d=>d.nombre),...(f.driver?[f.driver]:[])])];
  const usados=new Set(fichas.filter(x=>x.driver&&potDe(x.codigo)===pot).map(x=>x.driver));const pdp={};drivers.forEach(d=>pdp[d.nombre]=String(d.potencia||''));
  const g1=nombres.filter(n=>pot&&(pdp[n]===pot||usados.has(n))),g2=nombres.filter(n=>!g1.includes(n));const o=n=>`<option ${n===f.driver?'selected':''}>${esc(n)}</option>`;
  return `<select name="driver" id="drvsel"><option value=""></option>${g1.length?`<optgroup label="Para ${esc(pot)} W">${g1.map(o).join('')}</optgroup>`:''}<optgroup label="${g1.length?'Otros drivers':'Drivers'}">${g2.map(o).join('')}</optgroup><option value="__otro">Otro (escribir)…</option></select><input name="driverOtro" id="drvotro" hidden placeholder="Marca y modelo del driver" style="margin-top:6px">`}
function vFicha(f){
  const fa=f.faltantes||{},fp=f.fotosPiezas||{};for(const k in PEND)if(k!=='vale')delete PEND[k];CUR=f;
  const sel=(n,opts,val)=>`<select name="${n}">${opts.map(o=>`<option ${o===val?'selected':''}>${esc(o)}</option>`).join('')}</select>`;
  const vf=vales.find(v=>v.id===f.valeId)||{};const fm=fam(f.codigo);const dias=diasEnTaller(f);const adm=USR&&USR.rol==='admin';
  const cab=`<h2>${esc(f.idLum||'Luminaria')} · ${esc(f.codigo)}</h2><p class="mut">${esc(fm)} · vale ${esc(vf.numero||'')} · OT ${esc(otDe(vf))}${dias!=null?' · <b>'+dias+' días en taller</b>':''} · <span style="color:${estCol(f)}">${esc(estTxt(f))}</span></p>${(f.deOtras||[]).length?`<div class="warn" style="background:#efe6fb;color:#3d2470">Piezas sacadas de otra luminaria: ${f.deOtras.map(x=>esc(((catPor(x.p)||{}).desc||'pieza')+' ×'+x.n+' de la '+((fichas.find(y=>y.id===x.d)||{}).idLum||'?'))).join(' · ')}</div>`:''}${(()=>{const vu=vuelta(f);return vu?`<div class="warn"><b>Volvió al taller</b> a los ${vu.dias} días de entregada. Antes fue la ${esc(vu.prev.idLum||'')}${vu.prev.falla||(vu.prev.fallas||[]).length?' · falla: '+esc((vu.prev.fallas||[]).join(', ')||vu.prev.falla):''}.</div>`:''})()}${f.estado==='Donante'?`<div class="warn" style="background:#efe6fb;color:#3d2470"><b>Donante:</b> se le sacaron piezas para otras luminarias. Lo que le falta está en piezas faltantes y entra al pedido.</div>`:''}
  <div class="idlum">${f.idLum?`ID de la luminaria: <b>${esc(f.idLum)}</b><span class="mut">Anótalo con marcador dentro de la luminaria.</span>`:`ID de la luminaria: <b>${esc(idPrevio(vf))}</b><span class="mut">Se confirma al guardar. Anótalo con marcador dentro de la luminaria.</span>`}</div>`;
  const serieHTML=`<label>N° de serie</label><div class="srow"><input name="serie" value="${esc(f.serie)}" inputmode="numeric" autocomplete="off"><label class="scanb"><input type="file" accept="image/*" capture="environment" data-cam="scan" hidden><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M7 9v6M10 9v6M13 9v6M16 9v6"/></svg>Escanear</label></div>
  <div id="scanst" class="mut" style="margin-top:4px">Toca Escanear y apunta al código de barras de la etiqueta o al QR del cuerpo.</div><div id="repe"></div>`;
  const fotosHTML=`<h3>Fotos de la luminaria${adm?' y de la falla':''}</h3><div class="ph" id="ph-falla">${(f.fotos||[]).map(id=>`<img src="${IMG(id)}" alt="Foto" data-big="${esc(id)}">`).join('')}</div><div class="cams">${camBtn('falla','Tomar foto',true)}</div>`;
  if(!adm){ // ayudante: paso 2 de la recepción (serie y foto)
    openModal(`${cab}<form id="ff">${serieHTML}<label>Fabricación (año-mes)</label><input type="month" name="fabricacion" value="${esc(f.fabricacion||fabDe(f.serie))}" ${f.fabricacion?'data-manual="1"':''}><div class="mut" id="fabtxt"></div>${fotosHTML}
    <div class="btns"><button class="p" type="submit">Guardar</button><button type="button" data-back="${esc(f.valeId)}">Volver</button></div></form>`);
    $('#ff [name=serie]').addEventListener('input',()=>pintarSerie(f));$('#ff [name=fabricacion]').addEventListener('input',e=>{e.target.dataset.manual='1';$('#fabtxt').textContent=fabTxt(e.target.value)});pintarSerie(f);
    $('#ff').onsubmit=async ev=>{ev.preventDefault();const btn=ev.target.querySelector('[type=submit]');btn.disabled=true;btn.textContent='Guardando…';const fd=new FormData(ev.target);
      try{const ruta=['Taller '+tallerDe(vf),'Folio '+otDe(vf),f.idLum||'sin-ID'];const nu=await subirPend('falla',(f.idLum||'luminaria')+'_luminaria',ruta);
        await API('saveUnidad',CLAVE,{id:f.id,serie:String(fd.get('serie')||'').trim(),fabricacion:String(fd.get('fabricacion')||''),fotosNuevas:nu});await borrarBorrador();await recargar();toast('Guardado · '+(f.idLum||''));vDetalle(f.valeId)}
      catch(e){btn.disabled=false;btn.textContent='Guardar';toast('No se pudo guardar: '+(e.message||e))}};
    return;
  }
  const fuera=esFuera(f);const estVal=esPend(f)?'Diagnosticada':f.estado==='Reparada'?'Lista para entregar':f.estado;
  const estados=[['Diagnosticada','Diagnosticada'],['En reparación','En reparación'],['Lista para entregar','Reparada (lista para entregar)'],['Sin reparación','Sin reparación (no tiene arreglo)'],['Donante','Donante (le saqué piezas para otra)']];
  const itRec=(vf.items||[]).filter(i=>String(i.codigo).toUpperCase()===String(f.codigo).toUpperCase()&&(i.faltas||[]).length);
  const famPz=catalogo.filter(c=>c.familia&&c.familia===fm);
  openModal(`${cab}<form id="ff">${serieHTML}
  <div class="row"><div><label>Fabricación (año-mes)</label><input type="month" name="fabricacion" value="${esc(f.fabricacion||fabDe(f.serie))}" ${f.fabricacion?'data-manual="1"':''}><div class="mut" id="fabtxt"></div></div><div><label>Fecha del diagnóstico</label><input type="date" name="fecha" value="${esc(f.fecha||today())}"></div></div>
  <div class="row"><div><label>Driver</label>${driverSelect(f)}</div><div><label>Estado del driver</label>${sel('driverEstado',['OK','Dañado','Falta'],f.driverEstado||'OK')}</div></div>
  <label>Serie del driver</label><div class="srow"><input name="driverSerie" value="${esc(f.driverSerie||'')}" autocomplete="off" autocapitalize="characters" placeholder="Opcional, si la etiqueta la tiene"></div>
  <input type="hidden" name="driverUpc" value=""><div id="scandst"></div>
  <div class="row"><div><label>Tarjeta LED</label>${sel('tarjeta',['OK','Dañada','Falta'],f.tarjeta||'OK')}</div><div><label>Óptica</label>${sel('optica',['OK','Dañada','Falta'],f.optica||'OK')}</div></div>
  <label>Resultado (garantía)</label><div class="resg">${RES.map(r=>`<label class="resb" style="--c:${r[1]}"><input type="radio" name="resultado" value="${esc(r[0])}" ${f.resultado===r[0]?'checked':''}><span>${esc(r[0])}</span></label>`).join('')}</div>
  <label class="chk"><input type="checkbox" name="filtracion" value="Sí" ${f.filtracion==='Sí'?'checked':''}> Filtración: le entró agua</label>
  <div class="row"><div><label>Año del driver</label><input name="anio" inputmode="numeric" value="${esc(f.anio)}"></div><div><label>Estado</label>${fuera?`<input type="hidden" name="estado" value="${esc(f.estado)}"><input value="${esc(f.estado)}" disabled>`:`<select name="estado" id="estsel">${estados.map(([v,t])=>`<option value="${v}" ${v===estVal?'selected':''}>${t}</option>`).join('')}</select>`}</div></div>
  ${fallasHTML(f)}
  <label>Detalle de la falla</label><textarea name="falla" placeholder="Lo que viste, con tus palabras">${esc(f.falla)}</textarea>
  ${fotosHTML}
  <h3>Foto de después: reparada y encendida</h3><p class="mut" style="margin-top:-6px">Sácala al terminar, con la luminaria prendida. Es la prueba de que salió funcionando (sirve para la garantía).</p><div class="ph" id="ph-despues">${(f.fotosDesp||[]).map(id=>`<img src="${IMG(id)}" alt="Foto reparada" data-big="${esc(id)}">`).join('')}</div><div class="cams">${camBtn('despues','Foto encendida',true)}</div>
  <h3>Piezas faltantes o a reponer</h3>
  ${itRec.length?`<div class="warn" style="margin-bottom:8px"><b>En la recepción se anotó para este lote:</b> ${itRec.map(i=>esc(obsDe(i))).join(' · ')}<div class="chips" style="margin-top:6px">${[...new Set(itRec.flatMap(i=>i.faltas.map(x=>x.t)))].map(t=>`<button type="button" class="chip" data-rec="${esc(t)}">A esta le falta: ${esc(t.replace(/^sin /,''))}</button>`).join('')}</div></div>`:''}
  <p class="mut" style="margin-top:0">Piezas de la familia <b>${esc(fm)}</b>: toca para agregar. Si no está, búscala en el catálogo.</p>
  <div class="chips" id="famp">${famPz.map(c=>`<button type="button" class="chip" data-addp="cat:${esc(c.id)}">+ ${esc(c.desc)}</button>`).join('')}<button type="button" class="chip" data-addp="Driver">+ Driver (el de arriba)</button></div>
  <div id="faltl"></div>
  <div class="srow" style="margin-top:8px"><input id="addp" list="dlcat" placeholder="Buscar en el catálogo: NP o descripción" autocomplete="off"><button type="button" class="sm p" id="addpb">Agregar</button></div>
  <datalist id="dlcat">${catalogo.map(c=>`<option value="${esc((c.np||'NP pendiente')+' · '+c.desc)}">`).join('')}</datalist>
  <button type="button" class="sm" id="nuevap" style="margin-top:8px">No está en el catálogo: agregar pieza nueva</button><div id="nuevaf"></div>
  <div id="usad"></div>
  <label>Trabajo realizado / observación</label><textarea name="obs">${esc(f.obs)}</textarea>
  <div class="btns"><button class="p" type="submit">Guardar</button>${f.id?'<button type="button" class="d" id="delf">Borrar</button>':''}<button type="button" data-back="${esc(f.valeId)}">Volver</button></div></form>`);
  const FILAS=[];
  const filaHTML=(k,i)=>{const l=lineaDe(k,f);return `<div class="falt2" data-row="${i}"><span>${l.np?`<b>${esc(l.np)}</b> `:(k.indexOf('cat:')===0?'<span class="pill r">NP pendiente</span> ':'')}${esc(l.desc)}${l.marca?` <span class="mut">· ${esc(l.marca)}</span>`:''}${k.indexOf('cat:')===0?` <span class="mut">· almacén: <b>${stockDe(k.slice(4))}</b></span>`:''}</span><input type="number" min="0" inputmode="numeric" data-p="${esc(k)}" value="${fa[k]||''}" placeholder="0"><label class="pcam" title="Foto"><input type="file" accept="image/*" capture="environment" data-cam="p${i}" hidden>${CAM}</label><div class="ph" id="ph-p${i}" style="grid-column:1/-1;margin:0">${(fp[k]||[]).map(id=>`<img src="${IMG(id)}" alt="Foto" data-big="${esc(id)}" style="width:56px;height:56px">`).join('')}</div></div>`};
  const addFila=k=>{if(FILAS.includes(k)){const el=document.querySelector(`#ff [data-p="${CSS.escape(k)}"]`);if(el){if(!el.value)el.value=1;el.focus()}pintarUsadas();return}FILAS.push(k);$('#faltl').insertAdjacentHTML('beforeend',filaHTML(k,FILAS.length-1));const el=document.querySelector(`#ff [data-p="${CSS.escape(k)}"]`);if(el&&!el.value){el.value=1;el.focus()}pintarUsadas()};
  Object.keys(fa).forEach(k=>{FILAS.push(k);$('#faltl').insertAdjacentHTML('beforeend',filaHTML(k,FILAS.length-1))});
  $('#famp').onclick=e=>{const b=e.target.closest('[data-addp]');if(b)addFila(b.dataset.addp)};
  document.querySelectorAll('#ff [data-rec]').forEach(b=>b.onclick=()=>{const ks=(PZCHIP[b.dataset.rec]||[b.dataset.rec.replace(/^sin\s+/i,'')]).map(n=>pzFam(fm,n));if(ks.some(k=>!k))toast('Esa pieza no está en la familia '+fm+'. Agrégala desde el catálogo.');ks.filter(Boolean).forEach(addFila)});
  const agregarBuscado=()=>{const inp=$('#addp');const c=buscarCat(inp.value);if(!c){toast(inp.value.trim()?'Elige una pieza de la lista que aparece al escribir':'Escribe el NP o parte de la descripción');return}addFila('cat:'+c.id);inp.value=''};
  $('#addpb').onclick=agregarBuscado;$('#addp').addEventListener('change',()=>{if(buscarCat($('#addp').value))agregarBuscado()});
  $('#addp').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();agregarBuscado()}});
  $('#nuevap').onclick=()=>{$('#nuevaf').innerHTML=`<div class="card" style="margin-top:8px"><label>Descripción de la pieza</label><input id="np_d" placeholder="Ej.: Óptica placa 12 LED ${esc(fm)}"><div class="row"><div><label>NP (si lo sabes)</label><input id="np_n" placeholder="Queda NP pendiente" autocapitalize="characters"></div><div><label>Marca</label><input id="np_m"></div></div><label>Tipo</label><select id="np_t">${['Driver','Placa LED','Óptica','Tapa / carcasa','Brazo / mordaza','Tornillería','Conexión','Cable','Empaque','Supresor','Insumo','Otro'].map(o=>`<option>${o}</option>`).join('')}</select><label class="chk"><input type="checkbox" id="np_f" checked> Es de la familia ${esc(fm)}</label><div class="btns"><button type="button" class="p sm" id="np_ok">Guardar en el catálogo</button></div></div>`;
    $('#np_ok').onclick=async()=>{const d=$('#np_d').value.trim();if(!d){toast('Escribe la descripción');return}const b=$('#np_ok');b.disabled=true;b.textContent='Guardando…';
      try{const id=await API('saveCatalogo',CLAVE,{desc:d,np:$('#np_n').value.trim(),marca:$('#np_m').value.trim(),tipo:$('#np_t').value,aplica:f.codigo,familia:$('#np_f').checked?fm:''});const r=await API('getData',CLAVE);catalogo=r.catalogo||catalogo;$('#dlcat').innerHTML=catalogo.map(c=>`<option value="${esc((c.np||'NP pendiente')+' · '+c.desc)}">`).join('');addFila('cat:'+id);$('#nuevaf').innerHTML='';toast('Pieza agregada al catálogo')}catch(e){b.disabled=false;b.textContent='Guardar en el catálogo';toast('No se pudo: '+(e.message||e))}}};
  // piezas usadas al reparar
  function pintarUsadas(){const box=$('#usad');const es=$('#estsel');if(!box)return;box.onchange=e=>{const s=e.target.dataset&&e.target.dataset.src;if(!s)return;const i=box.querySelector(`[data-don="${CSS.escape(s)}"]`);i.hidden=e.target.value!=='otra';if(!i.hidden)i.focus()};if(!es||es.value!=='Lista para entregar'){box.innerHTML='';return}
    const prev={},prevD={};box.querySelectorAll('[data-u]').forEach(i=>prev[i.dataset.u]=i.value);box.querySelectorAll('[data-don]').forEach(i=>{const s=box.querySelector(`[data-src="${CSS.escape(i.dataset.don)}"]`);prevD[i.dataset.don]=s&&s.value==='otra'?i.value:''});
    const ks=[...document.querySelectorAll('#ff [data-p]')].filter(i=>i.dataset.p.indexOf('cat:')===0&&Number(i.value)>0).map(i=>[i.dataset.p.slice(4),Number(i.value)]);
    box.innerHTML=`<div class="card" style="margin-top:10px"><b>Piezas que usaste en la reparación</b><p class="mut" style="margin:4px 0">Las del almacén se descuentan al guardar. Si la sacaste de otra luminaria, elige "La saqué de otra luminaria" y pon su ID: a esa se le anota la falta (entra al pedido) y queda como Donante. Si esa es de baja (Sin reparación, por ejemplo fisura en la carcasa), solo queda la nota: no se le repone nada.</p><datalist id="dldon">${fichas.filter(x=>x.id!==f.id&&x.idLum&&!esFuera(x)&&!esLista(x)&&fam(x.codigo)===fam(f.codigo)).sort((a,b)=>(b.estado==='Sin reparación')-(a.estado==='Sin reparación')||(b.estado==='Donante')-(a.estado==='Donante')).map(x=>`<option value="${esc(x.idLum)}">${esc(x.codigo+' · '+estTxt(x))}</option>`).join('')}</datalist>${ks.length?ks.map(([id,n])=>{const c=catPor(id)||{};const v=prev[id]!=null?prev[id]:(f.usadas&&f.usadas[id]!=null?f.usadas[id]:n);const dn=(f.deOtras||[]).find(x=>x.p===id);const dl=dn?(fichas.find(x=>x.id===dn.d)||{}).idLum||'':'';const pv=prevD[id];const don=pv!=null?pv:dl;
      return `<div class="usr"><div class="falt2"><span>${c.np?'<b>'+esc(c.np)+'</b> ':''}${esc(c.desc||'')} <span class="mut">· almacén: ${stockDe(id)}</span></span><input type="number" min="0" inputmode="numeric" data-u="${esc(id)}" value="${esc(dn&&pv==null&&prev[id]==null?dn.n:v)}"></div>
      <div class="srow" style="margin:-2px 0 8px"><select data-src="${esc(id)}" style="max-width:52%"><option value="alm">Del almacén</option><option value="otra" ${don?'selected':''}>La saqué de otra luminaria</option></select><input data-don="${esc(id)}" list="dldon" placeholder="ID, ej. 26-002-03" value="${esc(don)}" ${don?'':'hidden'} autocapitalize="characters"></div></div>`}).join(''):'<p class="mut">No anotaste piezas faltantes del catálogo, así que no se descuenta nada.</p>'}</div>`}
  const es=$('#estsel');if(es)es.addEventListener('change',pintarUsadas);$('#faltl').addEventListener('input',pintarUsadas);pintarUsadas();
  const ds=$('#drvsel');ds.addEventListener('change',()=>{const o=$('#drvotro');o.hidden=ds.value!=='__otro';if(!o.hidden)o.focus()});
  const ser=$('#ff [name=serie]');ser.addEventListener('input',()=>pintarSerie(f));
  $('#ff [name=fabricacion]').addEventListener('input',e=>{e.target.dataset.manual='1';$('#fabtxt').textContent=fabTxt(e.target.value)});
  pintarSerie(f);
  const pintarFisura=()=>{const box=$('#fisura');if(!box)return;const on=!!document.querySelector('#fallas [data-falla="Fisura en carcasa"].on');if(!on){box.innerHTML='';return}
    const ap=new Set([...box.querySelectorAll('[data-aprov].on')].map(b=>b.dataset.aprov));if(!box.dataset.init){(f.aprov||[]).forEach(a=>ap.add(a));box.dataset.init=1}
    box.innerHTML=`<div class="warn" style="margin-top:6px"><b>Fisura en el cuerpo de la carcasa:</b> se da de baja (la silicona no asegura que no vuelva a entrar agua). Saca una <b>foto de la fisura</b> como prueba. Si la fisura es solo en la óptica, el protector o la tapa, no marques esta: se cambia la pieza y sí se repara.
    <div style="margin-top:6px">¿Qué piezas buenas se pueden aprovechar?</div><div class="chips">${APROV.map(a=>`<button type="button" class="chip${ap.has(a)?' on':''}" data-aprov="${esc(a)}">${esc(a)}</button>`).join('')}</div></div>`};
  pintarFisura();
  $('#ff').addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;
    if(b.dataset.falla!=null){b.classList.toggle('on');if(b.dataset.falla==='Fisura en carcasa'&&b.classList.contains('on')){const es=$('#estsel');if(es&&es.value!=='Sin reparación'){es.value='Sin reparación';es.dispatchEvent(new Event('change',{bubbles:true}));toast('Puse "Sin reparación". Cámbialo si sí tiene arreglo.')}}pintarFisura()}
    else if(b.dataset.causa!=null){document.querySelectorAll('#causas [data-causa]').forEach(x=>x!==b&&x.classList.remove('on'));b.classList.toggle('on')}
    else if(b.dataset.aprov!=null)b.classList.toggle('on');
    else if(b.id==='fotra'){const t=(prompt('¿Qué falla tiene?')||'').trim();if(!t)return;if(![...document.querySelectorAll('#fallas [data-falla]')].some(x=>x.dataset.falla.toLowerCase()===t.toLowerCase())){const n=document.createElement('button');n.type='button';n.className='chip on';n.dataset.falla=t;n.textContent=t;b.before(n)}}});
  $('#ff').onsubmit=async ev=>{ev.preventDefault();const btn=ev.target.querySelector('[type=submit]');
    const fd=new FormData(ev.target);const o={...f};for(const k of ['serie','fecha','fabricacion','driver','driverSerie','driverUpc','driverEstado','anio','estado','falla','obs','tarjeta','optica','resultado'])o[k]=String(fd.get(k)||'').trim();o.filtracion=fd.get('filtracion')?'Sí':'No';if(o.resultado===RES[4][0])o.filtracion='Sí';if($('#fallas')){o.fallas=[...document.querySelectorAll('#fallas [data-falla].on')].map(b=>b.dataset.falla);o.causa=((document.querySelector('#causas [data-causa].on')||{}).dataset||{}).causa||'';o.aprov=[...document.querySelectorAll('#fisura [data-aprov].on')].map(b=>b.dataset.aprov);
      if(o.fallas.includes('Fisura en carcasa')&&o.estado==='Sin reparación'&&!(f.fotos||[]).length&&!(PEND.falla||[]).length){toast('Saca una foto de la fisura como prueba antes de guardar.');return}}
    if(o.driver==='__otro'){o.driver=String(fd.get('driverOtro')||'').trim();if(!o.driver){toast('Escribe el nombre del driver nuevo');return}}
    o.faltantes={};document.querySelectorAll('#ff [data-p]').forEach(i=>{const n=parseInt(i.value,10);if(n>0)o.faltantes[i.dataset.p]=n});
    if(o.estado==='Lista para entregar'){o.usadas={};o.deOtras=[];let malo='';document.querySelectorAll('#usad [data-u]').forEach(i=>{const n=parseInt(i.value,10);if(!(n>0))return;const id=i.dataset.u;const s=document.querySelector(`#usad [data-src="${CSS.escape(id)}"]`);
      if(s&&s.value==='otra'){const t=String((document.querySelector(`#usad [data-don="${CSS.escape(id)}"]`)||{}).value||'').trim().toUpperCase();const d=fichas.find(x=>String(x.idLum||'').toUpperCase()===t);if(!d||d.id===f.id){malo=t||'(vacío)';return}o.deOtras.push({p:id,n,d:d.id})}else o.usadas[id]=n});
      if(malo){toast('No encuentro la luminaria '+malo+'. Revisa el ID de donde sacaste la pieza.');return}if(!esLista(f))o.fechaRep=today()}else if(!esFuera(f)){o.usadas=null;o.deOtras=[];o.fechaRep=''}
    btn.disabled=true;btn.textContent='Guardando…';
    try{if(!o.idLum)o.idLum=await API('nuevoId',CLAVE,otDe(vf));const ruta=['Taller '+tallerDe(vf),'Folio '+otDe(vf),o.idLum];
      o.fotos=[...(f.fotos||[]),...await subirPend('falla',o.idLum+'_falla',ruta)];o.fotosDesp=[...(f.fotosDesp||[]),...await subirPend('despues',o.idLum+'_reparada',ruta)];
      const nfp={};for(const p in fp)nfp[p]=[...fp[p]];
      for(let k=0;k<FILAS.length;k++){if(!(PEND['p'+k]||[]).length)continue;const l=lineaDe(FILAS[k],f);const nu=await subirPend('p'+k,o.idLum+'_pieza-'+(l.np||l.desc).slice(0,40).replace(/[^A-Za-zÁÉÍÓÚáéíóúÑñ0-9]+/g,'-'),ruta);if(nu.length)nfp[FILAS[k]]=(nfp[FILAS[k]]||[]).concat(nu)}
      o.fotosPiezas=nfp;
      await API('saveFicha',CLAVE,o);await borrarBorrador();await recargar();toast('Guardado · '+o.idLum+(o.estado==='Lista para entregar'?' · lista para entregar':''));vDetalle(f.valeId)}catch(e){btn.disabled=false;btn.textContent='Guardar';toast('No se pudo guardar: '+(e.message||e))}};
  const df=$('#delf');if(df)df.onclick=async()=>{if(df.dataset.ok){await API('deleteFicha',CLAVE,f.id);await borrarBorrador();await recargar();toast('Borrado');vDetalle(f.valeId)}else{df.dataset.ok=1;df.textContent='Toca otra vez para borrar'}};
}


/* ---------- fotos ---------- */
async function subir(file,nombre,ruta){
  if(typeof file==='string'){toast('Subiendo foto…');return API('uploadFoto',CLAVE,file,nombre||'foto',ruta||[])}
  const img=await createImageBitmap(file).catch(()=>null);if(!img){toast('No se pudo leer la foto');return ''}
  const sc=Math.min(1,1400/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*sc);c.height=Math.round(img.height*sc);c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  toast('Subiendo foto…');return API('uploadFoto',CLAVE,c.toDataURL('image/jpeg',.8),nombre||'foto',ruta||[]);
}

/* ---------- PDF de la nota (carta, 2 copias) ---------- */
function notaPDF(v){
  const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'pt',format:'letter'});const W=612,M=30,e=v.tipo==='entrega';
  const items=v.items||[];const largo=items.length>7;
  const draw=(y0,H)=>{let y=y0+22;
    doc.addImage(LOGO,'JPEG',M,y-6,110,42);
    doc.setTextColor(84,37,29);doc.setFont('helvetica','bold');doc.setFontSize(17);doc.text(e?'NOTA DE ENTREGA':'NOTA DE RECEPCIÓN',W-M,y+10,{align:'right'});
    doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(110);doc.text('TALLER REPARACIÓN CBBA',W-M,y+22,{align:'right'});
    y+=50;doc.setTextColor(0);doc.setFontSize(9);doc.setFont('helvetica','bold');doc.text('FECHA:',M,y+11);
    const [yy,mm,dd]=(v.fecha||'--').split('-');doc.setFont('helvetica','normal');[dd,mm,(yy||'').slice(2)].forEach((t,k)=>{doc.rect(M+42+k*34,y,32,16);doc.text(t||'',M+58+k*34,y+11,{align:'center'})});
    doc.setFontSize(6);['DÍA','MES','AÑO'].forEach((t,k)=>doc.text(t,M+58+k*34,y+23,{align:'center'}));
    doc.setFontSize(9);doc.setFont('helvetica','bold');doc.text(e?'Nº DE ENTREGA:':'Nº DE RECEPCIÓN:',350,y+11,{align:'right'});doc.rect(354,y,70,16);doc.setFont('helvetica','normal');doc.text(String(v.numero||''),389,y+11,{align:'center'});
    doc.setFont('helvetica','bold');doc.text('OT:',470,y+11,{align:'right'});doc.rect(474,y,W-M-474,16);doc.setFont('helvetica','normal');doc.text(String(v.ot||''),(474+W-M)/2,y+11,{align:'center'});
    y+=36;const linea=(lab,val)=>{doc.setFont('helvetica','bold');doc.text(lab,M,y);const x=M+doc.getTextWidth(lab)+6;doc.setFont('helvetica','normal');doc.text(String(val||''),x,y-1);doc.setLineDashPattern([1,1.5],0);doc.line(x,y+2,W-M,y+2);doc.setLineDashPattern([],0);y+=16};
    linea('PROYECTO:',v.proyecto);linea(e?'RECIBIDO POR:':'ENTREGADO POR:',v.persona);
    const cols=[[M,34,'ÍTEM'],[M+34,40,'CANT.'],[M+74,100,'CÓDIGO'],[M+174,220,'DETALLE (LUGAR - UBI.)'],[M+394,W-M-(M+394),'OBSERVACIÓN']];
    const nf=largo?Math.max(items.length,7):7,rh=largo?Math.min(16,(H-300)/nf):15;
    doc.setFillColor(240,234,230);doc.rect(M,y,W-2*M,15,'F');doc.rect(M,y,W-2*M,15);doc.setFont('helvetica','bold');doc.setFontSize(7.5);cols.forEach(c=>{doc.text(c[2],c[0]+c[1]/2,y+10,{align:'center'});doc.line(c[0],y,c[0],y+15+rh*nf)});doc.line(W-M,y,W-M,y+15+rh*nf);
    y+=15;doc.setFont('helvetica','normal');doc.setFontSize(8);
    for(let k=0;k<nf;k++){const i=items[k];doc.line(M,y+rh,W-M,y+rh);if(i){const fit=(t,w)=>doc.splitTextToSize(String(t||''),w-6)[0]||'';doc.text(String(k+1),cols[0][0]+17,y+rh-4,{align:'center'});doc.text(String(i.cant||''),cols[1][0]+20,y+rh-4,{align:'center'});doc.text(fit(i.codigo,100),cols[2][0]+4,y+rh-4);doc.text(fit(i.detalle,220),cols[3][0]+4,y+rh-4);doc.text(fit(obsDe(i),cols[4][1]),cols[4][0]+4,y+rh-4)}y+=rh}
    y+=16;doc.setFontSize(9);doc.setFont('helvetica','bold');doc.text('DIAGNÓSTICO:',M,y);doc.setFont('helvetica','normal');const dl=doc.splitTextToSize(String(v.diagnostico||''),W-2*M-80).slice(0,2);doc.text(dl,M+78,y-1);doc.setLineDashPattern([1,1.5],0);doc.line(M+76,y+2,W-M,y+2);doc.line(M,y+16,W-M,y+16);doc.setLineDashPattern([],0);
    const fy=y0+H-34;[[M+20,'RECIBIDO POR'],[W/2+30,'ENTREGADO POR']].forEach(([x,t])=>{doc.line(x,fy,x+210,fy);doc.setFont('helvetica','bold');doc.setFontSize(8);doc.text(t,x+105,fy+10,{align:'center'});doc.setFont('helvetica','normal');doc.setFontSize(6.5);doc.text('Firma',x+105,fy+17,{align:'center'});doc.setFontSize(8);doc.text('Nombre: ..............................................',x,fy+28)});
  };
  if(!largo){draw(0,396);doc.setLineDashPattern([4,3],0);doc.setDrawColor(150);doc.line(10,396,W-10,396);doc.setDrawColor(0);doc.setLineDashPattern([],0);draw(396,396)}
  else{draw(0,792);doc.addPage();draw(0,792)}
  return doc.output('blob');
}
function guardarArchivo(nombre,data){
  const u=URL.createObjectURL(data);const a=document.createElement('a');a.href=u;a.download=nombre;a.target='_blank';document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),60000);toast('Descargando '+nombre);
}

function pedidoPDF(){
  const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'pt',format:'letter'});const M=40,W=612;let y=40;
  doc.addImage(LOGO,'JPEG',M,y,110,42);doc.setFont('helvetica','bold');doc.setFontSize(16);doc.setTextColor(84,37,29);doc.text('PEDIDO DE PIEZAS',W-M,y+18,{align:'right'});
  doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(90);doc.text('Taller reparación CBBA · '+fFecha(today()),W-M,y+32,{align:'right'});doc.setTextColor(0);y+=70;
  const L=lineasPedido().filter(l=>l.pedir>0);const cols=[[M,28,'No'],[M+28,92,'NP'],[M+120,300,'DESCRIPCIÓN'],[M+420,62,'MARCA'],[M+482,W-M-(M+482),'CANT.']];
  const head=()=>{doc.setFillColor(240,234,230);doc.rect(M,y,W-2*M,18,'F');doc.setFont('helvetica','bold');doc.setFontSize(8.5);cols.forEach(c=>doc.text(c[2],c[0]+4,y+12));y+=18;doc.setFont('helvetica','normal')};
  head();let tot=0;
  L.forEach((l,i)=>{const lines=doc.splitTextToSize(l.desc,cols[2][1]-8).slice(0,3);const ids=l.det.map(x=>x.id).filter(Boolean);const det=doc.splitTextToSize('Para: '+l.para.replace(/×/g,'x')+(l.familia?' · Familia '+l.familia:'')+(ids.length?' · Luminarias: '+ids.join(', '):''),cols[2][1]-8).slice(0,3);const h=12*(lines.length+det.length)+6;
    if(y+h>750){doc.addPage();y=40;head()}doc.setFontSize(8.5);doc.text(String(i+1),cols[0][0]+4,y+12);doc.text(l.np||'NP PENDIENTE',cols[1][0]+4,y+12);doc.text(lines,cols[2][0]+4,y+12);
    doc.setTextColor(110);doc.setFontSize(7.5);doc.text(det,cols[2][0]+4,y+12+12*lines.length);doc.setTextColor(0);doc.setFontSize(8.5);
    doc.text(String(l.marca||''),cols[3][0]+4,y+12);doc.text(String(l.pedir),W-M-6,y+12,{align:'right'});doc.line(M,y+h,W-M,y+h);y+=h;tot+=l.pedir});
  if(!L.length)doc.text('No hay piezas que pedir: lo que falta ya está en el almacén.',M,y+14);
  else{doc.setFont('helvetica','bold');doc.text('TOTAL',cols[3][0]+4,y+14);doc.text(String(tot),W-M-6,y+14,{align:'right'})}
  return doc.output('blob');
}

/* ---------- Excel ---------- */
function excel(soloPedido){
  const wb=XLSX.utils.book_new();const add=(n,rows)=>XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows.length?rows:[{'':'(vacío)'}]),n);
  const t=totales();
  const L=lineasPedido();const link=id=>'https://drive.google.com/file/d/'+id+'/view';
  const SIN=[{'Pedido':'No hay piezas faltantes anotadas en los diagnósticos todavía.'}];
  if(!soloPedido){const nec=necesitan();const bajos=stockBajo();
    add('Resumen',[{Dato:'Fecha',Valor:today()},{Dato:'Luminarias en taller',Valor:t.enTaller},{Dato:'Diagnosticadas',Valor:t.diag},{Dato:'Por diagnosticar',Valor:t.porDiag},{Dato:'Piezas faltantes (pedido)',Valor:t.falt},{Dato:'Vales registrados',Valor:vales.length},{Dato:'Piezas con stock bajo',Valor:bajos.length}]);
    add('En taller',Object.entries(t.s).map(([c,n])=>({Codigo:c,Modelo:fam(c),'En taller':n})))}
  add('Pedido',L.length?L.map((l,i)=>({No:i+1,NP:l.np||'NP PENDIENTE',Descripcion:l.desc,Marca:l.marca,Familia:l.familia,'Para modelos':l.para,'Luminarias que la necesitan':l.det.map(x=>x.id+(x.n>1?' ×'+x.n:'')).filter(Boolean).join(', '),'Foto de la pieza':(()=>{const c=l.key.indexOf('cat:')===0?catPor(l.key.slice(4)):null;const fo=c&&String(c.foto||'').split(',').filter(Boolean)[0];return fo?link(fo):''})(),'Hace falta':l.cant,'En almacén':l.alm==null?'':l.alm,'A pedir':l.pedir,Fotos:l.fotos.map(link).join(' ')})):SIN);
  const det=[];L.forEach((l,i)=>l.det.forEach(d=>det.push({No:i+1,NP:l.np||'NP PENDIENTE',Descripcion:l.desc,'ID luminaria':d.id,Modelo:d.modelo,Serie:d.serie,Vale:d.vale,Cant:d.n})));
  if(det.length||soloPedido)add('Pedido detalle',det.length?det:SIN);
  if(!soloPedido)add('Catalogo',catalogo.map(c=>({NP:c.np||'NP PENDIENTE',Descripcion:c.desc,Marca:c.marca,Tipo:c.tipo,Aplica:c.aplica})));
  if(!soloPedido){const nec=necesitan();add('Almacen',catalogo.filter(c=>movimientos.some(m=>m.cat===c.id)||nec[c.id]||c.min!=='').map(c=>({NP:c.np||'NP PENDIENTE',Descripcion:c.desc,Marca:c.marca,Stock:stockDe(c.id),Minimo:c.min,Necesitan:nec[c.id]||0,Estado:esBajo(c)?'BAJO':''})));
    add('Movimientos almacen',movimientos.slice().sort((a,b)=>a.creado-b.creado).map(m=>({Fecha:m.fecha,Movimiento:m.tipo,NP:m.np,Descripcion:m.desc,Cant:m.cant,Referencia:m.ref,Persona:m.persona,Observacion:m.obs})))}
  if(!soloPedido){
    const it=[];for(const v of sortVales(vales))(v.items||[]).forEach((i,k)=>it.push({Tipo:v.tipo==='entrega'?'Entrega':v.tipo==='inicial'?'Inventario inicial':'Recepción',Numero:v.numero,Fecha:v.fecha,OT:v.ot,Proyecto:v.proyecto,Persona:v.persona,Item:k+1,Cant:Number(i.cant),Codigo:i.codigo,Detalle:i.detalle,Observacion:i.obs,Pieza:i.pieza?'Sí':'',Diagnostico:v.diagnostico,'Registrado por':v.registradoPor||''}));
    add('Vales',it);
    add('Diagnosticos',fichas.map(f=>({ID:f.idLum||'',Vale:(vales.find(v=>v.id===f.valeId)||{}).numero||'',Codigo:f.codigo,Serie:f.serie,Fecha:f.fecha,Driver:f.driver,'Estado driver':f.driverEstado,Color:(resInfo(f.resultado)||['','',''])[2],Resultado:f.resultado||'',Filtracion:f.filtracion||'',Tarjeta:f.tarjeta||'',Optica:f.optica||'',Fabricacion:f.fabricacion||'',Anio:f.anio,Estado:f.estado,Fallas:(f.fallas||[]).join(', '),Causa:f.causa||'','Piezas aprovechables':(f.aprov||[]).join(', '),Falla:f.falla,Faltantes:Object.entries(f.faltantes||{}).map(([p,n])=>n+' '+p).join(', '),Observacion:f.obs})));
  }
  const out=XLSX.write(wb,{bookType:'xlsx',type:'array'});
  guardarArchivo((soloPedido?'Pedido_piezas_':'Taller_PRAhA_')+today()+'.xlsx',new Blob([out]));
}

/* ---------- eventos ---------- */
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('button,img[data-big],tr[data-pieza]');if(!b)return;const d=b.dataset;
  if(!USR&&(d.v||d.go||b.id==='xls')){return}
  if(d.v){view=d.v;if(d.v!=='nuevo')draft=draft&&draft.id?null:draft;render();scrollTo(0,0)}
  else if(d.go){view=d.go;render()}
  else if(d.f){filtro=d.f;render()}
  else if(d.open)vDetalle(d.open);
  else if('close' in d){if(CUR)borrarBorrador();closeModal()}
  else if(d.back){borrarBorrador();vDetalle(d.back)}
  else if(d.diag){const [vid,cod]=d.diag.split('|');vFicha({valeId:vid,codigo:cod,faltantes:{}})}
  else if(d.ficha){const f=fichas.find(x=>x.id===d.ficha);if(f)vFicha(f)}
  else if(d.pdf){const v=vales.find(x=>x.id===d.pdf);try{await need('pdf')}catch(e){toast(e.message);return}const nom=`${v.tipo==='entrega'?'Nota_Entrega':'Nota_Recepcion'}_${v.numero}.pdf`;const bl=notaPDF(v);guardarArchivo(nom,bl);aDrive(bl,nom,['Taller '+tallerDe(v),'Folio '+otDe(v),'Documentos'])}
  else if(d.pieza){vPieza(d.pieza)}
  else if(d.delmov){if(!d.ok){d.ok=1;b.textContent='¿Seguro?';return}try{await API('deleteMovimiento',CLAVE,d.delmov);await recargar();const c=movimientos.length;closeModal();render();toast('Movimiento borrado')}catch(e){toast(e.message||e)}}
  else if(b.id==='lleg'){vLlegada('Llegada')}
  else if(b.id==='ajustes'){if(!USR)return;view='ajustes';render();scrollTo(0,0)}
  else if(b.id==='resbtn'){vResumen()}
  else if(d.savemod!==undefined){const tr=b.closest('tr');const c=(d.savemod||tr.querySelector('[data-mc]').value).trim().toUpperCase();if(!c){toast('Escribe el código');return}try{await API('saveModelo',CLAVE,{codigo:c,familia:tr.querySelector('[data-mf]').value.trim(),potencia:tr.querySelector('[data-mp]').value.trim()});await recargar();render();toast('Modelo '+c+' guardado')}catch(e){toast(e.message||e)}}
  else if(d.delmod){if(!d.ok){d.ok=1;b.textContent='¿Seguro?';return}try{await API('deleteModelo',CLAVE,d.delmod);await recargar();render();toast('Modelo borrado')}catch(e){toast(e.message||e)}}
  else if(d.savedrv!==undefined){const tr=b.closest('tr');const n=tr.querySelector('[data-dn]').value.trim();if(!n){toast('Escribe el nombre');return}try{await API('saveDriver',CLAVE,{viejo:d.savedrv||n,nombre:n,potencia:tr.querySelector('[data-dp]').value.trim()});await recargar();render();toast('Driver guardado')}catch(e){toast(e.message||e)}}
  else if(d.deldrv){if(!d.ok){d.ok=1;b.textContent='¿Seguro?';return}try{await API('deleteDriver',CLAVE,d.deldrv);await recargar();render();toast('Driver borrado')}catch(e){toast(e.message||e)}}
  else if(d.quitfam){try{await API('setFamiliaPieza',CLAVE,d.quitfam,'');await recargar();render();toast('Quitada de la familia')}catch(e){toast(e.message||e)}}
  else if(d.renpz){const box=b.closest('.pzr');const desc=box.querySelector('[data-pzd]').value.trim();const np=box.querySelector('[data-pzn]').value.trim();if(!desc){toast('Escribe el nombre de la pieza');return}
    b.disabled=true;try{await API('renombrarPieza',CLAVE,{id:d.renpz,desc,np});await recargar();render();toast('Pieza guardada')}catch(e){b.disabled=false;toast('No se pudo: '+(e.message||e))}}
  else if(d.addfam){const box=b.closest('.card');const c=buscarCat(box.querySelector('[data-pq]').value);try{if(c)await API('setFamiliaPieza',CLAVE,c.id,d.addfam);else{const t=box.querySelector('[data-pq]').value.trim();if(!t){toast('Escribe la pieza');return}await API('saveCatalogo',CLAVE,{desc:t,np:'',marca:'',tipo:'',aplica:d.addfam,familia:d.addfam})}await recargar();render();toast('Pieza agregada a '+d.addfam)}catch(e){toast(e.message||e)}}
  else if(b.id==='inv0'){vLlegada('Inventario inicial')}
  else if(b.id==='almtodo'){almTodo=!almTodo;render()}
  else if(b.id==='pminok'){try{await API('setStockMin',CLAVE,d.cat,$('#pmin').value===''?'':Number($('#pmin').value));await recargar();render();vPieza(d.cat);toast('Mínimo guardado')}catch(e){toast(e.message||e)}}
  else if(b.id==='prealok'){const v=$('#preal').value;if(v===''){toast('Escribe cuántas hay');return}try{const dif=await API('ajustarStock',CLAVE,{cat:d.cat,real:Number(v)});await recargar();render();vPieza(d.cat);toast(dif?'Stock corregido ('+(dif>0?'+':'')+dif+')':'El stock ya estaba bien')}catch(e){toast(e.message||e)}}
  else if(d.edit){const v=vales.find(x=>x.id===d.edit);draft=JSON.parse(JSON.stringify(v));closeModal();view='nuevo';render()}
  else if(d.del){if(!d.ok){d.ok=1;b.textContent='Toca otra vez para borrar';return}const id=d.del;await API('deleteVale',CLAVE,id);await recargar();closeModal();toast('Vale borrado')}
  else if(d.big){openModal(`<img src="${IMG(d.big,1600)}" style="width:100%;border-radius:8px" alt="Foto"><p><a href="https://drive.google.com/file/d/${encodeURIComponent(d.big)}/view" target="_blank">Abrir en Drive</a></p><div class="btns"><button data-close>Cerrar</button></div>`)}
  else if(d.tipo){syncDraft();draft.tipo=d.tipo;draft.numero=nextNum(d.tipo);render()}
  else if(d.fotra!==undefined){syncDraft();let t=(prompt('¿Qué le falta? (por ejemplo: sin tarjeta)')||'').trim();if(!t)return;if(!/^sin\s/i.test(t))t='sin '+t;const it=draft.items[+d.fotra];if(it){it.faltas=it.faltas||[];const x=it.faltas.find(y=>y.t.toLowerCase()===t.toLowerCase());if(x)x.n++;else it.faltas.push({t,n:1})}render()}
  else if(d.fadd){syncDraft();const [k,t]=d.fadd.split('|');const it=draft.items[+k];if(it){it.faltas=it.faltas||[];const x=it.faltas.find(y=>y.t===t);if(x)x.n++;else it.faltas.push({t,n:1})}render()}
  else if(d.fmas||d.fmn){syncDraft();const [k,j]=(d.fmas||d.fmn).split('|');const it=draft.items[+k];const x=it&&it.faltas[+j];if(x){x.n+=d.fmas?1:-1;if(x.n<=0)it.faltas.splice(+j,1)}render()}
  else if(b.id==='addi'){syncDraft();draft.items.push({cant:1,codigo:'',detalle:'',obs:''});render()}
  else if(d.rmi!==undefined){syncDraft();draft.items.splice(+d.rmi,1);if(!draft.items.length)draft.items.push({cant:1,codigo:''});render()}
  else if(b.id==='cancel'){borrarBorrador();draft=null;delete PEND.vale;view='vales';render()}
  else if(b.id==='pdfp'&&lineasPedido().length&&!lineasPedido().some(l=>l.pedir>0)){toast('No hay nada que pedir: todo lo que falta ya está en el almacén.')}
  else if((b.id==='xlsp'||b.id==='pdfp')&&!lineasPedido().length){toast('No hay pedido: todavía no hay piezas faltantes anotadas en los diagnósticos.')}
  else if(b.id==='xls'||b.id==='xlsp'){try{await need('xlsx')}catch(e){toast(e.message);return}excel(b.id==='xlsp')}
  else if(d.anio){repAnio=d.anio;render()}
  else if(b.id==='xlsr'){try{await need('xlsx')}catch(e){toast(e.message);return}excelReporte()}
  else if(b.id==='pdfr'){try{await need('pdf')}catch(e){toast(e.message);return}guardarArchivo('Falla_drivers_'+repAnio+'.pdf',reportePDF())}
  else if(b.id==='pdfp'){try{await need('pdf')}catch(e){toast(e.message);return}const nom='Pedido_piezas_'+today()+'.pdf',bl=pedidoPDF();guardarArchivo(nom,bl);aDrive(bl,nom,['Pedidos'])}
});
$('#modal').addEventListener('click',e=>{if(e.target.id==='modal'){if(CUR)borrarBorrador();closeModal()}});
document.addEventListener('input',e=>{if(e.target.id==='almq'){almBus=e.target.value;const p=e.target.selectionStart;render();const q=$('#almq');q.focus();q.setSelectionRange(p,p);return}if(e.target.id==='q'){buscar=e.target.value;const p=e.target.selectionStart;render();const q=$('#q');q.focus();q.setSelectionRange(p,p)}});
function syncDraft(){const f=$('#fv');if(!f||!draft)return;const fd=new FormData(f);for(const k of ['fecha','numero','ot','taller','proyecto','persona','diagnostico'])draft[k]=String(fd.get(k)||'').trim();
  draft.items=[...document.querySelectorAll('#its .item')].map(el=>{const o={faltas:((draft.items||[])[+el.dataset.i]||{}).faltas||[]};el.querySelectorAll('[data-k]').forEach(i=>o[i.dataset.k]=i.type==='checkbox'?i.checked:i.value.trim());o.codigo=(o.codigo||'').toUpperCase();o.cant=Number(o.cant)||0;return o})}
document.addEventListener('submit',async e=>{if(e.target.id!=='fv')return;e.preventDefault();syncDraft();
  const d=draft;d.items=d.items.filter(i=>i.codigo||i.detalle);if(!d.items.length){toast('Agrega al menos un ítem');return}
  if(d.tipo==='recepcion'){const nuevos=[...new Set(d.items.filter(i=>!i.pieza&&i.codigo).map(i=>i.codigo))].filter(c=>!modeloDe(c));if(nuevos.length){pedirFamilias(nuevos);return}}
  const btn=e.target.querySelector('[type=submit]');btn.disabled=true;btn.textContent='Guardando…';
  try{const ot=otDe(d);const nu=await subirPend('vale',ot+'_recepcion',[ 'Taller '+tallerDe(d),'Folio '+ot,'Recepción']);d.fotos=(d.fotos||[]).concat(nu);
    const id=await API('saveVale',CLAVE,d);await borrarBorrador();await recargar();draft=null;view='vales';filtro='todos';render();vDetalle(id);toast('Vale guardado')}
  catch(err){btn.disabled=false;btn.textContent='Guardar vale';toast('No se pudo guardar: '+(err.message||err))}});

function familias(){return [...new Set(modelos.map(m=>m.familia).filter(Boolean))].sort()}
function pedirFamilias(cods){
  openModal(`<h2>Modelo nuevo</h2><p class="mut">Estos códigos no están en la lista. Dime a qué familia pertenecen (las familias comparten piezas: Omega, pernos, tapa…).</p>
  <form id="fmod">${cods.map((c,k)=>`<div class="card"><b>${esc(c)}</b><div class="row"><div><label>Familia</label><input name="f${k}" list="dlfam" placeholder="Ej.: Iron 2" required></div><div><label>Potencia (W)</label><input name="p${k}" inputmode="numeric" value="${esc((c.match(/(\d+)\s*$/)||['',''])[1])}"></div></div></div>`).join('')}
  <datalist id="dlfam">${familias().map(f=>`<option value="${esc(f)}">`).join('')}</datalist>
  <div class="btns"><button class="p" type="submit">Guardar y seguir</button><button type="button" data-close>Cancelar</button></div></form>`);
  $('#fmod').onsubmit=async ev=>{ev.preventDefault();const fd=new FormData(ev.target);const b=ev.target.querySelector('[type=submit]');b.disabled=true;b.textContent='Guardando…';
    try{for(let k=0;k<cods.length;k++)await API('saveModelo',CLAVE,{codigo:cods[k],familia:String(fd.get('f'+k)||'').trim(),potencia:String(fd.get('p'+k)||'').trim()});
      const r=await API('getData',CLAVE);modelos=r.modelos||modelos;catalogo=r.catalogo||catalogo;closeModal();const f=$('#fv');if(f)f.requestSubmit()}
    catch(e){b.disabled=false;b.textContent='Guardar y seguir';toast('No se pudo: '+(e.message||e))}}}

/* ---------- ajustes (solo administrador) ---------- */
function piezasFamHTML(adm){const fams=familias();
  const fila=c=>{const fo=String(c.foto||'').split(',').filter(Boolean)[0];return `<div class="pzr" style="display:grid;grid-template-columns:64px minmax(0,1fr);gap:8px;padding:8px 0;border-top:1px solid var(--line)">
    <div>${fo?`<img src="${IMG(fo)}" alt="Foto de la pieza" data-big="${esc(fo)}" style="width:64px;height:64px;object-fit:cover;border-radius:8px">`:'<div class="mut" style="width:64px;height:64px;border:1px dashed var(--line);border-radius:8px;display:grid;place-items:center;font-size:12px;text-align:center">sin foto</div>'}
    <label class="sm" style="display:block;margin-top:4px;font-size:12px;text-align:center;cursor:pointer;text-decoration:underline">${fo?'Cambiar':'Poner'} foto<input type="file" accept="image/*" capture="environment" data-pzfoto="${esc(c.id)}" hidden></label></div>
    <div><input data-pzd value="${esc(c.desc||'')}" placeholder="Nombre de la pieza"><div class="srow" style="margin-top:4px"><input data-pzn value="${esc(c.np||'')}" placeholder="NP pendiente" autocapitalize="characters"><button class="sm p" data-renpz="${esc(c.id)}">Guardar</button>${adm?` <button class="sm" data-quitfam="${esc(c.id)}">Quitar</button>`:''}</div></div></div>`};
  return `<h3>Piezas por familia</h3><p class="mut" style="margin-top:-6px">Con la foto, el ingeniero reconoce la pieza y le pone su nombre y su NP. ${adm?'Tú sigues eligiéndola igual en el diagnóstico.':''}</p>
  ${fams.map(fm=>`<div class="card"><b>${esc(fm)}</b> <span class="mut">· ${esc(modelos.filter(m=>m.familia===fm).map(m=>m.codigo).join(', '))}</span>
    <div style="margin-top:6px">${catalogo.filter(c=>c.familia===fm).map(fila).join('')||'<p class="mut">Sin piezas todavía.</p>'}</div>
    ${adm?`<div class="srow" style="margin-top:6px"><input data-pq list="dlcat3" placeholder="Pieza del catálogo o una nueva"><button class="sm p" data-addfam="${esc(fm)}">Agregar</button></div>`:''}</div>`).join('')||'<p class="mut">Todavía no hay familias. Ponlas en la tabla de modelos.</p>'}`}
function vAjustes(){
  if(USR&&USR.rol==='ingeniero')return `<h2>Piezas</h2><p class="mut">Mira la foto de cada pieza y ponle su nombre correcto y su NP. Así Edson las elige con ese nombre y el pedido sale con el NP.</p>${piezasFamHTML(false)}`;
  if(!USR||USR.rol!=='admin')return '<p class="mut">Solo el administrador.</p>';
  const fams=familias();const ms=modelos.slice().sort((a,b)=>(a.familia||'zz').localeCompare(b.familia||'zz')||a.codigo.localeCompare(b.codigo));
  return `<h2>Ajustes</h2><p class="mut">Listas que usa la app. Los cambios se guardan en tu hoja de Google.</p>
  <datalist id="dlfam">${fams.map(f=>`<option value="${esc(f)}">`).join('')}</datalist><datalist id="dlcat3">${catalogo.map(c=>`<option value="${esc((c.np||'NP pendiente')+' · '+c.desc)}">`).join('')}</datalist>
  <h3>Modelos y familias</h3><p class="mut" style="margin-top:-6px">Los modelos de una misma familia comparten piezas (Omega, pernos, tapa…). En el diagnóstico solo salen las piezas de su familia.</p>
  <div class="card scroll"><table><thead><tr><th>Código</th><th>Familia</th><th class="n">W</th><th></th></tr></thead><tbody>
  ${ms.map(m=>`<tr><td><b>${esc(m.codigo)}</b></td><td><input data-mf list="dlfam" value="${esc(m.familia)}" placeholder="Sin familia"></td><td><input data-mp inputmode="numeric" value="${esc(m.potencia)}" style="width:64px"></td><td style="white-space:nowrap"><button class="sm p" data-savemod="${esc(m.codigo)}">Guardar</button> <button class="sm d" data-delmod="${esc(m.codigo)}">✕</button></td></tr>`).join('')}
  <tr><td><input data-mc placeholder="Nuevo código" autocapitalize="characters"></td><td><input data-mf list="dlfam" placeholder="Familia"></td><td><input data-mp inputmode="numeric" style="width:64px"></td><td><button class="sm p" data-savemod="">Agregar</button></td></tr></tbody></table></div>
  <h3>Drivers</h3><p class="mut" style="margin-top:-6px">Pon la potencia para que salgan primero en las luminarias de esa potencia. Los que se escriben con "Otro" se agregan solos aquí.</p>
  <div class="card scroll"><table><thead><tr><th>Driver</th><th class="n">W</th><th></th></tr></thead><tbody>
  ${drivers.map(dv=>`<tr><td><input data-dn value="${esc(dv.nombre)}"></td><td><input data-dp inputmode="numeric" value="${esc(dv.potencia)}" style="width:64px"></td><td style="white-space:nowrap"><button class="sm p" data-savedrv="${esc(dv.nombre)}">Guardar</button> <button class="sm d" data-deldrv="${esc(dv.nombre)}">✕</button></td></tr>`).join('')}
  <tr><td><input data-dn placeholder="Nuevo driver"></td><td><input data-dp inputmode="numeric" style="width:64px"></td><td><button class="sm p" data-savedrv="">Agregar</button></td></tr></tbody></table></div>
  ${piezasFamHTML(true)}`;
}
/* ---------- resumen en PDF por fechas ---------- */
function vResumen(){const h=today();const ini=h.slice(0,8)+'01';
  openModal(`<h2>Resumen en PDF</h2><p class="mut">Elige las fechas. Sale un PDF para mandar por WhatsApp.</p><div class="row"><div><label>Desde</label><input type="date" id="rd" value="${ini}"></div><div><label>Hasta</label><input type="date" id="rh" value="${h}"></div></div>
  <div class="btns"><button class="p" id="resok">Hacer el PDF</button><button data-close>Cancelar</button></div>`);
  $('#resok').onclick=async()=>{try{await need('pdf')}catch(e){toast(e.message);return}const d=$('#rd').value,hh=$('#rh').value;const bl=resumenPDF(d,hh);const nom='Resumen_taller_'+d+'_a_'+hh+'.pdf';
    const file=new File([bl],nom,{type:'application/pdf'});if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:'Resumen del taller'});closeModal();return}catch(e){}}guardarArchivo(nom,bl);closeModal()}}
function resumenPDF(d,h){
  const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'pt',format:'letter'});const M=40,W=612;let y=40;const en=x=>x&&x>=d&&x<=h;
  doc.addImage(LOGO,'JPEG',M,y,110,42);doc.setFont('helvetica','bold');doc.setFontSize(16);doc.setTextColor(84,37,29);doc.text('RESUMEN DEL TALLER',W-M,y+18,{align:'right'});
  doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(90);doc.text('Taller reparación CBBA · del '+fFecha(d)+' al '+fFecha(h),W-M,y+32,{align:'right'});doc.setTextColor(0);y+=70;
  const tit=t=>{if(y>700){doc.addPage();y=40}doc.setFont('helvetica','bold');doc.setFontSize(11);doc.setTextColor(84,37,29);doc.text(t,M,y);doc.setTextColor(0);y+=6;doc.line(M,y,W-M,y);y+=14;doc.setFont('helvetica','normal');doc.setFontSize(9.5)};
  const lin=(a,b)=>{if(y>750){doc.addPage();y=40}doc.text(String(a),M+6,y);doc.text(String(b),W-M,y,{align:'right'});y+=14};
  const recs=vales.filter(v=>v.tipo==='recepcion'&&en(v.fecha));const pm={};recs.forEach(v=>lumItems(v).forEach(i=>pm[i.codigo]=(pm[i.codigo]||0)+Number(i.cant)));
  tit('Recepciones: '+recs.length+' vales, '+Object.values(pm).reduce((a,b)=>a+b,0)+' luminarias');Object.entries(pm).sort().forEach(([c,n])=>lin(c+'  ('+fam(c)+')',n));
  const dg=fichas.filter(f=>!esPend(f)&&en(f.fecha));const pr={};dg.forEach(f=>{const r=f.resultado||'Sin resultado';pr[r]=(pr[r]||0)+1});
  y+=6;tit('Diagnosticadas: '+dg.length);Object.entries(pr).forEach(([r,n])=>lin(r,n));
  const rep=fichas.filter(f=>en(f.fechaRep));y+=6;tit('Reparadas: '+rep.length);const prm={};rep.forEach(f=>prm[f.codigo]=(prm[f.codigo]||0)+1);Object.entries(prm).sort().forEach(([c,n])=>lin(c,n));
  const ents=vales.filter(v=>v.tipo==='entrega'&&en(v.fecha));const pd={};ents.forEach(v=>{const k=v.destino||'Sin destino';pd[k]=(pd[k]||0)+lumItems(v).reduce((a,i)=>a+Number(i.cant),0)});
  y+=6;tit('Entregadas: '+Object.values(pd).reduce((a,b)=>a+b,0)+' luminarias en '+ents.length+' notas');Object.entries(pd).forEach(([k,n])=>lin('A '+k,n));
  { const cerr=fichas.filter(f=>esFuera(f)&&en(fEnt(f)));const rp=cerr.filter(f=>f.estado==='Entregada');const sr=cerr.filter(f=>f.estado!=='Entregada');
    const prom=cerr.length?Math.round(cerr.reduce((a,f)=>a+(diasEnTaller(f)||0),0)/cerr.length):null;
    const vueltas=fichas.filter(f=>en(fRec(f))&&vuelta(f));const volvieron=new Set(fichas.map(vuelta).filter(Boolean).map(v=>v.prev.id));const prim=rp.filter(f=>!volvieron.has(f.id));
    const pc=x=>cerr.length?Math.round(100*x/cerr.length)+' %':'—';
    y+=6;tit('Números del periodo');lin('Días promedio en taller (de las entregadas)',prom==null?'—':prom+' días');lin('Reparadas',rp.length+' ('+pc(rp.length)+')');lin('Reparadas a la primera (no volvieron)',prim.length+(rp.length?' ('+Math.round(100*prim.length/rp.length)+' %)':''));
    lin('Sin reparación',sr.length+' ('+pc(sr.length)+')');lin('Volvieron en menos de 3 meses',vueltas.length+(vueltas.length?': '+vueltas.map(f=>f.idLum).slice(0,6).join(', '):''));
    const pz={};fichas.filter(f=>en(f.fecha)).forEach(f=>Object.entries(f.faltantes||{}).forEach(([k,n])=>{const c=k.indexOf('cat:')===0?catPor(k.slice(4)):null;const nm=c?c.desc:k;pz[nm]=(pz[nm]||0)+(Number(n)||0)}));
    const top=Object.entries(pz).sort((a,b)=>b[1]-a[1]).slice(0,5);if(top.length){y+=4;doc.setFont('helvetica','bold');doc.text('Piezas más pedidas',M+6,y);y+=14;doc.setFont('helvetica','normal');top.forEach(([k,n])=>lin('   '+k,n))}
    const esp=[];fichas.filter(f=>f.fecha).forEach(f=>Object.keys(f.faltantes||{}).filter(k=>k.indexOf('cat:')===0).forEach(k=>{const id=k.slice(4);const ll=movimientos.filter(m=>m.cat===id&&m.tipo==='Llegada'&&m.fecha>=f.fecha).sort((a,b)=>a.fecha.localeCompare(b.fecha))[0];if(ll&&en(ll.fecha))esp.push(difDias(f.fecha,ll.fecha))}));
    lin('Días que tardan en llegar las piezas (promedio)',esp.length?Math.round(esp.reduce((a,b)=>a+b,0)/esp.length)+' días':'—'); }
  const t=totales();y+=6;tit('Cómo está el taller hoy ('+fFecha(today())+')');lin('En taller',t.enTaller);lin('Falta registrar o diagnosticar',fichas.filter(f=>esPend(f)).length);lin('Diagnosticadas o en reparación',fichas.filter(enDiag).length);lin('Listas para entregar',t.listas);
  const L=lineasPedido();lin('Piezas a pedir',L.reduce((a,l)=>a+l.pedir,0));lin('Piezas con stock bajo',stockBajo().length);
  return doc.output('blob');
}

/* ---------- entregas por OT ---------- */
let entOT='';
function otsListas(){const m={};for(const f of fichas){const v=vales.find(x=>x.id===f.valeId);if(!v)continue;const ot=otDe(v);const g=m[ot]||(m[ot]={ot,tot:0,ent:0,listas:0,sin:0});g.tot++;if(esFuera(f))g.ent++;else if(esLista(f))g.listas++;else if(f.estado==='Sin reparación')g.sin++}
  return Object.values(m).sort((a,b)=>a.ot.localeCompare(b.ot))}
function unidadesOT(ot){return fichas.filter(f=>{const v=vales.find(x=>x.id===f.valeId);return v&&otDe(v)===ot})}
function vEntregaNueva(){
  const d=draft;const ots=otsListas().filter(g=>g.listas||g.sin);if(entOT&&!ots.some(g=>g.ot===entOT))entOT='';if(!entOT&&ots.length)entOT=ots[0].ot;
  const us=entOT?unidadesOT(entOT).filter(f=>!esFuera(f)&&(esLista(f)||f.estado==='Sin reparación')).sort((a,b)=>String(a.idLum).localeCompare(String(b.idLum))):[];
  const g=otsListas().find(x=>x.ot===entOT);
  return `<h2>Nueva entrega</h2><div class="seg"><button data-tipo="recepcion">Nota de recepción</button><button data-tipo="entrega" class="on">Nota de entrega</button></div>
  ${ots.length?`<form id="fe" class="card"><div class="row"><div><label>Fecha</label><input type="date" name="fecha" value="${esc(d.fecha||today())}"></div><div><label>N° de entrega</label><input name="numero" value="${esc(nextNum('entrega'))}" placeholder="automático"></div></div>
  <div class="row"><div><label>Destino</label><select name="destino">${['Almacén','Cliente','Alcaldía'].map(x=>`<option>${x}</option>`).join('')}</select></div><div><label>Quién recibe</label><input name="persona" placeholder="Nombre"></div></div>
  <label>Proyecto</label><input name="proyecto" value="Cochabamba">
  <label>OT</label><select id="entot">${ots.map(o=>`<option value="${esc(o.ot)}" ${o.ot===entOT?'selected':''}>OT ${esc(o.ot)} · ${o.listas} listas${o.sin?' · '+o.sin+' sin reparar':''} · ${o.ent} de ${o.tot} entregadas</option>`).join('')}</select>
  ${g?`<p class="mut">OT ${esc(entOT)}: ${g.ent} de ${g.tot} ya entregadas.</p>`:''}
  <h3>Luminarias a entregar</h3><div class="mut" style="margin-bottom:6px">Marcadas las que están listas. Las que no tienen arreglo salen sin marcar: márcalas si también se devuelven.</div>
  <div id="entl">${us.map(f=>`<label class="chk" style="display:flex"><input type="checkbox" name="u" value="${esc(f.id)}" ${esLista(f)?'checked':''}> <b>${esc(f.idLum)}</b>&nbsp;· ${esc(f.codigo)} · ${esc(f.serie||'s/serie')} · <span style="color:${estCol(f)}">${esc(estTxt(f))}</span></label>`).join('')}</div>
  <div id="entres" class="mut" style="margin-top:8px"></div>
  <label>Observación</label><textarea name="diagnostico"></textarea>
  <div class="btns"><button class="p" type="submit">Guardar entrega</button></div></form>`:'<p class="mut">No hay luminarias listas para entregar. Cuando marques una como <b>Reparada (lista para entregar)</b> en su diagnóstico, aparece aquí.</p>'}`;
}
function resumenEntrega(){const box=$('#entres');if(!box)return;const m={};document.querySelectorAll('#entl input:checked').forEach(i=>{const f=fichas.find(x=>x.id===i.value);if(f)m[f.codigo]=(m[f.codigo]||0)+1});const t=Object.values(m).reduce((a,b)=>a+b,0);const sinF=[...document.querySelectorAll('#entl input:checked')].map(i=>fichas.find(x=>x.id===i.value)).filter(f=>f&&esLista(f)&&!(f.fotosDesp||[]).length).map(f=>f.idLum);box.innerHTML=t?`Van <b>${t}</b>: `+Object.entries(m).map(([c,n])=>esc(c)+' ×'+n).join(', ')+(sinF.length?`<div class="mut" style="margin-top:4px">Sin foto encendida: ${esc(sinF.join(', '))}. Puedes entregarlas igual.</div>`:''):'No hay ninguna marcada.'}
document.addEventListener('change',e=>{if(e.target.id==='entot'){entOT=e.target.value;render();resumenEntrega()}else if(e.target.closest&&e.target.closest('#entl'))resumenEntrega()});
document.addEventListener('submit',async e=>{if(e.target.id!=='fe')return;e.preventDefault();const fd=new FormData(e.target);const us=fd.getAll('u');if(!us.length){toast('Marca al menos una luminaria');return}
  const b=e.target.querySelector('[type=submit]');b.disabled=true;b.textContent='Guardando…';
  try{const id=await API('saveEntrega',CLAVE,{fecha:fd.get('fecha'),numero:String(fd.get('numero')||'').trim(),destino:fd.get('destino'),persona:String(fd.get('persona')||'').trim(),proyecto:String(fd.get('proyecto')||'').trim(),diagnostico:String(fd.get('diagnostico')||'').trim(),ot:entOT,unidades:us});
    await recargar();draft=null;view='vales';filtro='todos';render();vDetalle(id);toast('Entrega guardada. Imprime la nota.')}
  catch(err){b.disabled=false;b.textContent='Guardar entrega';toast('No se pudo guardar: '+(err.message||err))}});

/* ---------- arranque ---------- */
async function recargar(){const r=await API('getData',CLAVE);if(r.error)throw new Error(r.error);USR=r.usuario;vales=r.vales;fichas=r.fichas;catalogo=r.catalogo||[];movimientos=r.movimientos||[];modelos=r.modelos||[];drivers=r.drivers||[];loaded={v:true,f:true};aplicarRol()}
function aplicarRol(){const ing=USR&&USR.rol==='ingeniero';document.body.classList.toggle('ing',ing);document.body.classList.toggle('noadm',!USR||USR.rol!=='admin');document.body.classList.toggle('ayu',!!USR&&USR.rol==='ayudante');$('#quien').textContent=USR?USR.nombre+' · '+USR.rol+' · versión 16':''}
function login(msg){document.body.classList.add('out');$('#view').innerHTML=`<h2>Entrar</h2><form id="fl" class="card"><p class="mut">${esc(msg||'Escribe la clave que te dio el administrador. Solo se pide una vez en este celular.')}</p><label>Clave</label><input name="k" autocomplete="off" required><div class="btns"><button class="p">Entrar</button></div></form>`;
  $('#fl').onsubmit=async e=>{e.preventDefault();CLAVE=new FormData(e.target).get('k').trim();await iniciar()}}
async function iniciar(){document.body.classList.add('out');$('#sub').textContent='Cargando datos…';$('#view').innerHTML='<p class="mut">Cargando datos… (puede tardar unos segundos)</p>';
  try{await recargar();try{localStorage.setItem('tallerClave',CLAVE)}catch(e){}document.body.classList.remove('out');render();recuperarBorrador().catch(()=>{})}
  catch(e){const m=(e&&e.message)||String(e);
    if(/clave no v[aá]lida/i.test(m)){try{localStorage.removeItem('tallerClave')}catch(x){}login(m);return}
    $('#view').innerHTML=`<div class="status"><b>No se pudieron cargar los datos.</b><br>${esc(m)}</div><p class="mut">Tu clave sigue guardada, no hace falta escribirla de nuevo.</p><div class="btns"><button class="p" id="reint">Reintentar</button><button id="otraclave">Entrar con otra clave</button></div>`}}
document.addEventListener('click',e=>{if(e.target.id==='reint')iniciar();else if(e.target.id==='otraclave'){try{localStorage.removeItem('tallerClave')}catch(x){}CLAVE='';login()}});
document.addEventListener('click',e=>{if(e.target.id==='salir'){try{localStorage.removeItem('tallerClave')}catch(x){}CLAVE='';USR=null;vales=[];fichas=[];catalogo=[];movimientos=[];loaded={v:false,f:false};borrarBorrador();closeModal();$('#sub').textContent='';$('#quien').textContent='';login()}});
function arrancar(k){CLAVE=(k||'').trim();if(!CLAVE){try{CLAVE=localStorage.getItem('tallerClave')||''}catch(e){}}try{if(CLAVE)iniciar();else login()}catch(e){login('Error al iniciar: '+(e.message||e))}}
if(EN_GOOGLE){try{google.script.url.getLocation(function(loc){arrancar(loc&&loc.parameter&&loc.parameter.k)})}catch(e){arrancar('')}}
else{const k=new URLSearchParams(location.search).get('k');if(k){try{history.replaceState(null,'',location.pathname)}catch(e){}}
  if(!window.SERVIDOR||/PEGA/.test(window.SERVIDOR))$('#view').innerHTML='<div class="status"><b>Falta configurar el servidor.</b><br>Abre el archivo config.js y pega el enlace de tu app de Google (el que termina en /exec).</div>';else arrancar(k)}

}
