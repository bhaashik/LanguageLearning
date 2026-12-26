"""Check every main destination and the recording shortcuts without network credentials."""
import os, shutil
from playwright.sync_api import sync_playwright, expect

base = os.getenv('BHAASA_URL', 'http://127.0.0.1:4312/').rstrip('/') + '/'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    for language in ['ml', 'fr']:
        page = browser.new_page()
        page.add_init_script(f"localStorage.setItem('bhaasa.language','{language}')")
        page.goto(base)
        for width in [360, 768, 1280]:
            page.set_viewport_size({'width': width, 'height': 740})
            picker = page.locator('#page-choice')
            for route in page.locator('nav a').evaluate_all('links=>links.map(a=>a.hash.slice(1))') + ['about']:
                if width == 360:
                    picker.select_option(route)
                else:
                    page.locator(f'.sidebar a[href="#{route}"]').first.click()
                page.wait_for_function('r=>document.body.dataset.route===r', arg=route, timeout=3000)
                expect(page.locator('main h1').first).to_be_visible()
                assert page.evaluate('document.body.scrollWidth<=innerWidth'), (language,width,route)
            page.evaluate("location.hash='library/phonetics'")
            expect(page.locator('.library-tools')).to_be_visible()
            for panel in ['splitter','clip-review','repository-panel']:
                button = page.locator(f'[data-panel="{panel}"]')
                if language == 'fr' and panel != 'splitter':
                    expect(button).to_have_count(0)
                    continue
                button.click()
                expect(page.locator(f'#{panel} > summary')).to_be_focused()
            print(language, width, 'passed')
        page.close()
