// Build synthetic reviewed sets with the real producer. Never pin them in source.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {build,verify,json} from '../../LanguageLearningData/publishing/packages.mjs';
import {tasks} from '../../LanguageLearningData/web/tasks.js';
import {packZip} from '../../LanguageLearningData/web/zip.js';
import data from '../../LanguageLearningData/docs/data.json' with {type:'json'};
import {readCore,digest} from '../course-reader.js';

const jobs=['ml','fr'].map(lang=>tasks(data,lang,'words',false)[0]);
const entries=jobs.map(({key,batch})=>({name:key,data:json(batch.map(({id,ml,meaning})=>({
  id,target:ml,answer:ml,english:meaning,question:'Recall <test> '+meaning,
  choices:[ml,'x','y','z'],hint:'Example hint'
})))}));
const work=packZip([...entries,{name:'work.json',data:json({source:'en',revision:data.revision,
  files:entries.map(({name})=>({name,reviewed:true}))})}]);
import {slots} from '../../LanguageLearningData/web/collections.js';
import {approvedPack} from '../../LanguageLearningData/web/approved-pack.js';
const wav=Buffer.from('UklGRigAAABXQVZFZm10IBAAAAABAAEAwF0AAIC7AAACABAAZGF0YQQAAAAAAAAA','base64');
const inputs=[];
for(const key of Object.keys(data.plans)){
  const group=slots(data,key);
  const clips=group.filter(j=>j.order===1).map(j=>({
    itemId:j.id,text:j.text,section:j.section,language:j.languageCode,gender:j.gender,
    scope:j.scope,provider:'studio',voice:j.voice,model:'manual',mime:'audio/wav',
    blob:new Blob([wav]),review:{status:'approved'}
  }));
  inputs.push(await approvedPack(clips,group));
}
const version='1.0.1',bundle=await build(version,[work,...inputs]);
await verify(bundle);
const index=bundle.get('index.json'),pin={version,index:await digest(index)};
const [,core,...packs]=[...bundle].map(([name,bytes])=>new File([bytes],name));
const source={index,zip:core,practice:packs.slice(0,2),audio:packs.slice(2)};
await assert.rejects(readCore(source),/Unrecognized/);
const {reviewed,recordings}=await readCore(source,[pin]);
for(const key of Object.keys(data.plans)){
  assert.equal(recordings[key].length,4);
  for(const clip of recordings[key])assert.deepEqual(Buffer.from(await clip.blob.arrayBuffer()),wav);
}
for(const audio of [[packs[2],packs[2]],[new File(['bad'],packs[2].name)],[core]])
  await assert.rejects(readCore({...source,audio},[pin]),/audio ZIP/);
for(const {batch,key} of jobs)
  assert.deepEqual(reviewed[key.split('/')[0]][0].cards.map(c=>c.id),batch.map(c=>c.id));
for(const practice of [[packs[0],packs[0]],[new File(['bad'],packs[1].name)],[core]])
  await assert.rejects(readCore({...source,practice},[pin]),/practice ZIP/);
if(process.argv[2]){
  for(const [name,bytes] of bundle)await writeFile(process.argv[2]+'/'+name,bytes,{flag:'wx'});
  await writeFile(process.argv[2]+'/pin.json',json(pin),{flag:'wx'});
}
console.log('Reviewed practice packs passed for both languages.');
