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

## Update the Latest videos gallery

The gallery reads `videos.json`, newest first. It does not update by itself. To add a video, copy a line and change
the `id` (the part after `watch?v=` in the YouTube address), the title and the length.
If the song is a cover, add `"cover": true` and the page labels it.

## Inquiry form

`settings.json` says where inquiries go. If all three are empty, the form is hidden. The first one filled in is used:

- `formAddress`: an address from a form service such as Formspree (`https://formspree.io/f/...`). Your email stays private.
- `whatsapp`: a number with country code. Opens WhatsApp with the message filled in. The number is public.
- `email`: opens the visitor's email app. The address is public.

## Preview on your computer

Run `python3 -m http.server` in this folder, then open http://localhost:8000.
