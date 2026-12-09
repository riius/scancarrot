import asyncio, os, sys, subprocess, json, zipfile
import cv2, numpy as np
from playwright.async_api import async_playwright

B = os.environ.get('BASE', 'http://127.0.0.1:8787')
OUT = '/home/claude/scancarrot/test/out'
os.makedirs(OUT, exist_ok=True)
det = cv2.QRCodeDetector()

import zxingcpp
def decode(path):
    img = cv2.imread(path)
    if img is None: return None
    r = zxingcpp.read_barcodes(img)
    return r[0].text if r else None

async def main():
    errors = []
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await br.new_context(viewport={'width': 1360, 'height': 900}, accept_downloads=True)
        pg = await ctx.new_page()
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(B + '/')
        await pg.evaluate("localStorage.clear()")
        await pg.reload()
        await pg.wait_for_selector('#qrOut svg')
        await pg.wait_for_function("document.querySelector('#verify').classList.contains('ok') || document.querySelector('#verify').classList.contains('bad')", timeout=10000)
        print('verify:', await pg.text_content('#verify'))
        await pg.screenshot(path=f'{OUT}/desktop.png')
        await pg.screenshot(path=f'{OUT}/desktop_full.png', full_page=True)

        # apply restaurant template with logo + gradient, then export every format
        await pg.click('.tab[data-tab=style]')
        await pg.click('.tpl[data-tpl=menu]')
        await pg.wait_for_timeout(900)
        print('verify (restaurant tpl):', await pg.text_content('#verify'))
        await pg.screenshot(path=f'{OUT}/style_tab.png')
        expected = 'https://example.com/menu'
        results = {}
        for fmt in ['png', 'jpg', 'webp', 'svg', 'pdf', 'eps']:
            async with pg.expect_download() as d:
                await pg.click(f'.fmt[data-fmt={fmt}]')
            dl = await d.value
            path = f'{OUT}/code.{fmt}'
            await dl.save_as(path)
            results[fmt] = os.path.getsize(path)
        async with pg.expect_download() as d:
            await pg.click('#dlAll')
        dl = await d.value; await dl.save_as(f'{OUT}/all.zip')
        print('sizes:', results)
        print('zip:', zipfile.ZipFile(f'{OUT}/all.zip').namelist())

        # decode rasters
        for f in ['png', 'jpg']:
            print(f, 'decodes:', decode(f'{OUT}/code.{f}') == expected)
        # webp -> png via cv2
        print('webp decodes:', decode(f'{OUT}/code.webp') == expected)
        # svg -> render in browser
        svg = open(f'{OUT}/code.svg').read()
        sp = await ctx.new_page()
        await sp.set_content(f'<body style="margin:0;background:#fff">{svg.replace("<svg ", "<svg width=900 ")}</body>')
        await sp.screenshot(path=f'{OUT}/svg_render.png', full_page=True)
        print('svg decodes:', decode(f'{OUT}/svg_render.png') == expected)
        # pdf -> poppler render
        subprocess.run(['pdftoppm', '-png', '-r', '220', '-singlefile', f'{OUT}/code.pdf', f'{OUT}/pdf_render'], check=True)
        print('pdf decodes:', decode(f'{OUT}/pdf_render.png') == expected)
        print(subprocess.run(['pdfinfo', f'{OUT}/code.pdf'], capture_output=True, text=True).stdout.splitlines()[-4:])

        # style sweep: every dot style x eye combos must pass in-browser verify
        await pg.click('.tab[data-tab=style]')
        bad = []
        for dots in ['square', 'rounded', 'dots', 'soft', 'classy', 'diamond', 'vbars', 'hbars']:
            await pg.click(f'.sw[data-set=dots][data-v={dots}]')
            await pg.wait_for_function("!document.querySelector('#verify').classList.contains('wait')", timeout=8000)
            if 'ok' not in await pg.get_attribute('#verify', 'class'): bad.append(dots)
        print('dot styles failing verify:', bad)
        for f in ['box-top', 'pill-bottom', 'caption', 'none']:
            await pg.click('.tab[data-tab=extras]')
            await pg.click(f'.sw[data-set=frame][data-v={f}]')
            await pg.wait_for_timeout(700)
            print('frame', f, await pg.text_content('#verify'))
        await pg.screenshot(path=f'{OUT}/extras_tab.png')

        # static types
        await pg.click('.tab[data-tab=content]')
        for t in ['wifi', 'vcard', 'event', 'email', 'sms', 'geo', 'text', 'phone']:
            await pg.click(f'.chip[data-type={t}]')
            await pg.wait_for_function("!document.querySelector('#verify').classList.contains('wait')", timeout=8000)
            print('type', t, await pg.text_content('#verify'), '|', await pg.text_content('#meta'))

        # dynamic flow with dev sign-in
        await pg.click('.mode[data-mode=dynamic]')
        await pg.wait_for_timeout(300)
        print('dyn button:', await pg.text_content('#createDyn'), '|', await pg.text_content('#dynHint'))
        await pg.click('#createDyn')
        import time; await pg.fill('#email', f'owner{int(time.time())}@example.com')
        await pg.click('#signinBtn')
        await pg.wait_for_selector('#signinMsg a')
        link = await pg.get_attribute('#signinMsg a', 'href')
        await pg.goto(link)
        await pg.wait_for_selector('#dashboard:not([hidden])')
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=f'{OUT}/dash_empty.png')
        await pg.click('#newDyn')
        await pg.wait_for_timeout(400)
        await pg.click('#createDyn')
        await pg.wait_for_selector('#editingBar:not([hidden])', timeout=8000)
        short = await pg.text_content('#editingLink')
        print('created:', short)
        await pg.wait_for_function("document.querySelector('#verify').classList.contains('ok')", timeout=8000)
        async with pg.expect_download() as d:
            await pg.click('.fmt[data-fmt=png]')
        dl = await d.value; await dl.save_as(f'{OUT}/dyn.png')
        dec = decode(f'{OUT}/dyn.png')
        print('dynamic png decodes to short link:', dec, dec and dec.endswith(short.split('/')[-1]))
        # scan it
        r = await ctx.request.get(dec.replace('localhost','127.0.0.1'), max_redirects=0, headers={'user-agent': 'Mozilla/5.0 (iPhone) Safari/604.1'})
        print('scan ->', r.status, r.headers.get('location'))
        await pg.screenshot(path=f'{OUT}/dyn_created.png')
        await pg.goto(B + '/#dashboard'); await pg.wait_for_selector('.code')
        await pg.wait_for_timeout(400)
        await pg.click('[data-act=stats]')
        await pg.wait_for_selector('.kpi')
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=f'{OUT}/stats.png')
        await pg.keyboard.press('Escape')
        await pg.screenshot(path=f'{OUT}/dash.png')

        # mobile
        m = await br.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        m.on('pageerror', lambda e: errors.append('mobile: ' + str(e)))
        await m.goto(B + '/')
        await m.wait_for_selector('#qrOut svg'); await m.wait_for_timeout(800)
        await m.screenshot(path=f'{OUT}/mobile.png')
        sw = await m.evaluate('document.documentElement.scrollWidth')
        print('mobile scrollWidth', sw)
        await br.close()
    print('ERRORS:', errors)

asyncio.run(main())
