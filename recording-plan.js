import {activeCourse} from './course-state.js';
import {sectionPairs,numberPairs} from './numbers.js';
import {packZip} from './zip.js';

export const sections=activeCourse?.sections??{phonetics:'Sounds of the language',script:'Writing system',words:'Words and phrases',grammar:'Grammar',constructions:'Useful constructions',numbers:'Numbers 1–100'};
export function collection(c,lang,section){
  const items={
    phonetics:c.soundTopics.flatMap(t=>t.examples.map(text=>c.allItems.find(i=>i.kind==='word'&&i.ml===text))),
    script:c.scriptItems,words:[...c.words,...c.phrases],grammar:c.grammarItems,constructions:c.constructionItems
  };
  const plan=activeCourse?.plans[lang+'-'+section];
  if(plan&&section!=='numbers')items[section]=plan.entries.map(entry=>c.byId[entry.id]);
  const numbers=section==='numbers';
  return {key:numbers?'numbers':lang+'-'+section,name:numbers||lang==='ml'?'Malayalam':'French',
    pairs:numbers?numberPairs:sectionPairs(items[section]),label:sections[section],script:section==='script',library:true};
}
const locales={ml:'ml-IN',fr:'fr-FR',en:'en-US'};
const languages={ml:'Malayalam',fr:'French',en:'English'};
const style={phonetics:'Preserve phonemic contrasts, length and articulation.',script:'Pronounce the isolated form once.',numbers:'Read the cardinal number naturally.',words:'Use natural word stress and phrasing.',grammar:'Use clear sentence intonation.',constructions:'Use conversational intonation.'};
const csv=rows=>'\uFEFF'+rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
export function recordingFiles({key,pairs}){
  const files={},section=key.split('-').pop();
  const entries=pairs.map(([t,en],i)=>({order:i+1,id:t.id,language:locales[t.language],text:t.ml,roman:t.roman,english:en.ml,translationId:en.id}));
  const clips=[];
  for(const col of [0,1])for(const gender of ['male','female']){
    const lang=pairs[0][col].language,voice=lang+'-'+gender;
    const lines=pairs.map((pair,i)=>{
      const t=pair[col],order=i+1;
      const spoken=lang==='en'?t.ml.replace(/\s*\([^)]*\)/g,'').split(' / ')[0].trim()||t.ml:t.ml;
      const prompt='Speak only the following text once in natural '+languages[lang]+' with a '+gender+' voice at a moderately slow teaching pace. '+(col?'Read the translation clearly.':style[section])+' No introductions or numbering.\n'+spoken;
      clips.push({order,id:t.id,voice,language:locales[lang],gender,text:t.ml,spoken,prompt,file:voice+'/'+String(order).padStart(3,'0')+'.wav'});
      return spoken;
    });
    files[voice+'/script.txt']=lines.join('\n')+'\n';
    files[voice+'/prompts.txt']=clips.filter(c=>c.voice===voice).map(c=>c.file+'\n'+c.prompt).join('\n\n');
  }
  files['manifest.json']=JSON.stringify({format:'bhaasa-recording-plan-v1',key,entries,clips},null,2);
  files['manifest.csv']=csv([Object.keys(entries[0]),...entries.map(Object.values)]);
  files['review.csv']=csv([['order','id','voice','display','spoken','file','status','notes'],...clips.map(c=>[c.order,c.id,c.voice,c.text,c.spoken,c.file,'pending',''])]);
  files['requests.jsonl']=clips.map(c=>JSON.stringify({key:c.voice+'-'+c.id,language:c.language,file:c.file,prompt:c.prompt})).join('\n')+'\n';
  files['README.txt']='Record one script per voice in order. Leave two seconds of silence between lines. Do not speak numbers or filenames unless in the script. Check English glosses before recording. For alternatives the first gloss is suggested. requests.jsonl is a provider-independent work list. No requests have been submitted.';
  return files;
}
export function planZip(files){
  return packZip(Object.entries(files).map(([name,text])=>({name,data:new TextEncoder().encode(text)})));
}

export function recordingJobs(group){
  const {clips}=JSON.parse(recordingFiles(group)['manifest.json']);
  return clips.sort((a,b)=>a.order-b.order).map(c=>{
    const t=group.pairs[c.order-1][Number(c.language==='en-US')];
    return {...c,section:t.section,scope:t.kind,languageCode:t.language,voiceName:c.gender==='male'?'Charon':'Kore'};
  });
}
