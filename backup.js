import {mergeProgress,mergeRecordings} from './merge.js';
import {listClips,restoreClips,clipKey} from './audio-store.js';
import {getCatalog} from './catalog.js';
import {validateProgress,STORAGE_KEY,LEGACY_STORAGE_KEY} from './learning.js';
import {exportFile} from './platform.js';

const gateway='bhaasa.gateway.access.v1';
const progressKeys={[STORAGE_KEY]:'ml','bhaasa.progress.fr.v2':'fr'};
const keys=new Set([
  ...Object.keys(progressKeys),gateway,'bhaasa.language','bhaasa.firebase.web.v1',
  'bhaasa.voices.v1','bhaasa.voices.fr.v1','bhaasa.asr.ml.v1','bhaasa.asr.fr.v1',
  'bhaasa.ocr.gateway','bhaasa.ocr.preferences.v1','bhaasa.numbers.v1',
  'bhaasa.feedback.collector.v1','bhaasa.settings.save-times.v1'
]);
function allowed(key){
  return keys.has(key)||/^bhaasa\.(ml|fr)-(script|words|grammar|phonetics|constructions)(-[\w-]+)?\.v1$/.test(key);
}
function snapshot(){
  const settings={};
  for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i);
    if(allowed(key))settings[key]=localStorage.getItem(key);
  }
  const legacy=localStorage.getItem(LEGACY_STORAGE_KEY);
  if(legacy&&!settings[STORAGE_KEY])settings[STORAGE_KEY]=legacy;
  settings['bhaasa.language']??='ml';
  return settings;
}
function checkSettings(settings){
  if(!['ml','fr'].includes(settings?.['bhaasa.language']))throw Error('Invalid language preference.');
  for(const [key,value] of Object.entries(settings)){
    if(!allowed(key)||typeof value!=='string')throw Error('Unsupported backup setting.');
    if(['bhaasa.language','bhaasa.ocr.gateway','bhaasa.feedback.collector.v1'].includes(key))continue;
    const data=JSON.parse(value);
    if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid saved preferences.');
    if(progressKeys[key]){
      const lang=progressKeys[key],catalog=getCatalog(lang);
      validateProgress(data,new Set(Object.keys(catalog.byId)),new Set(catalog.lessons.map(l=>l.id)),lang);
    }
  }
}
function applySettings(settings){
  const changes=Object.entries(settings).map(([key,value])=>[localStorage,key,value]);
  if(Object.hasOwn(settings,gateway))changes.push([sessionStorage,gateway,null]);
  const undo=[];
  function rollback(){
    for(const [store,key,old] of undo.reverse()){
      if(old===null)store.removeItem(key);
      else store.setItem(key,old);
    }
  }
  try{
    for(const [store,key,value] of changes){
      const old=store.getItem(key);
      if(value===null)store.removeItem(key);
      else store.setItem(key,value);
      undo.push([store,key,old]);
    }
  }catch(error){rollback();throw error;}
  return rollback;
}

// Version 1: signature, fresh 16-byte salt, 4-byte manifest ciphertext size,
// authenticated manifest, then one authenticated record per clip in manifest order.
const encoder=new TextEncoder(),signature=encoder.encode('BHAASA01');
const maxManifest=32*1024*1024;
async function fileKey(password,salt){
  if(!globalThis.crypto?.subtle)throw Error('Use HTTPS or localhost for encrypted transfers.');
  const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
function algorithm(index){
  const iv=new Uint8Array(12);
  new DataView(iv.buffer).setUint32(8,index);
  return {name:'AES-GCM',iv,additionalData:signature};
}
function checkClip(clip){
  const {language,section,scope,itemId,key,mime,size}=clip;
  if(!['ml','fr','en'].includes(language)||!Number.isSafeInteger(size)||size<1||size>20*1024*1024||
    !/^audio\/[a-z0-9.+;-]+(?:[ =a-z0-9".-]*)?$/i.test(mime)||
    ![section,scope,itemId,clip.provider,clip.model,clip.voice,clip.text].every(s=>typeof s==='string')||
    key!==clipKey({language,section,kind:scope,id:itemId},clip))throw Error('Invalid recording in backup.');
}
const credentialKeys=[gateway,'bhaasa.firebase.web.v1'];
export function createCredentials(password){
  return createBackup(password,()=>{},true);
}
export async function createBackup(password,report=()=>{},credentialsOnly=false){
  if(password.length<10)throw Error('Choose a password of at least 10 characters.');
  const settings=snapshot(),clips=credentialsOnly?[]:await listClips();
  if(credentialsOnly){
    for(const key of Object.keys(settings))if(!credentialKeys.includes(key)&&key!=='bhaasa.language')delete settings[key];
    if(!credentialKeys.some(key=>settings[key]))throw Error('No saved credentials. Connect with Remember on this device enabled first.');
  }
  checkSettings(settings);
  const records=clips.map(({blob,...meta})=>({...meta,size:blob.size}));
  records.forEach(checkClip);
  const salt=crypto.getRandomValues(new Uint8Array(16)),key=await fileKey(password,salt);
  const manifest=encoder.encode(JSON.stringify({settings,records,credentialsOnly,created:new Date().toISOString()}));
  if(manifest.length+16>maxManifest)throw Error('Backup information exceeds 32 MB.');
  const encrypted=await crypto.subtle.encrypt(algorithm(0),key,manifest);
  const length=new DataView(new ArrayBuffer(4));
  length.setUint32(0,encrypted.byteLength);
  const parts=[signature,salt,length,encrypted];
  for(const [i,clip] of clips.entries()){
    report(`Encrypting recording ${i+1} of ${clips.length}…`);
    parts.push(new Blob([await crypto.subtle.encrypt(algorithm(i+1),key,await clip.blob.arrayBuffer())]));
  }
  return new Blob(parts,{type:'application/octet-stream'});
}
export async function readBackup(file,password,report=()=>{}){
  const header=new Uint8Array(await file.slice(0,28).arrayBuffer());
  if(header.length!==28||!signature.every((byte,i)=>byte===header[i]))throw Error('Choose a complete Bhaasa .bhaasa backup.');
  const length=new DataView(header.buffer).getUint32(24);
  if(length>maxManifest||length<16||file.size<28+length)throw Error('Incomplete or invalid backup.');
  const key=await fileKey(password,header.slice(8,24));
  let offset=28;
  async function read(index,size){
    const bytes=await file.slice(offset,offset+size).arrayBuffer();
    offset+=size;
    try{return await crypto.subtle.decrypt(algorithm(index),key,bytes);}
    catch{throw Error('Incorrect password or damaged backup. Nothing was restored.');}
  }
  const {settings,records,created,credentialsOnly}=JSON.parse(new TextDecoder().decode(await read(0,length)));
  checkSettings(settings);
  if(!Array.isArray(records)||!Number.isFinite(Date.parse(created)))throw Error('Invalid backup details.');
  records.forEach(checkClip);
  if(records.reduce((sum,r)=>sum+r.size+16,offset)!==file.size||new Set(records.map(r=>r.key)).size!==records.length)
    throw Error('Incomplete or inconsistent recording list.');
  const clips=[];
  for(const [i,{size,...meta}] of records.entries()){
    report(`Checking recording ${i+1} of ${records.length}…`);
    clips.push({...meta,blob:new Blob([await read(i+1,size+16)],{type:meta.mime})});
  }
  if(credentialsOnly){
    delete settings['bhaasa.language'];
    if(clips.length||Object.keys(settings).some(key=>!credentialKeys.includes(key)))throw Error('Invalid credentials file.');
  }
  return {settings,clips,created,credentialsOnly};
}

async function prepareMerge(backup,report){
  const local=snapshot(),settings={},previous={};
  for(const [key,lang] of Object.entries(progressKeys)){
    if(!backup.settings[key])continue;
    const catalog=getCatalog(lang),ids=new Set(Object.keys(catalog.byId)),lessons=new Set(catalog.lessons.map(l=>l.id));
    const parse=raw=>validateProgress(JSON.parse(raw),ids,lessons,lang);
    const incoming=parse(backup.settings[key]);
    const merged=local[key]?mergeProgress(parse(local[key]),incoming):incoming;
    previous[key]=local[key];
    settings[key]=JSON.stringify(validateProgress(merged,ids,lessons,lang));
  }
  const audio=await mergeRecordings(await listClips(),backup.clips,report);
  return {...audio,settings,previous,created:backup.created};
}

export const backupPanel=`<section class="panel transfer">
  <h2>Back up, merge &amp; restore both languages</h2>
  <p>Move Malayalam and French progress, saved settings, remembered connections and all recordings (including English) in one encrypted file.</p>
  <p>Keep the password separately. It cannot be recovered. Session-only codes and computer configuration files stay on this device.</p>
  <div class="button-row"><button class="button primary" id="backup-all">Create backup</button>
  <label class="button secondary file-button">Merge backup<input type="file" id="merge-all"></label>
  <label class="button secondary file-button">Restore backup<input type="file" id="restore-all"></label></div>
  <p role="status" id="transfer-result"></p>
  <dialog aria-labelledby="transfer-title"><h2 id="transfer-title"></h2>
    <p id="transfer-info"></p>
    <label>Backup password<input type="password" autocomplete="off" id="transfer-pass"></label>
    <label>Confirm password<input type="password" autocomplete="off" id="transfer-repeat"></label>
    <p role="status" id="transfer-status"></p>
    <div class="button-row"><button class="button primary" id="transfer-go"></button>
    <button class="button secondary" id="transfer-cancel">Cancel</button></div>
  </dialog></section>`;

export function setupBackup(beforeExport,setRestoring){
  const find=id=>document.getElementById(id);
  const dialog=document.querySelector('.transfer dialog'),pass=find('transfer-pass'),repeat=find('transfer-repeat');
  const go=find('transfer-go'),cancel=find('transfer-cancel'),input=find('restore-all');
  const report=text=>{find('transfer-status').textContent=text;};
  const mergeInput=find('merge-all');
  let file,ready,merging;
  try{
    const count=sessionStorage.getItem('bhaasa.transfer.result');
    if(count!==null){
      find('transfer-result').textContent=count;
      sessionStorage.removeItem('bhaasa.transfer.result');
    }
  }catch{/* Session storage is optional. */}
  function open(selected,merge=false){
    merging=merge;
    file=selected;
    find('transfer-result').textContent='';
    find('transfer-title').textContent=merging?'Merge both languages':file?'Restore both languages':'Create encrypted backup';
    find('transfer-info').textContent=file?'Only use your own trusted backup. Close other Bhaasa tabs first. You can review the backup before applying changes.':'Use at least 10 characters. Anyone with this file and password can access your saved connections.';
    pass.parentElement.hidden=false;
    repeat.parentElement.hidden=!!file;
    go.textContent=file?'Review backup':'Save backup';
    report('');
    dialog.showModal();
    pass.focus();
  }
  find('backup-all').onclick=()=>open(null);
  mergeInput.onchange=()=>{if(mergeInput.files[0])open(mergeInput.files[0],true);mergeInput.value='';};
  input.onchange=()=>{if(input.files[0])open(input.files[0]);input.value='';};
  cancel.onclick=()=>dialog.close();
  dialog.oncancel=e=>{if(go.disabled)e.preventDefault();};
  dialog.onclose=()=>{pass.value=repeat.value='';ready=file=null;};
  go.onclick=async()=>{
    go.disabled=cancel.disabled=pass.disabled=repeat.disabled=true;
    try{
      if(ready){
        report(merging?'Merging…':'Restoring…');
        setRestoring(true);
        try{
          await restoreClips(ready.clips,()=>{
            if(merging){
              const current=snapshot();
              for(const [key,value] of Object.entries(ready.previous)){
                if(current[key]!==value)throw Error('Progress changed. Cancel and review this backup again.');
              }
            }
            return applySettings(ready.settings);
          },{addOnly:merging});
        }
        catch(error){setRestoring(false);throw error;}
        try{sessionStorage.setItem('bhaasa.transfer.result',ready.credentialsOnly?'Credentials restored. Go to Connections & models and choose Connect & check.':merging?
          `Merged progress and added ${ready.clips.length} recordings. Create a new backup to take the combined library to another device.`:
          `Backup restored with ${ready.clips.length} recordings. Check your progress and voices in each language.`);}catch{}
        location.reload();
        return;
      }
      if(!pass.value)throw Error('Enter your backup password.');
      if(file){
        report('Checking backup…');
        if(merging)beforeExport();
        const backup=await readBackup(file,pass.value,report);
        if(merging&&backup.credentialsOnly)throw Error('Use Restore backup for a credentials file.');
        ready=merging?await prepareMerge(backup,report):backup;
        pass.value='';
        pass.parentElement.hidden=true;
        if(merging){
          find('transfer-info').textContent=`Backup from ${new Date(ready.created).toLocaleString()}. Combine progress and keep local settings and conflicting drafts. Add ${ready.clips.length} recordings, including ${ready.conflicts} alternate takes. Skip ${ready.duplicates} duplicates. Find alternate takes in Voices & recordings. For older untracked practice, overlapping results use the higher count. Bhaasa will reload.`;
          go.textContent='Merge now';
          report('');
          return;
        }
        find('transfer-info').textContent=`Backup from ${new Date(ready.created).toLocaleString()} · ${ready.clips.length} recordings. This replaces matching settings, connections, language progress and recordings. Other recordings stay. Back up this device first if you need its progress. Bhaasa will reload.`;
        if(ready.credentialsOnly)find('transfer-info').textContent='Restore saved connection credentials only? Matching credentials will be replaced. Progress, recordings and your selected language stay unchanged.';
        go.textContent='Restore now';
        report('');
      }else{
        if(pass.value!==repeat.value)throw Error('The passwords do not match.');
        beforeExport();
        report('Preparing backup…');
        const blob=await createBackup(pass.value,report);
        await exportFile(blob,`Bhaasa-${new Date().toISOString().slice(0,19).replaceAll(':','-')}.bhaasa`);
        dialog.close();
        find('transfer-result').textContent='Backup prepared. Check that the file was saved before switching devices.';
      }
    }catch(error){report(error.name==='QuotaExceededError'?'Insufficient storage. Free space and try again.':error.message);}
    finally{go.disabled=cancel.disabled=pass.disabled=repeat.disabled=false;}
  };
}
