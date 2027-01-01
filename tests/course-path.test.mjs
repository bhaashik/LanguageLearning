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

import {nextPath} from '../guided.js';
test('automatic reviews space misses, avoid upcoming cards and always resume',()=>{
  const steps=courseSteps([{id:'lesson',items:['a','b','c','d','e'].map(id=>({id}))}]);
  const p={...emptyProgress(),recent:['a','b','c'],items:{a:{due:10},b:{due:0},c:{due:0},d:{due:0},e:{due:15}}};
  for(const count of [0,1])assert.equal(nextPath(steps,2,{...p,path:{count}},20).id,'d');
  p.path={count:2};
  assert.equal(nextPath(steps,2,p,9).id,'d');
  assert.equal(nextPath(steps,2,{...p,path:{manual:true,count:2}},20).id,'d');
  p.path=nextPath(steps,2,p,20);
  assert.equal(p.path.id,'a');
  assert.equal(p.path.resume.id,'d');
  assert.equal(nextPath(steps,0,p,20).id,'d');
  assert.equal(nextPath(steps,4,{...p,path:{}},20),null);
});
