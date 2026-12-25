// Public links and dated notices are independent of the licensed queue product.
// They must never be treated as measured delays, live alerts or GPS locations.
export type Row=Record<string,any>;
export const CODES:Record<string,number>={MK:15,RS:13,AL:21,BA:17};
const neighbors:Record<string,string[]>={MK:["RS","AL"],RS:["MK","BA"],AL:["MK"],BA:["RS"]};
export const country=(n:unknown)=>Object.keys(CODES).find(k=>String(n)===String(CODES[k])||k===String(n).toUpperCase())||"";
export const adjacent=(a:string,b:string)=>Object.hasOwn(neighbors,a)&&neighbors[a].includes(b);
export const validId=(id:unknown):id is string=>typeof id==="string"&&/^id_[0-9]{1,10}$/.test(id);
export const array=(n:unknown):Row[]=>Array.isArray(n)?n.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)):[];
const links:Record<string,string>={
 MK:"https://amsm.mk/sostojba-na-patishta/",
 RS:"https://www.putevi-srbije.rs/index.php/sr/stanje-na-drzavnim-putevima",
 BA:"https://bihamk.ba/",BG:"https://datasheet.api.bg/",GR:"https://www.astynomia.gr/"
};
export function reference(cc:string,dest="",now=Date.now()){
 const fromMK=cc==="MK";
 const pairs=[["BG","Деве Баир","Ѓуешево"],["BG","Делчево","Станке Лисичково"],["BG","Ново Село","Златарево"],
              ["GR","Богородица","Евзони"],["GR","Стар Дојран","Дојрани"],["GR","Меџитлија","Ники"]];
 const crossings=pairs.flatMap(([other,left,right])=>{
   if(!fromMK&&cc!==other)return [];
   const to=fromMK?other:"MK";
   if(dest&&to!==dest)return [];
   return [{name:fromMK?left:right,opposite:fromMK?right:left,from:cc,to,kind:"reference",
     wait_min:null,queue:null,live:false,status:"no_wait_data",source:"LifeDashPro · reference",
     information_url:links.MK}];
 });
 const notices:Row[]=[];
 if(crossings.some(x=>x.from==="BG"||x.to==="BG")&&now>=Date.parse("2026-09-14T00:00:00+02:00")&&now<Date.parse("2027-09-10T00:00:00+02:00")){
   notices.push({id:"mk-delcevo-a3-20260914",road:"A3",country:"MK",crossing:"Делчево",
     label_mk:"Поради реконструкција на преминот Делчево е најавена по една лента за секој правец. Можни се задржувања.",
     source:"Општина Делчево",url:"https://www.delcevo.gov.mk/soopstenija/35263",
     published:"2026-09-14",announced_start:"2026-09-10",announced_duration:"P1Y",
     kind:"published_notice",live:false,wait_min:null});
 }
 if((cc==="MK"&&(!dest||dest==="RS")||cc==="RS"&&!dest)&&
    now>=Date.parse("2026-12-15T00:00:00+01:00")&&now<Date.parse("2026-12-22T00:00:00+01:00")){
   notices.push({id:"rs-presevo-ia1-20261215",road:"IA1",country:"RS",direction:"towards Niš",
     label_mk:"Патишта на Србија најави работи за проширување на наплатната станица Прешево кон Ниш, зависно од времето.",
     source:"Путеви Србије",url:links.RS,published:"2026-12-15",kind:"published_notice",live:false,wait_min:null});
 }
 return {crossings,notices,links:[...new Set([cc,...(dest?[dest]:crossings.map(x=>x.to))])]
   .filter(k=>Object.hasOwn(links,k)).map(k=>({country:k,url:links[k]}))};
}
export function catalog(data:Row,cc:string,allowed:string[]):{checkpoints:Row[],count:number}{
 const seen=new Set<string>();
 const ranked=array(data?.checkpoints??data).filter(p=>{
    const a=country(p.origin),b=country(p.destination);
    if(!allowed.includes(a)||!allowed.includes(b)||!adjacent(a,b)||a!==cc&&b!==cc||
       !validId(p.ppid)||![1,3].includes(Number(p.status))||p.redirect_to)return false;
    const k=[p.ppid,a,b,p.crossing_type].join("|");if(seen.has(k))return false;
    seen.add(k);return true;
 }).map(p=>({name:p.name,ppid:p.ppid,from:country(p.origin),to:country(p.destination),...p}));
 // Stable grouping for old test builds which show the first row as the sample.
 // Shipping UI must still use ppid + direction + profile. No fixed checkpoint.
 const rank=(p:Row)=>(Number(p.status)===1?0:8)+(Number(p.crossing_type)===4?0:4)+(country(p.origin)===cc?0:2)+(p.has_live_data===false?1:0);
 ranked.sort((a,b)=>rank(a)-rank(b));
 return {checkpoints:ranked,count:ranked.length};
}
export const numberOrNull=(value:unknown):number|null=>{
 if(!(typeof value==="number"||typeof value==="string"&&/^\d+(?:\.\d+)?$/.test(value)))return null;
 const n=Number(value);return Number.isFinite(n)&&n>=0?n:null;
};
function stamp(input:unknown):number|null{
 if(typeof input==="number"&&Number.isFinite(input)&&input>0)return input>1e12?input:input*1000;
 if(typeof input!=="string"||!/(Z|[+-]\d\d:?\d\d)$/i.test(input))return null;
 const n=Date.parse(input);return Number.isFinite(n)?n:null;
}
export function snapshot(row:Row|undefined,fetched:string,now:number){
 if(!row||row.stale===true||row.found===false||Number(row.type_of_data)===2)return null;
 const age=numberOrNull(row.age_min);
 const t=stamp(row.updated_at??row.observed_at)??(age===null?null:Date.parse(fetched)-age*60000);
 if(t===null||!Number.isFinite(t)||t>now||now-t>3600000)return null;
 const queue=numberOrNull(row.queue_now??row.queue),wait=numberOrNull(row.wait_min);
 if(queue===null&&wait===null)return null;
 return {wait_min:wait,queue_now:queue,age_min:Math.floor((now-t)/60000),observed_at:new Date(t).toISOString(),
   updated_at:row.updated_at??null,timezone:row.timezone??null,data_quality:row.data_quality??null,
   trend_direction:row.trend_direction??null, trend_percent:row.trend_percent??null,
   estimated:true,delayed:true};
}
export function queueReply(raw:Row,when:string,now:number,history=false){
 const fresh=snapshot(raw?.snapshot,when,now);
 const all=array(raw?.series??raw).filter(p=>{
   const t=numberOrNull(p.time);
   return t!==null&&Number(p.type_of_data)===1&&t*1000<=now&&now-t*1000<(history?86400000:3600000);
 }).sort((a,b)=>Number(b.time)-Number(a.time));
 // Default legacy test reads element zero. Only use actual, recent observations.
 // An explicit history request preserves the upstream chronological order.
 return {data:history?all.reverse():all,snapshot:fresh,
   series_order:history?"oldest_first":"most_recent_observation_first",delayed:true,
   state:fresh?"snapshot":all.length?"observations_only":"no_recent_observation"};
}
export function directions(rows:Row[],from:string,to:string,type:number,known:Row[],now:number,fetched:string){
 const checkpoints=rows.flatMap(p=>{
   if(!validId(p.ppid)||p.origin!=null&&country(p.origin)!==from||p.border!=null&&country(p.border)!==to||
      p.direction?.from!=null&&country(p.direction.from)!==from||p.direction?.to!=null&&country(p.direction.to)!==to||
      p.destination!=null&&country(p.destination)!==to||p.crossing_type!=null&&!(Number(p.crossing_type)===type||type===9&&Number(p.crossing_type)===8))return [];
   const cp=known.find(c=>c.ppid===p.ppid);
   if(cp&&(country(cp.origin)!==from||country(cp.destination)!==to||
       !(Number(cp.crossing_type)===type||type===9&&Number(cp.crossing_type)===8)))return [];
   const current=Number(cp?.status)===3||Number(p.status)===3?null:snapshot(p,fetched,now);
   // age_min stays anchored to the original fetch for downstream decoders.
   return [{...p,wait_min:current?.wait_min??null,queue:current?.queue_now??null,
     direction:{from:CODES[from],to:CODES[to]},delayed:true,stale:!current}];
 });
 return {checkpoints:checkpoints as Row[],count:checkpoints.length,origin:CODES[from],destinations:[CODES[to]],crossing_type:type};
}
const titles:Record<string,string>={roadwork:"Работи на патот",closure:"Затворен пат",accident:"Незгода",
 congestion:"Застој",hazard:"Опасност",weather:"Временски услови",ice:"Мраз",pothole:"Ударна дупка"};
export function roadData(raw:Row,cc:string,allowed:string[],now:number,ppid="",expired=false){
 const ids=new Set<string>();
 const conditions:Row[]=[],unverified:Row[]=[];
 for(const p of array(raw?.conditions??raw)){
   const a=country(p.country_code??p.country),id=String(p.external_id??p.id??"");
   if(!id||!allowed.includes(a)||(!ppid&&a!==cc)||(ppid&&p.corridor_ppid&&p.corridor_ppid!==ppid))continue;
   const unique=a+"|"+id;
   if(ids.has(unique))continue;
   const start=stamp(p.updated_at??p.observed_at??p.created_at),stop=stamp(p.expires_at);
   if((stop!==null&&stop<=now)||start!==null&&(start>now||now-start>=86400000))continue;
   ids.add(unique);
   const verified=!expired&&!p.stale&&start!==null&&now-start<7200000&&(!p.expires_at||stop!==null);
   const text=String(p.description||p.condition_type_name||"").replace(/\s+/g," ").trim();
   const title=[a,p.road_name,Object.hasOwn(titles,String(p.condition_type))?titles[p.condition_type]:p.condition_type_name].filter(Boolean).join(" · ");
   const status=expired?"expired":verified?"dated_report":"unverified_time";
   const entry={summary:[title,text.slice(0,170)].filter(Boolean).join(" — "),description:text,...p,
     reported_country:a,source:"nakordoni.eu",verification:status,eligible_for_alert:verified};
   if(verified)conditions.push(entry);else if(!expired)unverified.push(entry);
 }
 return {summary:conditions.length?"Пријавени настани":unverified.length?"Извештаи без потврдена временска зона":"Нема потврден тековен настан",
    conditions,total:conditions.length,unconfirmed:unverified,scope:ppid?"border_approach":"country_approaches",
    coverage:"border_approaches_only",source_total:raw?.total??null,partial:raw?.total>array(raw?.conditions).length};
}


