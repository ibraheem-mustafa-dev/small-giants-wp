// A block whose items the draft lays out on the draft element itself writes that element's container layout (tracks, flow, gaps,
// alignment) on the block's item container, never on the block's root (lib/fill-shared-element.mjs::rootTwinProps, rootDefersTo),
// and the width ladder states a grid's computed pixel tracks as proportions so a rule changes where the draft's column count does
// (lib/fill-width-ladder.mjs rung 4, lib/normalise.mjs::tracksSetting). Real case, Indus home 2026-12-12: the timeline is one grid
// element drawn as 1, 2 and 4 equal columns; Fill wrote the columns on the container round it (lib/fill-host-holds.mjs, fixed
// apart), then as a rule on the block's root, where the block has no grid (its list does), and the rule's steps came out at 768
// whatever the draft's: the pixel tracks differ at every 16px of the sweep (IN-076).
// Run: node tools/run-tests.mjs tests/fill-twin-container-layout.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { rootTwinProps, rootDefersTo, ITEM_LAYOUT } from '../lib/fill-shared-element.mjs';
import { widthLadderWrites } from '../lib/fill-width-ladder.mjs';

const db = openDb();
const WIDTHS = [ 375, 768, 1440 ];
const LIST = '.sgs-timeline__list';
const ITEM = `${ LIST } > .sgs-timeline__item:nth-of-type(1)`;
const byWidth = ( m ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, m ] ) );
const BOX = { display: 'block', 'margin-left': '0px', 'padding-top': '0px' };
const cal = {
	block: 'sgs/timeline',
	elements: { '': byWidth( BOX ), [ LIST ]: byWidth( { ...BOX, display: 'grid' } ), [ ITEM ]: byWidth( BOX ) },
	settings: { itemBackground: { slot: ITEM, slots: [ ITEM ], property: 'background-color' } },
	discovered: {}, link: {}, text: {}, presence: {},
};
const rec = { targets: [ { id: '0:', slot: '', finder: '.tl' }, { id: `0:${ LIST }`, slot: LIST, finder: '.tl' }, { id: `0:${ ITEM }`, slot: ITEM, finder: '.item' } ] };

// The timeline's columns at the read widths: one, two and four equal tracks of the draft's grid (Indus home as read).
const COLS = { 375: '335px', 768: '342px 342px', 1440: '157.719px 157.719px 157.719px 157.719px' };
const snap = ( styles ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w: 700, h: 300 }, inFlow: true, words: '', href: null } );
function fill( theCal = cal ) {
	const skeleton = [ { name: 'sgs/timeline', draftRef: '.tl', attributes: {}, draftSlots: { [ ITEM ]: '.item', [ LIST ]: '.tl' } } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fx' );
	const id = ( slot ) => nodes[ 0 ].targets.find( ( t ) => t.slot === slot ).id;
	const grid = ( w ) => ( { ...BOX, display: 'grid', 'grid-template-columns': COLS[ w ], 'row-gap': '24px', 'column-gap': '24px', 'align-items': 'start' } );
	const widths = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { [ id( '' ) ]: snap( grid( w ) ), [ id( LIST ) ]: snap( grid( w ) ), [ id( ITEM ) ]: snap( BOX ) } ] ) );
	const own = ( w ) => ( { display: 'grid', 'grid-template-columns': `repeat(${ COLS[ w ].split( ' ' ).length }, minmax(0, 1fr))`, 'column-gap': '24px', 'row-gap': '24px', 'align-items': 'start' } );
	const declared = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { [ id( '' ) ]: own( w ), [ id( LIST ) ]: own( w ), [ id( ITEM ) ]: {} } ] ) );
	const reads = { widths, declared, sweep: {}, origin: 'http://127.0.0.1:1' };
	return fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => theCal, fixtures: null, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
}
const rowsAt = ( out, slot, prop ) => [ ...out.unmapped.filter( ( r ) => ( r.slot ?? '' ) === slot && prop === r.property ), ...out.writes.filter( ( w ) => ( w.slot ?? '' ) === slot && prop === w.prop ) ];

test( 'MUST FAIL: the container part of a twin reads the container\'s own layout (tracks, flow, gaps, alignment) that no root setting paints', () => {
	const props = rootTwinProps( cal, rec, rec.targets[ 1 ] );
	for ( const p of [ 'grid-template-columns', 'grid-template-rows', 'grid-auto-flow', 'row-gap', 'column-gap', 'gap', 'justify-content', 'align-items', 'flex-direction', 'flex-wrap' ] ) {
		assert.ok( props.has( p ), `${ p } is the container's` );
	}
	for ( const p of [ 'margin-left', 'padding-top', 'align-self', 'justify-self', 'flex-grow', 'order', 'background-color', 'width' ] ) {
		assert.equal( props.has( p ), false, `${ p } stays the root's` );
	}
	assert.deepEqual( [ ...props ], [], 'only the family is asked, no name is listed' );
} );

test( 'MUST FAIL: the root defers the container layout to the part, and keeps what a root setting paints', () => {
	const withGap = { ...cal, settings: { ...cal.settings, gap: { slot: '', slots: [ '', LIST ], property: 'gap', state: null } } };
	const d = rootDefersTo( cal, rec, rec.targets[ 0 ] );
	assert.equal( d.slot, LIST );
	assert.ok( d.props.has( 'grid-template-columns' ) && d.props.has( 'align-items' ) );
	assert.equal( d.props.has( 'margin-left' ), false );
	const kept = rootDefersTo( withGap, rec, rec.targets[ 0 ] );
	assert.equal( kept.props.has( 'row-gap' ), false, 'a root setting paints the gap: the root keeps it' );
	assert.equal( kept.props.has( 'column-gap' ), false );
	assert.ok( kept.props.has( 'grid-template-columns' ) );
	assert.equal( rootDefersTo( cal, rec, rec.targets[ 1 ] ), null, 'only the root defers' );
} );

test( 'MUST FAIL: Fill settles the root\'s read of the columns as the part\'s and raises the row on the list, not on the root', () => {
	const out = fill();
	assert.deepEqual( rowsAt( out, '', 'grid-template-columns' ), [], `no root row: ${ JSON.stringify( rowsAt( out, '', 'grid-template-columns' ) ) }` );
	assert.ok( out.settled.some( ( s ) => '' === s.slot && 'grid-template-columns' === s.property && 'part-held' === s.reason ), 'the root leaves the tracks to the list' );
	const onList = rowsAt( out, LIST, 'grid-template-columns' );
	assert.equal( onList.length, 1, `one row on the list: ${ JSON.stringify( out.unmapped.map( ( u ) => [ u.slot, u.property ] ) ) }` );
	// The same rule covers the gap and the alignment of the items.
	for ( const p of [ 'row-gap', 'column-gap', 'align-items' ] ) {
		assert.deepEqual( rowsAt( out, '', p ), [], `${ p } is not the root's` );
	}
} );

test( 'negative control: a root setting that paints the gap keeps the gap on the root', () => {
	const withGap = { ...cal, settings: { ...cal.settings, gap: { slot: '', slots: [ '', LIST ], property: 'gap', state: null } } };
	const out = fill( withGap );
	assert.ok( [ ...out.unmapped, ...out.writes, ...out.settled ].some( ( r ) => '' === ( r.slot ?? '' ) && /gap$/.test( r.property ?? r.prop ) && 'part-held' !== r.reason ), 'the root still reads its gap' );
} );

test( 'the container layout family is no item placement: align-self, justify-self, flex-grow and order are not in it', () => {
	for ( const p of [ 'grid-template-columns', 'grid-template-areas', 'grid-auto-rows', 'gap', 'row-gap', 'justify-content', 'justify-items', 'align-content', 'align-items', 'flex-direction', 'flex-wrap', 'flex-flow', 'place-items' ] ) {
		assert.ok( ITEM_LAYOUT.test( p ), p );
	}
	for ( const p of [ 'align-self', 'justify-self', 'flex-grow', 'flex-shrink', 'flex-basis', 'order', 'display', 'width', 'padding-left', 'grid-column', 'grid-row' ] ) {
		assert.equal( ITEM_LAYOUT.test( p ), false, p );
	}
} );

// The ladder: the draft's pixel tracks as a sweep every 16px, one column below 768, two below 1024, four above; the sweep steps every 16px from 320, as the collector does.
const px = ( w ) => {
	const n = w < 768 ? 1 : w < 1024 ? 2 : 4;
	const track = Math.round( ( ( Math.min( w, 1240 ) - 40 - 24 * ( n - 1 ) ) / n ) * 1000 ) / 1000;
	return Array( n ).fill( `${ track }px` ).join( ' ' );
};
const sweep = Array.from( { length: 71 }, ( _, i ) => 320 + i * 16 ).map( ( width ) => ( { width, value: px( width ) } ) );
function ladderOf( values, { series = sweep } = {} ) {
	const flat = [ { name: 'sgs/timeline', attributes: {}, ref: 'n0' } ];
	const nodes = [ { index: 0, name: 'sgs/timeline', parent: null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'x' } ] } ];
	const widths = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { '0:': { rect: { x: 0, y: 0, w: 700, h: 300 }, layoutDisplay: 'grid', styles: { display: 'grid', 'grid-template-columns': values[ w ] } } } ] ) );
	const reads = { widths, sweep: { '0:': { 'grid-template-columns': series } } };
	const row = { node: 'n0', block: 'sgs/timeline', slot: '', property: 'grid-template-columns', value: JSON.stringify( values ), reason: 'no-setting: no grid-template-columns setting on the root paints "" (candidates: entryWidth)' };
	const out = widthLadderWrites( { earlier: [], nodes, flat, refOf: ( n ) => n.ref, reads, db, unmapped: [ row ], calFor: () => null, scope: 'home', date: '2026-12-12', resolver: () => ( { status: 'gap', gap: 'no-setting', detail: '' } ) } );
	return { out, css: String( flat[ 0 ].attributes.sgsCustomCss ?? '' ) };
};

test( 'MUST FAIL: the ladder writes the grid\'s columns as proportions with the draft\'s own steps (768 and 1024), never px tracks snapped to 768', () => {
	const { out, css } = ladderOf( { 375: px( 375 ), 768: px( 768 ), 1440: px( 1440 ) } );
	assert.deepEqual( out.unmapped, [], 'the row is written' );
	assert.equal( ( css.match( /@media/g ) || [] ).length, 3, css );
	assert.match( css, /@media \(max-width: 767px\) \{ & \{ grid-template-columns: repeat\(1, minmax\(0, 1fr\)\); grid-auto-flow: row; \} \}/, css );
	assert.match( css, /@media \(min-width: 768px\) and \(max-width: 1023px\) \{ & \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); grid-auto-flow: row; \} \}/, css );
	assert.match( css, /@media \(min-width: 1024px\) \{ & \{ grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); grid-auto-flow: row; \} \}/, css );
	assert.doesNotMatch( css, /\d+(?:\.\d+)?px \d+(?:\.\d+)?px/, 'no pixel track list' );
} );

test( 'a grid that is one count at every width is one rule value, not three', () => {
	const same = ( w ) => Array( 3 ).fill( `${ w < 768 ? 100 : 200 }px` ).join( ' ' );
	const { out, css } = ladderOf( { 375: same( 375 ), 768: same( 768 ), 1440: same( 1440 ) }, { series: null } );
	assert.deepEqual( out.unmapped, [] );
	assert.equal( ( css.match( /@media/g ) || [] ).length, 1, css );
	assert.match( css, /repeat\(3, minmax\(0, 1fr\)\)/ );
} );

test( 'control: tracks that are not proportions (an implicit none, a track the draft sizes by content) stay as the draft read them', () => {
	const { out, css } = ladderOf( { 375: 'none', 768: '200px 300px', 1440: '200px 300px 400px' }, { series: null } );
	assert.deepEqual( out.unmapped, [] );
	assert.doesNotMatch( css, /repeat\(1, minmax/, css );
} );

test( 'control: another property keeps its own values through the ladder (a padding-free justify-content)', () => {
	const flat = [ { name: 'sgs/timeline', attributes: {}, ref: 'n0' } ];
	const nodes = [ { index: 0, name: 'sgs/timeline', parent: null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'x' } ] } ];
	const widths = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { '0:': { rect: { x: 0, y: 0, w: 700, h: 300 }, layoutDisplay: 'flex', styles: { display: 'flex' } } } ] ) );
	const row = { node: 'n0', block: 'sgs/timeline', slot: '', property: 'justify-content', value: '{"375":"center","768":"center","1440":"flex-end"}', reason: 'no-setting: no justify-content setting on the root paints ""' };
	widthLadderWrites( { earlier: [], nodes, flat, refOf: ( n ) => n.ref, reads: { widths, sweep: {} }, db, unmapped: [ row ], calFor: () => null, scope: 'home', date: '2026-12-12', resolver: () => ( { status: 'gap', gap: 'no-setting', detail: '' } ) } );
	assert.match( String( flat[ 0 ].attributes.sgsCustomCss ?? '' ), /justify-content: center/ );
} );
