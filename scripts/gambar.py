#!/usr/bin/env python3
"""Builds web/pictures.json: the small coloured pictures of Belajar per bab.

    python3 scripts/gambar.py <icons.json>      write it
    python3 scripts/gambar.py --check           only check that nothing is missing

<icons.json> is that of the npm package @iconify-json/fluent-emoji-flat (Fluent Emoji by Microsoft, MIT:
web/img/LICENSE-fluent-emoji.txt). Which picture belongs to which word and chapter stands in scripts/bab/gambar.txt; the
things standing about in a scene are named in web/lib/places.js.

{ "p": { name: what is inside its <svg viewBox="0 0 32 32"> }, "k": { word: name } }
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'web/pictures.json'

# Drawn for this app: a steamed bun and a carton of milk (the emoji show a dumpling and a glass that looks like water), and a pile of fruit.
OWN = {
    'bakpao': '<ellipse cx="16" cy="27.5" rx="12.5" ry="2.3" fill="#c9854b"/><path d="M3 22C3 12.5 9 7 16 7C23 7 29 12.5 29 22C29 26.5 24 28 16 28C8 28 3 26.5 3 22Z" fill="#fff3e0"/><path d="M29 22C29 26.5 24 28 16 28C10.5 28 6.4 27.3 4.4 25.5C8 26.3 13 26.4 17 25.7C23 24.6 26.5 21 26.8 14.5C28.2 16.7 29 19.2 29 22Z" fill="#f0d3ae"/><g fill="none" stroke="#dcb48a" stroke-width="1.3" stroke-linecap="round"><path d="M16 9.5C15 12 12 14 8.5 15.5"/><path d="M16 9.5C16 13 14.5 16 12.5 18.5"/><path d="M16 9.5C17.5 12.5 18.3 15.5 18.3 19"/><path d="M16 9.5C18.5 11.5 21.5 13.5 24 16.5"/></g><path d="M13.3 8.6C13.8 6.6 15 5.8 16.3 6C18 6.2 18.9 7.3 18.6 8.9C17.6 10.5 14.4 10.4 13.3 8.6Z" fill="#f6dfc0" stroke="#dcb48a" stroke-width=".8"/>',
    'susu': '<path d="M8 11L11 5H21L24 11V28.5A1.5 1.5 0 0 1 22.5 30H9.5A1.5 1.5 0 0 1 8 28.5Z" fill="#fdfdfd"/><path d="M8 11H24V15H8Z" fill="#2f86d6"/><path d="M8 11L11 5H21L24 11Z" fill="#4ba0ea"/><path d="M11 2.5H21V6H11Z" fill="#2f86d6"/><path d="M8 25Q12 22.5 16 25T24 25V28.5A1.5 1.5 0 0 1 22.5 30H9.5A1.5 1.5 0 0 1 8 28.5Z" fill="#4ba0ea"/><path d="M19 11L21 5L24 11V28.5A1.5 1.5 0 0 1 22.5 30H19Z" fill="#000" opacity=".08"/><path d="M13.5 17.2C15 19.3 15.8 20.4 15.8 21.5A2.3 2.3 0 0 1 11.2 21.5C11.2 20.4 12 19.3 13.5 17.2Z" fill="#bfe0fa" stroke="#2f86d6" stroke-width=".7"/>',
}
PILE = {'buah': [('banana', 6, -1, .72), ('grapes', -2, 9, .7), ('red-apple', 12, 11, .66)]}


def source():
    """gambar.txt: ({ word: picture }, { chapter: (picture, [place of each text]) })."""
    words, chapters, part = {}, {}, None
    for line in (ROOT / 'scripts/bab/gambar.txt').read_text(encoding='utf-8').split('\n'):
        if line.startswith('#') or not line.strip():
            continue
        if line.startswith('['):
            part = line.strip()[1:-1]
        elif part == 'kata':
            for item in line.split(','):
                if item.strip():
                    word, name = item.split()
                    assert word not in words, f'gambar.txt: {word} ada dua kali'
                    words[word] = name
        else:
            head, places = line.split('|')
            no, name = head.split()
            chapters[f'hsk{no}'] = (name, places.split())
    return words, chapters


def needed():
    words, chapters = source()
    return words, set(words.values()) | {name for name, _ in chapters.values()}


def drawn():
    """Every quoted name in the modules that draw with pictures (test/places.test.js sees to it that none is missing)."""
    return {n for f in ('places', 'path-map') if (path := ROOT / f'web/lib/{f}.js').exists() for n in re.findall(r"'([a-z0-9-]+)'", path.read_text(encoding='utf-8'))}


def main():
    words, names = needed()
    if '--check' in sys.argv:
        have = json.loads(OUT.read_text(encoding='utf-8'))
        lack = sorted(names - set(have['p']))
        assert not lack, f'gambar belum ada di web/pictures.json: {lack}'
        assert have['k'] == words, 'web/pictures.json tidak cocok dengan scripts/bab/gambar.txt'
        print(f'{len(have["p"])} gambar untuk {len(words)} kata: 0 masalah')
        return
    icons = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))['icons']
    names |= {n for n in drawn() if n in icons or n in OWN or n in PILE}
    out = {}
    for name in sorted(names):
        if name in PILE:
            body = ''.join(f'<g transform="translate({x} {y}) scale({s})">{icons[n]["body"]}</g>' for n, x, y, s in PILE[name])
        else:
            body = OWN.get(name) or icons[name]['body']
        # Ids of gradients belong to their picture: two pictures stand on one page.
        body = re.sub(r'(id="|url\(#)([^")]+)', lambda m: f'{m[1]}{name}-{m[2]}', body)
        out[name] = body
    OUT.write_text(json.dumps({'p': out, 'k': words}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f'{len(out)} gambar untuk {len(words)} kata, {OUT.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
