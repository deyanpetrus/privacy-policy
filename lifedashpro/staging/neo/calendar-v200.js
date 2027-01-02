/* LifeDashPro Web v1.9 · Personal Organizer & Calendar (staging).
   Read-only views of canonical Android-backed notes, family_tasks, manual_reminders,
   documents and family_members. No new records, alarm scheduling or database writes. */
(()=>{
'use strict';
const $=(s,r=document)=>r.querySelector(s);
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n};
const t=window.LDPNeoText.t,tag=window.LDPNeoText.date;
const DATA_TYPES=Object.fromEntries([['tasks','✓','calTasks'],['notes','✎','calNotes'],['finance','€','finance'],['reminders','◷','calReminders'],['vehicles','▭','vehicles'],['documents','▣','calDocuments'],['birthdays','♢','calBirthdays'],['travel','✈','calTravel'],['holidays','★','calHolidays']].map(([k,symbol,key])=>[k,{get label(){return t(key)},symbol,page:k}]));
const GROUP={task:'tasks',notes:'notes',finance:'finance',reminder:'reminders',vehicle:'vehicles',service:'vehicles',document:'documents',warranty:'documents',birthday:'birthdays',travel:'travel',holiday:'holidays'};
const KEYS=Object.keys(DATA_TYPES);
const page=$('#content'),app=$('#appView');
if(!page||!app)return;
let cursor=new Date(),selected='',mode='month',events=[],userId='';
let include=new Set(KEYS);
const today=()=>new Date();
const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const dateAt=(y,m,d)=>new Date(y,m,d,12,0,0,0);
function parseDate(raw){
 if(raw===undefined||raw===null||raw==='')return null;
 if(raw instanceof Date)return Number.isFinite(raw.getTime())?raw:null;
 const s=String(raw).trim();
 const isoPattern=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
 let date;
 if(isoPattern)date=dateAt(+isoPattern[1],+isoPattern[2]-1,+isoPattern[3]);
 else {
   const other=s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
   if(other)date=dateAt(+other[3],+other[2]-1,+other[1]);
   else return null;
 }
 if(date.getFullYear()!==+(isoPattern?isoPattern[1]:s.match(/\d{4}$/)?.[0])||
    (isoPattern&&(date.getMonth()+1!==+isoPattern[2]||date.getDate()!==+isoPattern[3])))
    return null;
 return date;
}
const validTime=s=>/^\d{1,2}:\d{2}/.test(String(s||''))?String(s).slice(0,5):'';
function eventDate(raw){const date=parseDate(raw);return date?iso(date):''}
function startWeek(d){const a=dateAt(d.getFullYear(),d.getMonth(),d.getDate());a.setDate(a.getDate()-(a.getDay()+6)%7);return a}
function dateLabel(d,options={weekday:'short',month:'short',day:'numeric'}){return tag(options,d)}
const bridge=()=>window.LifeDashCalendarBridge;
function snapshotEvents(){
 if(!bridge()?.snapshot())return [];
 return window.LDPNeoDays.calendar().map(x=>{const cash=x.source==='finance'&&Number.isFinite(x.amount)?(x.cashFlow==='income'?'+':'−')+window.LDPNeo.money(Math.abs(x.amount),x.currency||'EUR'):'';
  return{kind:GROUP[x.source]||'notes',id:x.id,src:x,date:x.date,time:validTime(x.time),title:String(x.title||'—').slice(0,160),description:[cash,x.sub==='Birthday'?'':x.sub].filter(Boolean).join(' · ').slice(0,330),status:x.done&&x.source!=='finance'?'completed':''}});
}
function filtered(){return events.filter(e=>include.has(e.kind))}
function forDate(day){return filtered().filter(e=>e.date===day)}
function openSource(e){window.LDPNeoDays.open(e.src)}
function toolbarButton(text,action,cls='secondary'){
 const b=node('button',cls,text);b.type='button';b.addEventListener('click',action);return b;
}
function chip(kind){
 const d=DATA_TYPES[kind];
 const label=node('label','calendar-chip calendar-chip-'+kind);
 const cb=node('input');cb.type='checkbox';cb.checked=include.has(kind);
 cb.setAttribute('aria-label',d.label);
 cb.addEventListener('change',()=>{
   if(cb.checked)include.add(kind);else include.delete(kind);
   draw();});
 label.append(cb,node('span','',d.symbol+' '+d.label));
 return label;
}
function drawRow(e,compact=false){
 const btn=node('button','calendar-event calendar-event-'+e.kind);
 btn.type='button';
 const mark=node('span','calendar-event-mark',DATA_TYPES[e.kind].symbol);
 const body=node('span','calendar-event-body');
 body.append(node('strong','',e.title));
 if(!compact){
   body.append(node('small','',[DATA_TYPES[e.kind].label,e.time,e.description].filter(Boolean).join(' · ')));
 }else if(e.time)body.append(node('small','',e.time));
 const pill=node('span','calendar-event-state',e.status==='completed'?t('doneW'):'›');
 btn.append(mark,body,pill);
 btn.setAttribute('aria-label',DATA_TYPES[e.kind].label+' '+e.title+' · '+e.date);
 btn.addEventListener('click',()=>openSource(e));
 return btn;
}
function dayCell(d,displayMonth=true){
 const key=iso(d),current=iso(today());
 const day=node('button','calendar-day'+(key===current?' is-today':'')+
    (key===selected?' is-selected':'')+
    (displayMonth&&d.getMonth()!==cursor.getMonth()?' is-outside':''));day.type='button';
 day.append(node('span','calendar-day-num',String(d.getDate())));
 const entries=forDate(key);
 if(entries.length){
   const badges=node('span','calendar-day-badges');
   const types=[...new Set(entries.map(e=>e.kind))];
   for(const kind of types.slice(0,4)){const dot=node('i','calendar-dot calendar-dot-'+kind);dot.title=DATA_TYPES[kind].label;badges.append(dot)}
   day.append(badges,node('span','calendar-day-count',String(entries.length)));
 }
 day.setAttribute('aria-label',dateLabel(d,{weekday:'long',month:'long',day:'numeric',year:'numeric'})+' · '+t('calCount',{n:entries.length}));
 day.addEventListener('click',()=>{selected=key;draw()});
 return day;
}
function dateTitle(){
 if(mode==='month')return dateLabel(cursor,{month:'long',year:'numeric'});
 if(mode==='week'){
   const start=startWeek(cursor),end=dateAt(start.getFullYear(),start.getMonth(),start.getDate()+6);
   return dateLabel(start,{month:'short',day:'numeric'})+' – '+dateLabel(end,{month:'short',day:'numeric',year:'numeric'});
 }
 return dateLabel(cursor,{month:'long',year:'numeric'});
}
function calendarBody(root){
 const surface=node('div','calendar-grid-panel');
 if(mode==='agenda'){
   const start=iso(today()),end=iso(dateAt(today().getFullYear(),today().getMonth(),today().getDate()+45));
   const selection=filtered().filter(e=>e.date>=start&&e.date<=end);
   const groups=[...new Set(selection.map(e=>e.date))];
   if(!groups.length)surface.append(node('div','calendar-empty',t('none')));
   for(const day of groups){
     const grp=node('section','calendar-agenda-group');
     grp.append(node('h4','',dateLabel(parseDate(day),{weekday:'long',month:'long',day:'numeric'})));
     for(const e of selection.filter(v=>v.date===day))grp.append(drawRow(e));
     surface.append(grp);
   }
   return surface;
 }
 const headers=node('div','calendar-weekday-head');
 for(let i=0;i<7;i++)headers.append(node('span','',tag({weekday:'long'},dateAt(2024,0,1+i)).replace(/^(\p{L}+ )?(\p{L}{3}).*$/u,'$2')));
 surface.append(headers);
 const grid=node('div','calendar-days');
 const first=mode==='week'?startWeek(cursor):startWeek(dateAt(cursor.getFullYear(),cursor.getMonth(),1));
 const length=mode==='week'?7:42;
 for(let i=0;i<length;i++)grid.append(dayCell(dateAt(first.getFullYear(),first.getMonth(),first.getDate()+i),mode==='month'));
 surface.append(grid);
 return surface;
}
function details(){
 const side=node('aside','calendar-details');
 const date=parseDate(selected)||today();
 side.append(node('h3','',dateLabel(date,{weekday:'long',month:'long',day:'numeric'})));
 const entries=forDate(iso(date));
 side.append(node('p','calendar-muted',t('calCount',{n:entries.length})));
 if(!entries.length)side.append(node('div','calendar-empty',t('eventsNone0')));
 for(const e of entries)side.append(drawRow(e));
 return side;
}
function shift(n){
 if(mode==='week')cursor=dateAt(cursor.getFullYear(),cursor.getMonth(),cursor.getDate()+7*n);
 else cursor=dateAt(cursor.getFullYear(),cursor.getMonth()+n,1);
 selected=iso(cursor);draw();
}
function draw(){
 const host=$('#personalCalendar');
 if(!host)return;
 host.replaceChildren();
 const head=node('div','calendar-head');
 const intro=node('div');
 intro.append(node('p','calendar-muted',t('calSub')));
 const controls=node('div','calendar-top-controls');
 controls.append(toolbarButton(t('todayWord'),()=>{cursor=today();selected=iso(cursor);draw()}));
 controls.append(toolbarButton('‹',()=>shift(-1),'secondary calendar-arrow'));
 controls.append(node('strong','calendar-date-title',dateTitle()));
 controls.append(toolbarButton('›',()=>shift(1),'secondary calendar-arrow'));
 head.append(intro,controls);host.append(head);
 const bar=node('div','calendar-filter-bar');
 const tabs=node('div','calendar-view-tabs');
 for(const [name,title] of [['month',t('calMonth')],['week',t('calWeek')],['agenda',t('calAgenda')]]){
   const btn=toolbarButton(title,()=>{mode=name;draw()},'calendar-tab'+(mode===name?' active':''));
   btn.setAttribute('aria-pressed',String(mode===name));tabs.append(btn);
 }
 const filters=node('div','calendar-filters');
 KEYS.forEach(k=>filters.append(chip(k)));
 bar.append(tabs,filters);host.append(bar);
 const layout=node('div','calendar-layout');
 layout.append(calendarBody(host),details());
 host.append(layout);
}
function dashboardWidget(){
 const dashboard=page.classList.contains('dashboard-view')?$('.dash-grid',page):null;
 if(!dashboard||$('#calendarDashboard',dashboard))return;
 const widget=node('section','card calendar-widget span-12');
 widget.id='calendarDashboard';widget.setAttribute('aria-label','Personal calendar upcoming events');
 const title=node('div','card-head');
 const wrap=node('div');wrap.append(node('p','eyebrow','PERSONAL ORGANIZER'),node('h3','','Coming up'));
 title.append(wrap,toolbarButton('Open calendar →',()=>$('#nav [data-page="calendar"]')?.click(),'text-btn'));
 widget.append(title);
 const upcoming=events.filter(e=>e.date>=iso(today())&&e.date<=iso(dateAt(today().getFullYear(),today().getMonth(),today().getDate()+14))).slice(0,4);
 if(!upcoming.length)widget.append(node('div','calendar-empty','No dated events in the next 14 days.'));
 for(const e of upcoming){
   const row=drawRow(e,true);
   const d=node('span','calendar-upcoming-date',dateLabel(parseDate(e.date),{month:'short',day:'numeric'}));
   row.insertBefore(d,row.firstChild);widget.append(row);
 }
 dashboard.append(widget);
}
function sync(){
 if(!bridge()?.ready()||app.classList.contains('hidden')){
   if(userId){userId='';events=[]}
   return;
 }
 const id=bridge().identity();
 if(id!==userId){userId=id;cursor=today();selected=iso(cursor)}
 events=snapshotEvents();
 const host=$('#personalCalendar',page);
 if(host){
   if(!selected)selected=iso(today());
   // Only redraw on content mount/sync; avoid an observer loop.
   if(host.dataset.ready!=='1'){host.dataset.ready='1';draw()}
 }
 dashboardWidget();
}
new MutationObserver(sync).observe(page,{childList:true});
new MutationObserver(sync).observe(app,{attributes:true,attributeFilter:['class']});
document.addEventListener('neo:agenda',()=>{const h=$('#personalCalendar',page);if(h)h.dataset.ready='';sync()});
sync();
})();
