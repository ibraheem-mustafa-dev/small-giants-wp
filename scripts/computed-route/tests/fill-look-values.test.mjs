// The look-switching values a node's draft rules out (lib/fill-look-values.mjs, Spec 48 R-47-5, FR-48-6): a mega panel's `cards`
// style is the one value that lays its content out as a grid, and it also fixes two columns and borders every group. Through
// fillTree with the framework database; the record below has the shape the mega panel's site look gives.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lookValues } from '../lib/fill-look-values.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const every = ( v ) => Object.fromEntries( THREE.map( ( w ) => [ w, v ] ) );
const CONTENT = '.sgs-mega-panel__content';
const GROUP = `${ CONTENT } > .sgs-mega-group`;
const BORDERS = [ 'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width' ];
const panelCal = ( { settings = {}, state = null } = {} ) => ( {
	block: 'sgs/mega-panel',
	elements: { '': every( { display: 'block' } ), [ CONTENT ]: every( { display: 'flex', 'flex-wrap': 'wrap' } ), [ GROUP ]: every( { display: 'block', ...Object.fromEntries( BORDERS.map( ( b ) => [ b, '0px' ] ) ) } ) },
	settings,
	discovered: { style: {
		display: { slots: [ CONTENT ], values: { cards: every( 'grid' ) } },
		'grid-template-columns': { slots: [ CONTENT ], values: { cards: { 375: '1fr', 768: '1fr', 1440: '1fr 1fr' } } },
		...Object.fromEntries( BORDERS.map( ( b ) => [ b, { slots: [ GROUP ], values: { cards: every( '1px' ) }, ...( state ? { state } : {} ) } ] ) ),
	} },
} );
const groupCal = { block: 'sgs/mega-group', elements: { '': every( { display: 'block' } ) }, settings: {}, discovered: {} };

// A panel whose content the draft lays out as a grid of `columns` tracks, each group with a border of `border` px.
function run( { columns = 4, border = '1px', cal = panelCal(), groups = columns } = {} ) {
	const skel = [ { name: 'sgs/mega-panel', draftRef: '.p', draftSlots: { [ CONTENT ]: '.c' }, attributes: {}, innerBlocks: Array.from( { length: groups }, ( _, i ) => ( { name: 'sgs/mega-group', draftRef: `.g${ i }`, attributes: {} } ) ) } ];
	const nodes = skeletonNodes( skel );
	const content = nodes[ 0 ].targets.find( ( t ) => CONTENT === t.slot ).id;
	const borderOf = ( i ) => Object.fromEntries( BORDERS.map( ( b ) => [ b, Array.isArray( border ) ? border[ i ] : border ] ) );
	const reads = { widths: Object.fromEntries( THREE.map( ( w ) => [ w, {
		'0:': { rect: { x: 0, y: 0, w, h: 300 }, styles: { display: 'block' }, layoutDisplay: 'block', layoutChildren: 1 },
		[ content ]: { rect: { x: 0, y: 0, w, h: 300 }, styles: { display: 'grid', 'grid-template-columns': Array( columns ).fill( '300px' ).join( ' ' ) }, layoutDisplay: 'grid', layoutChildren: groups },
		...Object.fromEntries( Array.from( { length: groups }, ( _, i ) => [ `${ i + 1 }:`, { rect: { x: i * 300, y: 0, w: 300, h: 300 }, styles: { display: 'block', ...borderOf( i ) }, layoutDisplay: 'block', layoutChildren: 1 } ] ) ),
	} ] ) ), declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' };
	// One column below the desktop, as the style's own rule has it, so only the desktop count is under test.
	[ 375, 768 ].forEach( ( w ) => ( reads.widths[ w ][ content ].styles[ 'grid-template-columns' ] = '300px' ) );
	const tree = cleanTree( skel );
	addRefs( tree, 'fx' );
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => ( { 'sgs/mega-panel': cal, 'sgs/mega-group': groupCal }[ b ] ?? null ), ledger: [], ledgerStates: [], rawSnapshot: null } );
	return { style: tree[ 0 ].attributes.style, nodes, reads, ...out };
}

test( 'MUST FAIL: a grid of four joined tiles is not given the style that fixes two columns', () => {
	const r = run( { columns: 4 } );
	assert.equal( r.style, undefined );
	assert.ok( r.unmapped.some( ( u ) => 'display' === u.property && CONTENT === u.slot ), 'the grid stays a row for the passes after it' );
} );

test( 'MUST FAIL: two plain columns are not given the style that borders every group', () => {
	assert.equal( run( { columns: 2, border: '0px' } ).style, undefined );
} );

test( 'negative controls: two bordered columns take the style, and what another setting can put right, a state value or an unread group is no contradiction', () => {
	assert.equal( run( { columns: 2, border: '1px' } ).style, 'cards' );
	assert.equal( run( { columns: 2, border: [ '0px', '1px' ] } ).style, 'cards', 'one group of the two has the border' );
	assert.equal( run( { columns: 2, border: '0px', groups: 0 } ).style, 'cards', 'no group read: nothing contradicts' );
	const width = { slot: GROUP, slots: [ GROUP ], property: 'border-width', state: null, reaches: [], effects: [], forms: [], reachedAt: THREE, tiers: [ [] ] };
	assert.equal( run( { columns: 2, border: '0px', cal: panelCal( { settings: { groupBorderWidth: width } } ) } ).style, 'cards', 'a setting of the block paints the border width there' );
	assert.equal( run( { columns: 2, border: '0px', cal: panelCal( { settings: { groupBorderWidthHover: { ...width, state: 'hover' } } } ) } ).style, undefined, 'a hover setting paints no resting border' );
	assert.equal( run( { columns: 2, border: '0px', cal: panelCal( { state: 'hover' } ) } ).style, 'cards', 'a border the value draws on hover is no resting border' );
} );

test( 'lookValues: one view per node, the record itself where nothing is ruled out, and other values stay', () => {
	const r = run( { columns: 4 } );
	const cal = panelCal();
	cal.discovered.style.display.values.minimal = every( 'block' );
	const view = lookValues( r );
	const seen = view( cal, r.nodes[ 0 ] );
	assert.equal( view( cal, r.nodes[ 0 ] ), seen );
	assert.deepEqual( Object.keys( seen.discovered.style.display.values ), [ 'minimal' ] );
	assert.equal( view( cal, null ), cal );
	assert.equal( view( groupCal, r.nodes[ 1 ] ), groupCal );
	assert.equal( view( null, r.nodes[ 0 ] ), null );
} );

test( 'MUST FAIL: a value the node already holds keeps its readings, however the draft differs: it is what the page paints', () => {
	const r = run( { columns: 4 } );
	const cal = panelCal();
	const holding = { ...r.nodes[ 0 ], node: { ...r.nodes[ 0 ].node, attributes: { style: 'cards' } } };
	assert.equal( lookValues( r )( cal, holding ), cal );
	const other = { ...r.nodes[ 0 ], node: { ...r.nodes[ 0 ].node, attributes: { style: 'minimal' } } };
	assert.deepEqual( Object.keys( lookValues( r )( cal, other ).discovered.style.display.values ), [], 'a node holding another value is not offered it' );
} );
