"""Makes site/pics/<achievement>.png with make_pics.js."""
import subprocess,tempfile,pathlib
from PIL import Image
R=pathlib.Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as t:
    subprocess.run(['node',str(R/'make_pics.js'),t],check=True)
    for f in sorted(pathlib.Path(t).iterdir()):Image.frombytes('RGBA',(36,36),f.read_bytes()).convert('RGB').resize((216,216),0).save(R/f'site/pics/{f.stem}.png')
# small copies for the game, which loads no picture files
import base64,io,json
o={}
for k in 'lightweight knighted monsterslayer heavyweight bosshunter dragonshoard houseloses magnumopus mastersdegree onewizardarmy medalist flawless finalefury laststanding grandduelist'.split():
    b=io.BytesIO();Image.open(R/f'site/pics/{k}.png').resize((36,36),0).save(b,'PNG',optimize=True);o[k]='data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
(R/'pics36.json').write_text(json.dumps(o,indent=1))
