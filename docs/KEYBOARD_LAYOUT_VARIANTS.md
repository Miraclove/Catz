# Extended keyboard layout data

Catz's manual variants use group 0, level 1 of the named XKB map (index 0 for both in libxkbcommon). The generator used Debian `xkb-data` `2.35.1-1` (xkeyboard-config `2.35.1`) and `libxkbcommon0` `1.5.0-1`. It compiles `evdev` rules in `/usr/share/X11/xkb` with model `pc105`, or `jp106` for Kana, and an empty options list. The symbol files are `symbols/us`, `symbols/fr`, `symbols/ch`, `symbols/ca`, `symbols/de`, and `symbols/jp`, with their XKB includes. [Versioned Debian source](https://sources.debian.org/src/xkeyboard-config/2.35.1-1/)

The [xkeyboard-config notice](third-party/xkeyboard-config-notice.txt) is a byte-for-byte copy of `/usr/share/doc/xkb-data/copyright` from that Debian package. Its SHA-256 is `648621d1a2180678818eb393565849bbc8b332cc521c21e009d948ea5541b3c3`. [Debian package](https://packages.debian.org/bookworm/xkb-data)

The module shares US legend rows where they match. Catz uses its existing geometry for ANSI, ISO, and JIS. Each map includes the printable positions for its form and the relevant layout-specific modifier or conversion keys. Dead-key marks use spacing glyphs and appear in `deadKeys` when the base level is dead. Modified levels and IME behavior are outside the static data.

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

## Reproduce locally

Use Python 3.9+ with libxkbcommon and the named version of `xkb-data` installed. The generator prints the ES module to standard output.

```sh
python3 scripts/generate-keyboard-layout-variants.py | diff -u src/keyboard-layout-variants.js -
```

Pass `--reference /path/to/xkb-reference.json` to compare the raw base keysyms with the independent reference during generation. The checked-in module runs without XKB or Python on the user's machine.
