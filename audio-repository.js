import {repository,packName,readApproved} from './approved-pack.js';
import {audioDigest} from './audio-store.js';

export const repositoryPanel=`<details class="studio" id="repository-panel">
  <summary>Approved recordings · private GitHub library</summary>
  <p>Read from ${repository}. Use a fine-grained GitHub token limited to this repository with read-only Contents access. Bhaasa clears the field on use and does not save the token.</p>
  <fieldset id="repository-actions">
    <label>Read-only GitHub token<input type="password" autocomplete="off" spellcheck="false" id="repository-token"></label>
    <div class="numbers-actions">
      <button type="button" class="button primary" id="repository-load">Load online for playback</button>
      <button type="button" class="button secondary" id="repository-save" disabled>Save for offline use</button>
      <button type="button" class="text-button" id="repository-remove" disabled>Remove offline copy</button>
    </div>
  </fieldset>
  <p>The online pack lasts until you leave this section. Save a copy on each device for offline playback. Offline copies are separate from personal recordings and backups.</p>
  <p id="repository-update" hidden role="status">Data Studio published a different version. Load online to check for updates.</p>
  <p id="repository-status" role="status"></p>
</details>`;

export async function githubPack(token,signal,fetcher=fetch){
  if(!/^github_pat_[A-Za-z0-9_]+$/.test(token))throw Error('Enter a fine-grained GitHub token for BhaasaAudio.');
  const base='https://api.github.com/repos/'+repository;
  async function get(path,accept){
    const res=await fetcher(base+path,{headers:{Authorization:'Bearer '+token,Accept:accept},
      signal,redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
    if(res.status===401)throw Error('Invalid or expired GitHub token.');
    if(res.status===404)throw Error(path?'No approved pack found. Check Contents access or publish the first approved ZIP.':'BhaasaAudio is unavailable. Check repository access.');
    if(!res.ok)throw Error('GitHub HTTP '+res.status+'. Check access and rate limits.');
    return res;
  }
  const meta=await (await get('','application/vnd.github+json')).json();
  if(meta.private!==true||meta.full_name!==repository)throw Error('Expected the private BhaasaAudio repository.');
  const response=await get('/contents/'+packName,'application/vnd.github.raw+json');
  if(Number(response.headers.get('content-length'))>90*1024*1024)throw Error('Approved pack exceeds 90 MB.');
  return response.blob();
}
async function offline(action,value){
  const db=await new Promise((resolve,reject)=>{
    const open=indexedDB.open('bhaasa.approved.v1',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('packs');
    open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
  });
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('packs',action==='get'?'readonly':'readwrite'),store=tx.objectStore('packs');
      const request=action==='put'?store.put(value,packName):store[action](packName);
      tx.oncomplete=()=>resolve(request.result);
      tx.onabort=()=>reject(Error('Offline storage failed. Check available space.'));
    });
  }finally{db.close();}
}
export function setupRepository(root,jobs,activate){
  const get=id=>root.querySelector('#repository-'+id);
  const field=get('actions'),input=get('token'),status=get('status'),save=get('save'),remove=get('remove');
  let current,stored,active=true,task;
  const info=p=>p.clips.length+' of '+jobs.length+' clips · version '+p.digest.slice(0,10);
  function checkVersion(){
    try{
      const version=localStorage.getItem('bhaasa.sounds.published');
      get('update').hidden=!version||version===(current||stored)?.digest;
    }catch{}
  }
  window.addEventListener('storage',checkVersion);
  function update(message){
    checkVersion();
    status.textContent=message+' '+(stored?'Offline copy · '+info(stored):'No offline copy.');
    remove.disabled=!stored;save.disabled=!current||current.digest===stored?.digest;
  }
  async function run(action){
    if(task)return;
    task=new AbortController();
    const timer=setTimeout(()=>task?.abort(),90000);
    field.disabled=true;
    try{await action(task.signal);}
    catch(e){if(active)update((task.signal.aborted?'Connection timed out.':e.message)+' Existing audio was kept.');}
    finally{clearTimeout(timer);task=null;field.disabled=false;}
  }
  async function parse(blob){
    const clips=await readApproved(blob,jobs);
    return {blob,clips,digest:await audioDigest(blob)};
  }
  const ready=run(async()=>{
    const blob=await offline('get');
    if(blob&&active){
      stored=await parse(blob);
      if(active)activate(stored.clips,false);
    }
    update('');
  });
  get('load').onclick=()=>run(async signal=>{
    const token=input.value.trim();input.value='';
    status.textContent='Checking private repository…';
    const pack=await parse(await githubPack(token,signal));
    const ctx=new (globalThis.AudioContext||globalThis.webkitAudioContext)();
    try{
      for(const c of pack.clips){
        if(signal.aborted)return;
        await ctx.decodeAudioData(await c.blob.arrayBuffer());
      }
    }finally{await ctx.close();}
    if(!active||signal.aborted)return;
    activate(pack.clips,true);current=pack;
    update('Loaded '+info(pack)+'. Use Play entry or Play selected range.');
  });
  save.onclick=()=>run(async()=>{
    if(!current)return;
    if(stored&&!confirm('Replace this device’s offline pack with '+info(current)+'?'))return;
    await offline('put',current.blob);
    stored=current;update('Saved on this device.');
  });
  remove.onclick=()=>run(async()=>{
    if(!confirm('Remove the downloaded pack from this device? Personal clips stay intact.'))return;
    await offline('delete');stored=null;
    if(active&&!current)activate([],false);
    update('Offline copy removed.');
  });
  return {ready,cleanup(){window.removeEventListener('storage',checkVersion);active=false;input.value='';task?.abort();}};
}
