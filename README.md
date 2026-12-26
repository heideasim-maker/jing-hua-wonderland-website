# Jing Hua Wonderland website

Plain HTML, CSS and JavaScript. There is no build step: edit a file, and that is the page.

Pages: `index.html` (English), `zh/`, `ar/` and `ms/`. When you change text, change it in all four.

## Add a song or video

1. Upload the file to the `media` folder. Use simple names with no spaces, such as `where-the-wind-wakes.mp3`.
2. Open `settings.json` and put the file name next to the song. All four languages update together.

```json
"wind": {
  "audio": "media/where-the-wind-wakes.mp3",
  "video": "",
  "youtube": "https://www.youtube.com/watch?v=..."
}
```

| Name in settings | Song |
|---|---|
| `wind` | Where the Wind Wakes |
| `teri` | Teri Yaadon Ka Mausam |
| `spring` | Spring Wind Brings Fortune |
| `rest` | When the Heart Finds Rest |

Leave a value as `""` if you have nothing for it. Anyone can download files placed here, so use previews
and keep full songs on YouTube.

## Upload page

`uploads/` holds two small Cloudflare Workers that share one R2 bucket, `jing-hua-media`:

- `studio`: the private page for adding, renaming and removing MP3, MP4 and MOV files. Cloudflare Access does the
  sign-in. Until `TEAM_DOMAIN` and `ACCESS_AUD` are filled in, it lets nobody in.
- `player`: public and read-only. It gives visitors the list and the files.

Put the player's address in `uploads` in `settings.json` and the "More from Jing Hua" section appears once there is
something in it. While that value is `""`, the section stays hidden. To publish a Worker, run `npx wrangler deploy`
in its folder.

## Update the Latest videos gallery

The gallery reads `videos.json`, newest first. It does not update by itself. To add a video, copy a line and change
the `id` (the part after `watch?v=` in the YouTube address), the title and the length.
`groups` decides which filter buttons show it: `newyear`, `christmas`, `cinematic`, `arabic`, or leave it empty.
The first video in the list is also the "Latest release" at the top of the page.
If the song is a cover, add `"cover": true` and the page labels it.

## Inquiry form

`settings.json` says where inquiries go. If all three are empty, the form is hidden. The first one filled in is used:

- `formAddress`: an address from a form service such as Formspree (`https://formspree.io/f/...`). Your email stays private.
- `whatsapp`: a number with country code. Opens WhatsApp with the message filled in. The number is public.
- `email`: opens the visitor's email app. The address is public.

## When the site has an address

Run `python3 tools/set-address.py https://your-address` once. It adds the tags that Google and link previews need,
plus `sitemap.xml` and `robots.txt`. Then submit the sitemap in Google Search Console.

## Preview on your computer

Run `python3 -m http.server` in this folder, then open http://localhost:8000.

Fonts: Marcellus, Hanken Grotesk and Noto Naskh Arabic, under the Open Font License (see `fonts/`).
