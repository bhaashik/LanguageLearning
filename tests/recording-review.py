"""Review partial queue ZIPs in both the standalone page and the built app."""
import json, os, shutil, subprocess, tempfile, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base=os.getenv('BHAASA_URL','http://127.0.0.1:4190/LanguageLearning/').rstrip('/')+'/'
fixture="""
import {jobs} from './scripts/audio-pilot.mjs';
import {runQueue} from './scripts/audio-queue.mjs';
import {pcmToWav} from './gateway/openai-realtime.mjs';
import {readFile} from 'node:fs/promises';
const replacement=process.argv[1]==='retry';
const rejection=replacement?JSON.parse(await readFile('request.json')):undefined;
let time=Date.now()+Number(process.argv[2])*86400000;
const count=await runQueue({dir:'recordings/ml-phonetics',jobs,command:'resume',limit:replacement?1:2,rejection,
 env:{BHAASA_GATEWAY_URL:'https://example.invalid',BHAASA_GATEWAY_TOKEN:'a'.repeat(40)},
 now:()=>time,wait:async ms=>time+=ms,fetcher:async()=>new Response(pcmToWav(Buffer.alloc(12000,replacement?5:3)))});
"""
def exercise(browser,standalone):
    with tempfile.TemporaryDirectory() as tmp:
        folder=Path(tmp)
        subprocess.run(['node','scripts/package-audio-runner.mjs',str(folder/'runner.zip')],check=True)
        with zipfile.ZipFile(folder/'runner.zip') as z:z.extractall(folder)
        def generate(action,day):
            subprocess.run(['node','--input-type=module','-e',fixture,action,str(day)],cwd=tmp,check=True)
        generate('first',1)
        errors=[]
        page=browser.new_page()
        page.set_default_timeout(5000)
        page.on('pageerror',lambda e:errors.append(e.stack))
        page.on('console',lambda m:print(m.text[:150]) if m.type=='error' else None)
        if standalone=='server':
            server=subprocess.Popen(['node','scripts/audio-review.mjs','--no-open'],cwd=tmp,stdout=subprocess.PIPE,text=True)
            assert '4267' in server.stdout.readline()
        elif standalone:
            page.route('http://127.0.0.1:4254/',lambda route:route.fulfill(path=folder/'Review recordings.html',content_type='text/html; charset=utf-8'))
        else:
            page.add_init_script("""localStorage.setItem('bhaasa.voices.v1',JSON.stringify({profiles:[{id:'review',kind:'service',provider:'gemini',name:'Test',model:'gemini-2.5-flash-preview-tts',voice:'Kore',endpoint:'https://test.invalid/api/speech',gender:'female'}],activeId:'review',autoSave:true}));""")
        page.goto('http://127.0.0.1:4267/' if standalone=='server' else 'http://127.0.0.1:4254/' if standalone else base+'#library')
        def opened():
            if not standalone:page.click('#clip-review summary')
            expect(page.locator('#review-count')).to_contain_text('Missing')
        opened()
        def upload(count):
            if standalone=='server':page.get_by_text('Load latest generator ZIP').click()
            else:page.set_input_files('#review-import',folder/'recordings/ml-phonetics/ml-phonetics.zip')
            expect(page.locator('#review-status')).to_contain_text('Imported '+str(count))
        upload(2)
        expect(page.locator('#review-count')).to_contain_text('Missing 50')
        page.evaluate("document.querySelector('#review-player').play()")
        page.fill('#review-note','Clear pronunciation')
        page.click('[data-decision=approved]')
        expect(page.locator('#review-select')).to_have_value('ml-female/001.wav')
        page.fill('#review-note','Needs another take')
        page.click('[data-decision=rejected]')
        expect(page.locator('#review-count')).to_contain_text('Rejected 1')
        page.reload()
        opened()
        page.select_option('#review-filter','Rejected')
        expect(page.locator('#review-note')).to_have_value('Needs another take')
        with page.expect_download() as dl:page.click('#retry-file')
        dl.value.save_as(folder/'request.json')
        assert json.loads((folder/'request.json').read_text())['voice']=='Kore'
        generate('more',2)
        upload(2)
        expect(page.locator('#review-count')).to_contain_text('Approved 1 · Pending 2 · Rejected 1')
        with page.expect_download() as dl:page.click('#review-approved')
        with zipfile.ZipFile(dl.value.path()) as z:
            clips=json.loads(z.read('manifest.json'))['clips']
            assert len(clips)==1 and clips[0]['voice']=='Charon' and 'review' not in clips[0]
        generate('retry',3)
        upload(1)
        expect(page.locator('#review-count')).to_contain_text('Approved 1 · Pending 3 · Rejected 0')
        page.select_option('#review-filter','Pending')
        expect(page.locator('#review-note')).to_have_value('')
        expect(page.locator('#review-select')).to_have_value('ml-female/001.wav')
        with page.expect_download() as dl:page.click('#review-report')
        assert 'Clear pronunciation' in dl.value.path().read_text()
        if standalone=='server':server.terminate();server.wait()
        if not standalone:
            requests=[]
            page.on('dialog',lambda d:d.accept())
            with zipfile.ZipFile(folder/'recordings/ml-phonetics/ml-phonetics.zip') as z:
                wav=z.read('ml-male/001.wav')
            def mock(route):
                if route.request.method=='POST':requests.append(route.request.post_data_json)
                route.fulfill(body=wav,content_type='audio/wav',headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST,OPTIONS'})
            page.route('https://test.invalid/**',mock)
            page.evaluate("""async()=>{const g=await import('./gateway.js');g.saveGatewayConnection('https://test.invalid','a'.repeat(40),{remember:true});}""")
            page.uncheck('#review-advance')
            page.select_option('#review-filter','')
            page.click('[data-decision=rejected]')
            page.click('#retry-now')
            expect(page.locator('#review-status')).to_contain_text('Replacement saved')
            assert len(requests)==1 and requests[0]['input']=='കുടം' and requests[0]['voice']=='Kore'
        assert not errors,errors
        page.close()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    for standalone in [True,False,'server']:exercise(browser,standalone)
    browser.close()
