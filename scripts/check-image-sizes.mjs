#!/usr/bin/env node
// Image-sizes gate: does every photo the framework draws ask the browser for a file the right width?
//   node scripts/check-image-sizes.mjs --site <name> [--check] [--update-baseline] [--seed] [--pages /,/shop/] [--json out]
//   node scripts/check-image-sizes.mjs --url http://localhost:8084 --pages /,/shop/      (ad hoc, judged with no baseline)
//   node scripts/check-image-sizes.mjs --selftest
// For every `img.sgs-media-el` drawn on the page at each width in the data file (375, 768 and 1440), it compares the
// width the `sizes` attribute names (the first entry whose media condition matches, evaluated by the browser; a leading
// `auto` is skipped, because Safari and Firefox ignore it and choose from the list) with the width the photo needs: its
// drawn width (its own content box times any scale on it or an ancestor, so a tilted card is judged by its photo, not
// by its rotated outline), times the crop factor when `object-fit: cover` crops a photo wider than its box (the shape is read from
// the file, else the `width` and `height` attributes, so a lazy photo not yet loaded is judged too). The ratio said / need
// is a finding above `overMax` (the browser fetches a file far wider than drawn: wasted bytes) or below `underMin` (a
// file narrower than drawn: a soft photo).
// Verdict: a finding not in the site's baseline fails, and so does a baseline finding whose ratio moved further from 1 by
// more than 10%. `--update-baseline` drops fixed entries and records improved ratios; it never adds a finding (fix the
// width model in plugins/sgs-blocks/includes/media/ instead). `--seed` writes the first baseline of a new site.
// Data: scripts/data/image-sizes.json. One page load at a time per width.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA = process.env.IMAGE_SIZES_DATA || path.join(HERE, 'data', 'image-sizes.json');
const args = process.argv.slice(2);
const opt = (n, d = null) => { const i = args.indexOf('--' + n); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };

/** Split a `sizes` value into its entries at top-level commas, dropping `auto` and empty entries. */
export function sizesEntries(sizes) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of String(sizes || '')) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  out.push(cur.trim());
  return out.filter((e) => e && e.toLowerCase() !== 'auto');
}

/** One entry as [condition or null, length]: a condition is one or more parenthesised queries joined by `and`. */
export function splitEntry(entry) {
  const m = String(entry).match(/^(\(.*?\)(?:\s+and\s+\(.*?\))*)\s+((?:min|max|calc|clamp)\(.*|[\d.]+\S*)$/i);
  return m ? [m[1], m[2]] : [null, String(entry)];
}

/** A finding's ratio class: 'over', 'under' or null. */
export function judge(ratio, overMax, underMin) {
  if (ratio > overMax) return 'over';
  if (ratio < underMin) return 'under';
  return null;
}

/** Compare findings {key: ratio} with a baseline {key: ratio}: new keys and keys that got worse by more than 10%. */
export function compare(findings, baseline) {
  const worse = (now, was) => Math.abs(Math.log(now)) > Math.abs(Math.log(was)) + Math.log(1.1);
  const fresh = Object.keys(findings).filter((k) => !(k in baseline));
  const regressed = Object.keys(findings).filter((k) => k in baseline && worse(findings[k], baseline[k]));
  const fixed = Object.keys(baseline).filter((k) => !(k in findings));
  return { fresh, regressed, fixed };
}

/** The page-side measurement: every drawn `img.sgs-media-el` with a `sizes` attribute. Runs in the browser. */
function measurePage() {
  const entries = (sizes) => {
    const out = [];
    let depth = 0;
    let cur = '';
    for (const ch of sizes) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
    }
    out.push(cur.trim());
    return out.filter((e) => e && e.toLowerCase() !== 'auto');
  };
  const said = (sizes) => {
    for (const e of entries(sizes)) {
      const m = e.match(/^(\(.*?\)(?:\s+and\s+\(.*?\))*)\s+((?:min|max|calc|clamp)\(.*|[\d.]+\S*)$/i);
      if (m && !matchMedia(m[1]).matches) continue;
      const probe = document.createElement('div');
      probe.style.cssText = 'position:absolute;visibility:hidden;height:0';
      probe.style.width = m ? m[2] : e;
      document.body.appendChild(probe);
      // The layout width: a transform on an ancestor (a page entrance) would stretch the bounding rectangle.
      const w = parseFloat(getComputedStyle(probe).width);
      probe.remove();
      return w;
    }
    return null;
  };
  // The drawn box: the image's own content box times the scale every transform on it and its ancestors applies. The
  // bounding rectangle would read a rotated card's outline (a 9deg tilt reads 278px for a 220px photo, and a false crop).
  const drawnBox = (img) => {
    const cs = getComputedStyle(img);
    let w = img.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    let h = img.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    // A box with no client size (display: contents) has no layout box of its own: its outline is all there is.
    if (img.clientWidth === 0 || img.clientHeight === 0) {
      const r = img.getBoundingClientRect();
      return { width: r.width, height: r.height };
    }
    for (let el = img; el && el !== document.documentElement; el = el.parentElement) {
      const s = getComputedStyle(el);
      if (s.transform && s.transform !== 'none') {
        const m = new DOMMatrixReadOnly(s.transform);
        w *= Math.hypot(m.a, m.b);
        h *= Math.hypot(m.c, m.d);
      }
      if (s.scale && s.scale !== 'none') {
        const [sx, sy = sx] = s.scale.split(/\s+/).map(parseFloat);
        w *= sx;
        h *= sy;
      }
    }
    return { width: w, height: h };
  };
  const rows = [];
  for (const img of document.querySelectorAll('img.sgs-media-el[sizes]')) {
    const r = drawnBox(img);
    if (r.width < 2 || r.height < 2) continue;
    const nw = img.naturalWidth || +img.getAttribute('width') || 0;
    const nh = img.naturalHeight || +img.getAttribute('height') || 0;
    const shape = nh ? nw / nh : 0;
    const box = r.width / r.height;
    const crop = getComputedStyle(img).objectFit === 'cover' && shape > box ? shape / box : 1;
    const need = r.width * crop;
    const asked = said(img.getAttribute('sizes'));
    if (!asked) continue;
    const block = img.closest('[class*="wp-block-sgs-"]');
    const name = block ? [...block.classList].find((c) => c.startsWith('wp-block-sgs-')).replace('wp-block-', '') : '?';
    const file = (img.getAttribute('src') || '').split(/[?#]/)[0].split('/').pop().replace(/-\d+x\d+(?=\.\w+$)/, '');
    rows.push({ block: name, file, drawn: Math.round(r.width), need: Math.round(need), said: Math.round(asked), ratio: +(asked / need).toFixed(2) });
  }
  return rows;
}

function selftest() {
  const fails = [];
  const eq = (a, b, label) => { if (JSON.stringify(a) !== JSON.stringify(b)) fails.push(`${label}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  eq(sizesEntries('auto, (max-width:767.98px) min(1240px, calc(100vw - 40px)), 330px'), ['(max-width:767.98px) min(1240px, calc(100vw - 40px))', '330px'], 'nested commas stay in one entry, auto goes');
  eq(splitEntry('(max-width:767.98px) and (min-width:360px) min(840px, calc(66.67vw - 3px))'), ['(max-width:767.98px) and (min-width:360px)', 'min(840px, calc(66.67vw - 3px))'], 'a joined condition splits from its length');
  eq(splitEntry('calc(44vw - 17.6px)'), [null, 'calc(44vw - 17.6px)'], 'a bare length has no condition');
  eq([judge(2.3, 2, 0.85), judge(1.4, 2, 0.85), judge(0.7, 2, 0.85)], ['over', null, 'under'], 'judge classes');
  const c = compare({ a: 2.5, b: 3.4, d: 2.2 }, { a: 2.5, b: 3.0, e: 2.1 });
  eq(c, { fresh: ['d'], regressed: ['b'], fixed: ['e'] }, 'compare: new, worse by over 10%, and fixed');
  eq(compare({ a: 0.6 }, { a: 0.7 }).regressed, ['a'], 'an under finding that shrinks further regresses');
  eq(compare({ a: 2.6 }, { a: 2.5 }).regressed, [], 'a drift within 10% is not a regression');
  // Negative control: a compare that ignored the baseline would report every key as new.
  if (compare({ a: 2.5 }, { a: 2.5 }).fresh.length) fails.push('NEGATIVE CONTROL: a baselined finding was reported as new');
  console.log(fails.length ? `selftest FAILED:\n  ${fails.join('\n  ')}` : 'selftest ok (8 cases)');
  process.exit(fails.length ? 1 : 0);
}

async function main() {
  if (opt('selftest')) return selftest();
  const data = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const siteName = opt('site');
  const site = siteName ? data.sites?.[siteName] : null;
  if (siteName && !site) { console.error(`no site "${siteName}" in ${DATA}`); process.exit(2); }
  const base = String(site?.url || opt('url') || '').replace(/\/$/, '');
  if (!base) { console.error('give --site <name> or --url <origin>'); process.exit(2); }
  const pages = opt('pages') ? String(opt('pages')).split(',') : (site?.pages || ['/']);
  const { chromium } = await import('./computed-route/node_modules/playwright/index.mjs');
  const browser = await chromium.launch();
  const findings = {};
  const rows = [];
  try {
    for (const width of data.widths) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      for (const p of pages) {
        const res = await page.goto(base + p, { waitUntil: 'load', timeout: 90000 });
        if (!res || res.status() >= 400) { console.error(`${base + p} answered ${res ? res.status() : 'nothing'}`); process.exit(2); }
        for (const r of await page.evaluate(measurePage)) {
          const verdict = judge(r.ratio, data.overMax, data.underMin);
          if (!verdict) continue;
          const key = `${p}|${width}|${r.block}|${r.file}`;
          // Several copies of one photo on a page (a carousel's clones) share a key: the worst one stands for them.
          if (!(key in findings) || Math.abs(Math.log(r.ratio)) > Math.abs(Math.log(findings[key]))) findings[key] = r.ratio;
          rows.push({ key, verdict, ...r });
        }
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  for (const r of rows) console.log(`${r.verdict.padEnd(5)} ${String(r.ratio).padStart(5)}x  drawn ${r.drawn}px, needs ${r.need}px, asks ${r.said}px  ${r.key}`);
  if (opt('json')) fs.writeFileSync(String(opt('json')), JSON.stringify({ findings, rows }, null, 2));
  if (!siteName) { console.log(`${Object.keys(findings).length} findings (no baseline: ad hoc run)`); return; }
  data.baseline = data.baseline || {};
  if (opt('seed')) {
    if (data.baseline[siteName]) { console.error(`${siteName} already has a baseline; --seed only starts a new site's`); process.exit(2); }
    data.baseline[siteName] = findings;
    fs.writeFileSync(DATA, JSON.stringify(data, null, 2) + '\n');
    console.log(`seeded ${siteName} with ${Object.keys(findings).length} findings`);
    return;
  }
  const baseline = data.baseline[siteName] || {};
  const { fresh, regressed, fixed } = compare(findings, baseline);
  for (const k of fresh) console.log(`NEW        ${findings[k]}x  ${k}`);
  for (const k of regressed) console.log(`WORSE      ${baseline[k]}x -> ${findings[k]}x  ${k}`);
  for (const k of fixed) console.log(`FIXED      ${k} (was ${baseline[k]}x)`);
  if (opt('update-baseline')) {
    const next = {};
    for (const [k, was] of Object.entries(baseline)) {
      if (!(k in findings)) continue;
      next[k] = Math.abs(Math.log(findings[k])) < Math.abs(Math.log(was)) ? findings[k] : was;
    }
    data.baseline[siteName] = next;
    fs.writeFileSync(DATA, JSON.stringify(data, null, 2) + '\n');
    console.log(`baseline for ${siteName}: ${Object.keys(next).length} entries (${fixed.length} fixed dropped; new findings are never added)`);
  }
  const failed = opt('check') && (fresh.length || regressed.length);
  console.log(failed ? `FAIL: ${fresh.length} new, ${regressed.length} worse` : `ok: ${Object.keys(findings).length} findings, all in the baseline${fixed.length ? `; ${fixed.length} fixed (run --update-baseline)` : ''}`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
