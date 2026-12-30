// primo_web_prot_01: navbar po scrollu, parallax hero, animacje wejścia sekcji.

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Navbar: przezroczysty na górze strony, półprzezroczysty po przewinięciu.
const nav = document.querySelector('[data-nav]');
const toggle = document.querySelector('[data-nav-toggle]');
const SCROLL_THRESHOLD = 24;

function updateNav() {
  nav.classList.toggle('is-scrolled', window.scrollY > SCROLL_THRESHOLD);
}

toggle.addEventListener('click', () => {
  const open = toggle.getAttribute('aria-expanded') !== 'true';
  toggle.setAttribute('aria-expanded', String(open));
  nav.classList.toggle('is-open', open);
});
nav.querySelectorAll('.nav__links a').forEach((link) => {
  link.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded', 'false');
    nav.classList.remove('is-open');
  });
});

// Parallax: warstwa hero (zdjęcie albo scena 3D) przesuwa się wolniej niż strona.
const heroLayer = document.querySelector('[data-parallax]');
const hero = heroLayer && heroLayer.closest('.hero'); // podstrony nie mają hero
const PARALLAX_SPEED = 0.3;

function updateParallax() {
  if (!hero) return;
  const offset = window.scrollY;
  if (offset > hero.offsetHeight) return;
  heroLayer.style.transform = `translate3d(0, ${offset * PARALLAX_SPEED}px, 0)`;
}

let ticking = false;
function onScroll() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    updateNav();
    if (!reduceMotion) updateParallax();
    ticking = false;
  });
}

window.addEventListener('scroll', onScroll, { passive: true });
updateNav();

// Nasze realizacje: pas zapętlony. Przed i za zdjęciami stoją ich kopie, a gdy przewijanie się zatrzyma
// na kopii, pas przeskakuje niezauważalnie o cały komplet, do tego samego oryginału.
const works = document.querySelector('[data-works]');
if (works) {
  const list = works.querySelector('.works');
  const originals = [...list.children];
  const copy = () => originals.map((li) => {
    const c = li.cloneNode(true);
    c.setAttribute('aria-hidden', 'true');
    c.querySelector('button').tabIndex = -1;
    return c;
  });
  const after = copy();
  list.prepend(...copy());
  list.append(...after);

  const left = (el) => el.getBoundingClientRect().left;
  const setWidth = () => left(after[0]) - left(originals[0]);
  const step = () => setWidth() / originals.length;
  const start = () => left(originals[0]) - left(list) - parseFloat(getComputedStyle(list).paddingLeft);
  let index = 0; // które zdjęcie stoi przy lewym marginesie
  const place = () => { works.scrollLeft = start() + index * step(); };
  const normalize = () => {
    const w = setWidth();
    const from = start();
    const x = works.scrollLeft;
    if (x < from - 1) works.scrollLeft = x + w;
    else if (x >= from + w - 1) works.scrollLeft = x - w;
    index = (works.scrollLeft - from) / step();
  };
  let idle = 0;
  let touching = false;
  const settle = () => { clearTimeout(idle); idle = setTimeout(() => { if (!touching) normalize(); }, 140); };
  works.addEventListener('scroll', settle, { passive: true });
  works.addEventListener('touchstart', () => { touching = true; }, { passive: true });
  ['touchend', 'touchcancel'].forEach((t) => works.addEventListener(t, () => { touching = false; settle(); }, { passive: true }));
  document.querySelectorAll('[data-works-step]').forEach((b) => b.addEventListener('click', () => {
    const count = Math.max(1, Math.floor(works.clientWidth / step()) - 1);
    const by = Number(b.dataset.worksStep) * step() * count;
    const to = works.scrollLeft + by;
    if (to < 0 || to > works.scrollWidth - works.clientWidth) normalize();
    works.scrollBy({ left: by, behavior: reduceMotion ? 'auto' : 'smooth' });
  }));
  new ResizeObserver(place).observe(works);
  place();

  // Komplet zdjęć wczytuje się, gdy sekcja jest blisko, żeby przeskok nie pokazał pustego pola.
  new IntersectionObserver((entries, io) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    list.querySelectorAll('img').forEach((img) => { img.loading = 'eager'; });
    io.disconnect();
  }, { rootMargin: '600px 0px' }).observe(works);
}

// Drugie ujęcia na hover: wczytują się przy zbliżeniu do sekcji i tylko na urządzeniach z kursorem, żeby nie obciążać telefonów.
if (window.matchMedia('(hover: hover)').matches) {
  const near = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    near.unobserve(e.target);
    e.target.querySelectorAll('[data-src]').forEach((img) => { img.src = img.dataset.src; img.removeAttribute('data-src'); });
  }), { rootMargin: '400px 0px' });
  document.querySelectorAll('section:has([data-src])').forEach((s) => near.observe(s));
}

// Powiększanie realizacji: klik otwiera całe zdjęcie, dalej strzałki, klawisze albo przesunięcie palcem.
const zoom = document.querySelector('[data-zoom]');
if (zoom) {
  const openers = [...document.querySelectorAll('.work:not([aria-hidden]) .work__open')];
  const big = zoom.querySelector('[data-zoom-img]');
  let at = 0;
  const show = (i) => {
    at = (i + openers.length) % openers.length;
    big.removeAttribute('src'); // bez poprzedniego zdjęcia w trakcie wczytywania
    big.src = openers[at].dataset.full;
    big.alt = openers[at].querySelector('img').alt;
    new Image().src = openers[(at + 1) % openers.length].dataset.full;
    if (!zoom.open) zoom.showModal();
  };
  document.querySelectorAll('.work__open').forEach((b, i) => b.addEventListener('click', () => show(i))); // kopie w pasie mają tę samą kolejność
  zoom.querySelectorAll('[data-zoom-step]').forEach((b) => b.addEventListener('click', () => show(at + Number(b.dataset.zoomStep))));
  zoom.querySelector('[data-zoom-close]').addEventListener('click', () => zoom.close());
  zoom.addEventListener('click', (e) => { if (e.target === zoom) zoom.close(); });
  zoom.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') show(at - 1);
    if (e.key === 'ArrowRight') show(at + 1);
  });
  let startX = null;
  zoom.addEventListener('touchstart', (e) => { startX = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  zoom.addEventListener('touchend', (e) => {
    if (startX === null) return;
    const dx = e.changedTouches[0].clientX - startX;
    startX = null;
    if (Math.abs(dx) > 50) show(at + (dx < 0 ? 1 : -1));
  });
}

// FAQ: rozwijanie odpowiedzi (wysokość animuje CSS przez grid-template-rows).
document.querySelectorAll('[data-faq-toggle]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const item = btn.closest('.faq__item');
    const open = !item.classList.contains('is-open');
    item.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', String(open));
  });
});

// Prześlij projekt: przeciąganie pliku i sprawdzenie wymaganych pól.
// Plik trafia do panelu zamówień tylko w wersji na hosting z PHP (meta primo-api). Bez niej formularz niczego nie wysyła.
const projectApi = document.querySelector('meta[name="primo-api"]')?.content;
const uploadForm = document.querySelector('[data-upload-form]');
if (uploadForm) {
  const drop = uploadForm.querySelector('[data-dropzone]');
  const fileInput = uploadForm.querySelector('[data-file-input]');
  const fileLabel = uploadForm.querySelector('[data-file-label]');
  const note = uploadForm.querySelector('[data-form-note]');
  const defaultNote = note.textContent;
  const defaultLabel = fileLabel.textContent;
  const MAX_BYTES = 20 * 1024 * 1024;

  const showFile = () => {
    const file = fileInput.files[0];
    if (!file) return;
    fileLabel.textContent = file.size > MAX_BYTES ? 'Plik jest większy niż 20 MB' : `Wybrany plik: ${file.name}`;
  };
  fileInput.addEventListener('change', showFile);
  ['dragenter', 'dragover'].forEach((type) => drop.addEventListener(type, (e) => {
    e.preventDefault();
    drop.classList.add('is-dragover');
  }));
  ['dragleave', 'drop'].forEach((type) => drop.addEventListener(type, () => drop.classList.remove('is-dragover')));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    if (!e.dataTransfer.files.length) return;
    fileInput.files = e.dataTransfer.files;
    sendKey = '';
    showFile();
  });

  let sendKey = '';
  const say = (text, state) => {
    note.classList.remove('is-error', 'is-ok');
    note.textContent = text;
    if (state) note.classList.add(state);
  };
  // Zmiana treści to nowe zapytanie, a powtórzenie po zerwanym połączeniu ma ten sam klucz.
  uploadForm.addEventListener('input', () => { sendKey = ''; });
  const sendProject = async () => {
    const file = fileInput.files[0];
    if (!file) { say('Załącz plik z projektem.', 'is-error'); fileInput.focus(); return; }
    if (file.size > MAX_BYTES) { say('Plik jest większy niż 20 MB.', 'is-error'); return; }
    if (!/\.(pdf|dwg|dxf|jpe?g|png)$/i.test(file.name)) { say('Załącz plik PDF, DWG, DXF, JPG lub PNG.', 'is-error'); return; }
    sendKey ||= [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const data = new FormData(uploadForm);
    data.append('klucz', sendKey);
    const button = uploadForm.querySelector('[type=submit]');
    button.disabled = true;
    say('Wysyłam plik, to może chwilę potrwać…');
    try {
      const res = await fetch(`${projectApi}projekt.php`, { method: 'POST', body: data });
      const out = await res.json();
      if (res.ok) {
        window.gtag?.('event', 'projekt_wyslany');
        uploadForm.reset();
        sendKey = '';
        fileLabel.textContent = defaultLabel;
        say(`Dziękujemy, projekt nr ${Number(out.numer)} jest już u nas.${out.mail ? ' Potwierdzenie wysłaliśmy na podany e-mail.' : ' Odezwiemy się telefonicznie.'}`, 'is-ok');
      } else {
        (out.pola || []).forEach((n) => uploadForm.elements[n]?.setAttribute('aria-invalid', 'true'));
        say(out.blad, 'is-error');
      }
    } catch {
      say('Nie udało się wysłać. Sprawdź połączenie i spróbuj ponownie.', 'is-error');
    } finally {
      button.disabled = false;
    }
  };

  uploadForm.addEventListener('submit', (e) => {
    e.preventDefault();
    uploadForm.elements.email.removeAttribute('aria-invalid');
    let firstInvalid = null;
    uploadForm.querySelectorAll('[required]').forEach((input) => {
      const invalid = !input.value.trim();
      input.setAttribute('aria-invalid', String(invalid));
      if (invalid && !firstInvalid) firstInvalid = input;
    });
    note.classList.remove('is-error', 'is-ok');
    if (firstInvalid) {
      note.textContent = 'Uzupełnij pola oznaczone gwiazdką.';
      note.classList.add('is-error');
      firstInvalid.focus();
      return;
    }
    if (projectApi) { sendProject(); return; }
    note.textContent = 'Prototyp: formularz jest poprawny, ale wysyłka nie jest jeszcze podpięta.';
    note.classList.add('is-ok');
    setTimeout(() => { note.textContent = defaultNote; note.classList.remove('is-ok'); }, 4000);
  });
}

// Animacje wejścia: elementy w grupie pojawiają się po kolei.
document.querySelectorAll('[data-reveal-group]').forEach((group) => {
  group.querySelectorAll(':scope > [data-reveal]').forEach((item, i) => {
    item.style.setProperty('--reveal-delay', `${i * 90}ms`);
  });
});

const revealItems = [...document.querySelectorAll('[data-reveal]')];

// Zabezpieczenie: wszystko, co już jest na ekranie, ma być widoczne, nawet gdy
// IntersectionObserver nie zdąży zareagować (skok klawiszem End, link do kotwicy, wysoki ekran).
function revealInView() {
  const h = window.innerHeight;
  for (const el of revealItems) {
    if (el.classList.contains('is-visible')) continue;
    const r = el.getBoundingClientRect();
    if (r.top < h && r.bottom > 0) el.classList.add('is-visible');
  }
}

if (reduceMotion || !('IntersectionObserver' in window)) {
  revealItems.forEach((el) => el.classList.add('is-visible'));
} else {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -5% 0px', threshold: 0 });
  revealItems.forEach((el) => observer.observe(el));

  let settle = 0;
  window.addEventListener('scroll', () => {
    clearTimeout(settle);
    settle = setTimeout(revealInView, 120);
  }, { passive: true });
  window.addEventListener('resize', revealInView);
  window.addEventListener('load', revealInView);
  revealInView();
}

// Formularze bez pliku (kontakt, lakiernia): sprawdza wymagane pola i otwiera gotową wiadomość w programie pocztowym.
document.querySelectorAll('[data-mail-form]').forEach((form) => {
  const note = form.querySelector('[data-form-note]');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const bad = [...form.querySelectorAll('[required]')].filter((input) => {
      const empty = !input.value.trim();
      input.setAttribute('aria-invalid', String(empty));
      return empty;
    });
    note.classList.toggle('is-error', bad.length > 0);
    if (bad.length) {
      note.textContent = 'Uzupełnij pola oznaczone gwiazdką.';
      bad[0].focus();
      return;
    }
    const body = [...new FormData(form)].filter(([, v]) => v.trim()).map(([k, v]) => `${k}: ${v.trim()}`).join('\r\n');
    note.textContent = 'Wiadomość jest gotowa w Twoim programie pocztowym. Wyślij ją stamtąd.';
    window.location.href = `mailto:biuro.primomeble@gmail.com?subject=${encodeURIComponent(form.dataset.mailForm)}&body=${encodeURIComponent(body)}`;
  });
});

// Tryb jasny / ciemny. Bez wyboru klienta strona idzie za ustawieniem urządzenia; pierwszy odczyt jest w <head>.
{
  const root = document.documentElement;
  const btn = document.querySelector('[data-theme-toggle]');
  const show = (t) => { root.dataset.theme = t; btn?.setAttribute('aria-pressed', String(t === 'dark')); };
  const saved = () => { try { return localStorage.getItem('primo-tryb'); } catch { return null; } };
  show(root.dataset.theme || 'light');
  btn?.addEventListener('click', () => {
    const t = root.dataset.theme === 'dark' ? 'light' : 'dark';
    show(t);
    try { localStorage.setItem('primo-tryb', t); } catch { /* zadziała do odświeżenia */ }
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => { if (!saved()) show(e.matches ? 'dark' : 'light'); });
}
