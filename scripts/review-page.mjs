import {readFile} from 'node:fs/promises';

// Resolve the small browser module graph at packaging time. No server or
// external requests are needed to review a partial ZIP from the generator.
export async function reviewPage(jobs,token){
  const modules=new Map();
  for(const name of ['zip.js','platform.js','audio-store.js','approved-pack.js','recording-review.js']){
    let source=await readFile(new URL('../'+name,import.meta.url),'utf8');
    for(const [dependency,url] of modules)source=source.replaceAll("'./"+dependency+"'","'"+url+"'");
    if(source.includes("from './"))throw Error('Unbundled dependency in '+name);
    modules.set(name,'data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  }
  return `<!doctype html><html lang="en"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' data:; connect-src 'self'; media-src blob:; style-src 'unsafe-inline'">
  <title>Bhaasa · Recording review</title>
  <style>
    body{background:#f5f4ed;color:#183e39;font:17px/1.55 system-ui;margin:2rem auto;padding:0 1rem;max-width:46rem}
    details{background:white;padding:1.2rem;border-radius:1rem}
    summary{font-weight:bold;cursor:pointer}
    fieldset{padding:0;border:none;min-width:0}
    input,select,button,textarea{font:inherit;max-width:100%;box-sizing:border-box}
    select,textarea,audio{width:100%}
    button,select,textarea{border:1px solid #819f96;padding:.5rem;border-radius:.6rem;background:white;color:inherit}
    label{display:block;margin:.75rem 0}
    button{cursor:pointer;margin:.4rem 0}
    .primary{background:#125747;color:white}
    button:disabled{opacity:.6}
    #review-status{font-weight:bold}
  </style>
  <h1>Bhaasa · Recording review</h1>
  <p>Choose recordings/ml-phonetics/ml-phonetics.zip from your generator folder. Reimport as new clips arrive. This page stores decisions in this browser profile, separately from the app. Keep this file in the same location. Export your notes and approved audio before clearing browser data.</p>
  <main>Open this file in a current desktop browser with local storage enabled.</main>
  <script type="module">
  import {reviewPanel,setupReview} from '${modules.get('recording-review.js')}';
  document.querySelector('main').innerHTML=reviewPanel;
  const control=setupReview(${JSON.stringify(jobs).replaceAll('<','\\u003c')});
  ${token?`const load=document.createElement('button');
  load.textContent='Load latest generator ZIP';
  load.className='primary';
  document.querySelector('#review-import').closest('label').before(load);
  load.onclick=()=>control.latest(async()=>{
    const response=await fetch('/latest',{headers:{'X-Review-Token':'${token}'}});
    if(!response.ok)throw Error('No ZIP yet. Generate at least one clip in this folder or choose a ZIP manually.');
    return response.blob();
  });`:''}
  document.querySelector('details').open=true;
  </script></html>`;
}
