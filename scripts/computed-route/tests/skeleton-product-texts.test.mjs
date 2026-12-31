// Spec 48 FR-48-116: the product page's texts read at every catalogue product (lib/skeleton-product-texts.mjs). A draft that
// prints a spec from a method over the product's record shows one product's text in an inventory read; this reads the page again
// with each product chosen, in the opening state and in a tab's state, and sorts what differs. Tests marked MUST FAIL fail without it.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { productTextsOption, readProductTexts, recordProductTexts, stateSet } from '../lib/skeleton-product-texts.mjs';

// The runtime keeps an element it draws the same on the next render, so this page builds its elements once and sets their text.
const PAGE = `<!doctype html><html><body><div class="sc-host" data-sc-name="Root"><main id="surface"></main></div><script>
const host = document.querySelector('.sc-host');
const main = document.getElementById('surface');
const PRODUCTS = [ { id: 1, brand: 'Ray-Ban', eye: 58, sale: true }, { id: 2, brand: 'Gucci', eye: 52, sale: false }, { id: 3, brand: 'Oakley', eye: 55, sale: true } ];
const logic = { state: { curId: null, tab: 0 }, setState(p) { Object.assign(this.state, p); draw(); } };
host['__reactFiber$t'] = { stateNode: { logic, __name: 'Root' }, return: null };
const el = (tag, tpl, text) => { const e = document.createElement(tag); e.setAttribute('data-dc-tpl', tpl); e.textContent = text; return e; };
main.setAttribute('data-dc-tpl', '1');
const brand = el('h1', '2', ''), dims = el('p', '3', ''), stock = el('p', '4', 'In stock'), sale = el('p', '8', ''), panel = el('div', '5', '');
main.append(brand, dims, stock, panel);
let drawn = null;
function draw() {
  const cur = PRODUCTS.find((p) => p.id === logic.state.curId) || PRODUCTS[0];
  brand.textContent = cur.brand;
  dims.textContent = cur.eye + ' mm';
  cur.sale ? sale.isConnected || main.append(sale) : sale.remove();
  sale.textContent = 'Sale';
  if (drawn !== logic.state.tab) { panel.replaceChildren(logic.state.tab === 0 ? el('p', '6', 'Intro') : el('p', '7', '')); drawn = logic.state.tab; }
  if (logic.state.tab === 1) panel.firstChild.textContent = 'Frames by ' + cur.brand;
}
draw();
</script></body></html>`;

const PRODUCTS = [ { draftId: '1', brand: 'Ray-Ban' }, { draftId: '2', brand: 'Gucci' }, { draftId: '3', brand: 'Oakley' } ];

let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( async () => {
	await browser?.close();
} );

const recordsOf = ( page ) => page.evaluate( () => {
	const nth = ( e ) => [ ...document.querySelectorAll( `[data-dc-tpl="${ e.dataset.dcTpl }"]` ) ].indexOf( e );
	return [ ...document.querySelectorAll( '#surface, #surface [data-dc-tpl]' ) ].map( ( e ) => ( { key: `Root/${ e.dataset.dcTpl }#${ nth( e ) }`, words: e.childElementCount ? '' : e.textContent } ) );
} );

test( 'MUST FAIL: each product is chosen in the opening state and in a tab state; a text a field prints is bound, one no field prints is a meta, one at some products only is partial, the same everywhere is not a row', async () => {
	const page = await browser.newPage();
	await page.setContent( PAGE );
	const states = [ { component: 'Root', keys: { tab: 1 }, source: 'toggle', swap: true } ];
	const got = await readProductTexts( { page, stateKey: 'curId', products: PRODUCTS, states, read: () => recordsOf( page ) } );
	assert.deepEqual( [ got.component, got.ids ], [ 'Root', [ '1', '2', '3' ] ] );
	const row = ( key ) => got.rows.find( ( r ) => r.key === key );
	assert.deepEqual( [ row( 'Root/2#0' ).kind, row( 'Root/2#0' ).field ], [ 'bound', 'brand' ], 'the h1 is the brand' );
	assert.deepEqual( [ row( 'Root/3#0' ).kind, row( 'Root/3#0' ).meta, row( 'Root/3#0' ).values ], [ 'meta', '_sgs_pt_3_0', { 1: '58 mm', 2: '52 mm', 3: '55 mm' } ] );
	assert.deepEqual( [ row( 'Root/7#0' ).kind, row( 'Root/7#0' ).values ], [ 'meta', { 1: 'Frames by Ray-Ban', 2: 'Frames by Gucci', 3: 'Frames by Oakley' } ], 'the tab state is read at each product too' );
	assert.equal( row( 'Root/8#0' ).kind, 'partial', 'the Sale line is drawn at two products only' );
	assert.equal( row( 'Root/4#0' ), undefined, 'a text the same at every product is no row' );
	assert.deepEqual( await page.evaluate( () => [ document.querySelector( 'h1' ).textContent, document.querySelector( '[data-dc-tpl="6"]' )?.textContent ] ), [ 'Ray-Ban', 'Intro' ], 'the page is back in its opening state' );
	await page.close();
} );

test( 'further pages read side by side give what one page gives, each read with every key set before it', async () => {
	// A line drawn only when a panel is open, whose words follow the tab: one page reading in turn still has the tab set when it opens the panel.
	const html = PAGE.replace( 'draw();\n</script>', "const more = el('p', '9', ''); const before = draw; draw = () => { before(); if (!logic.state.open) return; more.textContent = 'Tab ' + logic.state.tab; main.append(more); };\ndraw();\n</script>" );
	assert.notEqual( html, PAGE, 'the fixture gained its panel line' );
	const states = [ { component: 'Root', keys: { tab: 1 }, source: 'toggle' }, { component: 'Root', keys: { open: 1 }, source: 'toggle' } ];
	const pages = [];
	const open = async () => {
		const page = await browser.newPage();
		await page.setContent( html );
		pages.push( page );
		return { page, read: () => recordsOf( page ) };
	};
	const one = await open();
	const alone = await readProductTexts( { ...one, stateKey: 'curId', products: PRODUCTS, states } );
	assert.equal( alone.rows.length > 0, true );
	const first = await open();
	// Further pages join only once the first page has opened the panel, so they never had the tab set themselves.
	const pool = { tryPage: async () => ( await delay( 100 ), await first.page.evaluate( () => document.querySelector( '.sc-host' )[ '__reactFiber$t' ].stateNode.logic.state.open ) ? () => {} : null ), done: () => {} };
	const side = await readProductTexts( { ...first, stateKey: 'curId', products: PRODUCTS, states, more: open, pool } );
	assert.equal( pages.length > 2, true, 'further pages are opened' );
	assert.equal( JSON.stringify( side ), JSON.stringify( alone ), 'the same rows in the same order' );
	await Promise.all( pages.map( ( p ) => p.close() ) );
} );

test( 'negative control: a page with no component holding the key, or a single product, reads nothing', async () => {
	const page = await browser.newPage();
	await page.setContent( PAGE );
	assert.equal( await readProductTexts( { page, stateKey: 'nothing', products: PRODUCTS, states: [], read: () => recordsOf( page ) } ), null );
	assert.equal( await readProductTexts( { page, stateKey: 'curId', products: PRODUCTS.slice( 0, 1 ), states: [], read: () => recordsOf( page ) } ), null );
	await page.close();
} );

test( 'MUST FAIL: the states read are the opening one and each tab state of the component, never a nested one or one that sets the product key', () => {
	const states = [
		{ component: 'Root', keys: { tab: 1 }, source: 'toggle' },
		{ component: 'Root', keys: { tab: 1 }, source: 'record' },
		{ component: 'Root', keys: { tab: 1, open: true }, source: 'nested' },
		{ component: 'Root', keys: { curId: 3 }, source: 'record' },
		{ component: 'Other', keys: { tab: 2 }, source: 'toggle' },
	];
	assert.deepEqual( stateSet( states, 'Root', 'curId' ), [ { keys: {} }, { keys: { tab: 1 } } ] );
} );

test( 'the option names the client\'s state key and kept products; the rows\' meta texts go into catalogue.json and nothing else changes', () => {
	const repo = fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), 'ptexts-' ) );
	const dir = path.join( repo, 'sites', 'demo', 'build' );
	fs.mkdirSync( dir, { recursive: true } );
	assert.equal( productTextsOption( { repo, client: 'demo' } ), null, 'no catalogue' );
	const base = { schemaVersion: 1, client: 'demo', productBase: 'frames', source: { files: [ 'a.html' ], productPage: 'a.html', idKey: 'id', stateKey: 'curId' }, products: PRODUCTS.map( ( p ) => ( { ...p, sku: `sgs-draft-${ p.draftId }`, slug: `p${ p.draftId }`, name: p.brand, type: 'simple', price: 10, rrp: null, shortDescription: null, image: null, gallery: [], categories: [], facets: {}, attributes: [], variations: [] } ) ), dropped: [ '3' ], gaps: [] };
	fs.writeFileSync( path.join( dir, 'catalogue.json' ), JSON.stringify( base ) );
	const opt = productTextsOption( { repo, client: 'demo' } );
	assert.deepEqual( [ opt.stateKey, opt.products.map( ( p ) => p.draftId ) ], [ 'curId', [ '1', '2' ] ] );
	const rows = [ { key: 'Root/3#0', kind: 'meta', meta: '_sgs_pt_3_0', values: { 1: '58 mm', 2: '52 mm' } }, { key: 'Root/2#0', kind: 'bound', field: 'brand', values: {} } ];
	assert.equal( recordProductTexts( { repo, client: 'demo', rows } ), 1 );
	const saved = JSON.parse( fs.readFileSync( path.join( dir, 'catalogue.json' ), 'utf8' ) );
	assert.deepEqual( saved.texts, { _sgs_pt_3_0: { element: 'Root/3#0', values: { 1: '58 mm', 2: '52 mm' } } } );
	assert.deepEqual( { ...saved, texts: undefined }, { ...base, texts: undefined } );
	assert.equal( recordProductTexts( { repo, client: 'demo', rows: [] } ), 0 );
	assert.equal( 'texts' in JSON.parse( fs.readFileSync( path.join( dir, 'catalogue.json' ), 'utf8' ) ), false );
} );
