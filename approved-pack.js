import {packZip,unpackZip} from './zip.js';

export const packName='ml-phonetics-approved.zip';
export const repository='bhaashik/BhaasaAudio';
const format='bhaasa-audio-v1',approval='ml-phonetics-v1';
const allowed=['gemini','firebase','section-file','studio'];
function match(jobs,c){
  const j=jobs.find(j=>j.id===c.itemId&&j.gender===c.gender&&j.languageCode===c.language);
  if(!j||c.text!==j.text||c.section!==j.section||c.scope!==j.scope||!allowed.includes(c.provider)||
     c.voice!==(c.provider==='studio'?j.voice:c.provider==='section-file'?j.gender:j.voiceName)||typeof c.model!=='string'||!c.model||c.model.length>150||
     !/^audio\/[a-z0-9.+-]+(?:;[a-z0-9= ."-]+)?$/i.test(c.mime))throw Error('Unknown or outdated Malayalam Sounds recording.');
  return j;
}
export async function approvedPack(clips,jobs){
  const manifest={format,approval,clips:[]},entries=[],seen=new Set();
  if(!clips.length||clips.length>jobs.length)throw Error('Select approved recordings first.');
  for(const c of clips){
    if(c.review?.status!=='approved')throw Error('Only approved recordings can be included.');
    const j=match(jobs,c);
    if(seen.has(j.file)||!c.blob.size||c.blob.size>20*1024*1024)throw Error('Duplicate or invalid approved clip.');
    seen.add(j.file);
    const path=j.file.replace(/\.wav$/,'.'+c.mime.split(/[\/;]/)[1]);
    entries.push({name:path,data:new Uint8Array(await c.blob.arrayBuffer())});
    const {itemId,language,text,section,scope,gender,provider,model,voice,mime}=c;
    manifest.clips.push({path,itemId,language,text,section,scope,gender,provider,model,voice,mime,profileName:'Approved · '+j.voice});
  }
  const blob=packZip([{name:'manifest.json',data:new TextEncoder().encode(JSON.stringify(manifest))},...entries]);
  if(blob.size>90*1024*1024)throw Error('Approved pack exceeds 90 MB.');
  return blob;
}
export async function readApproved(blob,jobs){
  return readPilot(blob,jobs,true);
}
export async function readPilot(blob,jobs,requireApproval=false){
  if(blob.size>90*1024*1024)throw Error('Approved pack exceeds 90 MB.');
  const files=await unpackZip(blob),m=JSON.parse(new TextDecoder().decode(files.get('manifest.json')));
  if(m.format!==format||(requireApproval&&m.approval!==approval)||!Array.isArray(m.clips)||!m.clips.length||m.clips.length>jobs.length||
    files.size!==m.clips.length+1)throw Error('Use Export approved ZIP in the updated Malayalam Sounds reviewer.');
  const seen=new Set();
  return m.clips.map(c=>{
    const j=match(jobs,c),bytes=files.get(c.path);
    if(!bytes?.length||bytes.length>20*1024*1024||seen.has(j.file)||c.path!==j.file.replace(/\.wav$/,'.'+c.mime.split(/[\/;]/)[1]))
      throw Error('Missing, duplicate or invalid approved audio.');
    seen.add(j.file);
    return {...c,blob:new Blob([bytes],{type:c.mime})};
  });
}

// Same-origin Pages handoff. Only explicitly exported audio crosses between apps.
export async function studioHandoff(action,blob){
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('bhaasa.studio.handoff.v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('packs');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('packs',action==='get'?'readonly':'readwrite');
      const store=tx.objectStore('packs');
      const req=action==='put'?store.put(blob,packName):store[action](packName);
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=()=>reject(Error('Could not access the shared pack. Use a ZIP instead.'));
    });
  }finally{db.close();}
}
