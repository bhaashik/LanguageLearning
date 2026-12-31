import test from 'node:test';
import assert from 'node:assert/strict';
import {adapt} from '../course-reader.js';
import {getCatalog} from '../builtin-catalog.js';
import {emptyProgress,recordAnswer,validateProgress,dueItems} from '../learning.js';
import {mergeProgress} from '../merge.js';

for(const lang of ['ml','fr'])test(lang+' append words, retain history on downgrade and restore',()=>{
  const old=getCatalog(lang);
  const word={...old.words[0],id:lang+'-vocab-example',ml:'Test',meaning:'Example'};
  const set={...old.lessons[0],id:lang+'-set-demo',items:[word.id]};
  const course={items:[...old.allItems,word],lessons:[...old.lessons.map(l=>({...l,items:l.items.map(i=>i.id)})),set],
    units:old.units,topics:old.soundTopics};
  const next=adapt(lang,course);
  assert.equal(next.words.at(-1),next.lessons.at(-1).items[0]);
  assert.equal(next.byId[word.id],word);
  const state=recordAnswer(emptyProgress(lang),word.id,true,100,'words');
  state.lessons[set.id]=1;
  const read=(p,c)=>validateProgress(JSON.parse(JSON.stringify(p)),new Set(Object.keys(c.byId)),new Set(c.lessons.map(l=>l.id)),lang);
  const rolled=read(state,old);
  assert.deepEqual(dueItems(rolled,old.allItems,Infinity),[]);
  const restored=read(mergeProgress(rolled,rolled),next);
  assert.deepEqual(restored.items,state.items);
  assert.deepEqual(restored.lessons,state.lessons);
  assert.deepEqual(dueItems(restored,next.allItems,Infinity),[word]);
  assert.throws(()=>adapt(lang,{...course,items:course.items.slice(1)}));
  assert.throws(()=>adapt(lang,{...course,items:[...course.items,word]}));
  assert.throws(()=>adapt(lang,{...course,lessons:course.lessons.slice(0,-1)}));
  assert.throws(()=>adapt(lang,{...course,items:[{...course.items[0],meaning:'modified'},...course.items.slice(1)]}));
});

import {pilotWords} from '../guided.js';
for(const lang of ['ml','fr'])test(lang+' guided order and bookmark survive validation',()=>{
  const c=getCatalog(lang),words=c.allItems.filter(i=>i.kind==='word');
  const selected=pilotWords(lang,words);
  assert.equal(selected.length,50);
  const ids=selected.map(w=>w.id);
  assert.throws(()=>pilotWords(lang,words,{[lang]:Array(50).fill(ids[0])}));
  assert.equal(pilotWords(lang,words,{[lang]:ids.slice().reverse()})[0],selected.at(-1));
  const guide={id:ids[1],resume:ids[4],reveal:true};
  const backup=JSON.stringify({...emptyProgress(lang),guide});
  const restored=validateProgress(JSON.parse(backup),new Set(ids),new Set(),lang);
  assert.deepEqual(restored.guide,guide);
  assert.deepEqual(mergeProgress(emptyProgress(lang),restored).guide,guide);
});
