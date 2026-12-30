// Katalog frontów: listy, strona wzoru i koszyk (wspólny dla wszystkich stron).

// Rysunki giętych liczą się z wybranych wymiarów; moduł pobiera się tylko na stronie giętego wzoru.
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

// ---------- Lista wzorów i strona wzoru ----------
const fronts = [...document.querySelectorAll('[data-front]')];
const BLANK = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%221%22 height=%221%22/%3E';
const mm = (v) => String(v).padStart(3, '0');
const BENT_CODE = {
  FGN: (v) => `FGN-${v.n}-R${mm(v.r)}`,
  FGP: (v) => `FGP-R${mm(v.r)}-L${v.l || '?'}`,
  FGO: (v) => (Number(v.z) ? `FGOP-R100-W${v.sw}-Z${v.z}` : `FGO-R100-W${v.sw}`),
  EGL: (v) => `EGL-R${mm(v.r)}`,
};
let refreshDetail = () => {};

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
  const $i = (q) => item.querySelector(q);
  const code = item.dataset.item;
  const [kind, pattern] = isBent(code) ? code.split('-') : ['', code];
  const inputs = [...item.querySelectorAll('[data-item-size]')];
  const ral = $i('[data-item-ral]');
  const err = $i('[data-item-err]');
  let shot = $i('[data-item-shot][aria-pressed="true"]').dataset.itemShot;
  const values = () => Object.fromEntries(inputs.map((el) => [el.dataset.itemSize, el.value]));
  const itemSrc = (s, dir) => (s === 'rysunek' ? `assets/rysunki/${code}.svg` : `assets/katalog/${finish}/${dir}/${s}_${code}.webp`);
  const setSrc = (img, src) => { if (img.getAttribute('src') !== src) img.src = src; };
  // Długość L frontu przedłużanego zależy od promienia.
  const lengthError = (v) => (kind === 'FGP' && (Number(v.l) < Number(v.r) + 50 || Number(v.l) > 700) ? `Długość L: od ${Number(v.r) + 50} do 700 mm.` : '');
  // Rysunek giętego liczy się z wymiarów w polach. Błędny wymiar ukrywa rysunek, zamiast pokazać stary.
  const drawBent = async () => {
    if (!kind) return;
    $i('[data-item-code]').textContent = BENT_CODE[kind](values());
    try { drawing ||= await import(`./rysunek.js${VER}`); } catch { return; }
    const v = values();
    const wrong = lengthError(v);
    const src = wrong ? BLANK : drawing.adresSvg(drawing.rysunek(kind, pattern, v, BENT_CODE[kind](v)));
    $i('[data-item-shot="rysunek"]').firstElementChild.src = src;
    $i('[data-item-pdf]').disabled = Boolean(wrong);
    $i('[data-item-noimg]').textContent = shot === 'rysunek' ? wrong : '';
    if (shot === 'rysunek') $i('[data-item-img]').src = src;
  };
  const showShot = () => {
    const live = kind && shot === 'rysunek';
    setSrc($i('[data-item-img]'), live ? BLANK : itemSrc(shot, 'duze'));
    $i('.item__big').classList.toggle('is-drawing', shot === 'rysunek');
    item.querySelectorAll('[data-item-shot]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.itemShot === shot));
      if (!kind || b.dataset.itemShot !== 'rysunek') setSrc(b.firstElementChild, itemSrc(b.dataset.itemShot, 'mini'));
    });
    drawBent();
  };
  refreshDetail = () => {
    showShot();
    $i('[data-item-ral-field]').hidden = finish !== 'lakier';
  };
  item.querySelectorAll('[data-item-shot]').forEach((b) => b.addEventListener('click', () => { shot = b.dataset.itemShot; showShot(); }));
  item.addEventListener('input', (e) => {
    e.target.removeAttribute('aria-invalid');
    err.textContent = '';
    if (e.target !== ral) drawBent();
  });
  $i('button[data-item-pdf]')?.addEventListener('click', async (e) => {
    const button = e.currentTarget;
    if (button.dataset.busy) return;
    button.dataset.busy = '1';
    const label = button.textContent;
    button.textContent = 'Przygotowuję…';
    try {
      const v = values();
      drawing ||= await import(`./rysunek.js${VER}`);
      const url = URL.createObjectURL(await drawing.pdf(kind, pattern, v, BENT_CODE[kind](v)));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${BENT_CODE[kind](v)}-${pattern}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      button.textContent = label;
    } catch {
      button.textContent = 'Nie udało się, spróbuj ponownie';
      setTimeout(() => { button.textContent = label; }, 3000);
    }
    delete button.dataset.busy;
  });
  $i('[data-item-add]').addEventListener('click', (e) => {
    const v = values();
    const color = finish === 'lakier' ? ralOf(ral.value) : '';
    const bad = inputs.filter((el) => el.tagName === 'INPUT' && !(Number.isInteger(Number(el.value)) && el.value >= 1 && el.value <= (el.dataset.itemSize === 'q' ? 9999 : 3200)));
    const length = bad.length ? '' : lengthError(v);
    if (length) bad.push($i('[data-item-size="l"]'));
    if (color === null) bad.push(ral);
    [...inputs, ral].forEach((el) => el.removeAttribute('aria-invalid'));
    bad.forEach((el) => el.setAttribute('aria-invalid', 'true'));
    err.textContent = !bad.length ? '' : length || (bad[0] === ral ? RAL_ERR : bad.some((el) => el.value > 3200) ? 'Wymiary mogą mieć najwyżej 3200 mm.' : 'Wpisz wymiary i liczbę sztuk.');
    if (bad.length) { bad[0].focus(); return; }
    const row = { code, desc: item.dataset.opis, ral: color, f: finish, h: v.h, q: v.q };
    if (kind) row.name = `${BENT_CODE[kind](v)} ${pattern}`;
    else row.w = v.w;
    addToQuote(row, e.currentTarget);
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

// Dawne linki do wzorów na listach (ryflowane.html#fr05-orzech, giete-luk.html#egl_fg) przenoszą na stronę wzoru.
if (fronts.length) {
  const [id, want] = location.hash.slice(1).split('-');
  const page = fronts.find((f) => f.id === id)?.querySelector('[data-front-open]');
  if (page) location.replace(page.getAttribute('href') + (want ? `#${want}` : ''));
}

// Zamykanie koszyka przyciskiem i kliknięciem w tło.
quote.addEventListener('click', (e) => {
  if (e.target === quote || e.target.closest('[data-close]')) quote.close();
});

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
    let svg = `<rect x="${x}" y="${y}" width="${fw}" height="${fh}" style="fill:var(--c-bg);stroke:var(--c-ink)" stroke-width="1.5"/>`;
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < lines; j += 1) {
        const d = j * 4;
        svg += `<rect x="${x + m + d}" y="${y + m + i * (each + m) + d}" width="${Math.max(fw - 2 * (m + d), 1)}" height="${Math.max(each - 2 * d, 1)}" fill="none" style="stroke:var(--c-ink)" stroke-width="1"/>`;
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
