/* Around me, Transit, Connections, Roads, Borders, Fuel and Reachability: the app's own sources, drawn for the web. */
(()=>{
'use strict';
const N=window.LDPNeo,P=window.LDPNeoPages,{E,ico,add,btn,t,fmt}=N;
const content=document.getElementById('content');
const VER=(document.querySelector('script[src*="explore-v200"]')?.src||'').split('?')[1]||'';
let loading=null;
/** The big part of the code is fetched only when one of these pages is opened. */
function engine(){
 if(window.LDPNeoEngine){window.LDPNeoEngine.lang(window.LDPNeoText.code());return Promise.resolve(window.LDPNeoEngine)}
 return(loading||=new Promise((ok,no)=>{const s=document.createElement('script');s.src='./neo/engine-v200.js?'+VER;s.onload=()=>window.LDPNeoEngine?ok():no(Error('engine'));s.onerror=()=>no(Error('engine'));document.head.append(s)}).catch(e=>{loading=null;throw e})).then(()=>engine());
}
const km=(a,b,c,d)=>N.far(a,b,c,d);
const kmText=v=>v<1?Math.max(10,Math.round(v*100)*10)+' m':v.toLocaleString(window.LDPNeoText.num(),{maximumFractionDigits:1})+' km';
const hm=ms=>fmt({hour:'2-digit',minute:'2-digit',hourCycle:'h23'},new Date(ms));
const chip=(label,on,fn,icon)=>{const b=btn('neo-chip'+(on?' on':''),fn);if(icon)b.append(ico(icon));b.append(label);b.setAttribute('aria-pressed',String(!!on));return b};
const gmaps=(lat,lon)=>{const a=E('a','neo-act');a.href='https://www.google.com/maps/dir/?api=1&destination='+lat.toFixed(6)+','+lon.toFixed(6);a.target='_blank';a.rel='noopener noreferrer';a.title='Google Maps';a.setAttribute('aria-label','Google Maps');a.append(ico('navigation-arrow'));return a};
const act=(icon,label,fn)=>{const b=btn('neo-act',e=>{e.stopPropagation();fn(e)},label);b.append(ico(icon));return b};
const lang=()=>{const c=window.LDPNeoText.code();return c==='cnr'||c==='bs'?'hr':c};
/** Text field with suggestions. onPick gets {lat,lon,label,name,city,countryCode}. */
function placeField(label,value,onPick,bias){
 const wrap=E('div','neo-place'),inp=E('input'),list=E('div','neo-sugg');inp.type='text';inp.autocomplete='off';inp.placeholder=label;inp.setAttribute('aria-label',label);inp.value=value||'';list.hidden=true;let k=0,run=0,hits=[];
 const show=rows=>{hits=rows;list.replaceChildren();for(const x of rows){const b=btn('neo-sug',()=>pick(x));add(b,ico(x.kind==='station'?'train':x.kind==='city'?'map-pin':'map-pin'),add(E('span'),E('strong','',x.name),E('small','',x.fullAddress&&x.fullAddress!==x.name?x.fullAddress:[x.city,x.country].filter(Boolean).join(', '))));list.append(b)}list.hidden=!rows.length};
 const pick=x=>{run++;inp.value=x.label||x.name;list.hidden=true;hits=[];onPick({...x,cc:x.countryCode||''})};
 const find=async auto=>{const q=inp.value.trim(),mine=++run;if(q.length<2)return show([]);
  let rows=[];try{const e=await engine();rows=await e.places(q,{language:lang(),limit:6,autocomplete:auto,bias:bias?.()||undefined})}catch(_){}
  if(mine!==run||!wrap.isConnected)return;if(!rows.length&&!auto){list.replaceChildren(E('p','neo-empty1',t('notFound')));list.hidden=false;return}show(rows);return rows};
 inp.addEventListener('input',()=>{clearTimeout(k);onPick(null,inp.value);k=setTimeout(()=>find(true),380)});
 inp.addEventListener('keydown',async e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(k);if(hits[0])return pick(hits[0]);const r=await find(false);if(r?.length===1)pick(r[0])}else if(e.key==='Escape')list.hidden=true;else if(e.key==='ArrowDown'&&!list.hidden){e.preventDefault();list.querySelector('button')?.focus()}});
 inp.addEventListener('focus',()=>inp.select());wrap.addEventListener('focusout',()=>setTimeout(()=>{if(!wrap.contains(document.activeElement))list.hidden=true},120));
 wrap.input=inp;wrap.set=v=>{run++;inp.value=v;list.hidden=true};return add(wrap,inp,list);
}
const here=()=>new Promise((ok,no)=>{if(!navigator.geolocation)return no(Error(t('gpsFail')));navigator.geolocation.getCurrentPosition(p=>ok({lat:p.coords.latitude,lon:p.coords.longitude}),()=>no(Error(t('gpsFail'))),{enableHighAccuracy:true,timeout:12000,maximumAge:60000})});
/** Country of a point that has none: nearest place from the same search. */
async function named(p){try{const r=await fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&accept-language='+lang()+'&lat='+p.lat+'&lon='+p.lon);const a=(await r.json()).address||{};return{...p,city:a.city||a.town||a.village||a.municipality||'',cc:String(a.country_code||'').toUpperCase(),label:[a.road,a.city||a.town||a.village].filter(Boolean).join(', ')}}catch(_){return p}}

/* ---------- one map per page ---------- */
function mapBox(cls){
 const box=E('div','neo-map neo-edge '+(cls||''));let m=null,layer=null,L=null,wait=null,marks=new Map(),dead=false;
 const start=(at,span)=>wait||=P.leaflet().then(l=>{if(dead||!box.isConnected)throw Error('gone');L=l;box.replaceChildren();m=L.map(box,{scrollWheelZoom:true,zoomControl:true,zoomAnimation:false,markerZoomAnimation:false,fadeAnimation:false});see(at,span);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:'© OpenStreetMap contributors'}).addTo(m);layer=L.layerGroup().addTo(m);setTimeout(()=>{if(m&&box.isConnected)m.invalidateSize()},60);return m});
 const see=(at,span)=>{const a=span/111,b=a/Math.max(.2,Math.cos(at.lat*Math.PI/180));m.fitBounds([[at.lat-a,at.lon-b],[at.lat+a,at.lon+b]],{animate:false})};
 return{box,
  async draw(at,span,{pins=[],lines=[],areas=[],fit=false,keep=false}={}){
   try{const first=!m;await start(at,span);if(dead||!m)return;if(!first&&!keep&&!fit)see(at,span);layer.clearLayers();marks=new Map();const all=[];
    for(const a of areas)L.polygon(a.points,{color:a.color||'#6c7bff',weight:2,fillOpacity:.16}).addTo(layer);for(const a of areas)all.push(...a.points);
    for(const l of lines){L.polyline(l.points,{color:'#0a0c30',weight:(l.weight||5)+3,opacity:.5,interactive:false}).addTo(layer);const q=L.polyline(l.points,{color:l.color||'#4f8dff',weight:l.weight||5,opacity:l.opacity||.95}).addTo(layer);if(l.on)q.on('click',l.on);if(l.fit!==false)all.push(...l.points)}
    for(const p of pins){if(!N.okPoint(p.lat,p.lon))continue;let k;
     if(p.icon){const s=E('span','neo-pin'+(p.cls?' '+p.cls:''));if(p.color)s.style.background=p.color;s.append(Object.hasOwn(window.LDPNeoAssets.I,p.icon)?ico(p.icon):p.icon);k=L.marker([p.lat,p.lon],{icon:L.divIcon({html:s,className:'',iconSize:[30,30]}),title:p.title||''})}
     else k=L.circleMarker([p.lat,p.lon],{radius:p.r||7,color:'#fff',weight:2,fillColor:p.color||'#ff3fb4',fillOpacity:1});
     k.addTo(layer);if(p.title)k.bindPopup(P.tip(p.title,p.text||''));if(p.on)k.on('click',p.on);if(p.key!==undefined)marks.set(p.key,k);if(p.fit!==false)all.push([p.lat,p.lon])}
    if(fit&&all.length)m.fitBounds(all,{padding:[34,34],maxZoom:15,animate:false});
   }catch(e){if(!dead&&box.isConnected&&e.message!=='gone'){wait=null;box.replaceChildren(E('p','neo-empty',t('srcFail')))}}
  },
  show(key,zoom=15){const k=marks.get(key);if(!k||!m)return;m.setView(k.getLatLng(),Math.max(m.getZoom(),zoom),{animate:false});k.openPopup?.();if(innerWidth<1121)box.scrollIntoView({block:'center',behavior:'smooth'})},
  kill(){dead=true;if(m)try{m.stop();m.closePopup();m.remove()}catch(_){}m=null}};
}
const center=box=>{const o=box.querySelector('.on');if(o&&box.scrollWidth>box.clientWidth)box.scrollLeft=o.offsetLeft-box.offsetLeft-(box.clientWidth-o.offsetWidth)/2};
window.LDPNeoGeo=Object.freeze({center,engine,placeField,mapBox,here,named,kmText,hm,chip,act,gmaps,lang});

/* ---------- page state ---------- */
const TABS=[['around','map-pin'],['transit','bus'],['trip','train'],['road','barricade'],['border','flag'],['fuel','gas-pump'],['reach','broadcast']];
const CATS=[['restaurant','fork-knife','#ff8a3c'],['cafes','coffee','#c98b52'],['market','shopping-cart','#2fb86a'],['pharmacy','first-aid','#1fae6b'],['hospital','hospital','#ff4f6d'],['doctor','stethoscope','#ff6f8a'],['fuel','gas-pump','#ff7a2c'],['charging','lightning','#27c07f'],['parking','car','#3f7bff'],['hotel','bed','#9a5cff'],['atm','credit-card','#1ba7a7'],['police','shield-check','#4c5cff'],['carservice','wrench','#8a90b8'],['tourism','camera','#e055c0']];
const RADII=[1,2,5,10,20];let S=null,host=null,M=null,turn=0;
const fresh=()=>({owner:window.LifeDashDashboardBridge.identity(),tab:'around',at:null,cat:'all',km:2,found:new Map(),open:new Set(),mode:'all',stops:null,boards:new Map(),stop:null,trip:null,near:10,veh:null,vehOn:false,to:null,from:null,when:'',sort:'earliest',conn:null,board:null,road:null,kind:'',borders:null,fuel:null,fuelSort:'km',reachMode:'auto',reachMin:30,area:null});
const live=(h,n)=>h.isConnected&&n===turn;
function start(h){host=h;if(!S||S.owner!==window.LifeDashDashboardBridge.identity())S=fresh();
 if(S.at)return draw();h.replaceChildren(E('p','neo-empty',t('loading')));
 N.place().then(p=>{if(!h.isConnected)return;if(!p)return P.needCity(h);S.at={lat:p.lat,lon:p.lon,cc:p.cc,city:p.city,label:N.placeName(p)};draw()},()=>{if(h.isConnected)P.needCity(h)});}
function move(p){S={...S,at:{lat:p.lat,lon:p.lon,cc:p.cc||p.countryCode||'',city:p.city||'',label:p.label||p.name||[p.city,p.cc].filter(Boolean).join(', ')},found:new Map(),stops:null,boards:new Map(),stop:null,trip:null,board:null,conn:null,from:null,road:null,borders:null,fuel:null,area:null,veh:null};draw();
 document.dispatchEvent(new CustomEvent('lifedash:location-change',{detail:{lat:S.at.lat,lon:S.at.lon,label:S.at.label,source:'around',transient:true}}))}
let bodyEl=null;
function draw(){
 if(!host?.isConnected)return;turn++;M?.kill();M=mapBox();
 const field=placeField(t('searchPlace'),S.at.label,x=>{if(x)move(x)},()=>({lat:S.at.lat,lon:S.at.lon,country:S.at.cc}));
 const gps=btn('secondary neo-ib',async()=>{gps.disabled=true;try{move(await named(await here()))}catch(e){note(e.message)}finally{gps.disabled=false}},t('myPlace'));gps.append(ico('crosshair'),E('span','',t('myPlace')));
 const tabs=E('div','neo-chips neo-tabs');for(const [k,i] of TABS)tabs.append(chip(t('ex_'+k),S.tab===k,()=>{S.tab=k;S.stop=null;S.trip=null;draw()},i));
 bodyEl=E('div','neo-exbody');host.replaceChildren(add(E('div','neo-bar neo-exbar'),field,gps),tabs,bodyEl);
 window.LDPNeoGeo.center(tabs);
 ({around,transit,trip:connections,road,border,fuel,reach})[S.tab](bodyEl,turn);
}
function note(text){const n=E('p','neo-empty1',text);bodyEl?.prepend(n);setTimeout(()=>n.remove(),6000)}
const side=(...k)=>add(E('div','neo-side'),...k);
const grid=(a,b)=>add(E('div','neo-mapgrid'),a,b);
const fail=(box,again,text)=>{const b=btn('secondary',again);b.textContent='↻ '+t('retry');box.replaceChildren(add(E('div','neo-empty'),E('p','',text||t('srcFail')),b))};
const wait=text=>E('p','neo-empty1 is-wait',text||t('loading'));
const me=()=>({lat:S.at.lat,lon:S.at.lon,title:S.at.label,key:'me'});

/* ---------- Around me ---------- */
function around(root,n){
 const chips=E('div','neo-chips'),list=E('div','neo-scroll tall'),head=E('div','neo-listhead'),count=E('strong'),sel=E('div','neo-chips mini');
 const cat=k=>CATS.find(c=>c[0]===k),want=()=>S.cat==='all'?CATS.filter(c=>c[0]!=='cafes'&&c[0]!=='tourism'&&c[0]!=='carservice').map(c=>c[0]):[S.cat];
 const key=k=>k+'|'+S.km;let busy=0,first=true;
 const paint=()=>{if(!live(root,n))return;
  chips.replaceChildren(chip(t('all'),S.cat==='all',()=>{S.cat='all';go()},'compass'),...CATS.map(c=>{const r=S.found.get(key(c[0]));return chip(t('c_'+c[0])+(r?.places?.length?' · '+r.places.length:''),S.cat===c[0],()=>{S.cat=c[0];go()},c[1])}));
  sel.replaceChildren(...RADII.map(v=>chip(v+' km',v===S.km,()=>{S.km=v;go()})));
  const groups=want().map(k=>[k,S.found.get(key(k))]).filter(x=>x[1]),all=groups.flatMap(([k,r])=>(r.places||[]).map(p=>({...p,k}))).sort((a,b)=>a.distanceKm-b.distanceKm),bad=groups.filter(x=>x[1].bad).length;
  count.textContent=(S.cat==='all'?t('ex_around'):t('c_'+S.cat))+' · '+all.length;list.replaceChildren();
  if(busy)list.append(wait(t('searching')));else if(!all.length){if(bad)fail(list,()=>{S.found.clear();go()});else list.append(E('p','neo-empty1',t('nothingNear',{km:S.km})))}
  const one=p=>{const c=cat(p.k),phone=String(p.tags?.phone||p.tags?.['contact:phone']||'').trim(),web=String(p.tags?.website||''),hours=String(p.tags?.opening_hours||'');
   const r=E('article','neo-placerow'),b=btn('neo-placemain',()=>M.show(p.k+p.id)),i=E('span','neo-pin');i.style.background=c[2];i.append(ico(c[1]));
   add(b,i,add(E('span','neo-rowt'),E('strong','',p.name),E('small','',[t('c_'+p.k),p.address].filter(Boolean).join(' · ')),hours?E('small','hours',hours.slice(0,90)):null),E('span','neo-rowv',kmText(p.distanceKm)));
   const a=E('div','neo-acts');a.append(act('path',t('routeHere'),()=>window.LDPNeoRoute.to({lat:p.lat,lon:p.lon,label:[p.name,p.address].filter(Boolean).join(', ')})),gmaps(p.lat,p.lon));
   if(phone){const x=E('a','neo-act');x.href='tel:'+phone.replace(/[^+\d]/g,'');x.title=phone;x.setAttribute('aria-label',phone);x.append(ico('phone'));a.append(x)}
   let ok=null;try{ok=web?new URL(/^https?:/i.test(web)?web:'https://'+web):null}catch(_){}if(ok&&/^https?:$/.test(ok.protocol)){const x=E('a','neo-act');x.href=ok.href;x.target='_blank';x.rel='noopener noreferrer';x.title=ok.host;x.setAttribute('aria-label',ok.host);x.append(ico('globe'));a.append(x)}
   return add(r,b,a)};
  if(S.cat==='all')for(const [k,r] of groups.filter(x=>x[1].places?.length).sort((a,b)=>a[1].places[0].distanceKm-b[1].places[0].distanceKm)){const more=btn('neo-group',()=>{S.cat=k;go()});add(more,ico(cat(k)[1]),E('strong','',t('c_'+k)),E('b','',r.places.length),ico('caret-right'));list.append(more,...r.places.slice(0,3).map(p=>one({...p,k})))}
  else list.append(...all.slice(0,60).map(one));
  if(!busy||first){first=false;M.draw(S.at,S.km*1.08,{pins:[{...me(),r:8},...all.slice(0,90).map(p=>({lat:p.lat,lon:p.lon,key:p.k+p.id,icon:cat(p.k)[1],color:cat(p.k)[2],title:p.name,text:[t('c_'+p.k),kmText(p.distanceKm),p.address].filter(Boolean).join(' · ')}))]})}
 };
 const go=async()=>{const todo=want().filter(k=>{const r=S.found.get(key(k));return!r||r.bad});busy=todo.length;paint();if(!busy)return;let e;try{e=await engine()}catch(_){busy=0;return fail(list,go)}
  const at=S.at,rad=S.km,run=async()=>{for(;;){const k=todo.shift();if(!k)return;let v;try{const r=await e.nearby(k,{lat:at.lat,lon:at.lon},rad,lang());v={places:r.places.filter(p=>p.distanceKm<=rad),bad:!!r.error&&!r.places.length}}catch(_){v={places:[],bad:true}}if(S.at!==at)return;S.found.set(k+'|'+rad,v);busy=Math.max(0,busy-1);paint()}};
  await Promise.all([run(),run(),run(),run()])};
 add(head,count,E('span','neo-grow'),sel);root.replaceChildren(chips,grid(M.box,side(head,list)));go();
}

/* ---------- Transit ---------- */
const MICON={bus:'bus',train:'train',suburban:'train',subway:'train',tram:'tram',ferry:'boat'};
const MCOL={bus:'#3f7bff',train:'#e0466a',suburban:'#1fae6b',subway:'#7a5cff',tram:'#ff7a2c',ferry:'#1ba7a7'};
const modeOf=s=>{const m=(s.modes||[]).find(x=>x!=='all')||s.type;return MICON[m]?m:'bus'};
const inMode=(s,m)=>m==='all'||(s.modes||[]).concat(s.type||[]).some(x=>m==='train'?/train|suburban|subway/.test(x):x===m);
const until=r=>{const m=Math.round((r.at-Date.now())/6e4);return m<1?t('nowWord'):m<60?m+' min':r.time};
function depRow(r,fn){
 const late=r.live&&r.planned?Math.round((r.at-r.planned)/6e4):0,b=btn('neo-dep'+(r.cancelled?' off':''),e=>{e.stopPropagation();fn?.()}),l=E('b','neo-line',r.dep.line);l.style.background=MCOL[r.dep.mode]||MCOL.bus;
 return add(b,l,add(E('span','neo-rowt'),E('strong','',r.dep.direction&&r.dep.direction!=='—'?r.dep.direction:t('m_'+(MICON[r.dep.mode]?r.dep.mode:'bus'))),E('small',r.live?'live':'',[r.cancelled?t('cancelled'):r.live?t('liveWord')+(late>0?' +'+late+' min':''):t('planned'),r.dep.platform?t('platform')+' '+r.dep.platform:''].filter(Boolean).join(' · '))),add(E('span','neo-when'),E('strong','',until(r)),E('small','',r.time)));
}
async function board(s,force){const k=S.boards.get(s.id);if(k&&!force&&Date.now()-k.at<9e4)return k.rows;const rows=await(await engine()).departures(s,S.at.cc||s.countryCode||'');S.boards.set(s.id,{at:Date.now(),rows});return rows}
function transit(root,n){
 if(S.trip)return tripView(root,n);if(S.stop)return stopView(root,n);
 const chips=E('div','neo-chips'),list=E('div','neo-scroll tall'),count=E('strong'),lv=E('small','neo-sub');
 const again=btn('secondary neo-ib',()=>{S.stops=null;S.boards=new Map();go(true)},t('refresh'));again.append(ico('arrows-clockwise'));
 const open=s=>{S.stop=s;draw()};
 const cards=new Map();
 const rowsOf=s=>{const k=S.boards.get(s.id),c=cards.get(s.id);if(!c)return;const now=Date.now(),rows=(k?.rows||[]).filter(r=>r.at>now-6e4&&inMode({modes:[r.dep.mode]},S.mode));c.replaceChildren(...rows.slice(0,3).map(r=>depRow(r,()=>{S.stop=s;S.trip={row:r};draw()})));if(k&&!rows.length)c.append(E('p','neo-empty1',t('noDeps')))};
 const paint=()=>{
  chips.replaceChildren(...[['all','compass'],['bus','bus'],['train','train'],['tram','tram']].map(([m,i])=>chip(t('m_'+m),S.mode===m,()=>{S.mode=m;S.near=10;paint();fill()},i)));
  const all=(S.stops||[]).filter(s=>inMode(s,S.mode)),near=all.slice(0,S.near);count.textContent=t('stopsNear')+' · '+all.length;list.replaceChildren();cards.clear();
  if(!S.stops)list.append(wait(t('searching')));else if(!all.length)list.append(E('p','neo-empty1',t('noStops')));
  for(const s of near){const c=E('article','neo-stop'),b=btn('neo-stophead',()=>open(s)),i=E('span','neo-pin');i.style.background=MCOL[modeOf(s)];i.append(ico(MICON[modeOf(s)]));
   add(b,i,add(E('span','neo-rowt'),E('strong','',s.name),E('small','',(s.lines||[]).slice(0,10).join(' · ')||t('m_'+modeOf(s)))),E('span','neo-rowv',kmText((Number(s.distanceM)||0)/1000)),ico('caret-right'));
   const d=E('div','neo-deps');cards.set(s.id,d);list.append(add(c,b,d));rowsOf(s)}
  if(all.length>near.length){const b=btn('secondary',()=>{S.near+=10;paint();fill()});b.textContent=t('showMore');list.append(b)}
  const veh=(S.veh||[]).filter(v=>S.mode==='all'||window.LDPNeoEngine.matches(v,S.mode));lv.textContent=S.veh?.length?t('vehLive',{n:veh.length}):'';
  if(S.stops)M.draw(S.at,1.4,{pins:[{...me(),r:8},...all.slice(0,120).map(s=>({lat:s.lat,lon:s.lon,icon:MICON[modeOf(s)],cls:'small',color:MCOL[modeOf(s)],title:s.name,text:(s.lines||[]).slice(0,12).join(' · '),on:()=>open(s)})),...veh.slice(0,150).map(v=>({lat:v.lat,lon:v.lon,icon:v.line.slice(0,5),cls:'veh',color:MCOL[v.mode]||MCOL.bus,title:v.line,text:v.direction||'',on:()=>{S.stop=null;S.trip={veh:v};draw()}}))]});
 };
 const fill=async()=>{const near=(S.stops||[]).filter(s=>inMode(s,S.mode)).slice(0,S.near).filter(s=>{const k=S.boards.get(s.id);return!k||Date.now()-k.at>9e4});const run=async()=>{for(;;){const s=near.shift();if(!s||!live(root,n))return;try{await board(s)}catch(_){S.boards.set(s.id,{at:Date.now()-6e4,rows:[]})}if(live(root,n))rowsOf(s)}};await Promise.all([run(),run()])};
 const go=async force=>{paint();try{const e=await engine(),at=S.at;if(!S.stops){const r=await e.stops({lat:at.lat,lon:at.lon,country:at.cc,city:at.city},'all',!!force);if(S.at!==at)return;S.stops=r.filter(s=>N.okPoint(s.lat,s.lon))}}catch(_){if(live(root,n))fail(list,()=>go(true));return}
  if(!live(root,n))return;paint();fill();window.LDPNeoEngine.vehicles(S.at,5).then(v=>{if(!live(root,n)||!v.length)return;S.veh=v;paint()}).catch(()=>{})};
 root.replaceChildren(chips,grid(M.box,side(add(E('div','neo-listhead'),count,E('span','neo-grow'),lv,again),list)));go();
 const k=setInterval(()=>{if(!live(root,n))return clearInterval(k);if(!document.hidden)fill()},6e4);
}
const back=(label,fn)=>{const b=btn('secondary neo-ib',fn);b.append(ico('arrow-left'),E('span','',label));return b};
function stopView(root,n){
 const s=S.stop,list=E('div','neo-scroll tall');
 const paint=rows=>{const now=Date.now(),r=rows.filter(x=>x.at>now-6e4);list.replaceChildren(...r.map(x=>depRow(x,()=>{S.trip={row:x};draw()})));if(!r.length)list.append(E('p','neo-empty1',t('noDeps')));if(r[0]?.dep.provider)list.append(E('p','neo-sub',t('source')+': '+r[0].dep.provider))};
 const load=f=>board(s,f).then(r=>{if(live(root,n))paint(r)},()=>{if(live(root,n))fail(list,()=>load(true))});
 list.append(wait());root.replaceChildren(grid(M.box,side(add(E('div','neo-listhead'),back(t('back2'),()=>{S.stop=null;draw()}),add(E('div','neo-rowt'),E('strong','',s.name),E('small','',[kmText((Number(s.distanceM)||0)/1000),(s.lines||[]).slice(0,12).join(' · ')].filter(Boolean).join(' · '))),gmaps(s.lat,s.lon)),list)));
 M.draw({lat:s.lat,lon:s.lon},.5,{pins:[me(),{lat:s.lat,lon:s.lon,icon:MICON[modeOf(s)],color:MCOL[modeOf(s)],title:s.name}]});load();
 const k=setInterval(()=>{if(!live(root,n))return clearInterval(k);if(!document.hidden)load()},6e4);
}
function tripView(root,n){
 const {row,veh}=S.trip,list=E('div','neo-scroll tall'),line=row?row.dep.line:veh.line,dir=row?row.dep.direction:veh.direction||'',mode=row?row.dep.mode:veh.mode,col=MCOL[mode]||MCOL.bus,b=E('b','neo-line',line);b.style.background=col;
 list.append(wait());root.replaceChildren(grid(M.box,side(add(E('div','neo-listhead'),back(S.stop?S.stop.name:t('back2'),()=>{S.trip=null;draw()}),b,add(E('div','neo-rowt'),E('strong','',dir||t('m_'+(MICON[mode]?mode:'bus'))),row?E('small',row.live?'live':'',(row.live?t('liveWord'):t('planned'))+' · '+row.time):null)),list)));
 const p0=row?row.stop:veh;M.draw({lat:p0.lat,lon:p0.lon},1,{pins:[{lat:p0.lat,lon:p0.lon,color:col,title:row?row.stop.name:line}]});
 const load=()=>engine().then(e=>row?e.trip(row,S.at.cc):e.vehicleTrip(veh,S.at.cc)).then(r=>{if(!live(root,n))return;
  const calls=r?.calls?.next?.length?r.calls.next.map(x=>({name:x.call.name,lat:x.call.lat,lon:x.call.lon,time:x.time,kind:x.kind,platform:x.call.platform})):(r?.trip.stops||[]).map(x=>({name:x.name,lat:x.lat,lon:x.lon,time:N.clock(x.departureTime||x.arrivalTime)||String(x.departureTime||x.arrivalTime||'').slice(0,5)}));
  if(!calls.length){list.replaceChildren(E('p','neo-empty1',t('noTrip')));return}
  const ul=E('ol','neo-calls');calls.forEach((c,i)=>{const li=E('li',c.kind==='skipped'?'off':''),k=btn('',()=>M.show('c'+i,16));add(k,E('time','',c.time||'·'),add(E('span'),E('strong','',c.name),c.platform||c.kind==='live'?E('small',c.kind==='live'?'live':'',[c.kind==='live'?t('liveWord'):'',c.platform?t('platform')+' '+c.platform:''].filter(Boolean).join(' · ')):null));li.append(k);ul.append(li)});
  list.replaceChildren(ul);if(r.trip.provider)list.append(E('p','neo-sub',t('source')+': '+r.trip.provider));
  const shape=(r.calls?.shape?.length>1?r.calls.shape:r.points).map(q=>[+q.lat,+q.lon]);
  M.draw({lat:p0.lat,lon:p0.lon},2,{fit:true,lines:shape.length>1?[{points:shape,color:col}]:[],pins:[...calls.map((c,i)=>({lat:c.lat,lon:c.lon,key:'c'+i,r:5,color:col,title:c.name,text:c.time||''})),{lat:p0.lat,lon:p0.lon,r:9,color:'#ff3fb4',title:row?row.stop.name:line}]});
 }).catch(()=>{if(live(root,n))fail(list,load)});load();
}

/* ---------- Connections (bus and train, also between cities) ---------- */
const dt=d=>{const p=x=>String(x).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes())};
function connections(root,n){
 S.from||={lat:S.at.lat,lon:S.at.lon,label:S.at.label,name:S.at.city||S.at.label,city:S.at.city,countryCode:S.at.cc,kind:'city'};
 const bias=()=>({lat:S.at.lat,lon:S.at.lon,country:S.at.cc}),msg=E('p','neo-empty1'),list=E('div','neo-conn'),time=E('input');time.type='datetime-local';time.value=S.when||dt(new Date());time.min=dt(new Date(Date.now()-36e5));time.max=dt(new Date(Date.now()+6*864e5));time.setAttribute('aria-label',t('departAt'));time.addEventListener('change',()=>S.when=time.value);
 const a=placeField(t('fromWord'),S.from?.label,x=>{S.from=x},bias),b=placeField(t('toWord'),S.to?.label,x=>{S.to=x},bias);
 const swap=btn('secondary neo-ib',()=>{[S.from,S.to]=[S.to,S.from];a.set(S.from?.label||'');b.set(S.to?.label||'')},t('swap'));swap.append(ico('arrows-down-up'));
 const go=btn('primary',async()=>{if(!S.from||!S.to){msg.textContent=t('pickBoth');return}msg.textContent='';go.disabled=true;list.replaceChildren(wait(t('searching')));const when=new Date(time.value||Date.now());
  try{const r=await(await engine()).connections(S.from,S.to,when.toISOString(),S.sort);S.conn={...r,from:S.from,to:S.to};if(live(root,n))paint()}catch(_){if(live(root,n))fail(list,()=>go.click())}finally{go.disabled=false}});go.textContent=t('search');
 const min=m=>m<60?m+' min':Math.floor(m/60)+' h '+(m%60?m%60+' min':'');
 const paint=()=>{list.replaceChildren();const c=S.conn;if(!c)return;if(!c.list.length){list.append(E('p','neo-empty1',t(c.failed?'srcFail':'noConn')));return}
  for(const {o,view} of c.list){const d=E('details','neo-trip neo-edge'),s=E('summary'),lines=E('span','neo-lines');for(const r of view.rides){const x=E('b','neo-line',r.leg.line||t('m_'+(MICON[r.leg.mode]?r.leg.mode:'bus')));x.style.background=MCOL[r.leg.mode]||'#6b74a8';lines.append(x)}if(!view.rides.length)lines.append(ico('person-simple-walk'));
   add(s,add(E('span','neo-rowt'),E('strong','',hm(view.departure)+' → '+hm(view.arrival)+(view.dayOffset?' +'+view.dayOffset:'')),E('small','',[min(view.minutes),view.transfers?t('changes',{n:view.transfers}):t('directWord'),o.realtime?t('liveWord'):t(o.estimated||o.kind==='road'?'estimate':'planned'),o.limited?t(o.limited==='partial'?'partTrip':'otherTime'):''].filter(Boolean).join(' · '))),lines);
   const ol=E('ol','neo-steps');for(const x of view.steps){if(x.kind==='ride')ol.append(add(E('li','ride'),E('time','',hm(x.start)),add(E('span'),E('strong','',x.from+(x.leg.departurePlatform?' · '+t('platform')+' '+x.leg.departurePlatform:'')),E('small','',[x.leg.line,x.leg.direction?'→ '+x.leg.direction:'',min(x.minutes)].filter(Boolean).join(' · ')),E('strong','',hm(x.end)+' '+x.to))));
    else ol.append(add(E('li',x.risk==='miss'?'bad':x.risk==='short'?'warn':''),E('time','',''),E('span','',x.kind==='walk'?t('walk',{n:x.minutes}):t('changeWait',{n:x.minutes})+(x.risk==='miss'?' · '+t('tooShort'):x.risk==='short'?' · '+t('shortChange'):''))))}
   add(d,s,ol);if(o.provider)d.append(E('p','neo-sub',t('source')+': '+(o.attribution||o.provider)));list.append(d)}};
 const sorts=E('div','neo-chips mini');const ps=()=>sorts.replaceChildren(...[['earliest','sEarliest'],['fastest','sFastest'],['relaxed','sRelaxed']].map(([k,l])=>chip(t(l),S.sort===k,()=>{S.sort=k;ps();if(S.conn)go.click()})));ps();
 const form=add(P.panel('train',t('ex_trip'),'violet'),add(E('div','neo-form'),a,swap,b,time,go),sorts,msg,list);
 const near=add(P.panel('clock',t('nextFrom',{c:S.at.label}),'blue'),wait());
 const showBoard=rows=>{near.replaceChildren(near.firstChild);if(!rows.length)near.append(E('p','neo-empty1',t('noInter')));for(const d of rows){const r=P.row(/train|rail/i.test(d.mode)?'train':'bus',d.direction||d.line,[d.line,d.stop,d.platform?t('platform')+' '+d.platform:''].filter(Boolean).join(' · '),hm(Date.parse(d.departure)));near.append(r)}if(rows.length)near.append(E('p','neo-sub',t('timetable')+' · '+[...new Set(rows.map(x=>x.attribution).filter(Boolean))].slice(0,4).join(', ')))};
 root.replaceChildren(add(E('div','neo-two'),form,near));paint();
 const nb=()=>(S.board?Promise.resolve(S.board):engine().then(e=>e.board({lat:S.at.lat,lon:S.at.lon,country:S.at.cc}))).then(r=>{S.board=r;if(live(root,n))showBoard(r)},()=>{if(live(root,n)){const x=E('div');near.replaceChildren(near.firstChild,x);fail(x,nb)}});nb();
}

/* ---------- Roads ---------- */
const RK={roadwork:['barricade','#ff9a3c','works'],closure:['warning','#ff4f6d','closures'],traffic:['car','#ffc62e','traffic'],camera:['camera','#4f8dff','cameras']};
function road(root,n){
 const list=E('div','neo-scroll tall'),stats=E('div','neo-chips'),src=E('p','neo-sub');
 const paint=()=>{const {snap,ahead}=S.road,all=(ahead?.items||[]).filter(x=>x.distanceKm==null||x.distanceKm<=60),rows=all.filter(x=>!S.kind||x.kind===S.kind);
  stats.replaceChildren(chip(t('all')+' · '+all.length,!S.kind,()=>{S.kind='';paint()}),...Object.entries(RK).map(([k,v])=>chip(t(v[2])+' · '+all.filter(x=>x.kind===k).length,S.kind===k,()=>{S.kind=k;paint()},v[0])));
  list.replaceChildren();if(!snap.available&&snap.providerStatus==='unsupported')list.append(E('p','neo-empty1',t('roadNo')));else if(!snap.available)fail(list,()=>{S.road=null;load(true)});else if(!rows.length)list.append(add(E('p','neo-okline'),ico('shield-check-fill'),t('roadNone')));
  for(const x of rows.slice(0,100)){const k=RK[x.kind]||RK.traffic,r=P.row(k[0],x.title,[x.road,x.subtitle].filter(Boolean).join(' · '),x.distanceKm!=null?kmText(x.distanceKm):'',()=>M.show(x.kind+x.id,14));r.querySelector('.neo-rowi').style.color=k[1];list.append(r)}
  src.textContent=[snap.source,snap.fetchedAt?t('updated',{t:hm(Date.parse(snap.fetchedAt))}):''].filter(Boolean).join(' · ');
  M.draw(S.at,Math.max(8,Math.min(45,...rows.slice(0,8).map(x=>x.distanceKm||0).concat(8))),{pins:[{...me(),r:8},...rows.slice(0,200).map(x=>({lat:x.lat,lon:x.lon,key:x.kind+x.id,icon:(RK[x.kind]||RK.traffic)[0],cls:'small',color:(RK[x.kind]||RK.traffic)[1],title:x.title,text:[x.road,x.subtitle].filter(Boolean).join(' · ')}))]})};
 const load=f=>{list.replaceChildren(wait());return(S.road?Promise.resolve(S.road):engine().then(e=>e.road({lat:S.at.lat,lon:S.at.lon,country:S.at.cc,city:S.at.city},f))).then(r=>{S.road=r;if(live(root,n))paint()},()=>{if(live(root,n))fail(list,()=>load(true))})};
 const again=btn('secondary neo-ib',()=>{S.road=null;load(true)},t('refresh'));again.append(ico('arrows-clockwise'));
 root.replaceChildren(stats,grid(M.box,side(add(E('div','neo-listhead'),E('strong','',t('ex_road')),E('span','neo-grow'),again),list,src)));M.draw(S.at,20,{pins:[{...me(),r:8}]});load();
}

/* ---------- Borders ---------- */
function border(root,n){
 const list=E('div','neo-scroll tall'),flag=c=>/^[A-Z]{2}$/.test(c)?String.fromCodePoint(...[...c].map(x=>127397+x.charCodeAt(0))):c;
 const W=k=>({noData:t('noReport'),suspended:t('closedWord'),trafficHeavy:t('heavy'),trafficNormal:t('normal'),min:'min',queue:t('queue'),joint:t('bothSides'),huSide:'HU',bgGeneral:'BG',bgPoint:'BG',side:''})[k]||k;
 const paint=e=>{const rows=S.borders.filter(r=>r.km!=null&&r.km<=300);list.replaceChildren();if(!rows.length)list.append(E('p','neo-empty1',t('noBorders')));
  const lvl=x=>x.level<0?'':x.level>=60?'bad':x.level>=30?'warn':'ok';
  for(const r of rows.slice(0,40)){const c=E('article','neo-border'),h=btn('neo-stophead',()=>M.show(r.border.id,11));add(h,ico('flag'),add(E('span','neo-rowt'),E('strong','',r.border.name),E('small','',r.border.countries.map(flag).join(' ↔ '))),E('span','neo-rowv',kmText(r.km)));c.append(h);
   for(const s of r.sides)c.append(add(E('div','neo-sideway'),E('span','',flag(s.direction.from)+' '+s.direction.from+' → '+flag(s.direction.to)+' '+s.direction.to),E('b',lvl(s),e.waitLabel(s.wait,W)),E('small','',s.wait?[e.waitSource(s.wait,W),s.wait.observedAt?hm(s.wait.observedAt):''].filter(Boolean).join(' · '):'')));list.append(c)}
  M.draw(S.at,Math.max(20,Math.min(160,(rows[2]||rows[0]||{km:60}).km*1.15)),{pins:[{...me(),r:8},...rows.slice(0,60).map(r=>{const w=Math.max(...r.sides.map(x=>x.level));return{lat:r.lat,lon:r.lon,key:r.border.id,icon:'flag',color:w>=60?'#ff4f6d':w>=30?'#ff9a3c':w>=0?'#1fae6b':'#6b74a8',title:r.border.name,text:r.sides.map(x=>x.direction.from+'→'+x.direction.to+' '+e.waitLabel(x.wait,W)).join(' · ')}})]})};
 const load=()=>{list.replaceChildren(wait());return engine().then(async e=>{S.borders||=await e.borders({lat:S.at.lat,lon:S.at.lon,country:S.at.cc});if(live(root,n))paint(e)}).catch(()=>{if(live(root,n))fail(list,load)})};
 const again=btn('secondary neo-ib',()=>{S.borders=null;load()},t('refresh'));again.append(ico('arrows-clockwise'));
 root.replaceChildren(grid(M.box,side(add(E('div','neo-listhead'),E('strong','',t('bordersHead')),E('span','neo-grow'),again),list)));M.draw(S.at,90,{pins:[{...me(),r:8}]});load();
}

/* ---------- Fuel ---------- */
function fuel(root,n){
 const list=E('div','neo-scroll tall'),nat=E('div'),sorts=E('div','neo-chips mini');
 const num=(v,c)=>v.toLocaleString(window.LDPNeoText.num(),{minimumFractionDigits:2,maximumFractionDigits:3})+(c?' '+c:'');
 const paint=()=>{const {near,national}=S.fuel,st=(near?.stations||[]).filter(s=>N.okPoint(s.lat,s.lon)||s.name),price=s=>s.diesel??s.e10??s.gasoline;
  nat.replaceChildren();if(national){const s=P.panel('gas-pump',t('nationalFuel')+' · '+national.country,'amber'),g=E('div','neo-prices');for(const [k,l] of [['diesel','Diesel'],['petrol95','Eurosuper 95'],['petrol98','Super 98'],['lpg','LPG']])if(national[k])g.append(add(E('div'),E('span','',l),E('strong','',num(Number(national[k].price),national[k].currency))));add(s,g,E('p','neo-sub',[t(national.mode==='REGULATED'?'avgPrice':'maxPrice'),national.sourceLabel,national.sourceDate].filter(Boolean).join(' · ')));nat.append(s)}
  const priced=st.some(s=>price(s)!=null);sorts.replaceChildren(...(priced?[['km','nearestW'],['price','cheapestW']].map(([k,l])=>chip(t(l),S.fuelSort===k,()=>{S.fuelSort=k;paint()})):[]));
  st.sort((a,b)=>S.fuelSort==='price'&&priced?(price(a)??99)-(price(b)??99):(a.distanceKm??99)-(b.distanceKm??99));list.replaceChildren();if(!st.length){if(near)list.append(E('p','neo-empty1',t('nothingNear',{km:25})));else fail(list,()=>{S.fuel=null;load()})}
  for(const s of st.slice(0,60)){const r=E('article','neo-placerow'),b=btn('neo-placemain',()=>M.show('f'+s.id)),i=E('span','neo-pin');i.style.background='#ff7a2c';i.append(ico('gas-pump'));const p=[['Diesel',s.diesel],['E5',s.gasoline],['E10',s.e10]].filter(x=>x[1]!=null).map(x=>x[0]+' '+num(x[1])).join(' · ');
   add(b,i,add(E('span','neo-rowt'),E('strong','',s.name),E('small','',[s.address,s.city].filter(Boolean).join(', ')),p?E('small','price',p):null,s.isOpen===false?E('small','hours',t('closedWord')):null),s.distanceKm!=null?E('span','neo-rowv',kmText(s.distanceKm)):null);
   add(r,b);if(N.okPoint(s.lat,s.lon))r.append(add(E('div','neo-acts'),act('path',t('routeHere'),()=>window.LDPNeoRoute.to({lat:s.lat,lon:s.lon,label:[s.name,s.address,s.city].filter(Boolean).join(', ')})),gmaps(s.lat,s.lon)));list.append(r)}
  if(near?.source)list.append(E('p','neo-sub',t('source')+': '+near.source));
  M.draw(S.at,Math.max(2,Math.min(20,...st.slice(0,10).map(s=>s.distanceKm||0).concat(3))),{pins:[{...me(),r:8},...st.slice(0,100).map(s=>({lat:s.lat,lon:s.lon,key:'f'+s.id,icon:'gas-pump',color:'#ff7a2c',title:s.name,text:price(s)!=null?'Diesel '+(s.diesel!=null?num(s.diesel):'—'):''}))]})};
 const load=()=>{list.replaceChildren(wait());return(S.fuel?Promise.resolve(S.fuel):engine().then(e=>e.fuel({lat:S.at.lat,lon:S.at.lon,country:S.at.cc,city:S.at.city}))).then(r=>{S.fuel=r;if(live(root,n))paint()},()=>{if(live(root,n))fail(list,load)})};
 root.replaceChildren(nat,grid(M.box,side(add(E('div','neo-listhead'),E('strong','',t('stationsNear')),E('span','neo-grow'),sorts),list)));M.draw(S.at,5,{pins:[{...me(),r:8}]});load();
}

/* ---------- Reachability ---------- */
function reach(root,n){
 const msg=E('p','neo-sub'),opt=E('div','neo-chips'),mins=E('div','neo-chips');
 const paint=()=>{opt.replaceChildren(...[['auto','car','byCar'],['bicycle','bicycle','byBike'],['pedestrian','person-simple-walk','onFoot']].map(([k,i,l])=>chip(t(l),S.reachMode===k,()=>{S.reachMode=k;go()},i)));mins.replaceChildren(...[10,15,30,45,60].map(v=>chip(v+' min',S.reachMin===v,()=>{S.reachMin=v;go()})))};
 const go=async()=>{paint();msg.textContent=t('calculating');const m=S.reachMode,v=S.reachMin;try{const r=await(await engine()).reach(S.at,m,v);if(!live(root,n)||m!==S.reachMode||v!==S.reachMin)return;if(!r.polygon?.length)throw Error();msg.textContent=t('reachText',{n:v})+(r.quality==='approximate'?' · '+t('estimate'):'')+(r.provider?' · '+r.provider:'');M.draw(S.at,10,{fit:true,areas:[{points:r.polygon.map(p=>[p.latitude,p.longitude])}],pins:[{...me(),r:9}]})}catch(_){if(live(root,n))msg.textContent=t('srcFail')}};
 root.replaceChildren(opt,mins,msg,M.box);M.box.classList.add('big');M.draw(S.at,10,{pins:[{...me(),r:9}]});go();
}
function look(){const h=document.getElementById('neoExplore');if(!h){if(M){turn++;M.kill();M=null}return}if(h.dataset.on||!N.ready())return;h.dataset.on='1';start(h)}
new MutationObserver(look).observe(content,{childList:true});look();
})();
