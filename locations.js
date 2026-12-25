import {exportFile,randomId} from './platform.js';

const supported=()=>typeof globalThis.showDirectoryPicker==='function';
const modes=['credentials','recordings'];
const permission={mode:'readwrite'};
let database;
function folders(){
  if(!database)database=new Promise((resolve,reject)=>{
    const request=indexedDB.open('bhaasa.local-folders.v1',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('handles');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(Error('Cannot open folder preferences.'));
  });
  return database;
}
async function handle(kind,value){
  if(!supported())return null;
  const db=await folders();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('handles',value===undefined?'readonly':'readwrite');
    const store=tx.objectStore('handles');
    const request=value===undefined?store.get(kind):value?store.put(value,kind):store.delete(kind);
    tx.oncomplete=()=>resolve(request.result);
    tx.onabort=()=>reject(Error('Cannot access saved folder. Choose it again.'));
  });
}
function display(kind,message){
  for(const el of document.querySelectorAll('[data-save-result="'+kind+'"]'))el.textContent=message;
}
function receipt(kind,message){
  const text=new Date().toLocaleString()+' · '+message;
  try{localStorage.setItem('bhaasa.last-file.'+kind,text);}catch{}
  display(kind,text);
  return text;
}
export function showReceipts(){
  for(const kind of modes)try{
    const text=localStorage.getItem('bhaasa.last-file.'+kind);
    if(text)display(kind,text);
  }catch{}
}

// Compare bounded chunks so a range WAV does not require two extra full copies.
export async function verifiedWrite(folder,name,blob){
  if(await folder.queryPermission(permission)!=='granted')throw Error('Folder access expired. Choose the folder again in Connections & models.');
  const file=await folder.getFileHandle(name,{create:true});
  const writer=await file.createWritable();
  try{await writer.write(blob);await writer.close();}
  catch(error){await writer.abort().catch(()=>{});throw error;}
  const saved=await file.getFile();
  if(saved.size!==blob.size)throw Error('File size does not match.');
  const chunk=512*1024;
  for(let offset=0;offset<blob.size;offset+=chunk){
    const bytes=async source=>new Uint8Array(await source.slice(offset,offset+chunk).arrayBuffer());
    const [a,b]=await Promise.all([bytes(blob),bytes(saved)]);
    if(a.length!==b.length||a.some((v,i)=>v!==b[i]))throw Error('File contents do not match.');
  }
}

export async function saveLocalFile(kind,blob,filename,{automatic=false,fallback=exportFile}={}){
  let where='';
  try{
    const folder=await handle(kind);
    if(!folder){
      if(automatic)return;
      await fallback(blob,filename);
      return receipt(kind,`Requested ${filename}. Check Downloads or the share destination. This browser cannot verify the saved file.`);
    }
    const suffix=new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomId().slice(0,8);
    const name=filename.replace(/(\.[^.]+)$/,'-'+suffix+'$1');
    where=folder.name+'/'+name;
    await verifiedWrite(folder,name,blob);
    return receipt(kind,'Saved and verified · '+where);
  }catch(error){
    const text=receipt(kind,`File save failed or unverified ${where}. ${error.message}`);
    if(!automatic)throw Error(text);
    // The primary IndexedDB save succeeded even if the optional folder copy failed.
    return text;
  }
}

export async function copyRecording(clip){
  if(!supported())return;
  const ext=({'audio/mpeg':'mp3','audio/mp4':'m4a','audio/x-wav':'wav','audio/ogg':'ogg','audio/webm':'webm','audio/wav':'wav','audio/flac':'flac','audio/aac':'aac'})[clip.mime.split(';')[0]]||'audio';
  const stem=[clip.language,clip.section,clip.itemId,clip.voice].map(v=>String(v).replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,30)).join('-');
  return saveLocalFile('recordings',clip.blob,stem+'.'+ext,{automatic:true});
}

export function locationPanel(){
  return `<section class="panel connection-card" id="local-files"><h2>Local save locations</h2>
    <p>Bhaasa keeps working data in this browser. Folder copies stay on this device, even after you delete data in the app. Use private folders.</p>
    ${supported()?'<p>Choose each folder separately. Your browser shares its name and may ask for permission again after restarting.</p>':'<p>This browser uses Downloads or the system share sheet. Choose a location there if offered. For remembered folders on Windows use Edge or Chrome.</p>'}
    ${modes.map(kind=>`<section class="save-location">
      <h3>${kind==='credentials'?'Encrypted credentials':'Recordings'}</h3>
      <p>${kind==='credentials'?'Save a password-protected copy after connecting with Remember on this device. Includes the remembered gateway and any saved Firebase web settings. Session-only codes stay in this tab.':'Choosing a folder automatically copies new recordings as unencrypted audio files. WAV and ZIP exports also go there. For older clips, use Export audio library in Voices & recordings.'}</p>
      ${supported()?`<div class="button-row"><button type="button" class="button secondary" id="choose-${kind}">Choose ${kind} folder</button>
        <button type="button" class="text-button" id="forget-${kind}">Disconnect folder</button></div>
        <p id="folder-${kind}"></p>`:''}
      ${kind==='credentials'?`<div class="numbers-fields">
       <label>New file password<input type="password" autocomplete="new-password" id="credentials-password" placeholder="At least 10 characters"></label>
       <label>Repeat file password<input type="password" autocomplete="new-password" id="credentials-repeat"></label></div>
       <button type="button" id="save-credentials" class="button primary">Save encrypted credentials</button>
       <p>Keep the password separately. Use <a href="#progress">Your progress → Restore backup</a> to load this file, then Connect &amp; check.</p>`:''}
      <p role="status" data-save-result="${kind}"></p>
    </section>`).join('')}</section>`;
}

export function setupLocations(root,createCredentials){
  const find=id=>root.querySelector('#'+id);
  showReceipts();
  if(supported())for(const kind of modes){
    const status=find('folder-'+kind);
    const show=async folder=>{
      status.textContent=folder?'Selected folder · '+folder.name:'No folder selected. Manual exports use Downloads.';
      if(folder&&await folder.queryPermission(permission)!=='granted')status.textContent+=' Choose this folder again to grant access.';
    };
    handle(kind).then(show).catch(e=>{status.textContent=e.message;});
    find('choose-'+kind).onclick=async()=>{
      try{
        const folder=await globalThis.showDirectoryPicker({id:'bhaasa-'+kind,...permission});
        await handle(kind,folder);
        await show(folder);
        receipt(kind,'Folder selected. No new file written yet.');
      }catch(e){if(e.name!=='AbortError')status.textContent='Folder selection failed. '+e.message;}
    };
    find('forget-'+kind).onclick=async()=>{
      try{await handle(kind,null);await show(null);receipt(kind,'Disconnected. Existing files remain in the folder.');}
      catch(e){status.textContent=e.message;}
    };
  }
  const save=find('save-credentials'),pass=find('credentials-password'),repeat=find('credentials-repeat');
  save.onclick=async()=>{
    save.disabled=true;
    try{
      if(pass.value!==repeat.value)throw Error('The file passwords do not match.');
      display('credentials','Encrypting saved credentials…');
      const blob=await createCredentials(pass.value);
      await saveLocalFile('credentials',blob,'Bhaasa-credentials.bhaasa');
      pass.value=repeat.value='';
    }catch(e){display('credentials',e.message);}
    finally{save.disabled=false;}
  };
}
