// The three checks a board reading must pass before this page shows it.
// The page runs them on the live Lantern reading, and on the mistakes a visitor puts in.
const Check = (() => {
  const n = v => (Number.isFinite(v) ? v.toLocaleString('en-US') : 'missing');
  const pct = v => (v * 100).toFixed(1) + '%';
  const sum = (d, k) => d.lines.reduce((s, l) => s + l[k], 0);

  // Each rule returns null when the reading passes, or a sentence saying what is wrong.
  const rules = [
    d => {
      const l = d.lines.find(x => !(x.compared > 0 && x.late >= 0 && x.late <= x.compared));
      return l ? `The ${l.name} now claims ${n(l.late)} late runs out of ${n(l.compared)}, which is impossible.` : null;
    },
    d => {
      if (sum(d, 'compared') !== d.compared) return `The lines hold ${n(sum(d, 'compared'))} runs, but the system total says ${n(d.compared)}.`;
      if (sum(d, 'late') !== d.late) return `The lines hold ${n(sum(d, 'late'))} late runs, but the system total says ${n(d.late)}.`;
      return null;
    },
    d => {
      // Shares are published to four decimals, so half of the last digit is allowed.
      const l = d.lines.find(x => !(Math.abs(x.late / x.compared - x.share) <= 0.000051));
      return l ? `The ${l.name}’s count now gives ${pct(l.late / l.compared)}, but its published share is ${pct(l.share)}.` : null;
    }
  ];
  const run = d => {
    for (let at = 0; at < rules.length; at++) { const why = rules[at](d); if (why) return { ok: false, at, why }; }
    return { ok: true, at: rules.length, why: '' };
  };

  // The mistakes. Each returns a changed copy and leaves the good reading alone.
  const copy = d => ({ ...d, lines: d.lines.map(l => ({ ...l })) });
  const worst = d => d.lines.reduce((a, b) => (b.late / b.compared > a.late / a.compared ? b : a)).name;
  const get = (d, name) => d.lines.find(l => l.name === name);
  const breaks = {
    decimal: d => { const c = copy(d); get(c, worst(d)).late *= 10; return c; },
    lose: d => { const c = copy(d); c.lines = c.lines.filter(l => l.name !== 'Orange Line'); return c; },
    swap: d => { const c = copy(d), a = get(c, worst(d)), b = get(c, 'Blue Line'); [a.late, b.late] = [b.late, a.late]; return c; }
  };
  return { run, breaks, pct, n };
})();
if (typeof module !== 'undefined') module.exports = Check;
