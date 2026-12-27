import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {jobs} from '../scripts/audio-pilot.mjs';
import {runQueue,connection} from '../scripts/audio-queue.mjs';
import {unpackZip} from '../zip.js';
import {pcmToWav} from '../gateway/openai-realtime.mjs';

const pcm=Buffer.alloc(9600,1);
const audio=()=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{inlineData:{data:pcm.toString('base64'),mimeType:'audio/L16;codec=pcm;rate=24000'}}]}}]});
async function setup(t){
  const dir=await mkdtemp(join(tmpdir(),'bhaasa-queue-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  let clock=Date.now();
  const calls=[],options={dir,jobs,command:'generate',env:{GEMINI_API_KEY:'fixture-key'},now:()=>clock,log:()=>{},
    wait:async ms=>{clock+=ms;},fetcher:async(url,req)=>{calls.push({time:clock,url,req});return audio();}};
  return {calls,dir,options,run:overrides=>runQueue({...options,...overrides}),
    state:async()=>JSON.parse(await readFile(join(dir,'state.json'))),
    zip:async()=>unpackZip(new Blob([await readFile(join(dir,'ml-phonetics.zip'))]))};
}
test('52 jobs, rolling daily caps, complete ZIP, no re-generation after restart',async t=>{
  const {calls,run,state,zip}=await setup(t);
  assert.equal(await run(),8);
  assert.equal(await run({command:'resume'}),8);
  assert.equal(await run({watch:true}),52);
  assert.equal(await run(),52);
  assert.equal(calls.length,52);
  assert.equal(new Set(jobs.map(j=>j.file)).size,52);
  for(const [i,c] of calls.entries()){
    if(i)assert.ok(c.time-calls[i-1].time>=65000);
    if(i>=8)assert.ok(c.time-calls[i-8].time>=86400000);
    assert.equal(JSON.parse(c.req.body).contents[0].parts[0].text,jobs[i].prompt);
    assert.equal(c.req.headers['x-goog-api-key'],'fixture-key');
    assert.ok(!c.url.includes('fixture-key'));
  }
  assert.ok(!JSON.stringify(await state()).includes('fixture-key'));
  const files=await zip();
  const manifest=JSON.parse(new TextDecoder().decode(files.get('manifest.json')));
  assert.equal(manifest.format,'bhaasa-audio-v1');
  assert.equal(manifest.clips.length,52);
  for(const [i,c] of manifest.clips.entries()){
    assert.equal(c.itemId,jobs[i].id);
    assert.equal(c.voice,jobs[i].voiceName);
    assert.deepEqual(Buffer.from(files.get(c.path)),pcmToWav(pcm));
  }
});
test('timeout then 429 at pot preserves first two clips and retry delay across restarts',async t=>{
  const {run,state,options,zip}=await setup(t);
  assert.equal(await run({limit:2}),2);
  const times=[];
  const fetcher=async(url,r)=>{
    times.push(options.now());
    assert.match(JSON.parse(r.body).contents[0].parts[0].text,/\npot$/);
    if(times.length===1)throw new DOMException('Timeout','TimeoutError');
    if(times.length===2)return Response.json({error:{details:[{retryDelay:'201s'}]}},{status:429,headers:{'retry-after':'170'}});
    return audio();
  };
  assert.equal(await run({fetcher,limit:2}),2);
  assert.equal((await zip()).size,3);
  assert.equal(await run({fetcher,command:'resume',limit:1}),3);
  assert.ok(times[1]-times[0]>=65000&&times[2]-times[1]>=201000);
  assert.equal((await state()).errors.length,2);
});
test('daily quota and repeated 429 responses stop without tight retries',async t=>{
  const {run,state,options}=await setup(t);
  const fetcher=async()=>Response.json({error:{message:'RequestsPerDay'}},{status:429});
  assert.equal(await run({fetcher}),0);
  assert.equal((await state()).attempts.length,1);
  await options.wait(86400000);
  const quota={fetcher:async()=>new Response('',{status:429})};
  await run({...quota,limit:1});
  assert.equal(await run(quota),0);
  assert.equal((await state()).attempts.length,2);
  assert.equal((await state()).next-options.now(),3600000);
});
test('gateway uses its own token only, rejects damaged output, stops on 401',async t=>{
  const {run,dir}=await setup(t);
  const env={BHAASA_GATEWAY_URL:'https://gateway.example',BHAASA_GATEWAY_TOKEN:'t'.repeat(40),GEMINI_API_KEY:'other'};
  assert.throws(()=>connection({BHAASA_TTS_API_KEY:'unrelated'},'model'));
  assert.equal(await run({env,limit:1,fetcher:async(url,req)=>{
    assert.equal(url,'https://gateway.example/api/speech');
    assert.equal(req.headers['X-Bhaasa-Gateway-Token'],env.BHAASA_GATEWAY_TOKEN);
    assert.ok(!req.headers['x-goog-api-key']);
    assert.equal(JSON.parse(req.body).input,'കുടം');
    return new Response(pcmToWav(pcm));
  }}),1);
  await assert.rejects(run({env,fetcher:async()=>new Response('',{status:401})}),/Stopped/);
  await writeFile(join(dir,jobs[0].file),'broken');
  await assert.rejects(run({command:'verify'}),/Invalid/);
});

test('single rejected clip respects quota, retains old take until success and rejects stale instructions',async t=>{
  const {dir,run,state,zip,options}=await setup(t);
  await run({limit:2});
  const j=jobs[1],original=await state(),sha256=original.completed[j.file];
  const rejection={format:'bhaasa-rejection-v1',status:'rejected',file:j.file,id:j.id,voice:j.voiceName,model:original.model,sha256};
  let calls=0;
  const fetcher=async(url,req)=>{
    calls++;
    assert.equal(JSON.parse(req.body).generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName,j.voiceName);
    if(calls===1)return new Response('',{status:429,headers:{'Retry-After':'120'}});
    const response=await audio(),body=await response.json();
    body.candidates[0].content.parts[0].inlineData.data=Buffer.alloc(9600,4).toString('base64');
    return Response.json(body);
  };
  await run({rejection,fetcher,daily:2});
  assert.equal(calls,0);
  await run({rejection,fetcher,limit:1});
  assert.equal((await state()).completed[j.file],sha256);
  assert.equal((await state()).next-options.now(),120000);
  await run({rejection,fetcher});
  assert.equal(calls,2);
  const updated=await state();
  assert.equal(Object.keys(updated.completed).length,2);
  assert.equal(updated.completed[jobs[0].file],original.completed[jobs[0].file]);
  assert.notEqual(updated.completed[j.file],sha256);
  assert.deepEqual(await readFile(join(dir,'rejected',sha256,j.file)),pcmToWav(pcm));
  const manifest=JSON.parse(new TextDecoder().decode((await zip()).get('manifest.json')));
  assert.equal(manifest.clips.find(c=>c.path===j.file).replaces,sha256);
  await assert.rejects(run({rejection,fetcher}),/does not match/);
  assert.equal(calls,2);
});

test('Malayalam-only resume preserves the plan, quota and deferred English clips',async t=>{
  const {run,state}=await setup(t);
  assert.equal(await run({limit:2}),2);
  assert.equal(await run({command:'resume',malayalamOnly:true,daily:4}),4);
  const before=await state();
  assert.deepEqual(Object.keys(before.completed),jobs.filter(j=>j.languageCode==='ml').slice(0,4).map(j=>j.file));
  assert.equal(await run({command:'resume',limit:1}),5);
  assert.ok((await state()).completed['en-male/001.wav']);
});
