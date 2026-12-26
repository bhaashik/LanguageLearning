import test from 'node:test';
import assert from 'node:assert/strict';
import {githubPack} from '../audio-repository.js';
import {approvedPack,readApproved,repository} from '../approved-pack.js';
import {jobs} from '../scripts/audio-pilot.mjs';
import {exportAudio} from '../audio-store.js';
const job=jobs[0];
const clip={itemId:job.id,language:job.languageCode,section:job.section,scope:job.scope,voice:job.voiceName,gender:job.gender,
  provider:'gemini',model:'example',text:job.text,mime:'audio/wav',blob:new Blob(['fixture']),review:{status:'approved',note:'private remark'}};
test('approved packs exclude notes, reject queue exports, duplicates, stale and rejected clips',async()=>{
  const pack=await approvedPack([clip],jobs);
  const [c]=await readApproved(pack,jobs);
  assert.equal(c.itemId,clip.itemId);
  assert.ok(!(await pack.text()).includes('private remark'));
  await assert.rejects(readApproved(await exportAudio([clip]),jobs));
  for(const items of [[clip,clip],[{...clip,text:'changed'}],[{...clip,review:{status:'rejected'}}]])
    await assert.rejects(approvedPack(items,jobs));
});
test('GitHub access uses only fixed API endpoints, no redirects and private repositories',async()=>{
  const token='github_pat_example';
  let requests=0;
  const api=async(url,options)=>{
    requests++;
    assert.equal(url,'https://api.github.com/repos/'+repository);
    assert.equal(options.cache,'no-store');
    assert.equal(options.redirect,'error');
    assert.equal(options.credentials,'omit');
    assert.equal(options.headers.Authorization,'Bearer '+token);
    return Response.json({private:false,full_name:repository});
  };
  await assert.rejects(githubPack('invalid',undefined,api));
  await assert.rejects(githubPack(token,undefined,api),/private/);
  assert.equal(requests,1);
  await assert.rejects(githubPack(token,undefined,async()=>new Response('',{status:401})),/expired/);
});

test('publisher sends only the approved snapshot, never to a public or Pages-enabled repo',async t=>{
  if(process.platform==='win32')return t.skip('Unix gh test double');
  const {mkdtemp,writeFile,rm,readFile}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const {spawnSync}=await import('node:child_process');
  const dir=await mkdtemp(join(tmpdir(),'bhaasa-library-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const path=join(dir,'pack.zip');
  const result=join(dir,'uploaded');
  await writeFile(path,new Uint8Array(await (await approvedPack([clip],jobs)).arrayBuffer()));
  await writeFile(join(dir,'gh'),`#!/usr/bin/env node
const fs=require('node:fs'), path=process.argv[5];
if(path==='repos/bhaashik/BhaasaAudio')console.log(JSON.stringify({private:process.env.MODE!=='public',has_pages:process.env.MODE==='pages',full_name:'bhaashik/BhaasaAudio',default_branch:'main'}));
else if(path==='repos/bhaashik/BhaasaAudio/contents/ml-phonetics-approved.zip'){
  if(process.argv.includes('PUT'))fs.writeFileSync(process.env.RESULT,Buffer.from(JSON.parse(fs.readFileSync(0,'utf8')).content,'base64'));
  else if(fs.existsSync(process.env.RESULT))console.log(JSON.stringify({size:fs.statSync(process.env.RESULT).size}));
  else {console.error('HTTP 404');process.exit(1);}
}else process.exit(1);`,{mode:0o755});
  const run=MODE=>spawnSync(process.execPath,['scripts/audio-repository.mjs','publish',path],{
    env:{...process.env,PATH:dir+':'+process.env.PATH,MODE,RESULT:result},encoding:'utf8',input:'PUBLISH\n'});
  for(const mode of ['public','pages']){
    assert.equal(run(mode).status,1);
    await assert.rejects(readFile(result),{code:'ENOENT'});
  }
  const success=run('private');
  assert.equal(success.status,0,success.stderr);
  assert.deepEqual(await readFile(result),await readFile(path));
});
