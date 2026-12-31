import {readFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {readCore,readIndex,pins,digest} from '../course-reader.js';

export async function prepareBundle(dir,args=[]){
  // Private builds use operator-reviewed pins. A file cannot pin itself.
  const extra=[];
  for(let i=0;i<args.length;i+=3){
    const [flag,version,index]=args.slice(i,i+3);
    if(flag!=='--pin'||!/^\d+\.\d+\.\d+$/.test(version)||!/^[a-f0-9]{64}$/.test(index))
      throw Error('Expected --pin VERSION SHA256');
    if([...pins,...extra].some(p=>p.version===version||p.index===index))throw Error('Duplicate release pin');
    extra.push({version,index});
  }
  const trusted=[...pins,...extra];
  const index=await readFile(join(dir,'index.json'));
  const {core}=await readIndex(index,trusted);
  const path=join(dir,core.name);
  if((await stat(path)).size!==core.bytes)throw Error('Course ZIP size mismatch.');
  const bytes=await readFile(path);
  const course=await readCore({index,zip:new Blob([bytes])},trusted);
  console.log('Verified pinned course',course.version,'for a local integration build.');
  return {extra,hash:await digest(new TextEncoder().encode(JSON.stringify([core.sha256,extra]))),source:'export default '+JSON.stringify({
    index:index.toString(),zip:bytes.toString('base64')
  })+';\n'};
}
