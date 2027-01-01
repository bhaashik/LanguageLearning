import {clipKey} from './audio-store.js';

// Grow-only counts per source and outcome. Unattributed practice from older
// versions is the remainder between the displayed total and tracked counts.
let source;
function sourceId(){
  if(!source){
    const key='bhaasa.practice.source';
    try{source=globalThis.localStorage?.getItem(key);}catch{}
    if(!/^[a-f0-9]{32}$/.test(source)){
      source=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
      try{globalThis.localStorage?.setItem(key,source);}catch{}
    }
  }
  return source;
}

export function practiceCounts(progress,...events){
  const id=sourceId(),counts={...progress.counts};
  for(const event of events){
    const previous=counts[event]||{};
    counts[event]={...previous,[id]:(previous[id]||0)+1};
  }
  return counts;
}

function totals(p){
  const result={};
  for(const [id,r] of Object.entries(p.items)){
    result['hit:'+id]=r.correct;
    result['miss:'+id]=r.attempts-r.correct;
  }
  for(const [id,r] of Object.entries(p.speaking)){
    result['match:'+id]=r.matches;
    result['retry:'+id]=r.attempts-r.matches;
  }
  for(const [id,r] of Object.entries(p.writing)){
    result['trace:'+id]=r.attempts;
    result['read:'+id]=r.ocr.correct;
    result['wrong:'+id]=r.ocr.judged-r.ocr.correct;
    result['unclear:'+id]=r.ocr.requests-r.ocr.judged;
  }
  for(const [day,n] of Object.entries(p.activity))result['day:'+day]=n;
  return result;
}
const sum=counts=>Object.values(counts||{}).reduce((a,b)=>a+b,0);
export function validateCounts(progress,counts){
  if(!counts)return;
  const limits=totals(progress);
  for(const [event,values] of Object.entries(counts)){
    if(!Object.hasOwn(limits,event)||!values||typeof values!=='object'||
      Object.entries(values).some(([id,n])=>!/^[a-f0-9]{32}$/.test(id)||!Number.isSafeInteger(n)||n<1)||
      sum(values)>limits[event])throw Error('Invalid practice counts in backup.');
  }
  progress.counts=counts;
}
function maxima(left,right){
  const result={...left};
  for(const [key,n] of Object.entries(right))result[key]=Math.max(result[key]||0,n);
  return result;
}
function schedule(a,b){
  return b.stage>a.stage||b.stage===a.stage&&b.due>a.due?b:a;
}
function union(left,right,combine){
  const result={...left};
  for(const [id,value] of Object.entries(right))result[id]=left[id]?combine(left[id],value,id):value;
  return result;
}
export function mergeProgress(a,b){
  if(a.language!==b.language)throw Error('Cannot mix different courses.');
  const left=totals(a),right=totals(b),counts=union(a.counts||{},b.counts||{},maxima);
  function total(event){
    const oldA=(left[event]||0)-sum(a.counts?.[event]);
    const oldB=(right[event]||0)-sum(b.counts?.[event]);
    const n=Math.max(oldA,oldB)+sum(counts[event]);
    if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid merged count.');
    return n;
  }
  const items=union(a.items,b.items,(x,y,id)=>{
    const correct=total('hit:'+id);
    return {...schedule(x,y),correct,attempts:correct+total('miss:'+id)};
  });
  const speaking=union(a.speaking,b.speaking,(x,y,id)=>{
    const matches=total('match:'+id),{stage,due}=schedule(x,y);
    return {...(x.lastAt>=y.lastAt?x:y),stage,due,matches,attempts:matches+total('retry:'+id)};
  });
  const writing=union(a.writing,b.writing,(x,y,id)=>{
    const correct=total('read:'+id),judged=correct+total('wrong:'+id);
    const readings=new Map();
    for(const r of [...y.ocr.readings,...x.ocr.readings])readings.set(JSON.stringify([r.drawingId,r.recognitionKey]),r);
    const draft=x.draft.length?x:y;
    return {...draft,customGuide:x.customGuide||y.customGuide,last:draft.last||x.last||y.last,
      attempts:total('trace:'+id),bestFit:Math.max(x.bestFit,y.bestFit),
      ocr:{...(draft.ocr.requests?draft.ocr:x.ocr.requests?x.ocr:y.ocr),correct,judged,
        requests:judged+total('unclear:'+id),readings:[...readings.values()].slice(-20)}};
  });
  const activity=union(a.activity,b.activity,(_,__,day)=>total('day:'+day));
  return {...a,...(!a.checkpoint&&b.checkpoint?{checkpoint:b.checkpoint}:{}),...(!a.path&&b.path?{path:b.path}:{}),...(!a.guide&&b.guide?{guide:b.guide}:{}),counts,items,speaking,writing,activity,lessons:maxima(a.lessons,b.lessons),
    recent:[...b.recent.filter(id=>!a.recent.includes(id)),...a.recent].slice(-8)};
}

function identity(c,voice){
  return clipKey({language:c.language,section:c.section,kind:c.scope,id:c.itemId},{...c,voice});
}
async function digest(blob){
  const bytes=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function mergeRecordings(local,incoming,report=()=>{}){
  const groups=new Map(),keys=new Set(),clips=[],hashes=new Map();
  const groupKey=c=>identity(c,c.originalVoice||c.voice);
  function remember(c){
    const key=groupKey(c);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(c);
    keys.add(c.key);
  }
  async function hash(c){
    if(!hashes.has(c.blob))hashes.set(c.blob,await digest(c.blob));
    return hashes.get(c.blob);
  }
  local.forEach(remember);
  let conflicts=0;
  for(const [i,c] of incoming.entries()){
    report(`Comparing recording ${i+1} of ${incoming.length}…`);
    const group=groups.get(groupKey(c))||[];
    let duplicate=false;
    for(const other of group){
      if(other.text===c.text&&other.blob.size===c.blob.size&&await hash(other)===await hash(c)){
        duplicate=true;break;
      }
    }
    if(duplicate)continue;
    let next=c;
    if(keys.has(c.key)){
      const originalVoice=c.originalVoice||c.voice;
      let n=2;
      do{
        const voice=originalVoice.slice(0,210)+' · merged '+n++;
        next={...c,originalVoice,voice,key:identity(c,voice)};
      }while(keys.has(next.key));
      conflicts++;
    }
    remember(next);
    clips.push(next);
  }
  return {clips,conflicts,duplicates:incoming.length-clips.length};
}
