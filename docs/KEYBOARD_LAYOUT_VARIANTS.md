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

The `evdev.xml` catalog includes 153 entries with effective ISO 639-3 tags `eng`, `zho`, `jpn`, `kor`, `spa`, `fra`, `deu`, or `por`. A variant's own language list takes precedence over its parent layout's list. Another 27 entries preserve regional variants from the independent reference's `us`, `gb`, `cn`, `jp`, `kr`, `fr`, `be`, `ch`, `ca`, `de`, `at`, `es`, `latam`, `br`, `pt` families. All 147 independent reference layouts are present, and 7,196 base position comparisons agree with libxkbcommon. The catalog preserves registry descriptions and case-sensitive `xkb:<layout>[:<variant>]` IDs.

There are 180 XKB entries and 119 unique maps across 17 local shards. Map IDs are the first 16 hexadecimal digits of SHA-256 over the form, labels, and dead keys in canonical JSON. The eight quick choices share the same map objects as their catalog entries in `quick.js`. Other map IDs use their first hexadecimal digit as the shard name. The catalog's literal dynamic imports let packaging enumerate assets while the consumer requests the selected shard independently. The largest shard is 4,144 bytes before compression.

Catalog forms are representative physical diagrams. Japanese entries use JIS, Brazilian entries use ABNT2 except Nativo for US keyboards, and Australia, China, India, Korea, the Philippines, the US, and Canadian English use ANSI by default. Explicit ISO variants and the remaining entries use ISO. A registry name identifies a logical XKB map and can cover keyboards with different physical shapes.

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
