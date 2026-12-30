// Google Analytics tylko za zgodą. Identyfikator jest w <meta name="primo-ga"> (tylko wersja na hosting); bez niego nic się nie dzieje.
(() => {
  const GA = document.querySelector('meta[name="primo-ga"]')?.content;
  if (!GA) return;
  const KEY = 'primo-zgoda';
  const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const write = (v) => { try { localStorage.setItem(KEY, v); } catch { /* zapyta przy następnej wizycie */ } };

  const start = () => {
    if (window.gtag) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
    window.gtag('js', new Date());
    window.gtag('config', GA, { allow_google_signals: false, allow_ad_personalization_signals: false });
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA)}`;
    document.head.append(s);
  };
  const stop = () => {
    // Usuwa cookies Analytics po wycofaniu zgody.
    const host = location.hostname.replace(/^www\./, '');
    document.cookie.split('; ').map((c) => c.split('=')[0]).filter((n) => n.startsWith('_ga'))
      .forEach((n) => ['', `; domain=.${host}`].forEach((d) => { document.cookie = `${n}=; max-age=0; path=/${d}`; }));
  };

  const box = document.createElement('section');
  box.className = 'consent';
  box.setAttribute('aria-label', 'Zgoda na statystyki');
  box.hidden = true;
  box.innerHTML = `<p>Czy możemy liczyć odwiedziny przez Google Analytics? To pomaga nam poprawiać stronę. <a class="link" href="polityka-prywatnosci.html">Polityka prywatności</a></p>
    <div class="consent__act"><button class="btn-line" type="button" data-consent="nie">Nie zgadzam się</button><button class="btn-line" type="button" data-consent="tak">Akceptuję</button></div>`;
  document.body.append(box);
  box.addEventListener('click', (e) => {
    const v = e.target.closest('[data-consent]')?.dataset.consent;
    if (!v) return;
    const was = read();
    write(v);
    box.hidden = true;
    if (v === 'tak') start();
    else { stop(); if (was === 'tak') location.reload(); }
  });

  // Zmiana decyzji: link w stopce, obok polityki prywatności.
  const link = document.createElement('button');
  link.type = 'button';
  link.className = 'consent__link';
  link.textContent = 'Ustawienia cookies';
  link.addEventListener('click', () => { box.hidden = false; box.querySelector('button').focus(); });
  document.querySelector('.footer a[href="polityka-prywatnosci.html"]')?.after(link);

  if (read() === 'tak') start();
  else if (!read()) box.hidden = false;
})();
