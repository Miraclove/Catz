# Extended keyboard layout data

Catz's manual XKB layouts use group 0, level 1 of the named map (index 0 for both in libxkbcommon). The generator used Debian `xkb-data` `2.35.1-1` (xkeyboard-config `2.35.1`) and `libxkbcommon0` `1.5.0-1`. It compiles `evdev` rules in `/usr/share/X11/xkb` with model `pc105`, `jp106` for JIS, or `abnt2` for ABNT2 and an empty options list. [Versioned Debian source](https://sources.debian.org/src/xkeyboard-config/2.35.1-1/)

The [xkeyboard-config notice](third-party/xkeyboard-config-notice.txt) is a byte-for-byte copy of `/usr/share/doc/xkb-data/copyright` from that Debian package. Its SHA-256 is `648621d1a2180678818eb393565849bbc8b332cc521c21e009d948ea5541b3c3`. [Debian package](https://packages.debian.org/bookworm/xkb-data)

The data shares US legend rows where they match. Catz reuses its ANSI, ISO, JIS, and ABNT2 geometry. Each map includes the printable positions for its form and the relevant layout-specific modifier or conversion keys. Dead-key marks use spacing glyphs and appear in `deadKeys` when the base level is dead. Modified levels and IME behavior are outside the static XKB data.

## Verification by layout

The run's independent `xkb-reference.json` (SHA-256 `1cbc9af7269e3e4e2cb0aaa1872cc17db62e799e5ec29f8f82aadb2d942ebbb7`) agrees with the local XKB compile at all 394 compared base positions. The local compile also supplies `ControlRight` for Canadian Multilingual and `CapsLock` for Neo and Kana.

| Catz ID | XKB map | Form | Positions compared | Sample physical legends | Base dead keys |
| --- | --- | --- | ---: | --- | --- |
| `us-intl` | `us(intl)` | ANSI | 48 | `Backquote` U+0060, `Quote` `´`, `Digit6` `6` | `Backquote`, `Quote` |
| `fr-bepo` | `fr(bepo)` | ISO | 49 | `KeyQ` `b`, `KeyW` `é`, `Backslash` `ç`, `IntlBackslash` `ê` | `KeyY` (`^`) |
| `fr-ch` | `ch(fr)` | ISO | 49 | `KeyY` `z`, `KeyZ` `y`, `BracketLeft` `è`, `BracketRight` `¨` | `Equal`, `BracketRight` |
| `fr-ca-multi` | `ca(multix)` | ISO | 49 | `Backquote` `/`, `Slash` `é`, `IntlBackslash` `ù`, right Ctrl `Level 5` | `BracketLeft` (`^`) |
| `de-neo` | `de(neo)` | ISO | 49 | `KeyQ` `x`, `KeyZ` `ü`, `CapsLock` and `Backslash` `Mod3`, `IntlBackslash` and `AltRight` `Mod4` | `Backquote`, `Equal`, `BracketRight` |
| `ja-kana` | `jp(kana)` | JIS | 53 | `KeyQ` `タ`, `IntlYen` `ー`, `IntlRo` `ロ`, voicing marks `゛` and `゜` | None |
| `colemak-dh` | `us(colemak_dh)` | ANSI | 48 | `KeyC` `d`, `KeyB` `z`, `KeyH` `m`, `KeyM` `h` | None |
| `fr-oss` | `fr(oss)` | ISO | 49 | `KeyQ` `a`, `Digit1` `&`, `KeyM` `,`, `Backslash` `*` | `BracketLeft` (`^`) |

The positional checks use compiled maps. They leave the host's active input source in place. A Playwright Chromium page imported the ES module and checked each form, one distinguishing legend, and the full base dead-key list for each variant. Native Windows and macOS input sources and physical keycaps can differ. Catz Settings and Canvas integration, physical hardware, and desktop packaging remain separate checks.

## XKB catalog

The `evdev.xml` catalog includes 153 entries with effective ISO 639-3 tags `eng`, `zho`, `jpn`, `kor`, `spa`, `fra`, `deu`, or `por`. A variant's own language list takes precedence over its parent layout's list. Another 27 entries preserve regional variants from the independent reference's `us`, `gb`, `cn`, `jp`, `kr`, `fr`, `be`, `ch`, `ca`, `de`, `at`, `es`, `latam`, `br`, `pt` families. The catalog preserves registry descriptions and case-sensitive `xkb:<layout>[:<variant>]` IDs. All 147 independent reference layouts are present, and 7,194 base-position comparisons agree with libxkbcommon.

There are 180 XKB entries and 119 unique maps across 17 local shards. Map IDs are the first 16 hexadecimal digits of SHA-256 over the form, labels, and dead keys in canonical JSON. The eight quick choices share the same map objects as their catalog entries in `quick.js`. Other XKB map IDs use their first hexadecimal digit as the shard name. The catalog's literal dynamic imports let packaging enumerate assets while the consumer requests the selected shard independently. The largest XKB shard is 4,238 bytes before compression.

Catalog forms are representative physical diagrams. Japanese entries use JIS, Brazilian entries use ABNT2 except Nativo for US keyboards, and Australia, China, India, Korea, the Philippines, the US, and Canadian English use ANSI by default. Explicit ISO variants and the remaining entries use ISO. A registry name identifies a logical XKB map and can cover keyboards with different physical shapes. Korean 101/104 places `한/영` and `한자` on the right Alt and Ctrl positions, while the Korean base diagram has separate language keys.

## Physical legends

The same catalog also includes four ANSI keycap diagrams in `physical.js`, for 184 choices, 123 maps, and 18 shards in total. Each physical map keeps `labels` for the primary glyph, adds `latinLabels` when the US legend differs, and uses `shiftLabels` for a distinct printed upper glyph in the Korean charts. The glyphs describe physical positions independently of the active input source. Each physical map has an empty `deadKeys` list.

| Catz ID | Source comparison | Example labels in physical order |
| --- | --- | --- |
| `physical:ko-390` | 47 primary and 47 upper positions from libhangul `39` | `KeyQ` `ㅅ` / `ㅍ` / `Q`, `Digit1` `ㅎ` / `ㅈ` / `1`, `KeyK` `ㄱ` / `5` / `K` |
| `physical:ko-final` | 47 primary and 47 upper positions from libhangul `3f` | `Backquote` `*` / `※` / U+0060, `Digit2` `ㅆ` / `ㄺ` / `2`, `BracketLeft` `(` / `%` / `[` |
| `physical:zh-zhuyin` | 41 Standard (Da-Chen, 大千) positions from libchewing | `Digit1` `ㄅ` / `1`, `Digit7` `˙` / `7`, `KeyQ` `ㄆ` / `Q` |
| `physical:zh-cangjie` | 24 radicals and two special printed legends | `KeyA` `日` / `A`, `KeyX` `難` / `X`, `KeyZ` `重` / `Z` |

The Korean diagrams use compatibility jamo to display each individual key glyph. Apple documents the two 3-set input sources, and libhangul 0.2.0 supplies the positional tables. The Zhuyin diagram follows the Standard table in libchewing 0.12.0. These source projects supply GNU LGPL 2.1 notices and the libchewing README allows later versions. [Apple Korean guide](https://support.apple.com/en-gu/guide/korean-input-method/him001/mac), [libhangul diagrams](https://libhangul.github.io/libhangul-doc/git/group__hangulkeyboards.html), [libhangul 390 source](https://github.com/libhangul/libhangul/blob/libhangul-0.2.0/data/keyboards/hangul-keyboard-39.xml.template), [libhangul Final source](https://github.com/libhangul/libhangul/blob/libhangul-0.2.0/data/keyboards/hangul-keyboard-3f.xml.template), [libhangul license](https://github.com/libhangul/libhangul/blob/libhangul-0.2.0/COPYING), [libchewing Standard source](https://github.com/chewing/libchewing/blob/v0.12.0/src/editor/zhuyin_layout/standard.rs), [libchewing licensing](https://github.com/chewing/libchewing/blob/v0.12.0/README.md), [local LGPL 2.1 text](third-party/keyboard-layout-lgpl-2.1.txt)

The Cangjie diagram follows the published radical chart with `難` on X and the `重` function-key legend that Apple documents on Z. Physical label sets can vary by keyboard. The linked guides and artwork retain their original copyrights and Catz's data records the key positions and glyphs. [Apple Cangjie guide](https://support.apple.com/en-bn/guide/chinese-input-method/cimcjt11820/mac), [Cangjie radical chart](https://www.cangjieworkbook.com/en/reference/radicals)

A local Playwright Chromium page opened the catalog with a single catalog module request. Selecting `xkb:pt`, `xkb:fr:afnor`, `xkb:br:nativo`, and the four physical diagrams requested `6.js`, `e.js`, `d.js`, and `physical.js` once each. The fixture verified all seven sample legends, including the Latin and upper glyphs for the Korean samples.

## Reproduce locally

Use Python 3.9+ with libxkbcommon and the named version of `xkb-data` installed. Generate to a temporary directory to compare the artifacts with the checked-in modules.

```sh
catz_generated_dir=$(mktemp -d)
python3 scripts/generate-keyboard-layout-variants.py --output-dir "$catz_generated_dir"
diff -u src/keyboard-layout-catalog.js "$catz_generated_dir/keyboard-layout-catalog.js"
diff -u src/keyboard-layout-variants.js "$catz_generated_dir/keyboard-layout-variants.js"
diff -ru src/keyboard-layout-data "$catz_generated_dir/keyboard-layout-data"
```

Pass `--reference /path/to/xkb-reference.json` to compare the raw base keysyms with the independent reference during generation. The checked-in module runs without XKB or Python on the user's machine.
