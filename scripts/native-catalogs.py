#!/usr/bin/env python3
"""Builds the native apps' String Catalogs (.xcstrings) from translation files.

Inputs (made once per round of new strings; see native/README.md ▸ Languages):
  <work>/groups.json      every key, by catalog (app, kit, shortcuts, infoplist), with its English
  <work>/out/<lang>.json  {"strings": {key: text}, "plurals": {key: {category: text}}}
Outputs (committed; Xcode edits them from then on):
  native/App/Shared/Localizable.xcstrings, native/MarginKit/Sources/MarginKit/Localizable.xcstrings,
  native/App/Shared/AppShortcuts.xcstrings, native/App/iOS/InfoPlist.xcstrings

Usage: python3 scripts/native-catalogs.py <work>
       python3 scripts/native-catalogs.py --add-from-tauri <app|kit|shortcuts|infoplist> <key>...
         adds keys the Tauri app already translates (src/i18n/<lang>.json) to one catalog
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LANGS = ["de", "fr", "es", "it", "ja", "ko", "pt-BR", "pt-PT", "ru", "zh-Hans", "zh-Hant"]
# One count each; English has one/other.
PLURALS = {
    "%lld words": ("%lld word", "%lld words"),
    "%lld min read": ("%lld min read", "%lld min read"),
    "The selection (%lld words)": ("The selection (%lld word)", "The selection (%lld words)"),
    "The whole document (%lld words)": ("The whole document (%lld word)", "The whole document (%lld words)"),
}
# Symbols and examples: the same in every language.
FIXED = {"•", "⁂", "https://api.example.com/v1", "%lld.", "%@.", "", "%@"}
# "120 of 500 words": the plural phrase is "%lld words"; this places it (positional for every order).
GOAL = {"en": "%1$lld of %2$@", "de": "%1$lld von %2$@", "fr": "%1$lld sur %2$@", "es": "%1$lld de %2$@", "it": "%1$lld di %2$@",
        "pt-BR": "%1$lld de %2$@", "pt-PT": "%1$lld de %2$@", "ru": "%1$lld из %2$@", "ja": "%1$lld / %2$@", "ko": "%1$lld / %2$@",
        "zh-Hans": "%1$lld / %2$@", "zh-Hant": "%1$lld / %2$@"}
# Reviewed fixes to the translators' output: "%lld of %lld" is the PDF's page number ("3 of 12").
OVERRIDES = {
    ("zh-Hans", "%lld of %lld"): "第 %1$lld 页，共 %2$lld 页",
    ("zh-Hant", "%lld of %lld"): "第 %1$lld 頁，共 %2$lld 頁",
    ("ko", "%lld of %lld"): "%1$lld / %2$lld",
}
CATALOGS = {
    "app": ROOT / "native/App/Shared/Localizable.xcstrings",
    "kit": ROOT / "native/MarginKit/Sources/MarginKit/Localizable.xcstrings",
    "shortcuts": ROOT / "native/App/Shared/AppShortcuts.xcstrings",
    "infoplist": ROOT / "native/App/iOS/InfoPlist.xcstrings",
}


def unit(value):
    return {"stringUnit": {"state": "translated", "value": value}}


def main(work):
    work = Path(work)
    groups = json.loads((work / "groups.json").read_text())
    groups["kit"] = {k: v for k, v in groups["kit"].items() if k != "%lld of %lld words"}
    groups["kit"]["%lld of %@"] = "%lld of %@"
    groups["infoplist"] = {k: v for k, v in groups["infoplist"].items() if k not in ("CFBundleDisplayName", "CFBundleName", "NSHumanReadableCopyright")}
    out = {lang: json.loads((work / "out" / f"{lang}.json").read_text()) for lang in LANGS}
    for name, keys in groups.items():
        strings = {}
        for key, english in sorted(keys.items()):
            if key in FIXED or english in FIXED:
                strings[key] = {"shouldTranslate": False}
                continue
            locs = {}
            if key == "%lld of %@":
                for lang, value in GOAL.items():
                    locs[lang] = unit(value)
            elif key in PLURALS:
                one, other = PLURALS[key]
                locs["en"] = {"variations": {"plural": {"one": unit(one), "other": unit(other)}}}
                for lang in LANGS:
                    forms = out[lang]["plurals"][key]
                    locs[lang] = {"variations": {"plural": {cat: unit(text) for cat, text in forms.items()}}}
            else:
                if name == "infoplist":
                    locs["en"] = unit(english)
                for lang in LANGS:
                    locs[lang] = unit(OVERRIDES.get((lang, key), out[lang]["strings"][key]))
            strings[key] = {"localizations": locs}
        catalog = {"sourceLanguage": "en", "strings": strings, "version": "1.0"}
        CATALOGS[name].write_text(json.dumps(catalog, ensure_ascii=False, indent=2, sort_keys=True) + "\n")
        print(f"{CATALOGS[name].relative_to(ROOT)}: {len(strings)} strings")


def tauri_to_native(english, text):
    """The Tauri app's {name} placeholders as Swift's: {n} is %lld, others %@; positional
    (%1$@) when the translation puts them in another order than the English."""
    names = re.findall(r"\{(\w+)\}", english)
    order = re.findall(r"\{(\w+)\}", text)
    spec = lambda name: "lld" if name == "n" else "@"
    if order == names:
        return re.sub(r"\{(\w+)\}", lambda m: "%" + spec(m.group(1)), text)
    return re.sub(r"\{(\w+)\}", lambda m: f"%{names.index(m.group(1)) + 1}${spec(m.group(1))}", text)


# Plural categories per language (CatalogTests checks the same), and how the Tauri app's
# "a|b|c" forms map onto them.
PLURAL_CATEGORIES = {"ru": ["one", "few", "many"], "ja": ["other"], "ko": ["other"], "zh-Hans": ["other"], "zh-Hant": ["other"]}


def plural(forms, lang):
    categories = PLURAL_CATEGORIES.get(lang, ["one", "other"])
    if len(forms) != len(categories):
        sys.exit(f"{lang}: {len(forms)} plural forms for {categories}")
    variations = {cat: unit(form) for cat, form in zip(categories, forms)}
    if lang == "ru":
        variations["other"] = unit(forms[2])
    return {"variations": {"plural": variations}}


def add_from_tauri(name, keys):
    path = CATALOGS[name]
    catalog = json.loads(path.read_text())
    tauri = {lang: json.loads((ROOT / "src/i18n" / f"{lang}.json").read_text()) for lang in LANGS}
    for arg in keys:
        # "native key::Tauri key" when they differ; a Tauri key "one|other" is a plural.
        key, source = arg.split("::", 1) if "::" in arg else (arg, arg)
        missing = [lang for lang in LANGS if source not in tauri[lang]]
        if missing:
            sys.exit(f"not translated in the Tauri app ({', '.join(missing)}): {source}")
        if "|" in source:
            one, other = source.split("|")
            locs = {"en": {"variations": {"plural": {"one": unit(tauri_to_native(one, one)), "other": unit(tauri_to_native(other, other))}}}}
            for lang in LANGS:
                forms = [tauri_to_native(one, f) for f in tauri[lang][source].split("|")]
                locs[lang] = plural(forms, lang)
        else:
            locs = {lang: unit(tauri_to_native(source, tauri[lang][source])) for lang in LANGS}
        catalog["strings"][key] = {"localizations": locs}
    path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2, sort_keys=True) + "\n")
    print(f"{path.relative_to(ROOT)}: {len(catalog['strings'])} strings")


if __name__ == "__main__":
    if sys.argv[1] == "--add-from-tauri":
        add_from_tauri(sys.argv[2], sys.argv[3:])
    else:
        main(sys.argv[1])
