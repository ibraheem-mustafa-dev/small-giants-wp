// Card R165 (Eye Care EC-117), Spec 48 FR-48-116: an option's second line that differs per product and per option (a frame size's
// measurements) is carried by the option's identity. lib/catalogue-texts.mjs::classifyTexts, given the inventory's elements, names the
// per-product meta `_sgs_opt_<attribute>_<option>_caption` for a text beside the element that prints an option of a catalogue
// attribute, instead of `_sgs_pt_<element number>`; the catalogue step writes it and sgs/option-picker (`subLabelSource`
// product-meta) reads it by the option's slug. Run on Eye Care's saved product-page inventory and catalogue, with the draft's own
// measurements (Aviator Classic: S 55□14 130, M 58□14 135, L 61□14 140) read at two products. Tests marked MUST FAIL fail without the code they name.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { captionMetaKey, classifyTexts, optionOf, textsFromRows, textsOf, withTexts } from '../lib/catalogue-texts.mjs';
import { catalogueProducts } from '../lib/site-build-catalogue.mjs';
import { catalogueProblems } from '../lib/intake-catalogue-run.mjs';
import { readProductTexts } from '../lib/skeleton-product-texts.mjs';
import { place as placeProductText } from '../lib/template-piece-product-text.mjs';
import { run, seed, setup, shop } from './fixtures/catalogue/php-shop.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const BUILD = path.resolve( HERE, '..', '..', '..', 'sites', 'eye-care-ward-end', 'build' );
const catalogue = JSON.parse( fs.readFileSync( path.join( BUILD, 'catalogue.json' ), 'utf8' ) );
const inventory = JSON.parse( fs.readFileSync( path.join( BUILD, 'skeleton', 'product.inventory.json' ), 'utf8' ) );
const elements = new Map( inventory.elements.map( ( e ) => [ e.key, { parentKey: e.parentKey, words: e.words } ] ) );
const sized = catalogue.products.filter( ( p ) => p.attributes.some( ( a ) => 'size' === a.slug ) );
const ids = [ sized[ 0 ].draftId, sized[ 1 ].draftId ];
// What the product page's size boxes read at the two products: the letter's box and its caption (Root/393 is the caption, Root/392 the letter).
const SIZES = { 'Root/393#0': [ '55□14 130', '52□18 135' ], 'Root/393#1': [ '58□14 135', '54□18 140' ], 'Root/393#2': [ '61□14 140', '56□18 145' ] };
const rowsOf = ( over = {} ) => classifyTexts( { ids, products: sized, reads: SIZES, elements, ...over } );

test( 'MUST FAIL: each size box\'s caption is a per-product meta named by the size, not by the draft\'s element number', () => {
	const rows = rowsOf();
	assert.deepEqual( rows.map( ( r ) => [ r.key, r.kind, r.meta ] ), [
		[ 'Root/393#0', 'meta', '_sgs_opt_size_s_caption' ],
		[ 'Root/393#1', 'meta', '_sgs_opt_size_m_caption' ],
		[ 'Root/393#2', 'meta', '_sgs_opt_size_l_caption' ],
	] );
	assert.deepEqual( rows[ 0 ].option, { attribute: 'size', value: 'S' } );
	assert.deepEqual( rows[ 0 ].values, { [ ids[ 0 ] ]: '55□14 130', [ ids[ 1 ] ]: '52□18 135' } );
	const next = withTexts( { client: 'x' }, rows );
	assert.deepEqual( textsOf( next, ids[ 1 ] ), { _sgs_opt_size_s_caption: '52□18 135', _sgs_opt_size_m_caption: '54□18 140', _sgs_opt_size_l_caption: '56□18 145' } );
	assert.deepEqual( Object.keys( textsFromRows( rows ) ), [ '_sgs_opt_size_s_caption', '_sgs_opt_size_m_caption', '_sgs_opt_size_l_caption' ] );
} );

test( 'MUST FAIL: the key follows the option\'s identity, not its place: the same boxes in another order keep each caption on its own size', () => {
	const flipped = new Map( elements );
	for ( const [ a, b ] of [ [ 'Root/392#0', 'Root/392#2' ] ] ) {
		flipped.set( a, { ...elements.get( a ), words: elements.get( b ).words } );
		flipped.set( b, { ...elements.get( b ), words: elements.get( a ).words } );
	}
	const rows = rowsOf( { elements: flipped } );
	assert.equal( rows.find( ( r ) => 'Root/393#0' === r.key ).meta, '_sgs_opt_size_l_caption', 'the first box now prints L, so its caption is the L caption' );
	assert.equal( rows.find( ( r ) => 'Root/393#2' === r.key ).meta, '_sgs_opt_size_s_caption' );
	const lower = new Map( elements );
	lower.set( 'Root/392#0', { ...elements.get( 'Root/392#0' ), words: 's' } );
	assert.equal( rowsOf( { elements: lower } ).find( ( r ) => 'Root/393#0' === r.key ).meta, '_sgs_opt_size_s_caption', 'the box\'s words match the option whatever their case' );
} );

test( 'negative control: with no inventory elements, a text beside no option, a constant caption or an ambiguous option stays as it was', () => {
	assert.deepEqual( rowsOf( { elements: null } ).map( ( r ) => r.meta ), [ '_sgs_pt_393_0', '_sgs_pt_393_1', '_sgs_pt_393_2' ], 'no elements: the draft\'s element numbers' );
	const noSibling = new Map( elements );
	noSibling.set( 'Root/392#0', { ...elements.get( 'Root/392#0' ), words: 'Dimensions' } );
	assert.equal( rowsOf( { elements: noSibling } ).find( ( r ) => 'Root/393#0' === r.key ).meta, '_sgs_pt_393_0', 'a sibling that is no option names no option' );
	assert.equal( rowsOf( { reads: { 'Root/393#0': [ 'Free fit', 'Free fit' ] } } ).length, 0, 'the same words at every product are static, kept in the markup' );
	const two = sized.map( ( p ) => ( { ...p, attributes: [ ...p.attributes, { slug: 'width', options: [ { value: 'S', term: 'S' } ] } ] } ) );
	assert.equal( classifyTexts( { ids, products: two, reads: { 'Root/393#0': SIZES[ 'Root/393#0' ] }, elements } )[ 0 ].meta, '_sgs_pt_393_0', 'S is an option of two attributes: no option is named' );
	assert.equal( optionOf( { key: 'Root/9999#0', elements, products: sized } ), null );
} );

test( 'MUST FAIL: a size one product does not offer leaves its caption out for that product only; the others still get theirs', () => {
	const rows = rowsOf( { reads: { ...SIZES, 'Root/393#2': [ '61□14 140', null ] } } );
	assert.equal( rows.length, 2, 'one drawn value is no difference to write: L is not a row' );
	const three = classifyTexts( { ids: [ ...ids, sized[ 2 ].draftId ], products: sized, elements, reads: { 'Root/393#2': [ '61□14 140', null, '63□14 145' ] } } );
	assert.deepEqual( [ three[ 0 ].kind, three[ 0 ].meta ], [ 'meta', '_sgs_opt_size_l_caption' ] );
	assert.deepEqual( Object.keys( three[ 0 ].values ), [ ids[ 0 ], sized[ 2 ].draftId ] );
} );

test( 'the key is lower case with every run of other characters one underscore, as the option picker builds it', () => {
	assert.equal( captionMetaKey( 'size', 'S' ), '_sgs_opt_size_s_caption' );
	assert.equal( captionMetaKey( 'pa_size', 's' ), '_sgs_opt_size_s_caption' );
	assert.equal( captionMetaKey( 'pa_lens-width', 'Extra Wide' ), '_sgs_opt_lens_width_extra_wide_caption' );
	assert.equal( captionMetaKey( 'pa_size', 'large-xl' ), '_sgs_opt_size_large_xl_caption' );
	assert.equal( captionMetaKey( 'size', ' Size (XL) ' ), '_sgs_opt_size_size_xl_caption', 'a run of other characters is one underscore, none at either end' );
	assert.equal( captionMetaKey( '', 's' ), '' );
	assert.equal( captionMetaKey( 'size', '' ), '' );
} );

test( 'MUST FAIL: the catalogue validates with the option keys, hands each product its captions, and refuses a key of neither form', () => {
	const next = withTexts( catalogue, rowsOf() );
	assert.deepEqual( catalogueProblems( next ), [] );
	const product = catalogueProducts( next ).find( ( p ) => p.draftId === ids[ 1 ] );
	assert.deepEqual( product.texts, { _sgs_opt_size_s_caption: '52□18 135', _sgs_opt_size_m_caption: '54□18 140', _sgs_opt_size_l_caption: '56□18 145' } );
	assert.ok( catalogueProblems( { ...next, texts: { _sgs_other_x: { element: 'a', values: {} } } } ).length > 0 );
} );

test( 'MUST FAIL: the product page text piece leaves an option caption to the option picker (no binding, no note)', () => {
	const rows = rowsOf();
	const tree = [ { name: 'sgs/container', attributes: {}, innerBlocks: [ { name: 'sgs/heading', attributes: { content: '55□14 130' }, draftRef: { tpl: 'Root/393#0' }, innerBlocks: [] } ] } ];
	const got = placeProductText( { key: 'product', tree, inventory: { productTexts: { rows }, elements: [ { key: 'Root/393#0', words: '55□14 130' } ] } }, { id: 'product-text' } );
	assert.deepEqual( [ got.placed, got.notes ], [ [], [] ] );
} );

// The catalogue step writes the caption as the product's own meta, on a product the route made, and a fresh read plans nothing.
test( 'MUST FAIL: the catalogue step writes an option caption as product meta and reads it back', () => {
	const { repo, catalogue: jar } = setup();
	const texts = { _sgs_opt_pack_size_6_caption: { element: 'Root/9#0', values: { jar: 'six jars' } } };
	fs.writeFileSync( path.join( repo, 'sites', 'demo', 'build', 'catalogue.json' ), `${ JSON.stringify( { ...jar, texts }, null, 2 ) }\n` );
	const s = shop( seed() );
	const dry = run( repo, s.runPhp, false );
	assert.match( dry.out.find( ( l ) => /^ {2}complete jar:/.test( l ) ) || '', /1 product page text \(_sgs_opt_pack_size_6_caption\)/, dry.out.join( '\n' ) );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	assert.equal( s.state().posts[ 50 ].meta._sgs_opt_pack_size_6_caption, 'six jars' );
	assert.ok( done.out.some( ( l ) => /a fresh read plans 0/.test( l ) ), done.out.join( '\n' ) );
} );

// The product page read with each product chosen hands the classifier the elements' parents.
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( async () => {
	await browser?.close();
} );

const PAGE = `<!doctype html><html><body><div class="sc-host" data-sc-name="Root"><main id="surface"></main></div><script>
const host = document.querySelector('.sc-host');
const main = document.getElementById('surface');
const CAPS = { 1: { s: '55 14 130', m: '58 14 135' }, 2: { s: '52 18 135', m: '54 18 140' } };
const logic = { state: { curId: null }, setState(p) { Object.assign(this.state, p); draw(); } };
host['__reactFiber$t'] = { stateNode: { logic, __name: 'Root' }, return: null };
const el = (tag, tpl, text) => { const e = document.createElement(tag); e.setAttribute('data-dc-tpl', tpl); e.textContent = text; return e; };
main.setAttribute('data-dc-tpl', '1');
const box = (n, letter) => { const b = el('button', String(10 + n), ''); b.append(el('span', String(20 + n), letter), el('span', String(30 + n), '')); return b; };
const boxes = [ box(0, 'S'), box(1, 'M') ];
main.append(...boxes);
function draw() {
  const id = logic.state.curId || 1;
  boxes[0].lastChild.textContent = CAPS[id].s;
  boxes[1].lastChild.textContent = CAPS[id].m;
}
draw();
</script></body></html>`;

test( 'MUST FAIL: reading the page at each product gives the classifier the boxes\' parents, so each caption is named by its size', async () => {
	const page = await browser.newPage();
	await page.setContent( PAGE );
	const read = () => page.evaluate( () => {
		const nth = ( e ) => [ ...document.querySelectorAll( `[data-dc-tpl="${ e.dataset.dcTpl }"]` ) ].indexOf( e );
		const keyOf = ( e ) => `Root/${ e.dataset.dcTpl }#${ nth( e ) }`;
		return [ ...document.querySelectorAll( '#surface [data-dc-tpl]' ) ].map( ( e ) => ( { key: keyOf( e ), parentKey: e.parentElement.dataset.dcTpl ? keyOf( e.parentElement ) : null, words: e.childElementCount ? '' : e.textContent } ) );
	} );
	const products = [ { draftId: '1', attributes: [ { slug: 'size', options: [ { value: 'S', term: 'S' }, { value: 'M', term: 'M' } ] } ] }, { draftId: '2', attributes: [ { slug: 'size', options: [ { value: 'S', term: 'S' }, { value: 'M', term: 'M' } ] } ] } ];
	const got = await readProductTexts( { page, stateKey: 'curId', products, states: [], read } );
	assert.deepEqual( got.rows.map( ( r ) => [ r.key, r.meta, r.option?.value ] ), [ [ 'Root/30#0', '_sgs_opt_size_s_caption', 'S' ], [ 'Root/31#0', '_sgs_opt_size_m_caption', 'M' ] ] );
	await page.close();
} );
