/* Neuigkeiten-Fenster nach einem Update. Bei jeder spürbaren Änderung NEWS_ID und NEWS ersetzen. */
(() => {
  'use strict';
  const NEWS_ID = '2026-12-18-laufzeit-fein';
  const TITLE = 'Neu in Unterstützung';
  const NEWS = [
    ['Feinschliff:', 'Knöpfe reagieren beim Antippen, Überschriften brechen sauberer um und alles ist mit der Tastatur besser zu sehen.'],
    ['Laufzeit:', 'Unter der Übersicht siehst du, in etwa wie viele Monate bei deiner Rate noch bleiben (ohne Zinsen).'],
    ['Stand teilen:', 'Unter „Mehr“ gibt es den aktuellen Stand als kurzen Text zum Verschicken.'],
    ['Einträge nach Monat:', 'Jeder Monat hat jetzt eine eigene Karte, Löschen sitzt als kleines Symbol rechts.'],
    ['Klarere Farben:', 'Geld von den Eltern ist blau, Rückzahlungen sind grün. Auch der Dunkelmodus und das Symbol sind ruhiger.'],
  ];
  const KEY = 'unterstuetzung.news';
  try { if (localStorage.getItem(KEY) === NEWS_ID) return; } catch (e) { return; }
  const el = (tag, style, text) => { const n = document.createElement(tag); if (style) n.style.cssText = style; if (text) n.textContent = text; return n; };
  const back = el('div', 'position:fixed;inset:0;z-index:70;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center');
  const card = el('div', 'box-sizing:border-box;width:100%;max-width:560px;max-height:85vh;overflow:auto;background:var(--card,#fff);color:var(--text,#17211d);border-radius:26px 26px 0 0;padding:22px 20px calc(20px + env(safe-area-inset-bottom));font:15px/1.45 -apple-system,system-ui,sans-serif;animation:nUp .26s cubic-bezier(.2,.8,.2,1)');
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', TITLE);
  const st = el('style'); st.textContent = '@keyframes nUp{from{transform:translateY(40px);opacity:0}}@media(prefers-reduced-motion:reduce){*{animation:none!important}}';
  card.append(el('h2', 'margin:0 0 12px;font-size:19px', TITLE));
  NEWS.forEach(([k, v]) => { const p = el('p', 'margin:0 0 10px'); p.append(el('strong', '', k + ' '), document.createTextNode(v)); card.append(p); });
  const ok = el('button', 'width:100%;min-height:50px;margin-top:6px;border:0;border-radius:14px;background:var(--accent,#2f5d4e);color:#fff;font:650 16px -apple-system,system-ui,sans-serif;cursor:pointer', 'Alles klar');
  ok.type = 'button';
  ok.addEventListener('click', () => { try { localStorage.setItem(KEY, NEWS_ID); } catch (e) {} back.remove(); });
  card.append(ok); back.append(st, card); document.body.append(back);
})();
