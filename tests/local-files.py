"""Test folder selection and verified writes via Chromium's private test filesystem."""
import os
import shutil
from playwright.sync_api import sync_playwright, expect

base=os.environ.get('BHAASA_URL','http://127.0.0.1:4198/').rstrip('/')+'/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
    page=browser.new_page(accept_downloads=True)
    page.set_default_timeout(6000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script("""window.showDirectoryPicker=async ({id})=>
      (await navigator.storage.getDirectory()).getDirectoryHandle(id,{create:true});""")
    page.goto(base+'#connections')
    page.locator('#choose-credentials').click()
    expect(page.locator('#folder-credentials')).to_contain_text('bhaasa-credentials')
    page.locator('#choose-recordings').click()
    expect(page.locator('#folder-recordings')).to_contain_text('bhaasa-recordings')
    page.reload()
    expect(page.locator('#folder-recordings')).to_contain_text('bhaasa-recordings')
    page.evaluate("""async()=>{
      const g=await import('./gateway.js');
      g.saveGatewayConnection('https://example.org','private-'.repeat(8),{remember:true});
      const {saveClip}=await import('./audio-store.js'),{numberTargets}=await import('./numbers.js');
      await saveClip(numberTargets['number-ml-1'],{provider:'gemini',model:'tts',voice:'Kore',name:'test'},new Blob(['test audio'],{type:'audio/wav'}));
    }""")
    expect(page.locator('[data-save-result=recordings]')).to_contain_text('Saved and verified · bhaasa-recordings/')
    for field in ['password','repeat']:
        page.fill('#credentials-'+field,'unique test password')
    page.click('#save-credentials')
    expect(page.locator('[data-save-result=credentials]')).to_contain_text('Saved and verified · bhaasa-credentials/')
    page.evaluate("""async()=>{
      const {readBackup}=await import('./backup.js');
      const folder=await navigator.storage.getDirectory();
      for(const kind of ['credentials','recordings']){
        const dir=await folder.getDirectoryHandle('bhaasa-'+kind);
        let n=0;
        for await(const handle of dir.values()){
          const file=await handle.getFile();
          if(kind==='credentials'){
            const result=await readBackup(file,'unique test password');
            if((await file.text()).includes('private-')||result.clips.length||Object.keys(result.settings).length!==1||
              !result.settings['bhaasa.gateway.access.v1'].includes('private-'))throw Error('Credentials leak or invalid scope');
          }else if(await file.text()!=='test audio')throw Error('Recording mismatch');
          n++;
        }
        if(n!==1)throw Error('Unexpected file count');
      }
    }""")
    page.goto(base+'#numbers')
    page.select_option('[name=to]','1')
    page.select_option('[name=voices]','female')
    page.click('[data-numbers=export]')
    expect(page.locator('#numbers-status')).to_contain_text('Saved and verified · bhaasa-recordings/')
    page.evaluate("""async()=>{
      FileSystemDirectoryHandle.prototype.queryPermission=async()=>'denied';
      const {saveClip}=await import('./audio-store.js'),{numberTargets}=await import('./numbers.js');
      await saveClip(numberTargets['number-ml-2'],{provider:'gemini',model:'tts',voice:'Kore',name:'test'},new Blob(['another'],{type:'audio/wav'}));
    }""")
    expect(page.locator('[data-save-result=recordings]').first).to_contain_text('Folder access expired')
    assert page.evaluate("async()=> (await (await import('./audio-store.js')).listClips()).length") == 2
    # A credentials-only restore must not touch either course or either clip.
    page.goto(base+'#progress')
    page.evaluate("""async()=>{
      const {emptyProgress,recordAnswer}=await import('./learning.js');
      const {getCatalog}=await import('./catalog.js');
      const fr=recordAnswer(emptyProgress('fr'),getCatalog('fr').words[0].id,true);
      localStorage.setItem('bhaasa.progress.fr.v2',JSON.stringify(fr));
      localStorage.removeItem('bhaasa.gateway.access.v1');
      const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle('bhaasa-credentials');
      const dt=new DataTransfer();
      for await(const handle of dir.values())dt.items.add(await handle.getFile());
      const input=document.querySelector('#restore-all');
      input.files=dt.files;
      input.dispatchEvent(new Event('change',{bubbles:true}));
    }""")
    page.fill('#transfer-pass','unique test password')
    page.click('#transfer-go')
    expect(page.locator('#transfer-info')).to_contain_text('credentials only')
    with page.expect_navigation():
        page.click('#transfer-go')
    expect(page.locator('#transfer-result')).to_contain_text('Credentials restored')
    assert page.evaluate("""async()=>localStorage['bhaasa.gateway.access.v1'].includes('private-')&&
      Object.values(JSON.parse(localStorage['bhaasa.progress.fr.v2']).items)[0].correct===1&&
      (await (await import('./audio-store.js')).listClips()).length===2""")
    assert not errors,errors
    browser.close()
print('Separate folder writes, reload, encrypted scope, exported ZIP and permission failure passed')
