#!/usr/bin/env node
/**
 * measure.js — the COMPUTED-VALUE reader for the Spec 33 draft global-styles extractor.
 *
 * THE IRON LAW (Spec 33 FR-33-1/33-3): the value the extractor ships is always the COMPUTED
 * value on a really-rendered node — never a raw source declaration. This script is the ONLY place
 * that value is read. It renders the draft in a headless browser (reusing the parity harness's
 * launch + file://-URL convention) and reads getComputedStyle on the representative nodes the
 * Python layer needs, then emits a structured `computed-facts.json` on stdout.
 *
 * It does NOT classify or emit theme tokens — that is the Python layer's job (roles.py/extract.py).
 * It only MEASURES, so the "computed wins" reconciliation has ground truth to reconcile against.
 *
 * Usage:  node measure.js --draft <url|path> [--out <file>]
 *         (prints JSON to stdout; --out also writes it to a file)
 *
 * Run via PowerShell on Windows (the Git-Bash nvm shim is broken — STOP-16).
 */
'use strict';

const { chromium } = require('playwright');
const fs = require('fs');
const { GENERATED_CLASS_RE, openDraft, parseArgs, readHover, readStates, openStateSession,
  measureComponents } = require('./measure-node');

// The resting properties a button reading records: CAPTURE_SRC's BOX list (passed into the page, which cannot share
// Node scope) and the component probe's.
const BUTTON_REST_PROPS = ['backgroundColor', 'backgroundImage', 'color', 'borderTopColor',
  'borderTopWidth', 'borderTopStyle', 'borderTopLeftRadius', 'paddingTop', 'paddingRight',
  'paddingBottom', 'paddingLeft', 'fontFamily', 'fontSize', 'fontWeight', 'minHeight',
  'letterSpacing', 'textTransform', 'boxShadow', 'transform',
  'transitionProperty', 'transitionDuration', 'transitionTimingFunction', 'transitionDelay'];
const { FONT_USAGE_SRC } = require('./font-usage');
const { LAYOUT_CENSUS_SRC } = require('./layout-census');

const LAYOUT_CENSUS_VIEWPORTS = [1440, 1920];

// ── The in-page capture function (serialised into the browser context) ──────────────────────────
// Reads getComputedStyle on the representative nodes + enough structural signal for the Python
// layer to pick the MAIN-CONTENT-FLOW representative <p> (FR-33-3) and the widest content-
// containing ancestor for the background (FR-33-6). Returns raw computed values only.
const CAPTURE_SRC = function (generatedClassSrc, boxProps) {
  const GENERATED = new RegExp(generatedClassSrc);
  const meaningful = (cls) => (cls ? cls.split(/\s+/) : []).filter((t) => !GENERATED.test(t));
  const TYPO = ['fontFamily', 'fontSize', 'lineHeight', 'fontWeight', 'fontStyle',
    'letterSpacing', 'color', 'textTransform'];
  const BOX = boxProps;

  const pick = (el, props) => {
    const cs = getComputedStyle(el);
    const o = {};
    for (const p of props) o[p] = cs[p];
    return o;
  };
  // A stable-ish structural path (tag + nth-of-type chain, capped) so Python can dedupe/identify.
  const nodePath = (el) => {
    const parts = [];
    let n = el;
    while (n && n.nodeType === 1 && parts.length < 6) {
      let i = 1, s = n.previousElementSibling;
      while (s) { if (s.tagName === n.tagName) i++; s = s.previousElementSibling; }
      parts.unshift(n.tagName.toLowerCase() + (i > 1 ? ':nth-of-type(' + i + ')' : ''));
      n = n.parentElement;
    }
    return parts.join('>');
  };
  // FR-33-3 chrome exclusion: a genuine site-level <header>/<footer>/<nav> landmark carries chrome
  // typography (top nav links, footer copyright) that must NOT drive the client's content type
  // scale. But a landmark NESTED inside the main content flow (Astra/UAGB wrap a post/section
  // title+description pair in <header> for semantic correctness — an entry-header, a card header)
  // is CONTENT, not site chrome, and must NOT be excluded.
  //
  // Substring class matching (the old `[class*="header"]` etc.) was REMOVED: it matches any class
  // token containing the substring anywhere in the DOM, including unrelated builder/feature-flag
  // marker classes that land on <body> itself (e.g. Astra's "ast-hfb-header" Header-Footer-Builder
  // flag) — which made `body.closest('[class*="header"]')` match TRUE, and since body is an ancestor
  // of every element on the page, the entire DOM (every paragraph, heading, and section, down to
  // `html>body` itself) was misclassified as chrome. Proven on the wholesale-food client's original: 100% of captured
  // facts carried `inChrome: true`. Tag-based landmark detection + the main/article/section nesting
  // exception is universal and draft-agnostic — it does not depend on any theme/builder class name.
  const inChrome = (el) => {
    const landmark = el.closest('header, footer, nav');
    if (!landmark) return false;
    return !landmark.closest('main, article, section');
  };
  const rect = (el) => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
  // A closed overlay: a fixed-position panel moved wholly outside the window (an off-canvas menu or basket drawer, a
  // modal slid away). The visitor never sees it until it opens, so nothing inside it stands for the page's look.
  // Drafts that mount their header as a component draw such drawers (the page is served, so mounts render).
  const overlayClosed = new Map();
  const inClosedOverlay = (el) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      if (overlayClosed.has(n)) { if (overlayClosed.get(n)) return true; continue; }
      let closed = false;
      if (getComputedStyle(n).position === 'fixed') {
        const r = n.getBoundingClientRect();
        closed = r.right <= 0 || r.left >= innerWidth || r.bottom <= 0 || r.top >= innerHeight;
      }
      overlayClosed.set(n, closed);
      if (closed) return true;
    }
    return false;
  };
  const visible = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && !inClosedOverlay(el);
  };

  const root = { fontSize: getComputedStyle(document.documentElement).fontSize };
  const body = pick(document.body, TYPO.concat(['backgroundColor', 'backgroundImage']));

  // Candidate main-content paragraphs — Python picks the representative one (largest, not in chrome).
  const paragraphs = [];
  document.querySelectorAll('p').forEach((el) => {
    if (!visible(el)) return;
    const txt = (el.textContent || '').trim();
    if (txt.length < 8) return;                       // skip tiny/label paragraphs
    paragraphs.push({
      path: nodePath(el), inChrome: inChrome(el), area: rect(el).w * rect(el).h,
      textLen: txt.length, textSample: txt.slice(0, 60), ...pick(el, TYPO),
    });
  });

  // The letter spacing the draft STATES for an element (its own style, else the last rule that matches it), only when it
  // is relative to the text: a computed value is always px, which holds at one font size alone.
  const statedTracking = (el) => {
    let v = el.style.letterSpacing;
    if (!v) {
      for (const sheet of document.styleSheets) {
        let rules;
        try { rules = sheet.cssRules; } catch (e) { continue; }
        for (const r of rules) {
          if (r.style && r.style.letterSpacing && el.matches(r.selectorText)) v = r.style.letterSpacing;
        }
      }
    }
    return /^-?[\d.]+em$/.test(v) ? v : '';
  };

  // First rendered instance of each heading level (base heading typography).
  const headings = {};
  ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].forEach((tag) => {
    const el = Array.from(document.querySelectorAll(tag)).find(visible);
    if (el) headings[tag] = { path: nodePath(el), inChrome: inChrome(el), statedLetterSpacing: statedTracking(el), ...pick(el, TYPO) };
  });

  // Links (base link colour) — first non-chrome visible anchor with text.
  const links = [];
  document.querySelectorAll('a').forEach((el) => {
    if (!visible(el) || inChrome(el)) return;
    const txt = (el.textContent || '').trim();
    if (!txt) return;
    links.push({ path: nodePath(el), color: getComputedStyle(el).color, textDecorationLine: getComputedStyle(el).textDecorationLine });
  });

  // Button presets: rest + :hover computed per distinct variant. Hovering is done in Node
  // (page.hover) — here we only record the classes + rest computed; hover is merged in Node.
  //
  // FR-33-4: a preset MUST measure the element that actually PAINTS the button — the <a>/<button>
  // (or input[type=submit]/[role=button]) — NEVER an ancestor wrapper. The old selector
  // `a, button, .btn, [class*="button"]` matched builder WRAPPER DIVS (UAGB emits
  // `div.wp-block-uagb-buttons-child.wp-block-button` around the real `<a.wp-block-button__link>`),
  // and the `[class*="button"]` substring test let them through. The wrapper is transparent and
  // border-less, so the derived preset was junk (border-width 0px / radius 0px / transparent bg)
  // while the real <a> painted #fff / #0a7ea8 / 3px / 30px radius. Same wrapper-vs-real-element trap
  // that produces false positives in computed-parity runs.
  //
  // The VARIANT class, however, legitimately lives on a wrapper in builder markup (UAGB puts
  // `.outline` on the child wrapper) while SGS drafts put it on the element itself
  // (`.sgs-button--ghost`). So: MEASURE the painting element, but record the nearest ancestors'
  // classes as variant CONTEXT for the Python slot matcher (own classes take precedence there).
  const paintsButton = (el) => {
    const tag = el.tagName;
    if (tag === 'BUTTON') return true;
    if (tag === 'A') return true;
    if (tag === 'INPUT') return ['submit', 'button', 'reset']
      .indexOf((el.getAttribute('type') || '').toLowerCase()) !== -1;
    return (el.getAttribute('role') || '').toLowerCase() === 'button';
  };
  // Claude-Design-style drafts are CLASSLESS with inline styles, so a button with no class and no
  // classed ancestor is still a button. A <button>/input/[role=button] always is; an <a> only when it
  // PAINTS as one (non-transparent background, or a visible border with >=8px padding on both axes),
  // so plain text links are never captured. Such buttons dedupe on a computed-style signature.
  const alphaOf = (c) => {
    if (c === 'transparent') return 0;
    const m = /^rgba?\(([^)]*)\)$/.exec(c || '');
    const parts = m ? m[1].split(',') : [];
    return parts.length === 4 ? parseFloat(parts[3]) : 1;
  };
  const anchorPaintsButton = (cs) => {
    if (alphaOf(cs.backgroundColor) > 0) return true;
    const borderVisible = parseFloat(cs.borderTopWidth) >= 1 && alphaOf(cs.borderTopColor) > 0;
    return borderVisible && parseFloat(cs.paddingTop) >= 8 && parseFloat(cs.paddingBottom) >= 8
      && parseFloat(cs.paddingLeft) >= 8 && parseFloat(cs.paddingRight) >= 8;
  };
  // A control that holds a state (aria-pressed / aria-checked / aria-selected / aria-expanded, or a
  // radio, tab, switch, checkbox or option role) is a choice or disclosure, not a call to action: its
  // paint is a selected or unselected look, never the site's button style. Recorded so the Python slot
  // inference can leave it out, and keyed apart so a selected chip never merges with a CTA signature.
  const STATE_ATTRS = ['aria-pressed', 'aria-checked', 'aria-selected', 'aria-expanded'];
  const STATE_ROLES = ['radio', 'tab', 'switch', 'checkbox', 'option', 'menuitemradio', 'menuitemcheckbox'];
  const holdsState = (el) => STATE_ATTRS.some((a) => el.hasAttribute(a))
    || STATE_ROLES.indexOf((el.getAttribute('role') || '').toLowerCase()) !== -1;
  // A link that opens another site (a new tab, or an http(s) address on another origin) wears that
  // site's look (a Google reviews button in Google's blue), never the draft's own call-to-action style.
  const leavesSite = (el) => {
    if (el.tagName !== 'A') return false;
    if ((el.getAttribute('target') || '').toLowerCase() === '_blank') return true;
    const href = el.getAttribute('href') || '';
    if (!/^https?:/i.test(href)) return false;
    try { return new URL(href, location.href).origin !== location.origin; } catch (e) { return false; }
  };
  const SIG = ['backgroundColor', 'color', 'borderTopColor', 'borderTopWidth', 'borderTopLeftRadius',
    'textTransform', 'fontWeight'];
  // The padding a bare element of the same tag (and input type) computes to is the browser's own, not
  // the draft's: an instance padded like that says nothing about the button style. Each signature keeps
  // a census of its instances' AUTHORED paddings, so the preset takes the padding most instances use.
  const uaPadding = {};
  const PAD = ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'];
  const padOf = (cs) => PAD.map((k) => cs[k]).join(' ');
  const browserPadding = (el) => {
    const tagKey = el.tagName + ':' + (el.getAttribute('type') || '');
    if (!(tagKey in uaPadding)) {
      const bare = document.createElement(el.tagName);
      if (el.getAttribute('type')) bare.setAttribute('type', el.getAttribute('type'));
      document.body.appendChild(bare);
      uaPadding[tagKey] = padOf(getComputedStyle(bare));
      bare.remove();
    }
    return uaPadding[tagKey];
  };
  const buttons = [];
  const byKey = {};
  const keyOf = new Map();
  let btnIdx = 0;
  document.querySelectorAll('a, button, input, [role="button"]').forEach((el) => {
    if (!visible(el) || !paintsButton(el)) return;
    const own = meaningful((el.getAttribute('class') || '').trim());
    const cls = own.join(' ');
    const looksButton = /btn|button/i.test(cls) || el.tagName === 'BUTTON'
      || el.tagName === 'INPUT' || (el.getAttribute('role') || '').toLowerCase() === 'button';
    // Nearest-ancestor classes (capped) = variant context only; never measured.
    const anc = [];
    let p = el.parentElement, depth = 0;
    while (p && depth < 4) {
      anc.push.apply(anc, meaningful((p.getAttribute('class') || '').trim()));
      p = p.parentElement; depth++;
    }
    // No class of its own (a section class on a wrapper names the section, not the element): an <a>
    // counts when it paints as a button.
    const ownless = own.length === 0;
    if (ownless ? !(looksButton || anchorPaintsButton(getComputedStyle(el))) : !looksButton) return;
    // Dedupe on own + ancestor context, so two <a>s sharing a class but sitting under different
    // variant wrappers (the UAGB case) are captured separately rather than collapsing to the first.
    // Classless buttons have no class to key on, so they key on their painted-style signature.
    // An element with no class of its own keys on its painted-style signature even under a classed
    // section: a section class (`sgs-hero`) names the section, not the variant, so two differently
    // painted buttons in one hero stay two signatures.
    // A button in the site's header, footer or nav is keyed apart too: the signature's first instance decides its
    // `inChrome`, and a mounted header comes first in the page, so a header button sharing a call to action's paint
    // would otherwise carry the whole signature out as chrome.
    const stateControl = holdsState(el);
    const chrome = inChrome(el);
    const key = (ownless
      ? 'sig:' + SIG.map((k) => getComputedStyle(el)[k]).join('|')
      : own.slice().sort().join(' ') + '||' + anc.slice().sort().join(' ')) + (stateControl ? '|state' : '')
      + (chrome ? '|chrome' : '');
    keyOf.set(el, key);
    const pad = padOf(getComputedStyle(el));
    const authoredPad = pad !== browserPadding(el) ? pad : null;
    if (byKey[key]) {
      byKey[key].count++;
      if (authoredPad) byKey[key].paddings[authoredPad] = (byKey[key].paddings[authoredPad] || 0) + 1;
      return;
    }
    // Index the node so Node-side hover reads the SAME element (a compound class selector is
    // ambiguous across instances and silently resolved to the wrong node).
    el.setAttribute('data-sgs-btn-idx', String(btnIdx));
    byKey[key] = { classKey: key, classes: own, ancestorClasses: anc, idx: btnIdx,
      path: nodePath(el), rest: pick(el, BOX), count: 1, stateControl, external: leavesSite(el), inChrome: chrome,
      paddings: authoredPad ? { [authoredPad]: 1 } : {}, companions: {},
      textLen: (el.textContent || el.value || '').trim().length, w: rect(el).w, h: rect(el).h };
    buttons.push(byKey[key]);
    btnIdx++;
  });
  // Companions: how often a signature sits beside another captured signature in the same parent (an
  // action group such as a hero's pair of calls to action). The slot inference reads it to find the
  // secondary action that accompanies the primary one.
  keyOf.forEach((key, el) => {
    const parent = el.parentElement;
    if (!parent) return;
    Array.prototype.forEach.call(parent.children, (sib) => {
      const other = sib !== el ? keyOf.get(sib) : undefined;
      if (other && other !== key) byKey[key].companions[other] = (byKey[key].companions[other] || 0) + 1;
    });
  });

  // Custom properties declared on an element's inline style (a runtime accent such as
  // `style="--brand: #123456"`). The RESOLVED computed value is recorded, never the authored text.
  const customProps = [];
  const seenCP = new Set();
  document.querySelectorAll('[style*="--"]').forEach((el) => {
    const cs = getComputedStyle(el);
    for (let i = 0; i < el.style.length; i++) {
      const name = el.style[i];
      if (name.indexOf('--') !== 0) continue;
      const value = cs.getPropertyValue(name).trim();
      if (!value || seenCP.has(name + '=' + value)) continue;
      seenCP.add(name + '=' + value);
      customProps.push({ path: nodePath(el), name, value });
    }
  });
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  customProps.sort((a, b) => cmp(a.name, b.name) || cmp(a.value, b.value));
  customProps.length = Math.min(customProps.length, 200);

  // Section-level background candidates: block-level elements that CONTAIN the content flow.
  // Python (FR-33-6) picks the widest content-containing ancestor for the theme background.
  const sections = [];
  document.querySelectorAll('body, main, section, div').forEach((el) => {
    if (!visible(el)) return;
    const r = rect(el);
    if (r.w < 200 || r.h < 100) return;               // ignore small boxes
    const cs = getComputedStyle(el);
    const bg = cs.backgroundColor;
    const transparent = bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent';
    if (transparent && cs.backgroundImage === 'none') return;
    sections.push({
      path: nodePath(el), inChrome: inChrome(el), area: r.w * r.h, w: r.w,
      hasParagraph: !!el.querySelector('p'), hasHeading: !!el.querySelector('h1,h2,h3'),
      backgroundColor: bg, backgroundImage: cs.backgroundImage,
    });
  });

  // Structural preview-shell markers (FR-33-6 positive signal — never darkness alone).
  // Record each matched element's PATH (not just the selector) so the Python layer can exclude
  // the shell wrapper + its ancestors from the background candidates — the shell class can sit on
  // any wrapper div, not <body>, so a selector-only signal cannot locate it (FR-33-6 harness case).
  const previewShellMarkers = [];
  const seenShell = new Set();
  ['.viewport-switcher', '.device-frame', '.review-harness', '[data-preview-shell]',
    '[class*="device-frame"]', '[class*="viewport"]'].forEach((sel) => {
    document.querySelectorAll(sel).forEach((el) => {
      const path = nodePath(el);
      if (seenShell.has(path)) return;
      seenShell.add(path);
      previewShellMarkers.push({ selector: sel, path });
    });
  });

  return { root, body, paragraphs, headings, links, buttons, sections, previewShellMarkers, customProps };
};

async function main() {
  const args = parseArgs(process.argv);
  if (!args.draft) {
    process.stderr.write('Usage: node measure.js --draft <url|path> [--out <file>]\n');
    process.exit(2);
  }
  // A local draft is served over HTTP from its own folder, so the components it mounts are drawn (openDraft).
  const { url, served } = await openDraft(args.draft);
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ deviceScaleFactor: 1 })).newPage();
    await page.setViewportSize({ width: 1440, height: 900 });
    const { loadDraft } = await import('../../../../scripts/computed-route/lib/draft-boot.mjs');
    await loadDraft(page, () => page.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {}), { what: 'theme measure' });
    await page.waitForTimeout(400);

    const facts = await page.evaluate('(' + CAPTURE_SRC.toString() + ')(' + JSON.stringify(GENERATED_CLASS_RE.source) + ', ' + JSON.stringify(BUTTON_REST_PROPS) + ')');

    // FR-33-18 font census, read once every face the page needs has settled (see font-usage.js).
    await page.evaluate('document.fonts.ready.then(() => true)').catch(() => {});
    Object.assign(facts, await page.evaluate('(' + FONT_USAGE_SRC.toString() + ')()'));

    // Second pass: read each button's :hover computed by actually hovering the SAME node measured
    // at rest (addressed by its capture index, not an ambiguous class selector).
    for (const btn of facts.buttons) {
      try {
        btn.hover = await readHover(page, btn);
        // move the mouse away so the next hover starts clean
        await page.mouse.move(0, 0);
      } catch (e) {
        btn.hover = null;
      }
    }

    // Third pass: each button's hover and pressed looks with its transitions off (measure-node.js readStates), so
    // the pressed shadow and movement a draft declares (a `style-active` rule or an `:active` CSS rule) are read.
    // null when the state could not be forced; the Python layer logs that as a gap.
    let cdp = null;
    try { cdp = await openStateSession(page); } catch (e) { cdp = null; }
    for (const btn of facts.buttons) {
      try {
        btn.states = cdp ? await readStates(page, cdp, '[data-sgs-btn-idx="' + btn.idx + '"]') : null;
      } catch (e) {
        btn.states = null;
      }
    }

    // A draft's button component (`--components`, listed by the Python layer from the export's own files): each
    // named version is mounted on a page of its own, added to the draft's own server, and read whole.
    if (args.components && served) {
      const probes = JSON.parse(args.components);
      try {
        facts.componentButtons = await measureComponents(browser, served, probes, BUTTON_REST_PROPS);
      } catch (e) {
        facts.componentButtons = probes.map((p) => Object.assign({}, p.meta || {}, { component: p.component,
          attrs: p.attrs, painted: false, error: String(e && e.message || e).slice(0, 200) }));
      }
    }

    // FR-33-19 content-width census, last so the resize cannot disturb any reading above. 1440 is the
    // standard desktop viewport; 1920 is wide enough for a typical content cap to bind.
    facts.layoutCensus = [];
    for (const width of LAYOUT_CENSUS_VIEWPORTS) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(400);
      facts.layoutCensus.push(await page.evaluate('(' + LAYOUT_CENSUS_SRC.toString() + ')()'));
    }

    const json = JSON.stringify(facts, null, 2);
    if (args.out) fs.writeFileSync(args.out, json, 'utf8');
    process.stdout.write(json + '\n');
  } finally {
    await browser.close();
    if (served) await served.close();
  }
}

main().catch((e) => { process.stderr.write('measure.js error: ' + (e && e.stack || e) + '\n'); process.exit(1); });
