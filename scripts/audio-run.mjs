import {readFile} from 'node:fs/promises';
import {parseArgs} from 'node:util';
import {resolve} from 'node:path';
import {jobs} from './audio-pilot.mjs';
import {runQueue} from './audio-queue.mjs';

const stop=new AbortController();
process.once('SIGINT',()=>stop.abort());
process.once('SIGTERM',()=>stop.abort());
try{
  const {values:v,positionals:[command='status',...extra]}=parseArgs({allowPositionals:true,options:{
    out:{type:'string',default:'recordings/ml-phonetics'},model:{type:'string'},
    daily:{type:'string',default:'8'},gap:{type:'string',default:'65'},timeout:{type:'string',default:'120'},
    rejected:{type:'string'},limit:{type:'string'},watch:{type:'boolean'},'malayalam-only':{type:'boolean'}
  }});
  if(extra.length)throw Error('Use status, generate, resume or verify. Set credentials through the environment only.');
  const dir=resolve(v.out);
  console.log('Malayalam Sounds · '+dir);
  const rejection=v.rejected?JSON.parse(await readFile(v.rejected,'utf8')):undefined;
  if(v.rejected!==undefined&&rejection?.format!=='bhaasa-rejection-v1')throw Error('Choose a rejection request JSON.');
  if(rejection&&!['generate','resume'].includes(command))throw Error('Use resume --rejected with a rejection request.');
  const n=await runQueue({dir,jobs,command,rejection,signal:stop.signal,model:v.model,watch:v.watch,malayalamOnly:v['malayalam-only'],
    daily:Number(v.daily),gap:Number(v.gap),timeout:Number(v.timeout),limit:v.limit===undefined?Infinity:Number(v.limit)});
  if(n)console.log('Import recordings ZIP → ml-phonetics.zip → Saved recordings only.');
  const incomplete=rejection?JSON.parse(await readFile(resolve(dir,'state.json'),'utf8')).completed[rejection.file]===rejection.sha256:n<jobs.length;
  if(incomplete&&['resume','generate'].includes(command))process.exitCode=2;
}catch(e){
  console.error(stop.signal.aborted?'Stopped. Resume with the same output folder.':e.message);
  process.exitCode=1;
}
