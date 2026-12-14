import { writeFileSync, mkdirSync, unlinkSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appConfig } from '../../config.js';
import { getDb } from '../../db/index.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { admin, invalid, missing, conflict, mediaDto, now, uid, type Row } from './service.js';
import { unlinkCommittedMediaFile } from './media-lifecycle.js';

const MAX_BYTES=4*1024*1024;
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
export const mediaRoot=()=>resolve(root,appConfig.mediaPath);
function dimensions(width:number,height:number){if(width<1||height<1||width>12000||height>12000||width*height>40_000_000)invalid('图片尺寸无效或超过4000万像素');}
function crc32(bytes:Buffer):number {
  let crc=0xffffffff;
  for(const value of bytes){crc^=value;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  return (crc^0xffffffff)>>>0;
}
function png(data:Buffer):Buffer {
  if(data.length<33||!data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))invalid('PNG文件内容与类型不一致');
  const chunks:Buffer[]=[data.subarray(0,8)];let offset=8,sawData=false,sawEnd=false,sawHeader=false;
  while(offset<data.length){
    if(offset+12>data.length)invalid('PNG文件不完整');
    const size=data.readUInt32BE(offset),end=offset+12+size;if(end>data.length)invalid('PNG文件不完整');
    const type=data.toString('ascii',offset+4,offset+8);
    if(crc32(data.subarray(offset+4,end-4))!==data.readUInt32BE(end-4))invalid('PNG校验失败，文件可能已损坏');
    if(sawHeader&&type==='IHDR')invalid('PNG包含重复图像头');
    if(/^[A-Z]/.test(type)&&!['IHDR','PLTE','IDAT','IEND'].includes(type))invalid('PNG包含不支持的图像结构');
    if(!sawHeader){if(type!=='IHDR'||size!==13)invalid('PNG缺少图像头');dimensions(data.readUInt32BE(offset+8),data.readUInt32BE(offset+12));sawHeader=true;}
    if(type==='acTL')invalid('暂不支持动画图片');
    if(type==='IDAT')sawData=true;
    // Keep only visual chunks; textual, EXIF, time and arbitrary metadata never leave the upload boundary.
    if(['IHDR','PLTE','IDAT','IEND','tRNS','gAMA','cHRM','sRGB'].includes(type))chunks.push(data.subarray(offset,end));
    if(type==='IEND'){if(size!==0||end!==data.length)invalid('PNG文件尾无效');sawEnd=true;break;}
    offset=end;
  }
  if(!sawData||!sawEnd)invalid('PNG文件不完整');return Buffer.concat(chunks);
}
function jpegOrientation(segment:Buffer):Buffer|undefined {
  // Rebuild only the orientation tag; never preserve the original EXIF/GPS/IPTC payload.
  if(segment.length<22||segment.toString('ascii',0,6)!=='Exif\0\0')return undefined;
  const tiff=segment.subarray(6),little=tiff.toString('ascii',0,2)==='II';
  if(!little&&tiff.toString('ascii',0,2)!=='MM')return undefined;
  const u16=(at:number)=>little?tiff.readUInt16LE(at):tiff.readUInt16BE(at);
  const u32=(at:number)=>little?tiff.readUInt32LE(at):tiff.readUInt32BE(at);
  if(u16(2)!==42)return undefined;
  const directory=u32(4);if(directory+2>tiff.length)return undefined;
  const count=u16(directory);
  for(let i=0;i<count;i++){
    const pos=directory+2+i*12;if(pos+12>tiff.length)return undefined;
    if(u16(pos)!==0x0112||u16(pos+2)!==3||u32(pos+4)!==1)continue;
    const orientation=u16(pos+8);if(orientation<1||orientation>8)return undefined;
    const safe=Buffer.from([255,225,0,34,69,120,105,102,0,0,73,73,42,0,8,0,0,0,1,0,18,1,3,0,1,0,0,0,orientation,0,0,0,0,0,0,0]);
    return safe;
  }
  return undefined;
}
function jpeg(data:Buffer):Buffer{
  if(data.length<4||data[0]!==255||data[1]!==216)invalid('JPEG文件内容与类型不一致');
  const chunks=[data.subarray(0,2)];let offset=2,hasSize=false,hasScan=false,ended=false,orientationKept=false;
  while(offset<data.length){
    const start=offset;if(data[offset++]!==255)invalid('JPEG标记无效');while(data[offset]===255)offset++;
    const marker=data[offset++]!;
    if(marker===0xd9){if(offset!==data.length)invalid('JPEG文件尾无效');chunks.push(data.subarray(start,offset));ended=true;break;}
    if(marker===0||marker===0xd8||(marker>=0xd0&&marker<=0xd7)||offset+2>data.length)invalid('JPEG结构无效');
    const size=data.readUInt16BE(offset);if(size<2||offset+size>data.length)invalid('JPEG文件不完整');
    const end=offset+size;
    if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){
      if(size<8)invalid('JPEG尺寸信息无效');dimensions(data.readUInt16BE(offset+5),data.readUInt16BE(offset+3));hasSize=true;
    }
    if(marker===0xe1&&!orientationKept){const safe=jpegOrientation(data.subarray(offset+2,end));if(safe){chunks.push(safe);orientationKept=true;}}
    if(!(marker>=0xe0&&marker<=0xef)&&marker!==0xfe)chunks.push(data.subarray(start,end));
    offset=end;
    if(marker===0xda){
      hasScan=true;const scanStart=offset;
      while(offset<data.length){
        if(data[offset]!==255){offset++;continue;}
        let next=offset+1;while(data[next]===255)next++;
        if(data[next]===0||(data[next]!>=0xd0&&data[next]!<=0xd7)){offset=next+1;continue;}
        break;
      }
      chunks.push(data.subarray(scanStart,offset));
    }
  }
  if(!hasSize||!hasScan||!ended)invalid('JPEG缺少图像数据');return Buffer.concat(chunks);
}
function webp(data:Buffer):Buffer{
  if(data.length<20||data.toString('ascii',0,4)!=='RIFF'||data.toString('ascii',8,12)!=='WEBP'||data.readUInt32LE(4)!==data.length-8)invalid('WebP文件内容与类型不一致');
  const chunks:Buffer[]=[];let offset=12,sawImage=false;let orientation:Buffer|undefined;
  while(offset<data.length){
    if(offset+8>data.length)invalid('WebP文件不完整');const kind=data.toString('ascii',offset,offset+4),size=data.readUInt32LE(offset+4),end=offset+8+size+(size%2);
    if(end>data.length)invalid('WebP文件不完整');
    let chunk=Buffer.from(data.subarray(offset,end));
    if(kind==='ANIM'||kind==='ANMF')invalid('暂不支持动画图片');
    if(kind==='EXIF'){
      const payload=chunk.subarray(8,8+size);
      const safe=jpegOrientation(payload.toString('ascii',0,6)==='Exif\0\0'?payload:Buffer.concat([Buffer.from('Exif\0\0'),payload]));
      if(safe){const body=safe.subarray(4);orientation=Buffer.alloc(8+body.length+(body.length%2));orientation.write('EXIF');orientation.writeUInt32LE(body.length,4);body.copy(orientation,8);}
    }
    if(kind==='VP8X'){
      if(size!==10||(chunk[8]!&2)!==0)invalid('WebP动画或图像头无效');dimensions(1+chunk.readUIntLE(12,3),1+chunk.readUIntLE(15,3));chunk[8]=chunk[8]!&~(8|4);
    }
    if(kind==='VP8 '){if(size<10||chunk[11]!==0x9d||chunk[12]!==1||chunk[13]!==0x2a)invalid('WebP图像帧无效');dimensions(chunk.readUInt16LE(14)&0x3fff,chunk.readUInt16LE(16)&0x3fff);sawImage=true;}
    if(kind==='VP8L'){if(size<5||chunk[8]!==0x2f)invalid('WebP无损图像帧无效');const bits=chunk.readUInt32LE(9);dimensions((bits&0x3fff)+1,((bits>>>14)&0x3fff)+1);sawImage=true;}
    if(['VP8X','VP8 ','VP8L','ALPH','ICCP'].includes(kind))chunks.push(chunk);
    offset=end;
  }
  if(!sawImage)invalid('WebP缺少图像数据');
  if(orientation){const extended=chunks.find(c=>c.toString('ascii',0,4)==='VP8X');if(extended){extended[8]=extended[8]!|8;chunks.push(orientation);}}
  const body=Buffer.concat([Buffer.from('WEBP'),...chunks]);const header=Buffer.alloc(8);header.write('RIFF');header.writeUInt32LE(body.length,4);return Buffer.concat([header,body]);
}
export function sanitizeImage(mime:string,data:Buffer):Buffer{
  if(data.length===0||data.length>MAX_BYTES)invalid('每张图片需大于0字节且不超过4MiB');
  if(mime==='image/png')return png(data);if(mime==='image/jpeg')return jpeg(data);if(mime==='image/webp')return webp(data);invalid('仅支持JPEG、PNG和WebP图片');
}
export function uploadMedia(userId:string,input:{filename:string;mimeType:string;dataBase64:string}){
  if(input.dataBase64.length>Math.ceil(MAX_BYTES/3)*4||input.dataBase64.length%4!==0||/[^A-Za-z0-9+/=]/.test(input.dataBase64))invalid('图片编码无效或超过4MiB');
  const decoded=Buffer.from(input.dataBase64,'base64');
  if(decoded.toString('base64')!==input.dataBase64)invalid('图片编码无效');
  const bytes=sanitizeImage(input.mimeType,decoded);
  const used=(getDb().prepare('SELECT COALESCE(SUM(bytes),0) n FROM COMMUNITY_MEDIA WHERE user_id=?').get(userId) as Row).n;
  if(used+bytes.length>100*1024*1024)invalid('图片空间已达100MiB，请删除未使用的图片或联系管理员');
  const id=uid('MEDIA'),ext=input.mimeType==='image/jpeg'?'jpg':input.mimeType==='image/png'?'png':'webp',filename=`${id}.${ext}`;
  const folder=mediaRoot();mkdirSync(folder,{recursive:true});const path=resolve(folder,filename);writeFileSync(path,bytes,{flag:'wx'});
  try{getDb().prepare('INSERT INTO COMMUNITY_MEDIA VALUES(?,?,?,?,?,?)').run(id,userId,filename,input.mimeType,bytes.length,now());}
  catch(error){unlinkSync(path);throw error;}
  return mediaDto({id,mime_type:input.mimeType,bytes:bytes.length});
}
export function readableMedia(id:string,userId?:string){
  const row=getDb().prepare('SELECT * FROM COMMUNITY_MEDIA WHERE id=?').get(id) as Row|undefined;if(!row)missing('图片不存在');
  const published=getDb().prepare("SELECT 1 FROM COMMUNITY_POST_MEDIA m JOIN COMMUNITY_POST p ON m.post_id=p.id WHERE m.media_id=? AND p.status='PUBLISHED'").get(id);
  if(!published && row.user_id!==userId && !admin(userId))missing('图片不存在或暂不可见');
  const path=resolve(mediaRoot(),row.filename);if(dirname(path)!==mediaRoot()||!existsSync(path))missing('图片文件暂不可用，请联系管理员恢复备份');
  return {path,mimeType:row.mime_type,bytes:row.bytes};
}
export function deleteMedia(userId:string,id:string){
  const path = getDb().transaction(()=>{
    const row=getDb().prepare('SELECT * FROM COMMUNITY_MEDIA WHERE id=?').get(id) as Row|undefined;if(!row)missing();
    if(row.user_id!==userId)throw new AppError(ErrorCode.FORBIDDEN,'只能删除自己上传的图片');
    if(getDb().prepare('SELECT 1 FROM COMMUNITY_POST_MEDIA WHERE media_id=?').get(id))conflict('图片仍关联帖子，请先在帖子中移除');
    const filePath=resolve(mediaRoot(),row.filename);if(dirname(filePath)!==mediaRoot())invalid('图片路径无效');
    getDb().prepare('DELETE FROM COMMUNITY_MEDIA WHERE id=?').run(id);
    return filePath;
  }).immediate();
  unlinkCommittedMediaFile(id,path);
  return {deleted:true};
}
