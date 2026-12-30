// Rysunek techniczny frontu giętego, liczony z wymiarów wybranych w oknie wzoru.
// Promień po licu zewnętrznym, jak w katalogu. Obszar rysunku to 200 × 200 jednostek.
import { STYL, KRESKI, WZORY } from './rysunek_dane.js?v=20261230zr';

const T = 18; // grubość płyty
const KONIEC = 30; // prosty koniec N1/N2 ma 10–50 mm, na rysunku środek zakresu
const { PI, sin, cos, hypot, atan2 } = Math;
const f2 = (v) => v.toFixed(2);
const n1 = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const linia = (x1, y1, x2, y2, k) => `<line class="${k}" x1="${f2(x1)}" y1="${f2(y1)}" x2="${f2(x2)}" y2="${f2(y2)}"/>`;
const tekst = (x, y, t, k = '', kotwica = 'middle', obrot = 0) => `<text class="${k}" x="${f2(x)}" y="${f2(y)}" text-anchor="${kotwica}"${obrot ? ` transform="rotate(${obrot} ${f2(x)} ${f2(y)})"` : ''}>${esc(t)}</text>`;
const szerTekstu = (t) => String(t).length * 2.9;

// Wymiar poziomy. Gdy cyfry się nie mieszczą, stają obok: po lewej (bok = -1) albo po prawej.
function poziomy(x1, x2, y, t, od, bok = 1) {
  const s = linia(x1, od, x1, y + 1.5, 'd') + linia(x2, od, x2, y + 1.5, 'd') + linia(x1, y, x2, y, 'd')
    + [x1, x2].map((x) => linia(x - 0.9, y + 0.9, x + 0.9, y - 0.9, 'k')).join('');
  if (x2 - x1 > szerTekstu(t) + 1.5) return s + tekst((x1 + x2) / 2, y - 1.3, t);
  return s + (bok < 0 ? tekst(x1 - 2, y + 1.7, t, '', 'end') : tekst(x2 + 2, y + 1.7, t, '', 'start'));
}
const pionowy = (y1, y2, x, t, od) => linia(od, y1, x + 1.5, y1, 'd') + linia(od, y2, x + 1.5, y2, 'd') + linia(x, y1, x, y2, 'd')
  + [y1, y2].map((y) => linia(x - 0.9, y + 0.9, x + 0.9, y - 0.9, 'k')).join('') + tekst(x + 2, (y1 + y2) / 2 + 1.7, t, '', 'start');

/** Typ i wymiary → nazwa, kierunek początku, odcinki lica (proste i łuki) i wiersze tabeli. */
function uklad(typ, v) {
  const r = Number(v.r);
  if (typ === 'FGN') {
    const n = { N0: 0, N1: 1, N2: 2 }[v.n];
    return { nazwa: 'Ćwiartka', start: 0, cz: [...(n ? [['p', KONIEC]] : []), ['l', r, 90], ...(n > 1 ? [['p', KONIEC]] : [])], konce: n,
      wiersze: [['Promień R', n1(r)], ['Kąt gięcia', '90°'], ['Proste końce', ['brak', 'jeden, 10–50', 'dwa, 10–50'][n]]] };
  }
  if (typ === 'FGP') return { nazwa: 'Przedłużany jednostronnie', start: 0, cz: [['p', v.l - r], ['l', r, 90]], wiersze: [['Promień R', n1(r)], ['Długość L', n1(Number(v.l))], ['Kąt gięcia', '90°']] };
  if (typ === 'FGO') {
    const w = Number(v.sw); const bok = Number(v.z) ? v.z - 100 : 0; const b = bok ? [['p', bok]] : [];
    return { nazwa: 'Przedłużany obustronnie', start: -90, cz: [...b, ['l', 100, 90], ['p', w - 200], ['l', 100, 90], ...b], wiersze: [['Promień R', '100'], ['Szerokość W', n1(w)], ['Głębokość Z', n1(100 + bok)]] };
  }
  return { nazwa: 'Gięty w łuk', start: -90, cz: [['l', r, 180]], wiersze: [['Promień R', n1(r)], ['Kąt gięcia', '180°']] };
}

function sciezka(start, cz) {
  const seg = []; let x = 0; let y = 0; let l = 0; let h = (start * PI) / 180;
  for (const c of cz) {
    const luk = c[0] === 'l'; const kat = luk ? (c[2] * PI) / 180 : 0; const d = luk ? c[1] * kat : Number(c[1]);
    seg.push({ l, d, luk, r: c[1], kat, x, y, h });
    if (luk) { x += c[1] * (sin(h + kat) - sin(h)); y += c[1] * (cos(h) - cos(h + kat)); h += kat; } else { x += d * cos(h); y += d * sin(h); }
    l += d;
  }
  // Punkt lica w odległości q od początku i normalna na zewnątrz.
  const punkt = (q) => {
    const z = seg.find((s) => q <= s.l + s.d + 1e-6) || seg[seg.length - 1]; const t = q - z.l;
    if (!z.luk) return [z.x + t * cos(z.h), z.y + t * sin(z.h), sin(z.h), -cos(z.h)];
    const k = z.h + t / z.r;
    return [z.x + z.r * (sin(k) - sin(z.h)), z.y + z.r * (cos(z.h) - cos(k)), sin(k), -cos(k)];
  };
  return { punkt, L: l, seg };
}

/** Lico w rozwinięciu [położenie, głębokość] i położenia krawędzi ryfli. */
function profil(w, L) {
  if (!w.okres) return { P: Array.from({ length: 241 }, (_, i) => [(L * i) / 240, 0]), krawedzie: [] };
  const n = Math.max(1, Math.round(L / w.okno)); const p = L / n; const pkt = [];
  for (let i = 0; i < n; i++) w.okres.forEach(([u, g], j) => { if (i === 0 || j) pkt.push([(i + u) * p, g]); });
  const P = [pkt[0]]; const krawedzie = [];
  for (let i = 1; i < pkt.length; i++) {
    const [a, g] = pkt[i - 1]; const [b, d] = pkt[i]; const m = Math.max(1, Math.ceil((b - a) / 6));
    for (let j = 1; j <= m; j++) P.push([a + ((b - a) * j) / m, g + ((d - g) * j) / m]);
    if (i < pkt.length - 1) {
      const c = pkt[i + 1]; const kat = (Math.abs(atan2(c[1] - d, c[0] - b) - atan2(d - g, b - a)) * 180) / PI;
      if (Math.min(kat, 360 - kat) > w.prog) krawedzie.push(b);
    }
  }
  return { P, krawedzie };
}

/** Zwraca tekst SVG. font: opcjonalny @font-face (do PDF-u). */
export function rysunek(typ, wzor, v, kod, font = '') {
  const w = WZORY[wzor]; const { nazwa, start, cz, wiersze, konce } = uklad(typ, v);
  const { punkt, L, seg } = sciezka(start, cz); const { P, krawedzie } = profil(w, L);
  const lic = P.map(([l, g]) => { const [x, y, a, b] = punkt(l); return [x - a * g, y - b * g]; });
  const tyl = Array.from({ length: 121 }, (_, i) => { const [x, y, a, b] = punkt((L * i) / 120); return [x - a * T, y - b * T]; });
  const obr = Array.from({ length: 241 }, (_, i) => punkt((L * i) / 240));
  const xs = obr.map((p) => p[0]); const ys = obr.map((p) => p[1]);
  const xa = Math.min(...xs); const xb = Math.max(...xs); const ya = Math.min(...ys); const yb = Math.max(...ys);
  const sz = xb - xa; const gl = yb - ya; const k = Math.min(76 / sz, 52 / gl, 0.6);
  const X = 60 - (sz * k) / 2; const fx = (x) => X + (x - xa) * k; let s = '';

  // Widok z przodu, w tej samej podziałce. Za wysoki front ma znak przerwania.
  const Y = 24; const wys = Number(v.h) >= 1 && Number(v.h) <= 3200 ? Number(v.h) : 0;
  const H = wys ? Math.min(58, wys * k) : 58; const R = X + sz * k;
  s += tekst(20, 15, 'Widok z przodu', 'b', 'start') + `<rect class="g" x="${f2(X)}" y="${Y}" width="${f2(sz * k)}" height="${f2(H)}"/>`;
  let ost = X;
  krawedzie.map(punkt).filter((p) => p[3] < -0.02).map((p) => fx(p[0])).sort((a, b) => a - b).forEach((x) => {
    if (x - ost > 0.45 && R - x > 0.45) { s += linia(x, Y, x, Y + H, 'l'); ost = x; }
  });
  if (wys * k > 58) {
    const y = Y + H / 2; const m = (X + R) / 2; const zyg = (d) => `M${f2(X - 3)} ${y + d}H${f2(m - 2)}l1.2 -2.2 1.6 4.4 1.2 -2.2H${f2(R + 3)}`;
    s += `<path d="${zyg(-1)}V${y + 1}H${f2(X - 3)}Z" style="fill:#fff;stroke:none"/><path class="u" d="${zyg(-1.1)}"/><path class="u" d="${zyg(1.1)}"/>`;
  }
  s += linia(X - 1, Y, X - 7, Y, 'd') + linia(X - 1, Y + H, X - 7, Y + H, 'd') + linia(X - 5.5, Y, X - 5.5, Y + H, 'd')
    + [Y, Y + H].map((y) => linia(X - 6.4, y + 0.9, X - 4.6, y - 0.9, 'k')).join('')
    + (wys && H < 12 ? tekst(X - 8, Y + H / 2 + 1.7, n1(wys), '', 'end') : tekst(X - 7.5, Y + H / 2, wys ? n1(wys) : 'wysokość wg zamówienia', '', 'middle', -90));

  // Widok z góry: lico na dole, pod widokiem z przodu.
  const yd = 100 + gl * k; const fy = (y) => yd - (y - ya) * k; const d = (q) => q.map(([x, y]) => `${f2(fx(x))} ${f2(fy(y))}`).join('L');
  const obrys = `M${d(lic)}L${d(tyl.reverse())}Z`;
  s += tekst(20, 93, 'Widok z góry', 'b', 'start') + `<path class="p" d="${obrys}"/><path class="n" d="${obrys}"/>`;
  const luki = seg.filter((z) => z.luk);
  luki.forEach((z, i) => {
    const cx = z.x - z.r * sin(z.h); const cy = z.y + z.r * cos(z.h); const px = fx(cx); const py = fy(cy);
    s += `<path class="o" d="M${f2(px - 3)} ${f2(py)}h6M${f2(px)} ${f2(py - 3)}v6"/>`;
    if (i < luki.length - 1) return;
    const kat = z.h - PI / 2 + z.kat * (z.kat < 2 ? 0.5 : 0.28);
    const ex = fx(cx + z.r * cos(kat)); const ey = fy(cy + z.r * sin(kat)); const m = hypot(ex - px, ey - py); const ux = (ex - px) / m; const uy = (ey - py) / m;
    s += `<path class="k" d="M${f2(ex - 2.4 * ux - 0.8 * uy)} ${f2(ey - 2.4 * uy + 0.8 * ux)}L${f2(ex)} ${f2(ey)}L${f2(ex - 2.4 * ux + 0.8 * uy)} ${f2(ey - 2.4 * uy - 0.8 * ux)}"/>`;
    if (m < 26) { // mały łuk: opis na odnośniku po wewnętrznej stronie
      const dl = Math.max(13, m + 6); const qx = ex - dl * ux; const qy = ey - dl * uy;
      s += linia(ex, ey, qx, qy, 'd') + linia(qx, qy, qx - 13, qy, 'd') + tekst(qx - 1, qy - 1.2, `R ${n1(z.r)}`, '', 'end');
      return;
    }
    const q = 0.45 * ((z.r - T) / z.r) ** 1.5; // napis w świetle łuku, nie na płycie
    s += linia(px, py, ex, ey, 'd') + tekst(px + ux * m * q + (ux < 0 ? 4 : 2.4), py + uy * m * q + (ux < 0 ? 3 : -1.2), `R ${n1(z.r)}`, '', 'start');
  });
  const bok = (t, dol = yd) => pionowy(fy(yb), dol, R + 5, t, R + 1);
  if (typ === 'FGP') {
    const p = v.l - v.r;
    s += poziomy(X, fx(p), yd + 8, n1(p), yd + 1, -1) + poziomy(fx(p), R, yd + 8, n1(Number(v.r)), yd + 1) + poziomy(X, R, yd + 17, `L ${n1(Number(v.l))}`, yd + 1) + bok(n1(Number(v.r)));
  } else if (typ === 'FGO') {
    s += poziomy(X, R, yd + 10, `W ${n1(sz)}`, yd + 1) + bok(Number(v.z) ? `Z ${n1(gl)}` : n1(gl));
  } else if (konce) {
    s += poziomy(X, fx(KONIEC), yd + 8, '10–50', yd + 1, -1) + poziomy(fx(KONIEC), R, yd + 8, n1(Number(v.r)), yd + 1);
    const yk = konce > 1 ? fy(yb - KONIEC) : fy(yb); s += pionowy(yk, yd, R + 5, n1(Number(v.r)), R + 1);
    if (konce > 1) s += pionowy(fy(yb), yk, R + 5, '10–50', R + 1);
  } else s += poziomy(X, R, yd + 8, n1(sz), yd + 1) + bok(n1(gl));

  // Opis i szczegół ryfla.
  const A = 122; let y = 51;
  s += tekst(A, 25, `${typ} ${wzor}`, 'h2', 'start') + tekst(A, 33, nazwa, '', 'start') + tekst(A, 39.5, w.nazwa, '', 'start');
  const luk = seg.filter((z) => !(konce && !z.luk)).reduce((a, z) => a + z.d, 0);
  const dane = [['Płyta', '18'], ...wiersze, ['Wysokość', wys ? n1(wys) : 'wg zamówienia'], ['Rozwinięcie lica', n1(Math.round(luk)) + (konce ? ' + końce' : '')]];
  if (w.podzialka) dane.push(['Podziałka ryfla', `ok. ${n1(w.podzialka)}`], ['Głębokość frezu', n1(w.glebokosc)]);
  dane.forEach(([a, b]) => { s += tekst(A, y, a, 'm', 'start') + tekst(194, y, b, 'b', 'end') + linia(A, y + 2.4, 194, y + 2.4, 'd'); y += 8.2; });
  if (!w.pewny) s += tekst(A, y, 'Wymiary frezu do potwierdzenia.', 'm', 'start');
  if (w.szczegol) s += tekst(A, 125, 'Szczegół ryfla', 'b', 'start') + w.szczegol;
  s += tekst(20, 187, `Wymiary w mm dla ${kod}.`, 'm', 'start') + tekst(20, 193.5, 'Promień po licu zewnętrznym.', 'm', 'start');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="1600" height="1600"><style>${font}${STYL}</style>${KRESKI}<rect width="200" height="200" style="fill:#fff;stroke:none"/>${s}</svg>`;
}
export const adresSvg = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

// ---------- PDF ----------
const obraz = (src) => new Promise((ok, zle) => { const i = new Image(); i.onload = () => ok(i); i.onerror = zle; i.src = src; });
const base64 = async (url) => {
  const b = new Uint8Array(await (await fetch(url)).arrayBuffer()); let t = '';
  for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(t);
};
const kroj = (b64, zakres) => `@font-face{font-family:"Schibsted Grotesk";font-weight:400 700;src:url(data:font/woff2;base64,${b64}) format("woff2");unicode-range:${zakres}}`;

/** Strona A4 w 300 dpi z tym samym rysunkiem i stopką firmy, jako plik PDF. */
export async function pdf(typ, wzor, v, kod) {
  let font = '';
  try {
    const [a, b] = await Promise.all(['latin', 'latin-ext'].map((n) => base64(`assets/fonty/schibsted-grotesk-${n}.woff2`)));
    font = kroj(a, 'U+0000-00FF,U+2000-206F') + kroj(b, 'U+0100-02BA');
  } catch { /* bez fontu ze strony zostaje systemowy */ }
  const img = await obraz(adresSvg(rysunek(typ, wzor, v, kod, font).replace(/"Helvetica Neue"/g, '"Schibsted Grotesk"').replace('width="1600" height="1600"', 'width="2362" height="2362"')));
  const c = document.createElement('canvas'); c.width = 2480; c.height = 3508;
  const g = c.getContext('2d'); const mm = 300 / 25.4;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  // Safari wczytuje font osadzony w SVG dopiero po chwili.
  if (img.decode) await img.decode().catch(() => {});
  await new Promise((r) => { setTimeout(r, 150); });
  g.drawImage(img, 5 * mm, 14 * mm, 200 * mm, 200 * mm);
  g.fillStyle = '#121212'; g.fillRect(14 * mm, 256 * mm, 182 * mm, 0.4 * mm);
  const pisz = (t, x, y, waga = 400) => { g.font = `${waga} ${2.9 * mm}px "Schibsted Grotesk", Arial, sans-serif`; g.fillText(t, x * mm, y * mm); };
  await document.fonts?.ready;
  pisz('FRONTY PRIMO', 14, 263, 700); pisz('Glinki 7, 41-905 Bytom', 14, 267.4); pisz('691-766-559 · biuro.primomeble@gmail.com', 14, 271.8);
  g.textAlign = 'right';
  pisz(`Front ${kod} ${wzor}, płyta 18 mm`, 196, 263); pisz('Rysunek poglądowy. Wymiary w mm.', 196, 267.4);
  const jpg = Uint8Array.from(atob(c.toDataURL('image/jpeg', 0.94).split(',')[1]), (z) => z.charCodeAt(0));
  const enc = new TextEncoder(); const czesci = []; const poz = []; let ile = 0;
  const dodaj = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; czesci.push(b); ile += b.length; };
  const obiekt = (n, ...x) => { poz[n] = ile; dodaj(`${n} 0 obj\n`); x.forEach(dodaj); dodaj('\nendobj\n'); };
  const strona = 'q 595.276 0 0 841.89 0 0 cm /I Do Q';
  dodaj('%PDF-1.4\n');
  obiekt(1, '<</Type/Catalog/Pages 2 0 R>>');
  obiekt(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>');
  obiekt(3, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.276 841.89]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>');
  obiekt(4, `<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>stream\n`, jpg, '\nendstream');
  obiekt(5, `<</Length ${strona.length}>>stream\n${strona}\nendstream`);
  const xref = ile;
  dodaj(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => `${String(poz[n]).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(czesci, { type: 'application/pdf' });
}
