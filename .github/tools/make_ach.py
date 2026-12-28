"""Makes site/ach.js, site/ach/*.png and the order in pages.sql from the game's achievements.json. Run again whenever that list changes."""
import json,re,io,base64,pathlib
from PIL import Image
from playwright.sync_api import sync_playwright
R=pathlib.Path(__file__).resolve().parent;G=R.parent/'witches-and-wizards-source'
L=json.loads((G/'reference/achievements.json').read_text());ids=[a['id'] for a in L]
assert len(set(ids))==len(ids) and all(re.fullmatch('[a-z0-9]{2,24}',i) for i in ids)
(R/'site/ach.js').write_text("// the game's achievements: name, how to get it, and icon (ach/). Made by make_ach.py from the game's reference/achievements.json\nconst ACH = {\n"+',\n'.join(f"  {a['id']}: {json.dumps([a['name'],a['how'],a['icon']],ensure_ascii=False)}" for a in L)+'\n};\n')
p=R/'pages.sql';s=p.read_text();s,n=re.subn(r"select array\[[^\]]*\]::text\[\] -- order","select array["+','.join(f"'{i}'" for i in ids)+"]::text[] -- order",s);assert n==1;p.write_text(s)
h=(G/'index.html').read_text();AT="window.claude?.hot?.snapshot?.(";assert h.count(AT)==1;h=h.replace(AT,"window.__x={cvs,icons};"+AT);U='https://jessle101.github.io/w/'
D=R/'site/ach';D.mkdir(exist_ok=True)
for f in D.glob('*.png'):f.unlink()
with sync_playwright() as w:
    b=w.chromium.launch(executable_path='/opt/pw-browsers/chromium-1243/chrome-linux64/chrome');c=b.new_context(device_scale_factor=2);g=c.new_page()
    c.route('**/*',lambda r:r.fulfill(body=h,content_type='text/html') if r.request.url==U else r.fulfill(status=404));g.goto(U);g.wait_for_timeout(2500)
    for k,u in g.evaluate("""K=>{const d=document.createElement('div');document.body.append(d);d.innerHTML=K.map(k=>__x.cvs(k,72,72)).join('');__x.icons(d);return [...d.children].map((c,i)=>[K[i],c.toDataURL()])}""",sorted({a['icon'] for a in L})):
        im=Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBA');bb=im.getbbox();assert bb,k;im=im.crop(bb);im.thumbnail((96,96));q=Image.new('RGBA',(96,96));q.paste(im,((96-im.width)//2,(96-im.height)//2));q.save(D/f'{k}.png')
print(len(L),'achievements',len(list(D.iterdir())),'icons')
