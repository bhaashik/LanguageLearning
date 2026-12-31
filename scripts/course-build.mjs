import {readFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {readCore,readIndex} from '../course-reader.js';

export async function prepareBundle(dir){
  const index=await readFile(join(dir,'index.json'));
  const {core}=await readIndex(index);
  const path=join(dir,core.name);
  if((await stat(path)).size!==core.bytes)throw Error('Course ZIP size mismatch.');
  const bytes=await readFile(path);
  const course=await readCore({index,zip:new Blob([bytes])});
  console.log('Verified pinned course',course.version,'for a local integration build.');
  return {hash:core.sha256,source:'export default '+JSON.stringify({
    index:index.toString(),zip:bytes.toString('base64')
  })+';\n'};
}
