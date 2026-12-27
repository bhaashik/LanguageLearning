import {approvedPack,packName,studioHandoff} from './approved-pack.js';
import {listClips,reviewClip,importAudio,audioDigest} from './audio-store.js';
import {exportFile} from './platform.js';

export const reviewPanel=`<details id="clip-review" class="studio">
  <summary>Review recordings · Malayalam Sounds</summary>
  <p>Import the latest ml-phonetics.zip whenever clips arrive. Existing clips stay in place unless the ZIP contains a new take for the exact version you rejected.</p>
  <fieldset><div class="numbers-fields">
    <label>Import pilot ZIP<input type="file" accept=".zip" id="review-import"></label>
    <label>Recording set<select id="review-set"></select></label>
    <label>Show<select id="review-filter"><option value="">All slots</option><option>Pending</option><option>Rejected</option><option>Approved</option><option>Missing</option><option>Outdated</option></select></label>
  </div>
  <p id="review-count"></p>
  <label>Recording<select id="review-select"></select></label>
  <div id="review-card">
    <h3 id="review-word"></h3><p id="review-caption"></p>
    <audio controls preload="none" id="review-player"></audio>
    <label>Reviewer notes<textarea id="review-note" maxlength="1000" rows="2" placeholder="Optional. Saved with the decision."></textarea></label>
    <label><input id="review-advance" type="checkbox" checked> Move to next pending clip after a decision</label>
    <div class="numbers-actions">
      <button class="button primary" data-decision="approved">Approve</button>
      <button class="button secondary" data-decision="rejected">Reject</button>
      <button class="text-button" data-decision="pending">Return to pending</button>
    </div>
    <div id="review-retry" hidden>
      <p>For a clip made by the standalone generator, download its request. Stop the running queue, open Regenerate rejected.cmd in the same folder and provide this JSON. Import the updated ZIP here to review the new take.</p>
      <button class="button secondary" id="retry-file">Download regeneration request</button>
      <button class="button secondary" id="retry-now">Regenerate this clip now</button>
      <p id="retry-warning">Direct regeneration uses the connected Gemini service and its quota independently of the standalone queue. Pause other requests first.</p>
    </div>
  </div>
  <div class="numbers-actions">
    <button class="text-button" id="review-refresh">Refresh recordings</button>
    <button class="text-button" id="review-report">Export review CSV</button>
    ${['bhaashik.github.io','localhost','127.0.0.1'].includes(globalThis.location?.hostname) && location.pathname.startsWith('/LanguageLearning/')?'<button class="button secondary" id="review-studio">Share approved clips with Data Studio</button>':''}
    <button class="button secondary" id="review-approved">Export approved ZIP</button>
  </div></fieldset>
  <p id="review-status" role="status"></p>
</details>`;

export function setupReview(jobs,{changed=async()=>{},regenerate,pause=()=>{}}={}){
  const root=document.querySelector('#clip-review'),$=id=>root.querySelector('#'+id);
  const set=$('review-set'),filter=$('review-filter'),select=$('review-select'),player=$('review-player'),note=$('review-note');
  const targets=Object.fromEntries(jobs.map(j=>[j.id,{id:j.id,language:j.languageCode,section:j.section,kind:j.scope,ml:j.text}]));
  const status=$('review-status'),field=root.querySelector('fieldset');
  let rows=[],url,alive=true,loading=false;
  const current=()=>rows.find(r=>r.file===select.value);
  const stop=()=>{player.pause();player.removeAttribute('src');player.load();if(url)URL.revokeObjectURL(url);url=null;};
  player.onplay=pause;
  function show(){
    stop();
    const r=current(),c=r?.clip;
    $('review-card').hidden=!r;
    if(!r)return;
    $('review-word').textContent=r.order+' · '+r.original+' — '+r.english;
    $('review-caption').textContent=r.label+' · '+r.state+' · Expected speech “'+r.spoken+'”';
    player.hidden=!c;
    if(c){url=URL.createObjectURL(c.blob);player.src=url;}
    note.value=c?.review?.note||'';
    const disabled=!c||r.state==='Outdated';
    note.disabled=disabled;
    for(const button of root.querySelectorAll('[data-decision]'))button.disabled=disabled;
    $('review-retry').hidden=r.state!=='Rejected'||c?.provider!=='gemini';
    $('retry-now').hidden=$('retry-warning').hidden=!regenerate;
  }
  function render(preferred){
    const visible=rows.filter(r=>!filter.value||filter.value===r.state);
    select.replaceChildren(...visible.map(r=>new Option(r.order+' · '+r.text+' · '+r.label+' · '+r.state,r.file)));
    if(!visible.length)select.add(new Option('No matching recordings',''));
    if(visible.some(r=>r.file===preferred))select.value=preferred;
    $('review-count').textContent=['Approved','Pending','Rejected','Missing','Outdated'].map(k=>k+' '+rows.filter(r=>r.state===k).length).join(' · ')+' / '+rows.length;
    $('review-approved').disabled=!rows.some(r=>r.state==='Approved');
    show();
  }
  async function refresh(preferred=select.value){
    const clips=(await listClips()).filter(c=>targets[c.itemId]?.language===c.language&&
      (c.provider==='section-file'||(['gemini','firebase'].includes(c.provider)&&['Kore','Charon'].includes(c.voice))));
    const identity=c=>JSON.stringify([c.provider,c.model]);
    const sets=new Map(clips.map(c=>[identity(c),c.provider==='section-file'?'My supplied recordings':c.provider+' · '+c.model]));
    const prev=set.value;
    set.replaceChildren(...Array.from(sets,([k,v])=>new Option(v,k)));
    if(!sets.size)set.add(new Option('Waiting for recordings',''));
    if(sets.has(prev))set.value=prev;
    rows=jobs.map(j=>{
      const c=clips.find(c=>identity(c)===set.value&&c.itemId===j.id&&
        (c.provider==='section-file'?c.gender===j.gender:c.voice===j.voiceName));
      const state=!c?'Missing':c.text!==j.text?'Outdated':c.review?.status==='approved'?'Approved':c.review?.status==='rejected'?'Rejected':'Pending';
      const label=(j.languageCode==='en'?'English':'Malayalam')+' '+j.gender+(c&&c.provider!=='section-file'?' · '+c.voice:'');
      return {...j,clip:c,label,state,original:jobs.find(t=>t.order===j.order&&t.languageCode==='ml').text,
        english:jobs.find(t=>t.order===j.order&&t.languageCode==='en').text};
    });
    render(preferred);
  }
  async function run(action){
    if(loading||!alive)return;
    loading=true;field.disabled=true;status.textContent='';
    try{await action();}
    catch(e){status.textContent=e.message;}
    finally{field.disabled=false;loading=false;}
  }
  root.ontoggle=()=>{if(root.open)run(()=>refresh());else player.pause();};
  set.onchange=$('review-refresh').onclick=()=>run(()=>refresh());
  filter.onchange=()=>render(select.value);
  select.onchange=show;
  for(const button of root.querySelectorAll('[data-decision]'))button.onclick=()=>run(async()=>{
    const row=current(),decision=button.dataset.decision;
    await reviewClip(row.clip,decision,note.value);
    const i=rows.indexOf(row);
    const next=[...rows.slice(i+1),...rows.slice(0,i)].find(r=>r.state==='Pending');
    const advance=next&&decision!=='pending'&&$('review-advance').checked;
    if(advance&&filter.value)filter.value='Pending';
    await refresh(advance?next.file:row.file);
    status.textContent=row.label+' · '+row.text+' · '+decision+' saved on this device.';
    if(decision==='rejected'&&advance)status.textContent+=' Choose Rejected under Show to regenerate.';
    await changed();
  });
  $('review-import').onchange=e=>run(async()=>{
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    await loadZip(file);
  });
  async function loadZip(file){
    const n=await importAudio(file,targets);
    await refresh();await changed();
    if(n&&filter.value==='Rejected'&&!current()){
      filter.value='Pending';render();
    }
    status.textContent='Imported '+n+' recordings. Check the recording set above.';
  }
  const share=$('review-studio');
  if(share)share.onclick=()=>run(async()=>{
    await refresh();
    const clips=rows.filter(r=>r.state==='Approved').map(r=>r.clip);
    const blob=await approvedPack(clips,jobs);
    if(!confirm('Share '+clips.length+' approved clips with Data Studio in this browser? This replaces the previous shared copy. Nothing is published.'))return;
    await studioHandoff('put',blob);
    status.textContent='Shared locally. Open Data Studio and choose Load learner approvals.';
  });
  $('review-approved').onclick=()=>run(async()=>{
    await refresh();
    const approved=rows.filter(r=>r.state==='Approved').map(r=>r.clip);
    if(!approved.length)throw Error('No approved recordings.');
    await exportFile(await approvedPack(approved,jobs),packName);
  });
  $('review-report').onclick=()=>run(async()=>{
    const cell=v=>'"'+String(v??'').replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"';
    const lines=[['File','Entry','Text','Spoken','Voice','Model','Decision','Note','Reviewed UTC'],...rows.map(r=>
      [r.file,r.order,r.text,r.spoken,r.label,r.clip?.model,r.state,r.clip?.review?.note,r.clip?.review?.at?new Date(r.clip.review.at).toISOString():''])];
    const csv=lines.map(line=>line.map(cell).join(',')).join('\r\n');
    await exportFile(new Blob(['\uFEFF'+csv],{type:'text/csv'}),'ml-phonetics-review.csv');
  });
  $('retry-file').onclick=()=>run(async()=>{
    const r=current();
    if(r.state!=='Rejected')return;
    const request={format:'bhaasa-rejection-v1',status:'rejected',id:r.id,file:r.file,model:r.clip.model,voice:r.clip.voice,sha256:await audioDigest(r.clip.blob)};
    await exportFile(new Blob([JSON.stringify(request,null,2)],{type:'application/json'}),'reject-'+r.file.replace('/','-')+'.json');
  });
  $('retry-now').onclick=()=>run(async()=>{
    const r=current();
    if(r.state!=='Rejected'||!confirm('Send one Gemini request for '+r.label+' · '+r.spoken+'? A successful new take replaces this rejection and needs review.'))return;
    stop();status.textContent='Generating one replacement…';
    await regenerate(r);
    if(filter.value==='Rejected')filter.value='Pending';
    await refresh(r.file);await changed();
    status.textContent='Replacement saved. Listen and review the new take.';
  });
  return {latest:fetchZip=>run(async()=>loadZip(await fetchZip())),stop:()=>player.pause(),cleanup(){alive=false;stop();}};
}
