export interface MapPoint { lat:number; lng:number }
export function validMapPoint(p:{lat?:number|null;lng?:number|null}|null|undefined): p is MapPoint { return !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat!)<=90 && Math.abs(p.lng!)<=180; }
export function sampleTrail<T extends MapPoint>(points:T[], max=400):T[] { const clean=points.filter(validMapPoint); if(clean.length<=max) return clean; const step=(clean.length-1)/(max-1); return Array.from({length:max},(_,i)=>clean[Math.round(i*step)]); }
export function trailBounds(points:MapPoint[]):[[number,number],[number,number]]|null { const clean=points.filter(validMapPoint); if(!clean.length) return null; const lats=clean.map(p=>p.lat),lngs=clean.map(p=>p.lng); return [[Math.min(...lats),Math.min(...lngs)],[Math.max(...lats),Math.max(...lngs)]]; }
export const OSM_TILE_URL="https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const OSM_ATTRIBUTION='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
