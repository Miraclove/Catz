"""Print Catz's variant module from locally installed xkeyboard-config data."""

import argparse
import ctypes as c
from ctypes.util import find_library
import json
from pathlib import Path
import sys


def letter_positions(row, letters):
    return {f"Key{letter}": f"{row}{column:02}" for column, letter in enumerate(letters, 1)}


ROWS = {
    "number": {"Backquote": "TLDE", **{f"Digit{digit}": f"AE{column:02}" for column, digit in enumerate("1234567890", 1)},
               "Minus": "AE11", "Equal": "AE12"},
    "top": {**letter_positions("AD", "QWERTYUIOP"), "BracketLeft": "AD11", "BracketRight": "AD12", "Backslash": "BKSL"},
    "home": {**letter_positions("AC", "ASDFGHJKL"), "Semicolon": "AC10", "Quote": "AC11"},
    "bottom": {**letter_positions("AB", "ZXCVBNM"), "Comma": "AB08", "Period": "AB09", "Slash": "AB10"},
}
FORM_KEYS = {
    "ansi": {},
    "iso": {"IntlBackslash": "LSGT"},
    "jis": {"IntlYen": "AE13", "IntlRo": "AB11", "NonConvert": "MUHE", "Convert": "HENK", "KanaMode": "HKTG", "CapsLock": "CAPS"},
}
LAYOUTS = {
    "us-intl": ("us", "intl", "ansi", {}),
    "fr-bepo": ("fr", "bepo", "iso", {}),
    "fr-ch": ("ch", "fr", "iso", {}),
    "fr-ca-multi": ("ca", "multix", "iso", {"ControlRight": "RCTL"}),
    "de-neo": ("de", "neo", "iso", {"CapsLock": "CAPS"}),
    "ja-kana": ("jp", "kana", "jis", {}),
    "colemak-dh": ("us", "colemak_dh", "ansi", {}),
    "fr-oss": ("fr", "oss", "iso", {}),
}
LEGENDS = {
    "dead_acute": "´", "dead_circumflex": "^", "dead_diaeresis": "¨", "dead_grave": "`",
    "Alt_R": "Alt", "ISO_Level3_Shift": "AltGr", "ISO_Level5_Shift": "Level 5",
    "Zenkaku_Hankaku": "半角/全角", "Eisu_toggle": "英数",
    "Muhenkan": "無変換", "Henkan_Mode": "変換", "Hiragana_Katakana": "かな",
}
NEO_MODIFIERS = {"ISO_Level3_Shift": "Mod3", "ISO_Level5_Shift": "Mod4"}


class RuleNames(c.Structure):
    _fields_ = [(name, c.c_char_p) for name in ("rules", "model", "layout", "variant", "options")]


lib = c.CDLL(find_library("xkbcommon") or "libxkbcommon.so.0")


def bind(name, restype, *argtypes):
    function = getattr(lib, f"xkb_{name}")
    function.restype = restype
    function.argtypes = argtypes
    return function


pointer, uint = c.c_void_p, c.c_uint32
new_context = bind("context_new", pointer, c.c_int)
append_include = bind("context_include_path_append", c.c_int, pointer, c.c_char_p)
free_context = bind("context_unref", None, pointer)
new_keymap = bind("keymap_new_from_names", pointer, pointer, c.POINTER(RuleNames), c.c_int)
free_keymap = bind("keymap_unref", None, pointer)
key_by_name = bind("keymap_key_by_name", uint, pointer, c.c_char_p)
symbols_at_level = bind("keymap_key_get_syms_by_level", c.c_int, pointer, uint, uint, uint, c.POINTER(c.POINTER(uint)))
symbol_name = bind("keysym_get_name", c.c_int, uint, c.c_char_p, c.c_size_t)
to_unicode = bind("keysym_to_utf32", uint, uint)


def read_layout(context, layout, variant, model, positions):
    names = RuleNames(b"evdev", model.encode(), layout.encode(), variant.encode(), b"")
    keymap = new_keymap(context, c.byref(names), 0)
    if not keymap:
        raise ValueError(f"Could not compile {layout}({variant}) for {model}")
    try:
        result = {}
        for code, position in positions.items():
            key = key_by_name(keymap, position.encode())
            symbols = c.POINTER(uint)()
            if symbols_at_level(keymap, key, 0, 0, c.byref(symbols)) != 1:
                raise ValueError(f"Expected one base symbol at {position} in {layout}({variant})")
            name = c.create_string_buffer(96)
            symbol_name(symbols[0], name, len(name))
            character = chr(to_unicode(symbols[0]))
            result[code] = {"symbol": name.value.decode(), "label": character if character.isprintable() else None}
        return result
    finally:
        free_keymap(keymap)


def check_reference(reference, name, result):
    expected = reference.get(name)
    if expected is None:
        print(f"{name}: compiled locally, no supplied reference map", file=sys.stderr)
        return
    # The supplied reference does not publish these two modifiers.
    checked = result.keys() - {"CapsLock", "ControlRight"}
    for code in sorted(checked):
        levels = expected.get(code)
        if not levels or result[code] != levels[0]:
            raise ValueError(f"{name} {code}: local base symbol {result[code]} disagrees with the reference")
    print(f"{name}: {len(checked)} base positions agree with the supplied reference", file=sys.stderr)


def legend_rows(labels):
    return {row: " ".join(labels[code] for code in positions) for row, positions in ROWS.items()}


def js(value):
    return json.dumps(value, ensure_ascii=False)


def print_module(context, reference):
    main_positions = {code: position for row in ROWS.values() for code, position in row.items()}
    base = read_layout(context, "us", "", "pc105", main_positions)
    base_rows = legend_rows({code: data["label"] for code, data in base.items()})
    print("// Generated by scripts/generate-keyboard-layout-variants.py.")
    print("// Sources and license in docs/KEYBOARD_LAYOUT_VARIANTS.md.\n")
    print("const keyRows = {")
    for row, positions in ROWS.items():
        print(f'  {row}: {js(" ".join(positions))}.split(" "),')
    print("};\n\nconst usRows = {")
    for row, legends in base_rows.items():
        print(f"  {row}: {js(legends)},")
    print('''};

function makeVariant(form, { rows, extraLabels, deadKeys = [] }) {
  const labels = {};
  for (const [row, codes] of Object.entries(keyRows)) {
    const legends = (rows[row] ?? usRows[row]).split(" ");
    codes.forEach((code, column) => { labels[code] = legends[column]; });
  }
  return { form, labels: { ...labels, AltRight: "AltGr", ...extraLabels }, deadKeys };
}

export const keyboardLayoutVariants = {''')
    for id, (layout, variant, form, layout_keys) in LAYOUTS.items():
        extra_positions = {"AltRight": "RALT", **FORM_KEYS[form], **layout_keys}
        model = "jp106" if form == "jis" else "pc105"
        result = read_layout(context, layout, variant, model, main_positions | extra_positions)
        if reference is not None:
            check_reference(reference, f"{layout}({variant})", result)
        display = LEGENDS | NEO_MODIFIERS if variant == "neo" else LEGENDS
        labels = {code: data["label"] or display[data["symbol"]] for code, data in result.items()}
        dead_keys = [code for code, data in result.items() if data["symbol"].startswith("dead_")]
        extra_labels = {code: labels[code] for code in extra_positions if code != "AltRight" or labels[code] != "AltGr"}

        print(f"  {js(id)}: makeVariant({js(form)}, {{\n    rows: {{")
        for row, legends in legend_rows(labels).items():
            if legends != base_rows[row]:
                print(f"      {row}: {js(legends)},")
        print("    },")
        if extra_labels:
            entries = ", ".join(f"{code}: {js(label)}" for code, label in extra_labels.items())
            print(f"    extraLabels: {{ {entries} }},")
        if dead_keys:
            print(f"    deadKeys: {js(dead_keys)},")
        print("  }),")
    print("};")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference", type=Path, help="independent XKB JSON to compare against")
    args = parser.parse_args()
    reference = json.loads(args.reference.read_text(encoding="utf-8"))["layouts"] if args.reference else None
    # NO_DEFAULT_INCLUDES | NO_ENVIRONMENT_NAMES keeps this independent of the active desktop.
    context = new_context(3)
    if not context:
        raise RuntimeError("Could not create an XKB context")
    try:
        if not append_include(context, b"/usr/share/X11/xkb"):
            raise RuntimeError("Could not open /usr/share/X11/xkb")
        print_module(context, reference)
    finally:
        free_context(context)


if __name__ == "__main__":
    main()
