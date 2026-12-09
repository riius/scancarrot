import asyncio, base64, zxingcpp, cv2, numpy as np
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await br.new_page(); await pg.goto('http://127.0.0.1:8787/'); await pg.wait_for_function('window.ZXingWASM && window.QRE')
        res = await pg.evaluate('''async () => {
          const out=[]; const payloads=['https://example.com/menu','WIFI:T:WPA;S:Cafe Guest;P:espresso2026;;','tel:+15125550142','BEGIN:VCALENDAR\\nVERSION:2.0\\nBEGIN:VEVENT\\nSUMMARY:Grand opening party\\nDTSTART:20270314T180000\\nDTEND:20270314T210000\\nLOCATION:Bluebird Cafe\\nEND:VEVENT\\nEND:VCALENDAR'];
          const logo={src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#111"/></svg>'),w:240,h:240};
          for (const dots of ['square','rounded','dots','soft','classy','diamond','vbars','hbars'])
           for (const eye of ['square','leaf','circle'])
            for (const lg of [0,1])
             for (const pl of payloads) {
              const sc=QRE.build(pl,Object.assign({},QRE.DEFAULTS,{dots,eyeOuter:eye,eyeInner:eye==='leaf'?'leaf':'circle',logo:lg?logo:null}));
              const v=await QRE.verify(sc)||{ok:false};
              const cv=await (async()=>{const svg=QRE.toSVG(sc,{px:600});const u=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));const i=new Image();await new Promise(r=>{i.onload=r;i.src=u});const c=document.createElement('canvas');c.width=600;c.height=600;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,600,600);x.drawImage(i,0,0,600,600);return c})();
              out.push({dots,eye,lg,pl:pl.slice(0,12),js:v.ok,png:cv.toDataURL('image/png')});
             }
          return out;}''')
        bad_js=0; bad_zx=0; rows=[]
        for r in res:
            im=cv2.imdecode(np.frombuffer(base64.b64decode(r['png'].split(',')[1]),np.uint8),1)
            zx=bool(zxingcpp.read_barcodes(im))
            if not r['js']: bad_js+=1
            if not zx: bad_zx+=1
            if not r['js'] or not zx: rows.append((r['dots'],r['eye'],r['lg'],r['pl'],'js' if r['js'] else 'JS-FAIL','zx' if zx else 'ZX-FAIL'))
        print(len(res),'combos; jsQR fails',bad_js,'zxing fails',bad_zx)
        for x in rows: print(x)
        await br.close()
asyncio.run(main())
