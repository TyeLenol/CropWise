#!/usr/bin/env python3
"""Write docs/translation-review.csv: every text the app shows, with its draft Twi and Ewe.

A native speaker fills in the two "checked" columns. Nothing is sent to a translation service.
"""
import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'web/src'
OUTPUT = ROOT / 'docs/translation-review.csv'
LITERAL = r"""'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*\""""
# Texts that a person acts on are checked first.
CARE = re.compile(r'delete|deleted|rain|plant|harvest|water|price|profit|dry|soil|season|cost|sell|safe|risk', re.I)


def unquote(literal: str) -> str:
    return re.sub(r'\\(.)', r'\1', literal[1:-1])


def calls(code: str):
    """The text between the brackets of every t(...)."""
    for match in re.finditer(r'(?<![\w.])t\(', code):
        depth, end, quote = 1, match.end(), ''
        while depth and end < len(code):
            char = code[end]
            if quote:
                if char == '\\':
                    end += 1
                elif char == quote:
                    quote = ''
            elif char in '\'"`':
                quote = char
            else:
                depth += {'(': 1, ')': -1}.get(char, 0)
            end += 1
        yield code[match.end():end - 1]


def looks_like_text(value: str) -> bool:
    return bool(re.match(r'[A-Z]', value)) and (' ' in value or len(value) > 3) and not re.search(r'[<>=]|https?:|^[A-Z_]+$|^[\w-]+(\.[\w-]+)+\.?$|^[A-Z][a-z]*(-[A-Z][a-z]*)+$|^\w+Error$|^Fabaceae$', value)


def used_texts(english: dict) -> dict:
    found = {}
    for path in sorted(SOURCE.rglob('*.ts*')):
        code = re.sub(r'/\*.*?\*/|(?<![:\'"])//[^\n]*', '', path.read_text(encoding='utf-8'), flags=re.S)
        inside = [unquote(x) for call in calls(code) for x in re.findall(LITERAL, call)]
        # Tables of labels (weather names, steps, crop fit) are passed to t() by name.
        tables = [unquote(x) for x in re.findall(LITERAL, code)]
        for value in inside:
            if value in english or looks_like_text(value):
                found.setdefault(value, path.relative_to(SOURCE).as_posix())
        for value in tables:
            if value in english and not value.islower() or looks_like_text(value):
                found.setdefault(value, path.relative_to(SOURCE).as_posix())
    return found


def rows():
    packs = {code: json.loads((SOURCE / f'locales/{code}.json').read_text(encoding='utf-8')) for code in ('en', 'tw', 'ee')}
    english = packs['en']
    by_text = {}
    for key, value in english.items():
        by_text.setdefault(value, key)
    texts = used_texts(english)
    texts.update({key: 'crop names' for key in english if key.startswith('crop.')})
    out = {}
    for value, where in texts.items():
        key = value if value in english else by_text.get(value, '')
        text = english.get(value, value)
        drafts = [packs[code].get(key, '') for code in ('tw', 'ee')]
        out.setdefault(text, {
            'check first': 'yes' if CARE.search(text) else '',
            'screen': where, 'key': key or text, 'English': text,
            'Twi draft': drafts[0], 'Twi checked': '',
            'Ewe draft': drafts[1], 'Ewe checked': '',
        })
    return sorted(out.values(), key=lambda r: (not r['check first'], r['screen'], r['English']))


def keep_checked(data):
    """Running this again must not lose what a reviewer wrote."""
    if not OUTPUT.exists():
        return
    with OUTPUT.open(encoding='utf-8-sig', newline='') as file:
        done = {row['English']: row for row in csv.DictReader(file)}
    for row in data:
        for column in ('Twi checked', 'Ewe checked'):
            row[column] = done.get(row['English'], {}).get(column, '')


def main():
    data = rows()
    keep_checked(data)
    with OUTPUT.open('w', encoding='utf-8-sig', newline='') as file:
        writer = csv.DictWriter(file, fieldnames=list(data[0]))
        writer.writeheader()
        writer.writerows(data)
    for name in ('Twi', 'Ewe'):
        print(f"{name}: {sum(bool(r[name + ' draft']) for r in data)} of {len(data)} texts have a draft")
    print('Written to', OUTPUT.relative_to(ROOT))


if __name__ == '__main__':
    main()
