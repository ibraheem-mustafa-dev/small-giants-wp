// Apply judges a part at the widest width the draft draws it at, and reads its hover there alone (lib/per-width.mjs::partWidth,
// widthGate). Real pages in a browser: a phone-only, a tablet-only, a desktop and a nowhere-drawn part, each with a hover. The
// live page also lifts each part on hover, which the draft does not.
// Run: node --test tests/apply-shown-width.test.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { decideSurface } from '../apply.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { state } from '../lib/apply-family-state.mjs';
import { stillHover } from '../lib/apply-family-statemotion.mjs';
import { factsOf, pairKeys, readSurface } from '../lib/apply-read.mjs';
import { openDb } from '../lib/db.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { drawnNowhere, partReads, partWidth, READ_WIDTHS, widthGate } from '../lib/per-width.mjs';

const PARTS = [ 'phone', 'tablet', 'desktop', 'nowhere' ];
const PROPS = [ 'color', 'background-color', 'display', 'transform' ];
const page = ( hover, lift = 'none' ) => `<!doctype html><style>
p { width: 200px; height: 40px; color: rgb(0, 0, 0) } p:hover { color: ${ hover }; transform: ${ lift } }
.nowhere { display: none }
@media (min-width: 700px) { .phone { display: none } }
@media (max-width: 699px), (min-width: 900px) { .tablet { display: none } }
</style><body>${ PARTS.map( ( p ) => `<p class="${ p }">${ p }</p>` ).join( '' ) }</body>`;

const server = http.createServer( ( req, res ) => {
	res.writeHead( 200, { 'content-type': 'text/html' } );
	res.end( req.url.startsWith( '/draft' ) ? page( 'rgb(200, 0, 0)' ) : page( 'rgb(0, 0, 200)', 'translateY(-4px)' ) );
} );
await new Promise( ( done ) => server.listen( 0, '127.0.0.1', done ) );
const url = ( side ) => `http://127.0.0.1:${ server.address().port }/${ side }`;
const browser = await ( await loadChromium() ).chromium.launch();
test.after( async () => {
	await browser.close();
	server.close();
} );

const pairs = PARTS.map( ( key ) => ( { key, ref: key, tpl: `Root/${ PARTS.indexOf( key ) }#0`, live: `.${ key }` } ) );
const extras = { hover: PARTS, probes: [], groups: [], parts: {}, reach: {} };

// The draft's facts at each width reported to a gate (what a draft read does), then both pages read through readSurface.
async function readBoth() {
	const gate = widthGate( READ_WIDTHS, pairKeys( pairs ) );
	for ( const width of READ_WIDTHS ) {
		const tab = await browser.newPage( { viewport: { width, height: 900 } } );
		await tab.goto( url( 'draft' ) );
		const { facts } = await tab.evaluate( factsOf, { items: PARTS.map( ( key ) => ( { key, finder: `.${ key }` } ) ), props: PROPS, resolveSrc: '( f ) => document.querySelector( f )' } );
		await tab.close();
		gate.read( width, facts, PARTS );
	}
	const side = async ( name ) => Object.fromEntries( await Promise.all( READ_WIDTHS.map( async ( width ) => [ width, await readSurface( { browser, surface: { name: 's', pairs, cfg: { live: { url: url( name ) } } }, side: 'live', width, props: PROPS, extras, gate } ) ] ) ) );
	return { drafts: await side( 'draft' ), lives: await side( 'live' ) };
}
const reads = await readBoth();

// A calibration record: the block's root takes a hover text colour, reached at every width.
const calibration = () => ( { elements: { '': {} }, settings: { textColourHover: { slot: '', slots: [ '' ], property: 'color', state: 'hover', forms: [ 'hex', 'slug' ], reachedAt: [ 375, 768, 1440 ] } } } );
const db = openDb();
const decide = ( key, drafts = reads.drafts, lives = reads.lives ) => state.decide( {
	target: { ref: key, tpl: 'Root/9#0' }, block: 'sgs/icon-list', saved: {}, draft: partReads( drafts, key ), live: partReads( lives, key ),
	recordsIndex: new Map(), db, rawSnapshot: null, snapshot: { palette: [] }, calFor: calibration,
} );
const hovered = ( side, key ) => READ_WIDTHS.filter( ( w ) => side[ w ].facts[ key ]?.hover );
const colour = ( items ) => items.filter( ( i ) => 'color' === i.prop && 'hover' === i.state );

for ( const [ part, width ] of [ [ 'phone', 375 ], [ 'tablet', 768 ], [ 'desktop', 1440 ] ] ) {
	test( `a ${ part } part is hovered once, at ${ width }, on both sides, and its hover difference is judged there`, () => {
		assert.deepEqual( hovered( reads.drafts, part ), [ width ] );
		assert.deepEqual( hovered( reads.lives, part ), [ width ] );
		const [ item, ...more ] = colour( decide( part ) );
		assert.equal( more.length, 0 );
		assert.match( JSON.stringify( item ), /rgb\(200, 0, 0\)/ );
		assert.deepEqual( [ ...new Set( ( item.checks ?? [] ).map( ( c ) => c.width ) ) ], 'op' === item.status ? [ width ] : [] );
	} );
}

for ( const [ part, width ] of [ [ 'phone', 375 ], [ 'tablet', 768 ] ] ) {
	test( `a ${ part }-only part's hover difference is written with a check at ${ width }`, () => {
		const [ item ] = stillHover( { block: 'sgs/button', saved: {}, draft: partReads( reads.drafts, part ), live: partReads( reads.lives, part ), db } );
		assert.equal( item?.status, 'op' );
		assert.deepEqual( item.writes, [ { attr: 'builtInHoverLift', value: false } ] );
		assert.equal( item.checks[ 0 ].width, width );
	} );
}

test( 'negative control: a part drawn at 1440 gives byte-identical items to a read at 1440 alone', () => {
	const only = ( side ) => ( { 1440: side[ 1440 ] } );
	assert.equal( JSON.stringify( decide( 'desktop' ) ), JSON.stringify( decide( 'desktop', only( reads.drafts ), only( reads.lives ) ) ) );
} );

test( 'a part the draft draws at no read width is named as not compared, never dropped', () => {
	assert.equal( drawnNowhere( partReads( reads.drafts, 'nowhere' ) ), true );
	assert.equal( partWidth( partReads( reads.drafts, 'nowhere' ) ), 1440 );
	const blocks = { 7: { blocks: { nowhere: { block: 'sgs/container', attrs: {} } } } };
	const record = { id: 'h', trigger: { type: 'hover' }, element: { dc: 'Root', template_tpl_id: 3 }, properties: [ { property: 'color', to: 'rgb(200, 0, 0)' } ] };
	const recordsIndex = recordIndex( [ record ], 'Root' );
	const surface = { name: 's', postId: 7, coverage: false, pairs: [ { ref: 'nowhere', key: 'nowhere', tpl: 'Root/3#0' } ] };
	const named = ( drafts ) => decideSurface( { surface, drafts, lives: drafts, blocks, families: [], ledger: new Map(), skeleton: [], db, recordsIndex } ).rows;
	// A hidden element has no facts in a read, or facts with a 0x0 box: both are drawn nowhere.
	const flat = { box: { x: 0, y: 0, w: 0, h: 0 }, styles: {} };
	for ( const facts of [ {}, { nowhere: flat } ] ) {
		const rows = named( Object.fromEntries( READ_WIDTHS.map( ( w ) => [ w, { facts, headerHeight: 0, animate: [] } ] ) ) );
		assert.deepEqual( rows.map( ( r ) => [ r.ref, r.status ] ), [ [ 'nowhere', 'unchecked' ] ] );
		assert.match( rows[ 0 ].why, /no read width/ );
	}
} );
