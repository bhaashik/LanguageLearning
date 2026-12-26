import {readFile} from 'node:fs/promises';
// Interactive launcher. The credential prompt has no terminal echo.
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {runQueue} from './audio-queue.mjs';
import {jobs} from './audio-pilot.mjs';
import {resolve} from 'node:path';

const dir=resolve('recordings/ml-phonetics');
const stop=new AbortController();
process.on('SIGINT',()=>stop.abort());
async function main(){
  console.log('Bhaasa | Malayalam Sounds | 13 entries, 52 clips\n'+dir);
  const ready=await runQueue({dir,jobs});
  const retry=process.argv.includes('--rejected');
  if(ready===jobs.length&&!retry)return;
  if(!process.stdin.isTTY)throw Error('Use a terminal or the command-line runner.');
  let hidden=false;
  const output=new Writable({write(chunk,encoding,done){if(!hidden)process.stdout.write(chunk);done();}});
  const rl=createInterface({input:process.stdin,output,terminal:true,historySize:0});
  const ask=async(label,secret=false)=>{
    process.stdout.write(label);
    hidden=secret;
    try{return (await rl.question('',{signal:stop.signal})).trim();}
    finally{hidden=false;if(secret)console.log();}
  };
  rl.on('SIGINT',()=>stop.abort());
  const env={};
  let daily,limit,watch,rejection;
  try{
    if(retry){
      const path=(await ask('Path to the rejected clip JSON from Review recordings: ')).replace(/^"|"$/g,'');
      rejection=JSON.parse(await readFile(path,'utf8'));
      if(rejection?.format!=='bhaasa-rejection-v1')throw Error('Choose a rejection request JSON.');
      const job=jobs.find(j=>j.file===rejection.file);
      if(!job)throw Error('Unknown recording.');
      console.log('Selected '+job.file+' · '+job.spoken+' · '+job.voiceName);
    }
    const base=await ask('Paste your Bhaasa HTTPS gateway base URL, or press Enter for a direct Gemini key: ');
    if(base){
      env.BHAASA_GATEWAY_URL=base;
      env.BHAASA_GATEWAY_TOKEN=await ask('Gateway access code (hidden): ',true);
    }else env.GEMINI_API_KEY=await ask('Gemini API key (hidden): ',true);
    console.log('Use a free-tier project. The runner cannot see billing or quota used elsewhere.');
    daily=Number(await ask('Maximum requests per rolling 24 hours, including retries [8]: ')||8);
    const choice=await ask('1 = one request, 2 = one budget window, 3 = keep running across days [1]: ');
    if(!['','1','2','3'].includes(choice))throw Error('Choose 1, 2 or 3.');
    limit=choice==='2'||choice==='3'?Infinity:1;
    watch=choice==='3';
  }finally{rl.close();}
  console.log('Leave this window open. Ctrl+C stops the worker. Restart in this folder to resume.');
  await runQueue({dir,jobs,rejection,env,daily,limit,watch,command:'resume',signal:stop.signal});
}
try{await main();}
catch(e){console.error(stop.signal.aborted?'Stopped. Restart to resume.':e.message);process.exitCode=1;}
console.log('After the first successful clip, import '+resolve(dir,'ml-phonetics.zip')+' in Bhaasa.');
