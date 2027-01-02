/* LifeDashPro Web 2.0: Family, Air Traffic and Hazards pages. Read-only views. */
(()=>{
'use strict';
const N=window.LDPNeo,{E,ico,add,btn,t,fmt,day,isoDay,B}=N;
const content=document.getElementById('content');
let map=null,mapHost=null;
function killMap(){if(map){try{map.remove()}catch(_){}}map=null;mapHost=null}
let lib=null;
function leaflet(){
 if(window.L?.map)return Promise.resolve(window.L);
 return lib||=new Promise((ok,no)=>{
  if(!document.querySelector('link[data-world-leaflet]')){const l=document.createElement('link');l.rel='stylesheet';l.dataset.worldLeaflet='true';l.href='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';document.head.append(l)}
  const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';s.dataset.worldLeaflet='true';
  s.onload=()=>window.L?.map?ok(window.L):no(Error('map'));s.onerror=()=>no(Error('map'));document.head.append(s);
 }).catch(e=>{lib=null;throw e});
}
async function drawMap(box,p,km,put){
 const L=await leaflet();if(!box.isConnected)return;killMap();
 const dlat=km/111,dlon=dlat/Math.max(.2,Math.cos(p.lat*Math.PI/180));
 map=L.map(box,{scrollWheelZoom:false,zoomControl:true}).fitBounds([[p.lat-dlat,p.lon-dlon],[p.lat+dlat,p.lon+dlon]]);mapHost=box;
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:'© OpenStreetMap contributors'}).addTo(map);
 L.circleMarker([p.lat,p.lon],{radius:7,color:'#fff',weight:2,fillColor:'#ff3fb4',fillOpacity:1}).addTo(map).bindTooltip(N.placeName(p));
 put(L,map);setTimeout(()=>map&&mapHost===box&&map.invalidateSize(),60);
}
const tip=(a,b)=>add(E('div'),E('strong','',a),E('div','',b));
const stat=(label,value)=>add(E('div','neo-stat neo-edge'),E('span','',label),E('strong','',value));
const panel=(icon,title,tone)=>add(E('section','neo-card neo-edge'),add(E('header','neo-h'),add(E('span','neo-hi '+(tone||'')),ico(icon)),E('h3','',title)));
const row=(icon,a,b,c,fn)=>{const r=fn?btn('neo-row',fn):E('div','neo-row');return add(r,add(E('span','neo-rowi'),Object.hasOwn(window.LDPNeoAssets.I,icon)?ico(icon):E('b','',icon)),add(E('span','neo-rowt'),E('strong','',a),b?E('small','',b):null),c?E('span','neo-rowv',c):null)};
const nice=d=>{const k=day(d);return k?fmt({day:'numeric',month:'short',year:'numeric'},new Date(k+'T12:00:00')):''};
const time=x=>fmt({day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'},new Date(x));
const needCity=host=>{const b=btn('primary',()=>N.go('profile'));b.textContent=t('setCity');host.replaceChildren(add(E('div','neo-empty'),b))};

/* Family */
function toBirthday(v){const k=day(v);if(!k)return null;const n=new Date();n.setHours(12,0,0,0);const [,m,d]=k.split('-').map(Number);let x=new Date(n.getFullYear(),m-1,d,12);if(x<n)x=new Date(n.getFullYear()+1,m-1,d,12);return Math.round((x-n)/864e5)}
function family(host){
 const b=B(),people=b.data('family_members'),tasks=b.data('family_tasks').filter(x=>!N.isDone(x)).sort((a,z)=>(day(a.dueDate)||'9').localeCompare(day(z.dueDate)||'9'));
 const grid=E('div','neo-people');
 for(const m of people){
  const pic=String(m.avatar||''),short=pic&&[...pic].length<=4,n=toBirthday(m.birthday);
  add(grid,add(E('article','neo-person neo-edge'),E('div','neo-face',short?pic:String(m.name||'?').trim().charAt(0).toUpperCase()),E('strong','',m.name||'—'),E('small','',[m.relation,m.city].filter(Boolean).join(' · ')),
   n===null?null:add(E('span','neo-bday'+(n<=14?' soon':'')),ico('cake'),n===0?t('birthdayToday'):t('birthdayIn',{n}))));
 }
 if(!people.length)grid.append(E('p','neo-empty',t('noMembers')));
 const T1=panel('check-square',t('tasksOpen',{n:tasks.length}),'green'),plus=btn('neo-link',()=>b.open('tasks'));plus.textContent='＋ '+t('newTask');T1.querySelector('header').append(E('span','neo-grow'),plus);
 if(!tasks.length)T1.append(E('p','neo-empty1',t('tasksDone')));
 const now=isoDay(new Date());for(const x of tasks.slice(0,40)){const d=day(x.dueDate);T1.append(row('check-square',x.title||'—',[x.assignedTo,d&&d<now?t('overdue'):''].filter(Boolean).join(' · '),nice(x.dueDate),()=>b.open('tasks',x.id)))}
 const ev=b.data('family_events').filter(x=>day(x.date)).sort((a,z)=>day(a.date).localeCompare(day(z.date))),up=ev.filter(x=>day(x.date)>=now),T2=panel('calendar-dots',t('events'),'pink');
 if(!up.length)T2.append(E('p','neo-empty1',t('none')));for(const x of up.slice(0,20))T2.append(row('calendar-blank',x.title||'—',x.type||'',nice(x.date)));
 const mo=b.data('family_moments').sort((a,z)=>day(z.date).localeCompare(day(a.date))),T3=panel('note',t('moments'),'amber');
 if(!mo.length)T3.append(E('p','neo-empty1',t('none')));for(const x of mo.slice(0,20))T3.append(row(x.emoji||'note',x.title||'—',x.note||'',nice(x.date)));
 host.replaceChildren(grid,add(E('div','neo-two'),T1,add(E('div','neo-stack'),T2,T3)));
}

/* Air traffic */
async function air(host){
 host.replaceChildren(E('p','neo-empty',t('loading')));
 let p;try{p=await N.place()}catch(_){}
 if(!host.isConnected)return;if(!p)return needCity(host);
 const KM=100;let d;
 try{d=await N.cached('air|'+p.lat.toFixed(2)+','+p.lon.toFixed(2),12e4,()=>window.LifeDashWorldBridge.air({lat:p.lat,lon:p.lon,radiusKm:KM}))}catch(_){}
 if(!host.isConnected)return;
 const again=btn('secondary',()=>{N.drop('air|');air(host)});again.textContent='↻ '+t('refresh');
 if(!d){host.replaceChildren(add(E('div','neo-empty'),E('p','',t('srcFail')),again));return}
 const rows=d.aircraft.filter(x=>N.okPoint(x.latitude,x.longitude)).map(x=>({name:String(x.callsign||x.registration||x.icao24||'—').trim(),op:String(x.operator||''),alt:N.num(x.geoAltitude??x.baroAltitude),v:N.num(x.velocity),dir:N.num(x.trueTrack)||0,km:N.num(x.distanceKm)??N.far(p.lat,p.lon,x.latitude,x.longitude),lat:+x.latitude,lon:+x.longitude,ground:x.onGround===true||/ground/i.test(String(x.status||''))})).sort((a,z)=>a.km-z.km);
 const fly=rows.filter(x=>!x.ground),max=k=>fly.reduce((a,x)=>x[k]!==null&&x[k]>a?x[k]:a,0);
 const n0=v=>Math.round(v).toLocaleString(window.LDPNeoText.num());
 const box=E('div','neo-map neo-edge'),list=panel('airplane-tilt',t('air')+' · '+rows.length,'teal');
 const text=x=>[x.op,x.ground?t('onGround'):x.alt===null?'':n0(x.alt)+' m',x.v===null?'':n0(x.v*3.6)+' km/h'].filter(Boolean).join(' · ');
 if(!rows.length)list.append(E('p','neo-empty1',t('noAir')));
 const marks=new Map();const scroll=E('div','neo-scroll');list.append(scroll);
 for(const x of rows.slice(0,120))scroll.append(row('airplane-tilt',x.name,text(x),Math.round(x.km)+' km',()=>{const m=marks.get(x);if(m&&map){map.setView([x.lat,x.lon],10);m.openTooltip();box.scrollIntoView({block:'center',behavior:'smooth'})}}));
 host.replaceChildren(add(E('div','neo-bar'),E('p','',t('airSub',{km:KM,c:N.placeName(p)})),E('span','neo-grow'),E('small','',t('updated',{t:fmt({hour:'2-digit',minute:'2-digit'},new Date(d.queriedAt||Date.now()))})),again),
  add(E('div','neo-stats'),stat(t('inAir'),fly.length),stat(t('onGround'),rows.length-fly.length),stat(t('highest'),max('alt')?n0(max('alt'))+' m':'—'),stat(t('fastest'),max('v')?n0(max('v')*3.6)+' km/h':'—')),
  add(E('div','neo-mapgrid'),box,list));
 drawMap(box,p,KM,(L,m)=>{for(const x of rows){const i=ico('airplane-tilt');const s=E('span','neo-plane'+(x.ground?' ground':''));i.style.transform='rotate('+(x.dir-45)+'deg)';s.append(i);
  marks.set(x,L.marker([x.lat,x.lon],{icon:L.divIcon({html:s,className:'',iconSize:[24,24]})}).addTo(m).bindTooltip(tip(x.name,text(x))))}}).catch(()=>{if(box.isConnected)box.replaceChildren(E('p','neo-empty',t('srcFail')))});
}

/* Hazards */
async function hazards(host){
 host.replaceChildren(E('p','neo-empty',t('loading')));let p,h;
 try{p=await N.place();if(!host.isConnected)return;if(!p)return needCity(host);h=await N.hazards(p)}catch(_){}
 if(!host.isConnected)return;
 const again=btn('secondary',()=>{N.drop('hz|');N.drop('wx|');hazards(host)});again.textContent='↻ '+t('refresh');
 if(!h){host.replaceChildren(add(E('div','neo-empty'),E('p','',t('srcFail')),again));return}
 const L0=h.limits,box=E('div','neo-map neo-edge');
 const sec=(icon,tone,title,sub,data,fill)=>{const s=panel(icon,title,tone);s.append(E('p','neo-sub',sub));if(data===null)s.append(E('p','neo-empty1',t('srcFail')));else if(!fill(s))s.append(add(E('p','neo-okline'),ico('shield-check-fill'),t('none')));return s};
 const q=sec('pulse','violet',t('quakes'),t('quakesSub',{m:L0.mag,km:L0.qkm}),h.quakes,s=>{h.quakes.slice(0,12).forEach(x=>s.append(row('pulse','M '+x.mag.toFixed(1)+' · '+x.title,time(x.at),x.km+' km')));return h.quakes.length});
 const f=sec('flame','amber',t('fires'),t('firesSub',{km:L0.fkm}),h.fires,s=>{h.fires.slice(0,12).forEach(x=>s.append(row('flame',x.km+' km',[x.at?time(x.at):'',x.sat].filter(Boolean).join(' · '))));if(h.fires.length)s.append(E('p','neo-sub',t('firesNote')));return h.fires.length});
 const w=sec('wind','blue',t('storms'),t('stormsSub'),h.storm,s=>{if(h.storm.thunder){const r=row('warning',t('wStorm'));r.classList.add('warn');s.append(r)};if(h.storm.gust!==null){const r=row('wind',t('gust',{n:h.storm.gust}));if(h.storm.gust>=75)r.classList.add('warn');s.append(r)}return h.storm.on||h.storm.gust!==null});
 const ok=!h.count;
 host.replaceChildren(add(E('div','neo-bar'),add(E('span','neo-shield '+(h.count?'warn':h.failed?'wait':'ok')),ico(h.count?'warning':'shield-check-fill')),add(E('div'),E('strong','',ok?t(h.failed===3?'srcFail':'noHazards'):t('hazardsFound',{n:h.count})),E('small','',[h.failed?t('partial'):ok?t('allClear'):'',N.placeName(p)].filter(Boolean).join(' · '))),E('span','neo-grow'),again),
  add(E('div','neo-three'),q,f,w),box);
 drawMap(box,p,Math.min(L0.qkm,(h.quakes||[]).length?L0.qkm:L0.fkm*1.3),(L,m)=>{
  L.circle([p.lat,p.lon],{radius:L0.fkm*1000,color:'#ff9a3c',weight:1,fillOpacity:.04}).addTo(m);
  for(const x of h.quakes||[])L.circleMarker([x.lat,x.lon],{radius:4+x.mag*1.6,color:'#fff',weight:1,fillColor:'#9a4bff',fillOpacity:.85}).addTo(m).bindTooltip(tip('M '+x.mag.toFixed(1),x.title));
  for(const x of (h.fires||[]).slice(0,400))L.circleMarker([x.lat,x.lon],{radius:5,color:'#fff',weight:1,fillColor:'#ff6a2c',fillOpacity:.9}).addTo(m).bindTooltip(tip(t('fires'),x.at?time(x.at):''));
 }).catch(()=>{if(box.isConnected)box.replaceChildren(E('p','neo-empty',t('srcFail')))});
}
/* Finance: the month card at the top of the existing Finance page */
function budget(host){
 const f=window.LDPNeoFinance.summary(),M=v=>N.money(v,f.base),line=(k,v,cls)=>add(E('div','neo-bl'),E('span','',t(k)),E('b',cls||'',v));
 if(!f.count&&!f.notesLeftOut){host.replaceChildren(E('p','neo-empty1',t('noFinance')));return}
 const s=panel('currency-circle-dollar',t('budget')+' · '+fmt({month:'long',year:'numeric'},new Date()),'green');s.classList.add('neo-budget');
 const col=(k,v,cls)=>add(E('div',cls),E('span','',t(k)),E('strong','',v));
 add(s,add(E('div','neo-budgetmain'),E('p','',t('wholeMonth')),add(E('div','neo-budget3'),col('balance',M(f.month.balance),'big'),col('income','+'+M(f.month.income),'up'),col('expenses','−'+M(f.month.expense),'down'))),
  add(E('div','neo-budgetrows'),line('untilToday','+'+M(f.soFar.income)+' / −'+M(f.soFar.expense)),line('thisYear',M(f.year.balance),f.year.balance<0?'down':'up'),line('totalBalance',M(f.total),f.total<0?'down':'up'),f.saved?line('afterGoals',M(f.total-f.saved)):null,f.month.unpaid?line('unpaidSum',M(f.month.unpaid),'warn'):null));
 if(f.notesLeftOut)s.append(E('p','neo-sub',t('notesOff',{n:f.notesLeftOut})));if(f.unconverted)s.append(E('p','neo-sub',t('noRate',{n:f.unconverted})));
 host.replaceChildren(s);
}
document.addEventListener('neo:rates',()=>{const h=document.getElementById('financeMonthCardV120');if(h)budget(h)});
/* Today and the next 5 days, same list as on the phone */
function days(host){
 const D=window.LDPNeoDays,now=D.today(),rows=D.line().filter(x=>x.date>=now&&x.date<=D.plus(5)),by=new Map();
 for(const x of rows)by.set(x.date,[...(by.get(x.date)||[]),x]);if(!by.has(now))by.set(now,[]);
 const bar=E('div','neo-bar'),more=(label,fn)=>{const x=btn('secondary',fn);x.textContent='＋ '+label;return x};
 add(bar,E('span','neo-grow'),more(t('newNote'),()=>B().open('notes')),more(t('newTask'),()=>B().open('tasks')));
 const grid=E('div','neo-days');
 for(const [d,list] of [...by].sort((a,b)=>a[0].localeCompare(b[0]))){
  const when=new Date(d+'T12:00:00'),s=panel('calendar-blank',(d===now?t('todayWord')+' · ':'')+fmt({weekday:'long',day:'numeric',month:'long'},when),d===now?'pink':'violet');
  if(!list.length)s.append(E('p','neo-empty1',t('eventsNone0')));
  for(const x of list){const cash=x.source==='finance'&&Number.isFinite(x.amount),v=cash?(x.cashFlow==='income'?'+':'−')+N.money(Math.abs(x.amount),x.currency||'EUR'):x.time||'';
   const r=row(x.icon||'📅',x.title||'—',[cash?x.time:'',x.paymentStatus&&x.paymentStatus!=='paid'?t('unpaid'):''].filter(Boolean).join(' · '),v,()=>D.open(x));if(cash)r.lastChild.classList.add(x.cashFlow==='income'?'up':'down');s.append(r)}
  grid.append(s)}
 host.replaceChildren(bar,grid);
}
document.addEventListener('neo:agenda',()=>{const h=document.getElementById('neoDays');if(h&&N.ready())days(h)});
document.addEventListener('neo:data',()=>{for(const [id,fn] of [['neoFamily',family],['financeMonthCardV120',budget]]){const h=document.getElementById(id);if(h&&N.ready())fn(h)}});
window.LDPNeoPages=Object.freeze({leaflet,panel,row,tip,needCity});
const MAP={neoDays:days,financeMonthCardV120:budget,neoFamily:family,neoAir:air,neoHazards:hazards};
function look(){if(mapHost&&!mapHost.isConnected)killMap();if(!N.ready())return;for(const [id,fn] of Object.entries(MAP)){const h=document.getElementById(id);if(h&&!h.dataset.on){h.dataset.on='1';fn(h)}}}
new MutationObserver(look).observe(content,{childList:true});look();
})();
