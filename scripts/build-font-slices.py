#!/usr/bin/env python3
"""Build unicode-range font slices (added 2026-12-16, full-gap refine wave).

Why: the 2026-12-09 self-hosted subsets are single woff2 files per weight
(344-469 KB). A browser downloads the WHOLE file even when a page renders a
few hundred glyphs, and on throttled mobile those ~1.5 MB of fonts starve
the LCP hero image. This script re-slices each weight into 3 partitions by
corpus frequency, emitted as @font-face rules with unicode-range, so a page
only downloads the slices its text actually touches:

  p0: ASCII/punct/symbols + the 900 most frequent CJK chars in the corpus
  p1: the next 1500 chars
  p2: everything else the site renders

Inputs (full variable fonts, NOT the old subsets — subsetting a subset
cannot restore glyphs the old subset dropped):
  NotoSansTC[wght].ttf / NotoSerifTC[wght].ttf from the google/fonts repo.

Outputs:
  src/assets/fonts/slices/noto-{sans,serif}-{weight}-p{0,1,2}.woff2
  src/assets/fonts/fonts-slices.css   (@font-face + --font-sans/--font-serif)

Charset scan mirrors scripts/check-font-coverage.py (content/posts/*.md,
src/**, public/data/images.json) with per-character frequency counts.

Usage:
  python3 scripts/build-font-slices.py <dir-containing-variable-fonts>
"""
import glob
import os
import subprocess
import sys
from collections import Counter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT_DIR = os.path.join(ROOT, "src", "assets", "fonts", "slices")
CSS_OUT = os.path.join(ROOT, "src", "assets", "fonts", "fonts-slices.css")

# Frequency partition sizes (CJK chars per slice, most frequent first).
# ~450 glyphs ≈ 65-85 KB per woff2 slice; a page downloads only the slices
# its own text touches (unicode-range), typically 2-4 slices per weight.
SLICES_CJK = [450, 450, 600]


def keep(c: str) -> bool:
    # Aligned with scripts/check-font-coverage.py's keep().
    o = ord(c)
    return (
        (0x20 <= o <= 0x7E)
        or (0x00B0 <= o <= 0x00FF)
        or (0x2000 <= o <= 0x206F)
        or (0x3000 <= o <= 0x303F)
        or (0x3400 <= o <= 0x4DBF)
        or (0x4E00 <= o <= 0x9FFF)
        or (0xFF00 <= o <= 0xFFEF)
    )


def corpus_freq() -> Counter:
    freq: Counter = Counter()
    files = (
        glob.glob(os.path.join(ROOT, "content", "posts", "*.md"))
        + glob.glob(os.path.join(ROOT, "src", "**", "*.*"), recursive=True)
        + [os.path.join(ROOT, "public", "data", "images.json")]
    )
    # Sibling worktrees of in-flight content waves: their posts join the
    # corpus so newly written articles are covered before they merge.
    for wt in glob.glob(os.path.join(ROOT, "..", "olive-wt-*", "content", "posts", "*.md")):
        if os.path.abspath(wt) not in {os.path.abspath(f) for f in files}:
            files.append(wt)
    for path in files:
        if os.path.isdir(path) or path.endswith((".woff2", ".png", ".jpg", ".avif", ".webp")):
            continue
        try:
            with open(path, encoding="utf-8", errors="ignore") as f:
                text = f.read()
        except OSError:
            continue
        for ch in text:
            if keep(ch):
                freq[ch] += 1
    return freq


def partitions(freq: Counter):
    base = {c for c in freq if ord(c) < 0x4E00 or ord(c) > 0x9FFF}
    cjk = sorted(
        (c for c in freq if 0x4E00 <= ord(c) <= 0x9FFF),
        key=lambda c: (-freq[c], ord(c)),
    )
    parts = []
    idx = 0
    for i, size in enumerate(SLICES_CJK):
        chunk = set(cjk[idx : idx + size])
        idx += size
        parts.append((base | chunk) if i == 0 else chunk)
    rest = set(cjk[idx:])
    if rest:
        parts.append(rest)
    return [p for p in parts if p]


def unicode_range(cps) -> str:
    pts = sorted(cps)
    ranges = []
    start = prev = pts[0]
    for p in pts[1:]:
        if p == prev + 1:
            prev = p
            continue
        ranges.append((start, prev))
        start = prev = p
    ranges.append((start, prev))
    return ", ".join(
        f"U+{a:04X}" if a == b else f"U+{a:04X}-{b:04X}" for a, b in ranges
    )


def subset(src_ttf: str, weight: int, chars: set, out_path: str, tmp_dir: str):
    tag = os.path.splitext(os.path.basename(src_ttf))[0]
    inst = os.path.join(tmp_dir, f"inst-{tag}-{weight}.ttf")
    if not os.path.exists(inst):
        subprocess.run(
            [sys.executable, "-m", "fontTools.varLib.instancer", src_ttf,
             f"wght={weight}", "-o", inst],
            check=True, capture_output=True,
        )
    unicodes = ",".join(f"U+{ord(c):04X}" for c in sorted(chars))
    subprocess.run(
        [sys.executable, "-m", "fontTools.subset", inst,
         f"--unicodes={unicodes}", "--flavor=woff2", f"--output-file={out_path}",
         "--layout-features=kern,liga,tnum", "--no-hinting", "--desubroutinize"],
        check=True, capture_output=True,
    )


def main():
    src_dir = sys.argv[1]
    os.makedirs(OUT_DIR, exist_ok=True)
    tmp_dir = os.path.join(src_dir, "inst-tmp")
    os.makedirs(tmp_dir, exist_ok=True)
    freq = corpus_freq()
    parts = partitions(freq)
    print(f"corpus chars={sum(len(p) for p in parts)} "
          f"slices={[len(p) for p in parts]}")

    families = [
        ("sans", "Noto Sans TC", os.path.join(src_dir, "NotoSansTC.ttf"), [400, 500, 700]),
        ("serif", "Noto Serif TC", os.path.join(src_dir, "NotoSerifTC.ttf"), [400, 600, 700]),
    ]
    css = [
        "/* Generated by scripts/build-font-slices.py — do not edit by hand.",
        "   Unicode-range slices: browsers download only the slices whose",
        "   ranges match the page text. Regenerate after large content waves. */",
    ]
    for slug, family, ttf, weights in families:
        for w in weights:
            for i, part in enumerate(parts):
                out = os.path.join(OUT_DIR, f"noto-{slug}-{w}-p{i}.woff2")
                subset(ttf, w, part, out, tmp_dir)
                size = os.path.getsize(out) // 1024
                print(f"{os.path.basename(out)}: {size} KB")
                css.append(
                    "@font-face {\n"
                    f"  font-family: '{family}';\n"
                    "  font-style: normal;\n"
                    f"  font-weight: {w};\n"
                    "  font-display: swap;\n"
                    f"  src: url(./slices/noto-{slug}-{w}-p{i}.woff2) format('woff2');\n"
                    f"  unicode-range: {unicode_range({ord(c) for c in part})};\n"
                    "}"
                )
    # The brand families are applied only once <html> gets the `fonts-on`
    # class (added by an inline script on window load, 3s fallback). Until
    # then globals.css serves system TC fonts, so the woff2 slices never
    # compete with the LCP hero image for the critical-path pipe — the
    # 2026-12-16 refine wave measured a portal homepage touching nearly
    # every slice (~1.4 MB) and starving its 105 KB hero for ~4 s.
    css.append("html.fonts-on {")
    css.append("  --font-sans: 'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', sans-serif;")
    css.append("  --font-serif: 'Noto Serif TC', 'Songti TC', 'PMingLiU', serif;")
    css.append("}")
    with open(CSS_OUT, "w", encoding="utf-8") as f:
        f.write("\n\n".join(css) + "\n")
    print("wrote", CSS_OUT)


if __name__ == "__main__":
    main()
