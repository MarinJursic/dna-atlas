"""Write a self-contained offline edition with local typefaces and data."""
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
viewer_shell = (ROOT / 'index.html').read_text()
favicon = base64.b64encode((ROOT / 'favicon.png').read_bytes()).decode('ascii')
viewer_shell = re.sub(r'<!-- Online metadata -->.*?<!-- End online metadata -->',
                      f'<link rel="icon" type="image/png" href="data:image/png;base64,{favicon}">\n'
                      '  <meta name="robots" content="noindex">',
                      viewer_shell, count=1, flags=re.DOTALL)
css = (ROOT / 'src/style.css').read_text()
def font_data(m):
    data = (ROOT / 'src' / m[1]).read_bytes()
    return 'url(data:font/woff2;base64,' + base64.b64encode(data).decode() + ')'
css = re.sub(r'url\((fonts/[^)]+)\)', font_data, css)
viewer_shell = viewer_shell.replace('<link rel="stylesheet" href="src/style.css">', '<style>\n'+css+'</style>')
strand_css = (ROOT / 'src/strands.css').read_text()
strand_link = '<link rel="stylesheet" href="src/strands.css">'
script_tag = re.search(r'<script type="module" src="src/viewer.js"[^>]*></script>', viewer_shell)[0]
scene_code = (ROOT / "src/strand-scene.js").read_text().replace("export const ", "const ").replace("export function ", "function ")
model_code = (ROOT / "src/strand-model.js").read_text().replace("export const ", "const ")
scene_code = model_code + "\n" + scene_code.replace('import { dnaModel } from "./strand-model.js";', '')
spiral_code = (ROOT / "src/spiral.js").read_text().replace("export function ", "function ")
scene_code = spiral_code + "\n" + scene_code.replace('import { makeSpiral, spiralGL } from "./spiral.js";', '')
scene_code = scene_code.replace('import { referenceIndex } from "./reference.js";', '')
strand_code = (ROOT / "src/strands.js").read_text().replace('import { makeStrandScene, sceneColors, elementColors } from "./strand-scene.js";', '')
alignment_import = 'import { mountAlignmentStrip } from "./alignment-strip.js";'
alignment_code = (ROOT / "src/alignment-strip.js").read_text().replace('import { compareColumn } from "./reference.js";', '')
strand_code = strand_code.replace(alignment_import, alignment_code)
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
viewer = (ROOT / 'src/viewer.js').read_text()
for statement in ('import { createAtlasLoader } from "./loading.js";', 'import { mountStrands } from "./strands.js";'):
    app = app.replace(statement, '')
    viewer = viewer.replace(statement, '')
code += '\n' + loading_code + '\n' + match_code + '\n' + strand_code + '\n'

def catalogs(*names):
    contents = ''
    for name in names:
        payload = (ROOT / f'data/{name}.json').read_text().replace('<', r'\u003c')
        contents += f'<script type="application/json" id="data-{name}">{payload}</script>\n'
    return contents

viewer_catalogs = catalogs('strand-windows', 'strand-references', 'transfer', 'species-windows', 'vertebrate-windows')
research_catalogs = catalogs('atlas', 'results', 'study', 'predictions', 'sight', 'sight-chapters')
for media, mime in (("src/sight/eye.jpg", "image/jpeg"), ("outputs/Sight-explainer.mp4", "video/mp4"),
                    ("outputs/Sight-captions.vtt", "text/vtt")):
    payload = base64.b64encode((ROOT / media).read_bytes()).decode("ascii")
    research_catalogs += f'<script type="text/plain" id="sight-media-{media}">data:{mime};base64,{payload}</script>\n'
licenses = ''
for license_file in sorted((ROOT / 'src/fonts').glob('*OFL.txt')):
    licenses += '<script type="text/plain" class="font-license">'+license_file.read_text()+'</script>\n'

header, footer = (ROOT / 'scripts/research-shell.html').read_text().split('<!-- research main -->\n')
match_css = (ROOT / 'src/matches.css').read_text()
html = viewer_shell.replace('<body data-page="strands">', '<body data-edition="research" data-page="matches">')
html = html.replace('  <main', header + '  <main', 1)
html = html.replace(strand_link, '<style>\n' + match_css + '\n' + strand_css + '</style>')
html = html.replace(script_tag, footer + viewer_catalogs + research_catalogs + licenses + '<script type="module">\n' + code + app + '</script>')
out = ROOT / 'outputs/Comparative-Chromosome-Atlas.html'
out.parent.mkdir(exist_ok=True)
out.write_text(html)
print(out.name, out.stat().st_size, 'bytes')

# The standalone viewer runs the public entry point with embedded catalogs.
sample = viewer_shell.replace(strand_link, '<style>\n' + strand_css + '</style>')
sample = sample.replace(script_tag, viewer_catalogs + licenses + '<script type="module">\n' + loading_code + '\n' + strand_code + '\n' + viewer + '</script>')
(ROOT / "outputs/Linked-DNA-strands.html").write_text(sample)
