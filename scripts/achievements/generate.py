"""ACHIEVEMENT.ARCHIVE prototype generator (standalone, not wired into the README).

Embeds the official, unaltered GitHub badge PNGs (art/) as base64 and writes to out/:
  achievement-archive.svg / -narrow.svg               animated, one-shot
  achievement-archive-static.svg / -narrow-static.svg final state, no animation
"""
import base64, pathlib

HERE = pathlib.Path(__file__).resolve().parent
ART, OUT = HERE / "art", HERE / "out"
MONO = "'Courier New',Consolas,Menlo,monospace"
BADGES = [("PULL SHARK", "pull-shark.png"), ("YOLO", "yolo.png")]
B64 = {f: base64.b64encode((ART / f).read_bytes()).decode() for _, f in BADGES}

# start time (s) of each one-shot step
T_L1, T_L2, T_CUR = 0.3, 0.9, 1.7
T_PED, T_IMG = (1.7, 2.4), (2.1, 2.8)


def clip(x, y, w, h, c):
    """Clipped-corner rectangle polygon points."""
    return (f"{x+c},{y} {x+w-c},{y} {x+w},{y+c} {x+w},{y+h-c} "
            f"{x+w-c},{y+h} {x+c},{y+h} {x},{y+h-c} {x},{y+c}")


def build(narrow, animate):
    if narrow:
        W, H, ts, ss, bs, pw, gap, ph = 340, 292, 20, 10, 96, 148, 12, 46
        title_ls, sub_ls, cap, boot, bx, top = 3, 5, 12, 11, 62, 38
    else:
        W, H, ts, ss, bs, pw, gap, ph = 780, 336, 28, 12, 124, 224, 44, 52
        title_ls, sub_ls, cap, boot, bx, top = 4, 6, 14, 12, 282, 52
    cx = W / 2
    bw = 7.2 * boot / 12 + 1  # approx monospace advance incl. letter-spacing
    y_title = top
    y_sub = top + (22 if narrow else 24)
    y_red = y_sub + 12
    y_l1 = y_red + (26 if narrow else 30)
    y_l2 = y_l1 + (18 if narrow else 20)
    y_div = y_l2 + (16 if narrow else 20)
    plate_y = H - 18 - ph
    img_y = plate_y - bs + 14
    total = 2 * pw + gap
    x0 = (W - total) / 2
    css = ""
    if animate:
        css = f"""
.a1{{animation:fi .5s linear {T_L1}s backwards}}
.a2{{animation:fi .5s linear {T_L2}s backwards}}
.cur{{animation:cur 1.1s steps(1) {T_CUR}s infinite}}
.p0{{animation:pw .8s linear {T_PED[0]}s backwards}}
.p1{{animation:pw .8s linear {T_PED[1]}s backwards}}
.i0{{animation:fi .7s ease-out {T_IMG[0]}s backwards}}
.i1{{animation:fi .7s ease-out {T_IMG[1]}s backwards}}
.h0{{animation:hl 1.3s ease-out {T_IMG[0]}s backwards}}
.h1{{animation:hl 1.3s ease-out {T_IMG[1]}s backwards}}
@keyframes fi{{0%{{opacity:0}}100%{{opacity:1}}}}
@keyframes pw{{0%{{opacity:0}}20%{{opacity:.9}}34%{{opacity:.2}}52%{{opacity:1}}64%{{opacity:.55}}100%{{opacity:1}}}}
@keyframes hl{{0%{{opacity:0}}35%{{opacity:.55}}100%{{opacity:.12}}}}
@keyframes cur{{0%{{opacity:1}}50%{{opacity:0}}}}
@media (prefers-reduced-motion:reduce){{.a1,.a2,.cur,.p0,.p1,.i0,.i1,.h0,.h1{{animation:none!important}}}}"""
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" '
           f'aria-label="ACHIEVEMENT.ARCHIVE, unlocked record. Two records found: GitHub achievements Pull Shark and YOLO.">',
           "<title>ACHIEVEMENT.ARCHIVE - Unlocked Record</title>",
           f"<style>text{{font-family:{MONO}}}.cur{{fill:#35e0f0}}{css}</style>",
           "<defs>",
           '<radialGradient id="hg"><stop offset="0" stop-color="#35e0f0" stop-opacity=".55"/>'
           '<stop offset="1" stop-color="#35e0f0" stop-opacity="0"/></radialGradient>',
           '<pattern id="ln" width="4" height="4" patternUnits="userSpaceOnUse">'
           '<rect width="4" height="1" fill="#b8a8ff" fill-opacity=".035"/></pattern>',
           "</defs>",
           f'<rect width="{W}" height="{H}" fill="#04040d"/>',
           f'<polygon points="{clip(1,1,W-2,H-2,6)}" fill="#080a1c" stroke="#35e0f0" stroke-opacity=".4" stroke-width="2"/>',
           f'<polygon points="{clip(1,1,W-2,H-2,6)}" fill="url(#ln)"/>',
           f'<text x="{cx}" y="{y_title}" text-anchor="middle" font-size="{ts}" font-weight="700" letter-spacing="{title_ls}" fill="#35e0f0">ACHIEVEMENT.ARCHIVE</text>',
           f'<text x="{cx+sub_ls/2}" y="{y_sub}" text-anchor="middle" font-size="{ss}" letter-spacing="{sub_ls}" fill="#b8a8ff">UNLOCKED RECORD</text>',
           f'<rect x="{cx-60}" y="{y_red}" width="120" height="2" fill="#ef0107" fill-opacity=".85"/>',
           f'<g font-size="{boot}" letter-spacing="1">',
           f'<text class="a1" x="{bx}" y="{y_l1}" fill="#7f86b5">&gt; READING ARCHIVE ...... <tspan fill="#3ddc84">OK</tspan></text>',
           f'<text class="a2" x="{bx}" y="{y_l2}" fill="#b8a8ff">&gt; 2 RECORDS FOUND</text>',
           f'<rect class="cur" x="{bx + 17*bw + 4:.1f}" y="{y_l2-boot+2}" width="{boot*0.62:.1f}" height="{boot}"/>',
           "</g>",
           f'<line x1="{x0}" y1="{y_div}" x2="{x0+total}" y2="{y_div}" stroke="#35e0f0" stroke-opacity=".18"/>']
    for i, (name, f) in enumerate(BADGES):
        px = x0 + i * (pw + gap)
        mx = px + pw / 2
        out += [
            f'<g class="p{i}">',
            f'<polygon points="{clip(px,plate_y,pw,ph,8)}" fill="#04040d" stroke="#35e0f0" stroke-opacity=".7" stroke-width="1.5"/>',
            f'<line x1="{px+14}" y1="{plate_y+1.5}" x2="{px+pw-14}" y2="{plate_y+1.5}" stroke="#35e0f0" stroke-width="2"/>',
            f'<rect x="{px+10}" y="{plate_y+ph-7}" width="{pw-20}" height="1.5" fill="#b8a8ff" fill-opacity=".35"/>',
            f'<text x="{mx+1.5}" y="{plate_y+ph/2-1}" text-anchor="middle" font-size="{cap}" font-weight="700" letter-spacing="3" fill="#f2f2ff">{name}</text>',
            f'<text x="{mx+1.5}" y="{plate_y+ph/2+(13 if narrow else 15)}" text-anchor="middle" font-size="{8 if narrow else 10}" letter-spacing="3" fill="#b8a8ff">[ UNLOCKED ]</text>',
            "</g>",
            f'<ellipse class="h{i}" cx="{mx}" cy="{img_y+bs/2}" rx="{bs*0.72:.1f}" ry="{bs*0.62:.1f}" fill="url(#hg)" opacity=".12"/>',
            f'<image class="i{i}" x="{mx-bs/2}" y="{img_y}" width="{bs}" height="{bs}" href="data:image/png;base64,{B64[f]}"/>',
        ]
    out.append("</svg>")
    return "\n".join(out)


for narrow in (False, True):
    for animate in (True, False):
        name = "achievement-archive" + ("-narrow" if narrow else "") + ("" if animate else "-static")
        (OUT / f"{name}.svg").write_text(build(narrow, animate), encoding="utf-8")
        print(name, (OUT / f"{name}.svg").stat().st_size)
