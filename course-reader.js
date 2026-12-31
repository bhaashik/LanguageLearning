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
function adapt(lang,course){
  const old=builtin(lang);
  const allItems=course.items.filter(i=>i.kind!=='number');
  // Session state and skill groups rely on the legacy order as well as IDs.
  check(sameIds(old.allItems,allItems)&&sameIds(old.lessons,course.lessons)&&
    sameIds(old.units,course.units)&&sameIds(old.soundTopics,course.topics),'Incompatible course IDs.');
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
    if(Array.isArray(group)&&group.length&&group.every(i=>i?.id&&old.byId[i.id]===i))
      next[key]=group.map(i=>resolve(i.id));
  }
  return next;
}

export async function readCore({index:bytes,zip},trusted=pins){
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
      for(const [i,e] of plan.entries.entries()){
        const item=courses[lang].byId[e.id];
        check(e.order===i+1&&(section==='numbers'?e.id==='number-ml-'+(i+1)&&numbers[i]?.ml===e.text:
          item&&item.ml===e.text&&item.meaning===e.english),'Incompatible recording target.');
      }
      plans[id]=plan;
    }
  }
  return {version:index.version,courses,numbers,tracing,sections,plans};
}
