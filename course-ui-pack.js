import {activeCourse,warning,previous,switchCourse} from './course-state.js';
import {readIndex,pins} from './course-reader.js';

export const coursePanel=`<details class="course-pack">
  <summary>Course data · ${activeCourse?'v'+activeCourse.version:'Original lessons'}</summary>
  <p>Malayalam and French · ${warning||'Available offline with this app.'}</p>
  <p>Local preview · no public download is configured for v1.0.0. Choose the index and matching core ZIP together. Only versions pinned by this app can be installed. The app reloads after switching. Your progress and personal recordings stay on this device.</p>
  <fieldset><label>Course index and core ZIP <input id="course-files" type="file" multiple accept=".json,.zip"></label>
    <button class="button primary" id="course-install">Install core</button>
    <button class="button secondary" id="course-download" hidden>Download update</button>
    <button class="button secondary" id="course-rollback" ${previous?'':'disabled'}>Restore previous course</button>
    <button class="text-button" id="course-original" ${activeCourse?'':'disabled'}>Use original lessons</button>
  </fieldset>
  <p role="status" id="course-status"></p>
</details>`;

export function setupCoursePanel(){
  const el=id=>document.getElementById('course-'+id);
  const status=el('status'),controls=el('files').closest('fieldset');
  async function apply(read){
    controls.disabled=true;
    status.textContent='Checking course…';
    try{
      const source=await read();
      if(!controls.isConnected)return;
      await switchCourse(source);
      location.reload();
    }catch(error){
      status.textContent=error.message+' Current lessons are unchanged.';
      controls.disabled=false;
    }
  }
  el('install').onclick=()=>apply(async()=>{
    const files=[...el('files').files];
    const input=files.find(f=>f.name==='index.json');
    if(files.length!==2||!input||input.size>1024*1024)throw Error('Select index.json and one core ZIP.');
    const index=await input.arrayBuffer();
    const {core}=await readIndex(index);
    const zip=files.find(f=>f.name===core.name);
    if(!zip)throw Error('Select '+core.name+' with this index.');
    return {index,zip};
  });
  el('rollback').onclick=()=>apply(()=>previous);
  el('original').onclick=()=>apply(()=>'original');
  // URLs belong to reviewed release pins in the app, never to supplied files.
  const update=pins[0];
  if(update.url&&update.version!==activeCourse?.version){
    el('download').hidden=false;
    el('download').onclick=()=>apply(async()=>{
      async function get(name){
        const response=await fetch(new URL(name,update.url),{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(60000)});
        if(!response.ok)throw Error('Download failed.');
        return response;
      }
      const index=await (await get('index.json')).arrayBuffer();
      const {core}=await readIndex(index,[update]);
      return {index,zip:await (await get(core.name)).blob()};
    });
  }
}
