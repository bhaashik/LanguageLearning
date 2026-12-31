"""Run after npm run build. Trust the synthetic release only in a disposable copy."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from tempfile import TemporaryDirectory
from functools import partial
from threading import Thread
import shutil, subprocess, json
from playwright.sync_api import sync_playwright, expect

with TemporaryDirectory() as folder, sync_playwright() as pw:
    tmp=Path(folder)
    subprocess.run(['node','tests/course-practice.mjs',folder],check=True)
    root=shutil.copytree('dist',tmp/'app')
    with (root/'course-reader.js').open('a') as reader:
        reader.write('\npins.push('+(tmp/'pin.json').read_text()+');\n')
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=root))
    Thread(target=server.serve_forever,daemon=True).start()
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    for lang,key in [('ml','bhaasa.progress.v2'),('fr','bhaasa.progress.fr.v2')]:
        page=browser.new_page(viewport={'width':360,'height':740})
        page.set_default_timeout(15000)
        page.add_init_script(f"localStorage.setItem('bhaasa.language','{lang}')")
        page.goto(f'http://127.0.0.1:{server.server_port}/#progress')
        page.click('.course-pack summary')
        page.evaluate('navigator.serviceWorker.ready.then(()=>true)')
        page.evaluate("""async lang=>{
          const {saveClip}=await import('./audio-store.js');
          const {getCatalog}=await import('./catalog.js');
          await saveClip(getCatalog(lang).words[0],{name:'Private',provider:'personal',model:'local',voice:'test'},
            new Blob(['private'],{type:'audio/wav'}));
        }""",lang)
        page.set_input_files('#course-files',[tmp/'index.json',*tmp.glob('*.zip')])
        with page.expect_navigation():
            page.click('#course-install')
        panel=page.locator('#reviewed-practice')
        expect(panel).to_be_visible()
        page.context.set_offline(True)
        page.reload()
        panel.get_by_text('Start set').click()
        expect(panel.locator('h3')).to_contain_text('<test>')
        panel.locator('article button').first.click()
        expect(panel.locator('article')).to_contain_text('Example hint')
        assert page.evaluate('document.body.scrollWidth<=innerWidth')
        saved=page.evaluate('key=>localStorage.getItem(key)',key)
        assert '"attempts":1' in saved
        page.evaluate("location.hash='library/words'")
        page.select_option('#numbers-settings [name=source]','course')
        buttons=page.locator('#entry-preview .numbers-actions button:enabled')
        expect(buttons).to_have_count(4)
        page.evaluate("""()=>{window.played=0;
          const play=Audio.prototype.play;
          Audio.prototype.play=function(){this.addEventListener('ended',()=>window.played++);return play.call(this)}}""")
        buttons.first.click()
        page.wait_for_function('window.played===1')
        page.evaluate("location.hash='progress'")
        page.click('.course-pack summary')
        with page.expect_navigation():
            page.click('#course-rollback')
        expect(page.locator('.course-pack summary')).to_contain_text('Original lessons')
        expect(panel).to_be_hidden()
        after=json.loads(page.evaluate("key=>localStorage.getItem(key)",key))
        before=json.loads(saved)
        # savePosition updates lastAt on every page load.
        assert after["session"].pop("lastAt") >= before["session"].pop("lastAt")
        assert before==after
        assert page.evaluate("""async()=>{
          const {listClips}=await import('./audio-store.js');
          const clips=await listClips();
          return clips.length===1&&await clips[0].blob.text()==='private';
        }""")
        page.close()
    server.shutdown()
    print('Offline practice, scoring and rollback passed.')
