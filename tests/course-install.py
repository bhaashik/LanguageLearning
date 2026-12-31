"""Run after npm run build:course. Optional first argument is a previous dist/."""
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import os,shutil,sys,threading
from playwright.sync_api import sync_playwright, expect

source=Path(os.getenv('COURSE_DIR','../LanguageLearningData/course-releases/v1.0.0'))
vocabulary=os.getenv('VOCABULARY_TEST')=='1'
version='v1.1.0' if vocabulary else 'v1.0.0'
files=[source/'index.json',source/('bhaasa-core-'+version+'.zip')]
root=Path(sys.argv[1]) if len(sys.argv)>1 else Path('dist')
class Server(SimpleHTTPRequestHandler):
    def __init__(self,*a,**kw):
        super().__init__(*a,directory=root,**kw)
    def log_message(self,*args):
        pass
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        super().end_headers()

server=ThreadingHTTPServer(('127.0.0.1',0),Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium'))
    t=b.new_page(viewport={'width':375,'height':760})
    t.set_default_timeout(15000)
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.goto(url+'manifest.webmanifest')
    t.evaluate("""async()=>{
      const {getCatalog}=await import('./catalog.js');
      const {saveClip}=await import('./audio-store.js');
      const {emptyProgress,recordAnswer}=await import('./learning.js');
      for(const lang of ['ml','fr']){
        const c=getCatalog(lang),item=c.words[0];
        const data=recordAnswer(emptyProgress(lang),item.id,true);
        data.lessons[c.lessons[0].id]=1;
        localStorage.setItem(lang==='ml'?'bhaasa.progress.v2':'bhaasa.progress.fr.v2',JSON.stringify(data));
        await saveClip(item,{name:'My voice',provider:'personal',voice:'test',model:'local'},
          new Blob([lang],{type:'audio/wav'}));
      }
    }""")
    def state():
        return t.evaluate("""async()=>{
          const {listClips}=await import('./audio-store.js');
          const clips=await listClips();
          const history=['bhaasa.progress.v2','bhaasa.progress.fr.v2'].map(k=>{
            const {items,lessons}=JSON.parse(localStorage[k]);return {items,lessons};
          });
          return [history,await Promise.all(clips.map(async c=>[c.key,await c.blob.text()]))];
        }""")
    before=state()
    assert len(before[1])==2
    root=Path('dist')
    t.goto(url+'#progress')
    def check(label):
        expect(t.locator('.course-pack summary')).to_contain_text(label,timeout=15000)
        assert state()==before
        t.click('.course-pack summary')
        assert t.evaluate('document.documentElement.scrollWidth<=innerWidth')
    check(version)
    t.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    t.wait_for_function('navigator.serviceWorker.controller!==null')
    t.context.set_offline(True)
    t.reload()
    check(version)
    def switch(id):
        with t.expect_navigation():
            t.click('#course-'+id)
    switch('rollback')
    check('Original lessons')
    t.set_input_files('#course-files',[dict(name=f.name,mimeType='application/octet-stream',
        buffer=f.read_bytes() if i==0 else b'truncated') for i,f in enumerate(files)])
    t.click('#course-install')
    expect(t.locator('#course-status')).to_contain_text('unchanged')
    assert state()==before
    t.set_input_files('#course-files',files)
    switch('install')
    check(version)
    switch('rollback')
    check('Original lessons')
    switch('rollback')
    check(version)
    if vocabulary:
        # Exercise the end-to-end synthetic course after a real rollback and restore.
        for lang,key in [('ml','bhaasa.progress.v2'),('fr','bhaasa.progress.fr.v2')]:
            t.evaluate("lang=>localStorage.setItem('bhaasa.language',lang)",lang)
            t.reload()
            lesson=t.locator('a[href^="#lesson/'+lang+'-set-"]').first
            t.evaluate("location.hash='learn'")
            lesson.click()
            expect(t.locator('.study-content')).to_contain_text('umbrella')
            expect(t.locator('.study-content')).to_contain_text('Un parapluie rouge.' if lang=='fr' else 'ചുവന്ന കുട')
            t.click('[data-quiz]')
            for _ in range(2):
                t.locator('[data-answer]').first.click()
                t.click('[data-action="quiz-next"]')
            t.evaluate("location.hash='words'")
            t.fill('#word-search','umbrella')
            t.locator('a[href^="#item/'+lang+'-vocab-"]').first.click()
            expect(t.locator('.detail-card')).to_contain_text('rain protection')
            t.evaluate("location.hash='progress'")
            expect(t.locator('.course-pack summary')).to_contain_text(version)
            updated=state()
            assert updated[1]==before[1]
            for old,new in zip(before[0],updated[0]):
                assert new['lessons'].items()>=old['lessons'].items()
                for item,history in old['items'].items():
                    assert new['items'][item]['attempts']>=history['attempts']
            data=t.evaluate("k=>JSON.parse(localStorage[k])",key)
            assert any(i.startswith(lang+'-vocab-') for i in data['items'])
            before=updated
            t.click('.course-pack summary')
            switch('rollback')
            check('Original lessons')
            switch('rollback')
            check(version)
        print('Both imported lessons, quizzes, examples, review histories and recordings passed.')
    assert not errors,errors
    print('Offline startup, failed and successful installs, rollback, both histories and recordings passed.')
    b.close()
server.shutdown()
