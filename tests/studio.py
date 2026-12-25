"""Browser check for the recording library using synthetic voiced bursts or a real test file."""
from playwright.sync_api import sync_playwright, expect
import os, shutil, json, wave, math, struct, zipfile
from pathlib import Path

base=os.getenv('BHAASA_URL','http://127.0.0.1:4190/LanguageLearning/').rstrip('/')+'/'
out=Path('test-results')
out.mkdir(exist_ok=True)
sample=out/'studio.wav'
with wave.open(str(sample),'wb') as w:
    w.setparams((1,2,24000,0,'NONE',''))
    for i in range(13):
        w.writeframes(b''.join(struct.pack('<h',round(4000*math.sin(j*(.05+i*.01)))) for j in range(4800))+bytes(96000))
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    page=browser.new_page()
    page.set_default_timeout(5000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(e.stack))
    page.on('request',lambda r:errors.append(r.url) if r.method=='POST' else None)
    page.on('dialog',lambda d:d.accept())
    page.goto(base+'#library')
    with page.expect_download() as dl:
        page.click('#plan')
    with zipfile.ZipFile(dl.value.path()) as archive:
        manifest=json.loads(archive.read('manifest.json'))
        assert len(manifest['clips'])==52 and manifest['entries'][0]['english']=='pot'
    page.click('#splitter summary')
    page.set_input_files('#track-file',os.getenv('STUDIO_SAMPLE',str(sample)))
    page.click('#detect')
    status=page.locator('#studio-status')
    expect(status).to_contain_text('13 of 13')
    page.set_viewport_size({'width':375,'height':780})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.set_viewport_size({'width':1280,'height':900})
    page.locator('[data-edit=remove]').last.click()
    page.set_input_files('#extra',str(sample))
    expect(page.locator('#commit')).to_be_enabled()
    page.click('#undo')
    page.click('#undo')
    page.locator('[data-edit=play]').first.click()
    page.click('#stop-preview')
    page.locator('[data-edit=merge]').first.click()
    expect(page.locator('#commit')).to_be_disabled()
    page.locator('[data-edit=split]').first.click()
    expect(page.locator('#commit')).to_be_enabled()
    page.click('#undo')
    page.click('#undo')
    page.locator('.segment select').first.select_option('2')
    expect(page.locator('#commit')).to_be_disabled()
    page.click('#undo')
    with page.expect_download() as dl:
        page.click('#timings')
    assert len(json.loads(dl.value.path().read_text())['segments'])==13
    page.click('#commit')
    expect(status).to_contain_text('Saved 13 clips')
    page.reload()
    expect(page.locator('#numbers-saved')).to_contain_text('13 of 52')
    page.locator('#entry-preview button').first.click()
    expect(page.locator('#entry-status')).to_contain_text('Finished')
    for action,index in [('Next',2),('Last',13),('Previous',12),('First',1)]:
        page.click('[data-browse='+action+']')
        expect(page.locator('#entry-jump')).to_have_value(str(index))
    page.click('[data-numbers=play]')
    page.click('#hold')
    expect(page.locator('#hold')).to_have_text('Resume')
    page.click('#hold')
    page.click('[data-browse=Last]')
    expect(page.locator('#entry-jump')).to_have_value('13')
    page.set_viewport_size({'width':375,'height':780})
    for section in ['numbers','words','script','grammar','constructions','phonetics']:
        page.select_option('#collection',section)
        page.wait_for_url('**/#library/'+section)
        expect(page.locator('#collection')).to_have_value(section)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),section
    page.goto(base+'#phonetics')
    expect(page.locator('#numbers-saved')).to_contain_text('13 of 52')
    assert not errors,errors
    browser.close()
