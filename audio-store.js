import {packZip,unpackZip} from './zip.js';
import {isNativeApp,isPagesApp,isPagesGateway,isMobileBrowser} from './platform.js';
let recordingCopy;
export function onRecordingSaved(callback){recordingCopy=callback;}
export const clipKey=(target,profile)=>JSON.stringify([target.language||'ml',target.section,target.kind,target.id,profile.provider,profile.model,profile.voice]);
export function validateEndpoint(value) {
  if(typeof value!=='string'||!value.trim())throw Error('Enter your gateway address in Connections & models. Cloud OCR, speech, and model discovery need a reachable server.');
  const u=new URL(value,globalThis.location?.href||'http://localhost');
  if((isNativeApp()||isPagesApp()&&isMobileBrowser())&&(u.protocol!=='https:'||['localhost','127.0.0.1','[::1]'].includes(u.hostname)))throw Error(isNativeApp()?'Use a reachable HTTPS gateway. localhost and 127.0.0.1 refer to this phone, not your computer.':'Use a reachable HTTPS gateway. localhost and 127.0.0.1 refer to this iPad/device, not your desktop computer.');
  if(isPagesGateway(u.href))throw Error('GitHub Pages hosts the app files; it cannot run OCR, TTS, ASR, or model discovery. Enter your separate HTTPS gateway address.');
  if(u.username||u.password||u.search||u.hash||!(u.protocol==='https:'||(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname))))throw Error('Use an HTTPS gateway, or a local HTTP service. Do not put keys in its URL.');
  return u.href.replace(/\/$/,'');
}
let database;
function db(){
  if(!database)database=new Promise((resolve,reject)=>{
    const request=indexedDB.open('bhaasa.audio.v1',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('clips',{keyPath:'key'});
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(Error('Audio storage is unavailable.'));
  });
  return database;
}
export async function listClips(){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('clips');const r=tx.objectStore('clips').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
export async function deleteClip(key){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('clips','readwrite');tx.objectStore('clips').delete(key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}
function sameVersion(current,expected){
  if(!expected)return !current;
  return current&&current.key===expected.key&&current.revision===expected.revision&&current.updatedAt===expected.updatedAt&&
    current.review?.at===expected.review?.at&&current.review?.status===expected.review?.status;
}
export async function reviewClip(clip,status,note){
  if(!['approved','rejected','pending'].includes(status)||typeof note!=='string'||note.length>1000)throw Error('Invalid review.');
  const d=await db();
  return new Promise((resolve,reject)=>{
    const tx=d.transaction('clips','readwrite'),store=tx.objectStore('clips'),request=store.get(clip.key);
    let result;
    tx.onabort=()=>reject(Error('Recording changed or review could not be saved. Refresh and try again.'));
    tx.oncomplete=()=>resolve(result);
    request.onsuccess=()=>{
      if(!sameVersion(request.result,clip)){tx.abort();return;}
      result={...request.result,review:{status,note,at:Math.max(Date.now(),(clip.review?.at||0)+1)}};
      store.put(result);
    };
  });
}
export async function audioDigest(blob){
  const bytes=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function saveClip(target,profile,blob,origin='file') {
  return (await saveClips([{target,profile,blob,origin}]))[0];
}
// Commit a reviewed recording as one unit, including when storage runs out.
export async function saveClips(rows){
  for(const {blob} of rows)if(!blob.size||blob.size>20*1024*1024||!/^audio\//.test(blob.type))throw Error('Choose audio clips smaller than 20 MB.');
  const d=await db(),saved=[];
  await new Promise((resolve,reject)=>{
    const tx=d.transaction('clips','readwrite'),store=tx.objectStore('clips');
    tx.oncomplete=resolve;
    let stale=false;
    tx.onabort=()=>reject(Error(stale?'Recording changed. Refresh and review the current version.':'Could not save audio. Check available storage.'));
    rows.forEach(({target,profile,blob,origin='file',expected},i)=>{
      const key=clipKey(target,profile),previous=store.get(key);
      previous.onsuccess=()=>{
        if(expected!==undefined&&!sameVersion(previous.result,expected)){stale=true;tx.abort();return;}
        const now=Date.now();
        saved[i]={key,language:target.language||'ml',section:target.section,scope:target.kind,itemId:target.id,text:target.ml,provider:profile.provider,model:profile.model,voice:profile.voice,gender:profile.gender||'unspecified',profileName:profile.name,origin,mime:blob.type,blob,createdAt:previous.result?.createdAt||now,updatedAt:now,revision:(previous.result?.revision||0)+1};
        store.put(saved[i]);
      };
    });
  });
  for(const clip of saved)if(clip.provider!=='espeak-ng')await recordingCopy?.(clip);
  return saved;
}
const slug=value=>String(value).replace(/[^a-zA-Z0-9_.-]+/g,'_').slice(0,100)||'default';
export async function exportAudio(clips){
  const entries=[],manifest={format:'bhaasa-audio-v1',clips:[]};
  for(const [i,clip] of clips.entries()){
    const ext=clip.mime.includes('mpeg')?'mp3':clip.mime.includes('wav')?'wav':clip.mime.includes('ogg')?'ogg':clip.mime.includes('mp4')?'m4a':'webm';
    const name=`${clip.language==='fr'?'french':clip.language==='en'?'english':'malayalam'}/${slug(clip.section)}/${slug(clip.scope)}/${slug(clip.itemId)}/${slug(clip.provider)}/${slug(clip.model)}/${slug(clip.voice)}-${i}.${ext}`;
    const {blob,key,review,...metadata}=clip;manifest.clips.push({...metadata,path:name});entries.push({name,data:new Uint8Array(await blob.arrayBuffer())});
  }
  entries.unshift({name:'manifest.json',data:new TextEncoder().encode(JSON.stringify(manifest,null,2))});
  return packZip(entries);
}
export async function importAudio(blob,targets,overwrite=false){
  const files=await unpackZip(blob),manifest=JSON.parse(new TextDecoder().decode(files.get('manifest.json')));
  if(manifest.format!=='bhaasa-audio-v1'||!Array.isArray(manifest.clips)||manifest.clips.length>1000)throw Error('Not a Bhaasa audio backup.');
  // Validate the whole manifest before writing any audio.
  const pending=manifest.clips.map(c=>{
    const target=targets[c.itemId],data=files.get(c.path);
    if(!target||(c.language||'ml')!==(target.language||'ml')||target.ml!==c.text||target.section!==c.section||target.kind!==c.scope||!data||data.length>20*1024*1024||!/^audio\/[a-z0-9.+;-]+(?:[ =a-z0-9".-]*)?$/i.test(c.mime)||!['provider','model','voice','profileName'].every(k=>typeof c[k]==='string'&&c[k].length<250))throw Error('The backup has unknown content, changed text, or invalid audio metadata.');
    const profile={provider:c.provider,model:c.model,voice:c.voice,name:c.profileName,gender:['male','female','neutral','unspecified'].includes(c.gender)?c.gender:'unspecified'};
    return {target,profile,replaces:c.replaces,blob:new Blob([data],{type:c.mime})};
  });
  const existing=new Map((await listClips()).map(c=>[c.key,c])),seen=new Set(),rows=[];
  for(const p of pending){
    const key=clipKey(p.target,p.profile),old=existing.get(key);
    if(seen.has(key))continue;
    seen.add(key);
    if(old&&!overwrite){
      if(old.review?.status!=='rejected'||p.profile.provider!=='gemini'||!p.replaces||
        await audioDigest(old.blob)!==p.replaces||await audioDigest(p.blob)===p.replaces)continue;
      const ctx=new (globalThis.AudioContext||globalThis.webkitAudioContext)();
      try{await ctx.decodeAudioData(await p.blob.arrayBuffer());}
      finally{await ctx.close();}
    }
    rows.push({...p,expected:old||null,origin:'backup'});
  }
  if(rows.length)await saveClips(rows);
  const count=rows.length;
  return count;
}

// Stage all replacements together. A synchronous settings failure also aborts the audio writes.
export async function restoreClips(clips,applySettings,{addOnly=false}={}){
  const database=await db();
  return new Promise((resolve,reject)=>{
    const tx=database.transaction('clips','readwrite'),store=tx.objectStore('clips');
    let rollback,failure;
    tx.oncomplete=resolve;
    tx.onabort=()=>{
      try{rollback?.();}catch(error){reject(error);return;}
      reject(failure||tx.error||Error('Recording storage is unavailable.'));
    };
    try{
      for(const clip of clips){if(addOnly)store.add(clip);else store.put(clip);}
      // Run only after every put has succeeded, while the transaction is active.
      store.count().onsuccess=()=>{
        try{rollback=applySettings();}catch(error){failure=error;tx.abort();}
      };
    }catch(error){failure=error;tx.abort();}
  });
}
