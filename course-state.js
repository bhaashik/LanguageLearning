import {readCore} from './course-reader.js';

// Resolve the actual bytes, so a later app update cannot change the rollback target.
let base='original',warning='';
try{
  const {default:bundled}=await import('./course-bundle.js');
  if(bundled)base={index:new TextEncoder().encode(bundled.index),
    zip:new Blob([Uint8Array.from(atob(bundled.zip),c=>c.charCodeAt(0))])};
}catch{warning='Bundled course unavailable. Using a fallback.';}
const initial={active:base,previous:base==='original'?null:'original',generation:0};
const browser=typeof window!=='undefined';

function open(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('bhaasa.courses.v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('versions');
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(Error('Close other Bhaasa windows and try again.'));
    req.onsuccess=()=>resolve(req.result);
  });
}

// One transaction stores both snapshots. No learner progress or audio database
// participates in this operation. Concurrent changes require a fresh page.
async function transaction(next){
  const db=await open();
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('versions',next?'readwrite':'readonly');
      const store=tx.objectStore('versions'),req=store.get('core');
      let state,error;
      req.onsuccess=()=>{
        state=req.result||initial;
        if(!next)return;
        if(state.generation!==startup.generation){
          error=Error('Course changed in another window. Reload before switching.');
          tx.abort();return;
        }
        store.put({active:next,previous:effective,generation:state.generation+1},'core');
      };
      tx.oncomplete=()=>resolve(state);
      tx.onabort=()=>reject(error||tx.error||Error('Could not save the course.'));
    });
  }finally{db.close();}
}
async function resolveCore(source){
  if(source==='original')return null;
  return readCore(source);
}
let startup=initial,effective=base,activeCourse=null;
if(browser){
  try{startup=await transaction();}catch{warning='Course storage unavailable. Using the app default.';}
}
for(const source of new Set([startup.active,startup.previous,base,'original'])){
  if(!source)continue;
  try{
    activeCourse=await resolveCore(source);
    effective=source;
    break;
  }catch{warning='Course verification failed. Using a fallback. Your progress is unchanged.';}
}
export {activeCourse,warning};
export const previous=startup.previous&&startup.previous!==effective?startup.previous:null;
export async function switchCourse(source){
  if(!source)throw Error('No previous course available.');
  await resolveCore(source);
  await transaction(source);
}
