// Katalog frontów: okno szczegółów i koszyk (wspólny dla wszystkich stron).

// Rysunki giętych liczą się z wybranych wymiarów; moduł pobiera się dopiero przy otwarciu takiego wzoru.
const VER = new URL(document.currentScript.src).search;
let drawing = null;
const STORE_KEY = 'primo-fronty';
// Adres panelu zamówień. Ma go tylko wersja na hosting z PHP; bez niego koszyk działa jako podgląd i niczego nie wysyła.
const API = document.querySelector('meta[name="primo-api"]')?.content || '';

const state = { list: [] };
try {
  const saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
  if (Array.isArray(saved.list)) state.list = saved.list.filter((r) => /^(F[A-Z0-9]{1,3}|(FGN|FGP|FGO|EGL)-F(G|R\d\d)|SZT)$/.test(r.code));
} catch { /* bez pamięci przeglądarki lista działa do odświeżenia */ }

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch { /* jw. */ }
}

// ---------- Wykończenie na zdjęciach: lakier albo fornir ----------
// Które wykończenia ma podstrona, decyduje przełącznik w jej HTML (angielskie go nie mają: tylko lakier).
const FINISHES = { lakier: 'lakier', dab: 'fornir dąb', orzech: 'fornir orzech' };
const item = document.querySelector('[data-item]'); // strona pojedynczego wzoru
const finishSwitch = document.querySelector('.toolbar [data-pick], [data-item] [data-pick]');
const FINISH_KEY = 'primo-wykonczenie';
let finish = 'lakier';
try {
  const saved = localStorage.getItem(FINISH_KEY);
  if (finishSwitch?.querySelector(`[data-finish="${CSS.escape(saved || '')}"]`)) finish = saved;
} catch { /* jw. */ }
const photo = (code, shot, f = finish) => code === 'SZT' ? 'assets/kategorie/sztukateria.webp' : `assets/katalog/${f}/${shot}_${code}.webp`;
const onlyLacquer = (code) => code === 'SZT' || (/^F[AB]/.test(code) && !/^FA1[56]$/.test(code));
// Fronty gięte mają w kodzie typ i ryflowanie (FGN-FR05); szerokość wynika z promienia, więc na liście zmienia się tylko wysokość i sztuki.
const isBent = (code) => code.includes('-');
const nameOf = (r) => escapeHtml(isBent(r.code) && r.name ? r.name : r.code === 'SZT' ? 'Sztukateria' : r.code);
const finishOf = (r) => (Object.hasOwn(FINISHES, r.f) && !onlyLacquer(r.code) ? r.f : 'lakier');

// Numer RAL przy lakierze: Classic (7016), Design (210 70 10) albo Effect (110-1). Puste = kolor do ustalenia, null = błędny zapis.
const ralOf = (v) => {
  const t = String(v || '').toUpperCase().replace(/^\s*RAL/, '').trim();
  if (!t || /^[1-9]\d{3}$/.test(t) || /^\d{3}-[\dM]$/.test(t)) return t;
  const m = /^(\d{3})[ -]?(\d\d)[ -]?(\d\d)$/.exec(t);
  return m ? m.slice(1).join(' ') : null;
};
const RAL_ERR = 'Wpisz numer RAL, np. 7016, albo zostaw puste.';
const finishText = (r) => FINISHES[finishOf(r)] + (finishOf(r) === 'lakier' && r.ral ? ` RAL ${ralOf(r.ral) || r.ral}` : '');

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- Koszyk: fronty → dane → numer zamówienia ----------
const quote = document.createElement('dialog');
quote.className = 'sheet sheet--quote';
quote.setAttribute('aria-labelledby', 'quote-title');
quote.innerHTML = `
  <div class="sheet__top"><h2 id="quote-title" tabindex="-1"></h2><button class="sheet__close" type="button" data-close aria-label="Zamknij">×</button></div>
  <div data-cart><div data-rows></div>
    <div class="quote__end" data-end><p class="quote__msg" role="alert" data-cart-msg></p><button class="btn-solid" type="button" data-next>DALEJ</button></div></div>
  <form class="quote__form" data-send novalidate hidden>
    <ul class="quote__sum" data-sum></ul>
    ${[['firma', 'Firma*', 'text', 'organization', 150], ['osoba', 'Imię i nazwisko*', 'text', 'name', 100], ['telefon', 'Telefon*', 'tel', 'tel', 40], ['mail', 'E-mail*', 'email', 'email', 190]]
      .map(([name, label, type, auto, max]) => `<label class="field"><span class="field__label">${label}</span><input class="field__input" name="${name}" type="${type}" autocomplete="${auto}" maxlength="${max}" required></label>`).join('')}
    <label class="field"><span class="field__label">Uwagi, np. kolor NCS</span><textarea class="field__input" name="uwagi" rows="3" maxlength="3000"></textarea></label>
    <label class="quote__trap" aria-hidden="true">Nie wypełniaj<input name="www" tabindex="-1" autocomplete="off"></label>
    <p class="quote__note">${API ? 'Nic teraz nie płacisz. Zadzwonimy, żeby potwierdzić szczegóły i cenę.' : 'To wersja podglądowa: zamówienie nie zostanie wysłane.'}</p>
    <p class="quote__note">Co robimy z Twoimi danymi, opisujemy w <a class="link" href="polityka-prywatnosci.html" target="_blank">polityce prywatności</a>.</p>
    <p class="quote__msg" role="alert" data-msg></p>
    <div class="quote__act"><button class="btn-solid" type="submit">ZŁÓŻ ZAMÓWIENIE</button><button class="btn-line" type="button" data-back>Wróć</button></div>
  </form>
  <div data-done hidden></div>`;
document.body.append(quote);
const $q = (s) => quote.querySelector(s);

const size = (r) => isBent(r.code) ? `wys. ${r.h || '?'} mm` : (r.w || r.h ? `${r.w || '?'} × ${r.h || '?'} mm` : 'wymiar do ustalenia');
function updateCount() {
  document.querySelectorAll('[data-quote-count]').forEach((el) => {
    el.hidden = !state.list.length;
    el.textContent = state.list.length;
  });
  // Znacznik na karcie wzoru, który jest już w koszyku.
  document.querySelectorAll('[data-front]').forEach((front) => {
    const rows = state.list.filter((r) => r.code === front.dataset.front);
    const pieces = rows.reduce((sum, r) => sum + (Number(r.q) || 0), 0);
    const tag = front.querySelector('[data-front-tag]');
    tag.hidden = !rows.length;
    tag.textContent = pieces ? `✓ W koszyku: ${pieces} szt.` : '✓ W koszyku';
  });
}

const TITLES = { cart: 'Koszyk', send: 'Twoje dane', done: 'Dziękujemy' };
function step(name, focus) {
  ['cart', 'send', 'done'].forEach((k) => { $q(`[data-${k}]`).hidden = k !== name; });
  $q('#quote-title').textContent = TITLES[name];
  $q('[data-msg]').textContent = '';
  $q('[data-cart-msg]').textContent = '';
  quote.scrollTop = 0;
  if (focus) $q('#quote-title').focus();
}

function renderQuote() {
  step('cart');
  $q('[data-end]').hidden = !state.list.length;
  $q('[data-rows]').innerHTML = state.list.length
    ? state.list.map((r, i) => `
      <div class="quote__row">
        <img class="quote__img" src="${photo(r.code, 'przod', finishOf(r))}" alt="">
        <div class="quote__name"><b>${nameOf(r)}</b>${r.desc ? `<span>${escapeHtml(r.desc)}</span>` : ''}<span>${FINISHES[finishOf(r)]}</span></div>
        <button class="sheet__close" type="button" data-remove="${i}" aria-label="Usuń ${nameOf(r)}">×</button>
        <div class="quote__fields${finishOf(r) === 'lakier' && !isBent(r.code) ? ' quote__fields--4' : ''}">${[['w', 'Szer. [mm]'], ['h', 'Wys. [mm]'], ['q', 'Sztuk']].slice(isBent(r.code) ? 1 : 0)
          .map(([key, label]) => `<label class="field"><span class="field__label">${label}</span><input class="field__input" type="number" min="1" inputmode="numeric" data-i="${i}" data-key="${key}" value="${Number(r[key]) || ''}"></label>`).join('')}${finishOf(r) === 'lakier'
          ? `<label class="field"><span class="field__label">RAL</span><input class="field__input" type="text" maxlength="13" placeholder="np. 7016" autocomplete="off" data-i="${i}" data-key="ral" value="${escapeHtml(r.ral || '')}"></label>` : ''}</div>
      </div>`).join('')
    : '<p class="quote__empty">Koszyk jest pusty. Otwórz wzór i kliknij „Dodaj do koszyka”.</p>';
  updateCount();
}

function addToQuote(row, button) {
  state.list.push(row);
  save();
  renderQuote();
  button.textContent = 'Dodano ✓';
  clearTimeout(button.resetTimer);
  button.resetTimer = setTimeout(() => { button.textContent = 'Dodaj do koszyka'; }, 1600);
}

quote.addEventListener('input', (e) => {
  const { i, key } = e.target.dataset;
  if (!key) return;
  state.list[i][key] = e.target.value;
  e.target.removeAttribute('aria-invalid');
  save();
  updateCount();
});
quote.addEventListener('click', (e) => {
  const remove = e.target.closest('[data-remove]');
  if (remove) {
    state.list.splice(Number(remove.dataset.remove), 1);
    save();
    renderQuote();
  } else if (e.target.closest('[data-back]')) {
    renderQuote();
    $q('#quote-title').focus();
  } else if (e.target.closest('[data-next]')) {
    // Pierwsze złe pole zatrzymuje w koszyku.
    const bad = [...quote.querySelectorAll('[data-key]')].filter((el) => {
      const max = el.dataset.key === 'q' ? 9999 : 3200;
      const wrong = el.dataset.key === 'ral' ? ralOf(el.value) === null : !(Number.isInteger(Number(el.value)) && el.value >= 1 && el.value <= max);
      el.toggleAttribute('aria-invalid', false);
      if (wrong) el.setAttribute('aria-invalid', 'true');
      return wrong;
    });
    if (bad.length) {
      $q('[data-cart-msg]').textContent = bad[0].dataset.key === 'ral' ? RAL_ERR : 'Sprawdź zaznaczone pola. Wymiary mogą mieć najwyżej 3200 mm.';
      bad[0].focus();
      return;
    }
    $q('[data-sum]').innerHTML = state.list.map((r) => `<li><b>${nameOf(r)}</b><span>${escapeHtml(`${finishText(r)}, ${size(r)}, ${r.q} szt.`)}</span></li>`).join('');
    step('send', true);
  }
});
// Wysyłka do panelu zamówień. Klucz pilnuje, żeby powtórzone wysłanie tego samego koszyka nie założyło drugiego zamówienia.
let sendKey = null;
let sentJson = '';
$q('[data-send]').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const msg = $q('[data-msg]');
  const mark = (names) => {
    [...form.elements].forEach((el) => el.removeAttribute('aria-invalid'));
    names.forEach((n) => form.elements[n]?.setAttribute('aria-invalid', 'true'));
    form.elements[names[0]]?.focus();
  };
  const bad = [...form.elements].filter((el) => el.name && !el.checkValidity()).map((el) => el.name);
  mark(bad);
  if (bad.length) { msg.textContent = 'Uzupełnij zaznaczone pola.'; return; }
  if (!API) {
    $q('[data-done]').innerHTML = '<p class="quote__empty">Tak zobaczy to klient po złożeniu zamówienia. W wersji podglądowej nic nie zostało wysłane, a koszyk zostaje bez zmian.</p>';
    step('done', true);
    return;
  }
  const data = {
    ...Object.fromEntries(new FormData(form)),
    pozycje: state.list.map((r) => ({ kod: isBent(r.code) && r.name ? r.name : r.code, opis: r.desc, wykonczenie: finishOf(r), ral: ralOf(r.ral) || '', szer: r.w, wys: r.h, sztuk: r.q })),
  };
  const json = JSON.stringify(data);
  if (json !== sentJson) { sendKey = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''); sentJson = json; }
  const button = form.querySelector('[type=submit]');
  button.disabled = true;
  msg.textContent = 'Wysyłam…';
  try {
    const res = await fetch(`${API}wycena.php`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, klucz: sendKey }) });
    const out = await res.json();
    if (res.ok) {
      window.gtag?.('event', 'zamowienie_wyslane', { pozycje: state.list.length });
      state.list = [];
      save();
      form.reset();
      renderQuote();
$q('[data-done]').innerHTML = `<p class="quote__empty">Zamówienie nr <b>${Number(out.numer)}</b> jest już u nas. Zadzwonimy, żeby potwierdzić szczegóły i cenę.${out.mail ? ' Potwierdzenie wysłaliśmy na podany e-mail.' : ''}</p>`;
      step('done', true);
    } else {
      if (out.pola) mark(out.pola);
      msg.textContent = out.blad;
    }
  } catch {
    msg.textContent = 'Nie udało się wysłać. Sprawdź połączenie i spróbuj ponownie.';
  } finally {
    button.disabled = false;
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
const SHOTS = [['detal', 'Z bliska'], ['przod', 'Na wprost'], ['kat', 'Pod kątem'], ['przekroj', 'Przekrój'], ['rysunek', 'Rysunek techniczny']];
const BLANK = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%221%22 height=%221%22/%3E';
const shotsOf = (code) => SHOTS.filter(([s]) => !isBent(code) || s === 'detal' || s === 'przod' || (s === 'rysunek' && code !== 'SZT'));
const firstShot = (code) => (isBent(code) ? 'przod' : 'detal');
// Okno wzoru: osobne kwadratowe zdjęcia 1600 x 1600.
const bigPhoto = (code, shot) => shot === 'rysunek' && !isBent(code) ? `assets/rysunki/${code}.svg` : `assets/katalog/${finish}/duze/${shot}_${code}.webp`;
const thumb = (code, shot) => shot === 'rysunek' && !isBent(code) ? `assets/rysunki/${code}.svg` : `assets/katalog/${finish}/mini/${shot}_${code}.webp`;
// Pola w oknie: płaskie mają szerokość i wysokość, gięte parametry łuku z katalogu.
const range = (a, b, step) => Array.from({ length: (b - a) / step + 1 }, (_, i) => a + i * step);
const mm = (v) => String(v).padStart(3, '0');
const HEIGHT = ['h', 'Wys.'];
const PIECES = ['q', 'Sztuk', 1];
const FIELDS = {
  flat: [['w', 'Szer. [mm]'], ['h', 'Wys. [mm]'], PIECES],
  FGN: [['r', 'Promień', 300, range(50, 600, 50)], ['n', 'Końce', 'N0', [['N0', 'N0: bez przedłużenia'], ['N1', 'N1: jednostronne'], ['N2', 'N2: obustronne']]], HEIGHT, PIECES],
  FGP: [['r', 'Promień', 300, range(50, 600, 50)], ['l', 'Dług. L', 700], HEIGHT, PIECES],
  FGO: [['sw', 'Szer. W', 600, [600, 700, 800]], ['z', 'Boki Z', 0, [[0, 'brak'], ...range(110, 200, 10)]], HEIGHT, PIECES],
  EGL: [['r', 'Promień', 300, range(200, 400, 50)], HEIGHT, PIECES],
};
const BENT_CODE = {
  FGN: (v) => `FGN-${v.n}-R${mm(v.r)}`,
  FGP: (v) => `FGP-R${mm(v.r)}-L${v.l || '?'}`,
  FGO: (v) => (Number(v.z) ? `FGOP-R100-W${v.sw}-Z${v.z}` : `FGO-R100-W${v.sw}`),
  EGL: (v) => `EGL-R${mm(v.r)}`,
};
const fieldHtml = ([key, label, value = '', options]) => `<label class="field"><span class="field__label">${label}</span>${options
  ? `<select class="field__input" data-size="${key}">${options.map((o) => (Array.isArray(o) ? o : [o, o])).map(([v, t]) => `<option value="${v}"${v === value ? ' selected' : ''}>${t}</option>`).join('')}</select>`
  : `<input class="field__input" type="number" min="1" inputmode="numeric" data-size="${key}" value="${value}"${label === 'Wys.' || key === 'l' ? ' placeholder="mm"' : ''}>`}</label>`;
let refreshDetail = () => {};
// Okno mają tylko fronty gięte. Karta płaskiego wzoru jest zwykłym linkiem do jego strony.
if (fronts.some((f) => isBent(f.dataset.front))) {
  const detail = document.createElement('dialog');
  detail.className = 'sheet sheet--front';
  detail.setAttribute('aria-labelledby', 'front-title');
  detail.innerHTML = `
    <div class="detail__pic"><div class="detail__big"><img data-img alt="" width="1600" height="1600"><p class="detail__noimg" role="status" data-noimg></p><a class="detail__pdf" href="#" data-pdf hidden download>Pobierz PDF</a></div>
      <div class="detail__thumbs" role="group" aria-label="Zdjęcia">${SHOTS.map(([shot, label]) => `<button type="button" data-shot="${shot}" aria-label="${label}"><img alt=""></button>`).join('')}</div></div>
    <div class="detail__txt">
      <div class="detail__head"><h2 id="front-title" tabindex="-1" autofocus></h2><p class="product__price" data-price></p></div>
      <p class="detail__line" data-desc></p>
      <p class="detail__err" role="alert" data-err></p>
      ${finishSwitch ? finishSwitch.outerHTML : ''}
      <div class="detail__size" data-sizes></div>
      <div class="detail__act"><button class="btn-solid" type="button" data-add>Dodaj do koszyka</button>
        <button class="btn-line" type="button" data-step="-1" aria-label="Poprzedni wzór">←</button><button class="btn-line" type="button" data-step="1" aria-label="Następny wzór">→</button></div>
    </div>
    <button class="sheet__close" type="button" data-close aria-label="Zamknij">×</button>`;
  document.body.append(detail);
  sheets.push(detail);
  const $d = (s) => detail.querySelector(s);
  let current = 0;
  let currentShot = 'detal';
  // Rysunek giętego: miniatura i duży obraz zawsze dla wymiarów z pól. Błędny wymiar ukrywa rysunek, zamiast pokazać stary.
  const bentArgs = () => {
    const v = values();
    return [kind, fronts[current].dataset.front.split('-')[1], v, BENT_CODE[kind](v)];
  };
  const drawBent = async () => {
    if (kind === 'flat' || !isBent(fronts[current].dataset.front)) return;
    try { drawing ||= await import(`./rysunek.js${VER}`); } catch { return; }
    if (kind === 'flat') return;
    const args = bentArgs();
    const err = kind === 'FGP' && outOfRange({ ...args[2], h: 0 });
    const src = err ? '' : drawing.adresSvg(drawing.rysunek(...args));
    const big = currentShot === 'rysunek';
    $d('[data-shot="rysunek"]').firstElementChild.src = src || BLANK;
    if (!big) return;
    $d('[data-img]').src = src || BLANK;
    $d('[data-img]').alt = err ? err[1] : `Rysunek techniczny ${args[3]} ${args[1]}`;
    $d('[data-pdf]').hidden = Boolean(err);
    $d('[data-noimg]').textContent = err ? err[1] : '';
  };
  const setShot = (code, shot) => {
    currentShot = shot;
    $d('[data-noimg]').textContent = '';
    const live = shot === 'rysunek' && isBent(code);
    $d('[data-img]').src = live ? BLANK : bigPhoto(code, shot);
    $d('.detail__big').classList.toggle('is-drawing', shot === 'rysunek');
    $d('.detail__big').classList.toggle('is-bent', isBent(code));
    $d('[data-pdf]').hidden = shot !== 'rysunek';
    if (shot === 'rysunek' && !live) $d('[data-pdf]').href = `assets/rysunki/${code}.pdf`;
    $d('[data-img]').alt = `Front ${code}: ${SHOTS.find(([s]) => s === shot)[1].toLowerCase()}`;
    detail.querySelectorAll('[data-shot]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.shot === shot)));
    if (live) drawBent();
  };

  const setThumbs = (code) => {
    const shots = shotsOf(code).map(([s]) => s);
    detail.style.setProperty('--n', shots.length);
    detail.querySelectorAll('[data-shot]').forEach((b) => {
      b.hidden = !shots.includes(b.dataset.shot);
      if (!b.hidden && !(isBent(code) && b.dataset.shot === 'rysunek')) b.firstElementChild.src = thumb(code, b.dataset.shot);
    });
    drawBent();
  };
  // Pola zależą od typu frontu; przy przechodzeniu strzałkami w obrębie typu wpisane wymiary zostają.
  let kind = '';
  const values = () => Object.fromEntries([...detail.querySelectorAll('[data-size]')].map((input) => [input.dataset.size, input.value]));
  const setTitle = () => { $d('#front-title').textContent = kind === 'flat' ? fronts[current].dataset.front : BENT_CODE[kind](values()); };
  // Pole RAL jest tylko przy lakierze; numer zostaje przy przechodzeniu między wzorami.
  let ral = '';
  const setRal = () => {
    const on = finish === 'lakier';
    const n = FIELDS[kind].length + (on ? 1 : 0);
    $d('[data-ral-field]').hidden = !on;
    $d('[data-sizes]').classList.toggle('detail__size--4', n >= 4);
    $d('[data-sizes]').classList.toggle('detail__size--5', n === 5);
  };
  const setKind = (next) => {
    if (next === kind) return;
    kind = next;
    $d('[data-sizes]').innerHTML = FIELDS[kind].map(fieldHtml).join('')
      + `<label class="field" data-ral-field><span class="field__label">RAL</span><input class="field__input" type="text" maxlength="13" placeholder="np. 7016" autocomplete="off" data-ral value="${escapeHtml(ral)}"></label>`;
    setRal();
  };
  refreshDetail = () => {
    if (!detail.open) return;
    setRal();
    const code = fronts[current].dataset.front;
    setThumbs(code);
    setShot(code, currentShot);
  };

  // Tylko krótka nazwa z karty (np. „Wałek 19”); wymiary frezu są na rysunku technicznym.
  const shortName = (front) => (isBent(front.dataset.front) ? front.dataset.opis : front.querySelector('.front__desc')?.textContent.trim() || '');
  const show = (i) => {
    current = (i + fronts.length) % fronts.length;
    const front = fronts[current];
    const code = front.dataset.front;
    setKind(front.dataset.kind || 'flat');
    setRal();
    setTitle();
    $d('[data-desc]').textContent = isBent(code) && !code.endsWith('FG') ? `${code.split('-')[1]} ${front.dataset.opis}` : shortName(front);
    $d('[data-price]').innerHTML = front.querySelector('.product__price').innerHTML;
    setThumbs(code);
    setShot(code, detail.open ? currentShot : firstShot(code));
    $d('[data-err]').textContent = '';
    $d('[data-add]').textContent = 'Dodaj do koszyka';
    if (!detail.open) detail.showModal();
    detail.scrollTop = 0;
  };

  fronts.forEach((front, i) => {
    front.querySelector('[data-front-open]').addEventListener('click', () => show(i));
  });
  // Wymiary wpisuje klient; bez szerokości, wysokości i liczby sztuk front nie trafia na listę.
  const wrong = (input) => input.tagName === 'INPUT' && !(Number(input.value) >= 1);
  $d('[data-sizes]').addEventListener('input', (e) => {
    const isRal = 'ral' in e.target.dataset;
    if (isRal) ral = e.target.value;
    if (isRal || !wrong(e.target)) e.target.removeAttribute('aria-invalid');
    if (!detail.querySelector('[aria-invalid]')) $d('[data-err]').textContent = '';
    if (isRal) return;
    setTitle();
    drawBent();
  });
  $d('[data-pdf]').addEventListener('click', async (e) => {
    if (!isBent(fronts[current].dataset.front)) return;
    e.preventDefault();
    const link = e.currentTarget;
    if (link.dataset.busy) return;
    link.dataset.busy = '1';
    link.textContent = 'Przygotowuję…';
    try {
      const args = bentArgs();
      const url = URL.createObjectURL(await drawing.pdf(...args));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${args[3]}-${args[1]}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      link.textContent = 'Pobierz PDF';
    } catch {
      link.textContent = 'Nie udało się, spróbuj ponownie';
    }
    delete link.dataset.busy;
  });
  // Zakresy z katalogu giętych: wysokość do 3200 mm, L od R+50 do 700 mm.
  const outOfRange = (v) => {
    if (kind === 'flat') return null;
    if (Number(v.h) > 3200) return ['h', 'Wysokość może mieć najwyżej 3200 mm.'];
    if (kind === 'FGP' && (Number(v.l) < Number(v.r) + 50 || Number(v.l) > 700)) return ['l', `Długość L: od ${Number(v.r) + 50} do 700 mm.`];
    return null;
  };
  $d('[data-add]').addEventListener('click', (e) => {
    const sizes = [...detail.querySelectorAll('[data-size]')];
    const bad = sizes.filter(wrong);
    sizes.forEach((input) => (wrong(input) ? input.setAttribute('aria-invalid', 'true') : input.removeAttribute('aria-invalid')));
    const v = values();
    const range = bad.length ? null : outOfRange(v);
    if (range) bad.push($d(`[data-size="${range[0]}"]`));
    $d('[data-err]').textContent = range ? range[1] : bad.length ? 'Wpisz wymiary i liczbę sztuk.' : '';
    if (bad.length) { bad[0].setAttribute('aria-invalid', 'true'); bad[0].focus(); return; }
    const color = finish === 'lakier' ? ralOf(ral) : '';
    if (color === null) {
      $d('[data-ral]').setAttribute('aria-invalid', 'true');
      $d('[data-err]').textContent = RAL_ERR;
      $d('[data-ral]').focus();
      return;
    }
    $d('[data-ral]').removeAttribute('aria-invalid');
    const code = fronts[current].dataset.front;
    const row = { code, desc: shortName(fronts[current]), ral: color, f: finish, h: v.h, q: v.q };
    if (kind === 'flat') row.w = v.w;
    else row.name = `${BENT_CODE[kind](v)} ${code.split('-')[1]}`;
    addToQuote(row, e.currentTarget);
  });
  detail.querySelectorAll('[data-shot]').forEach((b) => b.addEventListener('click', () => setShot(fronts[current].dataset.front, b.dataset.shot)));
  detail.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => show(current + Number(b.dataset.step))));
  detail.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, [data-pick]')) return;
    if (e.key === 'ArrowLeft') show(current - 1);
    if (e.key === 'ArrowRight') show(current + 1);
  });
}

function applyFinish(next) {
  finish = next;
  document.querySelectorAll('[data-finish]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.finish === finish)));
  document.querySelectorAll('[data-pick]').forEach((p) => {
    p.querySelector('[data-pick-name]').textContent = p.querySelector(`[data-finish="${finish}"]`).textContent;
    p.querySelector('[data-pick-swatch]').className = `swatch swatch--${finish}`;
  });
  fronts.forEach((front) => {
    const [main, alt] = front.querySelectorAll('.front__shot img');
    [[main, 'przod'], [alt, isBent(front.dataset.front) ? 'detal' : 'kat']].forEach(([img, shot]) => {
      const src = photo(front.dataset.front, shot);
      if (img.getAttribute('src') !== src) img.src = src;
    });
  });
  refreshDetail();
}
if (item) {
  const $i = (s) => item.querySelector(s);
  const code = item.dataset.item;
  let shot = 'detal';
  const itemSrc = (s, dir) => (s === 'rysunek' ? `assets/rysunki/${code}.svg` : `assets/katalog/${finish}/${dir}/${s}_${code}.webp`);
  const setSrc = (img, src) => { if (img.getAttribute('src') !== src) img.src = src; };
  const showShot = () => {
    setSrc($i('[data-item-img]'), itemSrc(shot, 'duze'));
    $i('.item__big').classList.toggle('is-drawing', shot === 'rysunek');
    item.querySelectorAll('[data-item-shot]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.itemShot === shot));
      setSrc(b.firstElementChild, itemSrc(b.dataset.itemShot, 'mini'));
    });
  };
  refreshDetail = () => {
    showShot();
    $i('[data-item-ral-field]').hidden = finish !== 'lakier';
  };
  item.querySelectorAll('[data-item-shot]').forEach((b) => b.addEventListener('click', () => { shot = b.dataset.itemShot; showShot(); }));
  item.addEventListener('input', (e) => { e.target.removeAttribute('aria-invalid'); $i('[data-item-err]').textContent = ''; });
  $i('[data-item-add]').addEventListener('click', (e) => {
    const inputs = [...item.querySelectorAll('[data-item-size]')];
    const ral = $i('[data-item-ral]');
    const color = finish === 'lakier' ? ralOf(ral.value) : '';
    const bad = inputs.filter((el) => !(Number.isInteger(Number(el.value)) && el.value >= 1 && el.value <= (el.dataset.itemSize === 'q' ? 9999 : 3200)));
    if (color === null) bad.push(ral);
    [...inputs, ral].forEach((el) => el.removeAttribute('aria-invalid'));
    bad.forEach((el) => el.setAttribute('aria-invalid', 'true'));
    $i('[data-item-err]').textContent = !bad.length ? '' : bad[0] === ral ? RAL_ERR : bad.some((el) => el.value > 3200) ? 'Wymiary mogą mieć najwyżej 3200 mm.' : 'Wpisz wymiary i liczbę sztuk.';
    if (bad.length) { bad[0].focus(); return; }
    const v = Object.fromEntries(inputs.map((el) => [el.dataset.itemSize, el.value]));
    addToQuote({ code, desc: item.dataset.opis, ral: color, f: finish, ...v }, e.currentTarget);
  });
  const want = location.hash.slice(1);
  if (item.querySelector(`[data-finish="${CSS.escape(want)}"]`)) finish = want;
}
if (fronts.length || item) {
  applyFinish(finish);
  document.querySelectorAll('[data-finish]').forEach((b) => b.addEventListener('click', () => {
    applyFinish(b.dataset.finish);
    try { localStorage.setItem(FINISH_KEY, finish); } catch { /* jw. */ }
  }));
}

// Lista rozwijana wykończeń: na pasku i w oknie wzoru.
document.querySelectorAll('[data-pick]').forEach((p) => {
  const open = p.querySelector('[data-pick-open]');
  const menu = p.querySelector('[data-pick-menu]');
  const options = [...menu.querySelectorAll('button')];
  const toggle = (on, focus) => {
    menu.hidden = !on;
    open.setAttribute('aria-expanded', String(on));
    if (focus) (on ? menu.querySelector('[aria-pressed="true"]') : open).focus();
  };
  open.addEventListener('click', (e) => toggle(menu.hidden, e.detail === 0)); // z klawiatury od razu na liście
  menu.addEventListener('click', (e) => { if (e.target.closest('button')) toggle(false, true); });
  p.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) { e.preventDefault(); e.stopPropagation(); toggle(false, true); }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    if (menu.hidden) { toggle(true, true); return; }
    const next = options.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
    options[(next + options.length) % options.length].focus();
  });
  p.addEventListener('focusout', (e) => { if (e.relatedTarget && !p.contains(e.relatedTarget)) toggle(false); });
  document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !p.contains(e.target)) toggle(false); });
});

// Link do konkretnego wzoru: gięty otwiera okno, a dawny adres płaskiego (ryflowane.html#fr05-orzech) przenosi na jego stronę.
if (fronts.length) {
  const [id, want] = location.hash.slice(1).split('-');
  const front = fronts.find((f) => f.id === id);
  const page = front?.querySelector('a[data-front-open]');
  if (page) location.replace(page.getAttribute('href') + (want ? `#${want}` : ''));
  else if (front) {
    if (document.querySelector(`[data-finish="${CSS.escape(want || '')}"]`)) applyFinish(want);
    front.scrollIntoView({ block: 'center' });
    front.querySelector('[data-front-open]').click();
  }
}

// Zamykanie okien przyciskiem i kliknięciem w tło.
sheets.forEach((sheet) => sheet.addEventListener('click', (e) => {
  if (e.target === sheet || e.target.closest('[data-close]')) sheet.close();
}));

// ---------- Sztukateria: podgląd układu listew ----------
const trim = document.querySelector('[data-trim]');
if (trim) {
  const pick = { profil: 'A', ramy: '1' };
  const inputs = Object.fromEntries([...trim.querySelectorAll('[data-trim-size]')].map((i) => [i.dataset.trimSize, i]));
  const err = trim.querySelector('[data-trim-err]');
  const trimRal = trim.querySelector('[data-trim-ral]');
  trimRal.addEventListener('input', () => { trimRal.removeAttribute('aria-invalid'); err.textContent = ''; });
  const draw = () => {
    const w = Number(inputs.w.value) || 400;
    const h = Number(inputs.h.value) || 720;
    const k = Math.min(320 / w, 320 / h);
    const [fw, fh] = [w * k, h * k];
    const [x, y] = [(400 - fw) / 2, (400 - fh) / 2];
    const m = Math.min(60 * k, fw * 0.2, fh * 0.2);
    const n = Number(pick.ramy);
    const each = (fh - m * (n + 1)) / n;
    const lines = { A: 2, B: 3, C: 4 }[pick.profil]; // liczba krawędzi listwy na podglądzie
    let svg = `<rect x="${x}" y="${y}" width="${fw}" height="${fh}" fill="#fff" stroke="#1a1a1a" stroke-width="1.5"/>`;
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < lines; j += 1) {
        const d = j * 4;
        svg += `<rect x="${x + m + d}" y="${y + m + i * (each + m) + d}" width="${Math.max(fw - 2 * (m + d), 1)}" height="${Math.max(each - 2 * d, 1)}" fill="none" stroke="#1a1a1a" stroke-width="1"/>`;
      }
    }
    trim.querySelector('[data-trim-svg]').innerHTML = svg;
  };
  trim.querySelectorAll('[data-trim-set] button').forEach((b) => b.addEventListener('click', () => {
    pick[b.parentElement.dataset.trimSet] = b.value;
    b.parentElement.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    draw();
  }));
  Object.values(inputs).forEach((input) => input.addEventListener('input', () => {
    input.removeAttribute('aria-invalid');
    err.textContent = '';
    draw();
  }));
  trim.querySelector('[data-trim-add]').addEventListener('click', (e) => {
    const bad = Object.values(inputs).filter((i) => !(Number(i.value) >= 1));
    bad.forEach((i) => i.setAttribute('aria-invalid', 'true'));
    err.textContent = bad.length ? 'Wpisz wymiary i liczbę sztuk.' : '';
    if (bad.length) { bad[0].focus(); return; }
    const color = ralOf(trimRal.value);
    if (color === null) { trimRal.setAttribute('aria-invalid', 'true'); err.textContent = RAL_ERR; trimRal.focus(); return; }
    addToQuote({ code: 'SZT', ral: color, desc: `profil ${pick.profil}, ${pick.ramy === '1' ? '1 rama' : '2 ramy'}`, f: 'lakier', w: inputs.w.value, h: inputs.h.value, q: inputs.q.value }, e.currentTarget);
  });
  draw();
}
