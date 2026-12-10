r"""Regenerate assets/keyboard-east-asian.woff2 from the repository root.

Set catz_font_work_dir to a writable temporary directory for the source and
Python packages. Use a directory on /vol2 when working on the shared host.

    mkdir -p "$catz_font_work_dir"
    TMPDIR="$catz_font_work_dir" PIP_CACHE_DIR="$catz_font_work_dir/cache" \
      python3 -m pip install --target "$catz_font_work_dir/python" fonttools==4.61.1 Brotli==1.2.0
    curl -fLsS https://raw.githubusercontent.com/notofonts/noto-cjk/Sans2.004/Sans/OTF/TraditionalChinese/NotoSansCJKtc-Regular.otf \
      -o "$catz_font_work_dir/NotoSansCJKtc-Regular.otf"
    PYTHONPATH="$catz_font_work_dir/python" python3 scripts/generate-keyboard-east-asian-font.py \
      "$catz_font_work_dir/NotoSansCJKtc-Regular.otf"

The source notice and license are in docs/third-party/keyboard-east-asian-license.txt.
"""

import argparse
from hashlib import sha256
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont


SOURCE_SHA256 = "dce08bd4fd91aa8aa76ed8fea4b694c2dfb8550f67871e326843212ddbeb88b4"
FAMILY = "Catz Keyboard East Asian"
POSTSCRIPT = "CatzKeyboardEastAsian-Regular"
LEGENDS = (
    # Korean 3-set 390 and Final legends, including the upper positions.
    "·“”※ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎㅏㅐㅑㅒㅓㅔㅕㅖㅗㅛㅜㅠㅡㅢㅣ"
    # Korean language keys.
    "영자한"
    # Standard Zhuyin letters and their four printed tone marks.
    "ˇˊˋ˙ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦㄧㄨㄩ"
    # Cangjie keycap radicals and the special 重 and 難 legends.
    "一中人十卜口土大女尸山廿弓心戈手日月木水火田竹重金難"
    # Japanese JIS kana, yen, and short labels for conversion and mode keys.
    "¥かな゛゜アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワンー全半変換数無英角"
)


def main():
    parser = argparse.ArgumentParser(description="Generate the Catz keyboard legend WOFF2.")
    parser.add_argument("source", type=Path, help="NotoSansCJKtc-Regular.otf from Sans2.004")
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "assets/keyboard-east-asian.woff2")
    args = parser.parse_args()
    if sha256(args.source.read_bytes()).hexdigest() != SOURCE_SHA256:
        parser.error(f"Expected the Noto Sans CJK TC 2.004 font with SHA-256 {SOURCE_SHA256}")

    options = subset.Options()
    options.ignore_missing_unicodes = False
    options.layout_features = []  # Each keycap uses the source's default glyphs.
    options.desubroutinize = True  # Compress the expanded outlines together in WOFF2.
    options.name_IDs = list(range(15))  # Keep the original copyright and license records.
    with TTFont(args.source, recalcTimestamp=False) as font:
        subsetter = subset.Subsetter(options=options)
        subsetter.populate(text=LEGENDS)
        subsetter.subset(font)

        names = {1: FAMILY, 3: "Catz Keyboard East Asian Regular 2.004", 4: FAMILY, 6: POSTSCRIPT}
        for record in font["name"].names:
            if record.nameID in names:
                record.string = names[record.nameID]

        cff = font["CFF "].cff
        cff.fontNames[0] = POSTSCRIPT
        top = cff.topDictIndex[0]
        top.FamilyName = FAMILY
        top.FullName = f"{FAMILY} Regular"
        for dictionary in top.FDArray:
            suffix = dictionary.FontName.rsplit("-", 1)[-1]
            dictionary.FontName = f"{POSTSCRIPT}-{suffix}"

        font.flavor = "woff2"
        font.save(args.output)

    data = args.output.read_bytes()
    points = sorted(set(map(ord, LEGENDS)))
    print(f"{args.output} ({len(data)} bytes, {len(points)} codepoints)")
    print(f"SHA-256 {sha256(data).hexdigest()}")
    print(", ".join(f"U+{point:04X}" for point in points))


if __name__ == "__main__":
    main()
