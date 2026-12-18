// a burger button the draft declares no width for (its box shrinks to its content: 38px at 375, 83.5px at 768
// where the word shows) keeps the block's 44px minimum, because lib/fill-dimensions.mjs::dimensionWrites settled the used width as a
// used-size and writes no burgerWidth. Wanted: burgerWidth 'auto' per device where the draft declares no width and its box is smaller
// than the block's 44px, never 0 and never the used pixel width. Real framework database, no setting record needed (the row is the
// resolver's used-value row for the burger slot).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { dimensionWrites } from '../lib/fill-dimensions.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const BURGER = '.sgs-nav-bar-menu__toggle-wrap > .sgs-nav-bar-menu__burger';
// The block's own calibration, as the route reads it for each client (the burger's min-width paint is the 44px floor).
const calOf = ( client ) => loadCalibration( FIXTURE_RECORDS, 'sgs/nav-bar-menu', client );
const WIDTHS = [ 375, 768, 1440 ];
const run = ( { declared = {}, boxes, value, client = 'eye-care-ward-end', cal = calOf( client ), noRow = false } ) => {
	const flat = [ { name: 'sgs/nav-bar-menu', attributes: { className: 'cr-ref-h-0' } } ];
	const nodes = [ { index: 0, name: 'sgs/nav-bar-menu', parent: null, targets: [ { id: '0:', slot: '', finder: { tpl: 'Root/1#0' } }, { id: `0:${ BURGER }`, slot: BURGER, finder: { tpl: 'Root/9#0' } } ] } ];
	const widths = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { '0:': { rect: { x: 0, y: 0, w: w, h: 80 }, styles: {} }, [ `0:${ BURGER }` ]: boxes[ w ] ? { rect: { x: 0, y: 0, w: boxes[ w ], h: 44 }, styles: { width: `${ boxes[ w ] }px` } } : { rect: { x: 0, y: 0, w: 0, h: 0 }, styles: { display: 'none', width: 'auto' }, box: { x: 0, y: 0, w: 0, h: 0 } } } ] ) );
	const reads = { widths, declared: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { [ `0:${ BURGER }`]: declared[ w ] ?? {} } ] ) ) };
	const row = { node: 'cr-ref-h-0', slot: BURGER, property: 'width', value: value ?? JSON.stringify( Object.fromEntries( WIDTHS.map( ( w ) => [ w, `${ boxes[ w ] }px` ] ) ) ), reason: 'used-value: width is the box\'s used size, not a declared value' };
	const res = dimensionWrites( { nodes, flat, refOf: ( n ) => n.attributes.className, reads, db, unmapped: noRow ? [] : [ row ], calFor: () => cal, scope: 'header', date: '2026-12-12' } );
	return { attrs: flat[ 0 ].attributes, res };
};
// The draft's boxes in Eye Care's header (copied from the draft read): the content-sized burger is 38px at 375 and 83.5px
// where the word shows.
const EYE = { 375: 38, 768: 83.5, 1440: 83.5 };

test( 'a content-sized burger box (no declared width, 38px against the block\'s 44px floor) releases the floor with burgerWidth auto at that device only', () => {
	const { attrs, res } = run( { boxes: EYE } );
	assert.deepEqual( attrs.burgerWidth, { mobile: 'auto' }, `burgerWidth: ${ JSON.stringify( attrs.burgerWidth ) } (unmapped: ${ JSON.stringify( res.unmapped?.map( ( u ) => u.reason ) ) })` );
	assert.ok( ! /38/.test( JSON.stringify( attrs.burgerWidth ) ), 'never the used pixel width' );
} );

test( 'the box the draft shows at 768 (83.5px, the word shown) and 1440 sits above the floor, so no width is written for them', () => {
	const { attrs } = run( { boxes: EYE } );
	assert.equal( attrs.burgerWidth?.tablet, undefined );
	assert.equal( attrs.burgerWidth?.desktop, undefined );
} );

test( 'a narrower content-sized box at every device (30px) writes auto at every device (the tablet tier inherits the desktop one)', () => {
	const { attrs } = run( { boxes: { 375: 30, 768: 30, 1440: 30 } } );
	assert.deepEqual( attrs.burgerWidth, { desktop: 'auto', mobile: 'auto' } );
} );

test( 'control: a burger the draft declares a width for (48px, as Mama\'s draft does) is not released: the row is left to the declared-width rules', () => {
	const declared = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { width: '48px' } ] ) );
	const { attrs, res } = run( { boxes: { 375: 48, 768: 48, 1440: 48 }, declared, client: 'indus-foods' } );
	assert.equal( attrs.burgerWidth, undefined );
	assert.equal( res.unmapped.length, 1 );
} );

test( 'control: a declared width below the floor (38px) is the draft\'s width, never released to auto', () => {
	const declared = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { width: '38px' } ] ) );
	const { attrs } = run( { boxes: { 375: 38, 768: 38, 1440: 38 }, declared } );
	assert.ok( ! JSON.stringify( attrs.burgerWidth ?? {} ).includes( 'auto' ) );
} );

test( 'control: a declared minimum width below the floor keeps the box from being released (the draft sets it)', () => {
	const declared = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { 'min-width': '38px' } ] ) );
	const { attrs } = run( { boxes: { 375: 38, 768: 38, 1440: 38 }, declared } );
	assert.equal( attrs.burgerWidth, undefined );
} );

test( 'control: Indus\'s burger (44px box, no declared width) is at the floor, so nothing is written', () => {
	const { attrs } = run( { boxes: { 375: 44, 768: 44, 1440: 44 }, client: 'indus-foods' } );
	assert.equal( attrs.burgerWidth, undefined );
} );

test( 'control: a block with no calibrated minimum width on the element has no floor to release, so nothing is written', () => {
	const { attrs } = run( { boxes: EYE, cal: { elements: {} } } );
	assert.equal( attrs.burgerWidth, undefined );
} );

// Fill settles the used width of a box whose draft declares no width as a used size (lib/fill-resolve-element.mjs), so in a real run the
// dimension pass is handed no row for the burger and the floor stayed (Eye Care's burger drew 44px against the draft's 38px).
test( 'MUST FAIL: no row at all (the used width was settled by Fill): a content-sized burger below the floor still releases it', () => {
	const { attrs } = run( { boxes: EYE, noRow: true } );
	assert.deepEqual( attrs.burgerWidth, { mobile: 'auto' }, JSON.stringify( attrs.burgerWidth ) );
	// negative controls: at the floor, a declared width, a declared minimum, and a part with no calibrated floor write nothing
	assert.equal( run( { boxes: { 375: 44, 768: 44, 1440: 44 }, noRow: true } ).attrs.burgerWidth, undefined );
	const declared = ( prop ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, { [ prop ]: '38px' } ] ) );
	assert.equal( run( { boxes: { 375: 38, 768: 38, 1440: 38 }, declared: declared( 'width' ), noRow: true } ).attrs.burgerWidth, undefined );
	assert.equal( run( { boxes: { 375: 38, 768: 38, 1440: 38 }, declared: declared( 'min-width' ), noRow: true } ).attrs.burgerWidth, undefined );
	assert.equal( run( { boxes: EYE, cal: { elements: {} }, noRow: true } ).attrs.burgerWidth, undefined );
} );

// A part the draft does not draw at a width (display none, a 0x0 box) is no content-sized box there: its zero width is no size to release the floor for.
test( 'MUST FAIL: a burger hidden at a width (display none, 0x0) is not released there: only the widths where it is drawn small write auto', () => {
	const { attrs } = run( { boxes: { 375: 38, 768: 83.5, 1440: 0 }, noRow: true } );
	assert.deepEqual( attrs.burgerWidth, { mobile: 'auto' }, JSON.stringify( attrs.burgerWidth ) );
	assert.equal( run( { boxes: { 375: 0, 768: 0, 1440: 0 }, noRow: true } ).attrs.burgerWidth, undefined, 'hidden at every width: nothing to release' );
} );

// The draft's own size declarations keep the floor: any declared size of the box, not only width and min-width, is a size the release must not override.
test( 'MUST FAIL: a declared flex-basis, flex, inline-size, min-inline-size or aspect-ratio keeps the floor (nothing released)', () => {
	const small = { 375: 38, 768: 38, 1440: 38 };
	const declaring = ( prop, value ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, { [ prop ]: value } ] ) );
	for ( const [ prop, value ] of [ [ 'flex-basis', '38px' ], [ 'flex', '0 0 38px' ], [ 'inline-size', '38px' ], [ 'min-inline-size', '38px' ], [ 'aspect-ratio', '1 / 1' ] ] ) {
		assert.equal( run( { boxes: small, declared: declaring( prop, value ), noRow: true } ).attrs.burgerWidth, undefined, `${ prop }: ${ value } is the draft's size` );
	}
	// the controls: the same properties left open (auto) release the floor as before
	const open = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { 'flex-basis': 'auto', flex: 'none', 'inline-size': 'auto', 'min-inline-size': 'auto', 'aspect-ratio': 'auto' } ] ) );
	assert.deepEqual( run( { boxes: small, declared: open, noRow: true } ).attrs.burgerWidth, { desktop: 'auto', mobile: 'auto' } );
} );
