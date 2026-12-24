// An enum setting spelt in the logical alignment keywords (start / center / end) holds a draft's `flex-start` or
// `flex-end` where the two align to the same edge (lib/css-equivalence/keywords.mjs, used by lib/resolve.mjs::formatValue):
// the draft's own display, flex-wrap and flex-direction decide it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { resolve } from '../lib/resolve.mjs';
import { alignmentCanon, sameAlignment, sideWord } from '../lib/css-equivalence/keywords.mjs';

const db = openDb();
const ICON = '.sgs-nav-bar-menu__toggle-wrap > .sgs-nav-bar-menu__burger > .sgs-nav-bar-menu__burger-icon';
const calibration = { settings: { burgerBarAlign: { slot: ICON, slots: [ ICON ], property: 'align-items' } } };
const every = ( v ) => ( { 375: v, 768: v } );
const column = { display: every( 'flex' ), 'flex-direction': every( 'column' ), 'flex-wrap': every( 'nowrap' ) };
const ask = ( value, siblings ) => resolve( { block: 'sgs/nav-bar-menu', slot: ICON, prop: 'align-items', perWidth: every( value ), siblings }, { db, snapshot: null, calibration } );

test( 'MUST FAIL: a draft flex-end on a flex column is the setting\'s end', () => {
	const r = ask( 'flex-end', column );
	assert.equal( r.gap, undefined, r.detail );
	assert.deepEqual( r.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'burgerBarAlign', 'end' ] ] );
} );

test( 'MUST FAIL: a draft flex-start is the setting\'s start', () => {
	const r = ask( 'flex-start', column );
	assert.equal( r.gap, undefined, r.detail );
	assert.deepEqual( r.writes.map( ( w ) => w.value ), [ 'start' ] );
} );

test( 'negative control: wrap-reverse, an unread context or a block box keeps flex-end out of the enum', () => {
	assert.equal( ask( 'flex-end', { ...column, 'flex-wrap': every( 'wrap-reverse' ) } ).gap, 'shape' );
	assert.equal( ask( 'flex-end', {} ).gap, 'shape' );
	assert.equal( ask( 'flex-end', { ...column, display: every( 'block' ) } ).gap, 'shape' );
	assert.equal( ask( 'center', column ).writes[ 0 ].value, 'center', 'a value the enum lists is written as it is' );
	assert.equal( ask( 'stretch', column ).gap, 'shape', 'stretch is no start, centre or end' );
} );

test( 'alignmentCanon: the main axis follows flex-direction, the cross axis flex-wrap, and a grid always agrees', () => {
	assert.equal( alignmentCanon( 'justify-content', 'flex-end', { display: 'flex', 'flex-direction': 'row' } ), 'end' );
	assert.equal( alignmentCanon( 'justify-content', 'flex-end', { display: 'flex', 'flex-direction': 'row-reverse' } ), 'flex-end' );
	assert.equal( alignmentCanon( 'justify-content', 'flex-end', { display: 'flex', 'flex-wrap': 'nowrap' } ), 'flex-end', 'the main axis needs flex-direction' );
	assert.equal( alignmentCanon( 'align-items', 'flex-start', { display: 'inline-flex', 'flex-wrap': 'wrap' } ), 'start' );
	assert.equal( alignmentCanon( 'align-content', 'flex-end', { display: 'grid' } ), 'end' );
	assert.equal( alignmentCanon( 'text-align', 'flex-end', { display: 'grid' } ), 'flex-end', 'only alignment properties' );
	assert.ok( sameAlignment( 'align-items', 'END', 'flex-end', { display: 'flex', 'flex-wrap': 'nowrap' } ) );
	assert.ok( ! sameAlignment( 'align-items', 'start', 'flex-end', { display: 'flex', 'flex-wrap': 'nowrap' } ) );
} );

test( 'alignmentCanon reversals: a reversed axis keeps the flex-* keyword, an unreversed one agrees with start and end', () => {
	const flex = ( over ) => ( { display: 'flex', 'flex-direction': 'row', 'flex-wrap': 'nowrap', ...over } );
	// row-reverse swaps main-start and main-end: flex-start is the far edge, so it is never `start`.
	assert.equal( alignmentCanon( 'justify-content', 'flex-start', flex( { 'flex-direction': 'row-reverse' } ) ), 'flex-start' );
	assert.ok( ! sameAlignment( 'justify-content', 'flex-start', 'start', flex( { 'flex-direction': 'row-reverse' } ) ) );
	// column-reverse reverses the main axis too; a plain column does not.
	assert.equal( alignmentCanon( 'justify-content', 'flex-end', flex( { 'flex-direction': 'column-reverse' } ) ), 'flex-end' );
	assert.equal( alignmentCanon( 'justify-content', 'flex-end', flex( { 'flex-direction': 'column' } ) ), 'end' );
	// A reversed direction leaves the cross axis alone: align-items follows flex-wrap only.
	assert.equal( alignmentCanon( 'align-items', 'flex-start', flex( { 'flex-direction': 'column-reverse' } ) ), 'start' );
	assert.equal( alignmentCanon( 'align-items', 'flex-start', flex( { 'flex-direction': 'row-reverse' } ) ), 'start' );
	// wrap-reverse swaps cross-start and cross-end for align-content and align-items, and not justify-content.
	assert.equal( alignmentCanon( 'align-content', 'flex-end', flex( { 'flex-wrap': 'wrap-reverse' } ) ), 'flex-end' );
	assert.equal( alignmentCanon( 'align-content', 'flex-end', flex( { 'flex-wrap': 'wrap' } ) ), 'end' );
	assert.equal( alignmentCanon( 'align-items', 'flex-start', flex( { 'flex-wrap': 'wrap-reverse' } ) ), 'flex-start' );
	assert.equal( alignmentCanon( 'justify-content', 'flex-start', flex( { 'flex-wrap': 'wrap-reverse' } ) ), 'start' );
	// direction is not read: start and flex-start both follow the writing mode (rtl puts both on the right), so only a
	// reversed axis separates them, in rtl as in ltr.
	assert.equal( alignmentCanon( 'justify-content', 'flex-start', flex( { direction: 'rtl' } ) ), 'start' );
	assert.equal( alignmentCanon( 'justify-content', 'flex-start', flex( { direction: 'rtl', 'flex-direction': 'row-reverse' } ) ), 'flex-start' );
} );

// A flex column's align-items: normal stretches its items: the drawer body's `drawerAlign` takes `stretch`, so its strips and
// buttons span the drawer as the draft's do (recheck IN-011, IN-012: the Indus drawer's call-to-action strip and button).
const BODY = '.sgs-nav-drawer__body';
const drawerCal = { settings: { drawerAlign: { slot: BODY, slots: [ BODY ], property: 'align-items' } } };
const askBody = ( value, siblings ) => resolve( { block: 'sgs/nav-drawer', slot: BODY, prop: 'align-items', perWidth: every( value ), siblings }, { db, snapshot: null, calibration: drawerCal } );

test( "MUST FAIL: a flex column's align-items normal is the drawer body's stretch", () => {
	const r = askBody( 'normal', column );
	assert.equal( r.gap, undefined, r.detail );
	assert.deepEqual( r.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'drawerAlign', 'stretch' ] ] );
	assert.equal( alignmentCanon( 'align-items', 'normal', { display: 'inline-flex' } ), 'stretch' );
} );

test( "negative control: normal on a grid, a block box or an unread context, and another property's normal, stay normal", () => {
	assert.equal( askBody( 'normal', { ...column, display: every( 'grid' ) } ).gap, 'shape' );
	assert.equal( askBody( 'normal', { ...column, display: every( 'block' ) } ).gap, 'shape' );
	assert.equal( askBody( 'normal', {} ).gap, 'shape' );
	assert.equal( alignmentCanon( 'justify-content', 'normal', { display: 'grid' } ), 'normal' );
	assert.equal( alignmentCanon( 'justify-content', 'normal', { display: 'block' } ), 'normal' );
	assert.equal( alignmentCanon( 'align-content', 'normal', { display: 'flex' } ), 'normal' );
	assert.equal( alignmentCanon( 'align-items', 'center', { display: 'flex' } ), 'center' );
} );

// A flex container's `justify-content: normal` lays its items out from the main-start edge, exactly as `flex-start` (and `start` on
// a main axis that is not reversed) does (CSS Box Alignment 3 §5.1); a grid's, and every non-flex box's, stays itself.
test( 'alignmentCanon: justify-content normal in a flex container is the start edge, as align-items normal is stretch', () => {
	const flex = ( over ) => ( { display: 'flex', 'flex-direction': 'row', 'flex-wrap': 'nowrap', ...over } );
	assert.equal( alignmentCanon( 'justify-content', 'normal', flex() ), 'start' );
	assert.ok( sameAlignment( 'justify-content', 'normal', 'flex-start', flex() ) );
	assert.ok( sameAlignment( 'justify-content', 'normal', 'start', flex( { display: 'inline-flex' } ) ) );
	assert.equal( alignmentCanon( 'justify-content', 'normal', flex( { 'flex-direction': 'row-reverse' } ) ), 'flex-start', 'a reversed main axis keeps the flex keyword' );
	assert.ok( sameAlignment( 'justify-content', 'normal', 'flex-start', flex( { 'flex-direction': 'column-reverse' } ) ) );
	assert.ok( ! sameAlignment( 'justify-content', 'normal', 'center', flex() ) );
	assert.ok( ! sameAlignment( 'justify-content', 'normal', 'flex-end', flex() ) );
	assert.equal( alignmentCanon( 'justify-content', 'normal', { display: 'grid' } ), 'normal', 'a grid keeps normal' );
	assert.equal( alignmentCanon( 'justify-content', 'normal', { display: 'block' } ), 'normal' );
	assert.equal( alignmentCanon( 'justify-content', 'normal', {} ), 'normal', 'no context read, no equivalence' );
	assert.equal( alignmentCanon( 'align-content', 'normal', flex() ), 'normal', 'only justify-content' );
} );

test( 'sideWord: a row\'s start is the setting\'s left and its end the right, swapped by a right-to-left draft', () => {
	const list = [ 'left', 'center', 'right' ];
	const row = { display: 'flex', 'flex-direction': 'row' };
	assert.equal( sideWord( 'justify-content', list, 'flex-start', row ), 'left' );
	assert.equal( sideWord( 'justify-content', list, 'flex-end', row ), 'right' );
	assert.equal( sideWord( 'justify-content', list, 'flex-start', { ...row, direction: 'rtl' } ), 'right' );
} );

test( 'negative control: a column, a reversed row or a list without side words names no side', () => {
	const list = [ 'left', 'center', 'right' ];
	assert.equal( sideWord( 'justify-content', list, 'flex-start', { display: 'flex', 'flex-direction': 'column' } ), undefined );
	assert.equal( sideWord( 'justify-content', list, 'flex-start', { display: 'flex', 'flex-direction': 'row-reverse' } ), undefined );
	assert.equal( sideWord( 'justify-content', [ 'start', 'end' ], 'flex-start', { display: 'flex', 'flex-direction': 'row' } ), undefined );
} );

test( 'MUST FAIL: an item the draft starts with `align-self: start` is the button\'s flex-start, and end its flex-end', () => {
	const at = ( value ) => resolve( { block: 'sgs/button', slot: '', prop: 'align-self', perWidth: { 375: value, 768: value, 1440: value }, siblings: {} }, { db, snapshot: null, calibration: { settings: { alignSelf: { slot: '', slots: [ '' ], property: 'align-self' } } } } );
	assert.deepEqual( at( 'start' ).writes?.map( ( w ) => [ w.attr, w.value ] ), [ [ 'alignSelf', { mobile: 'flex-start', tablet: 'flex-start', desktop: 'flex-start' } ] ] );
	assert.deepEqual( at( 'end' ).writes?.map( ( w ) => w.value ), [ { mobile: 'flex-end', tablet: 'flex-end', desktop: 'flex-end' } ] );
	assert.equal( sameAlignment( 'align-self', 'start', 'flex-end' ), false );
	assert.equal( sameAlignment( 'align-self', 'start', 'center' ), false );
} );
