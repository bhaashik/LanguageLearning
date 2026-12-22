"""Exercise encrypted transfer across independent browser profiles on a local build."""
import os
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url = os.environ.get('BHAASA_URL','http://127.0.0.1:4195/').rstrip('/')+'/#progress'
password = 'sample transfer phrase'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
    errors=[]
    def profile():
        page=browser.new_page(viewport={'width':375,'height':760})
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.set_default_timeout(5000)
        page.goto(url)
        page.wait_for_selector('#backup-all')
        return page

    source=profile()
    source.goto(url.split("#")[0]+"manifest.webmanifest")
    source.evaluate("""async()=>{
      const {saveClip}=await import('./audio-store.js');
      const {emptyProgress,recordAnswer}=await import('./learning.js');
      const {getCatalog}=await import('./catalog.js');
      const {numberTargets}=await import('./numbers.js');
      for(const lang of ['ml','fr']){
        const item=getCatalog(lang).words[0];
        const data=recordAnswer(emptyProgress(lang),item.id,true);
        localStorage.setItem(lang==='ml'?'bhaasa.progress.v2':'bhaasa.progress.fr.v2',JSON.stringify(data));
        localStorage.setItem('bhaasa.'+lang+'-words.v1',JSON.stringify({from:2,to:3}));
      }
      for(const target of [getCatalog('ml').words[0],getCatalog('fr').words[0],numberTargets['number-en-1']])
        await saveClip(target,{name:'Example',voice:'Kore',model:'test',provider:'gemini'},new Blob([target.ml],{type:'audio/wav'}));
      localStorage.setItem('bhaasa.gateway.access.v1',JSON.stringify({token:'secret_token_'.repeat(4),base:'https://example.org'}));
      localStorage.setItem('unrelated','ignore');
    }""")
    source.goto(url)
    source.click('#backup-all')
    source.fill('#transfer-pass',password)
    source.fill('#transfer-repeat',password)
    with source.expect_download() as download:
        source.click('#transfer-go')
    data=Path(download.value.path()).read_bytes()
    assert b'secret_token_' not in data and b'bhaasa.progress' not in data
    dest=profile()
    dest.evaluate("""async()=>{
      const {saveClip}=await import('./audio-store.js');
      const {numberTargets}=await import('./numbers.js');
      await saveClip(numberTargets['number-en-1'],{model:'test',voice:'Kore',provider:'gemini'},new Blob(['old'],{type:'audio/wav'}));
      await saveClip(numberTargets['number-en-2'],{model:'test',voice:'Kore',provider:'gemini'},new Blob(['keep'],{type:'audio/wav'}));
    }""")
    def review(payload,key):
        dest.set_input_files('#restore-all',{'name':'test.bhaasa','mimeType':'application/octet-stream','buffer':payload})
        dest.fill('#transfer-pass',key)
        dest.click('#transfer-go')
    def clips():
        return dest.evaluate("async()=>Promise.all((await (await import('./audio-store.js')).listClips()).map(c=>c.blob.text()))")
    for payload,key in [(data,'wrong'),(data[:-1]+bytes([data[-1]^1]),password)]:
        review(payload,key)
        expect(dest.locator('#transfer-status')).to_contain_text('Nothing was restored')
        dest.click('#transfer-cancel')
        assert sorted(clips())==['keep','old']
    review(data,password)
    expect(dest.locator('#transfer-info')).to_contain_text('3 recordings')
    dest.click('#transfer-cancel')
    assert sorted(clips())==['keep','old']
    review(data,password)
    expect(dest.locator('#transfer-go')).to_have_text('Restore now')
    # Simulate a full destination after some preferences and all clip writes were staged.
    dest.evaluate("""()=>{
      const original=Storage.prototype.setItem;
      let n=0;
      Storage.prototype.setItem=function(...args){
        if(++n===3){
          Storage.prototype.setItem=original;
          throw new DOMException('Out of space','QuotaExceededError');
        }
        return original.apply(this,args);
      };
    }""")
    before=dest.evaluate('()=>JSON.stringify(localStorage)')
    dest.click('#transfer-go')
    expect(dest.locator('#transfer-status')).to_contain_text('Insufficient storage')
    assert sorted(clips())==['keep','old']
    assert before==dest.evaluate('()=>JSON.stringify(localStorage)')
    with dest.expect_navigation():
        dest.click('#transfer-go')
    dest.wait_for_selector('#backup-all')
    assert sorted(clips())==sorted(['ആൾ','ami','one','keep'])
    assert dest.evaluate("""()=>['bhaasa.progress.v2','bhaasa.progress.fr.v2'].every(k=>Object.keys(JSON.parse(localStorage[k]).items).length===1)
        && ['ml','fr'].every(l=>JSON.parse(localStorage['bhaasa.'+l+'-words.v1']).from===2)
        && localStorage['bhaasa.gateway.access.v1'].includes('secret_token_') && !localStorage.unrelated""")
    def merge(page,payload,added):
        page.set_input_files('#merge-all',{'name':'test.bhaasa','mimeType':'application/octet-stream','buffer':payload})
        page.fill('#transfer-pass',password)
        page.click('#transfer-go')
        expect(page.locator('#transfer-info')).to_contain_text(f'Add {added} recordings')
        with page.expect_navigation():
            page.click('#transfer-go')
        expect(page.locator('#transfer-result')).to_contain_text('Merged progress')

    dest.evaluate("""async()=>{
      const {getCatalog}=await import('./catalog.js');
      const {recordAnswer}=await import('./learning.js');
      const {saveClip}=await import('./audio-store.js');
      const {numberTargets}=await import('./numbers.js');
      const key='bhaasa.progress.fr.v2';
      localStorage[key]=JSON.stringify(recordAnswer(JSON.parse(localStorage[key]),getCatalog('fr').words[0].id,true));
      localStorage['bhaasa.ml-words.v1']=JSON.stringify({from:8,to:9});
      await saveClip(numberTargets['number-en-1'],{model:'test',voice:'Kore',provider:'gemini'},new Blob(['two'],{type:'audio/wav'}));
    }""")
    merge(dest,data,1)
    merge(dest,data,0)
    assert sorted(clips())==sorted(['ആൾ','ami','one','two','keep'])
    assert dest.evaluate("()=>JSON.parse(localStorage['bhaasa.ml-words.v1']).from===8")
    dest.click('#backup-all')
    dest.fill('#transfer-pass',password)
    dest.fill('#transfer-repeat',password)
    with dest.expect_download() as combined:
        dest.click('#transfer-go')
    merged=Path(combined.value.path()).read_bytes()
    merge(source,merged,2)
    merge(source,merged,0)
    assert source.evaluate("()=>Object.values(JSON.parse(localStorage['bhaasa.progress.fr.v2']).items)[0].attempts===2")
    assert source.evaluate("()=>JSON.parse(localStorage['bhaasa.ml-words.v1']).from===2")
    source.goto(url.replace('#progress','#audio'))
    expect(source.locator('.clip-row').filter(has_text='merged')).to_have_count(1)
    assert not errors,errors
    browser.close()
print('Encrypted transfer passed')
