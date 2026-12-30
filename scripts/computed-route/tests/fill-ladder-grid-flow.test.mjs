// A width-ladder rule that states a grid's tracks as proportions also states `grid-auto-flow: row` (lib/fill-width-ladder.mjs rung 4).
// Fill reads no `grid-auto-flow`, and a block whose stylesheet flows its grid by column from a width lays every item in one row
// beside the tracks: Indus's horizontal timeline (`orientation: horizontal`, `cardsShareRow: true`) sets `grid-auto-flow: column;
// grid-auto-columns: minmax(0, 1fr)` on `.sgs-timeline__list` from 768px (plugins/sgs-blocks/src/blocks/timeline/_switch-groups.scss,
// group 3), so `repeat(2, minmax(0, 1fr))` gave four tracks of 175px in one row at 768 where the draft has two rows of two (IN-076).
// The test lays the block's real rule and the emitted rule out in headless Chromium (the scoped class doubled, as
// includes/class-custom-css-scoper.php prints it, so the rule is as specific as the block's and later in the sheet) and counts the
// tracks and rows per width. Real inputs: the Indus timeline's tracks (1, 2 and 4 columns at 375, 768 and 1440, the sweep every 16px)
// and Mama's build-your-zookie tile grid (three equal tracks at every width, from its Fill report); controls: a draft that declares
// another flow keeps the block's own, and a property that is not the tracks gets no flow.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { widthLadderWrites } from '../lib/fill-width-ladder.mjs';
import { openDb } from '../lib/db.mjs';

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const db = openDb();
const W = [ 375, 768, 1440 ];
const LIST = '.sgs-timeline__list';
const trackText = ( n, track ) => Array( n ).fill( track ).join( ' ' );
const columns = ( w ) => ( w < 768 ? 1 : w < 1024 ? 2 : 4 );
const px = ( w ) => trackText( columns( w ), `${ Math.round( ( ( Math.min( w, 1240 ) - 40 - 24 * ( columns( w ) - 1 ) ) / columns( w ) ) * 1000 ) / 1000 }px` );
const sweep = Array.from( { length: 71 }, ( _, i ) => 320 + i * 16 ).map( ( width ) => ( { width, value: px( width ) } ) );

// The ladder's rule for one grid row at `slot`: { css, flat }.
function ladder( { values, series = sweep, slot = LIST, declared = {} } ) {
	const flat = [ { name: 'sgs/timeline', attributes: {}, ref: 'n0' } ];
	const id = `0:${ slot }`;
	const nodes = [ { index: 0, name: 'sgs/timeline', parent: null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'x' }, { id, index: 0, slot, finder: 'y' } ] } ];
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { [ id ]: { rect: { x: 0, y: 0, w: 700, h: 300 }, layoutDisplay: 'grid', styles: { display: 'grid', 'grid-template-columns': values[ w ] } } } ] ) );
	const row = { node: 'n0', block: 'sgs/timeline', slot, property: 'grid-template-columns', value: JSON.stringify( values ), reason: `no-setting: no grid-template-columns setting on the root paints "${ slot }"` };
	const reads = { widths, declared: Object.fromEntries( W.map( ( w ) => [ w, { [ id ]: declared } ] ) ), sweep: { [ id ]: { 'grid-template-columns': series } } };
	const out = widthLadderWrites( { earlier: [], nodes, flat, refOf: ( n ) => n.ref, reads, db, unmapped: [ row ], calFor: () => null, scope: 'home', date: '2026-12-12', resolver: () => ( { status: 'gap', gap: 'no-setting', detail: '' } ) } );
	return { out, css: String( flat[ 0 ].attributes.sgsCustomCss ?? '' ) };
}

// The block's stylesheet for the horizontal timeline (group 3, from 768px) and the ladder's rule with its scope doubled.
async function laidOut( css, widths, { items = 4, blockFlow = true } = {} ) {
	const scoped = css.replaceAll( '&', '.u.u' );
	const block = '.sgs-timeline__list { display: grid; }' + ( blockFlow ? '@media (min-width: 768px) { .sgs-timeline--horizontal.sgs-timeline--cards-share .sgs-timeline__list { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); } }' : '' );
	const html = `<style>body{margin:0}${ block } .sgs-timeline__entry{min-width:0;height:40px}${ scoped }</style><div class="u sgs-timeline--horizontal sgs-timeline--cards-share"><div class="sgs-timeline__list">${ '<div class="sgs-timeline__entry"></div>'.repeat( items ) }</div></div>`;
	const page = await browser.newPage();
	const seen = {};
	for ( const w of widths ) {
		await page.setViewportSize( { width: w, height: 800 } );
		await page.setContent( html );
		seen[ w ] = await page.evaluate( () => {
			const cs = getComputedStyle( document.querySelector( '.sgs-timeline__list' ) );
			const tops = new Set( [ ...document.querySelectorAll( '.sgs-timeline__entry' ) ].map( ( e ) => Math.round( e.getBoundingClientRect().top ) ) );
			return { tracks: cs.gridTemplateColumns.split( ' ' ).length, rows: tops.size };
		} );
	}
	await page.close();
	return seen;
}

test( 'MUST FAIL: the Indus timeline lays four cards as 1 column of four rows, 2 columns of two rows and 4 in one row at 375, 768 and 1440', async () => {
	const { out, css } = ladder( { values: { 375: px( 375 ), 768: px( 768 ), 1440: px( 1440 ) } } );
	assert.deepEqual( out.unmapped, [] );
	assert.equal( ( css.match( /grid-auto-flow: row;/g ) || [] ).length, 3, css );
	assert.match( css, /& \.sgs-timeline__list \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); grid-auto-flow: row; \}/, css );
	const seen = await laidOut( css, [ 375, 600, 767, 768, 1023, 1024, 1440 ] );
	assert.deepEqual( seen, {
		375: { tracks: 1, rows: 4 }, 600: { tracks: 1, rows: 4 }, 767: { tracks: 1, rows: 4 },
		768: { tracks: 2, rows: 2 }, 1023: { tracks: 2, rows: 2 },
		1024: { tracks: 4, rows: 1 }, 1440: { tracks: 4, rows: 1 },
	} );
} );

test( 'the block\'s own column flow is what puts the cards in one row at 768 without the companion declaration (the measured failure)', async () => {
	const { css } = ladder( { values: { 375: px( 375 ), 768: px( 768 ), 1440: px( 1440 ) } } );
	const seen = await laidOut( css.replaceAll( ' grid-auto-flow: row;', '' ), [ 768 ] );
	assert.deepEqual( seen[ 768 ], { tracks: 4, rows: 1 }, 'the two stated tracks plus two implicit columns: the four cards in one row' );
} );

test( 'real input (Mama\'s build-your-zookie tiles): three equal tracks at every width is one rule, with the row flow', () => {
	const tiles = { 375: '91.6562px 91.6719px 91.6562px', 768: '202.656px 202.672px 202.672px', 1440: '189.625px 189.625px 189.625px' };
	const { out, css } = ladder( { values: tiles, series: null, slot: '' } );
	assert.deepEqual( out.unmapped, [] );
	assert.equal( ( css.match( /@media/g ) || [] ).length, 1, css );
	assert.match( css, /repeat\(3, minmax\(0, 1fr\)\); grid-auto-flow: row;/, css );
} );

test( 'control: a draft that declares another flow at a width keeps the block\'s own (no companion declaration)', () => {
	const { css } = ladder( { values: { 375: px( 375 ), 768: px( 768 ), 1440: px( 1440 ) }, declared: { 'grid-auto-flow': 'column' } } );
	assert.match( css, /repeat\(2, minmax\(0, 1fr\)\)/ );
	assert.doesNotMatch( css, /grid-auto-flow/, css );
} );

test( 'control: tracks that are not proportions (a content-sized track) get no flow declaration', () => {
	const { css } = ladder( { values: { 375: 'none', 768: '200px 300px', 1440: '200px 300px 400px' }, series: null } );
	assert.doesNotMatch( css, /grid-auto-flow/, css );
} );
