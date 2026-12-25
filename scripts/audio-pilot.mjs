import {collection,recordingFiles} from '../recording-plan.js';
import {getCatalog} from '../catalog.js';

const group=collection(getCatalog('ml'),'ml','phonetics');
const {clips}=JSON.parse(recordingFiles(group)['manifest.json']);
export const jobs=clips.sort((a,b)=>a.order-b.order).map(c=>{
  const t=group.pairs[c.order-1][Number(c.language==='en-US')];
  return {...c,section:t.section,scope:t.kind,languageCode:t.language,voiceName:c.gender==='male'?'Charon':'Kore'};
});
