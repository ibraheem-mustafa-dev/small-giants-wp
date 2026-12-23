#!/usr/bin/env node
// Can a shopper still buy? A real browser at phone size adds a real product with the page's own button, opens the
// basket (the line is there and its price is a price) and the checkout (fields drawn, one place-order button, no page
// error; a script error on an earlier page is a WARNING line). On the way it reads the add-to-basket, proceed-to-checkout
// and place-order buttons at rest and hovered: words under 4.5:1 against what is painted behind them (3:1 for large
// text) are BROKEN; a gradient or picture behind them is not judged, and the line says so. It NEVER places an order: nothing is submitted, and any request that would place one is aborted. Analytics
// hosts are blocked. The product, basket and checkout addresses are read from the site, never typed.
//   node scripts/check-shop.mjs --url https://site [--out <dir for failure pictures>] [--block <regex>]
//   node scripts/check-shop.mjs --selftest
// --block aborts matching requests, to prove the check can fail (--block 'add-item|add_to_cart|add-to-cart').
// Exit: 0 the shop works, or the site has no shop (NO SHOP line); 1 the shop is broken; 2 NOT CHECKED (the site could
// not be reached, or it offers no product that can be bought), which is never a pass.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDevtools } from './parity/lib/devtools.mjs';
import { bestContrast, collectWords, WORDS_SELECTOR } from './parity/lib/glyph-contrast.mjs';

const args = process.argv.slice(2);
const opt = (n, d = null) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1] ?? d; };

export const BROKEN = 1;
export const NOT_CHECKED = 2;
const DEADLINE_MS = 58000;
const PHONE = { width: 390, height: 844 };
const ANALYTICS = /google-analytics|analytics\.google|googletagmanager|googlesyndication|doubleclick|googleadservices|facebook\.(com|net)|clarity\.ms|hotjar|tiktok|pinterest|bing\.com|stats\.wp\.com|pixel\.wp\.com/i;
const BASKET_LINE = '.wc-block-cart-items__row, .woocommerce-cart-form__cart-item, tr.cart_item';
const PRICE = '.wc-block-components-product-price__value, .wc-block-components-formatted-money-amount, .woocommerce-Price-amount';
const PLACE_ORDER = '.wc-block-components-checkout-place-order-button, #place_order';
const ADD_BUTTON = '.buybox__add-to-cart, .single_add_to_cart_button, button[name="add-to-cart"], .wc-block-components-product-add-to-cart-button';
const PROCEED_BUTTON = '.wc-block-cart__submit-button, .checkout-button';
const BUYABLE_TYPES = ['simple', 'variable'];
const TEXT_MIN = 4.5;
const LARGE_TEXT_MIN = 3;

/** A request to another company's measurement service. */
export const isAnalytics = (url) => { try { return ANALYTICS.test(new URL(url).hostname); } catch { return false; } };

/** A request that would place an order: the Store API's checkout submit, or the classic checkout form. */
export function placesOrder(method, url) {
  if (method !== 'POST') return false;
  const u = decodeURIComponent(String(url));
  return /\/wc\/store(\/v\d+)?\/checkout(?![-\w])/.test(u) || /[?&]wc-ajax=checkout(?![-\w])/.test(u);
}

/** Text a shopper reads as an amount of money: digits with a currency mark or two decimals, and nothing broken. */
export function isPrice(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!t || /nan|undefined|null|\[object/i.test(t) || !/\d/.test(t)) return false;
  return /^-?\s?([^\d\s.,-]{1,4}\s?\d[\d.,\s']*|\d[\d.,\s']*\s?[^\d\s.,-]{1,4}|\d[\d\s',.]*[.,]\d{2})$/.test(t);
}

/** The products to try, simplest first: in stock, purchasable, and bought with a button (no gift card, group or link). */
export function pickProducts(products, limit = 2) {
  return products
    .filter((p) => p.is_purchasable && p.is_in_stock && BUYABLE_TYPES.includes(p.type) && p.permalink)
    .sort((a, b) => BUYABLE_TYPES.indexOf(a.type) - BUYABLE_TYPES.indexOf(b.type))
    .slice(0, limit);
}

/** What the product list request says about the site. */
export function shopVerdict(status, body) {
  if (status === 404) return 'no-shop';
  if (status >= 500) return 'broken';
  return status === 200 && Array.isArray(body) ? 'shop' : 'unchecked';
}

/** 'cart' or 'checkout' when a page's rendered content holds that WooCommerce part, else null. */
export function pageKind(html) {
  if (/wp-block-woocommerce-checkout(?![-\w])|class="[^"]*\bwoocommerce-checkout\b|name="woocommerce_checkout_place_order"/.test(html)) return 'checkout';
  if (/wp-block-woocommerce-cart(?![-\w])|\bwoocommerce-cart-form\b|\bwc-empty-cart-message\b/.test(html)) return 'cart';
  return null;
}

/** One button's words in one state (collectWords): the faults, and what could not be judged. */
export function judgeWords(name, state, words) {
  const faults = [];
  const unjudged = words.length ? [] : [`${name} ${state} (no words to read)`];
  const told = new Set(); // one fault for each pair of colours, whatever number of parts wear it
  for (const w of words) {
    const best = w.colour && w.ground ? bestContrast({ colours: [w.colour], ground: w.ground }) : null;
    const min = w.large ? LARGE_TEXT_MIN : TEXT_MIN;
    if (!best) unjudged.push(`${name} ${state} (gradient or picture behind or in the words)`);
    else if (best.ratio < min && !told.has(w.colour + w.ground) && told.add(w.colour + w.ground)) faults.push(`the ${name} button ${state === 'hover' ? 'with the pointer on it' : 'at rest'} reads ${w.colour} on ${w.ground}, ${best.ratio}:1, under ${min}:1 ("${w.words}")`);
  }
  return { faults, unjudged: [...new Set(unjudged)] };
}

/** A button's words at rest and with :hover forced on it (never clicked). `picture` shows the first fault found. */
export async function readButton(page, name, button) {
  const out = { faults: [], unjudged: [], picture: null };
  const until = Date.now() + 4000; // a checkout disables its button while it totals
  while ((await button.isDisabled().catch(() => false)) && Date.now() < until) await page.waitForTimeout(200);
  if (await button.isDisabled().catch(() => false)) { out.unjudged.push(`${name} (disabled)`); return out; }
  const still = await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
  const read = async (state) => {
    const seen = judgeWords(name, state, await collectWords(page, button));
    out.faults.push(...seen.faults);
    out.unjudged.push(...seen.unjudged);
    if (seen.faults.length && !out.picture) {
      await button.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
      out.picture = await page.screenshot({ timeout: 10000 }).catch(() => null);
    }
  };
  let cdp = null;
  try {
    await page.mouse.move(0, 0);
    await read('rest');
    cdp = await openDevtools(page);
    // SGS hover rules stand down while the last pointer was a finger.
    await page.evaluate(() => document.documentElement.classList.remove('sgs-touch-input'));
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: WORDS_SELECTOR });
    await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
    await read('hover');
    await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
  } finally {
    await cdp?.detach().catch(() => {});
    await still.evaluate((n) => n.remove()).catch(() => {});
  }
  return out;
}

/** The button reading itself, in a real browser, on drawn buttons. */
async function contrastCases(eq) {
  const { chromium } = await import('./computed-route/node_modules/playwright/index.mjs');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const sweep = 'position:relative;isolation:isolate';
    const fill = 'content:"";position:absolute;inset:0;background:#222;z-index:-1;transform-origin:left';
    await page.setContent(`<style>button{border:0;padding:12px 24px;font-size:16px;background:#f5c518}
      #cream{color:#fdf6e3} #dark{color:#1e1e1e}
      #sweep,#unswept{${sweep};color:#fff} #sweep::before{${fill};transform:scaleX(1)} #unswept::before{${fill};transform:scaleX(0)}
      #hover{background:#333;color:#fff} #hover:hover{background:#fdf6e3}
      #gradient{background:linear-gradient(#000,#fff);color:#fff}
      #large{background:#888;color:#fff;font-size:24px} #small{background:#888;color:#fff}
      #mixed{background:color-mix(in oklab, #f5c518 90%, #fff);color:#fdf6e3}</style>
      <button id="cream">Pay</button><button id="dark">Pay</button><button id="sweep">Pay</button><button id="unswept">Pay</button>
      <button id="hover"><span>Checkout securely</span></button><button id="gradient">Pay</button>
      <button id="large">Pay</button><button id="small">Pay</button><button id="mixed">Pay</button>`);
    const seen = async (id) => {
      const r = await readButton(page, 'place-order', page.locator('#' + id));
      return { faults: r.faults.map((f) => (/at rest/.test(f) ? 'rest' : 'hover')), judged: !r.unjudged.length };
    };
    const fine = { faults: [], judged: true };
    const both = { faults: ['rest', 'hover'], judged: true };
    eq('cream on yellow fails', await seen('cream'), both);
    eq('dark on yellow passes', await seen('dark'), fine);
    eq('white over a dark sweep passes', await seen('sweep'), fine);
    eq('white over a sweep not yet drawn fails', await seen('unswept'), both);
    eq('white on cream on hover fails', await seen('hover'), { faults: ['hover'], judged: true });
    eq('a gradient is not judged', await seen('gradient'), { faults: [], judged: false });
    eq('large text needs only 3:1', await seen('large'), fine);
    eq('small text in the same colours fails', await seen('small'), both);
    eq('a mixed ground colour is read', await seen('mixed'), both);
  } finally {
    await browser.close();
  }
}

async function selftest() {
  const cases = [];
  const eq = (name, got, want) => cases.push([name, JSON.stringify(got) === JSON.stringify(want), got, want]);
  eq('pound price', isPrice('£12.50'), true);
  eq('euro after the number', isPrice('12,50 €'), true);
  eq('thousands', isPrice('£1,234.50'), true);
  eq('no symbol, two decimals', isPrice('12.50'), true);
  eq('NaN is not a price', isPrice('£NaN'), false);
  eq('empty is not a price', isPrice(''), false);
  eq('a word is not a price', isPrice('Free samples'), false);
  eq('a symbol alone is not a price', isPrice('£'), false);
  eq('store checkout POST places an order', placesOrder('POST', 'https://a/wp-json/wc/store/v1/checkout?_locale=user'), true);
  eq('rest_route form too', placesOrder('POST', 'https://a/?rest_route=%2Fwc%2Fstore%2Fv1%2Fcheckout'), true);
  eq('classic checkout submit', placesOrder('POST', 'https://a/?wc-ajax=checkout'), true);
  eq('reading checkout is allowed', placesOrder('GET', 'https://a/wp-json/wc/store/v1/checkout'), false);
  eq('adding to the basket is allowed', placesOrder('POST', 'https://a/wp-json/wc/store/v1/cart/add-item'), false);
  eq('order review refresh is allowed', placesOrder('POST', 'https://a/?wc-ajax=checkout_refresh'), false);
  eq('analytics host', isAnalytics('https://www.googletagmanager.com/gtm.js'), true);
  eq('own host is not analytics', isAnalytics('https://shop.test/wp-content/analytics.js'), false);
  const p = (type, extra = {}) => ({ type, is_purchasable: true, is_in_stock: true, permalink: 'x/' + type, ...extra });
  eq('simple before variable, no gift card or group', pickProducts([p('sgs_gift_card'), p('variable'), p('grouped'), p('simple')]).map((x) => x.type), ['simple', 'variable']);
  eq('out of stock is left out', pickProducts([p('simple', { is_in_stock: false })]), []);
  eq('404 is no shop', shopVerdict(404, null), 'no-shop');
  eq('500 is broken', shopVerdict(500, null), 'broken');
  eq('403 is not checked', shopVerdict(403, null), 'unchecked');
  eq('a list is a shop', shopVerdict(200, []), 'shop');
  eq('cart page', pageKind('<div class="wp-block-woocommerce-cart alignwide">'), 'cart');
  eq('checkout page', pageKind('<div class="wp-block-woocommerce-checkout">'), 'checkout');
  eq('mini-cart is not the cart page', pageKind('<div class="wp-block-woocommerce-cart-link">'), null);
  await contrastCases(eq);
  let bad = 0;
  for (const [n, ok, got, want] of cases) { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : `  got ${JSON.stringify(got)} want ${JSON.stringify(want)}`}`); }
  console.log(`${cases.length - bad}/${cases.length} self-test cases pass`);
  return bad ? 1 : 0;
}

class Outcome extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

async function getJson(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'sgs-shop-check' } });
    const body = res.ok ? await res.json().catch(() => null) : null;
    return { status: res.status, body, url: res.url };
  } catch (e) {
    throw new Outcome(NOT_CHECKED, `${url} could not be reached (${e.cause?.code || e.message})`);
  }
}

/** The basket and checkout page addresses, from the site's own published pages. */
async function shopPages(site) {
  const found = {};
  const { body } = await getJson(`${site}/wp-json/wp/v2/pages?per_page=100&_fields=link,content`).catch(() => ({ body: null }));
  for (const page of Array.isArray(body) ? body : []) {
    const kind = pageKind(page.content?.rendered || '');
    if (kind && !found[kind]) found[kind] = page.link;
  }
  return found;
}

/** A page's own link to the basket or checkout, proved by the body class WooCommerce gives the page it opens. */
async function followOwnLink(page, kind, go) {
  const links = await page.evaluate(() => [...new Set([...document.querySelectorAll('a[href]')]
    .filter((a) => a.origin === location.origin && /cart|basket|bag|checkout/i.test(a.pathname)).map((a) => a.href.split('#')[0]))]);
  for (const href of links.slice(0, 4)) {
    await go(href);
    if (await page.evaluate((c) => document.body.classList.contains(c), `woocommerce-${kind}`)) return href;
  }
  return null;
}

/** Click the product page's own add button, choosing a first option where the page preselects none. */
async function addFromPage(page, beforeClick) {
  const button = page.locator(ADD_BUTTON).filter({ visible: true }).first();
  const byName = page.getByRole('button', { name: /add to (basket|cart|bag)/i }).filter({ visible: true }).first();
  const add = (await button.waitFor({ timeout: 8000 }).then(() => true, () => false)) ? button : byName;
  if (!(await add.count())) throw new Outcome(BROKEN, 'the product page draws no add-to-basket button');
  if (await add.isDisabled()) {
    for (const select of await page.locator('form.cart select').all()) await select.selectOption({ index: 1 }).catch(() => {});
    for (const group of await page.locator('form.cart [role="radiogroup"], form.cart fieldset').all()) {
      await group.locator('label, [role="radio"]').first().click({ timeout: 2000 }).catch(() => {});
    }
  }
  await beforeClick(add);
  await add.click({ timeout: 8000 }).catch((e) => { throw new Outcome(BROKEN, `the add-to-basket button cannot be clicked (${e.message.split('\n')[0]})`); });
}

/** The basket's item count as the site holds it for this browser. */
const basketCount = (page, site) => page.evaluate(async (url) => {
  const res = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
  return res.ok ? (await res.json()).items_count : 0;
}, `${site}/wp-json/wc/store/v1/cart`).catch(() => 0); // the page may be mid-navigation after the click

async function walk(context, site, product, pages, step, state) {
  const page = await context.newPage();
  const errors = [];
  const faults = [];
  const unjudged = [];
  let picture = null;
  // Gathered and reported together at the end, so one unreadable button does not hide the next.
  const readable = async (name, button) => {
    const seen = await readButton(page, name, button)
      .catch((e) => ({ faults: [], unjudged: [`${name} (could not be read: ${e.message.split('\n')[0]})`], picture: null }));
    faults.push(...seen.faults);
    unjudged.push(...seen.unjudged);
    picture ||= seen.picture;
    if (faults.length) state.broken = Object.assign(new Outcome(BROKEN, `${product.permalink} | button contrast: ${faults.join('; ')}`), { shot: picture });
  };
  const origin = new URL(site).origin;
  page.on('pageerror', (e) => {
    const stack = String(e.stack || '');
    // An error thrown wholly inside another company's script (a payment or captcha frame's loader) is not this site's.
    if (/https?:\/\//.test(stack) && !stack.includes(origin)) return;
    errors.push({ step: step.name, text: e.message.split('\n')[0].slice(0, 160) });
  });
  const said = (list) => [...new Set(list.map((x) => `${x.text} (${x.step})`))].join('; ');
  const go = async (url) => {
    const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 })
      .catch((e) => { throw new Outcome(NOT_CHECKED, `${url} did not load (${e.message.split('\n')[0]})`); });
    if (res && res.status() >= 500) throw new Outcome(BROKEN, `${url} answers ${res.status()}`);
    await page.waitForLoadState('load', { timeout: 10000 }).catch(() => {});
  };
  try {
    step.name = 'product page';
    await go(product.permalink);
    step.name = 'add to basket';
    await addFromPage(page, (button) => readable('add-to-basket', button));
    const until = Date.now() + 12000;
    let count = 0;
    while (!count && Date.now() < until) { count = await basketCount(page, site); if (!count) await page.waitForTimeout(400); }
    if (!count) throw new Outcome(BROKEN, 'the button was clicked and the basket stayed empty');

    step.name = 'basket';
    await page.waitForTimeout(500);
    if (pages.cart) await go(pages.cart);
    else if (!(await followOwnLink(page, 'cart', go))) throw new Outcome(BROKEN, 'no page of this site opens the basket');
    const line = page.locator(BASKET_LINE).filter({ visible: true }).first();
    await line.waitFor({ timeout: 12000 }).catch(() => { throw new Outcome(BROKEN, 'the basket page shows no line'); });
    const price = line.locator(PRICE).filter({ visible: true }).first();
    const priceText = await price.innerText({ timeout: 8000 }).catch(() => '');
    if (!isPrice(priceText)) throw new Outcome(BROKEN, `the basket line's price is not a price: "${priceText}"`);
    const proceed = page.locator(PROCEED_BUTTON).filter({ visible: true }).first();
    if (await proceed.waitFor({ timeout: 5000 }).then(() => true, () => false)) await readable('proceed-to-checkout', proceed);
    else unjudged.push('proceed-to-checkout (no such button found)');

    step.name = 'checkout';
    if (pages.checkout) await go(pages.checkout);
    else if (!(await followOwnLink(page, 'checkout', go))) throw new Outcome(BROKEN, 'no page of this site opens the checkout');
    const buttons = page.locator(PLACE_ORDER).filter({ visible: true });
    await buttons.first().waitFor({ timeout: 15000 }).catch(() => { throw new Outcome(BROKEN, 'the checkout draws no place-order button'); });
    await page.waitForTimeout(1000); // late errors of the checkout's own scripts
    const placeOrder = await buttons.count();
    const fields = await page.locator('form input:not([type="hidden"]), form select, form textarea').filter({ visible: true }).count();
    if (placeOrder !== 1) throw new Outcome(BROKEN, `the checkout draws ${placeOrder} place-order buttons, not one`);
    if (fields < 3) throw new Outcome(BROKEN, `the checkout draws ${fields} fields`);
    const atCheckout = errors.filter((x) => x.step === 'checkout');
    if (atCheckout.length) throw new Outcome(BROKEN, `page error: ${said(atCheckout)}`);
    await readable('place-order', buttons.first());
    if (faults.length) {
      step.name = 'button contrast';
      throw new Outcome(BROKEN, faults.join('; '));
    }
    return { price: priceText.trim(), fields, warnings: errors.length ? said(errors) : '', unjudged };
  } catch (e) {
    const failure = e instanceof Outcome ? e : new Outcome(BROKEN, `${e.message.split('\n')[0]}`);
    failure.message = `${step.name}: ${failure.message}${errors.length && !failure.message.includes('page error') ? ` | page error: ${said(errors.slice(0, 1))}` : ''}`;
    if (faults.length && step.name !== 'button contrast') failure.message += ` | button contrast: ${faults.join('; ')}`;
    if (unjudged.length) failure.message += ` | contrast not judged: ${unjudged.join(', ')}`;
    failure.shot = step.name === 'button contrast' ? picture : null;
    failure.page = page;
    failure.step = step.name;
    throw failure;
  }
}

/** Steps whose failure may be one product's own (a required note, say), so a second product is tried. */
const PRODUCT_STEPS = ['product page', 'add to basket'];

async function check(site, outDir, block, state) {
  const list = await getJson(`${site}/wp-json/wc/store/v1/products?per_page=40&stock_status=instock`);
  const verdict = shopVerdict(list.status, list.body);
  if (verdict === 'no-shop') { console.log('[shop-check] NO SHOP: the site has no WooCommerce Store API (404)'); return 0; }
  if (verdict === 'broken') throw new Outcome(BROKEN, `the shop's product list answers ${list.status}`);
  if (verdict === 'unchecked') throw new Outcome(NOT_CHECKED, `the shop's product list answers ${list.status}`);
  const products = pickProducts(list.body);
  if (!products.length) throw new Outcome(NOT_CHECKED, 'no product is in stock and bought with a button');
  const pages = await shopPages(site);

  const { chromium } = await import('./computed-route/node_modules/playwright/index.mjs');
  const browser = await chromium.launch();
  try {
    let failure;
    for (const product of products) {
      const context = await browser.newContext({ viewport: PHONE, isMobile: true, hasTouch: true });
      await context.route('**/*', (route) => {
        const req = route.request();
        if (isAnalytics(req.url()) || placesOrder(req.method(), req.url()) || (block && block.test(req.url()))) return route.abort();
        return route.fallback();
      });
      try {
        const seen = await walk(context, site, product, pages, { name: 'start' }, state);
        if (seen.warnings) console.log(`[shop-check] WARNING: page error before the checkout: ${seen.warnings}`);
        console.log(`[shop-check] PASS: ${product.permalink} added, basket line priced ${seen.price}, checkout draws ${seen.fields} fields and one place-order button (nothing submitted)${seen.unjudged.length ? `; contrast not judged: ${seen.unjudged.join(', ')}` : ''}`);
        return 0;
      } catch (e) {
        failure = e;
        failure.message = `${product.permalink} | ${e.message}`;
        if (e.page) {
          fs.mkdirSync(outDir, { recursive: true });
          failure.picture = path.join(outDir, `shop-check-${new URL(site).host.replace(/[^\w.-]/g, '_')}-${Date.now()}.png`);
          if (e.shot) fs.writeFileSync(failure.picture, e.shot);
          else await e.page.screenshot({ path: failure.picture, fullPage: false, timeout: 10000 }).catch(() => { failure.picture = null; });
        }
        if (e.code !== BROKEN) throw failure;
        state.broken = failure;
        if (!PRODUCT_STEPS.includes(e.step)) throw failure;
        console.log(`[shop-check] WARNING: ${failure.message}`);
      } finally {
        await context.close().catch(() => {});
      }
    }
    throw failure;
  } finally {
    await browser.close();
  }
}

async function main() {
  if (args.includes('--selftest')) return selftest();
  const site = String(opt('url', '')).replace(/\/+$/, '');
  if (!site) { console.log('[shop-check] NOT CHECKED: --url is needed'); return NOT_CHECKED; }
  const outDir = opt('out', path.join(os.tmpdir(), 'sgs-shop-check'));
  const block = opt('block') ? new RegExp(opt('block')) : null;
  const began = Date.now();
  let timer;
  const state = {};
  const deadline = new Promise((_, reject) => { timer = setTimeout(() => reject(new Outcome(NOT_CHECKED, `did not finish within ${DEADLINE_MS / 1000} s`)), DEADLINE_MS); });
  try {
    return await Promise.race([check(site, outDir, block, state), deadline]);
  } catch (thrown) {
    // Running out of time after a product has already failed leaves that failure standing.
    const e = thrown.code === NOT_CHECKED && state.broken ? state.broken : thrown;
    const code = e.code === NOT_CHECKED ? NOT_CHECKED : BROKEN;
    if (e.shot && !e.picture) {
      fs.mkdirSync(outDir, { recursive: true });
      e.picture = path.join(outDir, `shop-check-${new URL(site).host.replace(/[^\w.-]/g, '_')}-${Date.now()}.png`);
      fs.writeFileSync(e.picture, e.shot);
    }
    console.log(`[shop-check] ${code === BROKEN ? 'FAIL' : 'NOT CHECKED'}: ${e.message}${e.picture ? `\n[shop-check] picture: ${e.picture}` : ''}`);
    return code;
  } finally {
    clearTimeout(timer);
    console.log(`[shop-check] ${((Date.now() - began) / 1000).toFixed(1)} s`);
  }
}

main().then((code) => process.exit(code), (e) => { console.error(e); process.exit(NOT_CHECKED); });
