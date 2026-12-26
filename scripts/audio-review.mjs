// Read-only loopback page with a stable origin for IndexedDB. Never serve
// arbitrary paths, queue state, credentials, or the generator directory.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {jobs} from './audio-pilot.mjs';
import {reviewPage} from './review-page.mjs';

const host='127.0.0.1',port=4267,origin='http://'+host+':'+port;
const token=randomUUID();
const html=await reviewPage(jobs,token);
const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='GET'||req.headers.host!==host+':'+port)return res.writeHead(403).end();
  if(req.url==='/')return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html);
  if(req.url==='/latest'&&req.headers['x-review-token']===token){
    try{
      const zip=await readFile('recordings/ml-phonetics/ml-phonetics.zip');
      return res.writeHead(200,{'Content-Type':'application/zip'}).end(zip);
    }catch{return res.writeHead(404).end();}
  }
  res.writeHead(404).end();
});
server.on('error',err=>{console.error('Could not start review. Close another review window if running.',err.code);process.exitCode=1;});
server.listen(port,host,()=>{
  console.log('Review recordings at '+origin+' · Leave this window open. Press Ctrl+C to close.');
  if(process.platform==='win32'&&!process.argv.includes('--no-open'))execFile('explorer.exe',[origin],()=>{});
});
