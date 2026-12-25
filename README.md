# Jing Hua Wonderland website

Plain HTML, CSS and JavaScript. There is no build step: edit a file, and that is the page.

| Page | English | 简体中文 | العربية | Bahasa Melayu |
|---|---|---|---|---|
| Home | `index.html` | `zh/index.html` | `ar/index.html` | `ms/index.html` |
| Shop | `shop/index.html` | `zh/shop/index.html` | `ar/shop/index.html` | `ms/shop/index.html` |

- `styles.css` and `site.js` are shared by every page.
- `art/` holds images and the preview video.
- Song details (description, link, video) are in the `site-content` block near the end of each home page.
- When you change text, change it in all four languages.

## Preview on your computer

Run `python3 -m http.server` in this folder, then open http://localhost:8000.

## Go back to the original

The site as it was before the redesign is the commit "Import current live site as-is".
