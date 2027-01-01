// Spec 48 FR-48-116, a draft that picks its record from the page address: each record is read at its own address, a part drawn at
// some records only is found from the values the draft renders with, and the words that differ by record become that record's own.
// The page here is made up. Tests marked MUST FAIL fail without it.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { addressKeyOf, readProductTexts } from '../lib/skeleton-product-texts.mjs';
import { BADGE_FIELD, classifyTexts } from '../lib/catalogue-texts.mjs';
import { badgeSourceWrites } from '../lib/fill-part-look-modes.mjs';
import { place } from '../lib/template-piece-product-text.mjs';
import { loadPieces, piecesFor } from '../lib/template-pieces.mjs';

const PAGE = `<!doctype html><html><body><div class="sc-host" data-sc-name="Root"><main id="surface" data-dc-tpl="1"></main></div><script>
const RECORDS = { a: { line: 'Start here', box: false }, b: { line: 'A favourite', box: true }, c: { line: 'For later', box: true } };
const id = new URLSearchParams(location.search).get('id');
const cur = RECORDS[id] || RECORDS.a;
const host = document.querySelector('.sc-host');
const logic = { state: {}, setState() {}, renderVals() { return { boxed: cur.box }; } };
host['__reactFiber$t'] = { stateNode: { logic, __name: 'Root' }, return: null };
const el = (tag, tpl, text) => { const e = document.createElement(tag); e.setAttribute('data-dc-tpl', tpl); e.textContent = text; return e; };
const main = document.getElementById('surface');
main.append(el('h1', '2', cur.line), el('p', '3', 'Sent in the post'));
if (cur.box) { const box = el('div', '10', ''); box.append(el('h2', '11', 'Inside'), el('p', '12', cur.line + ' list')); main.append(box); }
</script></body></html>`;

const PRODUCTS = [ 'a', 'b', 'c' ].map( ( draftId ) => ( { draftId } ) );
const BOX = { component: 'Root', el: 'Root/10', test: 'boxed', keys: { boxed: true }, tpls: [ 'Root/11', 'Root/12' ], lists: [] };
const URL_ = 'http://fixture.test/product.html';

let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( async () => {
	await browser?.close();
} );

const recordsOf = ( page ) => page.evaluate( () => [ ...document.querySelectorAll( '#surface [data-dc-tpl]' ) ].map( ( e ) => ( { key: `Root/${ e.dataset.dcTpl }#0`, parentKey: `Root/${ e.parentElement.dataset.dcTpl }#0`, words: e.childElementCount ? '' : e.textContent } ) ) );

const open = async ( query = {} ) => {
	const page = await browser.newPage();
	await page.route( 'http://fixture.test/**', ( r ) => r.fulfill( { contentType: 'text/html', body: PAGE } ) );
	await page.goto( `${ URL_ }?${ new URLSearchParams( query ) }` );
	return { page, read: () => recordsOf( page ) };
};

test( 'MUST FAIL: the address parameter that names a record is the one the handoff record routes by', () => {
	const records = [ { route: 'cart.html?view=a' }, { route: 'product.html' }, { route: 'product.html?id=b' } ];
	assert.equal( addressKeyOf( records, 'product.html', [ 'a', 'b', 'c' ] ), 'id' );
	assert.equal( addressKeyOf( records, 'other.html', [ 'a', 'b', 'c' ] ), null, 'another page\'s route names nothing here' );
	assert.equal( addressKeyOf( records, 'product.html', [ 'x' ] ), null, 'a route whose value is no record names nothing' );
} );

test( 'MUST FAIL: each record is read at its own address; the words that differ are the record\'s, the words all records share are not a row, and a box some records draw is listed with the records that draw it', async () => {
	const first = await open( { id: 'a' } );
	const got = await readProductTexts( { page: first.page, address: 'id', products: PRODUCTS, states: [], read: first.read, more: open, candidates: [ BOX ] } );
	const row = ( key ) => got.rows.find( ( r ) => r.key === key );
	assert.deepEqual( [ got.address, got.ids ], [ 'id', [ 'a', 'b', 'c' ] ] );
	assert.deepEqual( [ row( 'Root/2#0' ).kind, row( 'Root/2#0' ).values ], [ 'meta', { a: 'Start here', b: 'A favourite', c: 'For later' } ] );
	assert.equal( row( 'Root/3#0' ), undefined, 'a line the same for every record stays typed in its block' );
	assert.equal( row( 'Root/10' ), undefined, 'a box only some records draw adds no row of its own' );
	assert.equal( row( 'Root/11#0' ), undefined, 'the box\'s heading is the same wherever the box is drawn' );
	assert.deepEqual( row( 'Root/12#0' ).values, { b: 'A favourite list', c: 'For later list' } );
	assert.deepEqual( got.branches.map( ( b ) => [ b.el, b.draws ] ), [ [ 'Root/10', [ 'b', 'c' ] ] ] );
} );

test( 'negative control: a draft whose address names nothing has no records to read', async () => {
	const first = await open();
	assert.equal( await readProductTexts( { page: first.page, address: 'id', products: PRODUCTS, states: [], read: first.read } ), null, 'no way to open a record\'s own page' );
} );

const piece = piecesFor( 'single-product', loadPieces() ).find( ( p ) => 'product-texts' === p.id );
const node = ( name, tpl, attributes = {} ) => ( { name, attributes, draftRef: { tpl }, innerBlocks: [] } );

test( 'MUST FAIL: the box built from a part some records draw is hidden on a record with none of its words, by its own Custom CSS', () => {
	const elements = [ { key: 'Root/10#0', parentKey: 'Root/1#0', branch: { record: 'Root/10' } }, { key: 'Root/11#0', parentKey: 'Root/10#0', branch: { record: 'Root/10' } } ];
	const run = ( inner, outer = 'sgs/container' ) => {
		const box = node( outer, 'Root/10#0' );
		box.innerBlocks = inner;
		return place( { key: 'single-product', tree: [ box ], inventory: { elements, productTexts: { rows: [], branches: [ { el: 'Root/10' } ] } } }, piece );
	};
	const list = node( 'sgs/icon-list', 'Root/11#0', { items: [ { text: '{product:meta._sgs_pt_1}' } ] } );
	const heading = node( 'sgs/heading', 'Root/9#0', { content: 'Inside' } );
	const got = run( [ heading, list ] ).tree[ 0 ];
	assert.equal( got.attributes.sgsCustomCss, '&:not(:has(li)){display:none}', 'a list is waited for by its items' );
	assert.match( got.attributes.sgsCustomCssId, /^[a-z0-9]{4,16}$/ );
	assert.equal( got.innerBlocks[ 1 ].attributes.sgsCustomCss, undefined, 'only the outermost block of the part' );
	const bound = node( 'sgs/text', 'Root/11#0', { text: 'x', metadata: { bindings: { text: {} } } } );
	assert.equal( run( [ heading, bound ] ).tree[ 0 ].attributes.sgsCustomCss, '&:not(:has(.wp-block-sgs-text)){display:none}', 'a bound text block is waited for by its kind' );
	const both = run( [ heading, bound, node( 'sgs/text', 'Root/12#0', { text: 'Typed' } ) ] );
	assert.equal( both.tree[ 0 ].attributes.sgsCustomCss, undefined, 'a kind that is also typed in the box says nothing' );
	assert.ok( both.notes.some( ( n ) => /shows on every product/.test( n ) ) );
	const typed = run( [ heading, node( 'sgs/icon-list', 'Root/11#0', { items: [ { text: '{product:meta._sgs_pt_1}' }, { text: 'Typed' } ] } ) ] );
	assert.equal( typed.tree[ 0 ].attributes.sgsCustomCss, undefined, 'a list with a typed item is never empty' );
	assert.equal( run( [], 'sgs/text' ).tree[ 0 ].attributes.sgsCustomCss, undefined );
	const none = place( { key: 'single-product', tree: [ node( 'sgs/text', 'Root/2#0', { text: 'x' } ) ], inventory: { elements, productTexts: { rows: [], branches: [ { el: 'Root/10' } ] } } }, piece );
	assert.ok( none.notes.some( ( n ) => /no block of this tree is built from it/.test( n ) ) );
} );

test( 'MUST FAIL: a tag whose words are each record\'s own badge takes the record\'s badge; a tag with other words, or a source already chosen, is left alone', () => {
	const products = [ { draftId: 'a', card: { badge: 'Start here' } }, { draftId: 'b', card: { badge: 'A favourite' } } ];
	const rows = classifyTexts( { ids: [ 'a', 'b' ], reads: { 'Root/9#0': [ 'Start here', 'A favourite' ] }, products } );
	assert.deepEqual( [ rows[ 0 ].kind, rows[ 0 ].field ], [ 'bound', BADGE_FIELD ] );
	const flat = [ node( 'sgs/buybox', 'Root/8#0', { galleryTagText: 'Start here', gallerySticker: true } ), node( 'sgs/buybox', 'Root/8#1', { galleryTagText: 'Hand made' } ), node( 'sgs/buybox', 'Root/8#2', { galleryTagText: 'Start here', galleryTagSource: 'custom' } ) ];
	const { writes } = badgeSourceWrites( { flat, refOf: ( n ) => n.draftRef.tpl, rows, attrExists: () => true } );
	assert.deepEqual( writes.map( ( w ) => [ w.node, w.attr, w.after ] ), [ [ 'Root/8#0', 'galleryTagSource', 'product' ] ] );
	assert.equal( flat[ 0 ].attributes.galleryTagSource, 'product' );
	assert.deepEqual( badgeSourceWrites( { flat: [ node( 'sgs/buybox', 'Root/8#3', { galleryTagText: 'Start here' } ) ], refOf: () => '', rows: [], attrExists: () => true } ).writes, [] );
	// The badge has no block of its own, so the text piece has nothing to say about it.
	assert.deepEqual( place( { key: 'single-product', tree: [ node( 'sgs/text', 'Root/2#0', { text: 'x' } ) ], inventory: { elements: [], productTexts: { rows } } }, piece ).notes, [] );
} );
