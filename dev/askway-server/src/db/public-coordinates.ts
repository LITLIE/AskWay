/** Open licensed reference locations. This dataset contains no AMap coordinates. */
import {readFileSync} from 'node:fs';
import type Database from 'better-sqlite3';
export interface CoordinateReference {
  status:'PUBLIC_REFERENCE_ONLY';entranceVerified:false;attribution:string;licence:string;licenceUrl:string;entityUrl:string;checkedAt:string;
}
interface ReferenceRecord {attractionId:string;name:string;oldSeed:{lat:number;lng:number};publicReference:{lat:number;lng:number;sourceUrl:string};convertedReference:{lat:number;lng:number};checkedAt:string;attribution:string;licence:string;licenceUrl:string}
const dataset=JSON.parse(readFileSync(new URL('./data/public-coordinates-2026-10.json',import.meta.url),'utf8')) as {records:ReferenceRecord[]};
export const publicCoordinateRecords=dataset.records;
export function publicReferenceSources(record:ReferenceRecord):string[]{
  return ['公开资料整理','待实地核验','PUBLIC_REFERENCE_ONLY',record.attribution,record.licenceUrl,record.publicReference.sourceUrl,`坐标参考查询：${record.checkedAt}`];
}
export function coordinateReference(id:string,lat:number,lng:number,sources:string[]):CoordinateReference|undefined{
  const r=dataset.records.find(r=>r.attractionId===id&&r.convertedReference.lat===lat&&r.convertedReference.lng===lng&&sources.includes(r.publicReference.sourceUrl));
  return r?{status:'PUBLIC_REFERENCE_ONLY',entranceVerified:false,attribution:r.attribution,licence:r.licence,licenceUrl:r.licenceUrl,entityUrl:r.publicReference.sourceUrl,checkedAt:r.checkedAt}:undefined;
}
/** Exact legacy seed match only. Existing versions and all non-coordinate facts remain untouched. */
export function migratePublicCoordinates(db:Database.Database):void{
  const migration='public-reference-coordinates-2026-10';
  if(db.prepare('SELECT 1 FROM DATA_MIGRATION WHERE migration_id=?').get(migration))return;
  const update=db.prepare("UPDATE ATTRACTION SET lat=?,lng=?,source_refs=? WHERE attraction_id=? AND name=? AND lat=? AND lng=? AND source_refs=? AND verify_status='UNVERIFIED'");
  for(const r of dataset.records)update.run(r.convertedReference.lat,r.convertedReference.lng,JSON.stringify(publicReferenceSources(r)),r.attractionId,r.name,r.oldSeed.lat,r.oldSeed.lng,JSON.stringify(['公开资料整理','待实地核验']));
  db.prepare('INSERT INTO DATA_MIGRATION(migration_id,applied_at) VALUES(?,?)').run(migration,new Date().toISOString());
}
