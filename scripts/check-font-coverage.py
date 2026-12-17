#!/usr/bin/env python3
"""Font subset coverage check (added 2026-12-09 with the CWV/LCP fix).

The site fonts (src/assets/fonts/noto-{sans,serif}-*.woff2) are self-hosted
subsets of Noto Sans TC / Noto Serif TC, subset to the characters the site
rendered at build time. If new content introduces characters outside the
subset, those glyphs fall back to the reader's system TC font — graceful,
but not the house typeface. Run this before publishing content batches:

    python3 scripts/check-font-coverage.py

Exit 0 = every character used in content/posts + src is covered by BOTH
family subsets. Exit 1 lists the missing characters; regenerate the
subsets before merging:

    # from the google/fonts variable fonts (NotoSansTC[wght].ttf etc.)
    python3 -m fontTools.varLib.instancer NotoSansTC[wght].ttf wght=400 -o inst.ttf
    python3 -m fontTools.subset inst.ttf --text-file=<charset> --flavor=woff2 \
        --output-file=src/assets/fonts/noto-sans-400.woff2 \
        --layout-features='kern,liga,tnum' --no-hinting --desubroutinize
    # charset = every character this script scans (content/posts/*.md,
    # src/**, public/data/images.json), filtered to printable ASCII, CJK,
    # fullwidth forms and common TC punctuation/symbols.
    # Repeat for Sans 500/700 and Serif 400/600/700.
"""
import glob
import os
import sys

from fontTools.ttLib import TTFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


def keep(c: str) -> bool:
    o = ord(c)
    return (
        (0x20 <= o <= 0x7E)
        or (0x2000 <= o <= 0x206F)
        or (0x3000 <= o <= 0x303F)
        or (0x4E00 <= o <= 0x9FFF)
        or (0x3400 <= o <= 0x4DBF)
        or (0xFF00 <= o <= 0xFFEF)
        or (0x00B0 <= o <= 0x00FF)
    )


def site_chars() -> set:
    chars = set()
    files = (
        glob.glob(os.path.join(ROOT, "content/posts/*.md"))
        + glob.glob(os.path.join(ROOT, "src/**/*.*"), recursive=True)
        + [os.path.join(ROOT, "public/data/images.json")]
    )
    for fn in files:
        try:
            with open(fn, encoding="utf-8") as fh:
                chars.update(c for c in fh.read() if keep(c))
        except Exception:
            pass
    return chars


def cmap(path: str) -> set:
    return set(TTFont(path).getBestCmap().keys())


# Characters the upstream Noto TC fonts themselves do not contain, so they
# already fall back to a system font in production today (verified against
# the google/fonts variable fonts, 2026-12-09). Currently: three glyphs in
# a Japanese quotation in the Shodoshima article (shodoshima-olive-oil-
# history-terroir.md). Extend this list only with the same verification.
KNOWN_FALLBACK = set("収査産")


def main() -> int:
    chars = site_chars() - KNOWN_FALLBACK
    missing_any = set()
    for family in ("sans", "serif"):
        # Since 2026-12-16 the fonts ship as unicode-range slices; coverage
        # is the union of every slice of the family (all weights share the
        # same partition sets).
        covered = set()
        for ref in glob.glob(
            os.path.join(ROOT, f"src/assets/fonts/slices/noto-{family}-*-p*.woff2")
        ):
            covered |= cmap(ref)
        missing = {c for c in chars if ord(c) not in covered}
        print(f"{family}: site chars={len(chars)} missing={len(missing)}")
        missing_any |= missing
    if missing_any:
        print("MISSING:", "".join(sorted(missing_any)))
        return 1
    print("OK: full coverage")
    return 0


if __name__ == "__main__":
    sys.exit(main())
