import {supplementalId} from './learning.js';
import {unpackZip} from './zip.js';
import {getCatalog as builtin,LANGUAGES} from './builtin-catalog.js';

// A local integration candidate. No public download until distribution clearance.
// Each new release must be independently reviewed and pinned by the learner.
export const pins=[{
  version:'1.0.0',
  index:'b8ce6d13d443f525bf497c0ae158ebd7d75aaa9b31c0a11103d4797b7f945602'
}];

function check(valid,reason){
  if(!valid)throw Error('Course package rejected. '+reason);
}
export async function digest(bytes){
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
const parse=bytes=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
export async function readIndex(bytes,trusted=pins){
  check(bytes.byteLength<=1024*1024,'Index too large.');
  const hash=await digest(bytes);
  const pin=trusted.find(p=>p.index===hash);
  check(pin,'Unrecognized index. Use an index pinned by this app.');
  const index=parse(bytes);
  check(index.format==='bhaasa-course-index'&&index.schemaVersion===1&&index.requires.courseReader===1&&
    index.version===pin.version&&index.sourceLanguage==='en','Unsupported index.');
  const [core,...more]=index.packages.filter(p=>p.id==='bhaasa-core');
  check(core&&!more.length&&core.kind==='core'&&core.version===index.version&&
    core.name==='bhaasa-core-v'+index.version+'.zip'&&core.dependencies.length===0,'Invalid core descriptor.');
  return {index,core};
}

function sameIds(before,after){
  return before.length===after.length&&before.every((row,i)=>row.id===after[i]?.id);
}
export function adapt(lang,course){
  const old=builtin(lang);
  const allItems=course.items.filter(i=>i.kind!=='number');
  // Session state and skill groups rely on the legacy order as well as IDs.
  const additions=allItems.slice(old.allItems.length),sets=course.lessons.slice(old.lessons.length);
  check(sameIds(old.allItems,allItems.slice(0,old.allItems.length))&&
    sameIds(old.lessons,course.lessons.slice(0,old.lessons.length))&&
    sameIds(old.units,course.units)&&sameIds(old.soundTopics,course.topics),'Incompatible course IDs.');
  check(new Set(allItems.map(i=>i.id)).size===allItems.length&&
    new Set(course.lessons.map(l=>l.id)).size===course.lessons.length,'Duplicate course ID.');
  check(old.allItems.every((i,n)=>['ml','meaning','kind','section'].every(k=>i[k]===allItems[n][k]))&&
    old.lessons.every((l,n)=>sameIds(l.items,course.lessons[n].items.map(id=>({id})))),
    'Changed legacy vocabulary or lesson.');
  check(additions.every(i=>supplementalId(i.id,lang,'vocab')&&i.language===lang&&i.kind==='word'&&
    i.section==='words'&&[i.ml,i.meaning,i.roman].every(v=>typeof v==='string'&&v.trim()))&&
    sets.every(l=>supplementalId(l.id,lang,'set')&&typeof l.title==='string'&&l.title.trim()&&
      Array.isArray(l.items)&&l.items.length&&new Set(l.items).size===l.items.length)&&
    additions.every(i=>sets.some(l=>l.items.includes(i.id))),'Invalid vocabulary addition.');
  const byId=Object.fromEntries(allItems.map(i=>[i.id,i]));
  function resolve(id){
    check(Object.hasOwn(byId,id),'Missing course reference.');
    return byId[id];
  }
  const next={...old,allItems,byId,soundTopics:course.topics,
    lessons:course.lessons.map(l=>({...l,items:l.items.map(resolve)})),
    units:course.units.map(u=>({...u,items:u.items.map(i=>resolve(i.id))}))};
  // Preserve the app's specialist indexes (vowels, writing, construction items etc.).
  for(const [key,group] of Object.entries(old)){
    if(key!=="allItems"&&Array.isArray(group)&&group.length&&group.every(i=>i?.id&&old.byId[i.id]===i))
      next[key]=group.map(i=>resolve(i.id));
  }
  if(additions.length)next.words=[...next.words,...additions];
  return next;
}

export async function readCore({index:bytes,zip,practice=[],audio=[]},trusted=pins){
  const {index,core}=await readIndex(bytes,trusted);
  check(zip.size===core.bytes&&zip.size<=120*1024*1024,'Incorrect core size.');
  check(await digest(await zip.arrayBuffer())===core.sha256,'Invalid core checksum.');
  const files=await unpackZip(zip);
  const manifest=parse(files.get('manifest.json'));
  check(manifest.format==='bhaasa-course-pack'&&manifest.schemaVersion===1&&manifest.requires.courseReader===1&&
    manifest.id===core.id&&manifest.kind==='core'&&manifest.version===index.version&&
    manifest.fingerprint===index.fingerprint&&manifest.contentVersion===index.contentVersion&&
    manifest.dependencies.length===0,'Incompatible core manifest.');
  const payload=new Map();
  for(const {name,bytes,sha256} of manifest.files){
    const value=files.get(name);
    check(name!=='manifest.json'&&!payload.has(name)&&value?.length===bytes&&await digest(value)===sha256,
      'Invalid payload '+name);
    payload.set(name,parse(value));
  }
  check(payload.size+1===files.size,'Unexpected files.');
  const numbers=payload.get('numbers.json'),tracing=payload.get('tracing-guides.json');
  const sections=payload.get('sections.json'),plans={},courses={};
  check(numbers?.length===100&&numbers.every((n,i)=>n.value===i+1)&&tracing&&sections,'Incomplete course resources.');
  for(const [lang,info] of Object.entries(LANGUAGES)){
    check(manifest.courses.some(c=>c.id==='bhaasa-'+lang&&c.locale===info.locale),'Unsupported language.');
    const course=payload.get('courses/'+lang+'.json');
    courses[lang]=adapt(lang,course);
    for(const section of Object.keys(sections)){
      if(section==='numbers'&&lang==='fr')continue;
      const id=lang+'-'+section,plan=payload.get('plans/'+id+'.json');
      check(plan?.entries.length&&plan.clips.length===4*plan.entries.length,'Missing recording plan.');
      if(section==='words'){
        const original=builtin(lang);
        // Appending new words before existing phrases would repurpose saved WAV paths.
        const ordered=[...original.words,...original.phrases,...courses[lang].words.slice(original.words.length)];
        check(sameIds(ordered,plan.entries),'Changed word recording order.');
        const tracks=new Set();
        for(const clip of plan.clips){
          const entry=plan.entries[clip.order-1],english=clip.language==='en-US';
          const voice=(english?'en':lang)+'-'+clip.gender;
          const path=voice+'/'+String(clip.order).padStart(3,'0')+'.wav';
          check(entry&&['male','female'].includes(clip.gender)&&
            clip.language===(english?'en-US':info.locale)&&clip.voice===voice&&
            clip.id===(english?'translation-'+lang+'-'+entry.id:entry.id)&&
            clip.text===(english?entry.english:entry.text)&&clip.file===path&&!tracks.has(path),
            'Invalid word recording position.');
          tracks.add(path);
        }
      }
      for(const [i,e] of plan.entries.entries()){
        const item=courses[lang].byId[e.id];
        check(e.order===i+1&&(section==='numbers'?e.id==='number-ml-'+(i+1)&&numbers[i]?.ml===e.text:
          item&&item.ml===e.text&&item.meaning===e.english),'Incompatible recording target.');
      }
      plans[id]=plan;
    }
  }
  const reviewed={};
  for(const blob of practice){
    const meta=index.packages.find(p=>p.name===blob.name&&p.kind==='practice');
    const lang=meta?.courses?.[0]?.id?.slice(7);
    check(['ml','fr'].includes(lang)&&!reviewed[lang]&&meta.id==='bhaasa-'+lang+'-practice'&&
      meta.name===meta.id+'-v'+index.version+'.zip'&&blob.size===meta.bytes&&blob.size<=120*1024*1024&&
      await digest(await blob.arrayBuffer())===meta.sha256,'Unexpected or corrupt practice ZIP.');
    reviewed[lang]=await readPractice(blob,meta,index,core,lang,payload.get('courses/'+lang+'.json').items);
  }
  const recordings={};
  for(const blob of audio){
    const meta=index.packages.find(p=>p.name===blob.name&&p.kind==='audio');
    const key=meta?.collection;
    check(Object.hasOwn(plans,key)&&!Object.hasOwn(recordings,key)&&meta.id==='bhaasa-'+key+'-audio'&&
      meta.name===meta.id+'-v'+index.version+'.zip'&&blob.size===meta.bytes&&blob.size<=120*1024*1024&&
      await digest(await blob.arrayBuffer())===meta.sha256,'Unexpected or corrupt audio ZIP.');
    const lang=key.split('-')[0];
    const items=payload.get('courses/'+lang+'.json').items;
    recordings[key]=await readAudio(blob,meta,index,core,lang,plans[key],items);
  }
  return {version:index.version,courses,numbers,tracing,sections,plans,reviewed,recordings};
}

async function supplement(blob,meta,index,core,lang,kind,review){
  const files=await unpackZip(blob),m=parse(files.get('manifest.json'));
  check(m.format==='bhaasa-course-pack'&&m.schemaVersion===1&&m.requires.courseReader===1&&
    m.id===meta.id&&m.kind===kind&&m.version===index.version&&m.sourceLanguage==='en'&&
    m.fingerprint===index.fingerprint&&m.contentVersion===index.contentVersion,'Incompatible supplement manifest.');
  for(const entry of [m,meta]){
    const [dep]=entry.dependencies;
    check(entry.review===review&&entry.courses.length===1&&entry.courses[0].id==='bhaasa-'+lang&&
      entry.dependencies.length===1&&dep.id===core.id&&dep.version===core.version&&dep.sha256===core.sha256,
      'Supplement requires a matching core and review.');
  }
  return {files,m};
}

async function readPractice(blob,meta,index,core,lang,items){
  const {files,m}=await supplement(blob,meta,index,core,lang,'practice','reviewed');
  const batches=[],seen=new Set();
  let count=0;
  for(const {name,bytes,sha256} of m.files){
    const match=/^(ml|fr)\/([a-z-]+)\/([1-9]\d*)\.json$/.exec(name);
    const data=files.get(name);
    check(match&&match[1]===lang&&!seen.has(name)&&data?.length===bytes&&await digest(data)===sha256,
      'Invalid practice batch.');
    seen.add(name);
    const [, ,section,n]=match,start=(Number(n)-1)*8;
    const expected=items.filter(i=>i.section===section||section==='words'&&i.section==='phrases').slice(start,start+8);
    const cards=parse(data);
    check(expected.length&&Array.isArray(cards)&&cards.length===expected.length,'Incomplete practice batch.');
    for(const [i,c] of cards.entries()){
      const valid=v=>typeof v==='string'&&v.trim().length>0;
      check(c.id===expected[i].id&&c.target===expected[i].ml&&c.answer===c.target&&
        [c.question,c.hint,c.english].every(valid)&&Array.isArray(c.choices)&&c.choices.length===4&&
        c.choices.every(valid)&&new Set(c.choices.map(v=>v.trim().normalize())).size===4&&
        c.choices.includes(c.answer),'Invalid practice question.');
    }
    batches.push({section,n,cards});
    count+=cards.length;
  }
  check(count&&files.size===seen.size+1&&[m,meta].every(p=>p.counts.cards===count&&p.counts.batches===seen.size),
    'Practice inventory mismatch.');
  return batches;
}

async function readAudio(blob,meta,index,core,lang,plan,items){
  const {files,m}=await supplement(blob,meta,index,core,lang,'audio','approved');
  const ids=new Map(items.map(item=>[item.id,item]));
  const inventory=new Set(['manifest.json']);
  for(const {name,bytes,sha256} of m.files){
    const data=files.get(name);
    check(!inventory.has(name)&&data?.length===bytes&&await digest(data)===sha256,'Invalid audio payload.');
    inventory.add(name);
  }
  const {format,approval,clips}=parse(files.get('audio.json'));
  check(m.collection===meta.collection&&format==='bhaasa-audio-v1'&&approval===meta.collection+'-v1'&&
    Array.isArray(clips)&&clips.length&&m.counts.clips===clips.length&&meta.counts.clips===clips.length&&
    inventory.size===files.size&&files.size===clips.length+2,'Invalid audio inventory.');
  const slots=new Map(plan.clips.map(c=>[c.file,c]));
  return clips.map(c=>{
    const slot=slots.get(c.path);
    check(slot&&slots.delete(c.path)&&files.has(c.path),'Unknown or duplicate recording.');
    const item=ids.get(plan.entries[slot.order-1].id);
    const language=slot.language.split('-')[0];
    const scope=language==='en'&&item.kind!=='number'?'translation':item.kind;
    const voice=c.provider==='studio'?slot.voice:c.provider==='section-file'?slot.gender:
      slot.gender==='male'?'Charon':'Kore';
    check(c.itemId===slot.id&&c.text===slot.text&&c.gender===slot.gender&&c.language===language&&
      c.section===item.section&&c.scope===scope&&c.voice===voice&&c.mime==='audio/wav'&&
      ['studio','section-file','gemini','firebase'].includes(c.provider)&&typeof c.model==='string'&&
      c.model.length&&c.model.length<=150,'Mismatched recording slot.');
    const data=files.get(c.path),view=new DataView(data.buffer,data.byteOffset,data.length);
    const tag=i=>view.getUint32(i);
    const u32=i=>view.getUint32(i,true),u16=i=>view.getUint16(i,true);
    check(data.length>44&&data.length<=20*1024*1024&&tag(0)===0x52494646&&tag(8)===0x57415645&&
      tag(12)===0x666d7420&&tag(36)===0x64617461&&u32(4)===data.length-8&&u32(40)===data.length-44&&
      u32(16)===16&&u16(20)===1&&[1,2].includes(u16(22))&&[8,16,24,32].includes(u16(34))&&
      u32(24)>0&&u32(24)<=192000&&u16(32)===u16(22)*u16(34)/8&&u32(28)===u32(24)*u16(32)&&
      u32(40)%u16(32)===0,'Invalid PCM recording.');
    return {...c,blob:new Blob([data],{type:c.mime})};
  });
}
