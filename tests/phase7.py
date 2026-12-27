"""Run from LanguageLearning after building both apps. No live network calls."""
import base64,io,json,shutil,subprocess,tempfile,zipfile
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect

host='https://bhaashik.github.io'
learn=host+'/LanguageLearning/'
studio=host+'/LanguageLearningData/'
fixture="""
import {jobs} from './scripts/audio-pilot.mjs';
import {runQueue} from './scripts/audio-queue.mjs';
import {pcmToWav} from './gateway/openai-realtime.mjs';
let time=Date.now();
await runQueue({dir:process.argv[1],jobs,command:'resume',limit:2,
 env:{BHAASA_GATEWAY_URL:'https://example.invalid',BHAASA_GATEWAY_TOKEN:'a'.repeat(40)},
 now:()=>time,wait:async ms=>time+=ms,fetcher:async()=>new Response(pcmToWav(Buffer.alloc(12000,3)))});
"""
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as w:
 subprocess.run(['node','--input-type=module','-e',fixture,tmp],check=True)
 z=Path(tmp)/'ml-phonetics.zip'
 b=w.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
 p=b.new_page(service_workers='block',viewport={'width':375,'height':760})
 p.set_default_timeout(6500)
 p.on('pageerror',lambda e:print(e))
 p.on('dialog',lambda d:d.accept())
 writes=[]
 def mock(route):
    req=route.request
    path=urlparse(req.url).path
    for start,folder in [(learn,'dist'),(studio,'../LanguageLearningData/docs')]:
        if req.url.startswith(start):
            file=Path(folder)/(path.split('/',2)[2] or 'index.html')
            return route.fulfill(path=file) if file.is_file() else route.fulfill(status=404)
    if not req.url.startswith('https://api.github.com/repos/bhaashik/BhaasaAudio'):return route.abort()
    headers={'Access-Control-Allow-Origin':host,'Access-Control-Allow-Headers':'Authorization, Accept, Cache-Control, Pragma, Content-Type','Access-Control-Allow-Methods':'OPTIONS, GET, PUT'}
    if req.method=='OPTIONS':return route.fulfill(headers=headers)
    if path.endswith('BhaasaAudio'):return route.fulfill(headers=headers,json=dict(private=True,has_pages=False,default_branch='main',full_name='bhaashik/BhaasaAudio'))
    if path.endswith('/contents'):return route.fulfill(headers=headers,json=[] if not writes else [dict(name='ml-phonetics-approved.zip',sha='old',type='file')])
    if req.method=='PUT':
        if writes:assert req.post_data_json['sha']=='old'
        writes.append(base64.b64decode(req.post_data_json['content']))
        return route.fulfill(headers=headers,json={})
    return route.fulfill(headers=headers,body=writes[-1],content_type='application/zip')
 p.route('**/*',mock)
 p.goto(learn+'#library/phonetics')
 p.click('#clip-review summary')
 p.set_input_files('#review-import',z)
 expect(p.locator('#review-status')).to_contain_text('Imported 2')
 p.click('[data-decision=approved]')
 p.click('#review-studio')
 expect(p.locator('#review-status')).to_contain_text('Shared locally')
 p.goto(studio+'sounds.html')
 p.click('#learner')
 expect(p.locator('#count')).to_contain_text('1 approved')
 assert p.evaluate('document.body.scrollWidth<=innerWidth')
 p.click('summary')
 def publish(n):
    assert len(writes)==n-1
    p.fill('#token','github_pat_test')
    p.click('#publish')
    expect(p.locator('#message')).to_contain_text('Published')
    assert len(writes)==n
    with zipfile.ZipFile(io.BytesIO(writes[-1])) as archive:
        assert len(json.loads(archive.read('manifest.json'))['clips'])==n
 publish(1)
 p.set_input_files('#file',z)
 expect(p.locator('#count')).to_contain_text('2 of 52 clips · 0 approved')
 p.click('#reject')
 p.click('#approve')
 expect(p.locator('#count')).to_contain_text('1 approved · 1 rejected')
 publish(2)
 p.goto(studio+'#ml-phonetics')
 expect(p.locator('#collection')).to_have_value('phonetics')
 p.set_input_files('#archive',z)
 expect(p.locator('#notice')).to_contain_text('2 clips imported')
 p.goto(studio+'sounds.html')
 p.click('#studio')
 expect(p.locator('#count')).to_contain_text('Studio snapshot · 2 of 52')
 p.goto(learn+'#library/phonetics')
 p.click('#repository-panel summary')
 expect(p.locator('#repository-update')).to_be_visible()
 p.fill('#repository-token','github_pat_test')
 p.click('#repository-load')
 expect(p.locator('#repository-status')).to_contain_text('Loaded 2')
 expect(p.locator('#repository-update')).to_be_hidden()
 p.click('#repository-save')
 expect(p.locator('#repository-status')).to_contain_text('Saved on this device')
 print('Local approvals, ZIP import, private merge and offline retrieval passed')
