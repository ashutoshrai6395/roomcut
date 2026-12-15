from pathlib import Path
from html import escape
from zipfile import ZipFile, ZIP_DEFLATED
files='README.md audio.js app.js recorder.js index.html test.cjs guide.html sample.py package.py'.split()
page="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>RoomCut | Source</title><style>body{max-width:1040px;margin:36px auto;padding:0 5%;font:16px/1.55 system-ui;color:#182138}a{color:#4834bd}nav{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}details{border-top:1px solid #ddd}summary{padding:14px 0;font-weight:600;cursor:pointer}pre{padding:20px;background:#171a31;color:#e2e5ff;border-radius:14px;overflow:auto;font:14px/1.55 monospace;white-space:pre-wrap;overflow-wrap:anywhere}</style>
<nav><a href="./">RoomCut editor</a><a href="guide.html">Project notes</a><a href="source.zip" download>Download ZIP</a></nav>
<h1>Source files</h1><p>Start with audio.js for the pause detection and duration algorithm.</p>"""
for name in files:
    page+='<details'+(' open' if name=='README.md' else '')+'><summary>'+name+'</summary><pre>'+escape(Path(name).read_text())+'</pre></details>'
Path('code.html').write_text(page+'</html>')
with ZipFile('source.zip','w',ZIP_DEFLATED) as archive:
    for name in files+['take.wav','hesitation.wav','code.html']: archive.write(name)
