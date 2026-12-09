"""Write a self-contained offline edition with local typefaces and data."""
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'index.html').read_text()
css = (ROOT / 'src/style.css').read_text()
def font_data(m):
    data = (ROOT / 'src' / m[1]).read_bytes()
    return 'url(data:font/woff2;base64,' + base64.b64encode(data).decode() + ')'
css = re.sub(r'url\((fonts/[^)]+)\)', font_data, css)
html = html.replace('<link rel="stylesheet" href="src/style.css">', '<style>\n'+css+'</style>')
match_css = (ROOT / 'src/matches.css').read_text()
html = html.replace('<link rel="stylesheet" href="src/matches.css">', '<style>\n'+match_css+'</style>')
strand_css = (ROOT / 'src/strands.css').read_text()
html = html.replace('<link rel="stylesheet" href="src/strands.css">', '<style>\n'+strand_css+'</style>')
scene_code = (ROOT / "src/strand-scene.js").read_text().replace("export const ", "const ").replace("export function ", "function ")
model_code = (ROOT / "src/strand-model.js").read_text().replace("export const ", "const ")
scene_code = model_code + "\n" + scene_code.replace('import { dnaModel } from "./strand-model.js";', '')
spiral_code = (ROOT / "src/spiral.js").read_text().replace("export function ", "function ")
scene_code = spiral_code + "\n" + scene_code.replace('import { makeSpiral, spiralGL } from "./spiral.js";', '')
scene_code = scene_code.replace('import { referenceIndex } from "./reference.js";', '')
strand_code = (ROOT / "src/strands.js").read_text().replace('import { makeStrandScene, sceneColors, elementColors } from "./strand-scene.js";', '')
species_code = (ROOT / "src/species.js").read_text().replace("export const ", "const ").replace("export function ", "function ")
images = {p.stem: "data:image/svg+xml;base64," + base64.b64encode(p.read_bytes()).decode() for p in (ROOT / "src/species").glob("*.svg")}
strand_code = strand_code.replace('import { strandNames, strandCatalog } from "./species.js";', species_code)
strand_code = "const animalImages = " + json.dumps(images, sort_keys=True) + ";\n" + strand_code.replace('src/species/${key}.svg', '${animalImages[key]}')
reference_code = (ROOT / "src/reference.js").read_text().replace("export const ", "const ").replace("export function ", "function ")
strand_code = re.sub(r'import\s*\{[^}]+\}\s*from "\./reference\.js";', '', strand_code)
strand_code = reference_code + "\n" + scene_code + "\n" + strand_code.replace("export function ", "function ")
code = (ROOT / 'src/geometry.js').read_text().replace('export function ', 'function ')
app = re.sub(r"""\Aimport\s*\{[^}]+\}\s*from\s*['"]\./geometry\.js['"];\s*""",
             "", (ROOT / "src/app.js").read_text(), count=1)
match_code = (ROOT / 'src/matches.js').read_text().replace('export function ', 'function ')
app = app.replace('import { mountMatches } from "./matches.js";', '')
loading_code = (ROOT / 'src/loading.js').read_text().replace("export function ", "function ")
app = app.replace('import { createAtlasLoader } from "./loading.js";', '')
app = app.replace('import { mountStrands } from "./strands.js";', '')
code += '\n' + loading_code + '\n' + match_code + '\n' + strand_code + '\n'
data = ''
for key in ('atlas','results','study','predictions','transfer','sight','sight-chapters','strand-windows','strand-references','species-windows'):
    payload = (ROOT / f'data/{key}.json').read_text().replace('<', r'\u003c')
    data += f'<script type="application/json" id="data-{key}">{payload}</script>\n'
for media, mime in (("src/sight/eye.jpg", "image/jpeg"), ("outputs/Sight-explainer.mp4", "video/mp4"),
                    ("outputs/Sight-captions.vtt", "text/vtt")):
    payload = base64.b64encode((ROOT / media).read_bytes()).decode("ascii")
    data += f'<script type="text/plain" id="sight-media-{media}">data:{mime};base64,{payload}</script>\n'
for license_file in sorted((ROOT / 'src/fonts').glob('*OFL.txt')):
    data += '<script type="text/plain" class="font-license">'+license_file.read_text()+'</script>\n'
app_tag = re.search(r'<script type="module" src="src/app.js"[^>]*></script>', html)[0]
html = html.replace(app_tag,
                    data + '<script type="module">\n'+code+app+'</script>')
out = ROOT / 'outputs/Comparative-Chromosome-Atlas.html'
out.parent.mkdir(exist_ok=True)
out.write_text(html)
print(out.name, out.stat().st_size, 'bytes')

# Single-file edition of the same viewer and its complete selectable catalog.
windows = json.loads((ROOT / "data/strand-windows.json").read_text())
records = {b["id"]: b for b in json.loads((ROOT / "data/transfer.json").read_text())["blocks"]
           if b["id"] in windows["starts"]}
windows["starts"] = {key: windows["starts"][key] for key in records}
sample = html[:html.index("<body ")].replace("<title>Comparative Chromosome Atlas</title>", "<title>Linked DNA strands</title>")
# Reuse the initial curtain markup from the public entry point.
sample += html[html.index('<body '):html.index('  <a class="skip"')]
sample += '<main id="main" aria-busy="true"><div id="view"></div></main>'
sample += '<script type="module">' + loading_code + "\n" + strand_code + '\nconst loader=createAtlasLoader(); try { mountStrands(document.querySelector("#view"),'
sample += json.dumps(windows) + ',' + (ROOT / "data/strand-references.json").read_text().strip() + ',' + json.dumps(records) + ',"TB0010",null,' + (ROOT / "data/species-windows.json").read_text().strip() + '); loader.finish(); } catch(e) { loader.fail(); console.error(e); }</script>'
sample += data[data.index('<script type="text/plain" class="font-license">'):] + '</body></html>'
(ROOT / "outputs/Linked-DNA-strands.html").write_text(sample)
