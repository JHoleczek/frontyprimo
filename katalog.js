// Katalog frontów: okno szczegółów i lista do wyceny (wspólna dla wszystkich stron).

const MAIL = 'biuro.primomeble@gmail.com';
const STORE_KEY = 'primo-fronty';

const state = { list: [] };
try {
  const saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
  if (Array.isArray(saved.list)) state.list = saved.list.filter((r) => /^F[A-Z0-9]{1,3}$/.test(r.code));
} catch { /* bez pamięci przeglądarki lista działa do odświeżenia */ }

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch { /* jw. */ }
}

// ---------- Wykończenie na zdjęciach: lakier albo fornir ----------
// Które wykończenia ma podstrona, decyduje przełącznik w jej HTML (angielskie go nie mają: tylko lakier).
const FINISHES = { lakier: 'lakier', dab: 'fornir dąb', orzech: 'fornir orzech' };
const finishSwitch = document.querySelector('.toolbar .finish');
const FINISH_KEY = 'primo-wykonczenie';
let finish = 'lakier';
try {
  const saved = localStorage.getItem(FINISH_KEY);
  if (finishSwitch?.querySelector(`[data-finish="${CSS.escape(saved || '')}"]`)) finish = saved;
} catch { /* jw. */ }
const photo = (code, shot, f = finish) => `assets/katalog/${f}/${shot}_${code}.webp`;
const onlyLacquer = (code) => /^F[AB]/.test(code) && !/^FA1[56]$/.test(code);
const finishOf = (r) => (Object.hasOwn(FINISHES, r.f) && !onlyLacquer(r.code) ? r.f : 'lakier');

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- Lista do wyceny ----------
const quote = document.createElement('dialog');
quote.className = 'sheet sheet--quote';
quote.setAttribute('aria-labelledby', 'quote-title');
quote.innerHTML = `
  <div class="sheet__top"><h2 id="quote-title">Lista do wyceny</h2><button class="sheet__close" type="button" data-close aria-label="Zamknij">×</button></div>
  <div data-rows></div>
  <div class="quote__end" data-end>
    <a class="btn-solid" data-mail>WYŚLIJ MAILEM</a>
    <button class="btn-line" type="button" data-copy>Kopiuj listę</button>
    <p class="quote__msg" role="status" data-msg></p>
  </div>`;
document.body.append(quote);
const $q = (s) => quote.querySelector(s);

const size = (r) => (r.w || r.h ? `${r.w || '?'} × ${r.h || '?'} mm` : 'wymiar do ustalenia');
const listText = () => state.list
  .map((r) => `${r.code} (${r.desc}), ${FINISHES[finishOf(r)]}, ${size(r)}, ${r.q || '?'} szt.`).join('\n');

function updateLinks() {
  $q('[data-mail]').href = `mailto:${MAIL}?subject=${encodeURIComponent('Zapytanie o wycenę frontów')}&body=${
    encodeURIComponent(`Dzień dobry,\r\nproszę o wycenę frontów:\r\n\r\n${listText().replace(/\n/g, '\r\n')}\r\n`)}`;
  document.querySelectorAll('[data-quote-count]').forEach((el) => {
    el.hidden = !state.list.length;
    el.textContent = state.list.length;
  });
  // Znacznik na karcie wzoru, który jest już na liście.
  document.querySelectorAll('[data-front]').forEach((front) => {
    const rows = state.list.filter((r) => r.code === front.dataset.front);
    const pieces = rows.reduce((sum, r) => sum + (Number(r.q) || 0), 0);
    const tag = front.querySelector('[data-front-tag]');
    tag.hidden = !rows.length;
    tag.textContent = pieces ? `✓ Na liście: ${pieces} szt.` : '✓ Na liście';
  });
}

function renderQuote() {
  $q('[data-end]').hidden = !state.list.length;
  $q('[data-msg]').textContent = '';
  $q('[data-rows]').innerHTML = state.list.length
    ? state.list.map((r, i) => `
      <div class="quote__row">
        <img class="quote__img" src="${photo(r.code, 'przod', finishOf(r))}" alt="">
        <div class="quote__name"><b>${r.code}</b><span>${escapeHtml(r.desc)}</span><span>${FINISHES[finishOf(r)]}</span></div>
        <button class="sheet__close" type="button" data-remove="${i}" aria-label="Usuń ${r.code}">×</button>
        <div class="quote__fields">${[['w', 'Szer. [mm]'], ['h', 'Wys. [mm]'], ['q', 'Sztuk']]
          .map(([key, label]) => `<label class="field"><span class="field__label">${label}</span><input class="field__input" type="number" min="1" inputmode="numeric" data-i="${i}" data-key="${key}" value="${Number(r[key]) || ''}"></label>`).join('')}</div>
      </div>`).join('')
    : '<p class="quote__empty">Lista jest pusta. Otwórz wzór i kliknij „Dodaj do wyceny”.</p>';
  updateLinks();
}

function addToQuote(front, button) {
  state.list.push({ code: front.dataset.front, desc: front.dataset.opis, f: finish, w: '', h: '', q: 1 });
  save();
  renderQuote();
  button.textContent = 'Dodano ✓';
  clearTimeout(button.resetTimer);
  button.resetTimer = setTimeout(() => { button.textContent = 'Dodaj do wyceny'; }, 1600);
}

quote.addEventListener('input', (e) => {
  const { i, key } = e.target.dataset;
  if (!key) return;
  state.list[i][key] = e.target.value;
  save();
  updateLinks();
});
quote.addEventListener('click', async (e) => {
  const remove = e.target.closest('[data-remove]');
  if (remove) {
    state.list.splice(Number(remove.dataset.remove), 1);
    save();
    renderQuote();
  } else if (e.target.closest('[data-copy]')) {
    try {
      await navigator.clipboard.writeText(listText());
      $q('[data-msg]').textContent = 'Skopiowano listę.';
    } catch {
      $q('[data-msg]').textContent = 'Nie udało się skopiować. Wyślij listę mailem.';
    }
  }
});
document.querySelectorAll('[data-quote-open]').forEach((b) => b.addEventListener('click', () => {
  renderQuote();
  quote.showModal();
}));
renderQuote();

// ---------- Okno szczegółów ----------
const fronts = [...document.querySelectorAll('[data-front]')];
const sheets = [quote];
const SHOTS = [['detal', 'Z bliska'], ['przod', 'Na wprost'], ['kat', 'Pod kątem'], ['przekroj', 'Przekrój']];
// Okno wzoru: osobne kwadratowe zdjęcia 1600 x 1600.
const bigPhoto = (code, shot) => `assets/katalog/${finish}/duze/${shot}_${code}.webp`;
let refreshDetail = () => {};
if (fronts.length) {
  const detail = document.createElement('dialog');
  detail.className = 'sheet sheet--front';
  detail.setAttribute('aria-labelledby', 'front-title');
  detail.innerHTML = `
    <div class="detail__pic"><img data-img alt="" width="1600" height="1600">
      <div class="detail__thumbs" role="group" aria-label="Zdjęcia">${SHOTS.map(([shot, label]) => `<button type="button" data-shot="${shot}" aria-label="${label}"><img alt=""></button>`).join('')}</div></div>
    <div class="detail__txt">
      <div class="sheet__top"><h2 id="front-title"></h2><button class="sheet__close" type="button" data-close aria-label="Zamknij">×</button></div>
      <p data-desc></p>
      <p class="product__price" data-price></p>
      ${finishSwitch ? finishSwitch.outerHTML : ''}
      <dl class="front__data" data-dl></dl>
      <p class="detail__note" data-note></p>
      <div class="detail__act"><button class="btn-solid" type="button" data-add>Dodaj do wyceny</button>
        <button class="btn-line" type="button" data-step="-1" aria-label="Poprzedni wzór">←</button><button class="btn-line" type="button" data-step="1" aria-label="Następny wzór">→</button></div>
    </div>`;
  document.body.append(detail);
  sheets.push(detail);
  const $d = (s) => detail.querySelector(s);
  let current = 0;
  let currentShot = 'detal';
  const setShot = (code, shot) => {
    currentShot = shot;
    $d('[data-img]').src = bigPhoto(code, shot);
    $d('[data-img]').alt = `Front ${code}: ${SHOTS.find(([s]) => s === shot)[1].toLowerCase()}`;
    detail.querySelectorAll('[data-shot]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.shot === shot)));
  };

  const setThumbs = (code) => detail.querySelectorAll('[data-shot]').forEach((b) => { b.firstElementChild.src = bigPhoto(code, b.dataset.shot); });
  refreshDetail = () => {
    if (!detail.open) return;
    const code = fronts[current].dataset.front;
    setThumbs(code);
    setShot(code, currentShot);
  };

  const show = (i) => {
    current = (i + fronts.length) % fronts.length;
    const front = fronts[current];
    const code = front.dataset.front;
    const data = front.querySelector('.front__data');
    $d('#front-title').textContent = code;
    $d('[data-desc]').textContent = front.dataset.opis;
    $d('[data-price]').innerHTML = front.querySelector('.product__price').innerHTML;
    setThumbs(code);
    setShot(code, detail.open ? currentShot : 'detal');
    $d('[data-dl]').innerHTML = data.innerHTML;
    $d('[data-note]').textContent = data.dataset.uwaga;
    $d('[data-add]').textContent = 'Dodaj do wyceny';
    if (!detail.open) detail.showModal();
    detail.scrollTop = 0;
  };

  fronts.forEach((front, i) => {
    front.querySelector('[data-front-open]').addEventListener('click', () => show(i));
  });
  $d('[data-add]').addEventListener('click', (e) => addToQuote(fronts[current], e.currentTarget));
  detail.querySelectorAll('[data-shot]').forEach((b) => b.addEventListener('click', () => setShot(fronts[current].dataset.front, b.dataset.shot)));
  detail.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => show(current + Number(b.dataset.step))));
  detail.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') show(current - 1);
    if (e.key === 'ArrowRight') show(current + 1);
  });
}

function applyFinish(next) {
  finish = next;
  document.querySelectorAll('[data-finish]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.finish === finish)));
  fronts.forEach((front) => {
    const [main, alt] = front.querySelectorAll('.front__shot img');
    [[main, 'przod'], [alt, 'kat']].forEach(([img, shot]) => {
      const src = photo(front.dataset.front, shot);
      if (img.getAttribute('src') !== src) img.src = src;
    });
  });
  refreshDetail();
}
if (fronts.length) {
  applyFinish(finish);
  document.querySelectorAll('[data-finish]').forEach((b) => b.addEventListener('click', () => {
    applyFinish(b.dataset.finish);
    try { localStorage.setItem(FINISH_KEY, finish); } catch { /* jw. */ }
  }));
}

// Link do konkretnego wzoru, np. ryflowane.html#fr05-orzech (Bestsellery): ustawia wykończenie i otwiera okno.
if (fronts.length) {
  const [id, want] = location.hash.slice(1).split('-');
  const front = fronts.find((f) => f.id === id);
  if (front) {
    if (document.querySelector(`[data-finish="${CSS.escape(want || '')}"]`)) applyFinish(want);
    front.scrollIntoView({ block: 'center' });
    front.querySelector('[data-front-open]').click();
  }
}

// Zamykanie okien przyciskiem i kliknięciem w tło.
sheets.forEach((sheet) => sheet.addEventListener('click', (e) => {
  if (e.target === sheet || e.target.closest('[data-close]')) sheet.close();
}));
