"""Exercise a regular or local pilot build without touching a learner profile."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from functools import partial
from playwright.sync_api import sync_playwright, expect
import shutil, os

server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory='dist'))
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    for lang in ['ml','fr']:
        p=browser.new_page(viewport={'width':360,'height':760})
        p.set_default_timeout(30000)
        p.on('pageerror',lambda e:print(e))
        p.add_init_script(f"localStorage.setItem('bhaasa.language','{lang}')")
        p.goto(os.getenv("BHAASA_URL") or f'http://127.0.0.1:{server.server_port}/')
        p.click('a[href="#guided"]')
        p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
        p.wait_for_function('navigator.serviceWorker.controller!==null')
        p.context.set_offline(True)
        first=p.inner_text('.guide h2')
        def action(key):
            p.click(f'[data-guide="{key}"]')
        action('show')
        action('miss')
        second=p.inner_text('.guide h2')
        assert first!=second
        action('due')
        expect(p.locator('.guide h2')).to_have_text(first)
        action('show')
        p.reload()
        action('hit')
        expect(p.locator('.guide h2')).to_have_text(second)
        for _ in range(4):
            action('show')
            action('hit')
        expect(p.locator('#guide-unit')).to_have_value('5')
        p.click('main a[href="#learn"]')
        p.click('a[href="#guided"]')
        expect(p.locator('#guide-unit')).to_have_value('5')
        for width in [360,768,1280]:
            p.set_viewport_size({'width':width,'height':750})
            assert p.evaluate('document.body.scrollWidth<=innerWidth')
        p.select_option('#guide-unit','45')
        action('back')
        expect(p.locator('#guide-unit')).to_have_value('40')
        p.click('main a[href="#learn"]')
        p.click('a[href="#path"]')
        def step(key):
            p.click(f'[data-path="{key}"]')
        first=p.inner_text('.guide h2')
        step('show')
        step('miss')
        second=p.inner_text('.guide h2')
        step('due')
        expect(p.locator('.guide h2')).to_have_text(first)
        step('show')
        p.reload()
        step('hit')
        expect(p.locator('.guide h2')).to_have_text(second)
        p.select_option('#path-lesson','1')
        step('back')
        expect(p.locator('#path-lesson')).to_have_value('0')
        step('show')
        step('hit')
        expect(p.locator('#path-lesson')).to_have_value('1')
        for width in [360,768,1280]:
            p.set_viewport_size({'width':width,'height':750})
            assert p.evaluate('document.body.scrollWidth<=innerWidth')
        p.click('main a[href="#learn"]')
        p.click('a[href="#guided"]')
        expect(p.locator('#guide-unit')).to_have_value('40')
        p.close()
        print(lang,'offline recall, review, unit transition and bookmark passed')
server.shutdown()
