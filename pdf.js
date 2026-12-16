/* Kleiner PDF-Erzeuger ohne Bibliothek (A4, Helvetica), gemeinsam für alle Apps.
   const p = new AppPDF('Titel'); p.titel('…'); p.text('…'); p.zeile(['a','b'], [x1, x2], { rechts:[1] }); p.linie(); p.teilen('Dateiname');
   Die Datei entsteht nur auf dem Gerät. iPhone: Teilen-Menü, sonst Download. */
(function () {
  const W = 595, H = 842, RAND = 48;
  const SONDER = { '€': 0x80, '„': 0x84, '…': 0x85, '‚': 0x82, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '−': 0x2d, ' ': 0x20, ' ': 0x20 };
  // Zeichenbreiten Helvetica (Tausendstel), Rest wird mit 556 angenommen
  const B = { ' ': 278, '.': 278, ',': 278, ':': 278, ';': 278, '-': 333, '−': 333, ' ': 278, ' ': 278, i: 222, j: 222, l: 222, I: 278, f: 278, t: 278, r: 333, '(': 333, ')': 333, '/': 278, '!': 278, '·': 278, m: 833, w: 722, M: 833, W: 944, k: 500, s: 500, c: 500, v: 500, x: 500, y: 500, z: 500, A: 667, B: 667, E: 667, K: 667, P: 667, S: 667, V: 667, X: 667, Y: 667, C: 722, D: 722, H: 722, N: 722, R: 722, U: 722, G: 778, O: 778, Q: 778, F: 611, T: 611, Z: 611, 'Ä': 667, 'Ö': 778, 'Ü': 722, '–': 556 };
  const breite = (s, g, fett) => [...String(s)].reduce((n, c) => n + (B[c] || 556), 0) / 1000 * g * (fett ? 1.06 : 1);
  function bytes(s) {
    let o = '';
    for (const c of String(s)) {
      const k = SONDER[c] ?? c.codePointAt(0);
      if (k > 255) continue; // Emojis kennt die Schrift nicht
      const z = String.fromCharCode(k);
      o += z === '(' || z === ')' || z === '\\' ? '\\' + z : z;
    }
    return o;
  }
  class AppPDF {
    constructor(titel) { this.name = titel; this.seiten = []; this.neu(); }
    neu() { this.s = []; this.seiten.push(this.s); this.y = H - RAND; }
    platz(h) { if (this.y - h < RAND + 14) { this.neu(); if (this.kopf) this.kopf(); } }
    roh(s, x, y, g, fett, farbe) { this.s.push(`BT /F${fett ? 2 : 1} ${g} Tf ${farbe || '0.1 0.12 0.11'} rg ${x.toFixed(1)} ${y.toFixed(1)} Td (${bytes(s)}) Tj ET`); }
    titel(t, g = 22) { this.platz(g + 12); this.y -= g; this.roh(t, RAND, this.y, g, true); this.y -= 10; }
    umbruch(t, g, max, fett) {
      const aus = [];
      for (const abs of String(t).split('\n')) {
        let z = '';
        for (const w of abs.split(' ')) {
          if (z && breite(z + ' ' + w, g, fett) > max) { aus.push(z); z = w; } else z = z ? z + ' ' + w : w;
        }
        aus.push(z);
      }
      return aus;
    }
    text(t, { g = 11, fett = false, farbe, abstand = 4 } = {}) {
      for (const z of this.umbruch(t, g, W - 2 * RAND, fett)) { this.platz(g * 1.4); this.y -= g * 1.4; this.roh(z, RAND, this.y, g, fett, farbe); }
      this.y -= abstand;
    }
    // Spalten: x = Abstand vom linken Rand; Spalten in „rechts“ enden an x
    zeile(felder, xs, { g = 10.5, fett = false, rechts = [], farbe, max = [] } = {}) {
      const zeilen = felder.map((f, i) => (max[i] ? this.umbruch(f, g, max[i], fett) : [String(f)]));
      const n = Math.max(...zeilen.map((z) => z.length));
      this.platz(n * g * 1.35 + 5);
      this.y -= g * 1.35;
      zeilen.forEach((zs, i) => zs.forEach((z, k) => this.roh(z, RAND + xs[i] - (rechts.includes(i) ? breite(z, g, fett) : 0), this.y - k * g * 1.35, g, fett, farbe)));
      this.y -= (n - 1) * g * 1.35 + 5;
    }
    linie(farbe = '0.82 0.86 0.84') { this.s.push(`${farbe} RG 0.7 w ${RAND} ${this.y.toFixed(1)} m ${W - RAND} ${this.y.toFixed(1)} l S`); this.y -= 3; }
    abstand(h) { this.y -= h; }
    blob() {
      const n = this.seiten.length;
      const o = [];
      o.push('<< /Type /Catalog /Pages 2 0 R >>');
      o.push(`<< /Type /Pages /Count ${n} /Kids [${this.seiten.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] >>`);
      o.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
      o.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
      o.push(`<< /Title (${bytes(this.name)}) >>`);
      this.seiten.forEach((s, i) => {
        const fuss = `Seite ${i + 1} von ${n}`;
        const inhalt = [...s, `BT /F1 9 Tf 0.45 0.5 0.48 rg ${(W - RAND - breite(fuss, 9)).toFixed(1)} 30 Td (${fuss}) Tj ET`].join('\n');
        o.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`);
        o.push(`<< /Length ${inhalt.length} >>\nstream\n${inhalt}\nendstream`);
      });
      let aus = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
      const pos = o.map((x, i) => { const p = aus.length; aus += `${i + 1} 0 obj\n${x}\nendobj\n`; return p; });
      const xref = aus.length;
      aus += `xref\n0 ${o.length + 1}\n0000000000 65535 f \n${pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${o.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF`;
      return new Blob([Uint8Array.from(aus, (c) => c.charCodeAt(0))], { type: 'application/pdf' });
    }
    async teilen(name) {
      const datei = new File([this.blob()], `${name}.pdf`, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [datei] })) {
        try { await navigator.share({ files: [datei] }); return true; } catch (e) { if (e && e.name === 'AbortError') return false; }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(datei); a.download = datei.name;
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      return true;
    }
  }
  window.AppPDF = AppPDF;
})();
