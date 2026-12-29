"""Builds web/fonts/noto-sans-sc-subset.woff2: Noto Sans SC Medium cut down to the hanzi the
app actually shows (every set in web/decks, their example sentences, the readings, the grammar points, the
chapters, app.js, lib/hong.js and lib/scene.js), so hanzi look the same on every device and work offline. Hanzi missing from the subset
fall back to the system font. Run after adding sets or texts with new hanzi:

  pip install fonttools brotli
  python3 scripts/hanzi-font.py path/to/NotoSansSC-Medium.otf

The source font: https://github.com/notofonts/noto-cjk (Sans/SubsetOTF/SC), SIL OFL 1.1.
"""
import pathlib, re, sys
from fontTools import subset

root = pathlib.Path(__file__).resolve().parent.parent
chars = set('，。！？、：；“”‘’（）《》…—·「」')
for f in [*(root / 'web' / 'decks').rglob('*.json'), *(root / 'web').glob('lessons-*.json'), *(root / 'web' / f for f in ('app.js', 'lib/hong.js', 'lib/scene.js', 'lib/places.js', 'lib/play.js', 'lib/writing.js', 'readings.json', 'grammar.json', 'writing.json', 'swap.json', 'roles.json'))]:
    chars.update(re.findall(r'[㐀-鿿豈-﫿]', f.read_text(encoding='utf-8')))
out = root / 'web' / 'fonts' / 'noto-sans-sc-subset.woff2'
opts = subset.Options()
opts.flavor = 'woff2'
opts.layout_features = ['*']
opts.name_IDs = ['*']
font = subset.load_font(sys.argv[1], opts)
s = subset.Subsetter(opts)
s.populate(text=''.join(sorted(chars)))
s.subset(font)
subset.save_font(font, str(out), opts)
print(f'{len(chars)} karakter -> {out.relative_to(root)} ({out.stat().st_size // 1024} KB)')
