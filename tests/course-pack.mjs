// Run with npm run test:course after building the pinned Studio snapshot.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {readCore,readIndex,digest} from '../course-reader.js';
import {getCatalog} from '../builtin-catalog.js';
import {numbers} from '../numbers.js';
import {collection,recordingJobs} from '../recording-plan.js';

const dir=process.argv[2]||'../LanguageLearningData/course-releases/v1.0.0';
const index=await readFile(join(dir,'index.json'));
const {index:descriptor,core}=await readIndex(index);
const bytes=await readFile(join(dir,core.name));
const zip=new Blob([bytes]);
const course=await readCore({index,zip});
for(const lang of ['ml','fr']){
  const source=getCatalog(lang),loaded=course.courses[lang];
  assert.deepEqual(JSON.parse(JSON.stringify(loaded)),JSON.parse(JSON.stringify(source)));
  for(const lesson of loaded.lessons)for(const item of lesson.items)assert.equal(item,loaded.byId[item.id]);
  for(const unit of loaded.units)for(const item of unit.items)assert.equal(item,loaded.byId[item.id]);
}
assert.deepEqual(course.numbers,numbers);
assert.deepEqual(course.tracing,JSON.parse(await readFile('data/tracing-guides.json')));
for(const [id,plan] of Object.entries(course.plans)){
  const [lang,section]=id.split('-');
  const jobs=recordingJobs(collection(getCatalog(lang),lang,section));
  assert.deepEqual(plan.clips.map(c=>c.file).sort(),jobs.map(c=>c.file).sort());
  for(const c of plan.clips){
    const job=jobs.find(j=>j.file===c.file);
    for(const key of Object.keys(c))assert.deepEqual(c[key],job[key]);
  }
}
await assert.rejects(readIndex(Buffer.from('{}')),/Unrecognized/);
await assert.rejects(readCore({index,zip:zip.slice(1)}),/size/);
bytes[200]^=1;
await assert.rejects(readCore({index,zip:new Blob([bytes])}),/checksum/);
const incompatible=Buffer.from(JSON.stringify({...descriptor,schemaVersion:2}));
await assert.rejects(readIndex(incompatible,[{version:descriptor.version,index:await digest(incompatible)}]),/Unsupported/);
console.log('Pinned core parity, stable learner IDs, recordings, tracing and invalid package checks passed.');
