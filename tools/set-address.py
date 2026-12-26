"""Tell search engines and link previews where the site lives.

Usage, from the main folder:  python3 tools/set-address.py https://your-address.example
Run it again if the address changes.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = {"en": "", "zh-Hans": "zh/", "ar": "ar/", "ms": "ms/"}

if len(sys.argv) != 2 or not re.fullmatch(r"https://[\w.-]+(/[\w./-]*)?", sys.argv[1]):
    sys.exit(__doc__)
site = sys.argv[1].rstrip("/") + "/"

alternates = [(code, site + path) for code, path in PAGES.items()] + [("x-default", site)]

for path in PAGES.values():
    page = ROOT / path / "index.html"
    tags = [
        f'<link rel="canonical" href="{site + path}">',
        *(f'<link rel="alternate" hreflang="{code}" href="{url}">' for code, url in alternates),
        f'<meta property="og:url" content="{site + path}">',
        f'<meta property="og:image" content="{site}art/share.jpg">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
    ]
    block = "<!-- address:start -->\n  " + "\n  ".join(tags) + "\n  <!-- address:end -->"
    text, found = re.subn(r"<!-- address:start -->.*?<!-- address:end -->", lambda _: block,
                          page.read_text(encoding="utf-8"), flags=re.S)
    if found != 1:
        sys.exit(f"{page}: the address markers are missing, nothing was changed there")
    page.write_text(text, encoding="utf-8")

links = "".join(f'\n    <xhtml:link rel="alternate" hreflang="{code}" href="{url}"/>' for code, url in alternates)
entries = "".join(f"\n  <url>\n    <loc>{site + path}</loc>{links}\n  </url>" for path in PAGES.values())
(ROOT / "sitemap.xml").write_text(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
    f'xmlns:xhtml="http://www.w3.org/1999/xhtml">{entries}\n</urlset>\n', encoding="utf-8")
(ROOT / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {site}sitemap.xml\n", encoding="utf-8")
print("Address set to", site)
