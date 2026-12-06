# Naughtyreads

A simple personal reading list: search for a book, put it on a shelf
(Want to read, Reading, Read), rate it with ⭐ stars, 🌶️ spice and 💧 tears,
and write a few words.

- Plain HTML, CSS and JavaScript. No build step, nothing to install.
- Book search and covers come from Open Library (openlibrary.org).
- Your books are saved in the browser on your phone. Use the ⋯ menu to
  download a backup now and then.
- Works offline and can be installed on Android: open it in Chrome,
  then menu → "Add to Home screen" / "Install app".

## Files
- `index.html` – the screens
- `style.css` – the look (light and dark mode)
- `app.js` – everything the app does
- `sw.js`, `manifest.json`, `icons/` – what makes it installable and work offline

## Try it on your computer
In this folder run `python3 -m http.server`, then open http://localhost:8000.

## Put it online (needed for your phone)
Any free static host works, for example GitHub Pages or Netlify Drop
(drag this folder onto https://app.netlify.com/drop).
