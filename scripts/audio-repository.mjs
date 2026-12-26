// Local publishing only. Use GitHub CLI's own credential store.
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {createInterface} from 'node:readline/promises';
import {repository,packName,approvedPack,readApproved} from '../approved-pack.js';
import {jobs} from './audio-pilot.mjs';

const api='repos/'+repository;
const intro=await readFile(new URL('../docs/BhaasaAudio.md',import.meta.url));
function gh(path,payload,method='PUT',optional=false){
  const args=['api','--hostname','github.com',path];
  if(payload)args.push('--method',method,'--input','-','--silent');
  const result=spawnSync('gh',args,{encoding:'utf8',input:payload?JSON.stringify(payload):undefined,maxBuffer:4*1024*1024});
  if(result.error)throw Error('Install GitHub CLI and run gh auth login for github.com.');
  if(result.status!==0){
    if(optional&&/HTTP 404/.test(result.stderr))return null;
    throw Error(result.stderr.trim()||'GitHub request failed.');
  }
  return result.stdout?JSON.parse(result.stdout):true;
}
function verify(){
  const repo=gh(api);
  if(!repo.private||repo.full_name!==repository)throw Error('Expected the private '+repository+' repository. No files uploaded.');
  if(repo.has_pages)throw Error('Disable GitHub Pages for BhaasaAudio before uploading. Keep the learning app’s Pages site enabled.');
  return repo;
}
async function ask(question){
  const rl=createInterface({input:process.stdin,output:process.stdout});
  try{return (await rl.question(question)).trim();}finally{rl.close();}
}
async function main(){
  const [action,file]=process.argv.slice(2);
  if(action==='setup'){
    if(gh('user').login!==repository.split('/')[0])throw Error('Select the bhaashik account in GitHub CLI first.');
    const found=gh(api,null,'GET',true);
    if(found?.private===false&&found.full_name===repository&&found.size===0&&found.forks_count===0){
      if(await ask('BhaasaAudio is public. Type PRIVATE to make this empty repository private. This may unpublish its Pages site: ')==='PRIVATE')
        gh(api,{private:true},'PATCH');
    }
    if(!found)gh('user/repos',{name:'BhaasaAudio',private:true,description:'Approved Bhaasa learning recordings'},'POST');
    const repo=verify();
    if(!gh(api+'/contents/README.md',null,'GET',true)){
      gh(api+'/contents/README.md',{message:'Initialize private Malayalam Sounds collection',content:intro.toString('base64')});
    }
    console.log('Verified private repository '+repo.html_url);
    return;
  }
  if(action!=='publish')throw Error('Use setup or publish.');
  const path=file||(await ask('Approved ZIP path: ')).replace(/^"|"$/g,'');
  const clips=await readApproved(new Blob([await readFile(path)]),jobs);
  // Rebuild from allowed fields so that unrelated ZIP files and notes never travel.
  const safe=await approvedPack(clips.map(c=>({...c,review:{status:'approved'}})),jobs);
  const repo=verify(),endpoint=api+'/contents/'+packName;
  const previous=gh(endpoint,null,'GET',true);
  console.log(repository+' · '+clips.length+' of 52 clips. '+(previous?'This replaces the whole pack. Include all previously approved clips you still want.':'First pack.'));
  if(await ask('Type PUBLISH to upload these recordings to this private repo: ')!=='PUBLISH')return;
  verify();
  gh(endpoint,{message:'Update approved Malayalam Sounds · '+clips.length+' clips',branch:repo.default_branch,
    content:Buffer.from(await safe.arrayBuffer()).toString('base64'),sha:previous?.sha});
  const saved=gh(endpoint);
  if(saved.size!==safe.size)throw Error('Check uploaded file size in GitHub.');
  console.log('Published '+saved.html_url);
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
