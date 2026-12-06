// My Books: a simple personal reading list.
// Everything is saved in the browser (localStorage) on this device.

const SHELVES = { want: 'Want to read', reading: 'Reading', read: 'Read' };
const SCALES = { rating: '⭐', spice: '🌶️', tears: '💧' }; // each is scored 0 to 5
const $ = (id) => document.getElementById(id);

// ---------- Saving and loading ----------

let books = JSON.parse(localStorage.getItem('books') || '[]').map(withDefaults);
// Each book: { id, title, author, year, cover, shelf, rating, spice, tears, review, added, finished }

// Books saved before spice and tears existed get 0 for them
function withDefaults(b) {
  return { rating: 0, spice: 0, tears: 0, review: '', ...b };
}

function save() {
  localStorage.setItem('books', JSON.stringify(books));
}

function findBook(id) {
  return books.find((b) => b.id === id);
}

// ---------- My books ----------

let currentShelf = 'reading';

function coverHtml(book) {
  return book.cover
    ? `<img class="cover" src="${book.cover}" alt="" loading="lazy">`
    : `<div class="cover">${escapeHtml(book.title)}</div>`;
}

// Small icon row for a book in a list, like ⭐⭐⭐⭐  🌶️🌶️  💧
function iconsHtml(b) {
  return Object.entries(SCALES)
    .filter(([field]) => b[field] > 0)
    .map(([field, icon]) => `<span>${icon.repeat(b[field])}</span>`)
    .join('');
}

function bookInfoHtml(b) {
  return `<div class="info"><b>${escapeHtml(b.title)}</b>
    <span class="by">${b.author ? 'by ' + escapeHtml(b.author) : ''}${b.year ? ' · ' + b.year : ''}</span>
    <div class="icons">${b.shelf ? iconsHtml(b) : ''}</div></div>`;
}

function renderShelf() {
  const list = books.filter((b) => b.shelf === currentShelf).sort((a, b) => b.added.localeCompare(a.added));

  $('shelf-list').innerHTML = list.map((b) => `<li data-id="${b.id}">${coverHtml(b)}${bookInfoHtml(b)}</li>`).join('');

  const thisYear = new Date().getFullYear().toString();
  const readThisYear = books.filter((b) => b.shelf === 'read' && (b.finished || '').startsWith(thisYear)).length;
  $('shelf-note').textContent =
    list.length === 0 ? 'Nothing here yet. Tap "Add a book" to find one.'
    : currentShelf === 'read' ? `${list.length} read in total, ${readThisYear} in ${thisYear}.`
    : `${list.length} ${list.length === 1 ? 'book' : 'books'}`;

  document.querySelectorAll('#shelf-tabs button').forEach((btn) => {
    const count = books.filter((b) => b.shelf === btn.dataset.shelf).length;
    btn.innerHTML = `${SHELVES[btn.dataset.shelf]}<span class="count">${count}</span>`;
    btn.classList.toggle('active', btn.dataset.shelf === currentShelf);
  });
}

$('shelf-tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  currentShelf = btn.dataset.shelf;
  renderShelf();
});

$('shelf-list').addEventListener('click', (e) => {
  const li = e.target.closest('li');
  if (li) openBook(li.dataset.id);
});

// ---------- Searching Open Library ----------

let results = [];

$('search-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = $('search-input').value.trim();
  if (!q) return;
  $('search-input').blur();
  $('search-note').textContent = 'Searching…';
  $('search-list').innerHTML = '';
  try {
    const url = 'https://openlibrary.org/search.json?limit=20&fields=key,title,author_name,cover_i,first_publish_year&q=' + encodeURIComponent(q);
    const data = await (await fetch(url)).json();
    results = data.docs.map((d) => ({
      id: d.key,
      title: d.title,
      author: (d.author_name || []).slice(0, 2).join(', '),
      year: d.first_publish_year || null,
      cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null,
    }));
    $('search-note').textContent = results.length ? '' : 'No books found. Try other words, or add it by hand.';
    renderResults();
  } catch {
    $('search-note').textContent = "Couldn't search. Are you online?";
  }
});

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

function addBook(info) {
  books.push(withDefaults({ ...info, shelf: 'want', added: new Date().toISOString(), finished: null }));
  save();
  renderShelf();
  renderResults();
  openBook(info.id); // so you can pick the shelf straight away
}

// ---------- Adding by hand ----------

$('manual-btn').addEventListener('click', () => {
  $('manual-form').reset();
  $('manual-sheet').showModal();
});

$('manual-sheet').addEventListener('close', () => {
  if ($('manual-sheet').returnValue !== 'add') return;
  const title = $('m-title').value.trim();
  if (!title) return;
  addBook({ id: 'own-' + Date.now(), title, author: $('m-author').value.trim(), year: null, cover: null });
});

// ---------- Book details ----------

let openId = null;

function openBook(id) {
  const b = findBook(id);
  openId = id;
  $('d-cover').src = b.cover || '';
  $('d-cover').hidden = !b.cover;
  $('d-title').textContent = b.title;
  $('d-author').textContent = [b.author, b.year].filter(Boolean).join(' · ');
  $('d-review').value = b.review;
  renderDetails();
  $('book-sheet').showModal();
}

function renderDetails() {
  const b = findBook(openId);
  document.querySelectorAll('#d-shelves button').forEach((btn) =>
    btn.classList.toggle('active', btn.dataset.shelf === b.shelf));
  document.querySelectorAll('#d-scales .scale').forEach((row) => {
    const field = row.dataset.field;
    row.querySelector('div').innerHTML = [1, 2, 3, 4, 5]
      .map((n) => `<button type="button" data-n="${n}" class="${n <= b[field] ? '' : 'off'}" aria-label="${field} ${n}">${SCALES[field]}</button>`)
      .join('');
  });
}

$('d-shelves').addEventListener('click', (e) => {
  const shelf = e.target.dataset.shelf;
  if (!shelf) return;
  const b = findBook(openId);
  b.shelf = shelf;
  b.finished = shelf === 'read' ? b.finished || new Date().toISOString() : null;
  save();
  renderDetails();
});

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

$('tabbar').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  $('shelf-view').hidden = btn.dataset.view !== 'shelf';
  $('add-view').hidden = btn.dataset.view !== 'add';
  document.querySelectorAll('#tabbar button').forEach((b) => b.classList.toggle('active', b === btn));
  if (btn.dataset.view === 'add') $('search-input').focus();
});

// ---------- Backup ----------

$('menu-btn').addEventListener('click', () => $('menu-sheet').showModal());

$('export-btn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(books, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `my-books-${new Date().toISOString().slice(0, 10)}.json`;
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
    alert("That file isn't a My Books backup.");
  }
  e.target.value = '';
});

// ---------- Helpers ----------

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

renderShelf();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
