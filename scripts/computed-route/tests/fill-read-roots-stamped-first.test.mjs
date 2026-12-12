// Fill's read stamps every node's root element before it resolves a derived slot (lib/fill-read-collect.mjs::collectMany), so a derived
// graphic slot (lib/fill-derived-slots.mjs::graphicFinder, its `graphicIn` ownership test) never takes a drawing that a later node's root
// owns as its node's one drawing. Real case (fix card R023, Eye Care product page): the buy box (node 2) is listed before the WhatsApp block
// (node 7) inside it; resolved before node 7 stamped its root, the buy box's graphic slot took the WhatsApp icon (an img in a 38px circle) as
// its one drawing, and its 38px became the photo frame's resting width (EC-108, EC-131). The page shapes below are the structures of each
// clone's draft elements the card's checks name (an element's nested blocks and drawings; a draft handoff is not part of a build record, so
// they are trimmed structures, not copies). Run on local HTML in headless Chromium through the same collectMany the page read calls.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { collectMany } from '../lib/fill-read-collect.mjs';
import { graphicFinder, wrapperFinder } from '../lib/fill-derived-slots.mjs';
import { collectPair, resolveFinder, DEFAULT_PROPS } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const img = ( id, size = 20 ) => `<img id="${ id }" src="${ PIXEL }" width="${ size }" height="${ size }">`;
const page = ( body ) => `<!doctype html><body style="margin:0">${ body }</body>`;
// Eye Care: the buy box holds a photo placeholder box (no drawing) and the WhatsApp block, a 38px circle round an img.
const EYE_CARE = page( `<div id="buy" style="width:600px;height:400px"><div id="photo" style="width:300px;height:300px;background:#ccc"></div><a id="wa" style="display:flex;width:38px;height:38px;border-radius:50%;background:green">${ img( 'ico' ) }</a></div>` );
// Mama's product: the photos are CSS background-images (a div and four buttons), so the buy box element holds no drawing; the call-out is outside it.
const MAMAS_PRODUCT = page( `<div id="buy" style="width:600px;height:400px"><div id="photo" style="width:300px;height:300px;background:url(${ PIXEL })"></div><button id="t1" style="width:88px;height:88px;background:url(${ PIXEL })"></button></div><a id="wa" style="display:block;width:38px;height:38px">call</a>` );
// Mama's home: a decorative-image node whose element holds one img that a media sibling node's root IS.
const MAMAS_HOME = page( `<section id="deco" style="width:400px;height:200px">${ img( 'pic', 120 ) }</section>` );
// Indus: the drawer holds several drawings, so no one is its drawing.
const INDUS_DRAWER = page( `<nav id="drawer" style="width:300px;height:400px">${ [ 'a', 'b', 'c', 'd' ].map( ( i ) => img( i ) ).join( '' ) }</nav>` );

const job = ( id, finder, owner, root ) => ( { id, finder, owner, root, mark: null } );
const ARGS = [ collectPair.toString(), resolveFinder.toString(), PAINT_SRC, DEFAULT_PROPS, null, 'data-fill-scope' ];

// The reads and the stamps the page holds after one collectMany over `jobs`.
async function run( html, jobs, ids ) {
	const p = await browser.newPage( { viewport: { width: 800, height: 600 } } );
	await p.setContent( html );
	const reads = await p.evaluate( collectMany, [ jobs, ...ARGS ] );
	const stamps = await p.evaluate( ( names ) => Object.fromEntries( names.map( ( id ) => [ id, document.getElementById( id )?.getAttribute( 'data-fill-owner' ) ?? null ] ) ), ids );
	await p.close();
	return { reads, stamps };
}
// The three orders the jobs can come in: the skeleton's node order (derived first for the node that lists it first), roots first, and
// the derived job last.
const orders = ( root2, derived2, root7, extra = [] ) => [ [ root2, derived2, root7, ...extra ], [ root2, root7, derived2, ...extra ], [ derived2, ...extra, root7, root2 ] ];

test( 'a nested block\'s icon is not stamped as the buy box\'s drawing by the buy box\'s graphic slot, in any job order', async () => {
	for ( const kind of [ graphicFinder, wrapperFinder ] ) {
		for ( const jobs of orders( job( '2:', '#buy', 2, true ), job( '2:.frame', kind( 2, false ), 2, false ), job( '7:', '#wa', 7, true ) ) ) {
			const { reads, stamps } = await run( EYE_CARE, jobs, [ 'buy', 'photo', 'wa', 'ico' ] );
			assert.equal( stamps.ico, null, `the WhatsApp img is stamped owner ${ stamps.ico } (${ JSON.stringify( stamps ) }; ${ kind.name })` );
			assert.equal( stamps.wa, '7', `the WhatsApp circle belongs to its own block: ${ JSON.stringify( stamps ) }` );
			assert.equal( stamps.buy, '2' );
			assert.equal( reads[ '2:.frame' ]?.missing, true, 'the buy box has no drawing of its own, so its frame slot reads nothing' );
		}
	}
} );

test( 'the frame slot is not read at the icon\'s 38px (the width written as the photo frame\'s resting width)', async () => {
	const { reads } = await run( EYE_CARE, [ job( '2:', '#buy', 2, true ), job( '2:.frame', graphicFinder( 2, false ), 2, false ), job( '7:', '#wa', 7, true ) ], [] );
	assert.notEqual( reads[ '2:.frame' ]?.rect?.w, 38 );
	assert.equal( reads[ '2:.frame' ]?.rect, undefined );
} );

test( 'negative control: the nested node\'s own graphic slot still reads its icon at its size', async () => {
	for ( const jobs of orders( job( '2:', '#buy', 2, true ), job( '2:.frame', graphicFinder( 2, false ), 2, false ), job( '7:', '#wa', 7, true ), [ job( '7:.icon', graphicFinder( 7, false ), 7, false ) ] ) ) {
		const { reads } = await run( EYE_CARE, jobs, [] );
		assert.equal( reads[ '7:.icon' ].missing, undefined );
		assert.equal( reads[ '7:.icon' ].rect.w, 20 );
	}
} );

test( 'negative control: a node with a drawing of its own and no nested block reads it, in any order', async () => {
	for ( const jobs of [ [ job( '1:', '#deco', 1, true ), job( '1:.g', graphicFinder( 1, false ), 1, false ) ], [ job( '1:.g', graphicFinder( 1, false ), 1, false ), job( '1:', '#deco', 1, true ) ] ] ) {
		const { reads } = await run( MAMAS_HOME, jobs, [] );
		assert.equal( reads[ '1:.g' ].rect.w, 120 );
	}
} );

test( 'Mama\'s product: a buy box with no drawing reads none, as before, in any order', async () => {
	for ( const jobs of orders( job( '2:', '#buy', 2, true ), job( '2:.frame', graphicFinder( 2, false ), 2, false ), job( '7:', '#wa', 7, true ) ) ) {
		const { reads, stamps } = await run( MAMAS_PRODUCT, jobs, [ 'buy', 'photo', 'wa' ] );
		assert.equal( reads[ '2:.frame' ]?.missing, true );
		assert.deepEqual( [ stamps.buy, stamps.wa ], [ '2', '7' ] );
	}
} );

test( 'Mama\'s home: a drawing a media sibling\'s root is, read by the decorative node, is read the same in skeleton order and roots first', async () => {
	const decorative = job( '16:', '#deco', 16, true );
	const graphic = job( '16:.g', graphicFinder( 16, false ), 16, false );
	const sibling = job( '17:', '#pic', 17, true );
	const skeleton = await run( MAMAS_HOME, [ decorative, graphic, sibling ], [ 'deco', 'pic' ] );
	const rootsFirst = await run( MAMAS_HOME, [ decorative, sibling, graphic ], [ 'deco', 'pic' ] );
	assert.deepEqual( skeleton.stamps, rootsFirst.stamps );
	assert.equal( skeleton.stamps.pic, '17', 'the sibling\'s own root keeps its stamp' );
	assert.deepEqual( skeleton.reads[ '16:.g' ]?.rect, rootsFirst.reads[ '16:.g' ]?.rect );
	assert.equal( skeleton.reads[ '16:.g' ]?.rect?.w, 120, 'the decorative node still reads its picture' );
} );

test( 'Indus: a drawer holding several drawings gives none of them to its graphic slot', async () => {
	const { reads, stamps } = await run( INDUS_DRAWER, [ job( '0:', '#drawer', 0, true ), job( '0:.g', graphicFinder( 0, false ), 0, false ) ], [ 'a', 'b', 'c', 'd' ] );
	assert.equal( reads[ '0:.g' ]?.missing, true );
	assert.deepEqual( Object.values( stamps ), [ null, null, null, null ] );
} );

test( 'negative control: every root keeps its own stamp whichever order the jobs come in', async () => {
	for ( const jobs of orders( job( '2:', '#buy', 2, true ), job( '2:.frame', graphicFinder( 2, false ), 2, false ), job( '7:', '#wa', 7, true ) ) ) {
		const { stamps } = await run( EYE_CARE, jobs, [ 'buy', 'wa', 'ico' ] );
		assert.deepEqual( [ stamps.buy, stamps.wa, stamps.ico ], [ '2', '7', null ] );
	}
} );

test( 'a stand-in element stamped for its node is stamped with the roots, ahead of a derived slot that would take its drawing', async () => {
	// Node 7's stand-in is the circle round the icon; node 2's graphic slot is listed first.
	const standIn = { id: '7:stand-in', finder: '#wa', mark: null, owner: 7, root: false, own: false, stampOnly: true };
	const { stamps, reads } = await run( EYE_CARE, [ job( '2:', '#buy', 2, true ), job( '2:.frame', graphicFinder( 2, false ), 2, false ), standIn ], [ 'buy', 'wa', 'ico' ] );
	assert.deepEqual( [ stamps.buy, stamps.wa, stamps.ico ], [ '2', '7', null ] );
	assert.equal( reads[ '2:.frame' ]?.missing, true );
} );
