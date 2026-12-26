// A row of items that scrolls sideways and snaps (lib/fill-scroll-row.mjs, Spec 48 FR-48-1, R-47-3): a draft slider (a grid
// flowing by column with a share-of-the-row track, or a non-wrapping flex row whose items each take a share) is the block's
// "Scroll sideways" setting per device plus the item-width setting, with no Custom CSS for the flow, the track or the overflow.
// Unit rules first, then through fillTree with the real framework database and sgs/container's two settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rowWidth, scrollSettings } from '../lib/fill-scroll-row.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const DEFAULT = { display: 'grid', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'font-weight': '400', 'line-height': '24px', 'grid-auto-flow': 'row', 'grid-auto-columns': 'auto', 'overflow-x': 'visible', 'scroll-snap-type': 'none' };
const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
const cal = { 'sgs/container': { block: 'sgs/container', elements: { '': tiers( DEFAULT ) }, settings: {}, discovered: {} } };

const ROW = { 'overflow-x': 'auto', 'scroll-snap-type': 'x mandatory' };
const GRID_ROW = { ...ROW, display: 'grid', 'grid-auto-flow': 'column', 'grid-auto-columns': '76%' };
const FLEX_ROW = { ...ROW, display: 'flex', 'flex-direction': 'row', 'flex-wrap': 'nowrap' };

test( 'scrollSettings: the two per-device settings the database ties to overflow-x and flex, on one block', () => {
	assert.deepEqual( scrollSettings( db, 'sgs/container' ), { on: 'scrollSideways', width: 'scrollItemWidth' } );
	assert.equal( scrollSettings( db, 'sgs/text' ), null, 'a block with no scroll row setting' );
} );

test( 'scrollSettings: a block whose per-device layout choice offers `scroll` switches the row on through it, with its edge setting', () => {
	assert.deepEqual( scrollSettings( db, 'sgs/gallery' ), { on: 'layout', width: 'scrollItemWidth', onValue: 'scroll', offValue: 'grid', inset: 'scrollInset' } );
} );

test( 'rowWidth: a column-flowing grid or a non-wrapping flex row that scrolls and snaps along x; its items\' share', () => {
	assert.equal( rowWidth( GRID_ROW, [] ), '76%' );
	assert.equal( rowWidth( FLEX_ROW, [ { styles: { 'flex-basis': '80%' } }, { styles: { 'flex-basis': '80%' } } ] ), '80%' );
	assert.equal( rowWidth( { ...GRID_ROW, 'grid-auto-columns': 'calc(50% - 11px)' }, [] ), 'calc(50% - 11px)', 'a declared track the setting cannot hold is still read, for the caller to refuse' );
} );

test( 'negative controls: rowWidth is null with no scrolling, no snap, a row-flowing grid, a wrapping flex row, or items of different basis', () => {
	assert.equal( rowWidth( { ...GRID_ROW, 'overflow-x': 'visible' }, [] ), null, 'it does not scroll' );
	assert.equal( rowWidth( { ...GRID_ROW, 'scroll-snap-type': 'none' }, [] ), null, 'it does not snap along x' );
	assert.equal( rowWidth( { ...GRID_ROW, 'scroll-snap-type': 'y mandatory' }, [] ), null, 'it snaps on the other axis' );
	assert.equal( rowWidth( { ...GRID_ROW, 'grid-auto-flow': 'row' }, [] ), null, 'a grid flowing by row' );
	assert.equal( rowWidth( { ...FLEX_ROW, 'flex-wrap': 'wrap' }, [ { styles: { 'flex-basis': '80%' } } ] ), null );
	assert.equal( rowWidth( { ...FLEX_ROW }, [ { styles: { 'flex-basis': '80%' } }, { styles: { 'flex-basis': '60%' } } ] ), null, 'items of different basis' );
	assert.equal( rowWidth( { ...FLEX_ROW }, [ { styles: { 'flex-basis': 'auto' } } ] ), null, 'items that size themselves' );
	assert.equal( rowWidth( { ...ROW, display: 'block' }, [] ), null );
} );

// A container (the draft element `.row`) holding four text blocks; `styleAt( w )` is the root's computed styles at each width.
const SKEL = [ { name: 'sgs/container', draftRef: '.row', attributes: {}, innerBlocks: [ 1, 2, 3, 4 ].map( ( i ) => ( { name: 'sgs/text', draftRef: `.c${ i }`, attributes: { text: `Item ${ i }` } } ) ) } ];
function run( styleAt, { kidStyle = () => ( {} ), skel = SKEL, only = THREE } = {} ) {
	const rect = ( x, y, w, h ) => ( { rect: { x, y, w, h }, inFlow: true } );
	const widths = Object.fromEntries( only.map( ( w ) => [ w, {
		'0:': { ...rect( 0, 0, w, 300 ), styles: { ...DEFAULT, ...styleAt( w ) } },
		...Object.fromEntries( [ 1, 2, 3, 4 ].map( ( i ) => [ `${ i }:`, { ...rect( 20 + ( i - 1 ) * 280, 0, 260, 200 ), styles: { ...DEFAULT, display: 'block', ...kidStyle( w ) } } ] ) ),
	} ] ) );
	// The properties the draft's code declares on the row at each width (Fill judges them beyond its own list).
	const declared = Object.fromEntries( only.map( ( w ) => [ w, { '0:': Object.fromEntries( [ 'grid-auto-flow', 'grid-auto-columns', 'overflow-x', 'scroll-snap-type' ].map( ( p ) => [ p, { ...DEFAULT, ...styleAt( w ) }[ p ] ] ) ) } ] ) );
	const tree = cleanTree( skel );
	addRefs( tree, 'fx' );
	const out = fillTree( { tree, nodes: skeletonNodes( skel ), reads: { widths, declared, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => cal[ b ] ?? null, ledger: [], ledgerStates: [], rawSnapshot: null, origin: 'http://127.0.0.1:1' } );
	return { tree, ...out };
}
const slider375 = ( w ) => ( 375 === w ? GRID_ROW : {} );
const writes = ( r ) => r.writes.filter( ( x ) => 'scroll-row' === x.how );
const rows = ( r, prop ) => r.unmapped.filter( ( u ) => prop === u.property && '' === ( u.slot ?? '' ) );

test( 'MUST FAIL THROUGH FILL: a grid that flows by column at 375 only is scrollSideways { mobile: on } and scrollItemWidth { mobile: 76% }', () => {
	const r = run( slider375 );
	assert.deepEqual( r.tree[ 0 ].attributes.scrollSideways, { mobile: 'on' }, 'desktop and tablet stay off (the default)' );
	assert.deepEqual( r.tree[ 0 ].attributes.scrollItemWidth, { mobile: '76%' } );
	assert.deepEqual( writes( r ).map( ( w ) => w.attr ).sort(), [ 'scrollItemWidth', 'scrollSideways' ] );
	for ( const prop of [ 'grid-auto-flow', 'grid-auto-columns', 'overflow-x', 'scroll-snap-type' ] ) {
		assert.equal( rows( r, prop ).length, 0, `${ prop } is no unmapped row` );
		assert.equal( r.settled.filter( ( s ) => prop === s.property && 'held-by-setting' === s.reason ).length, 1, `${ prop } is settled as held by the setting` );
	}
	assert.equal( r.unread.some( ( u ) => /scrollSideways|scrollItemWidth/.test( JSON.stringify( u ) ) ), false, 'both settings are judged' );
} );

test( 'MUST FAIL THROUGH FILL: a non-wrapping flex row whose items each take 80% at 375 and 768 is on at tablet and mobile (desktop-first cascade)', () => {
	const r = run( ( w ) => ( 1440 === w ? {} : FLEX_ROW ), { kidStyle: ( w ) => ( 1440 === w ? {} : { 'flex-basis': '80%' } ) } );
	assert.deepEqual( r.tree[ 0 ].attributes.scrollSideways, { tablet: 'on' }, 'mobile inherits the tablet tier' );
	assert.deepEqual( r.tree[ 0 ].attributes.scrollItemWidth, { tablet: '80%' } );
} );

test( 'MUST FAIL THROUGH FILL: a draft that scrolls at desktop and not below is { desktop: on, tablet: off }, and a width that changes per tier is written per tier', () => {
	const r = run( ( w ) => ( 1440 === w ? { ...GRID_ROW, 'grid-auto-columns': '33%' } : 768 === w ? {} : { ...GRID_ROW, 'grid-auto-columns': '86%' } ) );
	assert.deepEqual( r.tree[ 0 ].attributes.scrollSideways, { desktop: 'on', tablet: 'off', mobile: 'on' } );
	assert.deepEqual( r.tree[ 0 ].attributes.scrollItemWidth, { desktop: '33%', mobile: '86%' } );
} );

test( 'negative controls: a grid that does not scroll, one with no snap, a calc() track and a missing width write nothing or name the gap', () => {
	assert.equal( writes( run( () => ( { 'grid-auto-flow': 'column', 'grid-auto-columns': '76%' } ) ) ).length, 0, 'no overflow-x' );
	assert.equal( writes( run( slider375, { only: [ 375, 768 ] } ) ).length, 0, 'a width unread: nothing is guessed' );
	assert.equal( writes( run( ( w ) => ( 375 === w ? { ...GRID_ROW, 'scroll-snap-type': 'none' } : {} ) ) ).length, 0, 'no snap' );
	const calc = run( ( w ) => ( 375 === w ? { ...GRID_ROW, 'grid-auto-columns': 'calc(50% - 11px)' } : {} ) );
	assert.equal( writes( calc ).length, 0 );
	assert.equal( 'scrollSideways' in ( calc.tree[ 0 ].attributes || {} ), false );
	assert.match( calc.unmapped.find( ( u ) => 'flex' === u.property )?.reason ?? '', /shape: scrollItemWidth holds a plain length or percentage/ );
	const plain = run( () => ( {} ) );
	assert.equal( writes( plain ).length, 0, 'a plain grid is no scroll row' );
	assert.equal( 'scrollSideways' in ( plain.tree[ 0 ].attributes || {} ), false );
} );

test( 'negative control: a row whose value at a width the draft does not scroll is not the block default is left as its own row', () => {
	const r = run( ( w ) => ( 375 === w ? GRID_ROW : 768 === w ? { 'grid-auto-flow': 'dense' } : {} ) );
	assert.deepEqual( r.tree[ 0 ].attributes.scrollSideways, { mobile: 'on' } );
	assert.equal( rows( r, 'grid-auto-flow' ).length, 1, 'dense at 768 is no default: the row stays' );
	assert.equal( rows( r, 'grid-auto-columns' ).length, 0, 'negative control: auto at 768 is the default, so that row is held' );
} );


test( 'MUST FAIL THROUGH FILL: a snap type the draft keeps at a width where the box does not scroll is inert, so the snap row is still held', () => {
	const r = run( ( w ) => ( 375 === w ? GRID_ROW : { 'scroll-snap-type': 'x mandatory' } ) );
	assert.equal( rows( r, 'scroll-snap-type' ).length, 0 );
	assert.equal( r.settled.filter( ( s ) => 'scroll-snap-type' === s.property && 'held-by-setting' === s.reason ).length, 1 );
	const live = run( ( w ) => ( 375 === w ? GRID_ROW : 768 === w ? { 'overflow-x': 'auto', 'scroll-snap-type': 'x mandatory' } : {} ) );
	assert.equal( rows( live, 'scroll-snap-type' ).length, 1, 'negative control: a snap on a box that does scroll at 768 (a plain grid, no row) is not inert' );
} );

test( 'MUST FAIL THROUGH FILL: a gallery swipe row at 375 is layout { mobile: scroll } with its item width and edge padding, and no side padding of its own', () => {
	const skel = [ { name: 'sgs/gallery', draftRef: '.row', attributes: {} } ];
	const strip = ( w ) => ( 375 === w ? { ...GRID_ROW, 'grid-auto-columns': '44%', 'padding-left': '20px', 'padding-right': '20px' } : {} );
	cal[ 'sgs/gallery' ] = { block: 'sgs/gallery', elements: { '': tiers( { ...DEFAULT, 'padding-left': '0px', 'padding-right': '0px' } ) }, settings: {}, discovered: {} };
	const r = run( strip, { skel } );
	const at = r.tree[ 0 ].attributes;
	assert.deepEqual( at.layout, { mobile: 'scroll' } );
	assert.deepEqual( at.scrollItemWidth, { mobile: '44%' } );
	assert.deepEqual( at.scrollInset, { mobile: '20px' } );
	assert.equal( at.padding?.mobile?.left ?? null, null, 'the row\'s edge setting holds the side padding' );
} );

test( 'MUST FAIL THROUGH FILL: a swipe row whose draft declares no scroll padding rests its cards at the screen edge (scrollInsetFlush); one that declares it does not', () => {
	const skel = [ { name: 'sgs/gallery', draftRef: '.row', attributes: {} } ];
	const strip = ( scrollPadding ) => ( w ) => ( 375 === w ? { ...GRID_ROW, 'grid-auto-columns': '44%', 'padding-left': '20px', 'padding-right': '20px', 'scroll-padding-left': scrollPadding } : {} );
	cal[ 'sgs/gallery' ] = { block: 'sgs/gallery', elements: { '': tiers( { ...DEFAULT, 'padding-left': '0px', 'padding-right': '0px' } ) }, settings: {}, discovered: {} };
	assert.equal( run( strip( 'auto' ), { skel } ).tree[ 0 ].attributes.scrollInsetFlush, true );
	assert.equal( run( strip( '20px' ), { skel } ).tree[ 0 ].attributes.scrollInsetFlush, undefined );
} );
