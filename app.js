// Naughtyreads: a private reading list for the books you keep to yourself.
// Everything is saved in the browser (localStorage) on this device.

const SHELVES = { want: 'Want to read', reading: 'Reading', read: 'Read' };
const SCALES = { rating: '⭐', spice: '🌶️', tears: '💧' }; // each is scored 0 to 5
const TROPES = [
  'Enemies to lovers', 'Friends to lovers', 'Grumpy x sunshine', 'Fake dating', 'Forced proximity',
  'Slow burn', 'Second chance', 'Forbidden love', 'Only one bed', 'Touch her and die',
  'Morally grey', 'Why choose', 'Age gap',
  'Romantasy', 'Dark romance', 'MM romance', 'Contemporary', 'Mafia', 'Sports romance',
];
const PAIRINGS = ['MF', 'MM', 'FF', 'MMM', 'MFM', 'MMF', 'FMF', 'FFM', 'MMMF', 'MMMM'];
const QUEER = [
  'Queer romance', 'Bi awakening', 'Gay for you', 'Coming out', 'Polyamory', 'Reverse harem',
];
const $ = (id) => document.getElementById(id);

// ---------- Saving and loading ----------

let books = JSON.parse(localStorage.getItem('books') || '[]').map(withDefaults);
// Each book: { id, title, author, year, cover, shelf, rating, spice, tears, tropes, review, added, started, finished }
// started and finished are dates like '2026-12-06'

// Books saved by older versions get the newer fields filled in
function withDefaults(b) {
  const book = { rating: 0, spice: 0, tears: 0, tropes: [], review: '', started: null, ...b };
  if (book.finished) book.finished = book.finished.slice(0, 10); // older versions saved a full timestamp
  return book;
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// The preset tropes plus any of your own
function allTropes() {
  const own = books.flatMap((b) => b.tropes).filter((t) => !TROPES.includes(t) && !PAIRINGS.includes(t) && !QUEER.includes(t));
  return [...TROPES, ...new Set(own)];
}

function save() {
  localStorage.setItem('books', JSON.stringify(books));
}

function findBook(id) {
  return books.find((b) => b.id === id);
}

// ---------- My books ----------

let currentShelf = 'reading';
let currentTrope = null; // filter: only show books with this trope
let filterOpen = false;  // is the list of tags to filter on showing?

function coverHtml(book) {
  return book.cover
    ? `<img class="cover" src="${book.cover}" alt="" loading="lazy">`
    : `<div class="cover blank"><b>${escapeHtml(book.title)}</b><span>${escapeHtml(book.author)}</span></div>`;
}

// Small icon row for a book in a list, like ⭐⭐⭐⭐  🌶️🌶️  💧
function iconsHtml(b) {
  return Object.entries(SCALES)
    .filter(([field]) => b[field] > 0)
    .map(([field, icon]) => `<span>${icon.repeat(b[field])}</span>`)
    .join('');
}

// 'Finished 20 Jun 2025' or 'Started 3 Dec 2026' under the author
function dateLine(b) {
  const nice = (d) => d.length === 7 // '2025-06' when you only picked a month
    ? new Date(d + '-15T12:00').toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
    : new Date(d + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  if (b.shelf === 'read' && b.finished) return `<span class="by" style="display:block">Finished ${nice(b.finished)}</span>`;
  if (b.shelf === 'reading' && b.started) return `<span class="by" style="display:block">Started ${nice(b.started)}</span>`;
  return '';
}

// How far you are in a book you're reading, in % (null when we can't tell)
function percentRead(b) {
  if (!b.progress) return null;
  if (b.progressUnit === 'page') return b.pages ? Math.min(100, Math.round((b.progress / b.pages) * 100)) : null;
  return Math.min(100, b.progress);
}

function progressHtml(b) {
  const pct = percentRead(b);
  const label = b.progressUnit === 'page' ? `Page ${b.progress}${b.pages ? ' of ' + b.pages : ''}` : `${b.progress}%`;
  return `<span class="by" style="display:block">${label}</span>${pct !== null ? `<div class="bar small"><div style="width:${pct}%"></div></div>` : ''}`;
}

function bookInfoHtml(b) {
  return `<div class="info"><b>${escapeHtml(b.title)}</b>
    <span class="by">${b.author ? 'by ' + escapeHtml(b.author) : ''}${b.year ? ' · ' + b.year : ''}</span>
    ${b.seriesName ? `<span class="by" style="display:block">${escapeHtml(b.seriesName)}${b.seriesNo ? ' #' + escapeHtml(b.seriesNo) : ''}</span>` : ''}
    ${dateLine(b)}
    ${b.shelf === 'reading' && b.progress ? progressHtml(b) : ''}
    <div class="icons">${b.shelf ? iconsHtml(b) : ''}</div>
    </div>`;
}

function renderShelf() {
  if (window.placeReady) remember();
  // Typing in "Search my books" looks through all your shelves at once
  const words = $('shelf-search').value.toLowerCase().split(/\s+/).filter(Boolean);
  const searching = words.length > 0;
  const text = (b) => [b.title, b.author, b.seriesName, b.review, ...b.tropes].join(' ').toLowerCase();
  const onShelf = searching
    ? books.filter((b) => words.every((w) => text(b).includes(w)))
    : books.filter((b) => b.shelf === currentShelf);

  // Trope filter: only the tropes used by books on this shelf
  const used = [...new Set(onShelf.flatMap((b) => b.tropes))].sort();
  if (!used.includes(currentTrope)) currentTrope = null;
  $('filter-btn').hidden = used.length === 0;
  $('filter-btn').textContent = currentTrope ? `Tag: ${currentTrope} ✕` : filterOpen ? 'Hide tags' : 'Filter by tag';
  $('trope-filter').hidden = !filterOpen || currentTrope;
  $('trope-filter').innerHTML = used
    .map((t) => `<button data-trope="${escapeHtml(t)}">${escapeHtml(t)}</button>`)
    .join('');

  const list = onShelf
    .filter((b) => !currentTrope || b.tropes.includes(currentTrope))
    .sort((a, b) => currentShelf === 'read' && !searching
      ? (b.finished || '').localeCompare(a.finished || '') || b.added.localeCompare(a.added) // latest read on top
      : b.added.localeCompare(a.added));

  // On the Read shelf a month heading goes above each month's books and sticks while you scroll
  let lastMonth = null;
  $('shelf-list').innerHTML = list.map((b) => {
    let head = '';
    if (currentShelf === 'read' && !searching) {
      const month = (b.finished || '').slice(0, 7);
      if (month !== lastMonth) {
        lastMonth = month;
        const name = month ? new Date(month + '-15T12:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : 'No finish date';
        head = `<li class="month-head">${name}</li>`;
      }
    }
    const where = searching ? `<span class="on-shelf">${SHELVES[b.shelf]}</span>` : '';
    return `${head}<li data-id="${b.id}">${coverHtml(b)}${bookInfoHtml(b)}${where}</li>`;
  }).join('');

  const thisYear = new Date().getFullYear().toString();
  const readThisYear = books.filter((b) => b.shelf === 'read' && (b.finished || '').startsWith(thisYear)).length;
  $('shelf-note').textContent =
    searching ? (list.length ? `${list.length} ${list.length === 1 ? 'book' : 'books'} found` : 'None of your books match.')
    : list.length === 0 ? 'Nothing here yet. Tap "Add a book" to find one.'
      : currentTrope ? `${list.length} ${list.length === 1 ? 'book' : 'books'} with ${currentTrope}`
        : currentShelf === 'read' ? `${list.length} read in total, ${readThisYear} in ${thisYear}.`
          : `${list.length} ${list.length === 1 ? 'book' : 'books'}`;

  document.querySelectorAll('#shelf-tabs button').forEach((btn) => {
    const count = books.filter((b) => b.shelf === btn.dataset.shelf).length;
    btn.innerHTML = `${SHELVES[btn.dataset.shelf]}<span class="count">${count}</span>`;
    btn.classList.toggle('active', !searching && btn.dataset.shelf === currentShelf);
  });
}

$('shelf-tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  currentShelf = btn.dataset.shelf;
  $('shelf-search').value = ''; // tapping a shelf ends the search
  renderShelf();
});

$('trope-filter').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  currentTrope = btn.dataset.trope;
  filterOpen = false;
  renderShelf();
});

$('filter-btn').addEventListener('click', () => {
  if (currentTrope) currentTrope = null; // clear the filter
  else filterOpen = !filterOpen;
  renderShelf();
});

$('shelf-search').addEventListener('input', renderShelf);

$('shelf-list').addEventListener('click', (e) => {
  const li = e.target.closest('li[data-id]');
  if (li) openBook(li.dataset.id);
});

// ---------- Searching Open Library ----------

let results = [];

// Results show up while you type (after a short pause), and again when you press Search
let searchTimer = null;
let searchController = null;

$('search-input').addEventListener('input', () => {
  clearTimeout(searchTimer);
  const q = $('search-input').value.trim();
  if (q.length < 3) return;
  searchTimer = setTimeout(() => runSearch(q), 350);
});

$('search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  clearTimeout(searchTimer);
  $('search-input').blur(); // hides the phone keyboard
  runSearch($('search-input').value.trim());
});

async function runSearch(q) {
  if (!q) return;
  if (searchController) searchController.abort(); // stop an older search that is still loading
  searchController = new AbortController();
  $('search-note').textContent = 'Searching…';
  const isbn = asIsbn(q);
  if (isbn) return searchIsbn(isbn, searchController.signal);
  try {
    const signal = searchController.signal;
    // Ask Open Library, Apple Books and Apple audiobooks at the same time, then mix the results.
    // (Audiobooks find many Kindle Unlimited books that aren't sold as Apple ebooks.)
    const [ol, apple, audio] = await Promise.allSettled([
      fetch('https://openlibrary.org/search.json?limit=20&fields=key,title,author_name,cover_i,first_publish_year,series_key,series_name,series_position&q=' + encodeURIComponent(q), { signal }).then((r) => r.json()),
      fetch('https://itunes.apple.com/search?media=ebook&country=us&limit=25&term=' + encodeURIComponent(q), { signal }).then((r) => r.json()),
      fetch('https://itunes.apple.com/search?media=audiobook&country=us&limit=20&term=' + encodeURIComponent(q), { signal }).then((r) => r.json()),
    ]);
    if (signal.aborted) return;
    if ([ol, apple, audio].every((x) => x.status === 'rejected')) throw ol.reason;

    const fromOL = (ol.value?.docs || [])
      .filter((d) => d.author_name) // skips the many half-empty duplicates
      .map((d) => ({
        id: d.key,
        title: d.title,
        author: d.author_name.slice(0, 2).join(', '),
        year: d.first_publish_year || null,
        cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null,
        ...seriesFrom(d),
      }));
    const fromApple = (apple.value?.results || []).map((r) => appleBook(r.trackId, r.trackName, r));
    const fromAudio = (audio.value?.results || []).map((r) => appleBook(r.collectionId, r.collectionName, r));
    results = mergeResults(fromOL, ...[fromApple, fromAudio].map((list) => list.filter(Boolean)));
    $('search-note').textContent = results.length ? '' : 'No books found. Try other words, or add it yourself below.';
    renderResults();
    fillMissingCovers(results);
  } catch (err) {
    if (err.name !== 'AbortError') $('search-note').textContent = "Couldn't search. Are you online?";
  }
}

// An ISBN is 10 or 13 digits (the last of 10 can be X); dashes and spaces are allowed
function asIsbn(q) {
  const digits = q.replace(/[\s-]/g, '');
  return /^(97[89])?\d{9}[\dX]$/i.test(digits) ? digits.toUpperCase() : null;
}

async function searchIsbn(isbn, signal) {
  const [ol, apple] = await Promise.allSettled([
    fetch(`https://openlibrary.org/search.json?q=isbn:${isbn}&fields=key,title,author_name,cover_i,first_publish_year,series_key,series_name,series_position`, { signal }).then((r) => r.json()),
    fetch(`https://itunes.apple.com/lookup?isbn=${isbn}&country=us`, { signal }).then((r) => r.json()),
  ]);
  if (signal.aborted) return;
  const fromOL = (ol.value?.docs || [])
    .filter((d) => d.author_name && !/^untitled/i.test(d.title))
    .map((d) => ({
      id: d.key,
      title: d.title,
      author: d.author_name.slice(0, 2).join(', '),
      year: d.first_publish_year || null,
      // the cover of exactly this edition, or else the book's usual cover
      cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null,
      ...seriesFrom(d),
    }));
  const fromApple = (apple.value?.results || []).map((r) => appleBook(r.trackId || r.collectionId, r.trackName || r.collectionName, r)).filter(Boolean);
  results = mergeResults(fromOL, fromApple).map((r) => ({ ...r, isbn })); // keep the ISBN with the book
  renderResults();
  if (results.length) {
    $('search-note').textContent = `Found by ISBN ${isbn}:`;
    fillMissingCovers(results);
  } else {
    $('search-note').textContent = `No book found with ISBN ${isbn}. You can add it yourself:`;
  }
}

// Mix both lists (one from each, in turn) and drop the same book showing up twice.
// If Open Library has no cover but Apple has the same book, use Apple's cover.
// Turn an Apple Books ebook or audiobook into a book, skipping study guides and translations
function appleBook(id, title, r) {
  if (!title || /summary|study guide|workbook|édition|edición|edizione|ausgabe|nederlandse|\bband \d|\btome \d/i.test(title)) return null;
  return {
    id: 'apple-' + id,
    title: title.replace(/\s*\((unabridged|abridged)\)/i, '').trim(),
    author: r.artistName,
    year: r.releaseDate ? Number(r.releaseDate.slice(0, 4)) : null,
    cover: r.artworkUrl100 ? r.artworkUrl100.replace(/\/\d+x\d+bb\./, '/400x600bb.') : null,
  };
}

// Same book? Compares the main title (no subtitle) and the author's last name
function matchKey(r) {
  return r.title.toLowerCase().replace(/^(the|a|an) /, '').split(/[:(\[]| - /)[0].replace(/[^a-z0-9]/g, '') + '|' +
    ((r.author || '').toLowerCase().split(',')[0].trim().split(/[\s.]+/).pop() || '');
}

function mergeResults(...lists) {
  const key = matchKey;
  const merged = new Map();
  for (let i = 0; i < Math.max(...lists.map((l) => l.length)); i++) {
    for (const r of lists.map((l) => l[i])) {
      if (!r) continue;
      const k = key(r);
      const seen = merged.get(k);
      if (!seen) merged.set(k, r);
      else {
        if (!seen.cover && r.cover) seen.cover = r.cover;
        if (!seen.seriesKey && r.seriesKey) Object.assign(seen, { seriesKey: r.seriesKey, seriesName: r.seriesName, seriesNo: r.seriesNo });
      }
    }
  }
  return [...merged.values()];
}

function renderResults() {
  $('search-list').innerHTML = results
    .map((r) => {
      const mine = findBook(r.id);
      return `<li data-id="${r.id}">${coverHtml(r)}${bookInfoHtml(r)}
        ${mine ? `<span class="added">✓ ${SHELVES[mine.shelf]}</span>` : '<button class="primary">Add</button>'}</li>`;
    })
    .join('');
}

$('search-list').addEventListener('click', (e) => {
  const li = e.target.closest('li');
  if (!li) return;
  const mine = findBook(li.dataset.id);
  if (mine) return openBook(mine.id);
  addBook(results.find((r) => r.id === li.dataset.id));
});

function addBook(info, open = true) {
  books.push(withDefaults({ ...info, shelf: 'want', added: new Date().toISOString(), finished: null }));
  save();
  if (!info.cover) fillSavedCovers().then(() => openId === info.id && renderCover());
  renderShelf();
  renderResults();
  if (open) openBook(info.id); // so you can pick the shelf straight away
}

// ---------- Adding by hand ----------

$('manual-btn').addEventListener('click', () => {
  $('manual-form').reset();
  const searched = $('search-input').value.trim();
  // Start with what you searched for: an ISBN goes in the ISBN box, anything else is the title
  if (asIsbn(searched)) $('m-isbn').value = asIsbn(searched);
  else $('m-title').value = searched;
  $('m-note').textContent = '';
  $('manual-sheet').showModal();
});

// Typing an ISBN fills in the title and author if a book source knows it
$('m-isbn').addEventListener('change', async () => {
  const isbn = asIsbn($('m-isbn').value);
  if (!isbn) return;
  $('m-note').textContent = 'Looking up this ISBN…';
  const found = await lookupIsbn(isbn);
  if (found) {
    if (!$('m-title').value.trim()) $('m-title').value = found.title;
    if (!$('m-author').value.trim()) $('m-author').value = found.author;
    $('m-note').textContent = 'Found it! Check the details and tap Add.';
  } else {
    $('m-note').textContent = 'No details found for this ISBN. Just fill in the title and author.';
  }
});

async function lookupIsbn(isbn) {
  try {
    const [ol, apple] = await Promise.allSettled([
      fetch(`https://openlibrary.org/search.json?q=isbn:${isbn}&fields=title,author_name`).then((r) => r.json()),
      fetch(`https://itunes.apple.com/lookup?isbn=${isbn}&country=us`).then((r) => r.json()),
    ]);
    const d = (ol.value?.docs || []).find((x) => x.author_name && !/^untitled/i.test(x.title));
    if (d) return { title: d.title, author: d.author_name.slice(0, 2).join(', ') };
    const r = (apple.value?.results || [])[0];
    if (r) return { title: r.trackName || r.collectionName, author: r.artistName };
  } catch { }
  return null;
}

// Open Library has covers for many ISBNs; this checks if there really is one
function isbnCover(isbn) {
  return new Promise((resolve) => {
    const url = `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`;
    const img = new Image();
    img.onload = () => resolve(url);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

$('manual-sheet').addEventListener('close', async () => {
  if ($('manual-sheet').returnValue !== 'add') return;
  const title = $('m-title').value.trim();
  if (!title) return;
  const isbn = asIsbn($('m-isbn').value);
  const cover = isbn ? await isbnCover(isbn) : null;
  addBook({ id: 'own-' + Date.now(), title, author: $('m-author').value.trim(), year: null, cover, isbn });
});

// ---------- Covers ----------
// Open Library has no cover for many books, so we also look in Apple Books (free, no account needed).

// Covers from Apple Books, only for the same book (same main title and author)
async function appleCovers(book) {
  const term = `${book.title} ${book.author || ''}`.trim();
  const data = await (await fetch('https://itunes.apple.com/search?media=ebook&limit=15&term=' + encodeURIComponent(term))).json();
  return data.results
    .filter((r) => r.trackName && r.artworkUrl100 && matchKey({ title: r.trackName, author: r.artistName }) === matchKey(book))
    .map((r) => r.artworkUrl100.replace(/\/\d+x\d+bb\./, '/400x600bb.'));
}

// Covers of other editions of the same book on Open Library
async function openLibraryCovers(book) {
  const urls = [];
  if (book.id.startsWith('/works/')) {
    const ed = await (await fetch(`https://openlibrary.org${book.id}/editions.json?limit=60`)).json();
    for (const e of ed.entries) {
      const english = !e.languages || e.languages.some((l) => l.key === '/languages/eng');
      if (english) for (const c of e.covers || []) if (c > 0) urls.push(`https://covers.openlibrary.org/b/id/${c}-M.jpg`);
    }
  }
  const q = `${book.title} ${book.author || ''}`;
  const data = await (await fetch('https://openlibrary.org/search.json?limit=10&fields=title,author_name,cover_i&q=' + encodeURIComponent(q))).json();
  for (const d of data.docs) {
    if (d.cover_i && matchKey({ title: d.title, author: (d.author_name || [])[0] }) === matchKey(book)) {
      urls.push(`https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg`);
    }
  }
  return urls;
}

async function allCovers(book) {
  const [a, o] = await Promise.allSettled([appleCovers(book), openLibraryCovers(book)]);
  return [...new Set([...(a.value || []), ...(o.value || [])])].slice(0, 24);
}

async function findCover(book) {
  try {
    return (await appleCovers(book))[0] || null;
  } catch {
    return null;
  }
}

// Fill in covers for search results that have none (one at a time, so it stays quick)
async function fillMissingCovers(list) {
  for (const r of list) {
    if (r.cover || list !== results) continue; // stop if a newer search started
    r.cover = await findCover(r);
    if (r.cover && list === results) renderResults();
  }
}

// Books saved without a cover get one try each
async function fillSavedCovers() {
  for (const b of books.filter((b) => !b.cover && !b.coverTried)) {
    b.cover = (b.isbn && (await isbnCover(b.isbn))) || (await findCover(b));
    b.coverTried = true;
    save();
    renderShelf();
    if (!$('stats-view').hidden) renderStats(); // so new covers show in the calendar too
  }
}

// "Find another cover": show the covers of this same book to pick from
async function showCoverChoices() {
  const b = findBook(openId);
  $('d-cover-note').textContent = 'Looking for covers of this book…';
  $('d-cover-choices').innerHTML = '';
  let covers = [];
  try { covers = await allCovers(b); } catch { }
  if (openId !== b.id) return;
  covers = covers.filter((c) => c !== b.cover);
  if (!covers.length) {
    $('d-cover-note').textContent = 'No other covers found for this book. Try "Use my own photo".';
    return;
  }
  $('d-cover-note').textContent = 'Tap the cover you want:';
  $('d-cover-choices').innerHTML = covers.map((c) => `<button type="button" data-cover="${c}"><img src="${c}" alt="" loading="lazy"></button>`).join('');
}

$('d-cover-choices').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  findBook(openId).cover = btn.dataset.cover;
  save();
  renderCover();
  $('d-cover-choices').innerHTML = '';
  $('d-cover-note').textContent = '';
});

// Hide covers that fail to load (Open Library sometimes has empty ones)
$('d-cover-choices').addEventListener('error', (e) => e.target.closest('button')?.remove(), true);

// "Use my own photo": shrink the picture so it doesn't fill up the phone's storage
function ownCover(file) {
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = Math.round((img.height / img.width) * 240);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    findBook(openId).cover = canvas.toDataURL('image/jpeg', 0.75);
    save();
    renderCover();
    URL.revokeObjectURL(img.src);
  };
  img.src = URL.createObjectURL(file);
}

function renderCover() {
  $('d-cover').innerHTML = coverHtml(findBook(openId));
}

$('d-cover-find').addEventListener('click', showCoverChoices);
$('d-cover-file').addEventListener('change', (e) => {
  if (e.target.files[0]) ownCover(e.target.files[0]);
  e.target.value = '';
});

// ---------- Series ----------
// Open Library knows the series for many books. If it doesn't, you can type the series yourself.

function seriesFrom(d) {
  if (!d.series_key || !d.series_key.length) return {};
  return { seriesKey: d.series_key[0], seriesName: d.series_name?.[0] || '', seriesNo: d.series_position?.[0] || '' };
}

// Look up the series of a saved book (once)
async function findSeries(b) {
  if (b.seriesKey || b.seriesChecked) return;
  b.seriesChecked = true;
  try {
    const q = `${b.title} ${b.author || ''}`;
    const data = await (await fetch('https://openlibrary.org/search.json?limit=5&fields=title,author_name,series_key,series_name,series_position&q=' + encodeURIComponent(q))).json();
    const hit = data.docs.find((d) => d.series_key && matchKey({ title: d.title, author: (d.author_name || [])[0] }) === matchKey(b));
    if (hit) Object.assign(b, seriesFrom(hit));
  } catch {
    b.seriesChecked = false; // try again next time
  }
  save();
}

const seriesCache = {};

// All books in a series, in order: #1, #2, ... (bundles like "1-3" are left out)
async function seriesBooks(key) {
  if (!seriesCache[key]) {
    const data = await (await fetch(`https://openlibrary.org/search.json?q=series_key:${key}&limit=50&fields=key,title,author_name,cover_i,first_publish_year,series_key,series_position`)).json();
    const byNo = {};
    for (const d of data.docs) {
      const no = d.series_position?.[d.series_key.indexOf(key)];
      if (!no || !/^\d+(\.\d+)?$/.test(no)) continue;
      if (byNo[no] && byNo[no].cover) continue; // keep the one with a cover
      byNo[no] = {
        id: d.key, title: d.title, author: (d.author_name || []).slice(0, 2).join(', '),
        year: d.first_publish_year || null,
        cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null,
        seriesKey: key, seriesNo: no,
      };
    }
    seriesCache[key] = Object.values(byNo).sort((a, b) => a.seriesNo - b.seriesNo);
  }
  return seriesCache[key];
}

// Your copy of a series book, even if you added it from Apple Books
function mineOf(r) {
  return findBook(r.id) || books.find((b) => matchKey(b) === matchKey(r));
}

async function renderSeries() {
  const b = findBook(openId);
  const box = $('d-series');
  box.innerHTML = '';
  await findSeries(b);
  if (openId !== b.id) return; // another book was opened meanwhile

  let list = [];
  if (b.seriesKey) {
    box.innerHTML = '<p class="note">Loading series…</p>';
    try { list = await seriesBooks(b.seriesKey); } catch { }
    if (openId !== b.id) return;
    list = list.map((r) => ({ ...r, seriesName: b.seriesName }));
  } else if (b.seriesName) {
    // A series you typed yourself: show your own books with that name
    list = books.filter((x) => x.seriesName === b.seriesName).sort((x, y) => (x.seriesNo || 0) - (y.seriesNo || 0));
  }

  if (!b.seriesName) {
    box.innerHTML = '<button type="button" class="link" id="series-set">Part of a series? Add it</button>';
    return;
  }
  box.innerHTML = `
    <span class="label">Series: <b>${escapeHtml(b.seriesName)}</b>${b.seriesNo ? ' #' + escapeHtml(b.seriesNo) : ''}
      <button type="button" class="link" id="series-set">edit</button></span>
    <div class="series-row">${list.map((r) => {
    const mine = mineOf(r);
    const status = mine ? (mine.id === b.id ? 'This book' : '✓ ' + SHELVES[mine.shelf]) : '+ Want to read';
    return `<button type="button" class="series-book ${mine ? 'mine' : ''}" data-id="${escapeHtml(r.id)}">
        ${coverHtml(r)}<small>#${escapeHtml(r.seriesNo || '?')}</small><span>${status}</span></button>`;
  }).join('')}</div>`;
  box.querySelectorAll('.series-book').forEach((btn) => btn.addEventListener('click', () => {
    const r = list.find((x) => x.id === btn.dataset.id);
    const mine = mineOf(r);
    if (mine) { if (mine.id !== b.id) openBook(mine.id); return; }
    addBook({ ...r, seriesName: b.seriesName }, false); // straight onto Want to read
    renderSeries();
  }));
}

// Type the series name and number yourself
$('d-series').addEventListener('click', (e) => {
  if (e.target.id !== 'series-set') return;
  const b = findBook(openId);
  const name = prompt('Series name', b.seriesName || '');
  if (name === null) return;
  const no = name.trim() ? prompt('Which book in the series? (number)', b.seriesNo || '') : '';
  b.seriesName = name.trim();
  b.seriesNo = (no || '').trim();
  b.seriesKey = null; // your own series, not Open Library's
  b.seriesChecked = true;
  save();
  renderSeries();
});

// ---------- Author page ----------
// Uses the author's page on Apple Books, which lists all their books (translations are left out).

let authorBooks = [];

$('d-author').addEventListener('click', (e) => {
  const name = e.target.dataset.author;
  if (name) openAuthor(name);
});

async function openAuthor(name) {
  $('author-name').textContent = name;
  $('author-note').textContent = 'Looking up their books…';
  $('author-list').innerHTML = '';
  authorBooks = [];
  $('author-sheet').showModal();
  try {
    authorBooks = await booksByAuthor(name, findBook(openId));
    $('author-note').textContent = authorBooks.length ? `${authorBooks.length} books. Tap Add to put one on Want to read.` : 'No books found for this author.';
  } catch {
    $('author-note').textContent = "Couldn't load their books. Are you online?";
  }
  renderAuthor();
}

// Other people can share an author's name, so this filters out books that are clearly not theirs
async function booksByAuthor(name, fromBook) {
  const norm = (x) => x.toLowerCase().replace(/[^a-z]/g, '');
  const skip = /box ?set|bundle|collection|pack |books \d+-\d+|\/|contiene|summary|study guide|horoscope/i;
  const nonFiction = /religio|educat|health|self-improve|business|cook|professional|reference|science|history|biograph|tax|textbook/i;

  // Apple Books: find the author's page(s) (some have more than one), then all their books
  const fromApple = async () => {
    const found = await (await fetch('https://itunes.apple.com/search?media=ebook&attribute=authorTerm&country=us&limit=25&term=' + encodeURIComponent(name))).json();
    const ids = [...new Set(found.results.filter((r) => norm(r.artistName.split(/,|&/)[0]) === norm(name)).map((r) => r.artistId))].slice(0, 3);
    if (!ids.length) return [];
    const all = await (await fetch(`https://itunes.apple.com/lookup?id=${ids.join(',')}&entity=ebook&country=us&limit=200`)).json();
    return all.results
      .filter((r) => r.wrapperType !== 'artist' && r.trackName && isEnglish(r.description) && !skip.test(r.trackName))
      .filter((r) => !(r.genres || []).some((g) => nonFiction.test(g)))
      .map((r) => ({
        id: 'apple-' + r.trackId,
        title: r.trackName,
        author: name,
        year: r.releaseDate ? Number(r.releaseDate.slice(0, 4)) : null,
        cover: r.artworkUrl100 ? r.artworkUrl100.replace(/\/\d+x\d+bb\./, '/400x600bb.') : null,
      }));
  };

  // Open Library: English books with a cover by this author (finds books Apple doesn't sell)
  const fromOL = async () => {
    const fields = 'key,title,author_name,author_key,cover_i,first_publish_year,language,subject,series_key,series_name,series_position';
    // Use the exact author of the book you opened, if Open Library knows it
    let query = 'author=' + encodeURIComponent(name);
    try {
      const own = await (await fetch(`https://openlibrary.org/search.json?limit=5&fields=author_name,author_key&q=${encodeURIComponent(fromBook.title + ' ' + name)}`)).json();
      for (const d of own.docs) {
        const i = (d.author_name || []).findIndex((a) => norm(a) === norm(name));
        if (i >= 0 && d.author_key?.[i]) { query = 'q=author_key:' + d.author_key[i]; break; }
      }
    } catch { }
    const data = await (await fetch(`https://openlibrary.org/search.json?limit=100&fields=${fields}&${query}`)).json();
    return data.docs
      .filter((d) => (d.author_name || []).some((a) => norm(a) === norm(name)))
      .filter((d) => d.cover_i && (!d.language || d.language.includes('eng')) && !skip.test(d.title))
      .filter((d) => !(d.subject || []).slice(0, 6).some((x) => nonFiction.test(x)))
      .map((d) => ({
        id: d.key,
        title: d.title,
        author: name,
        year: d.first_publish_year || null,
        cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null,
        ...seriesFrom(d),
      }));
  };

  const [a, o] = await Promise.allSettled([fromApple(), fromOL()]);
  if (a.status === 'rejected' && o.status === 'rejected') throw a.reason;
  const apple = a.value || [];
  let ol = o.value || [];
  // Books much older than their first book on Apple are usually someone else with the same name
  const firstYear = Math.min(...apple.map((r) => r.year || 9999));
  if (apple.length) ol = ol.filter((r) => !r.year || r.year >= firstYear - 4);
  return mergeResults(apple, ol)
    .sort((x, y) => (x.year || 9999) - (y.year || 9999));
}

// Rough check that a book's blurb is in English, so translations don't fill the list
function isEnglish(html) {
  const text = (html || '').replace(/<[^>]+>/g, ' ').slice(0, 500);
  return (text.match(/\b(the|and|her|his|she|he|with|for|is|to|of|you|but)\b/gi) || []).length >= 6;
}

function renderAuthor() {
  $('author-list').innerHTML = authorBooks.map((r) => {
    const mine = mineOf(r);
    return `<li data-id="${r.id}">${coverHtml(r)}${bookInfoHtml(r)}
      ${mine ? `<span class="added">✓ ${SHELVES[mine.shelf]}</span>` : '<button type="button" class="primary">Add</button>'}</li>`;
  }).join('');
}

$('author-list').addEventListener('click', (e) => {
  const li = e.target.closest('li');
  if (!li) return;
  const r = authorBooks.find((x) => x.id === li.dataset.id);
  const mine = mineOf(r);
  if (mine) {
    $('author-sheet').close();
    return openBook(mine.id);
  }
  if (e.target.tagName === 'BUTTON') {
    addBook(r, false); // straight onto Want to read
    renderAuthor();
  }
});

// ---------- Book details ----------

let openId = null;

function openBook(id) {
  const b = findBook(id);
  openId = id;
  renderCover();
  $('d-cover-note').textContent = '';
  $('d-cover-choices').innerHTML = '';
  $('d-title').textContent = b.title;
  // Each author is a link to all their books
  $('d-author').innerHTML = [
    (b.author || '').split(',').map((a) => a.trim()).filter(Boolean)
      .map((a) => `<button type="button" class="link author-link" data-author="${escapeHtml(a)}">${escapeHtml(a)}</button>`).join(', '),
    b.year,
  ].filter(Boolean).join(' · ');
  $('d-review').value = b.review;
  renderDetails();
  renderSeries();
  if (!$('book-sheet').open) $('book-sheet').showModal();
  remember();
  $('book-sheet').scrollTop = 0;
}

function renderDetails() {
  const b = findBook(openId);
  document.querySelectorAll('#d-shelves button').forEach((btn) =>
    btn.classList.toggle('active', btn.dataset.shelf === b.shelf));
  setDatePicker('started', b.started);
  setDatePicker('finished', b.finished);
  $('d-finished-label').hidden = b.shelf !== 'read';
  renderProgress();
  document.querySelectorAll('#d-scales .scale').forEach((row) => {
    const field = row.dataset.field;
    row.querySelector('div').innerHTML = [1, 2, 3, 4, 5]
      .map((n) => `<button type="button" data-n="${n}" class="${n <= b[field] ? '' : 'off'}" aria-label="${field} ${n}">${SCALES[field]}</button>`)
      .join('');
  });
  const chip = (t) => `<button type="button" data-trope="${escapeHtml(t)}" class="${b.tropes.includes(t) ? 'on' : ''}">${escapeHtml(t)}</button>`;
  $('d-pairings').innerHTML = PAIRINGS.map(chip).join('');
  $('d-queer').innerHTML = QUEER.map(chip).join('');
  $('d-tropes').innerHTML = allTropes().map(chip).join('');
}

// Pairings, queer rep and tropes are all saved as tags on the book
$('d-pairings').addEventListener('click', toggleTag);
$('d-queer').addEventListener('click', toggleTag);
$('d-tropes').addEventListener('click', toggleTag);
function toggleTag(e) {
  const t = e.target.dataset.trope;
  if (!t) return;
  const b = findBook(openId);
  b.tropes = b.tropes.includes(t) ? b.tropes.filter((x) => x !== t) : [...b.tropes, t];
  save();
  renderDetails();
}

function addOwnTrope() {
  const t = $('d-trope-input').value.trim();
  if (!t) return;
  const b = findBook(openId);
  if (!b.tropes.includes(t)) b.tropes.push(t);
  $('d-trope-input').value = '';
  save();
  renderDetails();
}
$('d-trope-add').addEventListener('click', addOwnTrope);
$('d-trope-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); addOwnTrope(); }
});

$('d-shelves').addEventListener('click', (e) => {
  const shelf = e.target.dataset.shelf;
  if (!shelf) return;
  const b = findBook(openId);
  b.shelf = shelf;
  if (shelf !== 'want') b.started = b.started || today();
  b.finished = shelf === 'read' ? b.finished || today() : null;
  save();
  renderDetails();
});

// ---------- How far you are (for books you're reading) ----------

function renderProgress() {
  const b = findBook(openId);
  $('d-progress').hidden = b.shelf !== 'reading';
  $('d-progress-at').value = b.progress || '';
  $('d-progress-unit').value = b.progressUnit || '%';
  $('d-pages').value = b.pages || '';
  $('d-pages-wrap').hidden = $('d-progress-unit').value !== 'page';
  $('d-progress-bar').style.width = (percentRead(b) || 0) + '%';
}

$('d-progress').addEventListener('change', (e) => {
  const b = findBook(openId);
  const unit = $('d-progress-unit').value;
  b.pages = Number($('d-pages').value) || null;
  let at = Math.max(0, Number($('d-progress-at').value) || 0);
  // Switching between % and page: keep the same spot when we know the number of pages
  if (e.target.id === 'd-progress-unit' && at && b.pages) {
    at = unit === 'page' ? Math.round((at / 100) * b.pages) : Math.round((at / b.pages) * 100);
  }
  b.progress = at || null;
  b.progressUnit = unit;
  save();
  renderProgress();
});

// ---------- Dates ----------
// Simple day / month / year menus. The day is optional: '2025-06' means "some time in June 2025".

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function buildDatePickers() {
  const thisYear = new Date().getFullYear();
  const opt = (value, label) => `<option value="${value}">${label}</option>`;
  document.querySelectorAll('.date-pick').forEach((box) => {
    box.innerHTML = `
      <select class="day"><option value="">Day</option>${Array.from({ length: 31 }, (_, i) => opt(String(i + 1).padStart(2, '0'), i + 1)).join('')}</select>
      <select class="month"><option value="">Month</option>${MONTHS.map((m, i) => opt(String(i + 1).padStart(2, '0'), m)).join('')}</select>
      <select class="year">${Array.from({ length: 40 }, (_, i) => opt(thisYear - i, thisYear - i)).join('')}</select>`;
  });
}

function setDatePicker(field, value) {
  const box = document.querySelector(`.date-pick[data-field=${field}]`);
  const [y, m, d] = (value || '').split('-');
  box.querySelector('.year').value = y || new Date().getFullYear();
  box.querySelector('.month').value = m || '';
  box.querySelector('.day').value = d || '';
}

function readDatePicker(field) {
  const box = document.querySelector(`.date-pick[data-field=${field}]`);
  const y = box.querySelector('.year').value;
  const m = box.querySelector('.month').value;
  const d = box.querySelector('.day').value;
  if (!m) return null; // no month picked: no date
  return d ? `${y}-${m}-${d}` : `${y}-${m}`;
}

document.querySelectorAll('.date-pick').forEach((box) =>
  box.addEventListener('change', () => {
    const b = findBook(openId);
    if (box.dataset.field === 'started') {
      const oldStart = b.started;
      b.started = readDatePicker('started');
      // The finish date follows the start date, unless you already set it yourself
      const finishWasAuto = !b.finished || b.finished === today() || b.finished === oldStart || b.finished < (b.started || '');
      if (b.shelf === 'read' && b.started && finishWasAuto) b.finished = b.started;
    } else {
      b.finished = readDatePicker('finished') || b.started || today();
    }
    save();
    renderDetails();
  }));

buildDatePickers();

$('d-scales').addEventListener('click', (e) => {
  const n = Number(e.target.dataset.n);
  if (!n) return;
  const field = e.target.closest('.scale').dataset.field;
  const b = findBook(openId);
  b[field] = b[field] === n ? 0 : n; // tap the same icon again to clear
  save();
  renderDetails();
});

$('d-remove').addEventListener('click', () => {
  if (!confirm('Remove this book?')) return;
  books = books.filter((b) => b.id !== openId);
  save();
  $('book-sheet').close();
});

$('book-sheet').addEventListener('close', () => {
  const b = findBook(openId);
  if (b) {
    b.review = $('d-review').value.trim();
    save();
  }
  renderShelf();
  renderResults();
});

// Tap outside a sheet to close it
document.querySelectorAll('dialog').forEach((d) =>
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

// ---------- Switching screens ----------

function showView(view) {
  $('shelf-view').hidden = view !== 'shelf';
  $('add-view').hidden = view !== 'add';
  $('stats-view').hidden = view !== 'stats';
  if (view === 'stats') renderStats();
  document.querySelectorAll('#tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  remember();
}

$('tabbar').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  showView(btn.dataset.view);
  if (btn.dataset.view === 'add') $('search-input').focus();
});

// ---------- Stay on the same page after a refresh ----------

function remember() {
  const view = ['shelf', 'add', 'stats'].find((v) => !$(v + '-view').hidden);
  const book = $('book-sheet').open ? openId : null;
  localStorage.setItem('place', JSON.stringify({ view, shelf: currentShelf, statsView, calMonth, book }));
}

function goBackToPlace() {
  let place = {};
  try { place = JSON.parse(localStorage.getItem('place')) || {}; } catch { }
  if (SHELVES[place.shelf]) currentShelf = place.shelf;
  if (STATS_VIEWS[place.statsView]) statsView = place.statsView;
  if (/^\d{4}-\d{2}$/.test(place.calMonth || '')) calMonth = place.calMonth;
  renderShelf();
  showView(['shelf', 'add', 'stats'].includes(place.view) ? place.view : 'shelf');
  if (place.book && findBook(place.book)) openBook(place.book);
}

// ---------- Stats ----------

let statsView = 'overview';
const STATS_VIEWS = { overview: 'Overview', calendar: 'Calendar', tropes: 'Tropes' };

function renderStats() {
  if (window.placeReady) remember();
  const year = new Date().getFullYear();
  const read = books.filter((b) => b.shelf === 'read');
  const thisYear = read.filter((b) => (b.finished || '').startsWith(String(year)));
  const goal = Number(localStorage.getItem('goal') || 0);
  const pct = goal ? Math.round((thisYear.length / goal) * 100) : 0; // can go past 100%

  // Books finished per month this year
  const months = Array(12).fill(0);
  thisYear.forEach((b) => { const m = Number(b.finished.slice(5, 7)); if (m) months[m - 1]++; });
  const maxMonth = Math.max(1, ...months);

  // Averages over read books that have a score
  const avg = (field) => {
    const scored = read.filter((b) => b[field] > 0);
    return scored.length ? (scored.reduce((sum, b) => sum + b[field], 0) / scored.length).toFixed(1) : '–';
  };

  // How many books with each tag you read this year (all of them, most first)
  const counts = {};
  thisYear.forEach((b) => b.tropes.forEach((t) => (counts[t] = (counts[t] || 0) + 1)));
  const inView = ([t]) =>
    statsView === 'pairing' ? PAIRINGS.includes(t) : statsView === 'queer' ? QUEER.includes(t) : !PAIRINGS.includes(t) && !QUEER.includes(t);
  const tagCounts = Object.entries(counts).filter(inView).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const switcher = `<nav class="chips stats-switch">${Object.entries(STATS_VIEWS)
    .map(([k, label]) => `<button data-view="${k}" class="${k === statsView ? 'active' : ''}">${label}</button>`).join('')}</nav>`;

  if (statsView === 'calendar') {
    $('stats-view').innerHTML = switcher + calendarHtml();
    return;
  }

  if (statsView !== 'overview') {
    $('stats-view').innerHTML = switcher + `
      <div class="stat-card">
        <h2>${STATS_VIEWS[statsView]} read in ${year}</h2>
        ${tagCounts.length ? tagCounts.map(([t, n]) => `<div class="avg-row"><span>${escapeHtml(t)}</span><b>${n} ${n === 1 ? 'book' : 'books'}</b></div>`).join('')
        : '<p class="note" style="margin:0">Nothing yet. Add these tags to the books you finish this year.</p>'}
      </div>`;
    return;
  }


  $('stats-view').innerHTML = switcher + `
    <div class="stat-card">
      <h2>${year} reading goal</h2>
      <div class="big">${thisYear.length}${goal ? `<small style="font-size:1rem;color:var(--muted)"> / ${goal} books</small>` : ''}</div>
      ${goal ? `<div class="bar"><div style="width:${Math.min(100, pct)}%"></div></div><p class="note" style="margin:0">${pct}% done${pct >= 100 ? ` 🎉 ${thisYear.length - goal ? `${thisYear.length - goal} over your goal` : 'Goal reached'}` : ''}</p>` : ''}
      <div class="goal-row" style="margin-top:10px">Goal: <input id="goal-input" type="number" min="0" value="${goal || ''}" placeholder="0"> books this year</div>
    </div>
    <div class="stat-card">
      <h2>Books per month</h2>
      <div class="months">${months.map((n, i) => `<div>${n || ''}<i style="height:${(n / maxMonth) * 70}%"></i>${'JFMAMJJASOND'[i]}</div>`).join('')}</div>
    </div>
    <div class="stat-card">
      <h2>Your averages</h2>
      <div class="avg-row"><span>⭐ Rating</span><b>${avg('rating')}</b></div>
      <div class="avg-row"><span>🌶️ Spice</span><b>${avg('spice')}</b></div>
      <div class="avg-row"><span>💧 Tears</span><b>${avg('tears')}</b></div>
      <p class="note" style="margin-bottom:0">${read.length} ${read.length === 1 ? 'book' : 'books'} read in total</p>
    </div>
`;

  $('goal-input').addEventListener('change', (e) => {
    localStorage.setItem('goal', Math.max(0, Number(e.target.value) || 0));
    renderStats();
  });
}

// ---------- Calendar: one month, each book a bar from start to finish ----------

let calMonth = today().slice(0, 7); // '2026-12'

// '2026-03' (month only) counts as the 1st of that month
const dayOf = (d) => new Date((d.length === 7 ? d + '-01' : d.slice(0, 10)) + 'T12:00');

function calendarHtml() {
  const first = new Date(calMonth + '-01T12:00');
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // Monday first
  const dayNo = (date) => Math.round((date - first) / 864e5) + 1; // 1 = first of the month

  // Books read or being read in this month, with their first and last day in it
  const shown = [];
  books.forEach((b) => {
    if (b.shelf === 'want' || !(b.started || b.finished)) return;
    let from = dayOf(b.started || b.finished);
    let to = b.finished ? dayOf(b.finished) : b.shelf === 'reading' ? dayOf(today()) : from;
    if (to < from) [from, to] = [to, from];
    const a = Math.max(1, dayNo(from)), z = Math.min(days, dayNo(to));
    if (a <= z) shown.push({ b, a, z, startsHere: dayNo(from) >= 1, endsHere: dayNo(to) <= days });
  });
  shown.sort((x, y) => x.a - y.a || y.z - x.z);

  // One row per week. Each book gets a lane in the row, so bars never overlap.
  let weeks = '';
  for (let start = 1 - lead; start <= days; start += 7) {
    const end = start + 6;
    const cells = Array.from({ length: 7 }, (_, i) => start + i)
      .map((d, i) => `<span class="cal-day ${d === dayNo(dayOf(today())) && calMonth === today().slice(0, 7) ? 'today' : ''}" style="grid-column:${i + 1}">${d >= 1 && d <= days ? d : ''}</span>`).join('');
    const lanes = []; // last day used in each lane
    const bars = shown.filter((s) => s.a <= end && s.z >= start).map((s) => {
      const a = Math.max(s.a, start), z = Math.min(s.z, end);
      let lane = lanes.findIndex((last) => last < a);
      if (lane < 0) lane = lanes.length;
      lanes[lane] = z;
      const round = `${a === s.a && s.startsHere ? 'l' : ''}${z === s.z && s.endsHere ? 'r' : ''}`;
      // The cover repeats along the bar, one per day; no cover = a pink bar with the title
      const look = s.b.cover ? `background-image:url(&quot;${escapeHtml(s.b.cover)}&quot;)` : '';
      return `<button type="button" class="cal-bar ${round} ${s.b.cover ? 'has-cover' : ''}" data-id="${escapeHtml(s.b.id)}" title="${escapeHtml(s.b.title)}"
        style="grid-column:${a - start + 1} / ${z - start + 2};grid-row:${lane + 2};${look}">${s.b.cover ? '' : `<b>${escapeHtml(s.b.title)}</b>`}</button>`;
    }).join('');
    weeks += `<div class="cal-week">${cells}${bars}</div>`;
  }

  const n = shown.length;
  const label = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  return `<div class="stat-card cal">
      <div class="cal-head"><button type="button" class="cal-nav" data-step="-1" aria-label="Previous month">‹</button>
        <h2>${label}</h2><button type="button" class="cal-nav" data-step="1" aria-label="Next month">›</button></div>
      <div class="cal-names">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<span>${d}</span>`).join('')}</div>
      ${weeks}
      <p class="note" style="margin:8px 0 0">${n ? `${n} ${n === 1 ? 'book' : 'books'} this month. Tap one to open it.` : 'No books with dates this month.'}</p>
    </div>`;
}

$('stats-view').addEventListener('click', (e) => {
  const nav = e.target.closest('.cal-nav');
  if (nav) {
    const d = new Date(calMonth + '-15T12:00');
    d.setMonth(d.getMonth() + Number(nav.dataset.step));
    calMonth = d.toISOString().slice(0, 7);
    return renderStats();
  }
  const bar = e.target.closest('.cal-bar');
  if (bar) return openBook(bar.dataset.id);
  const btn = e.target.closest('.stats-switch button');
  if (!btn) return;
  statsView = btn.dataset.view;
  renderStats();
});

// ---------- Backup ----------

$('menu-btn').addEventListener('click', () => $('menu-sheet').showModal());

$('export-btn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(books, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `naughtyreads-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
});

$('import-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const imported = JSON.parse(await file.text());
    if (!Array.isArray(imported)) throw new Error();
    if (!confirm(`Replace your list with the ${imported.length} books in this backup?`)) return;
    books = imported.map(withDefaults);
    save();
    renderShelf();
    $('menu-sheet').close();
  } catch {
    alert("That file isn't a Naughtyreads backup.");
  }
  e.target.value = '';
});

// ---------- Helpers ----------

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

renderShelf();
fillSavedCovers();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

// ---------- Import from Goodreads ----------
// Goodreads: My Books > Import and export > Export library. That gives a .csv file to pick here.

$('goodreads-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const rows = parseCsv(await file.text());
    const head = rows.shift();
    const col = (name) => head.indexOf(name);
    if (col('Title') < 0 || col('Exclusive Shelf') < 0) throw new Error();
    const shelfOf = { read: 'read', 'currently-reading': 'reading', 'to-read': 'want' };
    const date = (d) => (d ? d.replace(/\//g, '-') : null); // 2024/06/20 -> 2024-06-20
    let added = 0, skipped = 0;
    for (const r of rows) {
      if (!r[col('Title')]) continue;
      // "Icebreaker (Maple Hills, #1)" -> title Icebreaker, series Maple Hills #1
      const m = r[col('Title')].match(/^(.*?)\s*\(([^()]*?),?\s*#([\d.]+)\)$/);
      const book = withDefaults({
        id: 'gr-' + r[col('Book Id')],
        title: m ? m[1] : r[col('Title')],
        author: r[col('Author')],
        year: Number(r[col('Original Publication Year')] || r[col('Year Published')]) || null,
        isbn: asIsbn((r[col('ISBN13')] || '').replace(/[="]/g, '')) || asIsbn((r[col('ISBN')] || '').replace(/[="]/g, '')),
        cover: null,
        shelf: shelfOf[r[col('Exclusive Shelf')]] || 'want',
        rating: Number(r[col('My Rating')]) || 0,
        pages: Number(r[col('Number of Pages')]) || null,
        review: (r[col('My Review')] || '').replace(/<br\s*\/?>/g, '\n'),
        // your own Goodreads shelves (like "spicy" or "mm") become tags
        tropes: (r[col('Bookshelves')] || '').split(',').map((t) => t.trim()).filter((t) => t && !shelfOf[t]),
        added: date(r[col('Date Added')]) || new Date().toISOString(),
        finished: shelfOf[r[col('Exclusive Shelf')]] === 'read' ? date(r[col('Date Read')]) || date(r[col('Date Added')]) : null,
        ...(m ? { seriesName: m[2], seriesNo: m[3], seriesChecked: true } : {}),
      });
      if (books.some((b) => b.id === book.id || matchKey(b) === matchKey(book))) { skipped++; continue; }
      books.push(book);
      added++;
    }
    save();
    renderShelf();
    alert(`Imported ${added} books from Goodreads${skipped ? ` (${skipped} were already here)` : ''}. Covers will fill in over the next few minutes.`);
    $('menu-sheet').close();
    fillSavedCovers();
  } catch {
    alert("That doesn't look like a Goodreads export. On Goodreads go to My Books > Import and export > Export library.");
  }
});

// Reads a CSV file into rows of cells (handles commas and quotes inside cells)
function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// ---------- Helpers ----------

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

renderShelf();
goBackToPlace();
window.placeReady = true;
fillSavedCovers();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
