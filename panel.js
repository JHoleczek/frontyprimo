// Makieta panelu zamówień. Dane są zmyślone, a zmiany zapisują się tylko w tej przeglądarce.
const STEPS = ['Nowe', 'Wycenione', 'Zamówione', 'Zaliczka', 'Produkcja', 'Gotowe'];
const COLORS = ['#b3261e', '#b7791f', '#2b6cb0', '#6b46c1', '#4a5568', '#2f855a'];
// Co biuro robi dalej na danym etapie.
const NEXT = ['Wyślij wycenę', 'Klient zamówił', 'Zaliczka wpłynęła', 'Rozpocznij produkcję', 'Oznacz jako gotowe', ''];
const DEMO = [
  { id: 1048, firm: 'Stolarnia Przykładowa', who: 'Jan Kowalski', tel: '000 000 001', mail: 'jan@przyklad.pl', date: '29.12.2026', s: 0, note: '', items: [['FR05', 'Wałek 19, fornir dąb', 716, 396, 6, 2000], ['FGN-N0-R300 FR05', 'Wałek 19, fornir dąb', 471, 720, 2, 2100]] },
  { id: 1047, firm: 'Meble Testowe s.c.', who: 'Anna Nowak', tel: '000 000 002', mail: 'anna@przyklad.pl', date: '29.12.2026', s: 0, note: 'Pyta o termin przed końcem lutego.', items: [['FA08', 'Lakier, RAL 9010', 596, 716, 12, 2000]] },
  { id: 1046, firm: 'Zakład Wzorcowy', who: 'Piotr Demo', tel: '000 000 003', mail: 'piotr@przyklad.pl', date: '28.12.2026', s: 1, note: '', items: [['FA16', 'Lakier, NCS S 0500-N', 446, 896, 8, 2000], ['FG', 'Lakier, NCS S 0500-N', 600, 2400, 2, 2000]] },
  { id: 1043, firm: 'Kuchnie Próbne', who: 'Ewa Przykład', tel: '000 000 004', mail: 'ewa@przyklad.pl', date: '22.12.2026', s: 2, note: 'Zadzwonić i potwierdzić kolor.', items: [['EGL-R300 FR06', 'Wałek 25, fornir orzech', 942, 720, 1, 2100]] },
  { id: 1039, firm: 'Studio Makieta', who: 'Adam Testowy', tel: '000 000 005', mail: 'adam@przyklad.pl', date: '15.12.2026', s: 4, note: '', items: [['FR09', 'Rowek 6, lakier RAL 7016', 396, 2100, 5, 2000]] },
];
const KEY = 'primo-panel-demo';
let orders;
try { orders = JSON.parse(localStorage.getItem(KEY)) || DEMO; } catch { orders = DEMO; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(orders)); } catch { /* bez pamięci */ } };
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const zl = (v) => `${v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} zł`;
const area = ([, , w, h, q]) => (w * h * q) / 1e6;
const total = (o) => o.items.reduce((sum, i) => sum + area(i) * i[5], 0);
let current = orders[0].id;
let filter = -1;

function list() {
  $('[data-chips]').innerHTML = ['Wszystkie', ...STEPS].map((t, i) => {
    const n = i ? orders.filter((o) => o.s === i - 1).length : orders.length;
    return `<button type="button" data-filter="${i - 1}" aria-pressed="${filter === i - 1}">${t} ${n}</button>`;
  }).join('');
  const q = $('[data-find]').value.trim().toLowerCase();
  const rows = orders.filter((o) => (filter < 0 || o.s === filter) && JSON.stringify([o.id, o.firm, o.who, o.items.map((i) => i[0])]).toLowerCase().includes(q));
  $('[data-list]').innerHTML = rows.map((o) => `<li><button class="row" type="button" data-id="${o.id}" aria-current="${o.id === current}">
    <b>${esc(o.firm)}</b><b>${zl(total(o))}</b><span>${o.id} · ${o.date}</span><span class="st" style="--st:${COLORS[o.s]}">${STEPS[o.s]}</span></button></li>`).join('') || '<li class="none">Brak zamówień.</li>';
}
function show() {
  const o = orders.find((x) => x.id === current);
  $('[data-order]').innerHTML = `<button class="btn-line back" type="button" data-back>← Lista</button>
    <h1>Zamówienie ${o.id}, ${esc(o.firm)}</h1>
    <p class="order__meta">${esc(o.who)} · ${esc(o.tel)} · ${esc(o.mail)} · ${o.date}</p>
    <ol class="steps" style="padding:0;list-style:none">${STEPS.map((t, i) => `<li class="${i <= o.s ? 'is-done' : ''} ${i === o.s ? 'is-now' : ''}">${t}</li>`).join('')}</ol>
    <div class="next">${NEXT[o.s] ? `<button class="btn-solid" type="button" data-step="1">${NEXT[o.s]}</button>` : ''}${o.s ? '<button class="btn-line" type="button" data-step="-1">Cofnij etap</button>' : ''}</div>
    <h2>Pozycje</h2>
    <table class="items"><thead><tr><th>Front</th><th>Wymiar [mm]</th><th class="n">Sztuk</th><th class="n">m²</th><th class="n">Netto</th></tr></thead>
    <tbody>${o.items.map((i) => `<tr><td>${esc(i[0])}<small>${esc(i[1])}</small></td><td>${i[2]} × ${i[3]}</td><td class="n">${i[4]} szt.</td><td class="n">${area(i).toFixed(2).replace('.', ',')} m²</td><td class="n">${zl(area(i) * i[5])}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="4">Razem netto</td><td class="n">${zl(total(o))}</td></tr><tr><td colspan="4">Zaliczka 50%</td><td class="n">${zl(total(o) / 2)}</td></tr></tfoot></table>
    <h2><label for="note">Notatka biura</label></h2><textarea class="field__input" id="note" rows="3" data-note>${esc(o.note)}</textarea>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.filter) filter = Number(b.dataset.filter);
  if (b.dataset.id) { current = Number(b.dataset.id); document.body.classList.add('is-open'); scrollTo(0, 0); show(); }
  if (b.dataset.step) { const o = orders.find((x) => x.id === current); o.s += Number(b.dataset.step); save(); show(); }
  if ('back' in b.dataset) document.body.classList.remove('is-open');
  list();
});
document.addEventListener('input', (e) => {
  if ('find' in e.target.dataset) list();
  if ('note' in e.target.dataset) { orders.find((x) => x.id === current).note = e.target.value; save(); }
});
list();
show();
