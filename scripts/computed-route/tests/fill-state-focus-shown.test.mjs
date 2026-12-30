// The keyboard focus question for every hover look the finished block shows (Spec 48 FR-48-81, lib/fill-state-focus.mjs), against
// the real framework DB: a hover movement the motion layer or the button preset holds and a hover look the block already gives raise
// it with no hover setting written, and a box is asked where its hover setting also paints it while something inside has focus.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';
import { focusInside, focusSharesHover, lateFocusRests } from '../lib/fill-state-focus.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const WIDTHS = [ 375, 768, 1440 ];
const perWidth = ( v ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, v ] ) );
const setting = ( property, extra = {} ) => ( { slot: '', slots: [ '' ], reaches: [ '' ], property, state: null, forms: [], transform: null, reachedAt: WIDTHS, effects: [], variants: [ 0 ], ...extra } );
const look = ( states, declared ) => ( { states, declared, rendered: declared } );
const rests = ( r ) => r.writes.filter( ( w ) => 'sgsFocusRests' === w.attr ).map( ( w ) => [ w.node, w.after, w.prop ] );

// blocks: [ { name, attributes, looks, snap, children } ], one root target each; the first is the tree's root.
const run = ( blocks, cals ) => {
	const flat = blocks.map( ( b, i ) => ( { name: b.name, attributes: { className: `cr-ref-x-${ i }`, ...b.attributes }, innerBlocks: [] } ) );
	blocks.forEach( ( b, i ) => ( b.children || [] ).forEach( ( c ) => flat[ i ].innerBlocks.push( flat[ c ] ) ) );
	const nodes = blocks.map( ( b, index ) => ( { index, name: b.name, targets: [ { id: `t${ index }`, slot: '' } ], children: b.children || [] } ) );
	const reads = {
		states: perWidth( { looks: Object.fromEntries( blocks.map( ( b, i ) => [ `t${ i }`, b.looks || [] ] ) ) } ),
		widths: perWidth( Object.fromEntries( blocks.map( ( b, i ) => [ `t${ i }`, b.snap ] ) ) ),
	};
	return fillStates( { tree: [ flat[ 0 ] ], nodes, reads, calFor: ( name ) => cals[ name ], db, snapshot } );
};

const link = ( styles = {} ) => ( { tag: 'a', href: '/x', styles: { transform: 'none', ...styles } } );
const buttonCal = { elements: { '': {} }, settings: { colourText: setting( 'color' ), colourTextHover: setting( 'color', { state: 'hover' } ) } };
const lift = { transform: 'scale(1.05) translateY(-2px)' };
const button = ( looks, snap = link(), attributes = {} ) => run( [ { name: 'sgs/button', attributes, looks, snap } ], { 'sgs/button': buttonCal } );

test( 'MUST FAIL: a hover movement no setting is written for keeps the resting look on keyboard focus where the draft does', () => {
	const r = button( [ look( [ 'hover' ], lift ) ] );
	assert.ok( ! r.writes.some( ( w ) => 'hover' === w.state ), 'no hover setting is written for it here' );
	assert.deepEqual( rests( r ), [ [ 'cr-ref-x-0', true, 'transform' ] ] );
} );

test( 'a held movement asks nothing where the draft moves on focus too, where nothing moves, and on an element that never takes focus', () => {
	assert.deepEqual( rests( button( [ look( [ 'hover' ], lift ), look( [ 'focus-visible' ], { transform: 'scale(1.1)' } ) ] ) ), [], 'the draft has its own focus movement' );
	assert.deepEqual( rests( button( [ look( [ 'hover' ], { transform: 'none' } ) ] ) ), [], 'the hover rests' );
	assert.deepEqual( rests( button( [ look( [ 'hover' ], lift ) ], { tag: 'span', styles: { transform: 'none' } } ) ), [], 'a plain element' );
} );

test( 'MUST FAIL: a hover look a resting setting draws by itself (the underline sweep), judged equal and not written, asks the same question', () => {
	const cal = { elements: { '': {} }, settings: { linkUnderline: setting( 'text-decoration-line' ) } };
	const rest = { 'text-decoration-line': 'none', 'background-image': 'linear-gradient(rgb(1, 2, 3), rgb(1, 2, 3))', 'background-size': '0% 2px', 'transition-property': 'background-size', 'transition-duration': '0.3s' };
	const swept = ( states ) => run( [ { name: 'sgs/button', attributes: { linkUnderline: 'sweep' }, looks: states.map( ( s ) => look( [ s ], { 'background-size': '100% 2px' } ) ), snap: link( rest ) } ], { 'sgs/button': cal } );
	const r = swept( [ 'hover' ] );
	assert.ok( ! r.writes.some( ( w ) => 'hover' === w.state ), 'nothing is written for the hover' );
	assert.deepEqual( rests( r ), [ [ 'cr-ref-x-0', true, 'background-size' ] ] );
	assert.deepEqual( rests( swept( [ 'hover', 'focus-visible' ] ) ), [], 'the draft grows the line on focus too' );
} );

const cardCal = { elements: { '': {} }, settings: { shadowHover: setting( 'box-shadow', { state: 'hover' } ), shadow: setting( 'box-shadow' ) } };
const shadow = 'rgb(0, 0, 0) 8px 8px 0px 0px';
const box = { tag: 'div', styles: { 'box-shadow': 'none' } };
const card = ( inner, looks = [ look( [ 'hover' ], { 'box-shadow': shadow } ) ] ) => run( [
	{ name: 'sgs/container', looks, snap: box, children: [ 1 ] },
	{ name: 'sgs/container', snap: box, children: [ 2 ] },
	{ name: 'sgs/button', snap: inner },
], { 'sgs/container': cardCal, 'sgs/button': buttonCal } );

test( 'MUST FAIL: the hover shadow of a card keeps the resting look while a link inside it has keyboard focus, however deep it sits', () => {
	const r = card( link() );
	assert.ok( r.writes.some( ( w ) => 'shadowHover' === w.attr ), 'the hover shadow is written' );
	assert.deepEqual( rests( r ), [ [ 'cr-ref-x-0', true, 'box-shadow' ] ], 'on the card alone, not on the boxes between' );
} );

test( 'a card asks nothing where nothing inside it takes focus, or where the draft shows a look of the card on focus', () => {
	assert.deepEqual( rests( card( { tag: 'span', styles: {} } ) ), [] );
	for ( const state of [ 'focus', 'focus-visible', 'focus-within' ] ) {
		const looks = [ look( [ 'hover' ], { 'box-shadow': shadow } ), look( [ state ], { 'box-shadow': 'rgb(0, 0, 0) 2px 2px 0px 0px' } ) ];
		assert.deepEqual( rests( card( link(), looks ) ), [], state );
	}
} );

test( 'focusInside: only a setting that paints focus with hover, on the part that holds the focusable element', () => {
	const snaps = { root: { tag: 'div' }, card: { tag: 'div' }, link: { tag: 'a' }, field: { tag: 'input' } };
	const ask = ( target, targets, attrs = [ 'shadowHover' ] ) => focusInside( { db, rec: { name: 'sgs/container', targets }, target, snapOf: ( t ) => snaps[ t.id ], attrs } );
	const root = { id: 'root', slot: '' };
	const part = { id: 'card', slot: '.a' };
	assert.equal( ask( root, [ root, { id: 'link', slot: '.a > .b' } ] ), true );
	assert.equal( ask( root, [ root, { id: 'field', slot: '.a' } ] ), true, 'a form control takes focus' );
	assert.equal( ask( part, [ root, part, { id: 'link', slot: '.a > .b' } ] ), true );
	assert.equal( ask( part, [ root, part, { id: 'link', slot: '.c' } ] ), false, 'the link sits beside the part' );
	assert.equal( ask( root, [ root, { id: 'link', slot: '.a' } ], [ 'backgroundColour' ] ), false, 'a setting that paints no focus look' );
	assert.equal( ask( root, [ root, { id: 'link', slot: '.a' } ], [ 'backgroundColourHover' ] ), false, 'a fill on the box itself paints its own focus alone' );
	assert.match( focusSharesHover( { drafts: new Map(), prop: 'box-shadow', snap: snaps.root, attrs: [ 'shadowHover' ], inside: true } ), /:has\(:focus-visible\)/ );
} );

test( 'MUST FAIL: a link the block prints itself, which the draft read names no element for, counts as something inside the card', () => {
	const cardOf = ( classes ) => run( [ { name: 'sgs/product-card', looks: [ look( [ 'hover' ], { 'box-shadow': shadow } ) ], snap: box } ], { 'sgs/product-card': { elements: { '': {}, '.a > a': { 1440: { _tag: 'a' } } }, pathClasses: { '.a > a': classes }, settings: { cardShadowHover: setting( 'box-shadow', { state: 'hover' } ) } } } );
	assert.deepEqual( rests( cardOf( [ 'product-card__title-link' ] ) ), [ [ 'cr-ref-x-0', true, 'box-shadow' ] ] );
	assert.deepEqual( rests( cardOf( [] ) ), [], 'a link in the sample words of the look is not a part of the block' );
} );

test( 'MUST FAIL: a hover look a later pass writes on a card is asked the same way', () => {
	const flat = [ 0, 1 ].map( ( i ) => ( { name: i ? 'sgs/button' : 'sgs/container', attributes: { className: `cr-ref-x-${ i }` } } ) );
	const nodes = [ { index: 0, name: 'sgs/container', targets: [ { id: 't0', slot: '' } ], children: [ 1 ] }, { index: 1, name: 'sgs/button', targets: [ { id: 't1', slot: '' } ], children: [] } ];
	const reads = { states: perWidth( { looks: { t0: [ look( [ 'hover' ], { 'box-shadow': shadow } ) ] } } ), widths: perWidth( { t0: box, t1: link() } ) };
	const writes = [ { node: 'cr-ref-x-0', slot: '', state: 'hover', prop: 'box-shadow', attr: 'shadowHover', how: 'width-ladder', after: shadow } ];
	const r = lateFocusRests( { calFor: null, writes, nodes, flat, refOf: ( n ) => n.attributes.className, reads, snapOf: ( t ) => reads.widths[ 1440 ][ t.id ], db } );
	assert.deepEqual( r.writes.map( ( w ) => [ w.node, w.attr, w.after ] ), [ [ 'cr-ref-x-0', 'sgsFocusRests', true ] ] );
} );
