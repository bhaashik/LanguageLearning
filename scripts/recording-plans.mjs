import {getCatalog} from '../catalog.js';
import {collection,sections,recordingFiles,planZip} from '../recording-plan.js';
import {mkdir,writeFile} from 'node:fs/promises';
const dir=process.argv[2]||'recording-plans';
await mkdir(dir,{recursive:true});
const all={},seen=new Set(),unique=[];
for(const lang of ['ml','fr'])for(const section of Object.keys(sections)){
  if(lang==='fr'&&section==='numbers')continue;
  const group=collection(getCatalog(lang),lang,section),files=recordingFiles(group);
  for(const [name,text] of Object.entries(files))all[group.key+'/'+name]=text;
  for(const line of files['requests.jsonl'].trim().split('\n')){
    const request=JSON.parse(line);
    if(seen.has(request.key))continue;
    seen.add(request.key);
    unique.push(JSON.stringify({...request,file:group.key+'/'+request.file}));
  }
  await writeFile(dir+'/'+group.key+'.zip',new Uint8Array(await planZip(files).arrayBuffer()));
}
all['unique-requests.jsonl']=unique.join('\n')+'\n';
await writeFile(dir+'/all-plans.zip',new Uint8Array(await planZip(all).arrayBuffer()));
