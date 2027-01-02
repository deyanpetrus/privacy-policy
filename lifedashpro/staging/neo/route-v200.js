/* Route planner: same calculation as the app, saved in the same place, sent to the phone with a QR code. */
(()=>{
'use strict';
const N=window.LDPNeo,P=window.LDPNeoPages,G=window.LDPNeoGeo,{E,ico,add,btn,t,fmt,B}=N,{chip,hm,kmText}=G;
const content=document.getElementById('content');let R=null,host=null,M=null,run=0;
const fresh=()=>({owner:window.LifeDashDashboardBridge.identity(),tab:'plan',pts:[null,null],mode:'auto',opt:{preference:'fastest',avoidTolls:false,avoidHighways:false,avoidFerries:false,roundTrip:false},routes:[],pick:0,optimized:false,busy:false,err:'',along:'',spots:[],borders:[],at:null});
const mine=()=>{if(!R||R.owner!==window.LifeDashDashboardBridge.identity())R=fresh();return R};
const full=()=>R.pts.length>1&&R.pts.every(Boolean);
const min=m=>{m=Math.round(m);return m<60?m+' min':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min'};
const route=()=>R.routes[R.pick];
const COL=['#4f8dff','#9a6bff','#27c0a0','#ff9a3c'];
const name=()=>R.pts[0].label.split(',')[0]+' → '+R.pts.at(-1).label.split(',')[0];
function clear(){R.routes=[];R.pick=0;R.optimized=false;R.spots=[];R.borders=[];R.along='';R.err=''}
async function calc(optimize){
 if(!full()){R.err=t('pickAll');return draw()}const id=++run;clear();R.busy=true;draw();
 try{const e=await G.engine(),o={...R.opt},pts=R.pts.slice(),r=optimize?await e.optimized(pts,R.mode,o):await e.route(pts,R.mode,o);if(id!==run)return;
  R.routes=[r];R.optimized=!!optimize;
  if(optimize&&r.optimizedOrder?.length===pts.length){R.pts=r.optimizedOrder.map(i=>pts[i])}
  R.busy=false;try{R.borders=e.routeBorders(r.coords).filter(b=>b.countryA!==b.countryB)}catch(_){}draw();
  if(!optimize&&R.mode==='auto'&&!o.roundTrip)e.alternatives(pts,R.mode,o,r).then(a=>{if(id===run&&a.length){R.routes=[r,...a];draw()}}).catch(()=>{});
 }catch(x){if(id!==run)return;R.busy=false;R.err=t('noRoute');console.warn('route',x);draw()}
}
const google=()=>{const c=p=>p.lat.toFixed(6)+','+p.lon.toFixed(6),p=R.pts,w=p.slice(1,-1).slice(0,9);return'https://www.google.com/maps/dir/?api=1&origin='+c(p[0])+'&destination='+c(R.opt.roundTrip?p[0]:p.at(-1))+(w.length||R.opt.roundTrip?'&waypoints='+encodeURIComponent([...w,...(R.opt.roundTrip?[p.at(-1)]:[])].map(c).join('|')):'')+'&travelmode='+({auto:'driving',pedestrian:'walking',bicycle:'bicycling'})[R.mode]};
async function save(){
 const old=B().data('route_planner_saved').find(x=>x.name===name()&&x.mode===R.mode&&JSON.stringify(x.stops)===JSON.stringify(R.pts.slice(1,-1).map(p=>p.label)));
 const item={id:old?.id||String(Date.now()),name:name(),from:R.pts[0].label,to:R.pts.at(-1).label,stops:R.pts.slice(1,-1).map(p=>p.label),mode:R.mode,optimized:R.optimized,createdAt:old?.createdAt||new Date().toISOString(),webPoints:R.pts.map(p=>({lat:p.lat,lon:p.lon}))};
 await B().saveRoute(item);return item;
}
/* ---------- QR ---------- */
const b64=s=>btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
function link(o){const cut=(s,n)=>String(s||'').slice(0,n);let p=o.pts.map(x=>[+x.lat.toFixed(5),+x.lon.toFixed(5),cut(x.label,44)]),d={l:window.LDPNeoText.code(),n:cut(o.name,60),m:o.mode,p};if(o.journey)d.j=o.journey;if(o.saved)d.s=1;if(o.round)d.r=1;
 let u=b64(JSON.stringify(d));if(u.length>1100){d.p=p.map((x,i)=>[x[0],x[1],i===0||i===p.length-1?cut(x[2],24):'']);u=b64(JSON.stringify(d))}
 return new URL('./neo/route.html',document.baseURI).href+'#'+u}
let qrLib=null;const qr=()=>window.LDPNeoQr?Promise.resolve():(qrLib||=new Promise((ok,no)=>{const s=document.createElement('script');s.src='./neo/qr-v200.js?'+(document.querySelector('script[src*="route-v200"]')?.src||'').split('?')[1];s.onload=ok;s.onerror=()=>{qrLib=null;no(Error('qr'))};document.head.append(s)}));
async function send(o,msg){
 const d=E('dialog','dialog small neo-qr'),url=link(o),pic=E('div','neo-qrpic'),x=btn('icon-btn',()=>d.close(),t('closeW'));x.textContent='×';
 const copy=btn('secondary',async()=>{try{await navigator.clipboard.writeText(url);copy.textContent=t('copied')}catch(_){prompt(t('copyLink'),url)}});copy.textContent=t('copyLink');
 const share=navigator.share?btn('primary',()=>navigator.share({title:o.name,url}).catch(()=>{})):null;if(share)share.textContent=t('shareW');
 add(d,add(E('div','dialog-head'),E('h3','',t('qrTitle')),x),add(E('div','dialog-body'),E('strong','',o.name),pic,E('p','',t('qrHow')),msg?E('p','neo-okline',msg):null),add(E('div','dialog-actions'),copy,share));
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
 try{await qr();pic.innerHTML=window.LDPNeoQr(url)}catch(_){pic.textContent=t('srcFail')}
}
async function toPhone(b){b.disabled=true;let ok='';try{await save();ok=t('qrSaved')}catch(e){ok=''}b.disabled=false;send({name:name(),mode:R.mode,pts:R.pts,saved:!!ok,round:R.opt.roundTrip},ok)}
/* ---------- drawing ---------- */
function plan(root){
 const left=E('div','neo-card neo-edge neo-plan'),fields=E('div','neo-points'),bias=()=>R.at?{lat:R.at.lat,lon:R.at.lon,country:R.at.cc}:undefined,last=R.pts.length-1;
 R.pts.forEach((p,i)=>{const row=E('div','neo-point'),f=G.placeField(i===0?t('fromWord'):i===last?t('toWord'):t('stopWord')+' '+i,p?.label,x=>{const had=R.pts[i];R.pts[i]=x?{lat:x.lat,lon:x.lon,label:x.label||x.name,countryCode:x.countryCode}:null;if(x){if(full())calc();else if(R.routes.length){clear();draw()}}else if(had&&R.routes.length){run++;clear();M?.draw(R.at||had,8,{})}},bias);
  const dot=E('b','neo-pt'+(i===0?' a':i===last?' b':''),i===0?'A':i===last?'B':i);add(row,dot,f);
  if(i===0){const g=btn('neo-act',async()=>{g.disabled=true;try{const h=await G.named(await G.here());R.pts[0]={lat:h.lat,lon:h.lon,label:h.label||t('myPlace'),countryCode:h.cc};full()?calc():draw()}catch(e){R.err=e.message;draw()}},t('myPlace'));g.append(ico('crosshair'));row.append(g)}
  if(i>1||i&&i<last)row.append(G.act('arrow-up',t('moveUp'),()=>{[R.pts[i-1],R.pts[i]]=[R.pts[i],R.pts[i-1]];full()?calc():draw()}));
  if(R.pts.length>2)row.append(G.act('x',t('removeStop'),()=>{R.pts.splice(i,1);full()?calc():draw()}));fields.append(row)});
 const plus=btn('neo-link',()=>{if(R.pts.length<15){R.pts.splice(R.pts.length-1,0,null);clear();draw();host.querySelectorAll('.neo-point input')[R.pts.length-2]?.focus()}});plus.textContent='＋ '+t('addStop');
 const rev=btn('neo-link',()=>{R.pts.reverse();full()?calc():draw()});rev.append(ico('arrows-down-up'),t('swap'));
 const wipe=btn('neo-link',()=>{run++;const at=R.at;R=fresh();R.at=at;draw()});wipe.textContent=t('newRoute');
 const modes=E('div','neo-chips');for(const [k,i,l] of [['auto','car','byCar'],['bicycle','bicycle','byBike'],['pedestrian','person-simple-walk','onFoot']])modes.append(chip(t(l),R.mode===k,()=>{R.mode=k;full()?calc():draw()},i));
 const opts=E('div','neo-chips mini'),flip=(k,l)=>chip(t(l),R.opt[k],()=>{R.opt[k]=!R.opt[k];full()?calc():draw()});
 if(R.mode==='auto')opts.append(chip(t('shortest'),R.opt.preference==='shortest',()=>{R.opt.preference=R.opt.preference==='shortest'?'fastest':'shortest';full()?calc():draw()}),flip('avoidTolls','noTolls'),flip('avoidHighways','noMotorway'),flip('avoidFerries','noFerry'));opts.append(flip('roundTrip','roundTrip'));
 const go=btn('primary',()=>calc());go.textContent=R.busy?t('calculating'):t('calcRoute');go.disabled=R.busy;
 const best=R.pts.length>3?btn('secondary',()=>calc(true)):null;if(best){best.textContent=t('bestOrder');best.disabled=R.busy}
 add(left,fields,add(E('div','neo-links'),plus,rev,wipe),modes,opts,add(E('div','neo-caracts'),go,best));if(R.err)left.append(E('p','neo-empty1 bad',R.err));
 const r=route();
 if(r){const list=E('div','neo-alts');R.routes.forEach((x,i)=>{const b=btn('neo-alt'+(i===R.pick?' on':''),()=>{R.pick=i;R.spots=[];R.along='';try{R.borders=window.LDPNeoEngine.routeBorders(x.coords).filter(b=>b.countryA!==b.countryB)}catch(_){}draw()});b.style.setProperty('--c',COL[i]);add(b,E('strong','',min(x.minutes)),E('span','',Math.round(x.km*10)/10+' km'),E('small','',t('arrive',{t:hm(Date.now()+x.minutes*6e4)})));list.append(b)});left.append(list);
  const ph=btn('primary',()=>toPhone(ph));add(ph,ico('qr-code'),t('toPhone'));
  const sv=btn('secondary',async()=>{sv.disabled=true;try{await save();sv.textContent='✓ '+t('savedW')}catch(e){R.err=t('saveFail');draw()}});add(sv,ico('bookmark-simple'),t('saveW'));
  const gm=E('a','secondary neo-btnlink','Google Maps');gm.href=google();gm.target='_blank';gm.rel='noopener noreferrer';left.append(add(E('div','neo-caracts'),ph,sv,gm));
  if(R.borders.length){left.append(E('h4','',t('bordersOn')));for(const b of R.borders.slice(0,12))left.append(P.row('flag',b.name,[b.countryA,b.countryB].filter(Boolean).join(' ↔ '),b.routeKmFromStart!=null?Math.round(b.routeKmFromStart)+' km':'',()=>M.show('b'+b.id,12)))}
  const al=E('div','neo-chips mini');for(const [k,i] of [['fuel','gas-pump'],['parking','car'],['charging','lightning'],['restaurant','fork-knife'],['hotel','bed']])al.append(chip(t('c_'+k),R.along===k,()=>along(k),i));add(left,E('h4','',t('onWay')),al);
  if(R.along){if(R.spots===null)left.append(E('p','neo-empty1 is-wait',t('searching')));else if(!R.spots.length)left.append(E('p','neo-empty1',t('noneOnWay')));for(const s of R.spots||[])left.append(P.row(({fuel:'gas-pump',parking:'car',charging:'lightning',restaurant:'fork-knife',hotel:'bed'})[R.along],s.title,s.subtitle||'',Math.round(s.routeKmFromStart)+' km',()=>M.show('s'+s.id,14)))}
  if(r.maneuvers?.length){const d=E('details','neo-man'),ol=E('ol');for(const m of r.maneuvers.slice(0,300))ol.append(E('li','',m));add(d,E('summary','',t('steps',{n:r.maneuvers.length})),ol);left.append(d)}
  if(r.provider)left.append(E('p','neo-sub',t('source')+': '+r.provider));
 }
 root.replaceChildren(add(E('div','neo-mapgrid neo-planner'),M.box,left));
 const at=R.at||R.pts.find(Boolean);if(at)M.draw(at,8,{fit:!!r||R.pts.filter(Boolean).length>1,lines:R.routes.map((x,i)=>({points:x.coords.map(c=>[c.latitude,c.longitude]),color:COL[i],weight:i===R.pick?6:4,opacity:i===R.pick?1:.55,fit:i===R.pick,on:()=>{R.pick=i;draw()}})).sort((a,b)=>a.weight-b.weight),
  pins:[...R.pts.map((p,i)=>p&&({lat:p.lat,lon:p.lon,icon:i===0?'A':i===last?'B':String(i),cls:'pt',color:i===0?'#1fae6b':i===last?'#ff3f74':'#6c5bff',title:p.label})).filter(Boolean),...R.borders.map(b=>({lat:b.lat,lon:b.lon,key:'b'+b.id,icon:'flag',cls:'small',color:'#ff9a3c',title:b.name,fit:false})),...(R.spots||[]).map(s=>({lat:s.latitude,lon:s.longitude,key:'s'+s.id,r:7,color:'#ff7a2c',title:s.title,text:s.subtitle||'',fit:false}))]});
}
async function along(k){const r=route();if(R.along===k){R.along='';R.spots=[];return draw()}R.along=k;R.spots=null;draw();try{const s=await(await G.engine()).routePlaces(r.coords,k);if(R.along===k&&route()===r){R.spots=s;draw()}}catch(_){if(R.along===k){R.spots=[];R.along='';R.err=t('srcFail');draw()}}}
function saved(root){
 const rows=B().data('route_planner_saved').sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))),s=P.panel('bookmark-simple',t('savedRoutes')+' · '+rows.length,'amber');
 if(!rows.length)s.append(E('p','neo-empty1',t('noSaved')));
 for(const x of rows){const r=E('article','neo-placerow'),b=btn('neo-placemain',()=>load(x)),i=E('span','neo-pin');i.style.background='#6c5bff';i.append(ico(({pedestrian:'person-simple-walk',bicycle:'bicycle'})[x.mode]||'car'));
  add(b,i,add(E('span','neo-rowt'),E('strong','',x.name||[x.from,x.to].join(' → ')),E('small','',[(x.stops||[]).length?t('stopsN',{n:x.stops.length}):'',N.day(x.createdAt)?fmt({day:'numeric',month:'short',year:'numeric'},new Date(x.createdAt)):''].filter(Boolean).join(' · '))));
  add(r,b,add(E('div','neo-acts'),G.act('trash',t('deleteW'),async()=>{if(await window.LDPNeoAsk(t('deleteRoute'),x.name||'',t('deleteW'),t('keepW')))try{await B().removeRoute(x.id);draw()}catch(e){alert(t('saveFail'))}})));s.append(r)}
 root.replaceChildren(s);
}
/** Routes saved on the phone hold names only, so those are looked up again. */
async function load(x){
 const labels=[x.from,...(x.stops||[]),x.to].map(String),at=R.at;R=fresh();R.at=at;R.mode=['pedestrian','bicycle'].includes(x.mode)?x.mode:'auto';R.pts=labels.map(()=>null);R.busy=true;draw();
 let e;try{e=await G.engine()}catch(_){R.busy=false;R.err=t('srcFail');return draw()}
 const pts=[];for(const [i,l] of labels.entries()){const w=Array.isArray(x.webPoints)&&x.webPoints.length===labels.length?x.webPoints[i]:null,c=/(-?\d{1,2}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})/.exec(l);
  if(w&&N.okPoint(w.lat,w.lon))pts.push({lat:w.lat,lon:w.lon,label:l});else if(c)pts.push({lat:+c[1],lon:+c[2],label:l});else{let f=null;try{f=(await e.places(l,{language:G.lang(),limit:1,bias:pts[0]||at?{lat:(pts[0]||at).lat,lon:(pts[0]||at).lon}:undefined}))[0]}catch(_){}pts.push(f?{lat:f.lat,lon:f.lon,label:l,countryCode:f.countryCode}:null)}}
 R.pts=pts;R.busy=false;if(full())calc();else{R.err=t('someUnknown');draw()}
}
function draw(){
 if(!host?.isConnected)return;M?.kill();M=null;const J=document.getElementById('journeyManagerV111'),tabs=E('div','neo-chips neo-tabs'),body=E('div');
 for(const [k,i,l,n] of [['plan','path','rtPlan'],['saved','bookmark-simple','savedRoutes',B().data('route_planner_saved').length],['trips','map-trifold','myTrips',B().data('journey_plans_beta').length]])tabs.append(chip(t(l)+(n?' · '+n:''),R.tab===k,()=>{R.tab=k;draw()},i));
 host.replaceChildren(tabs,body);G.center(tabs);const was=J?.hidden;if(J)J.hidden=R.tab!=='trips';
 if(R.tab==='plan'){M=G.mapBox();plan(body)}else if(R.tab==='saved')saved(body);else if(was!==false)document.dispatchEvent(new CustomEvent('lifedash:journey-saved'));
}
function show(tab){mine().tab=tab;N.go('journey')}
const ofPlan=p=>(Array.isArray(p?.stops)?p.stops:[]).filter(s=>s?.status!=='cancelled').map(s=>{const q=s.place||{},lat=+(q.latitude??q.lat),lon=+(q.longitude??q.lon);return N.okPoint(lat,lon)?{lat,lon,label:String(q.displayName||q.name||q.address||'').slice(0,120),countryCode:q.countryCode}:null}).filter(Boolean);
window.LDPNeoRoute=Object.freeze({
 to:async p=>{const q=mine();clear();run++;q.tab='plan';q.pts=[null,{lat:p.lat,lon:p.lon,label:p.label}];try{const h=await N.place();if(h)q.at=h}catch(_){}show('plan')},
 fromJourney:p=>{const q=mine(),pts=ofPlan(p);if(pts.length<2)return alert(t('someUnknown'));clear();q.tab='plan';q.pts=pts.slice(0,15);draw();calc()},
 sendJourney:p=>{const pts=ofPlan(p);if(pts.length<2)return alert(t('someUnknown'));send({name:String(p.title||t('myTrips')),mode:'auto',pts,journey:String(p.id)},'')}
});
function look(){const h=document.getElementById('neoRoute');if(!h){if(M){M.kill();M=null}return}if(h.dataset.on||!N.ready())return;h.dataset.on='1';host=h;mine();draw();
 if(!R.at)N.place().then(p=>{if(p&&R){R.at=p;if(h.isConnected&&R.tab==='plan'&&!R.routes.length&&!R.busy&&!h.contains(document.activeElement))draw()}}).catch(()=>{})}
document.addEventListener('neo:data',e=>{if(host?.isConnected&&R?.tab==='saved'&&e.detail?.includes('route_planner_saved'))draw()});
new MutationObserver(look).observe(content,{childList:true});look();
})();
