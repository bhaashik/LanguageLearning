"""Offline section recordings, including real MP3 decoding and WAV export."""
import os, shutil, zipfile, wave
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base=os.getenv('BHAASA_URL','http://127.0.0.1:4190/LanguageLearning/').rstrip('/')+'/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    page=browser.new_page()
    requests=[]
    page.on('request',lambda r: requests.append(r.url) if r.method=='POST' else None)
    page.on('pageerror',lambda e:print(e,flush=True))
    page.on('dialog',lambda d:d.accept())
    page.goto(base+'#phonetics')
    page.click('#numbers-section > summary')
    page.click('#demo-load')
    status=page.locator('#numbers-status')
    expect(status).to_contain_text('Test recordings ready')
    expect(page.locator('#numbers-saved')).to_contain_text('52 of 52')
    with page.expect_download(timeout=15000) as download:
        page.click('[data-numbers=wav]')
    output=Path('test-results/sounds-demo.wav')
    download.value.save_as(output)
    with wave.open(str(output)) as wav:
        assert wav.getnframes()>60*wav.getframerate()
    page.reload()
    expect(page.locator('[name=source]')).to_have_value('demo')
    page.check('#play-on-move')
    page.click('[data-browse=Next]')
    expect(page.locator('[data-browse=stop]')).to_be_enabled()
    page.click('[data-browse=stop]')
    expect(status).to_contain_text('Stopped')
    page.click('#numbers-section > summary')
    with zipfile.ZipFile('data/test-audio/ml-phonetics.zip') as z:
        files=[dict(name=str(i)+'.mp3',mimeType='audio/mpeg',buffer=z.read(f'{i:03}-ml-m3.mp3')) for i in (2,1)]
    page.set_input_files('#supply-files',files)
    expect(status).to_contain_text('2 files saved')
    expect(page.locator('[name=source]')).to_have_value('supplied')
    page.click('[data-numbers=play]')
    expect(page.locator('#entry-jump')).to_have_value('2',timeout=9000)
    expect(page.locator('[data-numbers=play]')).to_be_enabled()
    for language in ('ml','fr'):
        page.evaluate("lang=>localStorage.setItem('bhaasa.language',lang)",language)
        page.reload()
        for section in ('numbers','script','words','grammar','constructions','phonetics'):
            page.goto(base+'#'+section)
            if section!='numbers':
                page.click('#numbers-section > summary')
            page.click('#demo-load')
            expect(status).to_contain_text('Test recordings ready',timeout=15000)
            counts=page.inner_text('#numbers-saved').split()
            assert counts[1]==counts[3],(language,section,counts)
            print(language,section,counts[1],flush=True)
    assert not requests,requests
    browser.close()
