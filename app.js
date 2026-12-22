'use strict';
(function () {
  const KEY = 'unterstuetzung-v1';
  const NAMEN = { 'pan@haushalt.local': 'Pan', 'hook@haushalt.local': 'Hook' };
  const MONATE = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const euro = c => (c / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
  const datum = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? new Date(d + 'T00:00:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }) : '–';
  const kurz = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) : '–';
  const heute = () => { const t = new Date(); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
  const wer = () => (window.Cloud && NAMEN[Cloud.user()]) || 'Unbekannt';
  const av = name => `<span class="av ${name === 'Hook' ? 'hook' : 'pan'}" aria-hidden="true">${esc((name || '?').charAt(0))}</span>`;

  /* "1.234,56" oder "150" → Cent. Ungültig → NaN */
  function parseEuro(s) {
    let t = String(s || '').replace(/€|\s/g, '');
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');   // „1.500“ sind 1500 Euro, nicht 1,50
    const n = Number(t);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : NaN;
  }

  /* ---------- Daten ---------- */
  const leerState = () => ({ eintraege: [], kredit: { start: '', rate: 0, tag: 0 } });
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.eintraege)) return norm(s); } catch (e) { /* kaputt → leer */ }
    return leerState();
  }
  /* kaputte oder fremde Werte aus Abgleich und Backup dürfen weder die App stoppen noch ins HTML laufen */
  const istTag = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
  function norm(s) {
    const k = s.kredit || {};
    return Object.assign(leerState(), s, {
      eintraege: s.eintraege.filter(e => e && typeof e === 'object').map(e => Object.assign({}, e, { id: String(e.id), art: e.art === 'erhalten' ? 'erhalten' : 'zurueck', datum: String(e.datum || ''), betrag: Math.round(Number(e.betrag)) || 0 })),
      kredit: { start: istTag(k.start) ? k.start : '', rate: Math.max(0, Math.round(Number(k.rate)) || 0), tag: Math.min(31, Math.max(0, Math.floor(Number(k.tag)) || 0)) }
    });
  }
  let state = load();
  function save() {
    localStorage.setItem(KEY, JSON.stringify(state));
    if (window.Cloud) Cloud.queuePush();
  }
  const sortiert = () => [...state.eintraege].sort((a, b) => b.datum.localeCompare(a.datum) || (b.ts || 0) - (a.ts || 0));

  function summen() {
    let erhalten = 0, zurueck = 0;
    for (const e of state.eintraege) { if (e.art === 'erhalten') erhalten += e.betrag; else zurueck += e.betrag; }
    return { erhalten, zurueck, offen: erhalten - zurueck };
  }

  /* Monatsreihe von dem ersten Eintrag bis heute, mit kumuliertem Offen-Stand */
  function monate() {
    const alle = state.eintraege.map(e => e.datum).filter(istTag).sort();
    if (!alle.length) return [];
    let y = +alle[0].slice(0, 4), m = +alle[0].slice(5, 7) - 1;
    const t = new Date(), letzte = alle[alle.length - 1];
    const ende = Math.max(t.getFullYear() * 12 + t.getMonth(), +letzte.slice(0, 4) * 12 + +letzte.slice(5, 7) - 1);   // auch vordatierte Einträge zeigen
    const out = [];
    let kum = 0;
    while (y * 12 + m <= ende) {
      const key = y + '-' + String(m + 1).padStart(2, '0');
      let er = 0, zu = 0;
      for (const e of state.eintraege) {
        if (e.datum.startsWith(key)) { if (e.art === 'erhalten') er += e.betrag; else zu += e.betrag; }
      }
      kum += er - zu;
      out.push({ key, er, zu, offen: kum });
      m++; if (m > 11) { m = 0; y++; }
    }
    return out;
  }

  /* ---------- Diagramm (SVG, ohne Bibliothek) ---------- */
  function chart(daten) {
    if (!daten.length) return '<p class="leer">Sobald der erste Eintrag da ist, erscheint hier der Verlauf.</p>';
    const d = daten.slice(-12), W = 340, H = 200, P = 24, n = d.length;
    const werte = d.flatMap(x => [x.er, x.zu, x.offen]);
    const lo = Math.min(0, ...werte), hi = Math.max(1, ...werte);
    const y = v => (H - 26) - (v - lo) / (hi - lo) * (H - 26 - P);
    const slot = (W - 2 * P) / n, bw = Math.min(12, slot * 0.36), base = y(0);
    let bars = '', labels = '';
    const pts = [];
    d.forEach((x, i) => {
      const cx = P + (i + 0.5) * slot, ye = y(x.er), yz = y(x.zu);
      bars += `<rect class="be" x="${(cx - bw - 1).toFixed(1)}" y="${Math.min(ye, base).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.abs(base - ye).toFixed(1)}" rx="2"/>`;
      bars += `<rect class="bz" x="${(cx + 1).toFixed(1)}" y="${Math.min(yz, base).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.abs(base - yz).toFixed(1)}" rx="2"/>`;
      labels += `<text x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle">${MONATE[+x.key.slice(5) - 1]}</text>`;
      pts.push(`${cx.toFixed(1)},${y(x.offen).toFixed(1)}`);
    });
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Diagramm pro Monat">
      <line class="achse" x1="${P}" x2="${W - P}" y1="${base.toFixed(1)}" y2="${base.toFixed(1)}"/>
      <line class="achse hoch" x1="${P}" x2="${W - P}" y1="${P}" y2="${P}"/><text x="${P}" y="${P - 7}">${Math.round(hi / 100).toLocaleString('de-DE')} €</text>
      ${bars}<polyline class="linie" pathLength="1" points="${pts.join(' ')}" fill="none"/>${labels}</svg>`;
  }

  /* ---------- Ansichten ---------- */
  function eintragHTML(e, mitWeg) {
    return `<li class="${e.art}" data-id="${esc(e.id)}">
      ${av(e.von)}
      <div class="art">${e.art === 'erhalten' ? 'Geld von Eltern' : 'Rückzahlung'}</div>
      <div class="betrag">${e.art === 'erhalten' ? '+' : '−'}${euro(e.betrag)}</div>
      <div class="sub">${datum(e.datum)} · ${esc(e.von)}</div>
      ${e.notiz ? `<div class="notiz">${esc(e.notiz)}</div>` : ''}
      ${mitWeg ? `<button class="weg" data-del="${esc(e.id)}" aria-label="Eintrag löschen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.3 11v5M13.7 11v5"/></svg></button>` : ''}
    </li>`;
  }

  /* ---------- Rate im laufenden Monat ---------- */
  function rateOffen() {
    const kr = state.kredit, s = summen();
    if (!kr.rate || !kr.tag || s.offen <= 0) return null;
    if (kr.start && kr.start > heute()) return null;
    const monat = heute().slice(0, 7);
    const bezahlt = state.eintraege.filter(e => e.art === 'zurueck' && e.datum.startsWith(monat)).reduce((n, e) => n + e.betrag, 0);
    const soll = Math.min(kr.rate, s.offen + bezahlt);
    if (bezahlt >= soll) return null;
    const t = new Date(), letzter = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
    if (kr.start && kr.start > monat + '-' + String(Math.min(kr.tag, letzter)).padStart(2, '0')) return null;   // erste Rate erst nach dem Start
    return { rest: soll - bezahlt, tag: Math.min(kr.tag, letzter), diff: Math.min(kr.tag, letzter) - t.getDate(), monat: t.toLocaleDateString('de-DE', { month: 'long' }) };
  }
  function rateHTML() {
    const r = rateOffen();
    if (!r || r.diff > 7) return ''; // erst in der Woche davor zeigen
    const wann = r.diff > 1 ? `in ${r.diff} Tagen fällig` : r.diff === 1 ? 'morgen fällig' : r.diff === 0 ? 'heute fällig' : `seit dem ${r.tag}. offen`;
    return `<section class="card rate${r.diff < 0 ? ' spaet' : ''}"><div><b>Rate für ${r.monat}</b><span>${euro(r.rest)} · ${wann}</span></div><button class="primary" data-rate="${r.rest}">Eintragen</button></section>`;
  }

  /* ---------- Übersicht als PDF ---------- */
  function alsPDF() {
    if (!state.eintraege.length) { toast('Noch keine Einträge für ein PDF.'); return; }
    const s = summen(), p = new AppPDF('Unterstützung');
    const X = [0, 270, 385, 499], R = { rechts: [1, 2, 3] };
    p.titel('Unterstützung');
    p.text('Monatsübersicht, Stand ' + datum(heute()), { farbe: '0.42 0.47 0.45', abstand: 10 });
    p.zeile(['Erhalten', euro(s.erhalten)], [0, 499], { g: 12, rechts: [1] });
    p.zeile(['Zurückgezahlt', euro(s.zurueck)], [0, 499], { g: 12, rechts: [1] });
    p.zeile([s.offen >= 0 ? 'Noch offen' : 'Überzahlt', euro(Math.abs(s.offen))], [0, 499], { g: 14, fett: true, rechts: [1] });
    p.abstand(14); p.titel('Pro Monat', 14);
    const kopf = () => { p.zeile(['Monat', 'Erhalten', 'Zurückgezahlt', 'Offen'], X, { ...R, fett: true }); p.linie(); };
    kopf(); p.kopf = kopf;
    monate().forEach(m => p.zeile([new Date(m.key + '-01T12:00').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }), m.er ? euro(m.er) : '–', m.zu ? euro(m.zu) : '–', euro(m.offen)], X, R));
    p.kopf = null; p.abstand(14); p.titel('Alle Einträge', 14);
    const Y = [0, 115, 225, 499];
    const kopf2 = () => { p.zeile(['Datum', 'Art', 'Notiz', 'Betrag'], Y, { fett: true, rechts: [3] }); p.linie(); };
    kopf2(); p.kopf = kopf2;
    sortiert().reverse().forEach(e => p.zeile([datum(e.datum), e.art === 'erhalten' ? 'Geld von Eltern' : 'Rückzahlung', e.notiz || '', (e.art === 'erhalten' ? '+' : '−') + euro(e.betrag)], Y, { rechts: [3], max: [0, 0, 180, 0] }));
    p.teilen('Unterstützung ' + new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }));
  }

  function viewHome() {
    const s = summen(), kr = state.kredit;
    const seit = kr.start || state.eintraege.filter(e => e.art === 'zurueck').map(e => e.datum).sort()[0] || '';
    const pct = s.erhalten > 0 ? Math.min(100, s.offen > 0 ? Math.floor(s.zurueck / s.erhalten * 100) : 100) : 0;
    let schaetz = '';
    if (kr.rate > 0 && s.offen > 0) {
      const m = Math.ceil(s.offen / kr.rate);
      const ende = new Date(); ende.setDate(1); // am 31. würde der Monat sonst überspringen
      ende.setMonth(ende.getMonth() + m);
      schaetz = `Bei ${euro(kr.rate)} im Monat noch ca. ${m} ${m === 1 ? 'Monat' : 'Monate'}, also etwa bis ${ende.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}.`;
    }
    const letzte = sortiert().slice(0, 3);
    return rateHTML() + `
      <section class="card hero">
        <p class="klein">Noch offen</p>
        <p class="big" data-zaehl="${Math.abs(s.offen)}" data-vor="${s.offen >= 0 ? '' : 'Überzahlt '}">${s.offen >= 0 ? euro(s.offen) : 'Überzahlt ' + euro(-s.offen)}</p>
        <div class="bar" aria-label="${pct} Prozent zurückgezahlt"><span style="width:${pct}%"></span></div>
        <p class="klein">${pct} % zurückgezahlt${seit ? ' · seit ' + datum(seit) : ''}</p>
        <div class="chips">
          <div class="chip"><small>Erhalten</small><b>${euro(s.erhalten)}</b></div>
          <div class="chip"><small>Zurückgezahlt</small><b>${euro(s.zurueck)}</b></div>
        </div>
        ${schaetz ? `<p class="klein" style="margin-top:12px">${schaetz}</p>` : ''}
      </section>
      <section class="card">
        <h2>Verlauf pro Monat</h2>
        ${chart(monate())}
        <div class="legende"><span class="e">Erhalten</span><span class="z">Zurückgezahlt</span><span class="o">Offen</span></div>
      </section>
      <section class="card">
        <div class="kopf"><h2>Zuletzt</h2><button class="link" data-go="eintraege">Alle anzeigen</button></div>
        ${letzte.length ? `<ul class="liste">${letzte.map(e => eintragHTML(e, false)).join('')}</ul>` : '<p class="leer">Noch keine Einträge.</p>'}
      </section>`;
  }

  function viewEintraege() {
    if (!state.eintraege.length) return '<div class="leer"><span class="leer-icon" aria-hidden="true">€</span><b>Noch nichts eingetragen</b><br>Tippe unten rechts auf +, um Geld von den Eltern oder eine Rückzahlung festzuhalten.</div>';
    // je Monat eine Karte, damit man einen Monat auf einen Blick findet
    const chips = `<div class="seg drei" role="group" aria-label="Einträge filtern">${[['alle', 'Alle'], ['erhalten', 'Von Eltern'], ['zurueck', 'Zurück']].map(([k, t]) => `<button type="button" data-filter="${k}" class="${filter === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    const monate = [];
    for (const e of sortiert().filter(x => filter === 'alle' || x.art === filter)) { const k = e.datum.slice(0, 7); if (!monate.length || monate[monate.length - 1].k !== k) monate.push({ k, l: [] }); monate[monate.length - 1].l.push(e); }
    if (!monate.length) return chips + '<p class="leer">Hier gibt es noch nichts.</p>';
    const summe = l => { const n = l.reduce((z, e) => z + (e.art === 'erhalten' ? e.betrag : -e.betrag), 0); return (n > 0 ? '+' : n < 0 ? '−' : '') + euro(Math.abs(n)); };
    const name = k => istTag(k + '-01') ? new Date(k + '-01T12:00').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }) : 'Ohne Datum';
    return chips + monate.map(m => `<h2 class="monat"><span>${name(m.k)}</span><span>${summe(m.l)}</span></h2><section class="card eng"><ul class="liste">${m.l.map(e => eintragHTML(e, true)).join('')}</ul></section>`).join('') + '<p class="klein mitte">Tippe einen Eintrag an, um ihn zu ändern.</p>';
  }

  function viewMehr() {
    const rate = state.kredit.rate ? (state.kredit.rate / 100).toFixed(2).replace('.', ',') : '';
    return `
      <section class="card">
        <h2>Rückzahlung</h2>
        <label>Rückzahlung seit (Datum)<input type="date" id="k-start" value="${esc(state.kredit.start)}"></label>
        <label>Monatliche Rate in € (optional)<input id="k-rate" inputmode="decimal" value="${rate}" placeholder="z. B. 50,00"></label>
        <label>Fällig am … im Monat<select id="k-tag"><option value="0">keine Erinnerung</option>${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}"${state.kredit.tag === i + 1 ? ' selected' : ''}>${i + 1}.</option>`).join('')}</select></label>
        <button class="primary" id="k-save">Speichern</button>
        ${state.kredit.rate && state.kredit.tag ? '<button class="sekundaer" id="k-kal">Monatlich im Kalender erinnern</button>' : '<p class="klein">Mit Rate und Tag erinnert dich die Übersicht eine Woche vorher, auf Wunsch auch dein Kalender.</p>'}
      </section>
      <section class="card">
        <h2>Monatsübersicht</h2>
        <p class="klein">Alle Monate und Einträge als PDF, zum Schicken oder Ablegen.</p>
        <button class="primary" id="b-pdf">PDF erstellen</button>
      </section>
      <section class="card">
        <h2>Konto und Backup</h2>
        <p class="klein">Angemeldet als ${esc(wer())}</p>
        <button class="sekundaer" id="b-teilen">Stand als Text teilen</button>
        <button class="sekundaer" id="b-export">Backup exportieren</button>
        <label class="sekundaer-label">Backup einspielen<input type="file" id="b-import" accept="application/json"></label>
        <button class="sekundaer" id="b-logout">Abmelden</button>
      </section>`;
  }

  /* ---------- Sheet, Toast, Navigation ---------- */
  let tab = 'home', neuArt = 'erhalten', tt, neuId = null, sheetZu = null, filter = 'alle', bearbeiten = null;
  const ruhig = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function toast(t, actLabel, actFn) {
    const el = $('#toast'); el.textContent = t;
    el.classList.toggle('has-action', !!actFn);
    if (actFn) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 't-act'; b.textContent = actLabel;
      b.onclick = () => { el.classList.remove('show', 'has-action'); clearTimeout(tt); actFn(); };
      el.append(b);
    }
    el.classList.add('show');
    clearTimeout(tt); tt = setTimeout(() => el.classList.remove('show', 'has-action'), actFn ? 5000 : 2200);
  }
  function openSheet(html) { clearTimeout(sheetZu); $('#sheetBody').innerHTML = html; $('#sheet').classList.remove('closing'); $('#sheet').classList.add('open'); }
  function closeSheet() {
    const sh = $('#sheet'); if (!sh.classList.contains('open')) return;
    const fertig = () => sh.classList.remove('open', 'closing');
    if (ruhig()) fertig(); else { sh.classList.add('closing'); sheetZu = setTimeout(fertig, 180); }
    $('#fab').focus({ preventScroll: true });
  }
  /* Offenen Betrag beim Öffnen hochzählen */
  function zaehlen() {
    const el = document.querySelector('[data-zaehl]'); if (!el || ruhig()) return;
    const ziel = +el.dataset.zaehl, vor = el.dataset.vor, t0 = performance.now(), dauer = 700;
    const schritt = t => {
      const p = Math.min(1, (t - t0) / dauer), e = 1 - Math.pow(1 - p, 3);
      el.textContent = vor + euro(Math.round(ziel * e));
      if (p < 1) requestAnimationFrame(schritt);
    };
    requestAnimationFrame(schritt);
  }

  function openNeu(betrag, alt) {
    bearbeiten = alt ? alt.id : null;
    neuArt = alt ? alt.art : betrag ? 'zurueck' : 'erhalten';
    const cent = alt ? alt.betrag : betrag, von = alt ? alt.von : wer();
    openSheet(`
      <h2>${alt ? 'Eintrag ändern' : 'Neuer Eintrag'}</h2>
      <div class="seg" role="group">
        <button type="button" data-art="erhalten" class="${neuArt === 'erhalten' ? 'on' : ''}">Geld von Eltern</button>
        <button type="button" data-art="zurueck" class="${neuArt === 'zurueck' ? 'on' : ''}">Rückzahlung</button>
      </div>
      <label>Datum<input type="date" id="f-datum" value="${esc(alt ? alt.datum : heute())}"></label>
      <label>Betrag in €<input id="f-betrag" inputmode="decimal" value="${cent ? (cent / 100).toFixed(2).replace('.', ',') : ''}" placeholder="0,00" autocomplete="off"></label>
      <label>Notiz (optional)<input id="f-notiz" maxlength="120" autocomplete="off" enterkeyhint="done" value="${esc(alt ? alt.notiz : '')}"></label>
      <div class="wer">${av(von)} Eingetragen von ${esc(von)}</div>
      <button class="primary" id="f-save">Speichern</button>`);
    if (!alt) setTimeout(() => $('#f-betrag') && $('#f-betrag').focus(), 60);
  }

  function render(still) {
    const v = $('#view');
    v.innerHTML = tab === 'home' ? viewHome() : tab === 'eintraege' ? viewEintraege() : viewMehr();
    // gestaffelt einblenden (nicht beim stillen Nachladen im Hintergrund)
    v.classList.remove('enter');
    if (!still) {
      [...v.children].forEach((c, i) => c.style.setProperty('--i', i));
      v.querySelectorAll('.liste > li').forEach((c, i) => c.style.setProperty('--i', i + 1));
      void v.offsetWidth; v.classList.add('enter');
      if (tab === 'home') zaehlen();
    } else v.classList.add('still');
    if (neuId) { const li = v.querySelector(`li[data-id="${neuId}"]`); if (li) li.classList.add('neu'); neuId = null; }
    $('#title').textContent = { home: 'Unterstützung', eintraege: 'Einträge', mehr: 'Mehr' }[tab];
    setSyncLabel();
    document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    $('#fab').hidden = tab === 'mehr';
    if (!still) window.scrollTo(0, 0);
  }

  function exportieren() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'unterstuetzung-backup-' + heute() + '.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ---------- Ereignisse (Delegation) ---------- */
  document.addEventListener('click', e => {
    const t = e.target;
    const tabBtn = t.closest('.tabbar button[data-tab]');
    if (tabBtn) { tab = tabBtn.dataset.tab; render(); return; }
    const go = t.closest('[data-go]');
    if (go) { tab = go.dataset.go; render(); return; }
    if (t.closest('#fab')) { openNeu(); return; }
    if (t.closest('#sheet .backdrop')) { closeSheet(); return; }

    const art = t.closest('[data-art]');
    if (art) {
      neuArt = art.dataset.art;
      document.querySelectorAll('[data-art]').forEach(b => b.classList.toggle('on', b === art));
      return;
    }
    if (t.closest('#f-save')) {
      if ($('#sheet').classList.contains('closing')) return;   // Doppeltippen
      const betrag = parseEuro($('#f-betrag').value);
      if (isNaN(betrag)) { toast('Bitte einen Betrag eingeben.'); return; }
      const d = $('#f-datum').value;
      if (!d) { toast('Bitte ein Datum wählen.'); return; }
      const daten = { art: neuArt, datum: d, betrag, notiz: $('#f-notiz').value.trim() };
      const alt = bearbeiten && state.eintraege.find(x => x.id === bearbeiten);
      if (alt) { Object.assign(alt, daten); neuId = alt.id; }
      else {
        neuId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        state.eintraege.push(Object.assign({ id: neuId }, daten, { von: wer(), ts: Date.now() }));
      }
      save(); closeSheet(); render(); toast(neuArt === 'erhalten' ? 'Gespeichert: Geld von Eltern' : 'Gespeichert: Rückzahlung');
      if (navigator.vibrate) navigator.vibrate(12);
      return;
    }
    const del = t.closest('[data-del]');
    if (del) {
      if (!confirm('Diesen Eintrag löschen?')) return;
      const weg = state.eintraege.find(x => x.id === del.dataset.del);
      state.eintraege = state.eintraege.filter(x => x.id !== del.dataset.del);
      save(); render(true);
      if (weg) toast('Eintrag gelöscht', 'Rückgängig', () => { state.eintraege.push(weg); neuId = weg.id; save(); render(true); });
      return;
    }
    const fi = t.closest('[data-filter]');
    if (fi) { filter = fi.dataset.filter; render(true); return; }
    const zeile = t.closest('.card.eng li[data-id]');
    if (zeile) { const x = state.eintraege.find(y => y.id === zeile.dataset.id); if (x) openNeu(0, x); return; }
    if (t.closest('#k-save')) {
      const rateTxt = $('#k-rate').value.trim();
      let rate = 0;
      if (rateTxt) { rate = parseEuro(rateTxt); if (isNaN(rate)) { toast('Die Rate ist keine gültige Zahl.'); return; } }
      state.kredit = { start: $('#k-start').value, rate, tag: +$('#k-tag').value || 0 };
      save(); render(); toast('Gespeichert');
      return;
    }
    const rt = t.closest('[data-rate]');
    if (rt) { openNeu(+rt.dataset.rate); return; }
    if (t.closest('#b-pdf')) { alsPDF(); return; }
    if (t.closest('#k-kal')) {
      const kr = state.kredit, n = new Date();
      const tagIn = (j, m) => new Date(j, m, Math.min(kr.tag, new Date(j, m + 1, 0).getDate()), 9, 0);
      let start = tagIn(n.getFullYear(), n.getMonth());
      if (start < n) start = tagIn(n.getFullYear(), n.getMonth() + 1);
      const tage = [28, 29, 30, 31].filter(x => x <= kr.tag);
      kalenderTermine([{ titel: 'Rate zurückzahlen', start, minuten: 15, alarme: [0, 1440], regel: kr.tag > 28 ? `FREQ=MONTHLY;BYMONTHDAY=${tage.join(',')};BYSETPOS=-1` : `FREQ=MONTHLY;BYMONTHDAY=${kr.tag}` }], 'Rate');
      return;
    }
    if (t.closest('#b-teilen')) {
      const s = summen();
      const text = `Unterstützung, Stand ${datum(heute())}: erhalten ${euro(s.erhalten)}, zurückgezahlt ${euro(s.zurueck)}, ${s.offen >= 0 ? 'noch offen' : 'überzahlt'} ${euro(Math.abs(s.offen))}.`;
      if (navigator.share) navigator.share({ text }).catch(() => {});
      else navigator.clipboard.writeText(text).then(() => toast('Text kopiert'), () => toast(text));
      return;
    }
    if (t.closest('#b-export')) { exportieren(); return; }
    if (t.closest('#b-logout')) { if (confirm('Abmelden?') && window.Cloud) Cloud.logout(); }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeSheet();
    if (e.key === 'Enter' && (e.target.id === 'f-betrag' || e.target.id === 'f-notiz')) { e.preventDefault(); $('#f-save').click(); }
    if (e.key === 'Enter' && e.target.id === 'k-rate') { e.preventDefault(); $('#k-save').click(); }
  });

  document.addEventListener('change', async e => {
    if (e.target.id !== 'b-import') return;
    const f = e.target.files[0];
    if (!f) return;
    try {
      const neu = JSON.parse(await f.text());
      if (!neu || !Array.isArray(neu.eintraege)) throw new Error('ungültig');
      if (confirm('Backup einspielen? Der aktuelle Stand wird ersetzt.')) {
        state = norm(neu); save(); render(); toast('Backup eingespielt');
      }
    } catch (err) { toast('Das ist keine gültige Backup-Datei.'); }
    e.target.value = '';
  });

  /* ---------- Synchronisieren: Anzeige, Ziehen zum Aktualisieren, automatisch ---------- */
  function syncText() {
    if (!window.Cloud) return '';
    const m = Cloud.status();
    if (m.dirty) return 'Nicht hochgeladen · nach unten ziehen';
    if (!m.at || isNaN(new Date(m.at))) return 'Noch nicht synchron · nach unten ziehen';
    return 'Synchron ' + new Date(m.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr';
  }
  function setSyncLabel() { $('#subtitle').textContent = syncText(); }

  let syncBusy = false;
  async function syncManuell(still) {
    if (!window.Cloud || syncBusy) return;
    syncBusy = true;
    if (!still) toast('Synchronisiere …');
    try {
      const aktion = await Cloud.syncNow();
      if (aktion !== 'aktuell') { state = load(); if (!$('#sheet').classList.contains('open') && !document.activeElement?.closest('#view input, #view select')) render(true); }
      if (!still) toast(aktion === 'aktuell' ? 'Schon aktuell' : 'Fertig: ' + aktion);
    } catch (e) {
      if (!still) toast(e.message === 'offline' ? 'Keine Verbindung' : 'Synchronisieren hat nicht geklappt');
    }
    setSyncLabel();
    syncBusy = false;
  }

  const zieh = document.createElement('div');
  zieh.id = 'ziehen';
  document.body.appendChild(zieh);
  let startY = null, dist = 0;
  document.addEventListener('touchstart', e => {
    startY = (window.scrollY <= 0 && !$('#sheet').classList.contains('open')) ? e.touches[0].clientY : null;
    dist = 0;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (startY == null) return;
    dist = Math.max(0, e.touches[0].clientY - startY);
    if (dist > 8) {
      zieh.classList.add('an');
      zieh.style.transform = 'translateY(' + (Math.min(dist, 120) * 0.5 - 30) + 'px)';
      zieh.textContent = dist > 70 ? 'Loslassen zum Aktualisieren' : 'Nach unten ziehen zum Aktualisieren';
    }
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (startY != null && dist > 70) { zieh.textContent = 'Aktualisiere …'; syncManuell(false).then(() => zieh.classList.remove('an')); }
    else zieh.classList.remove('an');
    startY = null; dist = 0;
  });

  let gezeigtAm = heute();
  function stillSynchronisieren() {
    if (document.visibilityState !== 'visible') return;
    if (gezeigtAm !== heute() && tab !== 'mehr') { gezeigtAm = heute(); render(true); }   // neuer Tag: Rate-Hinweis neu
    syncManuell(true);
  }
  setInterval(stillSynchronisieren, 30000);
  document.addEventListener('visibilitychange', stillSynchronisieren);

  render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
