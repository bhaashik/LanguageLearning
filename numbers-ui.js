import {activeCourse} from './course-state.js';
import {repositoryPanel,setupRepository} from './audio-repository.js';
import {recordingJobs} from './recording-plan.js';
import {saveClip,clipKey} from './audio-store.js';
import {saveLocalFile} from './locations.js';
import {numbers,numbersCSV,numberSettings,numberPlaylist,rangePlaylist} from './numbers.js';
import {NumbersAudio,runNumberSequence,deviceVoices,numberProfile,checkStopped,pause} from './numbers-audio.js';
import {AudioLibrary} from './audio.js';
import {exportFile,nativeBridge} from './platform.js';
function course(section){
  const pairs=section?.pairs,limit=pairs?.length??100;
  const key=section?.key??'numbers';
  return {
    recordings:activeCourse?.recordings[key==='numbers'?'ml-numbers':key],
    library:section?.library,limit,key,KEY:`bhaasa.${key}.v1`,lang:pairs?.[0][0].language??'ml',
    name:section?.name??'Malayalam',noun:section?'entry':'number',
    plan:pairs?(from,to,s)=>rangePlaylist(pairs,from,to,s):numberPlaylist
  };
}
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function loadSettings({KEY,limit,library,recordings}){
  let settings=numberSettings({},limit);
  try{settings=numberSettings(JSON.parse(localStorage.getItem(KEY))||{},limit);}catch{}
  if(settings.source==='course'&&!recordings)settings.source='saved';
  if(library&&!['supplied','saved','demo','repository','course'].includes(settings.source))settings.source='supplied';
  return settings;
}
function entries(section){
  return section?section.pairs.map(([item,en])=>({...item,english:en.ml})):
    numbers.map(n=>({...n,roman:n.iast}));
}
function options(rows,selected){
  return rows.map((row,i)=>`<option value="${i+1}" ${selected===i+1?'selected':''}>${i+1} · ${esc(row.ml)} · ${esc(row.english)}</option>`).join('');
}
function browserPanel(section){
  const rows=entries(section);
  return `<section class="panel entry-browser" aria-label="Browse entries">
    <div class="numbers-fields"><label>Go to entry<select id="entry-jump">${options(rows,1)}</select></label></div>
    <label><input type="checkbox" id="play-on-move"> Play when I move to another entry (may use speech quota)</label>
    ${section?.library?`<div class="numbers-actions"><label>Saved playback speed <select id="speed"><option value=".75">0.75×</option><option selected value="1">1×</option><option value="1.25">1.25×</option></select></label>
      <label>Repeats per entry <select id="repeats"><option>1</option><option>2</option><option>3</option></select></label>
      <button id="hold" disabled class="button secondary">Pause</button></div>`:''}
    <div id="entry-preview" aria-live="polite"></div>
  <div class="numbers-actions">${['First','Previous','Next','Last'].map(label=>`<button class="button secondary" data-browse="${label}">${label}</button>`).join('')}</div>
  <div class="numbers-actions"><button class="button primary" data-browse="play">Play entry</button>
    <button class="button secondary" data-browse="generate">Generate &amp; save entry</button>
    <button class="button secondary" data-browse="one-wav">Download entry WAV</button>
    <button class="button secondary" data-browse="stop" disabled>Stop</button>
    <button class="text-button" data-browse="range">Select only this entry</button></div>
    <p id="entry-status" hidden></p><p data-save-result="recordings"></p>
  </section>`;
}
function controls(section){
  const config=course(section),{limit,name,lang,noun}=config,s=loadSettings(config);
  const rows=entries(section);
  const plural=section?'entries':'numbers';
  return `  <section class="panel numbers-controls" aria-labelledby="numbers-audio-heading"><h2 id="numbers-audio-heading">Listen &amp; save recordings</h2>
  <p>${name} and English. Play or generate clips once to save them on this device. Choose saved recordings only to avoid cloud requests.</p>
  ${config.key==='ml-phonetics'?repositoryPanel:''}
  <form id="numbers-settings"><div class="numbers-fields"><label>Audio source<select name="source">${config.recordings?`<option value="course" ${s.source==='course'?'selected':''}>Approved course audio · offline · ${config.recordings.length} clips</option>`:''}<option value="service" ${s.source==='service'?'selected':''}>Gemini service &amp; saved recordings</option><option value="saved" ${s.source==='saved'?'selected':''}>Saved recordings only · offline</option>${config.key==='ml-phonetics'?`<option value="repository" ${s.source==='repository'?'selected':''}>Approved library · online or offline</option>`:''}<option value="supplied"  ${s.source==='supplied'?'selected':''}>My supplied recordings · offline</option><option value="demo" ${s.source==='demo'?'selected':''}>Synthetic test recordings · offline</option><option value="device"  ${s.source==='device'?'selected':''}>Device voices (read aloud)</option></select></label>
  <label>Voices<select name="voices">${[['all','Both languages · four voices'],['both',name+' · both voices'],['male',name+' · male only'],['female',name+' · female only']].map(([key,label])=>`<option value="${key}" ${s.voices===key?'selected':''}>${label}</option>`).join('')}</select></label></div>
  <div class="numbers-fields"><label>First ${noun}<select name="from">${options(rows,s.from)}</select></label>
  <label>Last ${noun}<select name="to">${options(rows,s.to)}</select></label></div>
  <div class="numbers-service"><div class="numbers-fields"><label>Minimum time between new cloud requests<select name="requestGap">${[22,65,12,5,0].map(n=>`<option value="${n}" ${s.requestGap===n?'selected':''}>${n?n+' seconds':'No extra wait'}</option>`).join('')}</select></label></div>
  <p>Start with one entry and one voice for a small quota. Saved clips need no wait. A rate limit may trigger one timed retry. Daily quotas still apply.</p><p><strong>Male: Charon · Female: Kore.</strong> Uses your ${name} speech connection. <a href="#connections">Connections &amp; models</a></p><p id="numbers-connection"></p></div>
  <div class="numbers-device" ${s.source==='device'?'':'hidden'}><p>Select each voice after checking its sound. Device voice gender is not reported reliably. Device speech cannot be saved as a recording by this app.</p><div class="numbers-fields">${[[lang+'Male',`${name} male`],[lang+'Female',`${name} female`],['enMale','English male'],['enFemale','English female']].map(([key,label])=>`<label>${label}<select name="${key}" data-device-language="${key.slice(0,2)}"><option value="">Choose a voice</option></select></label>`).join('')}</div><button type="button" class="text-button" data-numbers="voices">Refresh device voices</button></div>
  <details><summary>Pauses &amp; playback settings</summary><div class="numbers-fields">${[['voicePause','Between male & female',.2,5],['languagePause',`Between ${name} & English`,.2,5],['numberPause',`Between ${plural}`,.5,10]].map(([key,label,min,max])=>`<label>${label} (seconds)<input name="${key}" type="number" step="0.1" min="${min}" max="${max}" value="${s[key]}" required></label>`).join('')}</div><p>The pause between ${plural} must be longer than the other pauses.</p></details>
  <button class="text-button" type="submit">Save playback settings</button><p id="numbers-settings-status" role="status"></p></form>
  <p>Speaker icons on individual cards play one sound. Use Play entry for the selected voices or Play selected range for continuous playback.</p>
  <fieldset id="supply"><legend>Supply your own recordings</legend>
  <p>Choose one audio file per entry, starting at the first entry of the selected range. Files are sorted by name (1, 2, 10). Repeat for each voice you have. Playback skips missing voices.</p>
  <label>Recording voice <select id="slot"><option>${name} male</option><option>${name} female</option><option>English male</option><option>English female</option></select></label>
  <label>Choose recordings (up to 20 MB each) <input id="supply-files" type="file" multiple accept="audio/*"></label>
  ${/^(numbers|(ml|fr)-(script|phonetics|words|grammar|constructions))$/.test(config.key)?'<p>Try navigation and playback with four synthetic voices. eSpeak NG pronunciation is unreviewed. Load once per section.</p><button type="button" class="button secondary" id="demo-load">Load test recordings</button>':''}
  </fieldset>
  <div class="numbers-actions"><button class="button primary" data-numbers="play">Play selected range</button><button class="button secondary" data-numbers="generate">Generate &amp; save range / resume</button><button class="button secondary" data-numbers="stop" disabled>Stop</button><button class="button secondary" data-numbers="wav">Download range WAV</button><button class="button secondary" data-numbers="export">Export recordings ZIP</button><button class="button secondary" data-numbers="import">Import recordings ZIP</button><input type="file" accept=".zip,application/zip" id="numbers-import" hidden></div>
  <div class="audio-result"><p id="numbers-status" role="status" aria-live="polite">Loading saved recordings…</p>
  <a id="file-again" class="text-link" hidden></a><p id="numbers-saved"></p><p data-save-result="recordings"></p><a href="#connections" class="text-link">Choose local folders in Connections &amp; models</a></div>
  <p>Generate saves missing clips in this app. Stop is active during playback, generation and waits. Resume with the same range. WAV combines saved clips with pauses. ZIP saves separate clips for transfer. Import a Bhaasa ZIP from this section to add missing clips without replacing existing ones.</p></section>
`;
}
export function sectionAudio(section){
  const rows=section.pairs.map(([item,en],i)=>`<li><span lang="${item.language}">${esc(item.ml)}</span> · ${esc(en.ml)}
    <button class="text-button" data-numbers="one" data-number="${i+1}">Listen to ${i+1}</button>
    <button class="text-button" data-numbers="one-wav" data-number="${i+1}">Download WAV</button></li>`).join('');
  return `${browserPanel(section)}<details class="panel numbers-notes" id="numbers-section" ${section.library?'open':''}><summary>Listen &amp; save recordings · ${esc(section.label)} (${section.pairs.length})</summary>
    ${section.script?'<p>English voices read the Roman guides. Synthesized sounds for isolated forms may vary.</p>':''}
    <details class="range-index"><summary>View numbered list and listen to individual entries</summary><ol>${rows}</ol></details>
    ${controls(section)}</details>`;
}
export function numbersPage(){
  return `<section id="numbers-section"><header class="page-heading"><div><p class="eyebrow">MALAYALAM + ENGLISH</p><h1>Numbers 1–100</h1><p class="description">Learn the words, compare the sounds, and listen in two voices.</p></div><button class="text-button" data-numbers="list">Download the full list (CSV)</button></header>
  ${browserPanel()}
  ${controls()}
  <details class="panel numbers-notes"><summary>Pronunciation, glosses &amp; sources</summary><p>IPA is a broad teaching approximation; Malayalam pronunciation varies by speaker and region. IAST uses Malayalam extensions: ḻ = ഴ, ṟ = റ, and ŭ = the short reduced final vowel, shown here as /ɯ/. This vowel may sound more central. Plain Roman is a pronunciation aid: doubled vowels are long; doubled consonants are held longer; “th” is a dental t, not English “thin”; “zh” approximates ഴ. Listen for the actual sounds.</p><p>Glosses show meaning: a hyphen separates parts and LINK marks a joining sound. The full linking forms (such as ഇരുപത്തിയൊന്ന്) are used consistently; shorter forms (ഇരുപത്തൊന്ന്) are also common. The irregular teens are shown as whole words. Synthetic voices and transcriptions need Malayalam speaker review.</p><p><a href="https://morph.smc.org.in/cardinals.html" target="_blank" rel="noopener">SMC: Malayalam number formation</a> · <a href="https://docs.cloud.google.com/text-to-speech/docs/gemini-tts" target="_blank" rel="noopener">Google: Gemini voices</a> · <a href="./docs/NUMBERS.md" target="_blank" rel="noopener">Numbers &amp; gateway setup guide</a></p></details>
  <div class="numbers-list">${numbers.map(n=>`<article class="panel number-card" id="number-${n.value}" aria-labelledby="number-heading-${n.value}"><header><h2 id="number-heading-${n.value}">${n.digits}<span lang="ml">${n.malayalamDigits}</span></h2><p lang="en">${n.english}</p></header><p class="number-malayalam" lang="ml">${n.ml}</p><dl><dt>IPA</dt><dd class="number-ipa">${n.ipa}</dd><dt>IAST</dt><dd>${n.iast}</dd><dt>Plain Roman</dt><dd>${n.roman}</dd><dt>IAST gloss</dt><dd>${n.gloss.map(g=>g.iast).join('-')}<br><small>${n.gloss.map(g=>g.meaning).join('-')}</small></dd><dt>Roman gloss</dt><dd>${n.gloss.map(g=>g.roman).join('-')}<br><small>${n.gloss.map(g=>g.meaning).join('-')}</small></dd></dl><div class="numbers-actions"><button class="button secondary" data-numbers="one" data-number="${n.value}">Listen to ${n.value}</button><button class="text-button" data-numbers="one-wav" data-number="${n.value}">Download WAV</button></div></article>`).join('')}</div></section>`;
}
export function setupNumbers({audio,notify},section){
  const config=course(section),{plan,KEY,key,limit,lang,name}=config;
  const targets=section&&Object.fromEntries(section.pairs.flat().map(t=>[t.id,t]));
  const root=document.querySelector('#numbers-section'),form=root.querySelector('form'),status=root.querySelector('#numbers-status'),library=new NumbersAudio(targets);
  library.courseClips=config.recordings;
  // The number course always teaches Malayalam + English, including from the French UI.
  const connection=(section||audio.language==='ml')?audio:new AudioLibrary(notify,'ml');
  let settings=loadSettings(config),controller=null,alive=true,loading;
  const panel=document.querySelector('.entry-browser'),jump=panel.querySelector('#entry-jump'),rows=entries(section);
  const entryStatus=panel.querySelector('#entry-status');
  const link=root.querySelector('#file-again');
  let current=settings.from,stoppable=false,transport=null,pendingMove=null;
  const hold=panel.querySelector('#hold');
  if(hold)hold.onclick=()=>{
    if(!transport)return;
    transport.paused=!transport.paused;
    if(transport.paused)transport.player?.pause();
    else transport.player?.resume();
    hold.textContent=transport.paused?'Resume':'Pause';
  };
  function showEntry(value){
    current=Math.max(1,Math.min(limit,value));
    jump.value=String(current);
    const row=rows[current-1];
    panel.querySelector('#entry-preview').innerHTML=`<small>${current} of ${limit}</small>
      <h2 lang="${lang}">${esc(row.ml)}</h2>
      <strong>${esc(row.english)}</strong>
      <p>${esc([row.roman!==row.english?row.roman:'',row.ipa,row.title,row.body,row.note].filter(Boolean).join(' · '))}</p>
      ${section?.key==='numbers'?'<a href="#numbers">Numbers course</a>':section?`<a class="text-link" href="#item/${esc(row.id)}">Explore entry</a>`:`<a class="text-link" href="#number-${current}" data-browse="details">View number card</a>`}`;
    if(section?.library){
      const slots=plan(current,current,{...settings,voices:'all'});
      const available=library.saved(slots,connection.active,settings);
      const bar=document.createElement('div');
      bar.className='numbers-actions';
      slots.forEach(step=>{
        const button=document.createElement('button');
        const ready=available.some(s=>s.gender===step.gender&&s.target.id===step.target.id);
        button.className='button secondary';
        button.textContent=(ready?'▶ ':'')+(step.target.language===lang?name:'English')+' '+step.gender+(ready?'':' · missing');
        button.disabled=!ready||!!controller;
        button.onclick=()=>operate('one',current,true,step);
        bar.append(button);
      });
      panel.querySelector('#entry-preview').append(bar);
    }
    for(const button of panel.querySelectorAll('button[data-browse]')){
      const action=button.dataset.browse;
      button.disabled=action==='stop'?!stoppable:(!!controller&&!(transport&&['First','Previous','Next','Last'].includes(action)))||(['First','Previous'].includes(action)&&current===1)||(['Next','Last'].includes(action)&&current===limit);
    }
    jump.disabled=!!controller&&!transport;
    if(hold){
      hold.disabled=!transport;
      if(!transport)hold.textContent='Pause';
      for(const el of panel.querySelectorAll('#speed,#repeats'))el.disabled=!!controller;
    }
  }
  showEntry(current);
  const say=text=>{
    if(!alive)return;
    status.textContent=text;
    entryStatus.textContent=text;
    entryStatus.hidden=false;
  };
  function reveal(){
    if(section)root.open=true;
    root.querySelector('.numbers-actions').scrollIntoView({block:'center'});
  }
  function clearDownload(){
    if(link.hasAttribute('href'))URL.revokeObjectURL(link.href);
    link.removeAttribute('href');link.hidden=true;
  }
  async function fallback(blob,filename){
    if(nativeBridge())return exportFile(blob,filename);
    clearDownload();
    link.href=URL.createObjectURL(blob);
    link.download=filename;
    link.textContent='Save again · '+filename;
    link.hidden=false;
    link.click();
  }
  const read=()=>{
    if(!form.checkValidity())form.querySelector('details').open=true;
    if(!form.reportValidity())throw Error('Check the range and pause values.');
    const value=Object.fromEntries(new FormData(form));for(const key of ['from','to','requestGap','voicePause','languagePause','numberPause'])value[key]=Number(value[key]);
    const next=numberSettings({...value,male:'Charon',female:'Kore'},limit);plan(next.from,next.to,next);return next;
  };
  const base=()=>connection.active;
  const count=()=>{
    if(!alive)return;
    if(section?.library)showEntry(current);
    const all=plan(1,limit,settings),selected=plan(settings.from,settings.to,settings);
    const matching=library.saved(all,base(),settings).length;
    const available=library.saved(selected,base(),settings).length;
    root.querySelector('#numbers-saved').textContent=`Range: ${available} of ${selected.length} clips available. Full list: ${matching} of ${all.length} saved for these voices.`;
    const p=base();root.querySelector('#numbers-connection').textContent=p.kind==='service'?`Speech connection: ${p.provider} · ${p.model}`:'Choose a Gemini speech connection, or select installed device voices.';
  };
  const save=()=>{
    settings=read();const at=new Date();localStorage.setItem(KEY,JSON.stringify({...settings,savedAt:at.toISOString()}));
    root.querySelector('#numbers-settings-status').textContent=`Saved on this device · ${at.toLocaleString()}`;count();
  };
  const toggle=()=>{root.querySelector('.numbers-device').hidden=settings.source!=='device';root.querySelector('.numbers-service').hidden=settings.source!=='service';};
  const refreshVoices=async()=>{
    const voices=await deviceVoices();if(!alive)return;
    for(const select of root.querySelectorAll('[data-device-language]')){
      const previous=select.value||settings[select.name]||'';select.replaceChildren(new Option('Choose a voice',''));
      for(const voice of voices.filter(v=>v.lang.toLowerCase().replace('_','-').split('-')[0]===select.dataset.deviceLanguage))select.add(new Option(`${voice.name} · ${voice.lang}`,voice.voiceURI||voice.name));
      select.value=previous;
    }
  };
  const stop=()=>{controller?.abort();globalThis.speechSynthesis?.cancel();void nativeBridge()?.stopSpeech().catch(()=>{});};
  const busy=(value,canStop=true)=>{
    stoppable=value&&canStop;
    showEntry(current);
    for(const button of root.querySelectorAll('button[data-numbers]'))button.disabled=button.dataset.numbers==='stop'?!stoppable:value;
    for(const input of form.elements)input.disabled=value;
    root.querySelector('#numbers-import').disabled=value;
    root.querySelector('#supply').disabled=value;
  };
  const picker=root.querySelector('#supply-files'),slot=root.querySelector('#slot');
  async function supply(demo){
    if(controller)return;
    const task=controller=new AbortController(),files=Array.from(picker.files).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
    let written=0;
    try{
      const from=demo?1:Number(form.elements.from.value),to=demo?limit:from+files.length-1;
      if(!demo&&!files.length)return;
      if(to>limit)throw Error('Too many files. Choose fewer files or start earlier in the list.');
      busy(true);clearDownload();say('Checking recordings…');
      await loading;checkStopped(task.signal);
      if(demo){
        const response=await fetch('./data/test-audio/'+key+'.zip',{signal:task.signal});
        if(!response.ok)throw Error('Could not load test recordings. Check your connection and try again.');
        const blob=await response.blob();checkStopped(task.signal);
        busy(true,false);
        await library.import(blob);
      }else{
        const steps=plan(from,to,{voices:'all'}).filter((_,i)=>i%4===slot.selectedIndex);
        const mapping=steps.map(({value,target},i)=>files[i].name+' → '+value+' · '+target.ml);
        if(!confirm('Save '+slot.value+' recordings? Existing supplied files for these entries and this voice will be replaced.\n'+mapping.join('\n')))return say('Import cancelled.');
        const context=new (globalThis.AudioContext||globalThis.webkitAudioContext)();
        try{
          for(const file of files){
            checkStopped(task.signal);
            if(!file.type.startsWith('audio/')||file.size>20*1024*1024)throw Error('Choose audio files up to 20 MB each. Check '+file.name);
            try{await context.decodeAudioData(await file.arrayBuffer());}
            catch{throw Error('Cannot decode '+file.name+'. Try MP3 or WAV.');}
          }
        }finally{await context.close();}
        for(const [i,{target,gender}] of steps.entries()){
          checkStopped(task.signal);
          await saveClip(target,{provider:'section-file',model:'v1',voice:gender,gender,name:'Supplied · '+slot.value},files[i]);
          written++;
        }
        await library.load();
      }
      if(!alive)return;
      busy(false);
      const fields=form.elements;
      fields.source.value=demo?'demo':'supplied';fields.voices.value='all';
      fields.from.value=from;fields.to.value=to;
      save();toggle();showEntry(from);
      say((demo?'Test recordings ready.':written+' files saved in this app.')+' Play the selected range or navigate entry by entry.');
    }catch(error){
      if(written)await library.load().catch(()=>{});
      say(written+' files saved. '+(task.signal.aborted?'Stopped.':error.message));
    }finally{
      picker.value='';controller=null;
      if(alive){busy(false);count();}
    }
  }
  picker.onchange=()=>supply(false);
  root.querySelector('#demo-load')?.addEventListener('click',()=>supply(true));
  async function operate(action,number,inline=false,single=null){
    if(controller)return;
    const task=new AbortController();controller=task;
    clearDownload();
    if(number){
      showEntry(number);
      if(!inline||action==='one-wav')reveal();
    }
    let position='';
    try{
      save();const s={...settings},from=number||s.from,to=number||s.to,selection=single?[single]:plan(from,to,s),profile={...base()};
      if(s.source==='course'&&!['play','one'].includes(action))throw Error('Course audio is playback only. Choose another source for generation or export.');
      let playlist=selection;
      busy(true);await loading;checkStopped(task.signal);
      if(single||['wav','one-wav','export'].includes(action)||['saved','supplied','demo','repository','course'].includes(s.source)&&action!=='generate'){
        playlist=library.saved(selection,profile,s);
        if(!playlist.length&&s.source==='course')throw Error('No course clips for this selection. Try another voice, entry or audio source.');
        if(!playlist.length&&s.source==='repository')throw Error('Load the approved library or select a voice and entry available in this pack.');
        if(!playlist.length&&s.source==='demo')throw Error('Load test recordings for this section first.');
        if(!playlist.length&&s.source==='supplied')throw Error('Supply recordings for these entries and voices first.');
        if(!playlist.length)throw Error('No saved clips for these entries and voices. Generate & save with Gemini or import a recordings ZIP first.');
        if(playlist.length<selection.length&&action!=='play'&&action!=='one'&&
          !confirm(`Only ${playlist.length} of ${selection.length} clips are saved. Export just those clips, skipping missing voices and entries?`)){
          say('Cancelled. Generate & save the missing clips to get the full range.');return;
        }
      }
      const describe=step=>`${step.value} · ${step.target.ml} · ${step.target.language===lang?name:'English'} · ${step.gender}`;
      const report=message=>say(position+' · '+message);
      if(action==='play'||action==='one'){
        if(single)s.source='saved';
        if(s.source==='service')numberProfile(profile,playlist[0],s);
        else if(s.source==='device')for(const code of new Set(playlist.map(step=>step.target.language))){
          if(s.voices==='male'||s.voices==='female')continue;
          if(!s[code+'Male']||!s[code+'Female']||s[code+'Male']===s[code+'Female'])throw Error(`Choose two different ${code===lang?name:'English'} device voices and assign male and female.`);
        }
        audio.stopPlayback();
        if(hold&&playlist.every(step=>step.clip)){
          transport=s.transport={speed:Number(panel.querySelector('#speed').value),paused:false};
          const repeats=Number(panel.querySelector('#repeats').value);
          if(repeats>1&&!single){
            const groups=new Map();
            for(const step of playlist){
              if(!groups.has(step.value))groups.set(step.value,[]);
              groups.get(step.value).push(step);
            }
            playlist=Array.from(groups.values()).flatMap(group=>Array.from({length:repeats},(_,i)=>
              group.map((step,j)=>i<repeats-1&&j===group.length-1?{...step,pauseAfter:s.numberPause}:step)).flat());
          }
          showEntry(current);
        }
        await runNumberSequence(playlist,{signal:task.signal,
          wait:transport?async(seconds,signal)=>{
            let ms=Math.round(seconds*1000);
            while(ms>0||transport.paused){
              const slice=ms>0?Math.min(ms,50):50;
              await pause(slice/1000,signal);
              if(!transport.paused)ms-=slice;
            }
          }:pause,onStep:(step,i,total)=>{
          if(current!==step.value)showEntry(step.value);
          position=`Playing ${i+1}/${total} · ${describe(step)}`;say(position);
        },play:async(step,signal)=>{
          await library.play(step,profile,s,signal,message=>{count();report(message);});
          say(position);
        }});
        if(transport&&playlist.length>selection.length) say(`Finished ${playlist.length} clips including repeats.`);
        else say(`Finished ${section?'entries':'numbers'} ${from}–${to}. Played ${playlist.length} of ${selection.length} clips.`);
      }else if(action==='generate'){
        if(s.source!=='service')throw Error('Choose Gemini service & saved recordings as the audio source to generate new clips.');
        for(const [index,step] of playlist.entries()){
          checkStopped(task.signal);
          if(current!==step.value)showEntry(step.value);
          position=`Saving ${index+1}/${playlist.length} · ${describe(step)}`;say(position);
          await library.generate(step,profile,s,task.signal,report);count();
        }
        checkStopped(task.signal);
        say(`Saved all ${playlist.length} recordings for ${from}–${to} in this app.`);
      }else if(action==='export'){
        say('Preparing recordings ZIP…');
        const blob=await library.export(playlist,profile,s);
        checkStopped(task.signal);
        busy(true,false);
        const result=await saveLocalFile('recordings',blob,`bhaasa-${key}-${from}-${to}.zip`,{fallback});
        say(`Recordings ZIP ready · ${playlist.length} clips. ${result}`);
      }else{
        say('Preparing WAV with voices and pauses…');
        const blob=await library.recording(playlist,profile,s,task.signal);
        checkStopped(task.signal);
        busy(true,false);
        const result=await saveLocalFile('recordings',blob,`bhaasa-${key}-${from}-${to}.wav`,{fallback});
        say(`WAV ready · ${playlist.length} clips with pauses. ${result}`);
      }
    }catch(error){say(task.signal.aborted?'Stopped. Completed recordings are saved.':(position?position+' · ':'')+error.message);}
    finally{
      transport=null;
      if(controller===task)controller=null;
      if(alive){
        busy(false);count();
        if(pendingMove!==null){
          const next=pendingMove;pendingMove=null;browse(next);
        }
      }
      if(audio===connection)await audio.refresh().catch(()=>{});}
  }
  const onClick=e=>{const button=e.target.closest('[data-numbers]');if(!button)return;const action=button.dataset.numbers;if(action==='import'){say('Choose a recordings ZIP from this section. Existing clips are kept.');root.querySelector('#numbers-import').click();return;}
    if(action==='list')void exportFile(new Blob([numbersCSV()],{type:'text/csv;charset=utf-8'}),'bhaasa-numbers-1-100.csv').catch(error=>say(error.message));else if(action==='stop')stop();else if(action==='voices')refreshVoices().catch(e=>say(e.message));else void operate(action,Number(button.dataset.number)||undefined);};
  function browse(value){
    if(transport){pendingMove=value;stop();return;}
    showEntry(value);
    if(panel.querySelector('#play-on-move').checked)void operate('one',current,true);
  }
  jump.onchange=()=>browse(Number(jump.value));
  panel.onclick=e=>{
    const action=e.target.closest('[data-browse]')?.dataset.browse;
    if(!action)return;
    e.preventDefault();
    if(action==='stop'){stop();return;}
    if(controller&&!transport)return;
    if(action==='details'){document.getElementById('number-'+current).scrollIntoView();return;}
    const move={First:1,Previous:current-1,Next:current+1,Last:limit};
    if(Object.hasOwn(move,action)){browse(move[action]);return;}
    if(action==='range'){
      form.elements.from.value=form.elements.to.value=String(current);
      form.elements.from.dispatchEvent(new Event('change',{bubbles:true}));
      if(section)root.open=true;
      form.scrollIntoView({block:'center'});return;
    }
    void operate(action==='play'?'one':action,current,true);
  };
  const onSubmit=e=>{e.preventDefault();try{save();}catch(error){root.querySelector('#numbers-settings-status').textContent=`Not saved: ${error.message}`;}};
  const onChange=e=>{
    if(e.target.id==='numbers-import'){
      const file=e.target.files[0];if(!file||controller)return;const task=new AbortController();controller=task;busy(true,false);clearDownload();say('Checking recordings ZIP…');
      loading.then(()=>library.import(file)).then(async n=>{if(audio===connection)await audio.refresh().catch(()=>{});say(`Imported ${n} recordings. Matching rejected takes can be replaced. Choose saved recordings only to play offline.`);}).catch(error=>say(error.message)).finally(()=>{controller=null;if(alive){busy(false);count();e.target.value='';}});return;
    }
    if(form.contains(e.target))try{
      const {from,to}=form.elements;
      if(Number(from.value)>Number(to.value)){
        if(e.target===from)to.value=from.value;
        if(e.target===to)from.value=to.value;
      }
      save();toggle();
      if(e.target===from||e.target===to)showEntry(Number(e.target.value));
    }catch(error){root.querySelector('#numbers-settings-status').textContent=`Not saved: ${error.message}`;}
  };
  const repo=key==='ml-phonetics'?setupRepository(root,recordingJobs(section),(clips,select)=>{
    if(!alive)return;
    if(select&&controller)throw Error('Stop playback and load again.');
    library.approved=clips;
    if(select){
      const fields=form.elements;
      fields.source.value='repository';fields.voices.value='all';
      fields.from.value=1;fields.to.value=limit;
      save();toggle();showEntry(1);
    }
    count();
  }):null;
  loading=Promise.all([library.load(),repo?.ready]).then(()=>{say(section?'Ready. Choose an entry or a range.':'Ready. Choose a number or a range.');count();}).catch(error=>{say(`Saved audio is unavailable: ${error.message}`);throw error;});
  // Handle startup failure without an unhandled rejection; actions still report it.
  loading.catch(()=>{});toggle();void refreshVoices().catch(error=>say(error.message));
  try{const at=JSON.parse(localStorage.getItem(KEY))?.savedAt;if(at&&Number.isFinite(Date.parse(at)))root.querySelector('#numbers-settings-status').textContent=`Saved on this device · ${new Date(at).toLocaleString()}`;}catch{/* No saved playback settings. */}
  root.addEventListener('click',onClick);root.addEventListener('change',onChange);form.addEventListener('submit',onSubmit);
  globalThis.speechSynthesis?.addEventListener('voiceschanged',refreshVoices);
  const visibility=()=>{if(document.hidden)stop();};document.addEventListener('visibilitychange',visibility);
  async function useSupplied(){
    await library.load();
    if(!alive)return;
    const fields=form.elements;
    fields.source.value='supplied';fields.voices.value='all';
    fields.from.value=1;fields.to.value=limit;
    save();toggle();showEntry(1);say('Supplied recordings ready for offline playback.');
  }
  async function refresh(){
    await library.load();
    if(alive)count();
    if(audio===connection)await audio.refresh();
  }
  async function regenerate(row){
    if(controller)throw Error('Stop the current playback or generation first.');
    const step=plan(row.order,row.order,{...settings,voices:'all'}).find(s=>s.target.id===row.id&&s.gender===row.gender);
    const profile={...base()},p=numberProfile(profile,step,settings);
    if(p.provider!=='gemini'||clipKey(step.target,p)!==row.clip.key)throw Error('Connect the original Gemini model in Connections & models or use the standalone generator.');
    const key='bhaasa.review.retryAfter';
    const next=Math.max(Number(localStorage.getItem(key))||0,library.retryAt||0,(library.lastRequest||0)+65000);
    if(next>Date.now())throw Error('Wait until '+new Date(next).toLocaleTimeString()+' before another request.');
    const task=controller=new AbortController();
    busy(true);
    try{
      library.lastRequest=Date.now();
      localStorage.setItem(key,String(library.lastRequest+65000));
      await library.request(step,profile,settings,task.signal,row);
    }catch(e){
      if(e.status===429){
        library.retryAt=Date.now()+Math.max(65000,e.delay||0);
        localStorage.setItem(key,String(library.retryAt));
        throw Error('HTTP 429. Original kept. Retry after '+new Date(library.retryAt).toLocaleString());
      }
      throw e;
    }finally{controller=null;if(alive)busy(false);}
  }
  return {pause:stop,useSupplied,refresh,regenerate,cleanup(){alive=false;repo?.cleanup();clearDownload();stop();root.removeEventListener('click',onClick);root.removeEventListener('change',onChange);form.removeEventListener('submit',onSubmit);document.removeEventListener('visibilitychange',visibility);globalThis.speechSynthesis?.removeEventListener('voiceschanged',refreshVoices);}};
}
