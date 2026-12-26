"""Check private GitHub playback and local retention using a synthetic approved fixture."""
import os,shutil,subprocess
from playwright.sync_api import sync_playwright, expect
base=os.getenv('BHAASA_URL','http://127.0.0.1:4190/LanguageLearning/').rstrip('/')+'/'
fixture="""
import {jobs} from './scripts/audio-pilot.mjs';
import {approvedPack} from './approved-pack.js';
import {pcmToWav} from './gateway/openai-realtime.mjs';
const clips=jobs.map(j=>({review:{status:'approved'},model:'synthetic-fixture',provider:'gemini',gender:j.gender,voice:j.voiceName,
language:j.languageCode,itemId:j.id,text:j.text,section:j.section,scope:j.scope,mime:'audio/wav',blob:new Blob([pcmToWav(Buffer.alloc(12000,4))])}));
process.stdout.write(Buffer.from(await (await approvedPack(clips,jobs)).arrayBuffer()));
"""
pack=subprocess.check_output(['node','--input-type=module','-e',fixture])
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    page=browser.new_page(viewport={'width':375,'height':760})
    page.set_default_timeout(7000)
    errors=[]; calls=[]; token='github_pat_example'
    page.on('pageerror',lambda e:errors.append(e.stack))
    page.on('dialog',lambda d:d.accept())
    def respond(route):
        req=route.request
        headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Accept, Cache-Control, Pragma','Access-Control-Allow-Methods':'OPTIONS, GET'}
        if req.method=='OPTIONS':return route.fulfill(headers=headers)
        assert req.headers['authorization']=='Bearer '+token
        calls.append(req.url)
        if req.url.endswith('/BhaasaAudio'):
            return route.fulfill(headers=headers,json={'private':True,'full_name':'bhaashik/BhaasaAudio'})
        assert req.url.endswith('/contents/ml-phonetics-approved.zip')
        route.fulfill(headers=headers,body=pack if len(calls)==2 else b'damaged',content_type='application/zip')
    page.route('https://api.github.com/**',respond)
    page.goto(base+'#library')
    page.click('#repository-panel summary')
    def load():
        page.fill('#repository-token',token)
        page.click('#repository-load')
        expect(page.locator('#repository-token')).to_have_value('')
    load()
    expect(page.locator('#repository-status')).to_contain_text('Loaded 52')
    expect(page.locator('[name=source]')).to_have_value('repository')
    page.click('#repository-save')
    expect(page.locator('#repository-status')).to_contain_text('Saved on this device')
    load()
    expect(page.locator('#repository-status')).to_contain_text('Existing audio was kept')
    assert token not in page.evaluate('JSON.stringify([localStorage,sessionStorage])')
    page.wait_for_function("async()=>!!(await navigator.serviceWorker.ready).active")
    page.reload()
    page.context.set_offline(True)
    page.reload()
    expect(page.locator('#numbers-saved')).to_contain_text('52 of 52')
    page.locator('#entry-preview button').first.click()
    expect(page.locator('#entry-status')).to_contain_text('Finished')
    page.goto(base+'#phonetics')
    expect(page.locator('#numbers-saved')).to_contain_text('52 of 52')
    page.click('#numbers-section > summary')
    page.click('#repository-panel summary')
    page.click('#repository-remove')
    expect(page.locator('#numbers-saved')).to_contain_text('0 of 52')
    assert len(calls)==4 and not errors,errors
    browser.close()
