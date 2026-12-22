import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeProgress,mergeRecordings} from '../merge.js';
import {emptyProgress,recordAnswer,recordTrace,recordHandwritingRecognition,validateProgress} from '../learning.js';
import {recordSpeaking} from '../speech-learning.js';
import {clipKey} from '../audio-store.js';

function practice(hit,at){
  let p=recordAnswer(emptyProgress(),'v-0',hit,at);
  p=recordSpeaking(p,'v-0',{transcript:hit?'yes':'no',matched:hit,coverage:Number(hit)},at);
  p=recordTrace(p,'v-0',{assessable:true,fit:hit?.9:.5,strokeCount:1,smoothness:.7,drawingId:String(at)},at);
  p=recordHandwritingRecognition(p,'v-0',{text:'a',matched:hit,drawingId:String(at)},at);
  p.lessons.first=hit?1:.5;
  return p;
}
test('independent practice combines once while shared counts survive a round trip',()=>{
  const a=practice(true,1000),b=practice(false,2000);
  for(const map of Object.values(b.counts)){
    const [origin]=Object.keys(map);
    map['b'.repeat(32)]=map[origin];delete map[origin];
  }
  const p=mergeProgress(a,b);
  assert.equal(p.items['v-0'].attempts,2);
  assert.equal(p.items['v-0'].correct,1);
  assert.equal(p.speaking['v-0'].attempts,2);
  assert.equal(p.speaking['v-0'].lastTranscript,'no');
  assert.equal(p.writing['v-0'].bestFit,.9);
  assert.equal(p.writing['v-0'].ocr.requests,2);
  assert.equal(p.writing['v-0'].ocr.readings.length,2);
  assert.equal(p.lessons.first,1);
  assert.deepEqual(Object.values(p.activity),[4]);
  assert.deepEqual(validateProgress(p,new Set(['v-0']),new Set(['first'])),p);
  assert.deepEqual(mergeProgress(p,b),p);
  assert.deepEqual(mergeProgress(p,a).items,p.items);
  const next=recordAnswer(p,'v-0',true,3000);
  assert.equal(mergeProgress(a,next).items['v-0'].attempts,3);
});
test('legacy success and failure counts survive without repeating common history',()=>{
  const a=practice(true,1000),b=practice(false,2000);
  delete a.counts;delete b.counts;
  assert.deepEqual(mergeProgress(a,a).items,a.items);
  assert.equal(mergeProgress(a,b).items['v-0'].attempts,2);
});
test('different recordings survive in both directions without multiplying copies',async()=>{
  const target={language:'fr',section:'words',kind:'word',id:'x'};
  const profile={provider:'human',model:'mic',voice:'my voice'};
  const clip=text=>({...profile,...target,itemId:'x',scope:'word',key:clipKey(target,profile),text:'ami',blob:new Blob([text])});
  const a=clip('aaa'),b=clip('bbb');
  const first=await mergeRecordings([a],[b]);
  assert.equal(first.conflicts,1);
  const combined=[a,...first.clips];
  assert.equal((await mergeRecordings(combined,[b])).clips.length,0);
  const reverse=await mergeRecordings([b],combined);
  assert.equal(reverse.clips.length,1);
  assert.equal(await reverse.clips[0].blob.text(),'aaa');
  assert.equal((await mergeRecordings(combined,[b,...reverse.clips])).clips.length,0);
});
