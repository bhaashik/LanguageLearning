import {activeCourse,warning,previous,switchCourse} from './course-state.js';
import {readIndex,pins} from './course-reader.js';

export const coursePanel=`<details class="course-pack">
  <summary>Course data · ${activeCourse?'v'+activeCourse.version:'Original lessons'}</summary>
  <p>Malayalam and French · ${warning||'Available offline with this app.'}</p>
  <p>Local preview · no public download is configured for v1.0.0. Choose the index and matching core ZIP together, plus optional reviewed practice and approved audio ZIPs from the same release. Only versions pinned by this app can be installed. The app reloads after switching. Your progress and personal recordings stay on this device.</p>
  ${Object.keys(activeCourse?.recordings||{}).length?`<p>Approved audio · ${Object.entries(activeCourse.recordings).map(([key,clips])=>key+' ('+clips.length+')').join(', ')}. Choose Approved course audio in the Audio Library for these sections. Kept separate from your recordings.</p>`:''}
  <fieldset><label>Course index, core ZIP and optional practice or audio ZIPs <input id="course-files" type="file" multiple accept=".json,.zip"></label>
    <button class="button primary" id="course-install">Install course</button>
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
    if(files.length<2||files.length>15||!input||input.size>1024*1024)throw Error('Select index.json and one core ZIP.');
    const index=await input.arrayBuffer();
    const {core,index:release}=await readIndex(index);
    const zip=files.find(f=>f.name===core.name);
    if(!zip)throw Error('Select '+core.name+' with this index.');
    const audio=[],practice=[];
    for(const f of files){
      if(f===input||f===zip)continue;
      const meta=release.packages.find(p=>p.name===f.name);
      if(!meta||!['audio','practice'].includes(meta.kind))throw Error('Choose matching practice or audio ZIPs.');
      (meta.kind==='audio'?audio:practice).push(f);
    }
    return {index,zip,practice,audio};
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

// Keep supplemental recall separate from unfinished lesson quizzes.
export function setupReviewedPractice(language,record,refresh){
  const batches=activeCourse?.reviewed[language];
  if(!batches)return;
  const panel=document.getElementById('reviewed-practice');
  panel.hidden=false;
  const select=panel.querySelector('select'),body=panel.querySelector('article');
  for(const {section,n,cards} of batches)
    select.add(new Option(section+' · Set '+n+' · '+cards.length+' questions'));
  panel.querySelector('button').onclick=()=>{
    const {cards}=batches[select.selectedIndex];
    let index=0,score=0;
    function add(tag,text){
      const node=document.createElement(tag);
      node.textContent=text;
      body.append(node);
      return node;
    }
    function button(text,action){
      const node=add('button',text);
      node.className='button secondary';
      node.onclick=action;
      return node;
    }
    function show(){
      body.replaceChildren();
      const card=cards[index];
      add('p',(index+1)+' / '+cards.length);
      const heading=add('h3',card.question);
      heading.tabIndex=-1;
      heading.focus();
      for(const choice of card.choices){
        button(choice,()=>{
          for(const node of body.querySelectorAll('button'))node.disabled=true;
          const correct=choice===card.answer;
          score+=Number(correct);
          record(card.id,correct);
          const feedback=add('p',(correct?'Correct. ':'Try again next time. ')+card.answer+' · '+card.english+' — '+card.hint);
          feedback.tabIndex=-1;
          feedback.focus();
          if(++index<cards.length)button('Continue',show);
          else{
            add('strong',score+' of '+cards.length+' correct');
            button('View progress',refresh);
          }
        });
      }
    }
    show();
  };
}
