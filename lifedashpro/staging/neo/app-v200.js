(() => {
'use strict';
const cfg=window.LIFEDASH_CONFIG||{};
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const state={client:null,session:null,user:null,profile:null,page:'dashboard',data:{},editor:null,loading:false,syncReady:false,lastSync:null,deviceId:localStorage.getItem('lifedash_web_device_id')||`web-${crypto.randomUUID?.()||Date.now()}`};
localStorage.setItem('lifedash_web_device_id',state.deviceId);
// Web-only security policy; Auth server-side token lifetime must also be configured.
const WEB_IDLE_MS=30*60*1000,WEB_ABSOLUTE_MS=12*60*60*1000;
let webLoginPending=false,webExpiryBusy=false,webTouchAt=0;
const webMetaKey=id=>'ldp_web_session_v137_'+id;
function webMeta(id){try{const v=JSON.parse(localStorage.getItem(webMetaKey(id))||'null');return v&&Number.isFinite(v.start)&&Number.isFinite(v.last)?v:null}catch(_){return null}}
function webStart(id){if(!id)return;const now=Date.now();try{localStorage.setItem(webMetaKey(id),JSON.stringify({start:now,last:now}))}catch(_){}}
function webValid(id){const m=id&&webMeta(id),now=Date.now();
 return !!m&&m.start>0&&m.last>=m.start&&m.start<=now+60000&&m.last<=now+60000&&now-m.last<WEB_IDLE_MS&&now-m.start<WEB_ABSOLUTE_MS}
async function webExpire(){
 if(webExpiryBusy||!state.client)return;
 webExpiryBusy=true;const prior=state.user?.id;
 try{if(prior)localStorage.removeItem(webMetaKey(prior));
  showAuthShell(false);authMsg('Your web session expired. Sign in again.','error');
  await state.client.auth.signOut({scope:'local'}); // never sign out Android sessions
 }catch(_){showAuthShell(false);authMsg('Session expired. Refresh to sign in again.','error')}
 finally{webExpiryBusy=false}
}
function webCheck(){if(state.user&&!webValid(state.user.id))void webExpire()}
function webTouch(){
 if(document.hidden||!state.user||webExpiryBusy)return;
 if(!webValid(state.user.id)){void webExpire();return}
 const now=Date.now();if(now-webTouchAt<15000)return;const meta=webMeta(state.user.id);
 if(!meta)return;webTouchAt=now;
 try{localStorage.setItem(webMetaKey(state.user.id),JSON.stringify({start:meta.start,last:now}))}catch(_){}
}
for(const kind of ['pointerdown','keydown','wheel','touchstart'])window.addEventListener(kind,webTouch,{passive:true});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)webCheck()});
window.addEventListener('focus',webCheck);
window.setInterval(webCheck,60000);
const KINDS=['notes','finance_transactions','finance_goals','family_tasks','documents','vehicles','journey_plans_beta','manual_reminders','travel','radio_favorites','family_members','family_events','family_moments','app_preferences','warranties','family_dates','route_planner_saved'];
const OS_CHILD=Boolean(document.documentElement.classList.contains('ldp-os-embedded')&&window.parent!==window);
function desktopChildContext(){
 if(!OS_CHILD)return null;
 try{
  const page=document.documentElement.dataset.osWindow||'',
        load=new URLSearchParams(location.search).get('ldpLoad')||'';
  return window.parent.LifeDashChildContextV128?.boot?.(window,page,load)||null;
 }catch(_){return null}
}
function notifyParentRecord(kind,record,deleted=false){
 if(!OS_CHILD)return;
 try{window.parent.LifeDashChildContextV128?.changed?.(window,kind,record,deleted)}catch(_){}
}
const TITLES={dashboard:'Dashboard',today:'Today & Next 5',calendar:'Personal Calendar',notes:'Notes Pro',tasks:'Tasks',documents:'Documents',finance:'Finance',explore:'Explore & Around Me',vehicles:'Vehicles',journey:'Journey',radio:'World Radio',world:'World Live',news:'News & RSS',backup:'Backup & Restore',profile:'Profile & Settings',family:'Family',air:'Air Traffic',hazards:'Hazards'};

function esc(v){return String(v??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]))}
function fmtMoney(v,c='EUR'){try{return new Intl.NumberFormat(undefined,{style:'currency',currency:c||'EUR'}).format(Number(v)||0)}catch{return `${Number(v||0).toFixed(2)} ${c||'EUR'}`}}
function today(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function isoNow(){return new Date().toISOString()}
function msg(text,type=''){const n=$('#notice');n.textContent=text;n.className=`notice ${type}`;n.classList.remove('hidden');clearTimeout(msg.t);msg.t=setTimeout(()=>n.classList.add('hidden'),5000)}
function authMsg(text,type=''){const n=$('#authMessage');n.textContent=text;n.className=`message ${type}`;n.classList.toggle('hidden',!text)}
function setBusy(on){state.loading=on;$('#refreshBtn').disabled=on;$('#refreshBtn').textContent=on?'…':'↻'}
function publicKey(){return String(cfg.publishableKey||localStorage.getItem('lifedash_web_publishable_key')||'').trim()}

async function init(){
  window.LIFEDASH_BOOT_OK?.();
  $('#boot').classList.add('hidden');
  if(OS_CHILD){
    // Desktop parent has already authenticated, RLS-synced and verified this
    // same-origin iframe. Reuse that session and snapshot instead of 11 queries
    // and independent Supabase Auth locks for every app window.
    const grant=desktopChildContext();
    if(!grant||!grant.client||!grant.session||!grant.user||
       grant.ownerId!==grant.user.id){
      showAuthShell(false);
      authMsg('Desktop session is not ready. Use ↻ Reload on this window.','error');
      try{window.parent.postMessage({type:'ldp-os-failed-v128',
        app:document.documentElement.dataset.osWindow||'',
        load:new URLSearchParams(location.search).get('ldpLoad')||''},location.origin)}catch(_){}
      return;
    }
    state.client=grant.client;state.session=grant.session;state.user=grant.user;
    state.profile=grant.profile;state.deviceId=grant.deviceId;
    const embedPage=document.documentElement.dataset.osWindow||'dashboard';
    state.page=TITLES[embedPage]?embedPage:'dashboard';
    state.data=grant.data;state.syncReady=true;state.lastSync=new Date();
    $('#authView').classList.add('hidden');$('#appView').classList.remove('hidden');
    $('#syncLabel').textContent='Desktop secure sync';
    $('#syncTime').textContent='Shared authorized session';
    $('#syncDot').classList.add('good');
    updateCounts();render();
    return;
  }
  const key=publicKey();
  if(!cfg.supabaseUrl||!key){showAuthShell(true);return}
  if(!window.supabase?.createClient){showAuthShell(true);authMsg('Secure login did not load. Please refresh this page.','error');return}
  // Show a real state immediately. No network operation can trap users on a splash screen.
  showAuthShell(false);
  // Opened from an e-mail link (confirm account / new password): this is a new sign-in, not an expired session.
  // A session that is already stored keeps its own idle limit.
  const linkQuery=new URLSearchParams(location.search),linkHash=new URLSearchParams(location.hash.slice(1));
  const linkOpened=linkQuery.has('code')||linkHash.has('access_token');
  const linkFailed=linkQuery.has('error_code')||linkHash.has('error_code')||linkQuery.has('error')||linkHash.has('error');
  if(linkOpened){
    let stored=false;
    try{stored=Object.keys(localStorage).some(k=>/^sb-.*-auth-token$/.test(k))}catch(_){stored=true}
    if(!stored)webLoginPending=true;
  }
  try{
    state.client=window.supabase.createClient(cfg.supabaseUrl,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce'}});
    // Install the callback BEFORE session recovery, so sign-in still works if recovery times out.
    state.client.auth.onAuthStateChange((event,session)=>{
      const oldId=state.user?.id||null;
      if(session?.user&&(webLoginPending||event==='PASSWORD_RECOVERY')){
       webStart(session.user.id);webLoginPending=false;
      }
      if(session?.user&&!webValid(session.user.id)){
       queueMicrotask(()=>void webExpire());return;
      }
      state.session=session;state.user=session?.user||null;
      if(event==='PASSWORD_RECOVERY')queueMicrotask(()=>$('#passwordDialog').showModal());
      if(event==='SIGNED_OUT'){
        if(oldId)try{localStorage.removeItem(webMetaKey(oldId))}catch(_){}
        webLoginPending=false;
        state.data={};state.profile=null;state.lastSync=null;state.loading=false;state.syncReady=false;
        queueMicrotask(()=>showAuthShell(false));
      }else if(event==='SIGNED_IN'&&session&&(!oldId||oldId!==session.user.id)){
        // Auth callback must not run asynchronous database queries inside the lock.
        setTimeout(()=>enterApp().catch(e=>{showAuthShell(false);authMsg('Could not load your account: '+e.message,'error')}),0);
      }
    });
    const {data,error}=await Promise.race([state.client.auth.getSession(),new Promise((_,rej)=>setTimeout(()=>rej(new Error('Login session check timed out. Please try signing in again.')),12000))]);
    if(error)throw error;
    state.session=data.session;state.user=data.session?.user||null;
    if(state.session&&!webValid(state.user?.id)){await webExpire();return}
    if(state.session)await enterApp();
    else if(linkOpened||linkFailed){
      webLoginPending=false;
      history.replaceState({},'',location.pathname);
      authMsg('This e-mail link has expired or was opened in another browser. New account: just sign in. New password: request the link again here.','error');
    }
  }catch(e){showAuthShell(false);authMsg('Secure login is temporarily unavailable: '+e.message,'error')}
}
function showAuthShell(needsKey){$('#appView').classList.add('hidden');$('#authView').classList.remove('hidden');$('#keySetup').classList.toggle('hidden',!needsKey);$('#authCard').classList.toggle('hidden',needsKey)}
async function enterApp(){
  if(!state.user||!webValid(state.user.id)){await webExpire();return}
  state.data={};state.profile=null;state.syncReady=false;state.mark='';state.redraw=false;
  $('#authView').classList.add('hidden');$('#appView').classList.remove('hidden');
  await loadProfile();await refreshAll();render();
}
async function loadProfile(){
  if(!state.user)return;
  const {data,error}=await state.client.from('profiles').select('id,name,first_name,last_name,city,country,language,avatar_url,web_desktop_prefs,web_os_prefs').eq('id',state.user.id).maybeSingle();
  if(error){console.warn('profile',error)}
  state.profile=data||{id:state.user.id,name:state.user.user_metadata?.name||state.user.user_metadata?.full_name||'',city:'',country:state.user.user_metadata?.country||'',language:state.user.user_metadata?.language||'en',avatar_url:null};
  const initial=(state.profile?.name||state.user.email||'U').trim().charAt(0).toUpperCase()||'U';$('#avatar').textContent=initial;
}
async function loadKind(kind){
  const uid=state.user.id,data=[];
  for(let from=0;;from+=1000){ // every record, not only the first 1000
   const r=await state.client.from('user_data').select('item_id,payload,updated_at,deleted_at,revision').eq('user_id',uid).eq('kind',kind).is('deleted_at',null).order('updated_at',{ascending:false}).order('item_id',{ascending:true}).range(from,from+999);
   if(r.error)throw r.error;data.push(...(r.data||[]));if((r.data||[]).length<1000)break;
  }
  return data.filter(x=>!x.deleted_at).map(x=>({...x.payload,id:String(x.payload?.id||x.item_id),_sync:{updated_at:x.updated_at,revision:x.revision}}));
}
async function refreshAll(){
  if(OS_CHILD){
    const grant=desktopChildContext();
    if(!grant||!grant.client||!grant.session||!grant.user||
       grant.ownerId!==grant.user.id){
      state.syncReady=false;render();
      throw new Error('Desktop session unavailable; reload this window.');
    }
    state.client=grant.client;state.session=grant.session;state.user=grant.user;
    state.profile=grant.profile;state.data=grant.data;
    state.syncReady=true;state.lastSync=new Date();updateCounts();render();
    return;
  }
  if(!state.user||state.loading)return;setBusy(true);$('#syncLabel').textContent='Syncing…';
  try{const rows=await Promise.all(KINDS.map(async k=>[k,await loadKind(k)]));state.data=Object.fromEntries(rows);state.syncReady=true;state.lastSync=new Date();$('#syncDot').classList.add('good');$('#syncLabel').textContent='Secure sync';$('#syncTime').textContent=`Updated ${state.lastSync.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}`;updateCounts();render()}
  catch(e){state.syncReady=false;$('#syncLabel').textContent='Sync issue';msg(`Sync error: ${e.message}`,'error');render()}
  finally{setBusy(false)}
}
async function assertFresh(kind,record){
  if(!state.syncReady)throw new Error('Data sync is not ready. Refresh before editing.');
  const meta=record?._sync;if(!meta)return;
  const {data,error}=await state.client.from('user_data')
    .select('revision,updated_at,deleted_at').eq('user_id',state.user.id).eq('kind',kind)
    .eq('item_id',String(record.id)).maybeSingle();
  if(error)throw error;
  if(!data||data.deleted_at||Number(data.revision)!==Number(meta.revision))
    throw new Error('This item changed on another device. Refresh and review it before saving.');
}
async function upsertRecord(kind,item){
  if(!state.syncReady)throw new Error('Data not loaded; cannot save until sync succeeds.');
  const loaded=(state.data[kind]||[]).find(x=>String(x.id)===String(item.id));
  if(loaded)await assertFresh(kind,loaded);
  const payload={...item,id:String(item.id)};delete payload._sync;
  const row={user_id:state.user.id,kind,item_id:String(item.id),payload,deleted_at:null,device_id:state.deviceId,updated_at:isoNow()};
  const {data,error}=await state.client.from('user_data').upsert(row,{onConflict:'user_id,kind,item_id'}).select('revision,updated_at,payload').single();if(error)throw error;
  const saved={...(data?.payload||payload),id:String(item.id),_sync:{revision:data?.revision,updated_at:data?.updated_at}};
  const arr=state.data[kind]||[];state.data[kind]=[saved,...arr.filter(x=>String(x.id)!==String(item.id))];updateCounts();render();notifyParentRecord(kind,saved,false);
}
async function tombstoneRecord(kind,id){
  if(!state.syncReady)throw new Error('Data not loaded; cannot delete until sync succeeds.');
  const loaded=(state.data[kind]||[]).find(x=>String(x.id)===String(id));
  if(!loaded)throw new Error('Item not loaded. Refresh before deleting.');
  await assertFresh(kind,loaded);
  const now=isoNow();const row={user_id:state.user.id,kind,item_id:String(id),payload:{},deleted_at:now,device_id:state.deviceId,updated_at:now};
  const {error}=await state.client.from('user_data').upsert(row,{onConflict:'user_id,kind,item_id'});if(error)throw error;
  state.data[kind]=(state.data[kind]||[]).filter(x=>String(x.id)!==String(id));updateCounts();render();notifyParentRecord(kind,{id:String(id)},true);
}
function updateCounts(){const d=state.data;$('#navNotes').textContent=(d.notes||[]).length;$('#navTasks').textContent=(d.family_tasks||[]).filter(x=>!x.done).length;$('#navDocs').textContent=(d.documents||[]).length;$('#navVehicles').textContent=(d.vehicles||[]).length;$('#navJourneys').textContent=(d.journey_plans_beta||[]).length}
function setPage(page){state.page=page;location.hash=page;$$('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));$('#pageTitle').textContent=TITLES[page]||'LifeDashPro';$('#quickAddBtn').classList.toggle('hidden',!['notes','finance','tasks','dashboard'].includes(page));render()}
function render(){if(!state.session)return;const c=$('#content');if(!state.syncReady){c.innerHTML='<section class="card span-12"><h3>Checking secure sync…</h3><p>Could not verify all cloud records yet. No records have been changed. Use Refresh (↻) when your connection is available.</p></section>';$('#quickAddBtn').disabled=true;return;}$('#quickAddBtn').disabled=false;const fn={dashboard:()=>'<section id="neoDashboard" class="neo-dash" aria-label="Dashboard"></section>',family:()=>'<section id="neoFamily" class="neo-page"></section>',air:()=>'<section id="neoAir" class="neo-page"></section>',hazards:()=>'<section id="neoHazards" class="neo-page"></section>',today:()=>'<section id="neoDays" class="neo-page"></section>',calendar:()=>'<section id="personalCalendar" class="personal-calendar" aria-label="Personal Organizer Calendar"></section>',notes:renderNotes,tasks:renderTasks,documents:()=>'<section id="documentsProPage" class="documents-pro-page" aria-label="Documents Pro"></section>',finance:renderFinance,explore:()=>'<section id="neoExplore" class="neo-page"></section>',vehicles:()=>'<section id="vehicleManagerV111" class="mobility-v111" aria-label="Vehicle Manager"></section>',journey:()=>'<section id="neoRoute" class="neo-page"></section><section id="journeyManagerV111" class="mobility-v111" aria-label="Journey Manager" hidden></section>',backup:()=>'<section id="backupRestoreV112" class="backup-v112" aria-label="Backup and Restore"></section>',profile:renderProfile,radio:()=>'<section id="worldRadioPage" class="radio-page-shell" aria-label="World Radio"></section>',world:()=>'<section id="worldLivePage" class="world-live-page" aria-label="World Live"></section>',news:()=>'<section id="newsRssV116" class="news-rss-v116" aria-label="Country news and RSS reader"></section>'}[state.page]||renderDashboard;c.innerHTML=fn();wirePageRows()}
function financeStats(){const tx=state.data.finance_transactions||[];let inc=0,exp=0;const currencies=new Set();for(const x of tx){const currency=String(x.currency||x.baseCurrencyAtEntry||'EUR').toUpperCase();currencies.add(currency);const a=Number(x.amount)||0;if(x.type==='income')inc+=a;else exp+=a}return{inc,exp,bal:inc-exp,currency:[...currencies][0]||'EUR',mixed:currencies.size>1}}
function fmtTotal(stats,key){return stats.mixed?'Multiple currencies':fmtMoney(stats[key],stats.currency)}
// Dashboard: show posted transactions, not unpaid obligations.
// Finance explorer remains unchanged; Android parity still requires UI confirmation.
function dashboardPostedStats(){
 const tx=state.data.finance_transactions||[];
 let inc=0,exp=0,pending=0,skipped=0;
 const currencies=new Set();
 for(const row of tx){
  const amount=Number(row.amount);
  if(!Number.isFinite(amount)||amount<0||!['income','expense'].includes(row.type)){skipped++;continue}
  currencies.add(String(row.currency||row.baseCurrencyAtEntry||'EUR').toUpperCase());
  if(row.isPaid!==true){if(row.type==='expense')pending+=amount;continue}
  if(row.type==='income')inc+=amount;else exp+=amount;
 }
 return {inc,exp,pending,bal:inc-exp,currency:[...currencies][0]||'EUR',mixed:currencies.size>1,skipped};
}
function timelineItems(){const out=[];for(const n of state.data.notes||[]){if(n.dueDate&&n.status!=='completed'&&n.status!=='archived')out.push({date:n.dueDate,time:n.dueTime||'',type:'Note',title:n.title||'Note'})}for(const t of state.data.family_tasks||[]){if(t.dueDate&&!t.done)out.push({date:t.dueDate,time:t.reminderTime||'',type:'Task',title:t.title||'Task'})}for(const r of state.data.manual_reminders||[]){const d=r.dueDate||r.date||String(r.scheduledFor||'').slice(0,10);if(d)out.push({date:d,time:r.time||r.reminderTime||'',type:'Reminder',title:r.title||r.text||'Reminder'})}return out.sort((a,b)=>`${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))}
function renderDashboard(){const s=dashboardPostedStats(),notes=state.data.notes||[],tasks=(state.data.family_tasks||[]).filter(x=>!x.done),journeys=state.data.journey_plans_beta||[],events=timelineItems().slice(0,3);return `<section id="androidDashboardParityV119" class="android-dashboard-parity-v119" aria-label="Android-inspired dashboard quick widgets"></section><div class="grid"><section class="card span-7"><div class="card-head"><div><p class="eyebrow">TODAY AT A GLANCE</p><h3>${esc(greeting())}, ${esc(state.profile?.name||'there')}</h3></div><span class="pill">${esc(cfg.contractVersion||'v38.13')} contract</span></div><div class="timeline">${events.length?events.map(eventHtml).join(''):'<div class="empty">Nothing urgent in the current synced timeline.</div>'}</div></section><section class="card span-5"><div class="card-head"><div><p class="eyebrow">FINANCE</p><h3>Paid transactions only</h3></div><button class="text-btn" data-go="finance">Open →</button></div><div class="kpi-grid"><div class="kpi"><strong>${fmtTotal(s,'inc')}</strong><span>Received</span></div><div class="kpi"><strong>${fmtTotal(s,'exp')}</strong><span>Paid expenses</span></div><div class="kpi"><strong>${fmtTotal(s,'bal')}</strong><span>Balance</span></div><p class="dash-finance-explain">Excludes unpaid expenses${s.pending?' · '+fmtTotal(s,'pending')+' pending':''}. Based on posted records; Android may apply other monthly settings.</p></div></section><section class="card"><div class="card-head"><div><p class="eyebrow">NOTES PRO</p><h3>${notes.length} synced notes</h3></div><button class="text-btn" data-go="notes">Open →</button></div>${miniRows(notes.slice(0,3),'note')}</section><section class="card"><div class="card-head"><div><p class="eyebrow">TASKS</p><h3>${tasks.length} waiting</h3></div><button class="text-btn" data-go="tasks">Open →</button></div>${miniRows(tasks.slice(0,3),'task')}</section><section class="card"><div class="card-head"><div><p class="eyebrow">JOURNEY</p><h3>${journeys.length} saved trips</h3></div><button class="text-btn" data-go="journey">Open →</button></div>${miniRows(journeys.slice(0,3),'journey')}</section><section class="card span-12"><p class="eyebrow">WEB ↔ ANDROID SAFETY</p><div class="info-grid"><div class="info-tile"><strong>RLS</strong><span>user-scoped database access</span></div><div class="info-tile"><strong>1 row</strong><span>record-by-record writes only</span></div><div class="info-tile"><strong>0</strong><span>full-collection replaces from web</span></div><div class="info-tile"><strong>↻</strong><span>manual refresh keeps control visible</span></div></div></section></div>`}
function greeting(){const h=new Date().getHours();return h<12?'Good morning':h<18?'Good afternoon':'Good evening'}
function eventHtml(x){return `<div class="timeline-item"><time>${esc(x.date)}${x.time?` · ${esc(x.time)}`:''}</time><i class="dot"></i><div><strong>${esc(x.type)}</strong> · ${esc(x.title)}</div></div>`}
function miniRows(items,type){if(!items.length)return '<div class="empty">No synced items yet.</div>';return `<div class="list">${items.map(x=>`<div class="timeline-item"><span class="row-icon">${type==='note'?'✎':type==='task'?'✓':'⌖'}</span><div><strong>${esc(x.title||x.description||x.destination||'Item')}</strong><small>${esc(x.dueDate||x.updatedAt||x.startDate||'')}</small></div><span>›</span></div>`).join('')}</div>`}
function renderToday(){
 const from=today(),last=new Date(from+'T12:00:00');last.setDate(last.getDate()+5);
 const through=[last.getFullYear(),String(last.getMonth()+1).padStart(2,'0'),String(last.getDate()).padStart(2,'0')].join('-');
 // Newest scheduled item first; exclude overdue items from "Today & Next 5".
 const items=timelineItems().filter(e=>e.date>=from&&e.date<=through)
  .sort((a,b)=> (b.date+' '+(b.time||'')).localeCompare(a.date+' '+(a.time||'')));
 return pageWrap('Today & Next 5','Synced notes, tasks and reminders with due dates.',
  items.length?`<div class="list">${items.map(eventHtml).join('')}</div>`:'<div class="empty">No items due in the next 5 days.</div>');
}
function renderNotes(){const a=state.data.notes||[];return pageWrap('Notes Pro','Safe per-record web sync. Existing Android fields are preserved when editing.',listToolbar('New note','notes')+(a.length?`<div class="list">${a.map(n=>rowHtml('notes',n,'✎',n.title||'Untitled',n.description||n.dueDate||'',n.status||'active')).join('')}</div>`:'<div class="empty">No synced notes.</div>'))}
function renderTasks(){const a=state.data.family_tasks||[];return pageWrap('Tasks','Safe per-record task sync. Native Android reminder scheduling remains device-local.',listToolbar('New task','tasks')+(a.length?`<div class="list">${a.map(t=>rowHtml('tasks',t,t.done?'✓':'○',t.title||'Task',`${t.assignedTo||'Me'}${t.dueDate?' · '+t.dueDate:''}`,t.done?'done':t.priority||'medium')).join('')}</div>`:'<div class="empty">No synced tasks.</div>'))}
function renderFinance(){const a=state.data.finance_transactions||[],s=financeStats();return pageWrap('Finance','Monthly budget now counts due recurring entries in a separate read-only summary; saved history and Android-managed records remain unchanged.',`<section id="financeMonthCardV120" aria-label="Month-to-date finance including recurring transactions"></section><p class="ldp120-historical-label">Saved transaction history below · raw records, not monthly occurrence totals</p><div class="info-grid"><div class="info-tile"><strong>${fmtTotal(s,'inc')}</strong><span>Income</span></div><div class="info-tile"><strong>${fmtTotal(s,'exp')}</strong><span>Expenses</span></div><div class="info-tile"><strong>${fmtTotal(s,'bal')}</strong><span>Balance</span></div><div class="info-tile"><strong>${a.length}</strong><span>Transactions</span></div></div><div style="height:14px"></div>${listToolbar('New transaction','finance')}${a.length?`<div class="list">${a.map(t=>rowHtml('finance',t,t.type==='income'?'＋':'−',t.description||'Transaction',`${t.category||'other'} · ${t.date||''}`,fmtMoney(t.amount,t.currency||'EUR'),t.type)).join('')}</div>`:'<div class="empty">No synced transactions.</div>'}`)}
function renderReadOnly(kind,title,icon){const a=state.data[kind]||[];return pageWrap(title,'Synced from the same LifeDashPro account. This web phase is read-only for this module to avoid schema-specific destructive edits.',a.length?`<div class="list">${a.map(x=>rowHtml('readonly',x,icon,x.title||x.name||x.description||[x.brand,x.model].filter(Boolean).join(' ')||'Item',x.category||x.type||x.updatedAt||'',x.status||'synced')).join('')}</div>`:'<div class="empty">No synced items.</div>')}
function renderJourney(){const a=state.data.journey_plans_beta||[];return pageWrap('Journey','Same canonical saved Journey records as Android. Editing remains Android-first in this safe-sync phase.',a.length?`<div class="list">${a.map(x=>rowHtml('readonly',x,'⌖',x.title||'Journey',`${(x.stops||[]).length} stops${x.startDate?' · '+x.startDate:''}`,x.timeMode||'saved')).join('')}</div>`:'<div class="empty">No saved journeys.</div>')}
function renderProfile(){
 const p=state.profile||{};
 const full=String(p.name||state.user?.user_metadata?.name||'').trim();
 const first=String(p.first_name||full.split(/\s+/)[0]||'').trim();
 const last=String(p.last_name!=null?p.last_name:full.split(/\s+/).slice(1).join(' ')).trim();
 return pageWrap('Profile & Settings','Manage your LifeDashPro identity and account security.',`
<section class='card span-12 profile-card ldp-profile-section ldp-profile-personal'><div class='profile-avatar'>${esc((first||state.user?.email||'U').charAt(0).toUpperCase())}</div><div>
<div class='ldp-profile-heading'><span class='ldp-profile-icon' aria-hidden='true'>◉</span><div><h3>Personal information</h3><p>Your identity and preferences, synced with LifeDashPro.</p></div></div><div class='form-grid'>
<label>First name (required)<input id='profileFirstName' autocomplete='given-name' maxlength='80' required value='${esc(first)}'></label>
<label>Last name (optional)<input id='profileLastName' autocomplete='family-name' maxlength='80' value='${esc(last)}'></label>
<label>Email (account)<input value='${esc(state.user?.email||'')}' disabled></label>
<label>City<input id='profileCity' value='${esc(p.city||'')}'></label>
<label>Country<input id='profileCountry' value='${esc(p.country||'')}'></label>
<label>Language<select id='profileLanguage' aria-label='App language'><option value='en' ${(String(p.language||'en').toLowerCase()==='en'||(String(p.language||'').toLowerCase()==='cnr'&&'en'==='me'))?'selected':''}>English</option><option value='mk' ${(String(p.language||'en').toLowerCase()==='mk'||(String(p.language||'').toLowerCase()==='cnr'&&'mk'==='me'))?'selected':''}>Македонски</option><option value='sr' ${(String(p.language||'en').toLowerCase()==='sr'||(String(p.language||'').toLowerCase()==='cnr'&&'sr'==='me'))?'selected':''}>Srpski / Српски</option><option value='hr' ${(String(p.language||'en').toLowerCase()==='hr'||(String(p.language||'').toLowerCase()==='cnr'&&'hr'==='me'))?'selected':''}>Hrvatski</option><option value='bs' ${(String(p.language||'en').toLowerCase()==='bs'||(String(p.language||'').toLowerCase()==='cnr'&&'bs'==='me'))?'selected':''}>Bosanski</option><option value='cnr' ${(['cnr','me'].includes(String(p.language||'').toLowerCase().split('-')[0]))?'selected':''}>Crnogorski</option><option value='sl' ${(String(p.language||'en').toLowerCase()==='sl'||(String(p.language||'').toLowerCase()==='cnr'&&'sl'==='me'))?'selected':''}>Slovenščina</option><option value='bg' ${(String(p.language||'en').toLowerCase()==='bg'||(String(p.language||'').toLowerCase()==='cnr'&&'bg'==='me'))?'selected':''}>Български</option><option value='sq' ${(String(p.language||'en').toLowerCase()==='sq'||(String(p.language||'').toLowerCase()==='cnr'&&'sq'==='me'))?'selected':''}>Shqip</option><option value='el' ${(String(p.language||'en').toLowerCase()==='el'||(String(p.language||'').toLowerCase()==='cnr'&&'el'==='me'))?'selected':''}>Ελληνικά</option><option value='ro' ${(String(p.language||'en').toLowerCase()==='ro'||(String(p.language||'').toLowerCase()==='cnr'&&'ro'==='me'))?'selected':''}>Română</option><option value='de' ${(String(p.language||'en').toLowerCase()==='de'||(String(p.language||'').toLowerCase()==='cnr'&&'de'==='me'))?'selected':''}>Deutsch</option></select></label></div>
<div class='ldp-profile-actions'><button type='button' class='primary' id='saveProfile'>Save changes</button><button type='button' class='secondary' id='logoutBtn'>Sign out</button></div></div></section>
<section class='card span-12 ldp-profile-section ldp-profile-email'><div class='ldp-profile-heading'><span class='ldp-profile-icon' aria-hidden='true'>✉</span><div><h3>Change email address</h3><p>Keep your sign-in email up to date.</p></div></div><p class='ldp-profile-description'>You may need to confirm messages at both your old and new email addresses. The current email remains active until verification is complete.</p>
<div class='form-grid'><label>New email address<input id='profileNewEmail' type='email' autocomplete='email' maxlength='254' placeholder='new@example.com'></label></div>
<div class='ldp-profile-actions'><button id='requestEmailChangeBtn' type='button' class='secondary'>Send verification request</button></div>
<p id='accountEmailMessage' class='message' role='status' aria-live='polite'></p></section>
<section class='card span-12 ldp-profile-section ldp-profile-password'><div class='ldp-profile-heading'><span class='ldp-profile-icon' aria-hidden='true'>✧</span><div><h3>Password & security</h3><p>Protect your LifeDashPro account.</p></div></div><p class='ldp-profile-description'>Enter your current password or use an email verification code. Your password is handled by Supabase Auth and is not stored in LifeDashPro records.</p>
<div class='form-grid'><label>Current password<input id='profileCurrentPassword' type='password' autocomplete='current-password'></label>
<label>New password<input id='profileNewPassword' type='password' autocomplete='new-password' minlength='12'></label>
<label>Confirm new password<input id='profileConfirmPassword' type='password' autocomplete='new-password' minlength='12'></label>
<label>One-time verification code (when used)<input id='profileReauthCode' type='text' inputmode='numeric' autocomplete='one-time-code' maxlength='12'></label></div>
<div class='ldp-profile-actions'><button id='sendAccountNonceBtn' type='button' class='secondary'>Send verification code</button><button id='changeAccountPasswordBtn' type='button' class='primary'>Update password</button></div>
<p id='accountPasswordMessage' class='message' role='status' aria-live='polite'></p></section>
<section id='accountDeletionV114' class='account-deletion-v114 ldp-profile-danger-zone' aria-label='Delete My Data or Delete Account'></section>
<section class='card span-12'><p class='eyebrow'>SYNC CONTRACT</p><p>Web version <b>${esc(cfg.webVersion||'safe-sync')}</b> · Android data contract <b>${esc(cfg.contractVersion||'v38.13')}</b>. Native Android alarms, background navigation, Car Mode and other native services are not recreated by the browser.</p></section>`);
}
function pageWrap(title,desc,body){return `<div class="section-head"><div><p class="eyebrow">LIFEDASHPRO WEB</p><h2>${esc(title)}</h2><p>${esc(desc)}</p></div></div>${body}`}
function listToolbar(label,mode){return `<div class="section-head"><div class="toolbar"><button class="primary" data-new="${mode}">＋ ${esc(label)}</button></div></div>`}
function rowHtml(mode,x,icon,title,sub,badge,cls=''){return `<div class="data-row" data-open="${mode}" data-id="${esc(x.id)}" data-ui-kind="${esc(mode)}" data-ui-date="${esc(x.date||x.dueDate||x.updatedAt||x._sync?.updated_at||'')}" data-ui-due="${esc(x.dueDate||'')}" data-ui-expires="${esc(x.expiresAt||x.expiryDate||x.expirationDate||x.validUntil||'')}" data-ui-status="${esc(x.status||'')}" data-ui-completed="${x.done===true||x.done==='true'?'true':'false'}" data-ui-type="${esc(x.type||'')}" data-ui-category="${esc(x.category||'')}" data-ui-amount="${esc(x.amount??'')}" data-ui-currency="${esc(x.currency||x.baseCurrencyAtEntry||'EUR')}"><span class="row-icon">${esc(icon)}</span><div class="row-main"><strong>${esc(title)}</strong><small>${esc(sub)}</small></div><span class="${mode==='finance'&&cls?'amount '+cls:'pill'}">${esc(badge||'')}</span></div>`}
function wirePageRows(){
  $$('[data-go]').forEach(b=>b.onclick=()=>setPage(b.dataset.go));$$('[data-new]').forEach(b=>b.onclick=()=>openEditor(b.dataset.new));
  $$('[data-open]').forEach(r=>{if(r.dataset.open!=='readonly')r.onclick=()=>openEditor(r.dataset.open,r.dataset.id)});
  $('#saveProfile')?.addEventListener('click',saveProfile);$('#logoutBtn')?.addEventListener('click',()=>state.client.auth.signOut({scope:'local'}));
  $('#requestEmailChangeBtn')?.addEventListener('click',requestEmailChange);
  $('#sendAccountNonceBtn')?.addEventListener('click',sendAccountNonce);
  $('#changeAccountPasswordBtn')?.addEventListener('click',changeAccountPassword);
}
function openEditor(mode,id){
  if(!state.syncReady)return msg('Wait until all cloud data is loaded.','error');
  const kind={notes:'notes',finance:'finance_transactions',tasks:'family_tasks'}[mode];if(!kind)return;
  const item=(state.data[kind]||[]).find(x=>String(x.id)===String(id))||null;state.editor={mode,kind,item};$('#editorDialog').classList.toggle('note-pro-v118',mode==='notes');
  $('#editorEyebrow').textContent=item?'EDIT':'NEW';$('#editorTitle').textContent=mode==='notes'?(item?'Edit Note':'Add Note'):mode==='finance'?'Transaction':'Task';$('#editorDelete').classList.toggle('hidden',!item||(mode==='finance'&&isProtectedFinance(item)));$('#editorSave').classList.toggle('hidden',mode==='finance'&&isProtectedFinance(item));
  $('#editorFields').innerHTML=mode==='notes'?noteFields(item):mode==='finance'?financeFields(item):taskFields(item);$('#editorDialog').showModal();
}
function val(id){return document.getElementById(id)?.value?.trim()||''}function checked(id){return !!document.getElementById(id)?.checked}
function noteFields(n={}){
 const item=n||{};
 const input=(id,label,key,type='text',placeholder='')=>
  '<label>'+esc(label)+'<input id="'+id+'" type="'+type+'" value="'+esc(item[key]??'')+'" placeholder="'+esc(placeholder)+'"></label>';
 const check=(id,label,on)=>
  '<label class="n118-check"><input type="checkbox" id="'+id+'" '+(on?'checked':'')+'>'+esc(label)+'</label>';
 const option=(value,label,selected)=>
  '<option value="'+esc(value)+'" '+(String(value)===String(selected)?'selected':'')+'>'+esc(label)+'</option>';
 const before=String(item.reminderBefore||'1day');
 const status=String(item.status||'active');
 const direction=String(item.financeDirection||'pay');
 const reminders=[['atdue','At due time'],['15min','15 minutes'],['30min','30 minutes'],
   ['1hour','1 hour'],['3hour','3 hours'],['1day','1 day'],['2day','2 days'],['1week','1 week']];
 const statuses=[['active','Active'],['pending_payment','Waiting for payment'],['completed','Completed'],['archived','Archived']];
 const subs=Array.isArray(item.subDescriptions)?item.subDescriptions:[];
 const details=subs.map((entry,index)=>typeof entry==='string'
  ?'<label class="n118-wide">Sub-description '+(index+1)+'<textarea class="n118-sub" data-sub-index="'+index+'" rows="2">'+esc(entry)+'</textarea></label>'
  :'<p class="n118-hint n118-wide">Structured detail preserved; edit it in Android.</p>').join('');
 const otherBefore=reminders.some(x=>x[0]===before)?'':option(before,'Existing: '+before,before);
 const otherStatus=statuses.some(x=>x[0]===status)?'':option(status,'Existing: '+status,status);
 const otherDirection=['pay','receive'].includes(direction)?'':option(direction,'Existing: '+direction,direction);
 const count=Array.isArray(item.attachments)?item.attachments.length:0;
 const oldDue=String(item.dueDate||'');
 const displayDue=/^\d{4}-\d{2}-\d{2}/.test(oldDue)?oldDue.slice(0,10):'';
 return '<div class="notes-editor-v118">'+
  '<p class="n118-description">Basic Note · Existing Android fields and attachments are preserved when saving.</p>'+
  '<div class="n118-grid">'+
  '<label class="n118-wide">Title *<input id="fTitle" maxlength="220" required value="'+esc(item.title||'')+'"></label>'+
  '<label class="n118-wide">Description<textarea id="fDescription" maxlength="20000" rows="5">'+esc(item.description||'')+'</textarea></label>'+
  details+
  '<label class="n118-wide">Add sub-description<textarea id="fExtraSub" rows="2" maxlength="4000" placeholder="Additional detail (optional)"></textarea></label>'+
  '<h4 class="n118-wide">Contact & links</h4>'+
  input('fContactName','Contact name','contactName')+input('fPhone','Phone','phone','tel')+
  input('fEmail','Email','email','email')+input('fLink','Link','link','url','https://')+
  '<h4 class="n118-wide">Dates & reminders</h4>'+
  '<label>Due date<input id="fDue" type="date" value="'+esc(displayDue)+'"></label>'+input('fDueTime','Due time','dueTime','time')+
  check('fReminderEnabled','Reminder enabled',item.reminderEnabled!==false)+
  '<label>Remind before<select id="fReminderBefore">'+reminders.map(x=>option(x[0],x[1],before)).join('')+otherBefore+'</select></label>'+
  '<p class="n118-hint n118-wide">Reminder preferences are synchronized. Android schedules the actual notification when this note has a due date.</p>'+
  '<h4 class="n118-wide">Status & payment</h4>'+
  '<label>Status<select id="fStatus">'+statuses.map(x=>option(x[0],x[1],status)).join('')+otherStatus+'</select></label>'+
  check('fPinned','Pin note',item.pinned===true)+
  '<label>Pay / receive<select id="fFinanceDirection">'+option('pay','Pay',direction)+option('receive','Receive',direction)+otherDirection+'</select></label>'+
  '<label>Amount<input id="fNoteAmount" type="number" min="0" step="0.01" value="'+esc(item.amount??'')+'"></label>'+
  '<label>Currency<input id="fNoteCurrency" maxlength="3" value="'+esc(String(item.currency||'EUR').toUpperCase())+'"></label>'+
  check('fNotePaid','Paid / Received',item.isPaid===true)+
  '<p class="n118-hint n118-wide">Existing Finance links stay unchanged. No new Finance transaction is created automatically from Web.</p>'+
  '<details class="n118-advanced n118-wide" id="noteV118Advanced"><summary>Advanced (optional) · Budget / VAT</summary>'+
  '<div class="n118-grid">'+
  '<label>Budget / planned<input id="fNoteBudget" type="number" min="0" step="0.01" value="'+esc(item.budget??'')+'"></label>'+
  '<label>Expense<input id="fNoteExpense" type="number" min="0" step="0.01" value="'+esc(item.expense??'')+'"></label>'+
  '<label>VAT %<input id="fNoteVat" type="number" min="0" max="100" step="0.01" value="'+esc(item.vatPercent??item.ddvPercent??'')+'"></label>'+
  '<label>VAT mode<select id="fNoteVatMode">'+option('included','Included',item.vatMode||'included')+option('add','Add VAT',item.vatMode||'included')+'</select></label>'+
  '</div></details>'+
  '<p class="n118-hint n118-wide">Saved attachments: '+count+'. Categories, tags, linked contacts and private attachments remain intact. Manage them in Android until Web upload parity is verified.</p>'+
  '</div></div>';
}
function financeFields(t={}){return `<div class="form-grid"><label class="wide">Description<input id="fDescription" value="${esc(t?.description||'')}"></label><label>Type<select id="fType"><option value="expense" ${t?.type!=='income'?'selected':''}>Expense</option><option value="income" ${t?.type==='income'?'selected':''}>Income</option></select></label><label>Amount<input id="fAmount" type="number" step="0.01" min="0" value="${esc(t?.amount??'')}"></label><label>Currency<input id="fCurrency" maxlength="3" value="${esc(t?.currency||'EUR')}"></label><label>Category<input id="fCategory" value="${esc(t?.category||'other')}"></label><label>Date<input id="fDate" type="date" value="${esc(t?.date||today())}"></label><label style="display:flex;align-items:center;grid-template-columns:auto 1fr;gap:8px"><input id="fPaid" type="checkbox" ${t?.isPaid?'checked':''} style="width:auto"> Paid</label>${isProtectedFinance(t)?'<p class="wide message">This transaction is managed by another Android module. Web editing and deletion are disabled.</p>':''}</div>`}
function taskFields(t={}){return `<div class="form-grid"><label class="wide">Title<input id="fTitle" value="${esc(t?.title||'')}"></label><label>Assigned to<input id="fAssigned" value="${esc(t?.assignedTo||'Me')}"></label><label>Due date<input id="fDue" type="date" value="${esc(t?.dueDate||today())}"></label><label>Priority<select id="fPriority"><option ${t?.priority==='high'?'selected':''}>high</option><option ${!t?.priority||t?.priority==='medium'?'selected':''}>medium</option><option ${t?.priority==='low'?'selected':''}>low</option></select></label><label style="display:flex;align-items:center;grid-template-columns:auto 1fr;gap:8px"><input id="fDone" type="checkbox" ${t?.done?'checked':''} style="width:auto"> Completed</label></div>`}
function isProtectedFinance(t){return !!(t&&t.sourceModule&&t.sourceModule!=='web')}
async function saveEditor(){
  const e=state.editor;if(!e)return;if(e.mode==='finance'&&isProtectedFinance(e.item))return msg('Android-managed transactions are read-only on Web.','error');const old=e.item||{},now=isoNow();let item;
  if(e.mode==='notes'){
  const title=val('fTitle');
  if(!title||title.length>220)return msg('A title is required (max 220 characters).','error');
  const email=val('fEmail'),link=val('fLink');
  if(email&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254))
    return msg('Enter a valid contact email address.','error');
  if(link){
    try{const u=new URL(link);if(!['https:','http:'].includes(u.protocol))throw new Error()}
    catch(_){return msg('Use a valid http/https link.','error')}
  }
  const currency=(val('fNoteCurrency')||'EUR').toUpperCase();
  if(!/^[A-Z]{3}$/.test(currency))return msg('Use a 3-letter currency code.','error');
  const amountInput=val('fNoteAmount'),amount=amountInput===''?null:Number(amountInput);
  if(amount!==null&&(!Number.isFinite(amount)||amount<0))
    return msg('Amount must be a non-negative number.','error');
  const oldSubs=Array.isArray(old.subDescriptions)?old.subDescriptions:[];
  const subDescriptions=oldSubs.map((part,i)=>{
   if(typeof part!=='string')return part;
   const control=document.querySelector('.note-pro-v118 .n118-sub[data-sub-index="'+i+'"]');
   return control?control.value:part;
  }).filter(x=>typeof x==='string'?x.trim().length>0:true);
  const newSub=val('fExtraSub');
  if(newSub)subDescriptions.push(newSub);
  const timestamp=typeof crypto!=='undefined'&&crypto.randomUUID?
   crypto.randomUUID():String(Date.now())+'-'+Math.random().toString(36).slice(2,10);
  const originalDue=String(old.dueDate||'');
  const shownDue=/^\d{4}-\d{2}-\d{2}/.test(originalDue)?originalDue.slice(0,10):'';
  const typedDue=val('fDue');
  const dueDate=typedDue===shownDue?old.dueDate:(typedDue||undefined);
  const direction=val('fFinanceDirection')||old.financeDirection||'pay';
  const paid=checked('fNotePaid');
  item={...old,id:old.id||'web-note-'+timestamp,
   type:old.type||'note',title,description:val('fDescription'),
   subDescriptions,contactName:val('fContactName'),phone:val('fPhone'),
   email,link,dueDate,dueTime:val('fDueTime')||undefined,
   reminderEnabled:checked('fReminderEnabled'),
   reminderBefore:val('fReminderBefore')||old.reminderBefore||'1day',
   status:val('fStatus')||old.status||'active',pinned:checked('fPinned'),
   createdAt:old.createdAt||now,updatedAt:now};
  // Do not synthesize Finance transactions or reinterpret old payment links.
  if(amount!==null||old.amount!==undefined){
   if(amount!==null)item.amount=amount;else delete item.amount;
   item.currency=currency;item.financeDirection=direction;
   item.isPaid=paid;item.pendingPayment=amount!==null&&!paid;
   item.isIncome=direction==='receive';
  }
  const advanced=document.getElementById('noteV118Advanced');
  if(advanced?.open){
    const parseAdvanced=(field,label,upper=Infinity)=>{
      const raw=val(field);if(raw==='')return null;
      const num=Number(raw);
      if(!Number.isFinite(num)||num<0||num>upper)throw new Error(label+' must be between 0 and '+(Number.isFinite(upper)?upper:'a valid number'));
      return num;
    };
    try{
      const planned=parseAdvanced('fNoteBudget','Budget');
      const expense=parseAdvanced('fNoteExpense','Expense');
      const vat=parseAdvanced('fNoteVat','VAT',100);
      if(planned!==null)item.budget=planned;else delete item.budget;
      if(expense!==null)item.expense=expense;else delete item.expense;
      if(vat!==null){
        item.vatPercent=vat;
        if(old.ddvPercent!==undefined)item.ddvPercent=vat;
      }else{
        delete item.vatPercent;
        if(old.ddvPercent!==undefined)delete item.ddvPercent;
      }
      item.vatMode=val('fNoteVatMode')||old.vatMode||'included';
    }catch(err){return msg(String(err?.message||'Invalid Advanced amount'),'error')}
  }
 }
 if(e.mode==='finance'){const d=val('fDescription'),rawAmount=val('fAmount'),amount=Number(rawAmount);if(!d||!rawAmount||!Number.isFinite(amount)||amount<0)return msg('Description and valid amount are required.','error');item={...old,id:old.id||`web-tx-${Date.now()}`,type:val('fType')==='income'?'income':'expense',amount,currency:(val('fCurrency')||'EUR').toUpperCase(),description:d,category:val('fCategory')||'other',date:val('fDate')||today(),createdAt:old.createdAt||now,updatedAt:now,periodicity:old.periodicity||'once',isPaid:checked('fPaid'),sourceModule:old.sourceModule||'web',sourceId:old.sourceId}}
  if(e.mode==='tasks'){const title=val('fTitle');if(!title)return msg('Task title is required.','error');item={...old,id:old.id||`web-task-${Date.now()}`,title,assignedTo:val('fAssigned')||'Me',done:checked('fDone'),priority:val('fPriority')||'medium',dueDate:val('fDue')||undefined,createdAt:old.createdAt||now,updatedAt:now}}
  try{$('#editorSave').disabled=true;await upsertRecord(e.kind,item);$('#editorDialog').close();msg('Saved and synchronized.','good')}catch(x){msg(`Save failed: ${x.message}`,'error')}finally{$('#editorSave').disabled=false}
}
async function deleteEditor(){const e=state.editor;if(!e?.item||(e.mode==='finance'&&isProtectedFinance(e.item)))return;if(!confirm('Delete this item? This will synchronize the deletion to the same LifeDashPro account.'))return;try{await tombstoneRecord(e.kind,e.item.id);$('#editorDialog').close();msg('Deleted with synchronized tombstone.','good')}catch(x){msg(`Delete failed: ${x.message}`,'error')}}
async function saveProfile(){
 const first=String($('#profileFirstName')?.value||'').trim();
 const last=String($('#profileLastName')?.value||'').trim();
 if(!first||first.length>80||last.length>80)return msg('First name is required (80 characters maximum per field).','error');
 const row={id:state.user.id,name:[first,last].filter(Boolean).join(' '),first_name:first,last_name:last,city:$('#profileCity').value.trim(),country:$('#profileCountry').value.trim(),language:$('#profileLanguage').value.trim()||'en'};
 const button=$('#saveProfile');if(button)button.disabled=true;
 try{
  if(!state.session||!state.syncReady)throw new Error('Sign in and finish sync before updating your profile.');
  const {data,error}=await state.client.from('profiles').upsert(row,{onConflict:'id'}).select().single();
  if(error)throw error;
  state.profile=data;const initial=first.charAt(0).toUpperCase();$('#avatar').textContent=initial;
  msg('Profile saved.','good');render();
 }catch(e){msg('Profile save failed: '+e.message,'error')}finally{if(button?.isConnected)button.disabled=false}
}
function accountMessage(id,message,error=false){
 const el=$('#'+id);if(!el)return;el.textContent=String(message||'').slice(0,400);
 el.className='message'+(error?' error':'');
}
async function assertCurrentAccount(){
 if(!state.user||!state.session||!state.client)throw new Error('Please sign in again.');
 const uid=state.user.id;
 const {data,error}=await state.client.auth.getUser();
 if(error||!data?.user||data.user.id!==uid||state.user?.id!==uid)throw new Error('Session changed. Sign in again before changing credentials.');
 return uid;
}
async function requestEmailChange(){
 const input=$('#profileNewEmail'),button=$('#requestEmailChangeBtn');
 const newEmail=String(input?.value||'').trim().toLowerCase();
 if(newEmail.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail))return accountMessage('accountEmailMessage','Enter a valid new email address. ',true);
 if(newEmail===String(state.user?.email||'').toLowerCase())return accountMessage('accountEmailMessage','This is already your current email.',true);
 if(!window.confirm('Request an email change to '+newEmail+'? You may need to confirm messages at both email addresses.'))return;
 if(button)button.disabled=true;
 try{
  await assertCurrentAccount();
  const {error}=await state.client.auth.updateUser({email:newEmail},{emailRedirectTo:location.origin+(cfg.basePath||'/lifedashpro/staging/')});
  if(error)throw error;
  if(input)input.value='';
  accountMessage('accountEmailMessage','Email change requested. Follow the verification messages. Your old email remains active until confirmation.');
 }catch(e){accountMessage('accountEmailMessage','Email change failed: '+e.message,true)}
 finally{if(button?.isConnected)button.disabled=false}
}
async function sendAccountNonce(){
 const button=$('#sendAccountNonceBtn');if(button)button.disabled=true;
 try{await assertCurrentAccount();
  const {error}=await state.client.auth.reauthenticate();if(error)throw error;
  accountMessage('accountPasswordMessage','Verification code requested. Check your confirmed email and enter the code before updating the password.');
 }catch(e){accountMessage('accountPasswordMessage','Could not send verification code: '+e.message,true)}
 finally{if(button?.isConnected)button.disabled=false}
}
async function changeAccountPassword(){
 const oldEl=$('#profileCurrentPassword'),newEl=$('#profileNewPassword'),confirmEl=$('#profileConfirmPassword'),nonceEl=$('#profileReauthCode'),button=$('#changeAccountPasswordBtn');
 const currentPassword=String(oldEl?.value||''),password=String(newEl?.value||''),confirmation=String(confirmEl?.value||''),nonce=String(nonceEl?.value||'').trim();
 const clear=()=>{for(const el of [oldEl,newEl,confirmEl,nonceEl])if(el)el.value=''};
 if(password.length<12||password.length>128)return accountMessage('accountPasswordMessage','Choose a password of 12–128 characters.',true);
 if(password!==confirmation)return accountMessage('accountPasswordMessage','New passwords do not match.',true);
 if(!currentPassword&&!nonce)return accountMessage('accountPasswordMessage','Provide your current password or a verification code.',true);
 if(currentPassword&&currentPassword===password)return accountMessage('accountPasswordMessage','New password must differ from the current password.',true);
 if(button)button.disabled=true;
 try{
  await assertCurrentAccount();
  const attrs={password};if(currentPassword)attrs.current_password=currentPassword;if(nonce)attrs.nonce=nonce;
  const {error}=await state.client.auth.updateUser(attrs);if(error)throw error;
  clear();accountMessage('accountPasswordMessage','Password changed successfully. Use the new password the next time you sign in.');
 }catch(e){clear();accountMessage('accountPasswordMessage','Password change failed: '+e.message,true)}
 finally{if(button?.isConnected)button.disabled=false}
}
$$('[data-auth]').forEach(b=>b.onclick=()=>{const mode=b.dataset.auth;$$('[data-auth]').forEach(x=>x.classList.toggle('active',x===b));$('#signinForm').classList.toggle('hidden',mode!=='signin');$('#registerForm').classList.toggle('hidden',mode!=='register');authMsg('')});
$('#saveKeyBtn').onclick=()=>{const k=$('#setupKey').value.trim();if(!k)return authMsg('Enter a public publishable/anon key.','error');if(k.startsWith('sb_secret_')||k.includes('service_role'))return authMsg('Secret/service-role keys must never be used in the browser.','error');localStorage.setItem('lifedash_web_publishable_key',k);location.reload()};
$('#signinForm').onsubmit=async e=>{
 e.preventDefault();const captcha=window.LifeDashCaptchaV137?.token?.('signin');
 if(captcha===false)return;
 authMsg('Signing in…');webLoginPending=true;
 try{
  const {data,error}=await state.client.auth.signInWithPassword({email:$('#signinEmail').value.trim(),
   password:$('#signinPassword').value,...(captcha?{options:{captchaToken:captcha}}:{})});
  if(error){webLoginPending=false;window.LifeDashCaptchaV137?.reset?.('signin');authMsg(error.message,'error')}
  else if(data?.session&&!webValid(data.session.user.id))webStart(data.session.user.id);
 }catch(err){webLoginPending=false;window.LifeDashCaptchaV137?.reset?.('signin');authMsg(err.message,'error')}
};
$('#registerForm').onsubmit=async e=>{
 e.preventDefault();const captcha=window.LifeDashCaptchaV137?.token?.('register');if(captcha===false)return;
 authMsg('Creating account…');
 const email=$('#registerEmail').value.trim(),password=$('#registerPassword').value,
  firstName=$('#registerFirstName').value.trim(),lastName=$('#registerLastName').value.trim(),
  country=$('#registerCountry').value,language=$('#registerLanguage').value;
 if(!firstName||firstName.length>80||lastName.length>80)return authMsg('First name is required (up to 80 characters).','error');
 const name=[firstName,lastName].filter(Boolean).join(' '),emailRedirectTo=location.origin+(cfg.basePath||'/lifedashpro/');
 webLoginPending=true;
 try{
  const {data,error}=await state.client.auth.signUp({email,password,options:{
   emailRedirectTo,data:{name,full_name:name,first_name:firstName,last_name:lastName,country,language},
   ...(captcha?{captchaToken:captcha}:{})}});
  webLoginPending=false;
  if(error){window.LifeDashCaptchaV137?.reset?.('register');return authMsg(error.message,'error')}
  if(data.session){if(!webValid(data.session.user.id))webStart(data.session.user.id);authMsg('Account created and signed in.','good')}
  else authMsg('Account created. Check your email to confirm, then sign in.','good');
 }catch(err){webLoginPending=false;window.LifeDashCaptchaV137?.reset?.('register');authMsg(err.message,'error')}
};
$('#forgotBtn').onclick=async()=>{
 const email=$('#signinEmail').value.trim();if(!email)return authMsg('Enter your email first.','error');
 const captcha=window.LifeDashCaptchaV137?.token?.('signin');if(captcha===false)return;
 const redirectTo=location.origin+(cfg.basePath||'/lifedashpro/');
 const {error}=await state.client.auth.resetPasswordForEmail(email,{redirectTo,...(captcha?{captchaToken:captcha}:{})});
 window.LifeDashCaptchaV137?.reset?.('signin');
 authMsg(error?error.message:'Password reset email sent.',error?'error':'good');
};
$('#updatePasswordBtn').onclick=async()=>{const p=$('#newPassword').value;if(p.length<8){$('#passwordMessage').textContent='Use at least 8 characters.';$('#passwordMessage').classList.remove('hidden');return}const {error}=await state.client.auth.updateUser({password:p});if(error){$('#passwordMessage').textContent=error.message;$('#passwordMessage').classList.remove('hidden');return}$('#passwordDialog').close();msg('Password updated.','good')};
$('#refreshBtn').onclick=refreshAll;$('#quickAddBtn').onclick=()=>openEditor(state.page==='finance'?'finance':state.page==='tasks'?'tasks':'notes');$('#editorSave').onclick=saveEditor;$('#editorDelete').onclick=deleteEditor;
$$('[data-page]').forEach(b=>b.onclick=()=>setPage(b.dataset.page));
// V1.7 radio adapter: strictly scoped to the existing Android radio_favorites kind.
// Reuse the same user-scoped RLS and revision-safe CRUD routines.
// v1.8 read-only World Live adapter to the existing authenticated Edge Function.
// Never expose the JWT, Supabase client or data write operations to the view.
// World Live Edge requests: recover once from a stale authenticated web token.
// The Edge Functions keep verify_jwt=true, user validation and per-user throttling.
let worldAuthRefreshPromise=null;
async function invokeWorldSecure(slug,body,signal){
  if(!state.user||!state.session||!state.client)throw new Error('Sign in first.');
  const userId=state.user.id;
  let response=await state.client.functions.invoke(slug,signal?{body,signal}:{body});
  if(response.error&&Number(response.error?.context?.status)===401){
    // One shared refresh avoids concurrent FIRMS / ADS-B token rotation races.
    if(!worldAuthRefreshPromise){
      const requestedClient=state.client;
      worldAuthRefreshPromise=requestedClient.auth.refreshSession().finally(()=>{
        worldAuthRefreshPromise=null;
      });
    }
    let renewed;
    try{renewed=await worldAuthRefreshPromise}
    catch(_){throw new Error('Login session expired. Please sign out and sign in again.');}
    if(renewed?.error||!renewed?.data?.session?.access_token||
       renewed.data.session.user?.id!==userId||
       state.user?.id!==userId)
      throw new Error('Login session expired. Please sign out and sign in again.');
    response=await state.client.functions.invoke(slug,signal?{body,signal}:{body});
  }
  if(response.error){
    const status=Number(response.error?.context?.status)||0;
    let detail='';
    try{
      const context=response.error?.context;
      const message=context?.clone?await context.clone().json():null;
      if(typeof message?.error==='string')detail=message.error.slice(0,140);
    }catch(_){}
    if(status===401)throw new Error('Login authorization failed (401). Sign out and sign in again.');
    if(status===429)throw new Error('Source rate limit reached (429). Wait before refreshing.');
    if(status===503)throw new Error(detail||'Live source is temporarily unavailable (503).');
    throw new Error(detail||(status?'Live source request failed (HTTP '+status+').':
      'Live source connection failed.'));
  }
  if(!response.data||response.data.ok!==true)throw new Error(
    String(response.data?.error||'Live source returned invalid data').slice(0,140));
  return response.data;
}
// Read-only v1.9 calendar adapter. Uses the existing per-user, RLS-scoped sync.
// Calendar displays the same Android records; no new table, alarms or mutations.
// Web v1.9.1: read-only Documents Pro bridge. Private attachments are downloaded
// only on explicit user action using existing authenticated Storage RLS.
// Web v1.9.2: additive read-only finance analytics. Use the existing canonical
// Android user_data collections; never create recurring occurrences or edit records.
window.LifeDashFinanceBridge=Object.freeze({
  ready:()=>Boolean(state.user&&state.session&&state.syncReady),
  identity:()=>state.user?.id||null,
  snapshot:()=>{
    if(!state.user||!state.session||!state.syncReady)return null;
    return {
      transactions:(state.data.finance_transactions||[]).map(row=>({...row})),
      goals:(state.data.finance_goals||[]).map(row=>({...row}))
    };
  }
});
// Web v1.11: read-only vehicle / journey adapter to Android's exact RLS-scoped
// user_data records. Does not modify native navigation, service alarms, or SAR.
// Web v1.12: server snapshots through existing per-user RLS backup APIs.
// Never store passwords, auth tokens, or unsafe silent overwrite actions here.
const BACKUP_SAFE_KINDS=Object.freeze([
  'notes','notes_contacts','notes_settings','finance_transactions','finance_goals',
  'family_tasks','manual_reminders','documents','vehicles','journey_plans_beta',
  'travel','radio_favorites','family_members','family_events','family_moments',
  'habits','habit_entries','home_utility_meters','home_utility_readings',
  'weather_saved_cities','app_preferences','car_mode_preferences'
]);
function backupReady(){
  return Boolean(state.client&&state.user&&state.session&&state.syncReady);
}
function backupClient(write=false){
  if(!backupReady()||(write&&state.loading))
    throw new Error('Wait for authenticated sync to finish before modifying backups or restoring records.');
  return {client:state.client,userId:state.user.id};
}
// Web v1.14 isolated erasure adapter; only existing JWT-protected functions can delete.
window.LifeDashAccountDeletionBridge=Object.freeze({
 ready:()=>Boolean(state.client&&state.session&&state.user&&state.syncReady),
 status:async()=>{
   if(!state.client||!state.session||!state.user||!state.syncReady)
     throw new Error('Sign in and finish syncing before deleting.');
   const uid=state.user.id;
   const {data,error}=await state.client.auth.getUser();
   if(error||!data?.user||data.user.id!==uid||state.user?.id!==uid)
     throw new Error('Session changed. Sign in again.');
   return {userId:uid,email:String(data.user.email||''),lastSignInAt:String(data.user.last_sign_in_at||'')};
 },
 execute:async mode=>{
   if(!['data','account'].includes(mode))throw new Error('Unsupported deletion mode.');
   const identity=await window.LifeDashAccountDeletionBridge.status();
   if(!identity.email)throw new Error('An account email is required.');
   const last=Date.parse(identity.lastSignInAt);
   if(!Number.isFinite(last)||Date.now()-last>15*60*1000||last>Date.now()+60000)
     throw new Error('Recent sign-in required. Sign out and sign in again, then try within 15 minutes.');
   const slug=mode==='data'?'delete-user-data':'delete-account';
   const confirm=mode==='data'?'DELETE DATA':'DELETE';
   const {data,error}=await state.client.functions.invoke(slug,{body:{confirm}});
   if(error)throw new Error('Server completion not confirmed. Partial deletion is possible; contact support before retrying.');
   if(data?.ok!==true)throw new Error(String(data?.error||'Deletion not confirmed; partial deletion is possible.').slice(0,240));
   return {deletedFiles:Number(data.deletedFiles)||0};
 },
 clearSession:async()=>{
   const client=state.client;
   state.data={};state.profile=null;state.syncReady=false;state.lastSync=null;
   if(client){
     try{
       const result=await client.auth.signOut({scope:'global'});
       if(result?.error)await client.auth.signOut({scope:'local'});
     }catch(_){try{await client.auth.signOut({scope:'local'})}catch(__){}}
   }
   state.session=null;state.user=null;showAuthShell(false);
 }
});
window.LifeDashBackupBridge=Object.freeze({
  ready:backupReady,
  identity:()=>state.user?.id||null,
  availableKinds:()=>BACKUP_SAFE_KINDS.slice(),
  list:async()=>{
    const {client,userId}=backupClient();
    const {data,error}=await client.from('user_data_backups')
      .select('id,reason,row_count,created_at')
      .eq('user_id',userId).order('created_at',{ascending:false}).limit(50);
    if(error)throw error;
    return data||[];
  },
  create:async reason=>{
    backupClient(true);
    const {data,error}=await state.client.rpc('create_user_data_backup',{
      p_reason:String(reason||'manual:web-v1.12').slice(0,100)
    });
    if(error)throw error;
    if(!Number.isSafeInteger(Number(data))||Number(data)<=0)throw new Error('Unexpected backup creation response.');
    return Number(data);
  },
  read:async backupId=>{
    const {client,userId}=backupClient();
    if(!Number.isSafeInteger(Number(backupId))||Number(backupId)<=0)throw new Error('Invalid backup identifier.');
    const {data,error}=await client.from('user_data_backups')
      .select('id,user_id,reason,row_count,created_at,snapshot')
      .eq('user_id',userId).eq('id',Number(backupId)).maybeSingle();
    if(error)throw error;
    if(!data||data.user_id!==userId)throw new Error('Backup not found or not owned by current user.');
    return data;
  },
  currentIndex:async()=>{
    const {client,userId}=backupClient(),rows=[];
    for(let offset=0;offset<10000;offset+=500){
      if(state.user?.id!==userId||!state.syncReady)throw new Error('Session changed while reading live data.');
      const {data,error}=await client.from('user_data')
        .select('kind,item_id,deleted_at').eq('user_id',userId)
        .order('kind',{ascending:true}).order('item_id',{ascending:true})
        .range(offset,offset+499);
      if(error)throw error;
      rows.push(...(data||[]));
      if(!data||data.length<500)return rows;
    }
    throw new Error('Live dataset exceeds the supported 10,000-row preview limit. No records changed.');
  },
  restoreMissing:async (rows,expectedOwner)=>{
    const {client,userId}=backupClient(true);
    if(expectedOwner!==userId)throw new Error('Backup belongs to a different account.');
    if(!Array.isArray(rows)||!rows.length||rows.length>5000)
      throw new Error('Invalid or oversized missing-row selection.');
    const safe=new Set(BACKUP_SAFE_KINDS),known=new Set();
    // Validate every row before creating a pre-restore snapshot.
    for(const r of rows){
      const key=String(r?.kind||'')+'|'+String(r?.item_id||'');
      if(!r||!safe.has(r.kind)||typeof r.item_id!=='string'||
        !r.item_id||r.item_id.length>180||r.item_id.includes('|')||
        !r.payload||typeof r.payload!=='object'||Array.isArray(r.payload)||
        (r.payload.id!=null&&String(r.payload.id)!==r.item_id)||
        r.deleted_at!=null||known.has(key))throw new Error('Invalid or duplicate restore record. Nothing changed.');
      known.add(key);
    }
    const {data:snapshotId,error:backupError}=await client.rpc('create_user_data_backup',{
      p_reason:'pre-restore-missing:web-v1.12'
    });
    if(backupError||!Number(snapshotId))throw backupError||new Error('Safety backup failed. Restore cancelled.');
    let inserted=0;
    // Small batches: onConflict do nothing. Active AND soft-deleted rows are
    // preserved. Server constraints enforce uniqueness atomically with every batch.
    for(let i=0;i<rows.length;i+=25){
      if(!backupReady()||state.user?.id!==userId)
        throw new Error('Restore stopped: login/sync state changed. '+inserted+' rows may have been created.');
      const batch=rows.slice(i,i+25).map(r=>({
        user_id:userId,kind:r.kind,item_id:r.item_id,payload:r.payload,
        deleted_at:null,device_id:state.deviceId,updated_at:new Date().toISOString()
      }));
      const {data,error}=await client.from('user_data')
        .upsert(batch,{onConflict:'user_id,kind,item_id',ignoreDuplicates:true})
        .select('item_id');
      if(error)throw new Error('Restore stopped after '+inserted+' new rows. '+error.message);
      inserted+=(data||[]).length;
    }
    return {inserted,preBackupId:Number(snapshotId)};
  },
  // The existing server RPC OVERWRITES matching active records and resurrects
  // soft-deleted rows. UI must show exact risk and require explicit typed consent.
  restoreFullMerge:async backupId=>{
    backupClient(true);
    if(!Number.isSafeInteger(Number(backupId))||Number(backupId)<=0)
      throw new Error('Invalid restore backup ID.');
    const {data,error}=await state.client.rpc('restore_user_data_backup_merge',{
      p_backup_id:Number(backupId)
    });
    if(error)throw error;
    return Number(data)||0;
  },
  refresh:async()=>{
    backupClient(true);
    await refreshAll();
    return state.syncReady;
  }
});
window.LifeDashMobilityBridge=Object.freeze({
 ready:()=>Boolean(state.user&&state.session&&state.syncReady),
 identity:()=>state.user?.id||null,
 snapshot:()=>{
  if(!state.user||!state.session||!state.syncReady)return null;
  const kinds=['vehicles','journey_plans_beta','documents'];
  return Object.fromEntries(kinds.map(kind=>[kind,(state.data[kind]||[]).map(item=>({...item}))]));
 },
 saveVehicle:async patch=>{
  if(!state.user||!state.session||!state.syncReady||OS_CHILD)throw Error('Sign in and finish sync first.');
  if(!patch||typeof patch!=='object')throw Error('Missing vehicle data.');
  const id=String(patch.id||('web-vehicle-'+(crypto.randomUUID?.()||Date.now()))).slice(0,120);
  const found=(state.data.vehicles||[]).find(x=>String(x.id)===id);
  const allowed=['name','brand','model','year','licensePlate','color','fuelType','notes','currentKm',
   'nextServiceKm','lastService','insuranceExpires','registrationExpires','technicalExpires','services','fuelHistory'];
  const data={...found,id};
  for(const key of allowed)if(Object.prototype.hasOwnProperty.call(patch,key))data[key]=patch[key];
  const textKeys=['name','brand','model','year','licensePlate','color','fuelType','notes'];
  for(const key of textKeys)if(data[key]!==undefined&&data[key]!==null)data[key]=String(data[key]).trim().slice(0,key==='notes'?2000:120);
  if(!data.name&&!data.brand&&!data.model)throw Error('Enter a vehicle name, brand or model.');
  for(const key of ['currentKm','nextServiceKm']){
   if(data[key]===''||data[key]===undefined||data[key]===null){delete data[key];continue}
   const v=Number(data[key]);if(!Number.isFinite(v)||v<0||v>50000000)throw Error('Invalid mileage.');
   data[key]=v;
  }
  for(const key of ['insuranceExpires','registrationExpires','technicalExpires','lastService']){
   if(!data[key]){delete data[key];continue}
   if(!/^\d{4}-\d{2}-\d{2}$/.test(String(data[key])))throw Error('Invalid date.');
  }
  for(const key of ['services','fuelHistory'])
   if(data[key]!==undefined&&(!Array.isArray(data[key])||data[key].length>300))throw Error('Too many history items.');
  data.createdAt=found?.createdAt||patch.createdAt||new Date().toISOString();
  await upsertRecord('vehicles',stampVehicle(found,data,new Date().toISOString()));
  return (state.data.vehicles||[]).find(x=>String(x.id)===id);
 },
 saveJourney:async draft=>{
  if(!state.user||!state.session||!state.syncReady||OS_CHILD)throw Error('Sign in and sync first.');
  const id=String(draft?.id||('web-journey-'+(crypto.randomUUID?.()||Date.now()))).slice(0,120);
  const old=(state.data.journey_plans_beta||[]).find(x=>String(x.id)===id);
  const title=String(draft?.title||'').trim().slice(0,180),stops=draft?.stops;
  const iso=x=>{
   const match=String(x||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
   if(!match)return false;
   const d=new Date(+match[1],+match[2]-1,+match[3],12);
   return d.getFullYear()===+match[1]&&d.getMonth()+1===+match[2]&&d.getDate()===+match[3];
  };
  const clock=x=>!x||/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x));
  if(!title||!iso(draft.startDate)||!clock(draft.startTime))throw Error('Enter valid trip name, date and time.');
  if(!Array.isArray(stops)||stops.length<2||stops.length>15)throw Error('Select between 2 and 15 map places.');
  for(let i=0;i<stops.length;i++){
   const x=stops[i],p=x?.place,lat=Number(p?.latitude),lon=Number(p?.longitude);
   if(!p||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180||
     (lat===0&&lon===0)||!String(p.displayName||p.name||'').trim()||!iso(x.date)||!clock(x.arrivalTime)||!clock(x.departureTime))
     throw Error('Invalid place, date or time at stop '+(i+1));
  }
  const now=new Date().toISOString();
  const saved={...old,id,schemaVersion:old?.schemaVersion||2,title,
   startDate:draft.startDate,startTime:draft.startTime||'',timeMode:old?.timeMode||'depart',
   stops:stops.map(x=>({...x})),segments:Array.isArray(old?.segments)?old.segments:[],
   travelWorkspace:old?.travelWorkspace||{schemaVersion:1,notes:'',packing:[],reservations:[],memories:[]},
   reminders:old?.reminders||[],documents:old?.documents||[],
   createdAt:old?.createdAt||now,updatedAt:now};
  await upsertRecord('journey_plans_beta',saved);
  return (state.data.journey_plans_beta||[]).find(x=>String(x.id)===id);
 },
 deleteVehicle:async id=>{
  if(!state.user||!state.session||!state.syncReady||OS_CHILD)throw Error('Sign in and finish sync first.');
  const target=(state.data.vehicles||[]).find(x=>String(x.id)===String(id));
  if(!target)throw Error('Vehicle not found. Refresh data.');
  await tombstoneRecord('vehicles',String(id));
  return true;
 }
});
window.LifeDashDocumentsBridge=Object.freeze({
  ready:()=>Boolean(state.user&&state.session&&state.syncReady),
  identity:()=>state.user?.id||null,
  snapshot:()=>state.user&&state.session&&state.syncReady?
    (state.data.documents||[]).map(doc=>({...doc})):null,
  saveMetadata:async (id,patch)=>{
    if(!state.user||!state.session||!state.syncReady||OS_CHILD)throw Error('Sign in and sync first.');
    const old=(state.data.documents||[]).find(x=>String(x.id)===String(id));
    if(!old)throw Error('Document not found. Refresh first.');
    const name=String(patch?.name||'').trim(),category=String(patch?.category||'').trim(),
     note=String(patch?.note||'').trim(),expiresAt=String(patch?.expiresAt||'').trim(),tags=patch?.tags;
    if(!name||name.length>170||category.length>70||note.length>2500||
      (expiresAt&&!/^\d{4}-\d{2}-\d{2}$/.test(expiresAt))||
      !Array.isArray(tags)||tags.length>24||tags.some(v=>typeof v!=='string'||v.length>40))
      throw Error('Invalid document name, category, date, notes or tags.');
    // Preserve private file path, attachments, reminders and all unknown Android fields.
    const saved={...old,name,category,note,expiresAt:expiresAt||null,tags,updatedAt:new Date().toISOString()};
    await upsertRecord('documents',saved);
    return (state.data.documents||[]).find(x=>String(x.id)===String(id));
  },
  readFile:async id=>{
    if(!state.user||!state.session||!state.syncReady||!state.client)
      throw new Error('Sign in and finish secure sync first.');
    const doc=(state.data.documents||[]).find(x=>String(x.id)===String(id));
    if(!doc)throw new Error('Document is no longer in your synced records. Refresh data.');
    const path=String(doc.storagePath||'');
    // Local Android file:// URIs are not web-readable. Never use an untrusted URL.
    if(!path.startsWith(state.user.id+'/documents/')||
       path.includes('..')||/[?#\\]/.test(path))
      throw new Error('This document has no accessible cloud file. It may exist only on your Android device.');
    const {data,error}=await state.client.storage.from('lifedash-attachments').download(path);
    if(error||!(data instanceof Blob))
      throw new Error('Could not securely download this document: '+(error?.message||'File unavailable.'));
    return {blob:data,name:String(doc.name||'Document').slice(0,170),
      mime:String(doc.mimeType||data.type||'application/octet-stream').slice(0,90)};
  }
});
// Web Dashboard v1.19: read-only snapshot of canonical synced records.
// No new queries, provider changes, browser GPS requests or record writes.
// v1.28: same-origin, parent-only Desktop child capability.
// No credentials enter URLs/messages or localStorage; the existing client stays
// inside the same origin and the caller must be a registered live iframe.
window.LifeDashChildContextV128=Object.freeze({
 boot:(child,page,token)=>{
   if(OS_CHILD||!state.client||!state.session||!state.user||!state.syncReady||
      typeof page!=='string'||typeof token!=='string')return null;
   let childUrl;
   try{childUrl=new URL(child.location.href);
      if(childUrl.origin!==location.origin)return null;
   }catch(_){return null}
   const iframe=[...document.querySelectorAll('#ldp124Windows iframe.ldp124-frame')]
     .find(f=>f.contentWindow===child);
   if(!iframe)return null;
   const frameUrl=new URL(iframe.src,location.href);
   if(frameUrl.origin!==location.origin||
      frameUrl.searchParams.get('ldpWindow')!==page||
      (frameUrl.searchParams.get('ldpLoad')||'')!==token||
      childUrl.searchParams.get('ldpWindow')!==page||
      (childUrl.searchParams.get('ldpLoad')||'')!==token)return null;
   return {ownerId:state.user.id,client:state.client,
     user:state.user,session:state.session,
     profile:{...(state.profile||{})},deviceId:state.deviceId,
     data:Object.fromEntries(KINDS.map(kind=>[kind,(state.data[kind]||[]).map(row=>({...row}))]))};
 },
 changed:(child,kind,row,deleted)=>{
   if(OS_CHILD||!KINDS.includes(kind)||!row?.id)return;
   const iframe=[...document.querySelectorAll('#ldp124Windows iframe.ldp124-frame')]
      .find(f=>f.contentWindow===child);
   if(!iframe||!state.user||!state.session||!state.syncReady)return;
   // Never trust an iframe-supplied payload as authoritative, even if it is
   // same-origin. Read exactly the changed kind back through the existing
   // authenticated RLS owner query after the child write was successful.
   const owner=state.user.id;
   void loadKind(kind).then(rows=>{
     if(state.user?.id!==owner||!state.syncReady)return;
     state.data[kind]=rows;updateCounts();render();
   }).catch(error=>console.warn('Desktop record sync',error));
 }

});
// Vehicle photos: the same private storage, file names, limits and record fields as the Android app.
const PHOTO_BUCKET='lifedash-attachments';
const photoReady=()=>{if(!state.user||!state.session||!state.syncReady||!state.client)throw Error('sync')};
const photoOwn=path=>typeof path==='string'&&path.startsWith(state.user.id+'/vehicles/')&&!path.includes('..')&&!/[?#\\]/.test(path);
const vehicleById=id=>(state.data.vehicles||[]).find(x=>String(x.id)===String(id));
async function dropPhotoFile(p){
 if(!p?.storagePath||!photoOwn(p.storagePath))return;
 try{await state.client.storage.from(PHOTO_BUCKET).remove([p.storagePath]);await state.client.from('attachment_metadata').delete().eq('id',p.id).eq('user_id',state.user.id)}catch(_){}
}
// The phone joins two copies of a vehicle field by field, by these marks. Without them it would put its old value back.
function stampVehicle(old,next,now){
 const LISTS=['services','fuelHistory'],META=new Set([...LISTS,'updatedAt','fieldAt','removedEntries','currentKm','kmSetAt','lastService','id','_sync','createdAt']);
 const same=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
 const v={...next,fieldAt:{...(old?.fieldAt||{})},removedEntries:{...(old?.removedEntries||{})},updatedAt:now};
 for(const k of new Set([...Object.keys(old||{}),...Object.keys(next)]))if(!META.has(k)&&!same(old?.[k],next[k]))v.fieldAt[k]=now;
 for(const list of LISTS){
  if(!Array.isArray(next[list])&&!Array.isArray(old?.[list]))continue;
  const was=new Map((old?.[list]||[]).map(x=>[x.id,x])),has=new Set((next[list]||[]).map(x=>x.id));
  v[list]=(next[list]||[]).map(x=>same(was.get(x.id),x)?x:{...x,updatedAt:now});
  for(const id of was.keys())if(id&&!has.has(id))v.removedEntries[id]=now;
 }
 if(old&&!same(old.currentKm,next.currentKm))v.kmSetAt=now;
 return v;
}
window.LDPNeoVehiclePhotos=Object.freeze({
 read:async id=>{
  photoReady();const path=vehicleById(id)?.photo?.storagePath;if(!photoOwn(path))throw Error('photo');
  const {data,error}=await state.client.storage.from(PHOTO_BUCKET).download(path);if(error||!(data instanceof Blob))throw Error('photo');return data;
 },
 save:async(id,blob)=>{
  photoReady();const found=vehicleById(id);if(!found)throw Error('sync');
  if(!(blob instanceof Blob)||!blob.size||blob.size>10485760)throw Error('image');
  const safe=s=>String(s).replace(/[^a-zA-Z0-9._-]/g,'_'),uid=state.user.id,now=new Date().toISOString();
  const aid='att-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),path=uid+'/vehicles/'+safe(id)+'/'+aid+'.jpg',c=state.client;
  const photo={id:aid,name:'vehicle.jpg',uri:'',type:'image',mimeType:'image/jpeg',size:blob.size,createdAt:now,module:'vehicles',recordId:String(id),storagePath:path,uploadPending:false};
  const r=await c.rpc('reserve_attachment_upload',{p_storage_path:path,p_size_bytes:blob.size});if(r.error)throw r.error;if(r.data!==true)throw Error('quota');
  try{
   const u=await c.storage.from(PHOTO_BUCKET).upload(path,blob,{contentType:'image/jpeg',upsert:true});if(u.error)throw u.error;
   const m=await c.from('attachment_metadata').upsert({id:aid,user_id:uid,module:'vehicles',record_id:String(id),storage_path:path,file_name:'vehicle.jpg',mime_type:'image/jpeg',size_bytes:blob.size,updated_at:now},{onConflict:'id'});if(m.error)throw m.error;
   await upsertRecord('vehicles',stampVehicle(found,{...found,photo},now));
  }catch(e){await dropPhotoFile(photo);throw e}
  finally{try{await c.rpc('release_attachment_reservation',{p_storage_path:path})}catch(_){}}
  await dropPhotoFile(found.photo);
 },
 remove:async id=>{
  photoReady();const found=vehicleById(id);if(!found?.photo)return;const next={...found};delete next.photo;
  await upsertRecord('vehicles',stampVehicle(found,next,new Date().toISOString()));await dropPhotoFile(found.photo);
 }
});
// Web 2.0: what the app's own Transit, Road, Fuel, Borders and Route code needs: signed-in calls to the same server functions,
// and reading of the public border/fuel tables and the person's own family list. No other table.
const APP_TABLES=new Set(['border_official_current_v1','fuel_official_current_v1','family_group_members','family_groups','family_shared_items']);
window.LDPNeoApp=Object.freeze({
 userId:()=>state.session&&state.user?state.user.id:'',
 from:table=>{if(!APP_TABLES.has(table)||!state.client||!state.user)throw Error('Not available');return state.client.from(table)},
 invoke:async(name,body,signal)=>{
  if(!state.user||!state.client||!/^[a-z0-9-]{3,60}$/.test(name))return{data:null,error:Object.assign(Error('Sign in first'),{context:{status:401}})};
  try{
   const ask=async()=>{const {data}=await state.client.auth.getSession(),c=window.LIFEDASH_CONFIG,stop=new AbortController(),k=setTimeout(()=>stop.abort(),20000);
    signal?.addEventListener?.('abort',()=>stop.abort());
    try{return await fetch(c.supabaseUrl+'/functions/v1/'+name,{method:'POST',signal:stop.signal,headers:{apikey:c.publishableKey,Authorization:'Bearer '+(data?.session?.access_token||''),'Content-Type':'application/json'},body:JSON.stringify(body||{})})}finally{clearTimeout(k)}};
   let r=await ask();if(r.status===401){await state.client.auth.refreshSession().catch(()=>{});r=await ask()}
   if(!r.ok)return{data:null,error:Object.assign(Error('HTTP '+r.status),{context:r})};
   return{data:await r.json(),error:null};
  }catch(e){return{data:null,error:Object.assign(Error(String(e?.message||'No connection')),{context:{status:0}})}}
 }
});
// Records changed on the phone: asks only for what is newer than the last answer.
const stampOf=rows=>rows.map(x=>x.id+':'+x._sync?.revision).sort().join();
async function followRecords(){
 if(OS_CHILD||!state.user||!state.session||!state.syncReady||state.loading||document.querySelector('dialog[open]'))return false;
 const uid=state.user.id,focus=document.activeElement,typing=()=>$('#content')?.contains(focus)&&/^(INPUT|TEXTAREA|SELECT)$/.test(focus?.nodeName||'');
 if(!state.mark){for(const k of KINDS)for(const x of state.data[k]||[])if(!(Date.parse(state.mark)>=Date.parse(x._sync?.updated_at)))state.mark=x._sync?.updated_at;state.mark||=new Date(Date.now()-6e4).toISOString()}
 const {data,error}=await state.client.from('user_data').select('kind,updated_at').eq('user_id',uid).gt('updated_at',state.mark).order('updated_at',{ascending:false}).limit(500);
 if(error||state.user?.id!==uid)return false;
 const changed=[];
 for(const kind of new Set((data||[]).map(x=>x.kind))){if(!KINDS.includes(kind))continue;
  const rows=await loadKind(kind);if(state.user?.id!==uid||document.querySelector('dialog[open]'))return false;
  if(stampOf(rows)!==stampOf(state.data[kind]||[]))changed.push(kind);state.data[kind]=rows}
 if(data?.length)state.mark=data[0].updated_at;
 if(changed.length){state.lastSync=new Date();updateCounts();document.dispatchEvent(new CustomEvent('neo:data',{detail:changed}));state.redraw=true;if(changed.includes('journey_plans_beta'))document.dispatchEvent(new CustomEvent('lifedash:journey-saved'))}
 if(state.redraw&&!typing()){state.redraw=false;if(['notes','tasks','finance','documents','vehicles','calendar','radio'].includes(state.page)){const y=scrollY;render();scrollTo(0,y)}}
 return changed.length>0;
}
// Web 2.0: same read-only snapshot, plus family records and the phone's own location/alert choices.
window.LifeDashNeoBridge=Object.freeze({
 ready:()=>Boolean(state.client&&state.session&&state.user&&state.syncReady),
 page:()=>state.page,
 go:page=>{if(TITLES[page])setPage(page)},
 open:(mode,id)=>openEditor(mode,id),
 refresh:()=>refreshAll(),
 follow:()=>followRecords(),
 saveRoute:item=>upsertRecord('route_planner_saved',item),
 removeRoute:id=>tombstoneRecord('route_planner_saved',id),
 loading:()=>state.loading,
 person:()=>({first:String(state.profile?.first_name||String(state.profile?.name||state.user?.user_metadata?.name||'').split(/\s+/)[0]||'').trim(),
   city:String(state.profile?.city||'').trim(),country:String(state.profile?.country||state.user?.user_metadata?.country||'').trim()}),
 data:kind=>state.user&&state.syncReady?(state.data[kind]||[]).map(row=>({...row})):[]
});
window.LifeDashDashboardBridge=Object.freeze({
 ready:()=>Boolean(state.client&&state.session&&state.user&&state.syncReady),
 identity:()=>state.user?.id||null,
 profile:()=>({
   city:String(state.profile?.city||''),
   country:String(state.profile?.country||state.user?.user_metadata?.country||'DE'),
   language:String(state.profile?.language||state.user?.user_metadata?.language||'en')
 }),
 snapshot:()=>{
   if(!state.client||!state.session||!state.user||!state.syncReady)return null;
   return Object.fromEntries([
     'notes','family_tasks','manual_reminders','documents','finance_transactions','vehicles','journey_plans_beta'
   ].map(k=>[k,(state.data[k]||[]).map(row=>({...row}))]));
 },
 desktopPrefs:()=>state.user&&state.syncReady?state.profile?.web_desktop_prefs||null:null,
 saveDesktopPrefs:async input=>{
   if(!state.client||!state.session||!state.user||!state.syncReady)
     throw new Error('Sign in and sync before saving your layout.');
   const uid=state.user.id;
   if(!input||typeof input!=='object'||Array.isArray(input))
     throw new Error('Invalid desktop preferences.');
   const raw=JSON.stringify(input);
   if(raw.length>4500)throw new Error('Desktop settings are too large.');
   const {data,error}=await state.client.from('profiles')
     .update({web_desktop_prefs:input}).eq('id',uid)
     .select('id,web_desktop_prefs').single();
   if(error)throw error;
   if(!data||data.id!==uid||state.user?.id!==uid)
     throw new Error('Profile session changed while saving.');
   if(state.profile)state.profile.web_desktop_prefs=data.web_desktop_prefs;
   return true;
 }
});
// Desktop OS v1.24: app-only, RLS-scoped profile window settings.
window.LifeDashOSBridge=Object.freeze({
 ready:()=>Boolean(state.client&&state.session&&state.user&&state.syncReady),
 identity:()=>state.user?.id||null,
 prefs:()=>state.user&&state.syncReady?state.profile?.web_os_prefs||null:null,
 save:async prefs=>{
  if(!state.client||!state.session||!state.user||!state.syncReady)
   throw new Error('Secure session is not ready.');
  if(!prefs||typeof prefs!=='object'||Array.isArray(prefs)||JSON.stringify(prefs).length>7500)
   throw new Error('Window settings are invalid.');
  const uid=state.user.id;
  const {data,error}=await state.client.from('profiles')
   .update({web_os_prefs:prefs}).eq('id',uid).select('id,web_os_prefs').single();
  if(error)throw error;
  if(data?.id!==uid||state.user?.id!==uid)throw new Error('Account session changed.');
  if(state.profile)state.profile.web_os_prefs=data.web_os_prefs;
  return true;
 }
});
window.LifeDashCalendarBridge=Object.freeze({
  ready:()=>Boolean(state.user&&state.session&&state.syncReady),
  identity:()=>state.user?.id||null,
  snapshot:()=>{
    if(!state.user||!state.session||!state.syncReady)return null;
    const kinds=['notes','family_tasks','manual_reminders','documents','family_members'];
    return Object.fromEntries(kinds.map(kind=>[
      kind,(state.data[kind]||[]).map(item=>({...item}))
    ]));
  }
});
// Web v1.10 Explore: existing per-user protected nearby-places service.
// No exposed provider keys, no continuous GPS tracking, and no data writes.
window.LifeDashExploreBridge=Object.freeze({
  ready:()=>Boolean(state.user&&state.session&&state.syncReady),
  identity:()=>state.user?.id||null,
  profileCity:()=>String(state.profile?.city||''),
  nearby:async options=>{
    const response=await invokeWorldSecure('nearby-places',options);
    if(!Array.isArray(response.places))throw new Error('Nearby places response unavailable.');
    return response;
  },
  cities:async query=>{
    const response=await invokeWorldSecure('nearby-places',{action:'geocode-city',query,lang:'en'});
    if(!Array.isArray(response.cities))throw new Error('City search response unavailable.');
    return response.cities;
  }
});
// Web v1.16: read-only News/RSS; authenticated country-first edge gateway.
// Loaded only by the independent News page, never by Dashboard or Radio.
window.LifeDashNewsBridge=Object.freeze({
 ready:()=>Boolean(state.client&&state.session&&state.user&&state.syncReady),
 identity:()=>state.user?.id||null,
 profileCountry:()=>String(state.profile?.country||state.user?.user_metadata?.country||'DE'),
 profileLanguage:()=>String(state.profile?.language||state.user?.user_metadata?.language||'en'),
 news:async(country,category,signal)=>{
   if(!state.user||!state.syncReady)throw new Error('Sign in and complete secure sync first.');
   const data=await invokeWorldSecure('news-rss',{country,category},signal);
   if(!Array.isArray(data.items)||data.items.length>40)throw new Error('News source returned an invalid response.');
   return data;
 }
});
window.LifeDashWorldBridge=Object.freeze({
  authenticated:()=>Boolean(state.user&&state.session),
  identity:()=>state.user?.id||null,
  profileCity:()=>String(state.profile?.city||''),
  air:async location=>{
    const data=await invokeWorldSecure('air-traffic-nearby',location);
    if(!Array.isArray(data.aircraft))throw new Error('Air Traffic response unavailable');
    return data;
  },
  fires:async bounds=>{
    const data=await invokeWorldSecure('nasa-firms-nearby',bounds);
    if(!Array.isArray(data.fires))throw new Error('FIRMS response unavailable');
    return data.fires;
  }
});
window.LifeDashRadioBridge=Object.freeze({
  authenticated:()=>Boolean(state.user&&state.session),
  ready:()=>Boolean(state.user&&state.session&&state.syncReady),
  favorites:()=>state.user&&state.syncReady?[...(state.data.radio_favorites||[])]:[],
  saveFavorite:async item=>{
    if(!state.user||!state.syncReady)throw new Error('Sign in and finish sync first.');
    if(!item||typeof item.id!=='string'||!item.id.trim()||item.stationuuid!==item.id)throw new Error('Invalid station identifier.');
    return upsertRecord('radio_favorites',item);
  },
  removeFavorite:async id=>{
    if(!state.user||!state.syncReady)throw new Error('Sign in and finish sync first.');
    return tombstoneRecord('radio_favorites',String(id));
  }
});
window.addEventListener('hashchange',()=>{const p=location.hash.slice(1);if(TITLES[p])setPage(p)});
window.addEventListener('online',()=>state.session&&refreshAll());
window.addEventListener('focus',()=>{if(state.session&&state.lastSync&&Date.now()-state.lastSync.getTime()>120000)refreshAll()});
init().then(()=>{const p=location.hash.slice(1);if(TITLES[p]&&state.page!==p)setPage(p)});
})();
