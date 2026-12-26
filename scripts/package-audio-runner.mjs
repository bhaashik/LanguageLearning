import {reviewPage} from './review-page.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {packZip} from '../zip.js';
import {jobs} from './audio-pilot.mjs';
import pkg from '../package.json' with {type:'json'};
const entries=[];
for(const name of ['docs/BhaasaAudio.md','scripts/audio-repository.mjs','scripts/review-page.mjs','scripts/audio-review.mjs','approved-pack.js','recording-review.js','audio-store.js','platform.js','scripts/audio-run.mjs','scripts/audio-start.mjs','scripts/audio-queue.mjs','scripts/speech.mjs',
  'scripts/origins.mjs','gateway/openai-realtime.mjs','speech-presets.js','zip.js']){
  entries.push({name,data:await readFile(new URL('../'+name,import.meta.url))});
}
const add=(name,text)=>entries.push({name,data:Buffer.from(text)});
add('README.md',await readFile(new URL('../docs/AUDIO-QUEUE.md',import.meta.url)));
add('scripts/audio-pilot.mjs','export const jobs='+JSON.stringify(jobs,null,2)+';\n');
add('package.json',JSON.stringify({private:true,type:'module',scripts:Object.fromEntries(Object.entries(pkg.scripts).filter(([k])=>k.startsWith('audio:')))},null,2));
add('Review recordings.html',await reviewPage(jobs));
for(const [name,command] of [
  ['Set up private repository','scripts/audio-repository.mjs setup'],
  ['Publish approved','scripts/audio-repository.mjs publish'],
  ['Start or resume','scripts/audio-start.mjs'],
  ['Review recordings','scripts/audio-review.mjs'],
  ['Regenerate rejected','scripts/audio-start.mjs --rejected']
]){
  add(name+'.cmd',[
    '@echo off','cd /d "%~dp0"',
    'where node >nul 2>&1 || (echo Install Node.js 22 or 24 from https://nodejs.org/ first. & pause & exit /b 1)',
    'node '+command,'pause',''
  ].join('\r\n'));
}
await writeFile(process.argv[2]||'Bhaasa-audio-runner.zip',new Uint8Array(await packZip(entries).arrayBuffer()));
