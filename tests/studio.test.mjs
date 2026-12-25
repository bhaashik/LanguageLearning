import {test} from 'node:test';
import assert from 'node:assert/strict';
import {detect,validate} from '../split.js';
import {collection,recordingFiles,sections} from '../recording-plan.js';
import {getCatalog} from '../catalog.js';

test('leading and trailing silence, short internal break, exact minimum gap and padding',()=>{
  const samples=new Float32Array(3000).fill(.001);
  samples.fill(.3,100,300);samples.fill(-.2,400,500);samples.fill(.1,1700,2000);
  const segments=detect(samples,1000);
  assert.deepEqual(segments,[{start:0,end:.6},{start:1.6,end:2.1}]);
  assert.equal(detect(samples,1000,{gap:1.3}).length,1);
  assert.deepEqual(detect(new Float32Array(500),1000),[]);
});
test('assignment validation checks duration, count, overlaps and duplicate targets',()=>{
  const parts=[{start:0,end:1,entry:1},{start:2,end:3,entry:0}];
  validate(parts,3,2);
  assert.throws(()=>validate(parts,3,3));
  assert.throws(()=>validate(parts,2,2));
  for(const wrong of [{entry:1},{start:.8},{start:NaN},{end:2}])
    assert.throws(()=>validate([parts[0],{...parts[1],...wrong}],3,2));
});
test('recording scripts and requests follow catalog order and target identifiers',()=>{
  for(const lang of ['ml','fr'])for(const section in sections){
    const group=collection(getCatalog(lang),lang,section),files=recordingFiles(group);
    const {entries,clips}=JSON.parse(files['manifest.json']);
    assert.equal(clips.length,entries.length*4);
    assert.equal(files['requests.jsonl'].trim().split('\n').length,clips.length);
    for(const c of clips){
      const t=group.pairs[c.order-1][Number(c.language==='en-US')];
      assert.equal(c.id,t.id);
      assert.equal(files[c.voice+'/script.txt'].split('\n')[c.order-1],c.spoken);
    }
    if(group.key==='ml-phonetics'){
      assert.equal(entries.length,13);
      assert.equal(entries[0].text,'കുടം');
      assert.equal(entries[0].english,'pot');
    }
  }
});
