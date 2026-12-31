import {prepareBundle} from './course-build.mjs';
import {mkdir,copyFile,cp,rm,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
// Verify before touching the last working build.
const bundle=process.argv[2]==='--course'
  ?await prepareBundle(process.argv[3]||`${root}../LanguageLearningData/course-releases/v1.0.0`,process.argv.slice(4))
  :null;
// Optional local vocabulary pilot. The ordinary Pages build never reads a list.
let pilot;
if(process.argv[2]==='--pilot'){
  const {pilotWords}=await import('../guided.js');
  const {getCatalog}=await import('../builtin-catalog.js');
  const input=JSON.parse(await readFile(process.argv[3],'utf8'));
  const selected={};
  for(const lang of ['ml','fr'])
    selected[lang]=pilotWords(lang,getCatalog(lang).allItems.filter(i=>i.kind==='word'),{[lang]:input[lang]||[]}).map(w=>w.id);
  pilot=JSON.stringify(selected);
}

const files=['guided.js','builtin-catalog.js','course-state.js','course-ui-pack.js','course-reader.js','course-bundle.js','approved-pack.js','audio-repository.js','recording-review.js','studio.js','split.js','recording-plan.js','locations.js','merge.js','backup.js','numbers.js','numbers-audio.js','numbers-ui.js','connection-discovery.js','settings-status.js','ocr-models.js','firebase-client.js','firebase-settings-ui.js','gateway.js','connections-ui.js','feedback-config.js','feedback.js','feedback-transport.js','feedback-page.js','catalog.js','course-content.js','courses-ml.js','courses-fr.js','french.js','repetition.js','speech-learning.js','course-ui.js','asr.js','speaking-ui.js','index.html','platform.js','styles.css','app.js','content.js','learning.js','linguistics.js','phonetics.js','sounds.js','audio.js','audio-store.js','audio-ui.js','speech-presets.js','ocr-settings.js','tracing.js','tracing-pad.js','zip.js','sw.js','manifest.webmanifest'];
await rm(`${root}dist`,{recursive:true,force:true});await mkdir(`${root}dist`);
for(const file of files)await copyFile(`${root}${file}`,`${root}dist/${file}`);
if(bundle){
  if(bundle.extra.length){
    const reader=await readFile(root+'course-reader.js','utf8');
    await writeFile(root+'dist/course-reader.js',reader+'\npins.push(...'+JSON.stringify(bundle.extra)+');\n');
  }
  await writeFile(`${root}dist/course-bundle.js`,bundle.source);
  const sw=await readFile(`${root}sw.js`,'utf8');
  await writeFile(`${root}dist/sw.js`,sw.replace(/(pathname}-v[0-9]+)/, '$1-'+bundle.hash));
}
await cp(`${root}vendor`,`${root}dist/vendor`,{recursive:true});
await cp(`${root}assets`,`${root}dist/assets`,{recursive:true});
await cp(`${root}data`,`${root}dist/data`,{recursive:true});
await mkdir(`${root}dist/docs`);
await copyFile(`${root}docs/AUDIO-QUEUE.md`,`${root}dist/docs/AUDIO-QUEUE.md`);
await copyFile(`${root}docs/NUMBERS.md`,`${root}dist/docs/NUMBERS.md`);
await copyFile(`${root}docs/CONTENT.md`,`${root}dist/docs/CONTENT.md`);
await copyFile(`${root}docs/COURSE-PACKS.md`,`${root}dist/docs/COURSE-PACKS.md`);
await copyFile(`${root}docs/PROVIDERS.html`,`${root}dist/docs/PROVIDERS.html`);
await copyFile(`${root}docs/FIREBASE.html`,`${root}dist/docs/FIREBASE.html`);
await copyFile(`${root}docs/MOBILE.html`,`${root}dist/docs/MOBILE.html`);
await copyFile(`${root}docs/DESKTOP.html`,`${root}dist/docs/DESKTOP.html`);
await copyFile(`${root}docs/SPEAKING.html`,`${root}dist/docs/SPEAKING.html`);
await copyFile(`${root}docs/FEEDBACK.html`,`${root}dist/docs/FEEDBACK.html`);
await copyFile(`${root}README.md`,`${root}dist/README.md`);
await copyFile(`${root}.nojekyll`,`${root}dist/.nojekyll`);
console.log('Static Bhaasa app built in dist/. Server code, credentials, tests, and source PDFs are excluded.');

if(pilot){
  const {createHash}=await import('node:crypto');
  const data=pilot;
  const guide=await readFile(root+'guided.js','utf8');
  await writeFile(root+'dist/guided.js',guide.replace('selection={}',()=> 'selection='+data));
  const hash=createHash('sha256').update(data).digest('hex');
  const sw=await readFile(root+'sw.js','utf8');
  await writeFile(root+'dist/sw.js',sw.replace(/(pathname}-v[0-9]+)/,'$1-pilot-'+hash));
}
