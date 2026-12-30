import {type Row, array, country} from "./info.ts";

export const ERC = "https://erc.org.mk/";
export const GEO = "https://www.geoapify.com/";
export const GEO_CREDIT = "Powered by Geoapify · © OpenStreetMap contributors";
export const HOUR = 3600000;
const money = (s:unknown) => {
  if(typeof s!=="number"&&!(typeof s==="string"&&/^\d+(?:[.,]\d{1,3})?$/.test(s.trim())))return null;
  const n=Number(String(s).replace(",","."));
  return Number.isFinite(n)&&n>0?n:null;
};
export function mkMoney(n:number){
  return n.toFixed(2).replace(".",",")+" ден/л";
}
// Only the current-price table and three labelled pump products. Fail closed on changes.
export function readERC(html:string){
  const block=html.match(/\bid\s*=\s*['"]CeniLista['"][^>]*>([\s\S]{0,30000}?)<\/table\s*>/i)?.[1];
  if(!block)return null;
  const clean=(s:string)=>s.replace(/<[^>]*>/g," ").replace(/&nbsp;|&#160;|&#xA0;/gi," ").replace(/\s+/g," ").trim().toUpperCase();
  const prices:Record<string,number>={};
  for(const tr of block.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)){
    const c=Array.from(tr[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td\s*>/gi),m=>clean(m[1]));
    if(c.length!==2)continue;
    const petrol=c[0].match(/^ЕУРОСУПЕР БС\s*[-–—]\s*(95|98)$/);
    const grade=petrol?"petrol"+petrol[1]:/^ЕУРОДИЗЕЛ БС\s*\(Д\s*[-–—]\s*Е\s+V\)$/.test(c[0])?"diesel":"";
    if(!grade)continue;
    const n=money(c[1].match(/^(\d{1,3}(?:[.,]\d{1,2})?)\s*ДЕН\s*\/\s*Л$/)?.[1]);
    if(n===null||n<10||n>300||Object.hasOwn(prices,grade))return null;
    prices[grade]=n;
  }
  if(Object.keys(prices).length!==3)return null;
  return ["petrol95","diesel","petrol98"].map((grade,i)=>({
    grade,label:["Еуросупер БС-95","Еуродизел БС","Еуросупер БС-98"][i],
    price:prices[grade],price_mkd:prices[grade],display:mkMoney(prices[grade]),currency:"MKD",unit:"L",kind:"maximum"
  }));
}
const skopjeDay=(ms:number)=>new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Skopje",
  year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(ms));
// Re-read on demand after midnight in Skopje, even when the shared 3-hour TTL straddles the change.
export const sameDay=(ts:number,now:number)=>Number.isFinite(ts)&&ts<=now&&skopjeDay(ts)===skopjeDay(now);
export function nkFuel(data:Row,cc:string,when:string,now:number){
  const original=array(data?.stations);
  const stations=original.filter(s=>country(s.country_code??s.country)===cc).map(s=>{
    const prices:Row={};
    for(const [g,item] of Object.entries(s.prices??{})){
      const q=item as Row;
      if(!q||!Object.hasOwn(s.prices,g)||!/^[a-z][a-z0-9_]{0,24}$/.test(g)||q.grade&&q.grade!==g)continue;
      const amount=money(q.price),cur=String(q.currency??"").toUpperCase();
      if(amount===null||!/^[A-Z]{3}$/.test(cur)||cc==="MK"&&cur!=="MKD")continue;
      const iso=q.confirmed_at??q.updated_at;
      const hasZone=typeof iso==="string"&&/(Z|[-+]\d\d:?\d\d)$/i.test(iso);
      const age=q.age_hours;
      const t=hasZone?Date.parse(iso):typeof age==="number"&&Number.isFinite(age)&&age>=0?Date.parse(when)-(age+1)*HOUR:NaN;
      if(!Number.isFinite(t)||t>now||now-t>=192*HOUR)continue;
      const old=q.stale===true||s.stale===true||now-t>=24*HOUR;
      prices[g]={...q,price:amount,currency:cur,display:cur==="MKD"?mkMoney(amount):undefined,
        ldp_status:old?"older_quote":"recent_quote",retain_until:new Date(t+192*HOUR).toISOString()};
    }
    const clean=(x:any)=>typeof x==="string"&&!/^(kein name|unknown|n\/a|unnamed|-)$/i.test(x.trim())?x.trim():"";
    const name=clean(s.name)||clean(s.brand)||(cc==="MK"?"Бензинска станица":"Fuel station");
    return {...s,prices,name,brand:clean(s.brand)||null,source:"nakordoni.eu",
      has_recent_quote:Object.values(prices).some(p=>p.ldp_status==="recent_quote")};
  });
  const total=Number.isInteger(data.total_found)&&data.total_found>=original.length?data.total_found:original.length;
  // total_found describes the provider search circle. Some of it can be across a border.
  return {...data,stations,count:stations.length,total_found:total,total_scope:"provider_radius",
    partial:stations.length<total,live:false};
}
export function storable(data:Row,until:number){
  const stamps=array(data?.stations).flatMap(s=>Object.values(s.prices??{}).map(q=>Date.parse((q as Row).retain_until)));
  return Math.min(until,...stamps);
}
export type Point={lat:number,lon:number};
export function coord(a:unknown,b:unknown):Point|null{
  const valid=(x:unknown)=>typeof x==="number"&&Number.isFinite(x)||typeof x==="string"&&/^-?\d+(\.\d+)?$/.test(x);
  if(!valid(a)||!valid(b))return null;
  const lat=Number(a),lon=Number(b);
  return lat>=40.7&&lat<=42.5&&lon>=20.3&&lon<=23.15?{lat,lon}:null;
}
export function dist(a:Point,b:Point){
  const d=Math.PI/180;
  const h=Math.sin((a.lat-b.lat)*d/2)**2+Math.cos(a.lat*d)*Math.cos(b.lat*d)*Math.sin((a.lon-b.lon)*d/2)**2;
  return 12742*Math.asin(Math.min(1,Math.sqrt(Math.max(0,h))));
}
export function locationRows(data:Row){
  const out=new Map<string,Row>();
  const short=(x:any)=>typeof x==="string"?x.replace(/[\x00-\x1f]/g," ").trim().slice(0,200):"";
  for(const f of array(data.features)){
    const p=f.properties??{}, pos=coord(p.lat??f.geometry?.coordinates?.[1],p.lon??f.geometry?.coordinates?.[0]);
    if(!pos||String(p.country_code).toUpperCase()!=="MK")continue;
    if(!Array.isArray(p.categories)||!p.categories.includes("service.vehicle.fuel"))continue;
    const raw=p.datasource?.raw??{};
    if(["private","no"].includes(raw.access)||raw.disused==="yes"||raw.abandoned==="yes")continue;
    const id="geo-"+String(p.place_id||((raw.osm_type||"osm")+"-"+(raw.osm_id||[pos.lat,pos.lon].join(","))));
    const name=short(p.name)||short(raw.brand)||short(raw.operator)||"Бензинска станица";
    out.set(id,{id,station_ref:id,lat:pos.lat,lng:pos.lon,country:"MK",name,brand:short(raw.brand)||null,
      address:short(p.formatted)||null,source:"geoapify",prices:{},grades:[],location_only:true,
      opening_hours:short(p.opening_hours)||short(raw.opening_hours)||null,
      has_recent_quote:false,price_status:"no_station_quote"});
  }
  return [...out.values()];
}

