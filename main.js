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

// Nasze realizacje: strzałki przewijają pas o tyle zdjęć, ile widać w całości.
const works = document.querySelector('[data-works]');
if (works) {
  const steps = document.querySelectorAll('[data-works-step]');
  const update = () => {
    const max = works.scrollWidth - works.clientWidth;
    steps.forEach((b) => { b.disabled = Number(b.dataset.worksStep) < 0 ? works.scrollLeft < 2 : works.scrollLeft > max - 2; });
  };
  steps.forEach((b) => b.addEventListener('click', () => {
    const card = works.querySelector('.work').offsetWidth + parseFloat(getComputedStyle(works.querySelector('.works')).columnGap);
    const count = Math.max(1, Math.floor(works.clientWidth / card) - 1);
    works.scrollBy({ left: Number(b.dataset.worksStep) * card * count, behavior: reduceMotion ? 'auto' : 'smooth' });
  }));
  works.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
}

// Powiększanie realizacji: klik otwiera całe zdjęcie, dalej strzałki, klawisze albo przesunięcie palcem.
const zoom = document.querySelector('[data-zoom]');
if (zoom) {
  const openers = [...document.querySelectorAll('.work__open')];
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
  openers.forEach((b, i) => b.addEventListener('click', () => show(i)));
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
// To prototyp, więc formularz niczego nie wysyła.
const uploadForm = document.querySelector('[data-upload-form]');
if (uploadForm) {
  const drop = uploadForm.querySelector('[data-dropzone]');
  const fileInput = uploadForm.querySelector('[data-file-input]');
  const fileLabel = uploadForm.querySelector('[data-file-label]');
  const note = uploadForm.querySelector('[data-form-note]');
  const defaultNote = note.textContent;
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
    showFile();
  });

  uploadForm.addEventListener('submit', (e) => {
    e.preventDefault();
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
