import {mkdir,readFile,writeFile,rename,unlink,open} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {geminiWav} from './speech.mjs';
import {packZip} from '../zip.js';

const day=86400000;
const hash=data=>createHash('sha256').update(data).digest('hex');
const json=data=>JSON.stringify(data,null,2)+'\n';
async function read(path){
  try{return await readFile(path);}catch(e){if(e.code!=='ENOENT')throw e;}
}
async function put(path,data){
  await mkdir(dirname(path),{recursive:true});
  await writeFile(path+'.part',data);
  await rename(path+'.part',path);
}
export function retryDelay(response,body,now){
  const value=response.headers.get('retry-after');
  const header=value&&/^\d+(\.\d+)?$/.test(value)?Number(value)*1000:Date.parse(value)-now;
  const delays=(body?.error?.details||[]).map(d=>parseFloat(d.retryDelay)*1000).filter(Number.isFinite);
  return Math.ceil(Math.max(0,header||0,...delays));
}
function valid(w){
  return w?.length>4844&&w.length<=20*1024*1024&&w.length%2===0&&w.toString('ascii',0,4)==='RIFF'
    &&w.readUInt32LE(4)===w.length-8&&w.toString('ascii',8,16)==='WAVEfmt '&&w.readUInt32LE(16)===16
    &&w.readUInt16LE(20)===1&&w.readUInt16LE(22)===1&&w.readUInt32LE(24)===24000&&w.readUInt16LE(34)===16
    &&w.toString('ascii',36,40)==='data'&&w.readUInt32LE(40)===w.length-44&&w.subarray(44).some(v=>v!==0);
}
export function connection(env,model){
  const gateway=env.BHAASA_GATEWAY_URL?.trim();
  if(gateway){
    const url=new URL(gateway);
    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||/\/api\//.test(url.pathname))
      throw Error('Use the HTTPS gateway base URL without an API path, query or credentials.');
    const token=env.BHAASA_GATEWAY_TOKEN;
    if(!/^[A-Za-z0-9_-]{32,256}$/.test(token||''))throw Error('Set BHAASA_GATEWAY_TOKEN for your gateway.');
    return {url:gateway.replace(/\/$/,'')+'/api/speech',headers:{'X-Bhaasa-Gateway-Token':token},gateway:true};
  }
  const key=env.GEMINI_API_KEY||env.BHAASA_GEMINI_API_KEY;
  if(!key)throw Error('Set GEMINI_API_KEY or BHAASA_GATEWAY_URL and BHAASA_GATEWAY_TOKEN. No requests sent.');
  return {url:'https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',headers:{'x-goog-api-key':key}};
}
async function request(job,config,model,fetcher,timeout,signal,now){
  const timer=AbortSignal.timeout(timeout);
  const body=config.gateway?{provider:'gemini',model,voice:job.voiceName,language:job.language,input:job.spoken,response_format:'wav'}:
    {contents:[{parts:[{text:job.prompt}]}],generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:job.voiceName}}}}};
  try{
    const response=await fetcher(config.url,{method:'POST',headers:{...config.headers,'Content-Type':'application/json'},
      redirect:'error',body:JSON.stringify(body),signal:AbortSignal.any([timer,signal])});
    if(!response.ok){
      const detail=await response.json().catch(()=>null);
      const daily=response.status===429&&/per.?day|daily|requestsperday/i.test(JSON.stringify(detail));
      return {reason:'HTTP '+response.status,retry:[408,429,500,502,503,504].includes(response.status),
        delay:retryDelay(response,detail,now()),daily};
    }
    const wav=config.gateway?Buffer.from(await response.arrayBuffer()):geminiWav(await response.json());
    if(!valid(wav))return {reason:'Invalid or silent WAV'};
    return {wav};
  }catch(e){
    if(signal.aborted)throw signal.reason;
    if(timer.aborted||e.name==='TimeoutError')return {reason:'Timeout',retry:true};
    if(e instanceof TypeError||e.name==='AbortError')return {reason:'Network error',retry:true};
    return {reason:'Incomplete or unsupported Gemini audio'};
  }
}
async function lock(dir){
  const path=join(dir,'queue.lock');
  for(let attempt=0;attempt<2;attempt++){
    try{
      const file=await open(path,'wx');
      try{await file.writeFile(String(process.pid));}finally{await file.close();}
      return ()=>unlink(path);
    }catch(e){
      if(e.code!=='EEXIST')throw e;
      const pid=Number(await read(path));
      if(pid>0)try{process.kill(pid,0);}catch(err){if(err.code==='ESRCH'&&!attempt){await unlink(path);continue;}}
      throw Error('Queue locked. Check whether another worker is running.');
    }
  }
}

export async function runQueue({dir,jobs,rejection,model='gemini-2.5-flash-preview-tts',env=process.env,command='status',
  daily=8,gap=65,timeout=120,limit=Infinity,malayalamOnly=false,watch=false,now=Date.now,wait=sleep,fetcher=fetch,
  signal=new AbortController().signal,log=console.log}){
  if(!['status','generate','resume','verify'].includes(command))throw Error('Unknown command');
  if(![daily,gap,timeout].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=86400)||timeout<5||
     !(limit===Infinity||Number.isSafeInteger(limit)&&limit>0))throw Error('Check daily, gap, timeout and limit values.');
  await mkdir(dir,{recursive:true});
  const release=await lock(dir);
  try{
    const path=join(dir,'state.json'),raw=await read(path);
    const signature=hash(json({model,jobs}));
    const state=raw?JSON.parse(raw):{signature,model,attempts:[],completed:{},next:0,errors:[]};
    if(state.signature!==signature)throw Error('Model or plan changed. Use the original settings or a separate output directory.');
    const save=()=>put(path,json(state));
    // Complete an interrupted replacement only if the new WAV actually landed.
    if(state.replacing){
      const {file,previous,next}=state.replacing;
      if(!jobs.some(j=>j.file===file))throw Error('Invalid replacement state.');
      const wav=await read(join(dir,file));
      if(wav&&hash(wav)===next){
        state.completed[file]=next;
        (state.replaces??={})[file]=previous;
      }
      delete state.replacing;
      await save();
    }
    const entries=[],clips=[],pending=[];
    function include(j,wav){
      entries.push({name:j.file,data:wav});
      clips.push({path:j.file,replaces:state.replaces?.[j.file],itemId:j.id,text:j.text,language:j.languageCode,section:j.section,scope:j.scope,
        provider:'gemini',model,voice:j.voiceName,gender:j.gender,profileName:'Gemini · '+j.voiceName,origin:'generated',mime:'audio/wav'});
    }
    async function bundle(){
      if(!clips.length)return;
      const manifest=Buffer.from(json({format:'bhaasa-audio-v1',clips}));
      const zip=packZip([{name:'manifest.json',data:manifest},...entries]);
      if(zip.size>100*1024*1024)throw Error('ZIP exceeds 100 MB. WAV files are safe.');
      await put(join(dir,'ml-phonetics.zip'),new Uint8Array(await zip.arrayBuffer()));
    }
    for(const job of jobs){
      const wav=await read(join(dir,job.file)),digest=state.completed[job.file];
      if(wav&&valid(wav)&&(!digest||digest===hash(wav))){
        state.completed[job.file]=hash(wav);include(job,wav);
      }else{
        if(wav)throw Error('Invalid or changed clip '+job.file+'. Move it aside before resuming.');
        delete state.completed[job.file];if(state.replaces)delete state.replaces[job.file];pending.push(job);
      }
    }
    await put(join(dir,'plan.json'),json(jobs));await save();await bundle();
    if(!clips.length&&raw)await unlink(join(dir,'ml-phonetics.zip')).catch(e=>{if(e.code!=='ENOENT')throw e;});
    const count=()=>clips.length+'/'+jobs.length;
    log(count()+' saved · '+state.attempts.filter(t=>t>now()-day).length+'/'+daily+' attempts in the last 24 hours.');
    if(state.next>now())log('Earliest retry '+new Date(state.next).toISOString());
    if(rejection){
      const selected=jobs.find(j=>j.file===rejection.file&&j.id===rejection.id&&j.voiceName===rejection.voice);
      if(!selected||rejection.format!=='bhaasa-rejection-v1'||rejection.status!=='rejected'||rejection.model!==model||
        !state.completed[selected.file]||state.completed[selected.file]!==rejection.sha256)
        throw Error('This rejection does not match the current recording. Check the folder, model and file version.');
      pending.splice(0,pending.length,selected);
      log('Regenerating only '+selected.file+' · '+selected.spoken+' · '+selected.voiceName);
    }
    if(!pending.length||command==='status'||command==='verify')return clips.length;
    const config=connection(env,model);
    let attempts=0;
    for(const job of pending){
      if(malayalamOnly&&job.languageCode!=="ml")continue;
      let failures=state.failedFile===job.file?state.consecutive||0:0;
      for(;;){
        signal.throwIfAborted();
        if(attempts>=limit){log('Run limit reached. Resume later.');return clips.length;}
        state.attempts=state.attempts.filter(t=>t>now()-day);
        const reset=state.attempts.length>=daily?state.attempts.at(-daily)+day:0;
        const earliest=Math.max(reset,state.next,(state.attempts.at(-1)??-Infinity)+gap*1000);
        const delay=earliest-now();
        if(delay>0){
          log('Next attempt no earlier than '+new Date(earliest).toISOString());
          if(!watch&&(reset||delay>600000)){log('Paused. Resume later or use --watch.');return clips.length;}
          await wait(Math.min(delay,600000),undefined,{signal});continue;
        }
        log(count()+' · '+job.file+' · '+job.spoken);
        state.attempts.push(now());state.next=now()+gap*1000;attempts++;
        await save();
        const result=await request(job,config,model,fetcher,timeout*1000,signal,now);
        if(result.wav){
          if(rejection){
            const previous=state.completed[job.file],next=hash(result.wav);
            if(previous===next)throw Error('Gemini returned the identical recording. The rejected take is unchanged.');
            const index=entries.findIndex(e=>e.name===job.file);
            await put(join(dir,'rejected',previous,job.file),entries[index].data);
            state.replacing={file:job.file,previous,next};
            await save();
            entries.splice(index,1);clips.splice(index,1);
          }
          await put(join(dir,job.file),result.wav);
          if(rejection){
            (state.replaces??={})[job.file]=state.replacing.previous;
            delete state.replacing;
          }
          state.failedFile=null;state.consecutive=0;
          state.completed[job.file]=hash(result.wav);include(job,result.wav);
          await save();await bundle();log(count()+' saved');break;
        }
        failures++;
        const cooldown=Math.max(result.delay||0,result.daily?day:0,result.retry?65000*2**(failures-1):0);
        state.next=Math.max(state.next,now()+cooldown);
        state.failedFile=job.file;
        state.consecutive=result.retry?failures%3:0;
        if(result.retry&&failures>=3)state.next=Math.max(state.next,now()+3600000);
        state.errors.push({at:now(),file:job.file,reason:result.reason,retryAt:state.next});
        await save();log(job.file+' · '+result.reason+' · retry after '+new Date(state.next).toISOString());
        if(!result.retry)throw Error('Stopped. Check access, model, gateway language support or audio response before resuming.');
        if(failures>=3){
          if(!watch){log('Paused after three failures. Resume after '+new Date(state.next).toISOString());return clips.length;}
          failures=0;
        }
      }
    }
    return clips.length;
  }finally{await release();}
}
