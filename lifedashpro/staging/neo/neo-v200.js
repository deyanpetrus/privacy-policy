/* LifeDashPro Web 2.0: top bar, dock, notifications and the dashboard.
   Shows the signed-in account's own synced records; writes nothing by itself. */
(()=>{
'use strict';
const A=window.LDPNeoAssets,T=window.LDPNeoText,t=T.t;
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const app=$('#appView'),content=$('#content');
const B=()=>window.LifeDashNeoBridge,ready=()=>!app.classList.contains('hidden')&&Boolean(B()?.ready());
const E=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n};
const svg=html=>{const x=document.createElement('template');x.innerHTML=html;return x.content.firstElementChild}; // only for our own static drawings
const ico=(name,cls='')=>svg('<svg class="ni '+cls+'" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">'+A.I[name]+'</svg>');
const add=(p,...k)=>{p.append(...k.filter(x=>x!==null&&x!==undefined&&x!==false));return p};
const btn=(cls,fn,label)=>{const b=E('button',cls);b.type='button';if(label){b.setAttribute('aria-label',label);b.title=label}b.addEventListener('click',fn);return b};
const go=p=>B()?.go(p);
const fmt=T.date;
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const pad=n=>String(n).padStart(2,'0'),isoDay=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const plus=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return isoDay(d)};
/* Dates arrive from Android as 2026-09-01, 2026 09 01, 1.9.2026 or ISO date-times. */
function day(v){
 const s=String(v??'').trim();let y,m,d,x=s.match(/^(\d{4})[-\s/](\d{1,2})[-\s/](\d{1,2})(?!\d)/);
 if(x)[,y,m,d]=x.map(Number);else{x=s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/);if(!x)return'';[,d,m,y]=x.map(Number)}
 if(/T\d.*Z$/.test(s)){const z=new Date(s);if(!isNaN(z))return isoDay(z)}
 const k=new Date(y,m-1,d,12);return k.getFullYear()===y&&k.getMonth()===m-1&&k.getDate()===d?isoDay(k):'';
}
const clock=v=>{const m=String(v||'').match(/(?:^|T)(\d{1,2}):(\d{2})/);return m&&+m[1]<24&&+m[2]<60?pad(m[1])+':'+m[2]:''};
const num=v=>v===''||v===null||v===undefined||!Number.isFinite(Number(v))?null:Number(v);
const isDone=x=>x.done===true||x.done==='true'||x.completed===true||/^(completed|archived|done)$/i.test(String(x.status||''));
async function getJson(url,ms=12000){const c=new AbortController(),k=setTimeout(()=>c.abort(),ms);
 try{const r=await fetch(url,{signal:c.signal});if(!r.ok)throw Error('HTTP '+r.status);return await r.json()}finally{clearTimeout(k)}}
/* One cache per account; emptied on sign-out. */
const cache=new Map();let owner='';
function cached(key,ttl,fn){
 const hit=cache.get(key);if(hit&&(hit.busy||Date.now()-hit.at<(hit.bad?60000:ttl)))return hit.p;
 const e={at:Date.now(),busy:true,bad:false};
 e.p=fn().then(v=>{e.busy=false;e.at=Date.now();return v},x=>{e.busy=false;e.bad=true;e.at=Date.now();throw x});
 cache.set(key,e);return e.p;
}
const drop=prefix=>{for(const k of [...cache.keys()])if(k.startsWith(prefix)&&!cache.get(k).busy)cache.delete(k)};

/* ---------- place: what the phone uses, otherwise the profile city ---------- */
const CC={GERMANY:'DE',DEUTSCHLAND:'DE',MACEDONIA:'MK','NORTH MACEDONIA':'MK','МАКЕДОНИЈА':'MK','СЕВЕРНА МАКЕДОНИЈА':'MK',SERBIA:'RS',SRBIJA:'RS',POLAND:'PL',AUSTRIA:'AT',SWITZERLAND:'CH',BULGARIA:'BG',CROATIA:'HR',SLOVENIA:'SI',ALBANIA:'AL',GREECE:'GR'};
const cc=v=>{const s=String(v||'').trim().toUpperCase();return /^[A-Z]{2}$/.test(s)?s:CC[s]||''};
const okPoint=(a,b)=>num(a)!==null&&num(b)!==null&&Math.abs(a)<=90&&Math.abs(b)<=180&&!(Number(a)===0&&Number(b)===0);
const prefs=()=>B().data('app_preferences')[0]||{};
async function place(){
 const p=prefs(),who=B().person();
 if(p.locationMode==='gps'&&okPoint(p.liveLat,p.liveLon)&&Date.now()-Date.parse(p.liveLocationUpdatedAt||0)<864e5)
  return{lat:+p.liveLat,lon:+p.liveLon,city:String(p.liveCity||who.city||''),cc:cc(p.liveCountry)};
 if(p.locationMode==='manual'&&okPoint(p.selectedLat,p.selectedLon))
  return{lat:+p.selectedLat,lon:+p.selectedLon,city:String(p.selectedCity||''),cc:cc(p.selectedCountry)};
 const city=who.city||String(p.homeCity||'');
 if(city)try{return await cached('geo|'+city+'|'+who.country,864e5,async()=>{
   const lang=/[\u0400-\u04ff]/.test(city)?(T.code()==='bg'?'bg':'mk'):'en';
   let r=(await getJson('https://geocoding-api.open-meteo.com/v1/search?count=10&format=json&language='+lang+'&name='+encodeURIComponent(city))).results||[];
   const want=cc(who.country),x=r.find(q=>q.country_code===want)||r[0];
   if(!x)throw Error('city');return{lat:x.latitude,lon:x.longitude,city,cc:x.country_code||want};
 })}catch(_){if(!okPoint(p.lat,p.lon))throw _}
 if(okPoint(p.lat,p.lon))return{lat:+p.lat,lon:+p.lon,city:String(p.homeCity||city||''),cc:cc(p.country||who.country)};
 return null;
}
const placeName=p=>[p.city,p.cc].filter(Boolean).join(', ');
const where=p=>p.lat.toFixed(2)+','+p.lon.toFixed(2);
function sky(code,isDay=true){
 const n=isDay?'':'N';
 if(code<=1)return['clear'+n,'wClear'];if(code===2)return['partly'+n,'wPartly'];if(code===3)return['cloudy','wCloudy'];
 if(code===45||code===48)return['fog','wFog'];if((code>=71&&code<=77)||code===85||code===86)return['snow','wSnow'];
 if(code>=95)return['storm','wStorm'];if(code>=51)return['rain','wRain'];return['cloudy','wCloudy'];
}
const weather=p=>cached('wx|'+where(p),9e5,async()=>{
 const d=await getJson('https://api.open-meteo.com/v1/forecast?latitude='+p.lat+'&longitude='+p.lon+'&current=temperature_2m,weather_code,is_day&hourly=weather_code,wind_gusts_10m&daily=temperature_2m_max,temperature_2m_min&forecast_days=2&timezone=auto');
 if(num(d?.current?.temperature_2m)===null)throw Error('weather');
 const now=String(d.current.time||'').slice(0,13),from=Math.max(0,(d.hourly?.time||[]).findIndex(x=>x.slice(0,13)>=now));
 const part=k=>(d.hourly?.[k]||[]).slice(from,from+24).map(Number).filter(Number.isFinite);
 return{temp:Math.round(d.current.temperature_2m),code:+d.current.weather_code,day:d.current.is_day!==0,
  hi:num(d.daily?.temperature_2m_max?.[0]),lo:num(d.daily?.temperature_2m_min?.[0]),
  gust:part('wind_gusts_10m').length?Math.round(Math.max(...part('wind_gusts_10m'))):null,thunder:part('weather_code').some(c=>c>=95)};
});
const far=(a,b,c,d)=>{const r=Math.PI/180,q=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 12742*Math.asin(Math.min(1,Math.sqrt(q)))};
/* The phone's own alert distances are used when they are set. */
const limits=()=>{const p=prefs(),q=num(p.earthquakeRadiusKm),m=num(p.earthquakeMinMagnitude),f=num(p.fireRadiusKm);
 return{qkm:q&&q>0&&q<=1000?q:250,mag:m&&m>=1&&m<=8?m:3,fkm:f&&f>0&&f<=300?f:50}};
async function hazards(p){
 const L=limits(),key='hz|'+where(p)+'|'+[L.qkm,L.mag,L.fkm];
 const q=cached(key+'|q',9e5,async()=>{
  const u=new URLSearchParams({format:'geojson',starttime:new Date(Date.now()-864e5).toISOString(),latitude:p.lat,longitude:p.lon,maxradiuskm:L.qkm,minmagnitude:L.mag,orderby:'time',limit:'60'});
  const d=await getJson('https://earthquake.usgs.gov/fdsnws/event/1/query?'+u,14000);if(!Array.isArray(d?.features))throw Error('usgs');
  return d.features.map(f=>({lat:f.geometry?.coordinates?.[1],lon:f.geometry?.coordinates?.[0],mag:Number(f.properties?.mag),title:String(f.properties?.place||''),at:f.properties?.time}))
   .filter(x=>okPoint(x.lat,x.lon)).map(x=>({...x,km:Math.round(far(p.lat,p.lon,x.lat,x.lon))}));
 });
 const f=cached(key+'|f',18e5,async()=>{
  const a=L.fkm/111,b=a/Math.max(.2,Math.cos(p.lat*Math.PI/180));let k;
  const rows=await Promise.race([window.LifeDashWorldBridge.fires({minLat:p.lat-a,maxLat:p.lat+a,minLon:p.lon-b,maxLon:p.lon+b}),new Promise((_,no)=>{k=setTimeout(()=>no(Error('timeout')),28000)})]).finally(()=>clearTimeout(k));
  return rows.map(x=>({lat:+x.lat,lon:+x.lon,at:Date.parse(x.observedAt)||null,sat:String(x.satellite||'')})).filter(x=>okPoint(x.lat,x.lon))
   .map(x=>({...x,km:Math.round(far(p.lat,p.lon,x.lat,x.lon))})).filter(x=>x.km<=L.fkm).sort((a,b)=>a.km-b.km);
 });
 const s=weather(p).then(w=>({gust:w.gust,thunder:w.thunder,on:w.thunder||(w.gust||0)>=75}));
 const [Q,F,S]=await Promise.allSettled([q,f,s]),v=x=>x.status==='fulfilled'?x.value:null;
 const r={quakes:v(Q),fires:v(F),storm:v(S),limits:L};
 r.count=(r.quakes?.length||0)+(r.fires?.length?1:0)+(r.storm?.on?1:0);r.failed=[r.quakes,r.fires,r.storm].filter(x=>!x).length;return r;
}

/* ---------- records ---------- */
function events(){
 const b=B(),out=[];const put=(page,x,date,title,time)=>{const k=day(date);if(k)out.push({page,id:x.id,day:k,title:String(title||'—').slice(0,120),time:clock(time)})};
 for(const n of b.data('notes'))if(!isDone(n))put('notes',n,n.dueDate,n.title,n.dueTime);
 for(const x of b.data('family_tasks'))if(!isDone(x))put('tasks',x,x.dueDate||x.scheduledFor,x.title,x.reminderTime||x.scheduledFor);
 for(const r of b.data('manual_reminders'))if(!isDone(r))put('today',r,r.date||r.dueDate||r.scheduledFor,r.title||r.text,r.time||r.scheduledFor);
 for(const e of b.data('family_events'))put('family',e,e.date,e.title,e.time);
 return out.sort((a,z)=>(a.day+(a.time||'99')).localeCompare(z.day+(z.time||'99')));
}
const DATES=[['insuranceExpires','insurance'],['registrationExpires','registration'],['technicalExpires','technical']];
function vehicleCheck(){
 const soon=plus(30),now=isoDay(new Date()),out=[];let dated=0;
 for(const v of B().data('vehicles')){
  const name=v.name||[v.brand,v.model].filter(Boolean).join(' ')||t('vehicles');
  for(const [k,label] of DATES){const d=day(v[k]);if(!d)continue;dated++;if(d<=soon)out.push({page:'vehicles',title:name,day:d,note:t(label),late:d<now})}
  const a=num(v.currentKm),b=num(v.nextServiceKm);if(a!==null&&b){dated++;if(a>=b)out.push({page:'vehicles',title:name,day:'',note:t('service'),late:true})}
 }
 return{items:out,dated};
}
/* Three groups, like the notification centre on the phone: what waits, today, and the next 10 days. */
function notices(){
 const D=window.LDPNeoDays,now=isoDay(new Date()),soon=plus(30),wait=[],have=new Set();
 const cash=x=>x.source==='finance'&&Number.isFinite(x.amount)?(x.cashFlow==='income'?'+':'−')+money(Math.abs(x.amount),x.currency||'EUR'):'';
 const item=(x,note,late)=>({page:D.pageOf(x),title:x.title,day:x.date,note,late,src:x});
 for(const e of events())if(e.day<now&&e.day>=plus(-60))wait.push({page:e.page,title:e.title,day:e.day,note:t('overdue'),late:true,open:{id:e.id}});
 for(const u of window.LDPNeoFinance.unpaid(now)){const f=u.row.raw;if(u.date<now)wait.push({page:'finance',title:f.description||f.category||t('finance'),day:u.date,note:t('unpaid')+' · '+money(Number(f.amount)||0,f.currency||'EUR'),late:true,open:{id:f.id}})}
 for(const d of B().data('documents')){const x=day(d.expiresAt||d.expiryDate||d.expirationDate||d.validUntil);if(x&&x<=soon)wait.push({page:'documents',title:d.name||d.title||t('dDocuments'),day:x,note:t('expires'),late:x<now})}
 wait.push(...vehicleCheck().items.map(x=>({...x,note:x.day?x.note+' · '+t('expires').toLowerCase():x.note})));
 wait.sort((a,b)=>(b.day||'9').localeCompare(a.day||'9'));
 const rows=D.line().filter(x=>x.date>=now).map(x=>item(x,[x.time,x.paymentStatus&&x.paymentStatus!=='paid'?t('unpaid'):'',cash(x)].filter(Boolean).join(' · '),false));
 return{wait:wait.slice(0,30),today:rows.filter(x=>x.day===now),next:rows.filter(x=>x.day>now).slice(0,40)};
}
const money=(v,c)=>{try{return new Intl.NumberFormat(T.num(),{style:'currency',currency:c||'EUR'}).format(v)}catch(_){return v.toFixed(2)+' '+c}};
const balance=()=>{const f=window.LDPNeoFinance.summary();return f.count?f:null};

/* ---------- small building blocks ---------- */
function card(cls,icon,title,page,tone){
 const s=E('section','neo-card neo-edge '+cls),h=E('header','neo-h');
 add(h,add(E('span','neo-hi '+(tone||'')),typeof icon==='string'?ico(icon):icon),E('h3','',title),E('span','neo-grow'));
 if(page){const b=btn('neo-arrow',e=>{e.stopPropagation();go(page)},title);b.append(ico('caret-right'));h.append(b);
  s.classList.add('is-link');s.addEventListener('click',e=>{if(!e.target.closest('button,a,input,select'))go(page)})}
 s.append(h);s.head=h;return s;
}
const link=(text,fn,cls='neo-link')=>{const b=btn(cls,fn);add(b,E('span','',text),ico('arrow-square-out'));return b};
function spark(v){
 const a=Math.min(...v),b=Math.max(...v),h=b-a||1,p=v.map((x,i)=>[(i/(v.length-1)*96+2).toFixed(1),(44-(x-a)/h*38).toFixed(1)]);
 return svg('<svg class="neo-spark" viewBox="0 0 100 50" aria-hidden="true"><defs><linearGradient id="nsp" x1="0" x2="1"><stop stop-color="#8f4bff"/><stop offset="1" stop-color="#ff4fc3"/></linearGradient></defs><polyline points="'+p.map(x=>x.join(',')).join(' ')+'" fill="none" stroke="url(#nsp)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>');
}
function wave(){
 let s='';const n=92;for(let i=0;i<n;i++){const x=i/n,e=.18+.82*Math.abs(Math.sin(x*12.6)*Math.sin(x*3.4+.7)),h=3+32*e*(.45+.55*Math.abs(Math.sin(i*2.31)));
  const c=x<.34?'#4a6bff':x<.62?'#9a4bff':'#ff3f9f',o=Math.min(1,Math.min(x,1-x)*9+.12);
  s+='<rect x="'+(i*4)+'" y="'+(20-h/2).toFixed(1)+'" width="2" height="'+h.toFixed(1)+'" rx="1" fill="'+c+'" opacity="'+o.toFixed(2)+'" style="animation-delay:-'+(i*137%1400)+'ms"/>'}
 return svg('<svg class="neo-wave" viewBox="0 0 368 40" preserveAspectRatio="none" aria-hidden="true">'+s+'</svg>');
}

/* ---------- dashboard ---------- */
function hero(){
 const h=new Date().getHours(),who=B().person(),s=E('section','neo-hero neo-edge');
 const l=E('div','neo-hello');add(l,E('p','',t('welcome')),add(E('h1','',who.first||'LifeDashPro'),' ',E('span','neo-wavehand','👋')),
  add(E('p','neo-greet'),E('span','',h<5||h>=18?'🌙':'☀️'),' ',t(h<5||h>=18?'evening':h<12?'morning':'day')));
 const r=E('div','neo-nowbox');r.append(E('p','',cap(fmt({weekday:'long',day:'numeric',month:'short',year:'numeric'},new Date()))));
 const w=E('div','neo-nowwx');w.dataset.wx='hero';r.append(w,E('p','neo-city',''));
 return add(s,l,r);
}
const NEWS_KEY='lifedash_web_neo_news';
function newsCard(){
 const s=card('neo-news',E('i','neo-dot-red'),t('liveNews')),h=s.head,home=cc(B().person().country);
 const all=[...new Set([home,'MK','GR','RS','BG','DE','AL','HR'].filter(Boolean))];let pick='ALL';
 try{const v=localStorage.getItem(NEWS_KEY);if(all.includes(v))pick=v}catch(_){}
 const sel=E('select','neo-select');sel.setAttribute('aria-label',t('allSources'));
 add(sel,new Option(t('allSources'),'ALL'));for(const c of all){let n=c;try{n=new Intl.DisplayNames([T.tag()],{type:'region'}).of(c)}catch(_){}sel.append(new Option(n,c))}sel.value=pick;
 const src=btn('neo-mini',()=>go('news'),t('viewNews'));src.append(ico('link-simple'));
 h.append(add(E('span','neo-selwrap'),sel,ico('caret-down')),src);
 const list=E('div','neo-newslist');
 const load=async()=>{
  list.replaceChildren(...[0,1,2].map(()=>E('div','neo-newsrow is-wait')));const mine=pick;
  const want=pick==='ALL'?[...new Set([...(home&&!['MK','GR','RS'].includes(home)?[home]:[]),'MK','GR','RS'])].slice(0,3):[pick];
  const got=await Promise.allSettled(want.map(c=>cached('news|'+c,48e4,()=>window.LifeDashNewsBridge.news(c,'top'))));
  if(!list.isConnected||mine!==pick)return;
  const packs=got.map((g,i)=>g.status==='fulfilled'?g.value.items.filter(x=>x?.title).map(x=>({...x,cc:want[i]})):[]),items=[];
  for(let i=0;items.length<3&&i<40;i++)for(const p of packs)if(p[i]&&items.length<3)items.push(p[i]);
  list.replaceChildren();
  if(!items.length){const b=btn('secondary',()=>{drop('news|');load()});b.textContent=t('retry');list.append(add(E('div','neo-empty'),E('p','',t('newsFail')),b));return}
  for(const x of items){
   let url='';try{const u=new URL(x.url);if(u.protocol==='https:')url=u.href}catch(_){}
   const a=E(url?'a':'div','neo-newsrow');if(url){a.href=url;a.target='_blank';a.rel='noopener noreferrer'}
   a.title=String(x.title);add(a,E('b','neo-cc cc-'+x.cc,x.cc),E('span','neo-newst',x.title),E('small','',ago(x.publishedAt)),ico('caret-right'));list.append(a);
  }
 };
 sel.addEventListener('change',()=>{pick=sel.value;try{localStorage.setItem(NEWS_KEY,pick)}catch(_){}load()});
 add(s,list,link(t('viewNews'),()=>go('news')));load();return s;
}
function ago(v){const m=(Date.now()-Date.parse(v))/6e4;return!Number.isFinite(m)?'':m<60?T.ago(Math.max(1,Math.round(m)),'minute'):m<1440?T.ago(Math.round(m/60),'hour'):T.ago(Math.round(m/1440),'day')}
/* Radio: saved stations first, otherwise popular Balkan stations. Nothing plays until Play is pressed. */
const radio={list:[],i:0,failed:false,vol:70};const P=()=>window.LifeDashRadioPlayer;
async function stations(){
 const fav=P()?.favorites()||[];if(fav.length)return fav;
 return cached('radio',36e5,async()=>{
  const r=(await Promise.allSettled(['MK','RS','BA','HR'].map(c=>P().byCountry(c)))).map(x=>x.status==='fulfilled'?x.value:[]),out=[];
  for(let i=0;i<8;i++)for(const a of r)if(a[i])out.push(a[i]);if(!out.length)throw Error('radio');return out;
 });
}
function radioCard(){
 const s=card('neo-radio',svg('<svg class="ni" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M8 16a5.700 5.700 0 0 1 0-8M16 8a5.700 5.700 0 0 1 0 8M5 19a10 10 0 0 1 0-14M19 5a10 10 0 0 1 0 14"/></svg>'),t('radio'),'','pink');s.head.querySelector('h3').textContent='Balkan Vibes';
 s.head.append(add(E('span','neo-onair'),E('span','',t('radioLive')),svg('<svg viewBox="0 0 16 14" aria-hidden="true"><path d="M1 9v4M5 5v8M9 8v5M13 1v12" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/></svg>')));
 const art=add(E('div','neo-art'),E('b','','BV'),E('span','','RADIO')),info=E('div','neo-rinfo');
 const name=E('strong','',t('loading')),sub=E('p','',t('radioSub')),tag=E('span','neo-fm','');add(info,name,sub,tag);
 const mk=(cls,icon,label,fn)=>{const b=btn('neo-rb '+cls,fn,label);b.append(ico(icon));return b};
 const play=mk('big','play-fill',t('play'),()=>{const c=radio.list[radio.i],q=P().state();if(!c)return;q.current?.id===c.id?P().toggle():P().play(c)});
 const step=d=>{if(!radio.list.length)return;const on=P().state().playing||P().state().status==='Connecting…'||P().state().status==='Buffering…';radio.i=(radio.i+d+radio.list.length)%radio.list.length;on?P().play(radio.list[radio.i]):draw()};
 const mute=mk('','speaker-high',t('mute'),()=>{const v=P().state().volume;if(v>0){radio.vol=v;P().setVolume(0)}else P().setVolume(radio.vol||70)});
 const ctl=add(E('div','neo-rctl'),mk('','skip-back',t('prev'),()=>step(-1)),play,mk('','skip-forward',t('next'),()=>step(1)),mute);
 add(s,wave(),add(E('div','neo-rbody'),art,add(E('div','neo-rright'),info,ctl)),link(t('openRadio'),()=>go('radio')));
 const draw=()=>{
  if(!s.isConnected&&s.was)return off();s.was=s.isConnected;const q=P().state();
  if(q.current){const k=radio.list.findIndex(x=>x.id===q.current.id);if(k>=0)radio.i=k;else{radio.list.unshift(q.current);radio.i=0}}
  const c=radio.list[radio.i],mine=q.current&&c&&q.current.id===c.id,bad=mine&&/cannot|unavailable|unsupported|needs/i.test(q.status);
  name.textContent=c?c.name:t(radio.failed?'radioFail':'loading');name.title=c?.name||'';
  sub.textContent=bad?t('cantPlay'):mine&&/Connecting|Buffering|Waiting/.test(q.status)?t('connecting'):t('radioSub');sub.classList.toggle('bad',Boolean(bad));
  tag.textContent=c?[c.countrycode||c.country,c.bitrate?c.bitrate+' kbps':c.codec].filter(Boolean).join(' · '):'';tag.hidden=!tag.textContent;
  s.classList.toggle('on',q.playing);play.replaceChildren(ico(q.playing?'pause-fill':'play-fill'));play.title=t(q.playing?'pause':'play');play.setAttribute('aria-label',play.title);
  mute.replaceChildren(ico(q.volume>0?'speaker-high':'speaker-slash'));
 };
 const off=P().onChange(draw);
 stations().then(x=>{radio.failed=false;const c=radio.list[radio.i];radio.list=x.slice();radio.i=Math.max(0,x.findIndex(y=>y.id===c?.id));draw()},()=>{radio.failed=!radio.list.length;draw()});
 draw();return s;
}
function weatherCard(){
 const s=card('neo-wx','cloud',t('weather'),'world');s.head.querySelector('.neo-arrow').remove();
 const b=E('div','neo-wxbody');b.dataset.wx='card';return add(s,b,E('p','neo-wxcity',''));
}
async function fillWeather(root){
 const cells=$$('[data-wx]',root);let p=null,w=null,none=false;
 try{p=await place();if(!p)none=true;else w=await weather(p)}catch(_){}
 if(!root.isConnected)return;
 for(const c of cells){
  const big=c.dataset.wx==='hero',city=c.nextElementSibling;c.replaceChildren();city.replaceChildren();
  if(w){const [pic,label]=sky(w.code,w.day);
   c.append(svg(A.wx[pic]));
   if(big){c.append(E('strong','',w.temp+'°C'));c.title=t(label)}
   else c.append(add(E('div'),E('strong','',w.temp+'°C'),E('small','',t(label))),add(E('div','neo-hilo'),E('span','',w.hi===null?'':'H: '+Math.round(w.hi)+'°C'),E('span','',w.lo===null?'':'L: '+Math.round(w.lo)+'°C')));
   if(!big)city.append(ico('map-pin'));city.append(placeName(p));
  }else if(none){const b=btn('neo-link',()=>go('profile'));b.textContent=t('setCity');c.append(b)}
  else c.append(E('small','',t('wFail')));
 }
}
function hazardCard(){
 const s=card('neo-haz','shield-plus',t('hazards'),'hazards','amber'),b=E('div','neo-hazbody');s.append(b);
 const show=(cls,icon,a,c)=>b.replaceChildren(add(E('span','neo-shield '+cls),ico(icon)),add(E('div'),E('strong','',a),E('small','',c)));
 show('wait','shield-check-fill',t('loading'),'');
 (async()=>{try{const p=await place();if(!p){show('wait','shield-check-fill',t('setCity'),'');return}
   const h=await hazards(p);if(!s.isConnected)return;
   const names=[h.quakes?.length&&t('quakes'),h.fires?.length&&t('fires'),h.storm?.on&&t('storms')].filter(Boolean).join(', ');
   if(h.count)show('warn','warning',t('hazardsFound',{n:h.count}),names);
   else if(h.failed===3)show('wait','shield-check-fill',t('srcFail'),'');
   else show(h.failed?'wait':'ok','shield-check-fill',t('noHazards'),t(h.failed?'partial':'allClear'));
  }catch(_){if(s.isConnected)show('wait','shield-check-fill',t('srcFail'),'')}})();
 return s;
}
function todayCard(){
 const s=card('neo-today','calendar-blank',t('today5'),'today','pink');s.head.querySelector('.neo-arrow').remove();
 const c=btn('neo-mini',()=>go('calendar'),t('dCalendar'));c.append(ico('calendar-dots'));s.head.append(c);
 const D=window.LDPNeoDays,now=D.today(),all=D.line().filter(e=>e.date>=now&&e.date<=D.plus(5)),td=all.filter(e=>e.date===now),rows=[...td,...all.filter(e=>e.date>now)];
 s.append(E('p','neo-accent',td.length?t('eventsToday',{n:td.length})+(all.length>td.length?' · '+t('moreNext',{n:all.length-td.length}):''):all.length?t('eventsNext',{n:all.length}):t('eventsNone')));
 const u=E('ul','neo-evs');for(const e of rows.slice(0,2)){const b=btn('neo-evb',x=>{x.stopPropagation();D.open(e)});add(b,E('span','',e.title),E('time','',e.date===now?e.time||t('todayWord'):fmt({day:'numeric',month:'short'},new Date(e.date+'T12:00:00'))));u.append(add(E('li'),b))}
 return add(s,u);
}
function financeCard(){
 const s=card('neo-fin','currency-circle-dollar',t('finance'),'finance','green'),f=balance();
 if(!f)return add(s,E('p','neo-empty1',t('noFinance')));
 const box=E('div'),c=f.change;add(box,E('p','',t('totalBalance')),E('strong','',money(f.total,f.base)));
 if(c!==null&&Math.abs(c)<1000)box.append(add(E('small'),E('b',c<0?'down':'up',(c>=0?'+':'−')+Math.abs(c).toLocaleString(T.num(),{maximumFractionDigits:1,minimumFractionDigits:1})+'%'),' ',t('vsLast')));
 const m=add(E('small','neo-finmonth'),E('span','',cap(fmt({month:'short'},new Date()))+': '),E('b','up','+'+money(f.month.income,f.base)),' ',E('b','down','−'+money(f.month.expense,f.base)));m.title=t('wholeMonth');box.append(m);
 if(f.first)s.title=t('balanceHint',{m:fmt({month:'long',year:'numeric'},new Date(f.first+'T12:00:00'))});
 return add(s,add(E('div','neo-finbody'),box,spark(f.line)));
}
function tile(cls,icon,title,page,tone,a,b,art){const s=card('neo-tile '+cls,icon,title,page,tone);return add(s,add(E('div','neo-tt'),E('p','',a),E('small','',b)),add(E('div','neo-pic'),svg(A.ART[art])))}
function dashboard(host){
 const n=B().data('notes').filter(x=>String(x.status)!=='archived'),open=B().data('family_tasks').filter(x=>!isDone(x)).length,cars=B().data('vehicles'),vc=vehicleCheck();
 const top=add(E('div','neo-mid'),newsCard(),radioCard(),weatherCard(),hazardCard(),todayCard(),financeCard());
 const low=add(E('div','neo-low'),
  tile('t-notes','notebook-fill',t('dNotes'),'notes','amber',t('notesN',{n:n.length}),t('pinnedN',{n:n.filter(x=>x.pinned===true).length}),'notes'),
  tile('t-explore','compass',t('exploreLive'),'explore','pink2',t('exploreSub'),'','globe'),
  tile('t-family','users-three',t('family'),'family','pink',t('membersN',{n:B().data('family_members').length}),open?t('tasksOpen',{n:open}):t('tasksDone'),'family'),
  tile('t-cars','car',t('vehicles'),'vehicles','blue',t('vehiclesN',{n:cars.length}),!cars.length?'':vc.items.length?t('vehDue',{n:vc.items.length}):vc.dated?t('vehOk'):t('vehNoDates'),'car'),
  tile('t-route','map-trifold',t('routePlanner'),'journey','violet',t('routeSub1'),t('routeSub2'),'route'));
 const mine=cars.find(v=>window.LDPNeoGarage.hasPhoto(v)&&window.LDPNeoGarage.garage(v))||cars.find(v=>window.LDPNeoGarage.garage(v))||cars.find(v=>window.LDPNeoGarage.hasPhoto(v));
 if(mine)low.querySelector('.t-cars .neo-pic').replaceChildren(window.LDPNeoGarage.picture(mine));
 host.replaceChildren(hero(),top,low);fillWeather(host);
}

/* ---------- frame: clock, live state, bell, dock ---------- */
const dot=$('.neo-reddot'),live=$('#neoLive'),panel=$('#neoBellPanel'),bell=$('#neoBell');
const SEEN='lifedash_web_neo_seen_';let sig='',sizedFor='';
const seenKey=n=>n.page+'|'+n.title+'|'+n.day;
const ICO={notes:'note',tasks:'check-square',finance:'credit-card',documents:'file-text',vehicles:'car',family:'users-three',journey:'map-trifold',calendar:'calendar-blank'};
const need=g=>[...g.wait,...g.today];
function drawBell(){
 if(!ready())return;const g=notices();let seen=[];try{seen=JSON.parse(localStorage.getItem(SEEN+owner)||'[]')}catch(_){}
 const fresh=need(g).filter(n=>!seen.includes(seenKey(n))).length;dot.hidden=!fresh;dot.textContent=fresh>9?'9+':fresh||'';
 const box=$('#neoBellList');box.replaceChildren();
 const part=(title,list,none)=>{if(!list.length&&!none)return;box.append(E('h4','',title+(list.length?' · '+list.length:'')));if(!list.length)box.append(E('p','neo-empty1',none));
  for(const n of list){const b=btn('neo-note'+(n.late?' late':''),()=>{openBell(false);if(n.src)window.LDPNeoDays.open(n.src);else{go(n.page);const m={notes:'notes',tasks:'tasks',finance:'finance'}[n.page];if(m&&n.open)setTimeout(()=>B().open(m,n.open.id),60)}});
   add(b,ico(ICO[n.page]||'clock'),add(E('span'),E('strong','',n.title),E('small','',[n.note,n.day&&n.day!==isoDay(new Date())?fmt({weekday:'long',day:'numeric',month:'short'},new Date(n.day+'T12:00:00')):''].filter(Boolean).join(' · '))));box.append(b)}};
 if(!need(g).length&&!g.next.length){box.append(E('p','neo-empty1',t('noNotifications')));return}
 part(t('waiting'),g.wait);part(t('todayWord'),g.today,t('eventsNone0'));part(t('next10'),g.next);
}
function openBell(on){panel.hidden=!on;bell.setAttribute('aria-expanded',String(on));
 if(on){drawBell();try{localStorage.setItem(SEEN+owner,JSON.stringify(need(notices()).map(seenKey)))}catch(_){}dot.hidden=true}}
bell.addEventListener('click',()=>openBell(panel.hidden));
document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!e.target.closest('#neoBellPanel,#neoBell'))openBell(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){openBell(false);bell.focus()}});
$('#neoTheme').addEventListener('click',()=>window.LDPNeoTheme.toggle());
live.addEventListener('click',()=>{for(const k of ['wx|','hz|','news|'])drop(k);sig='';Promise.resolve(B()?.refresh()).finally(paint)});
function status(){const s=!navigator.onLine?'offline':ready()&&!B().loading()?'live':'syncing';live.className='neo-live is-'+s;$('span',live).textContent=t(s)}
window.addEventListener('online',status);window.addEventListener('offline',status);
function tick(){const d=new Date();$('#neoClock').textContent=[d.getHours(),d.getMinutes(),d.getSeconds()].map(pad).join(':')}
setInterval(tick,1000);tick();
const pages=$$('.neo-dockpage'),dots=$$('[data-dockgo]');
function dock(n){pages.forEach(p=>p.classList.toggle('on',p.dataset.dock===String(n)));dots.forEach(d=>d.classList.toggle('on',d.dataset.dockgo===String(n)))}
dots.forEach(d=>d.addEventListener('click',()=>dock(d.dataset.dockgo)));dock(1);
$('#nav').addEventListener('wheel',e=>{if(innerWidth<700||Math.abs(e.deltaY)+Math.abs(e.deltaX)<12)return;dock(e.deltaY+e.deltaX>0?2:1)},{passive:true});
let lastPage='',lang='';
function words(){for(const e of $$('[data-t]'))if(e.textContent!==t(e.dataset.t))e.textContent=t(e.dataset.t);
 for(const e of $$('[data-tip]')){e.title=t(e.dataset.tip);e.setAttribute('aria-label',e.title)}
 dots.forEach(d=>d.setAttribute('aria-label',t('dockPage',{n:d.dataset.dockgo})))}
/* World Live starts in the profile city when the person has not chosen one there. */
function homeCity(){
 const sel=$('#worldLiveCity',content),city=B().person().city.toLocaleLowerCase();let saved='';try{saved=localStorage.getItem('lifedash_web_live_city_v18')||''}catch(_){}
 if(!sel||saved||!city)return;const o=[...sel.options].find(x=>x.text.toLocaleLowerCase().startsWith(city));
 if(o&&o.value!==sel.value){sel.value=o.value;sel.dispatchEvent(new Event('change'))}
}
/* The content area is re-rendered by the app; draw into it whenever it changes. */
function paint(){
 status();if(!ready())return;
 const id=window.LifeDashDashboardBridge.identity();if(id!==owner){owner=id;cache.clear();radio.list=[];radio.i=0;lastPage=''}
 if(lang!==T.code()){lang=T.code();document.documentElement.lang=T.tag();sig=''}words();
 const page=B().page();app.dataset.page=page;$('#neoPagehead').hidden=page==='dashboard';
 if(page!==lastPage){lastPage=page;scrollTo(0,0);openBell(false);const b=$('#nav [data-page="'+page+'"]');if(b){dock(b.closest('.neo-dockpage').dataset.dock);if(innerWidth<700)b.scrollIntoView({inline:'center',block:'nearest'})}}
 const own={family:'family',air:'air',hazards:'hazards',explore:'exTitle'}[page],title=$('#pageTitle');if(own&&title.textContent!==t(own))title.textContent=t(own);
 if(page==='world')homeCity();
 drawBell();const host=$('#neoDashboard',content);
 if(host&&!host.childElementCount)dashboard(host);
}
let q=false;const soon=()=>{if(q)return;q=true;queueMicrotask(()=>{q=false;paint()})};
new MutationObserver(soon).observe(content,{childList:true});
new MutationObserver(()=>{if(app.classList.contains('hidden')&&owner){owner='';cache.clear();radio.list=[];openBell(false)}soon()}).observe(app,{attributes:true,attributeFilter:['class']});
for(const x of ['#syncLabel','#refreshBtn'])new MutationObserver(()=>queueMicrotask(status)).observe($(x),{childList:true});
setInterval(()=>{if(ready()&&!document.hidden){const h=$('#neoDashboard');if(h)fillWeather(h)}},9e5);
document.addEventListener('neo:agenda',()=>{if(!ready())return;drawBell();const h=$('#neoDashboard .neo-today');if(h)h.replaceWith(todayCard())});
document.addEventListener('neo:data',()=>{const h=$('#neoDashboard',content);if(h){h.replaceChildren();dashboard(h)}drawBell()});
document.addEventListener('neo:rates',()=>{const h=$('#neoDashboard .neo-fin');if(h)h.replaceWith(financeCard())});
window.LDPNeo=Object.freeze({money,spark,E,svg,ico,add,btn,go,t,fmt,cap,day,clock,num,isDone,isoDay,plus,okPoint,place,placeName,weather,hazards,limits,cached,drop,far,ago,events,ready,B});
words();paint();
})();
