import test from 'node:test';
import assert from 'node:assert/strict';
import {courseSteps,bookmark,stepIndex} from '../guided.js';
import {validateProgress,emptyProgress} from '../learning.js';
import {mergeProgress} from '../merge.js';

for(const lang of ['ml','fr'])test(lang+' course bookmark survives rollback, merge and repeated lesson items',()=>{
  const shared={id:'old'},added={id:lang+'-vocab-extra'};
  const steps=courseSteps([{id:'first',items:[shared]},{id:lang+'-set-extra',items:[shared,added]}]);
  const path=bookmark(steps[1],true,steps[2]);
  const progress={...emptyProgress(lang),guide:{id:'old',reveal:false},path};
  const clean=validateProgress(progress,new Set(['old']),new Set(['first']),lang);
  assert.deepEqual(clean.path,path);
  assert.deepEqual(clean.guide,progress.guide);
  assert.equal(stepIndex(steps,clean.path),1);
  assert.equal(stepIndex(steps,clean.path.resume),2);
  assert.deepEqual(mergeProgress(emptyProgress(lang),clean).path,path);
  assert.equal(stepIndex(steps.slice(0,1),path),-1);
});
