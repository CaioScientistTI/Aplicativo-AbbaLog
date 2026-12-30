"use client";
import { useEffect, useRef, useState } from "react";
import type { TripExpenseDto, TripEventDto, TripGpsPointDto } from "@/lib/app-api";
import { OSM_ATTRIBUTION, OSM_TILE_URL, sampleTrail, trailBounds, validMapPoint } from "@/lib/map-trail";
/** Leaflet não aceita var(): resolve o token CSS em runtime (fonte única). */
function tokenColor(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}
export function TripTrailMap({points,tripId,expenses=[],events=[]}:{points:TripGpsPointDto[];tripId:number;expenses?:TripExpenseDto[];events?:TripEventDto[]}){
 const ref=useRef<HTMLDivElement|null>(null); const [failed,setFailed]=useState(false);
 const clean=sampleTrail(points); const markers=[...expenses.filter(validMapPoint).map(e=>({lat:e.lat!,lng:e.lng!,label:`${e.category==="PEDAGIO"?"Pedágio":"Despesa"} · ${e.city||"sem cidade"} · R$ ${e.amount}`})),...events.filter(validMapPoint).map(e=>({lat:e.lat!,lng:e.lng!,label:`${e.kind} · ${e.city||e.note||"checkpoint"}`}))];
 useEffect(()=>{ if(!ref.current||(!clean.length&&!markers.length)) return; let map:import("leaflet").Map|undefined; let cancelled=false;
  import("leaflet").then(L=>{ if(cancelled||!ref.current) return; const bounds=trailBounds([...clean,...markers]); if(!bounds) return;
   map=L.map(ref.current,{scrollWheelZoom:false,attributionControl:true}); const leafletMap=map;
   L.tileLayer(OSM_TILE_URL,{maxZoom:19,attribution:OSM_ATTRIBUTION}).on("tileerror",()=>setFailed(true)).addTo(leafletMap);
   if(clean.length>1) L.polyline(clean.map(p=>[p.lat,p.lng] as [number,number]),{color:tokenColor("--abba-yellow","#ffd400"),weight:5}).addTo(leafletMap);
   clean.forEach((p,i)=>{ if(p.is_mock_suspected) L.circleMarker([p.lat,p.lng],{radius:11,color:tokenColor("--abba-danger","#c0392b"),fillOpacity:0}).addTo(leafletMap).bindPopup(Object.assign(document.createElement("span"),{textContent:"GPS suspeito de simulação"})); if(i===0||i===clean.length-1) L.circleMarker([p.lat,p.lng],{radius:8,color:tokenColor("--abba-navy-deep","#0b1f38"),fillColor:i===0?tokenColor("--abba-success","#21865a"):tokenColor("--abba-yellow","#ffd400"),fillOpacity:1}).addTo(leafletMap).bindPopup(Object.assign(document.createElement("span"),{textContent:i===0?"Início da trilha":"Último ponto GPS"})); });
   markers.forEach(m=>L.circleMarker([m.lat,m.lng],{radius:7,color:tokenColor("--abba-on-dark","#ffffff"),fillColor:tokenColor("--abba-danger","#c0392b"),fillOpacity:1}).addTo(leafletMap).bindPopup(Object.assign(document.createElement("span"),{textContent:m.label})));
   leafletMap.fitBounds(bounds,{padding:[24,24],maxZoom:15});
  }).catch(()=>setFailed(true));
  return ()=>{cancelled=true; map?.remove();};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[tripId,points.length,expenses.length,events.length]);
 if(!clean.length&&!markers.length) return <div className="abba-state abba-state--dark"><span className="abba-state__eyebrow">Mapa da rota · Viagem #{tripId}</span><p className="abba-state__desc">Sem GPS ainda. Registre pedágio/despesa e cidade manualmente; quando houver ponto, o mapa OpenStreetMap aparece aqui.</p></div>;
 return <section className="a2-card rota-glass" style={{display:"grid",gap:10}} aria-label={`Mapa OpenStreetMap da viagem ${tripId}`}><div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><strong>Mapa da rota</strong><span>{clean.length} ponto(s) · {markers.length} marcador(es)</span></div><div ref={ref} style={{height:320,borderRadius:16,overflow:"hidden",background:"var(--abba-border)"}} />{failed?<><p role="status">Mapa sem carregar agora (offline/tiles). Registros continuam salvos.</p><ul>{markers.map((m,i)=><li key={i}>{m.label}</li>)}</ul></>:null}<p style={{fontSize:12,opacity:.85}}>GPS só durante jornada consentida. Pedágios/despesas aparecem quando registrados com localização.</p></section>;
}
