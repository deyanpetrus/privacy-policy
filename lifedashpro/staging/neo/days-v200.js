/* Today, next 5 days, notifications and calendar: the same rules as the app, and records that follow the phone by themselves. */
(()=>{
'use strict';
const A=window.LDPNeoAgenda,app=document.getElementById('appView'),content=document.getElementById('content');
const B=()=>window.LifeDashNeoBridge,ready=()=>!app.classList.contains('hidden')&&Boolean(B()?.ready());
const pad=n=>String(n).padStart(2,'0'),iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const plus=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return iso(d)};
let line=[],cal=[],sig='',owner='',run=0,sharedAt=0;
const PAGE=[[/^\/apps\/notes/,'notes'],[/^\/apps\/tasks/,'tasks'],[/tab=transactions/,'finance'],[/tab=vehicles/,'vehicles'],[/^\/apps\/documents/,'documents'],[/^\/apps\/family/,'family'],[/^\/apps\/journey|^\/apps\/travel/,'journey']];
const pageOf=x=>(PAGE.find(p=>p[0].test(x.route||''))||[,'calendar'])[1];
const idOf=x=>{const m=/[?&](?:noteId|taskId|transactionId)=([^&]+)/.exec(x.route||'');return m?decodeURIComponent(m[1]):''};
async function build(){
 if(!ready()){if(line.length||cal.length){line=[];cal=[];sig='';owner=''}return}
 const id=window.LifeDashDashboardBridge.identity(),mine=++run;if(id!==owner){owner=id;line=[];cal=[];sig='';sharedAt=0}
 const y=new Date().getFullYear();
 const[a,b]=await Promise.all([A.timeline(10),A.items((y-1)+'-01-01',(y+2)+'-12-31')]).catch(e=>{console.warn('agenda',e);return[line,cal]});
 if(mine!==run||id!==owner)return;
 const s=iso(new Date())+window.LDPNeoText.code()+JSON.stringify([a,b]);if(s!==sig){sig=s;line=a;cal=b;document.dispatchEvent(new Event('neo:agenda'))}
 // tasks the family shares are kept in the family list, not in the own records
 if(Date.now()-sharedAt>3e5){sharedAt=Date.now();A.shared().then(r=>{if(r.changed&&id===owner)build()}).catch(()=>{})}
}
function open(x){const p=pageOf(x),id=idOf(x),mode={notes:'notes',tasks:'tasks',finance:'finance'}[p];B().go(p);if(mode&&id&&B().data({notes:'notes',tasks:'family_tasks',finance:'finance_transactions'}[p]).some(r=>String(r.id)===id))setTimeout(()=>B().open(mode,id),60)}
window.LDPNeoDays=Object.freeze({line:()=>line,calendar:()=>cal,build,open,pageOf,today:()=>iso(new Date()),plus});
let q=0;const soon=()=>{clearTimeout(q);q=setTimeout(build,30)};
new MutationObserver(soon).observe(content,{childList:true});new MutationObserver(soon).observe(app,{attributes:true,attributeFilter:['class']});
document.addEventListener('neo:data',soon);let day=iso(new Date());
/* The phone writes to the same account. A small question every 30 seconds: is anything newer? */
let busy=false;
async function look(){const d=iso(new Date());if(d!==day){day=d;build()}if(busy||document.hidden||!navigator.onLine||!ready()||B().loading())return;busy=true;try{await B().follow()}catch(_){}finally{busy=false}}
setInterval(look,3e4);document.addEventListener('visibilitychange',()=>{if(!document.hidden)look()});addEventListener('focus',look);
})();
