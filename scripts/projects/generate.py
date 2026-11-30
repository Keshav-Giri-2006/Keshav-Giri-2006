"""PROJECTS.EXE prototype generator.

Reads the approved artwork in assets/projects/ (never modified), makes small
16:9 JPEG derivatives, and writes self-contained animated SVGs to assets/:
  projects-header.svg
  projects-tile-<slug>.svg   (one per project, each linked separately in README)
"""
import base64, io, pathlib
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
ART = ROOT / "assets" / "projects"
OUT = ROOT / "assets"

# Curated from the real repositories (names, languages, descriptions via `gh`).
PROJECTS = [
    dict(slug="chennai-flood-twin", repo="ChennaiFlood-Twin", lang="PYTHON",
         desc="AI urban flood digital twin + decision support", accent="#35e0f0",
         crop=None),
    dict(slug="dsa-interact", repo="dsa-interact", lang="HTML",
         desc="Gamified learning platform for DSA (HCI project)", accent="#b8a8ff",
         crop=None),
    dict(slug="mentormatch-ai", repo="mentormatch-ai", lang="JAVASCRIPT",
         desc="Matches teachers and students by learning style", accent="#ffb347",
         crop=(0, 80, 1536, 944)),
    dict(slug="seasentinel", repo="SeaSentinel", lang="JAVASCRIPT",
         desc="SIH 2025 attempt: ocean hazard alerts", accent="#4da3ff",
         crop=None),
]

BG, PANEL, LINE, DIM, MONO = "#04040d", "#080a1c", "#1a1f3d", "#7f86b5", \
    "'Courier New',Consolas,Menlo,monospace"
T = 16.0          # idle loop period (s)
BOOT_SEL = 3.2    # selector activates after the boot sequence
SLOT = 0.7        # each hop highlights a tile for 0.7s
W, H = 384, 282


def derivative(p):
    im = Image.open(ART / (p["slug"] + ".png")).convert("RGB")
    if p["crop"]:
        im = im.crop(p["crop"])
    im = im.resize((640, 360), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=80, optimize=True, progressive=True)
    return base64.b64encode(buf.getvalue()).decode(), len(buf.getvalue())


def sel_keyframes(i):
    """Opacity keyframes for tile i's selector. Tile i is hit at i*SLOT; tile 0
    is the featured tile: it is hit first, then holds after the sweep until
    the loop restarts."""
    n = len(PROJECTS)
    wins = [(0, SLOT), (n * SLOT, T)] if i == 0 else [(i * SLOT, (i + 1) * SLOT)]
    e = 0.012 / T * 100
    kf = {0: 0, 100: 0}
    for a, b in wins:
        pa, pb = a / T * 100, b / T * 100
        if pa > 0:
            kf[round(pa - e, 3)] = 0
        kf[round(pa, 3)] = 1
        if pb >= 100:
            kf[100] = 1
        else:
            kf[round(pb - e, 3)] = 1
            kf[round(pb, 3)] = 0
    if i == 0:
        kf[0] = 1  # loop seam: featured stays lit across the restart
    return "".join(f"{k:g}%{{opacity:{v}}}" for k, v in sorted(kf.items()))


def notch(x, y, w, h, n):
    return (f"{x+n},{y} {x+w-n},{y} {x+w-n},{y+n} {x+w},{y+n} {x+w},{y+h-n} "
            f"{x+w-n},{y+h-n} {x+w-n},{y+h} {x+n},{y+h} {x+n},{y+h-n} {x},{y+h-n} "
            f"{x},{y+n} {x+n},{y+n}")


def tile(i, p):
    b64, size = derivative(p)
    a = p["accent"]
    sx0, sy0, sx1, sy1 = 9, 23, W - 9, 235   # selector box
    ax, ay, aw, ah = 16, 30, 352, 198        # art
    br = 14                                   # bracket arm
    corners = ""
    for (cx, cy, dx, dy) in [(sx0, sy0, 1, 1), (sx1, sy0, -1, 1),
                             (sx0, sy1, 1, -1), (sx1, sy1, -1, -1)]:
        # horizontal arm, then vertical arm, sharing the corner pixel block
        hx = cx if dx > 0 else cx - br
        hy = cy if dy > 0 else cy - 3
        vx = cx if dx > 0 else cx - 3
        vy = cy if dy > 0 else cy - br
        corners += (f'<rect x="{hx}" y="{hy}" width="{br}" height="3"/>'
                    f'<rect x="{vx}" y="{vy}" width="3" height="{br}"/>')
    rv_delay = 1.3 + i * 0.35
    static_on = "1" if i == 0 else "0"
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="{p["repo"]}: {p["desc"]}. {p["lang"].title()}. Opens the repository.">
<title>{p["repo"]} - {p["desc"]}</title>
<style>
/* Settled-by-default; animations only run from hidden states (same technique as the Hero). Loop period {T:g}s. */
.rv{{animation:rv .7s linear {rv_delay:.2f}s backwards}}
.sw{{animation:swin .01s linear {BOOT_SEL}s backwards}}
.sel{{opacity:{static_on};animation:sel {T:g}s linear {BOOT_SEL}s infinite}}
.led{{animation:led 3.2s steps(1) {BOOT_SEL}s infinite}}
@keyframes rv{{0%{{opacity:0;transform:translateY(6px)}}18%{{opacity:.9}}30%{{opacity:.25}}48%{{opacity:1}}60%{{opacity:.55}}100%{{opacity:1;transform:translateY(0)}}}}
@keyframes swin{{0%{{opacity:0}}100%{{opacity:1}}}}
@keyframes sel{{{sel_keyframes(i)}}}
@keyframes led{{0%{{opacity:1}}60%{{opacity:.35}}80%{{opacity:1}}}}
@media (prefers-reduced-motion:reduce){{.rv,.sw,.sel,.led{{animation:none!important}}}}
</style>
<defs>
<pattern id="sl" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1.4" fill="#000" fill-opacity=".16"/></pattern>
<radialGradient id="vg" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>
</defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
<g class="rv">
<polygon points="{notch(1, 1, W-2, H-2, 6)}" fill="{PANEL}" stroke="{a}" stroke-opacity=".38" stroke-width="2"/>
<circle class="led" cx="20" cy="14" r="3.5" fill="{a}"/>
<text x="31" y="18" font-family="{MONO}" font-size="11" letter-spacing="2" fill="{DIM}">SLOT 0{i+1}/04</text>
<text x="{W-16}" y="18" text-anchor="end" font-family="{MONO}" font-size="11" letter-spacing="2" fill="{a}">[ {p["lang"]} ]</text>
<image x="{ax}" y="{ay}" width="{aw}" height="{ah}" preserveAspectRatio="xMidYMid slice" href="data:image/jpeg;base64,{b64}"/>
<rect x="{ax}" y="{ay}" width="{aw}" height="{ah}" fill="url(#sl)"/>
<rect x="{ax}" y="{ay}" width="{aw}" height="{ah}" fill="url(#vg)"/>
<rect x="{ax}" y="{ay}" width="{aw}" height="{ah}" fill="none" stroke="{a}" stroke-opacity=".55" stroke-width="1.5"/>
<rect x="16" y="238" width="352" height="1.5" fill="{LINE}"/>
<text x="16" y="260" font-family="{MONO}" font-size="17" font-weight="700" letter-spacing="1.5" fill="#fff">{p["repo"]}</text>
<text x="16" y="275" font-family="{MONO}" font-size="10" letter-spacing=".5" fill="{DIM}">{p["desc"]}</text>
<text x="{W-16}" y="260" text-anchor="end" font-family="{MONO}" font-size="11" letter-spacing="2" fill="{a}">OPEN &#9654;</text>
</g>
<g class="sw"><g class="sel">
<rect x="{sx0+3}" y="{sy0+3}" width="{sx1-sx0-6}" height="{sy1-sy0-6}" fill="none" stroke="{a}" stroke-opacity=".5" stroke-width="3"/>
<rect x="{ax}" y="{ay}" width="{aw}" height="{ah}" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.5"/>
<g fill="{a}">{corners}</g>
</g></g>
</svg>
''', size


def header():
    cov = lambda y, d: (
        f'<rect class="cv" style="animation:cv .7s steps(22) {d}s backwards" x="436" y="{y}" width="330" height="20" fill="{PANEL}"/>')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 780 112" width="780" height="112" role="img" aria-label="PROJECTS.EXE, arcade select. Four projects loaded. Click a cartridge to open its repository.">
<title>PROJECTS.EXE - Arcade Select</title>
<style>
/* One-shot boot about 3.2s, then a blinking cursor. Base styles are the final static header. */
.pw{{animation:pw .9s linear .2s backwards}}
.cur{{animation:cur 1.1s steps(1) 3.2s infinite}}
@keyframes pw{{0%{{opacity:0}}20%{{opacity:.9}}32%{{opacity:.2}}50%{{opacity:1}}62%{{opacity:.5}}100%{{opacity:1}}}}
@keyframes cv{{0%{{transform:translateX(0)}}100%{{transform:translateX(340px)}}}}
@keyframes cur{{0%{{opacity:1}}50%{{opacity:0}}}}
.cv{{transform:translateX(340px)}}
@media (prefers-reduced-motion:reduce){{.pw,.cur,.cv{{animation:none!important}}}}
</style>
<rect width="780" height="112" fill="{BG}"/>
<polygon points="7,1 773,1 773,7 779,7 779,105 773,105 773,111 7,111 7,105 1,105 1,7 7,7" fill="{PANEL}" stroke="#35e0f0" stroke-opacity=".4" stroke-width="2"/>
<g class="pw">
<text x="26" y="58" font-family="{MONO}" font-size="40" font-weight="700" letter-spacing="4" fill="#35e0f0">PROJECTS.EXE</text>
<text x="28" y="84" font-family="{MONO}" font-size="14" letter-spacing="6" fill="#b8a8ff">ARCADE SELECT</text>
<rect x="28" y="94" width="236" height="2" fill="#ef0107" fill-opacity=".85"/>
</g>
<g font-family="{MONO}" font-size="13" letter-spacing="1">
<text x="440" y="34" fill="{DIM}">&gt; LOADING ARCADE SELECT ...... <tspan fill="#3ddc84">OK</tspan></text>
<text x="440" y="56" fill="{DIM}">&gt; 4 CARTRIDGES FOUND ......... <tspan fill="#3ddc84">OK</tspan></text>
<text x="440" y="78" fill="#b8a8ff">&gt; SELECTOR READY</text>
<rect class="cur" x="590" y="67" width="8" height="13" fill="#35e0f0"/>
<text x="440" y="100" font-size="10" letter-spacing="2" fill="{DIM}">CLICK A CARTRIDGE TO OPEN ITS REPO</text>
</g>
<clipPath id="cc"><rect x="430" y="0" width="338" height="112"/></clipPath>
<g clip-path="url(#cc)">
{cov(18, 1.0)}
{cov(40, 1.8)}
{cov(62, 2.6)}
</g>
</svg>
'''


if __name__ == "__main__":
    (OUT / "projects-header.svg").write_text(header(), encoding="utf-8", newline="\n")
    for i, p in enumerate(PROJECTS):
        svg, sz = tile(i, p)
        f = OUT / f"projects-tile-{p['slug']}.svg"
        f.write_text(svg, encoding="utf-8", newline="\n")
        print(f.name, f"{f.stat().st_size/1024:.0f} KB (jpeg {sz/1024:.0f} KB)")
