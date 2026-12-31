// Spec 48 FR-48-116: a product page text that changes with the chosen colour or size. The reader drives the draft's option keys
// to each variation (lib/catalogue-choices.mjs), the classifier keeps what changes, and the catalogue step writes it on the
// variation. Tests marked MUST FAIL fail on the route before the rule. The page needs chromium; the step's PHP needs `php`.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { chromium } from 'playwright';
import { choiceAxes, choiceState, variationTextsOf } from '../lib/catalogue-choices.mjs';
import { classifyTexts, withTexts } from '../lib/catalogue-texts.mjs';
import { catalogueProblems } from '../lib/intake-catalogue-run.mjs';
import { readProductTexts } from '../lib/skeleton-product-texts.mjs';
import { run, seed, setup, shop } from './fixtures/catalogue/php-shop.mjs';

// Two frames with a colour (the draft holds the swatch's position) and a size (it holds the letter), and two jars with a pack
// number (it holds the number itself). `fit` is the same at every choice; `sum` is a sentence holding an element.
const PAGE = `<!doctype html><html><body><div class="sc-host" data-sc-name="Root"><div id="surface" data-dc-tpl="0"></div></div><script>
const PRODUCTS = [
  { id: '1', blurb: 'A pilot frame.', eye: { S: 55, M: 58 }, colours: ['Gold', 'Black'], bridge: '14 mm' },
  { id: '2', blurb: 'A round frame.', eye: { S: 49, M: 52 }, colours: ['Gold', 'Black'], bridge: '14 mm' },
];
const main = document.getElementById('surface');
const el = (tag, n) => { const e = document.createElement(tag); e.setAttribute('data-dc-tpl', n); main.append(e); return e; };
const desc = el('p', '1'), dims = el('p', '2'), metal = el('p', '3'), bridge = el('p', '4'), sum = el('p', '5'), pack = el('p', '7');
const word = document.createTextNode(''), strong = document.createElement('strong');
strong.setAttribute('data-dc-tpl', '6'); strong.textContent = 'now';
sum.append(word, strong);
const logic = { state: { curId: '1', curSwatch: 0, curSize: 'M', curPack: 6, tab: 0 }, setState(o) { Object.assign(this.state, o); draw(); } };
function draw() {
  const p = PRODUCTS.find((x) => x.id === logic.state.curId) || PRODUCTS[0];
  desc.textContent = p.blurb + ' This size measures ' + p.eye[logic.state.curSize] + 'mm.';
  dims.textContent = p.eye[logic.state.curSize] + ' mm';
  metal.textContent = 'Metal, ' + p.colours[logic.state.curSwatch];
  bridge.textContent = p.bridge;
  word.data = 'Fits ' + p.eye[logic.state.curSize] + ' wide ';
  pack.textContent = 'Box of ' + logic.state.curPack + ' for ' + p.id;
}
window.__logic = logic;
document.querySelector('.sc-host')['__reactFiber$t'] = { stateNode: { logic, __name: 'Root' }, return: null };
draw();
</script></body></html>`;

const option = ( value ) => ( { value, term: value } );
const frame = ( draftId, size ) => ( {
	draftId, type: 'variable', shortDescription: `${ '1' === draftId ? 'A pilot frame.' : 'A round frame.' } This size measures ${ size }mm.`,
	attributes: [
		{ key: 'curSwatch', slug: 'colour', options: [ option( 'Gold' ), option( 'Black' ) ], default: 'Gold' },
		{ key: 'curSize', slug: 'size', options: [ option( 'S' ), option( 'M' ) ], default: 'M' },
		{ key: 'curPack', slug: 'pack', options: [ option( '6' ), option( '12' ) ], default: '6' },
	],
	variations: [ 'S-Gold', 'S-Black', 'M-Gold', 'M-Black' ].map( ( c ) => ( { sku: `f${ draftId }-${ c }`, options: { size: c.split( '-' )[ 0 ], colour: c.split( '-' )[ 1 ], pack: 'M' === c[ 0 ] ? '6' : '12' } } ) ),
} );
const PRODUCTS = [ frame( '1', 58 ), frame( '2', 52 ) ];

let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( async () => {
	await browser?.close();
} );

const recordsOf = ( page ) => page.evaluate( () => [ ...document.querySelectorAll( '#surface [data-dc-tpl]' ) ].map( ( e ) => ( { key: `Root/${ e.dataset.dcTpl }#0`, parentKey: `Root/${ e.parentElement.dataset.dcTpl }#0`, words: e.textContent } ) ) );

test( 'the draft is driven by the option\'s position where the key holds one, by its number where it holds that, else by its value', () => {
	const colour = PRODUCTS[ 0 ].attributes[ 0 ];
	assert.equal( choiceState( colour, 1, 0 ), 1 );
	assert.equal( choiceState( PRODUCTS[ 0 ].attributes[ 2 ], 1, 6 ), 12 );
	assert.equal( choiceState( PRODUCTS[ 0 ].attributes[ 1 ], 0, 'M' ), 'S' );
	assert.deepEqual( choiceAxes( { ...PRODUCTS[ 0 ], type: 'simple' }, [ 'curSize' ] ), [], 'a simple product has no choice' );
} );

test( 'MUST FAIL: a text that changes with the size or colour is kept per variation, one that does not is left, and the page is restored', async () => {
	const page = await browser.newPage();
	await page.setContent( PAGE );
	const got = await readProductTexts( { page, stateKey: 'curId', products: PRODUCTS, states: [], read: () => recordsOf( page ) } );
	const row = ( n ) => got.rows.find( ( r ) => r.key === `Root/${ n }#0` );
	assert.deepEqual( row( 2 ).values, { 1: '58 mm', 2: '52 mm' } );
	assert.deepEqual( row( 2 ).variations[ 1 ], { 'f1-S-Gold': '55 mm', 'f1-S-Black': '55 mm', 'f1-M-Gold': '58 mm', 'f1-M-Black': '58 mm' } );
	assert.equal( row( 3 ).variations[ 2 ][ 'f2-M-Black' ], 'Metal, Black' );
	assert.equal( row( 4 ), undefined, 'the bridge is the same at every product and choice' );
	assert.equal( row( 7 ).variations[ 1 ][ 'f1-S-Gold' ], 'Box of 12 for 1', 'a key holding the number itself is driven by the number' );
	assert.deepEqual( [ row( 1 ).describes, row( 2 ).describes ], [ 'short_description', undefined ] );
	assert.equal( row( 5 ).part.variations[ 1 ][ 'f1-S-Gold' ], '55', 'a sentence holding an element keeps only its changing run' );
	assert.deepEqual( await page.evaluate( () => [ window.__logic.state.curSize, window.__logic.state.curSwatch, window.__logic.state.curPack, window.__logic.state.curId ] ), [ 'M', 0, 6, '1' ] );

	const next = withTexts( { products: PRODUCTS }, got.rows );
	const of = variationTextsOf( next, '1' )[ 'f1-S-Black' ];
	assert.deepEqual( [ of._sgs_pt_2_0, of._sgs_pt_3_0, of._variation_description ], [ '55 mm', 'Metal, Black', 'A pilot frame. This size measures 55mm.' ] );
	assert.deepEqual( variationTextsOf( next, '9' ), {} );
	await page.close();
} );

test( 'MUST FAIL: a text the same at every product that changes with the choice is still a row', () => {
	const rows = classifyTexts( { ids: [ '1', '2' ], products: PRODUCTS, reads: { 'Root/8#0': [ 'In stock', 'In stock' ] }, choices: { 'Root/8#0': { 1: { a: 'In stock', b: 'Sold out' }, 2: { c: 'In stock' } } } } );
	assert.deepEqual( [ rows[ 0 ].kind, rows[ 0 ].variations ], [ 'meta', { 1: { a: 'In stock', b: 'Sold out' } } ] );
} );

// The honey jar: its Fine set variations say one thing, its Coarse set another.
const SKUS = [ 'sgs-draft-jar-6-fine-set', 'sgs-draft-jar-6-coarse-set', 'sgs-draft-jar-12-fine-set', 'sgs-draft-jar-12-coarse-set' ];
const say = ( sku ) => ( sku.includes( 'fine' ) ? 'Fine and runny.' : 'Coarse and crunchy.' );
const texts = { _sgs_pt_9_0: { element: 'Root/9#0', values: { jar: 'Fine and runny.' }, variations: { jar: Object.fromEntries( SKUS.map( ( s ) => [ s, say( s ) ] ) ) }, describes: 'short_description' } };
const jarShop = () => {
	const { repo, catalogue } = setup();
	const next = { ...catalogue, texts };
	assert.deepEqual( catalogueProblems( next ), [] );
	fs.writeFileSync( path.join( repo, 'sites', 'demo', 'build', 'catalogue.json' ), `${ JSON.stringify( next, null, 2 ) }\n` );
	return { repo, s: shop( seed() ) };
};
const byS = ( state, sku ) => Object.values( state.posts ).find( ( p ) => p && 'variation' === p.type && p.sku === sku && 'trash' !== p.status );

test( 'MUST FAIL: each variation takes its own text and description, a fresh read plans 0, and a description a person wrote is kept', () => {
	const { repo, s } = jarShop();
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	for ( const sku of SKUS ) {
		assert.deepEqual( [ byS( s.state(), sku ).meta._sgs_pt_9_0, byS( s.state(), sku ).meta._variation_description ], [ say( sku ), say( sku ) ], sku );
	}
	assert.ok( done.out.some( ( l ) => /a fresh read plans 0/.test( l ) ), done.out.join( '\n' ) );

	const state = s.state();
	byS( state, SKUS[ 1 ] ).meta._variation_description = 'My own words.';
	delete byS( state, SKUS[ 2 ] ).meta._sgs_draft_texts;
	byS( state, SKUS[ 2 ] ).meta._variation_description = 'Written before the tool.';
	const again = shop( state );
	const next = run( repo, again.runPhp, true );
	assert.deepEqual( [ 1, 2 ].map( ( i ) => byS( again.state(), SKUS[ i ] ).meta._variation_description ), [ 'My own words.', 'Written before the tool.' ] );
	for ( const sku of [ SKUS[ 1 ], SKUS[ 2 ] ] ) {
		assert.ok( next.out.some( ( l ) => l.includes( `${ sku } _variation_description` ) && l.includes( 'was written on the site' ) ), next.out.join( '\n' ) );
	}
	assert.ok( next.out.some( ( l ) => /a fresh read plans 0/.test( l ) ), next.out.join( '\n' ) );
} );

test( 'a catalogue with no per-variation text writes nothing on a variation', () => {
	const { repo } = setup();
	const s = shop( seed() );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	assert.ok( Object.values( s.state().posts ).filter( ( p ) => p && 'variation' === p.type ).every( ( p ) => ! Object.keys( p.meta ).some( ( k ) => k.startsWith( '_sgs_pt_' ) || '_variation_description' === k ) ) );
} );
