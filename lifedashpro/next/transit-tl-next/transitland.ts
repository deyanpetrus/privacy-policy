// Pure adapter. No credentials, direct HTTP or database writes.
// Retain raw GTFS IDs. Use Transitland's internal IDs for the REST detail path.
type Json = Record<string,any>
const clean=(v:unknown)=>typeof v==='string'||typeof v==='number'?String(v).trim():''
function internal(v:unknown){
  if(typeof v==='number'&&!Number.isSafeInteger(v))return ''
  const id=clean(v)
  return /^[1-9]\d{0,18}$/.test(id)?id:''
}
function dateKey(x:unknown) {
  const d=clean(x)
  if(!/^\d{4}-\d\d-\d\d$/.test(d)) return ''
  const t=Date.parse(d+'T00:00:00Z')
  return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===d?d:''
}
function hms(v:unknown){
  const s=clean(v)
  return /^(?:[0-9]|[0-3][0-9]|4[0-7]):[0-5]\d(?::[0-5]\d)?$/.test(s)?s:undefined
}
function utc(v:unknown){
  const s=clean(v)
  return /(?:Z|[+-]\d\d:\d\d)$/i.test(s)&&Number.isFinite(Date.parse(s))?new Date(s).toISOString():undefined
}
function local(v:string|undefined){
  if(!v)return undefined
  const [h,m]=v.split(':')
  return String(Number(h)%24).padStart(2,'0')+':'+m
}
function integer(v:unknown){return typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:undefined}
function coords(stop:Json){
  const c=stop.geometry?.coordinates
  const lat=c?.[1]??stop.lat??stop.latitude,lon=c?.[0]??stop.lon??stop.longitude
  return typeof lat==='number'&&typeof lon==='number'&&Math.abs(lat)<=90&&Math.abs(lon)<=180?{lat,lon}:{}
}
export function tlBoard(data:Json,stopId:string,mode:(n:unknown)=>string){
  const stations:Json[]=Array.isArray(data?.stops)?data.stops:data?.stop?[data.stop]:[]
  const found=stations.filter(s=>[clean(s?.onestop_id),internal(s?.id)].includes(stopId))
  // A named platform on the other side of a street is a different stop.
  if(found.length!==1)return []
  const s=found[0], board:Json[]=Array.isArray(s.departures)?s.departures:[]
  return board.flatMap((x:Json)=>{
    const t=x?.trip??{}, r=t.route??x?.route??{}, e=x?.departure??x?.arrival??{}
    const raw=hms(x?.departure_time)??hms(e.scheduled)??hms(x?.arrival_time)
    const scheduled=utc(e.scheduled_utc)??raw
    if(!scheduled)return []
    const date=dateKey(x.service_date)
    const line=clean(r.route_short_name)||clean(r.route_long_name)||clean(t.trip_short_name)||clean(r.route_id)
    const direction=clean(x.stop_headsign)||clean(t.trip_headsign)||clean(t.trip_short_name)||clean(r.route_long_name)
    const rel=[x.schedule_relationship,t.schedule_relationship].map(y=>clean(y).toUpperCase()).filter(Boolean)
    const cancelled=rel.some(y=>['CANCELED','CANCELLED','DELETED','SKIPPED'].includes(y))
    const sec=e.delay??e.estimated_delay
    const delay=typeof sec==='number'&&Number.isFinite(sec)&&Math.abs(sec)<86400?Math.round(sec/60):null
    const estimate=utc(e.estimated_utc)??hms(e.estimated)
    const realtime=!cancelled && !rel.some(y=>['NO_DATA','STATIC'].includes(y)) && (estimate!==undefined||delay!==null)
    const tlTripKey=internal(t.id),tlRouteKey=internal(r.id),tlStopKey=internal(s.id)
    const tripId=clean(t.trip_id)||tlTripKey,routeId=clean(r.route_id)||tlRouteKey
    const seq=integer(x.stop_sequence)
    return [{
      id:JSON.stringify([stopId,tlTripKey||tripId,date,seq,raw]),stopId,
      tripId,routeId,tlRouteKey,tlTripKey,tlStopKey,gtfsStopId:clean(s.stop_id),
      tlFeed:clean(s.feed_version?.feed?.onestop_id),tlVersion:internal(s.feed_version?.id),
      serviceDate:date||undefined,stopSequence:seq,scheduledHms:raw,
      stopName:clean(s.stop_name),line:line||'—',direction:direction||'—',mode:mode(r.route_type),
      platform:clean(x.platform_code??s.platform_code)||null,
      scheduledTime:scheduled,plannedLocalTime:local(raw),
      realtimeTime:realtime?estimate:undefined,localTime:(realtime?local(hms(e.estimated)):undefined)??local(raw),
      delayMinutes:realtime?delay:null,cancelled,realtime,providerId:'eu-transitland',provider:'Transitland v2',
      sourceKind:'aggregator',quality:realtime?'live':'scheduled',
      status:cancelled?'cancelled':!realtime?'scheduled':delay===null?'unknown':delay>0?'delayed':'on_time'
    }]
  })
}
export type TlLookup={tlRouteKey:string;tlTripKey:string;serviceDate:string;tripId:string;routeId:string}
export function tlRequest(raw:Json){
  const tlRouteKey=internal(raw.tlRouteKey),tlTripKey=internal(raw.tlTripKey),serviceDate=dateKey(raw.serviceDate)
  const tripId=clean(raw.tripId),routeId=clean(raw.routeId)
  if(!tlRouteKey||!tlTripKey||!serviceDate||!tripId||!routeId||tripId.length>200||routeId.length>180)return null
  return {tlRouteKey,tlTripKey,serviceDate,tripId,routeId}
}
export async function tlTrip(req:Json,
  fetchJSON:(path:string,params:Record<string,string|boolean>,ttl:number,timeout:number)=>Promise<Json>,
  mode:(n:unknown)=>string, pointsOf:(source:any)=>{lat:number;lon:number}[]){
  const q=tlRequest(req)
  if(!q)return null
  const path='/routes/'+q.tlRouteKey+'/trips/'+q.tlTripKey
  const data=await fetchJSON(path,{include_geometry:true,service_date:q.serviceDate},15000,4500)
  const trips:Json[]=Array.isArray(data?.trips)?data.trips:data?.trip?[data.trip]:data?.id?[data]:[]
  if(trips.length!==1)return null
  // The live answer is already limited to the route in the path and carries no `route` object. When it does carry one, it must match.
  const t=trips[0],r=t.route??{}
  if(internal(t.id)!==q.tlTripKey||(t.route&&internal(r.id)!==q.tlRouteKey)||
     (clean(t.trip_id)||internal(t.id))!==q.tripId||(t.route&&(clean(r.route_id)||internal(r.id))!==q.routeId)||
     (t.service_date&&dateKey(t.service_date)!==q.serviceDate))return null
  const list:Json[]=Array.isArray(t.stop_times)?t.stop_times:[]
  if(list.length<2)return null
  const ordered=list.every(x=>integer(x.stop_sequence)!==undefined)
  const rows=ordered?[...list].sort((a,b)=>a.stop_sequence-b.stop_sequence):list
  if(ordered&&new Set(rows.map(x=>x.stop_sequence)).size!==rows.length)return null
  // Trips can omit geometry and even stop_sequence. Keep the provider array order then.
  const stops=rows.map((x:Json,i:number)=>{
    const st=x?.stop??{}
    return {id:clean(st.onestop_id)||internal(st.id)||clean(st.stop_id),
      name:clean(st.stop_name)||clean(st.name)||clean(st.stop_id)||internal(st.id),
      tlStopKey:internal(st.id),gtfsStopId:clean(st.stop_id),stopSequence:integer(x.stop_sequence),
      ordinal:i,arrivalTime:hms(x.arrival_time),departureTime:hms(x.departure_time),
      approximate:x.timepoint===0||x.interpolated===1, platform:clean(st.platform_code)||undefined,...coords(st)}
  })
  if(stops.some(s=>!s.id||!s.name))return null
  let points:{lat:number;lon:number}[]=[]
  try{points=pointsOf(t.geometry??t.shape).filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180)}catch{points=[]}
  const real=points.length>=2
  return {...q,id:'tl:'+q.tlRouteKey+':'+q.tlTripKey+':'+q.serviceDate,
    line:clean(r.route_short_name)||clean(r.route_long_name)||clean(req.lineName),
    direction:clean(t.trip_headsign)||stops[stops.length-1].name,mode:t.route?mode(r.route_type):(clean(req.mode)||'all'),
    origin:stops[0].name,destination:stops[stops.length-1].name,
    startTime:stops[0].departureTime,endTime:stops[stops.length-1].arrivalTime,
    points:real?points:[],stops,providerId:'eu-transitland',provider:'Transitland v2',
    geometryKind:real?'shape':'stops',approximate:!real,quality:'scheduled'}
}

