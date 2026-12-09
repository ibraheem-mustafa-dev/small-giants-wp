// The last flex/stack tie rule (lib/resolve.mjs::resolveDiscovered, initialTie): when the draft's flex row states its
// direction and wrap only as initial values nothing declares (Fill leaves those to the block's own layout, so they reach the
// resolver as `initials`, lib/fill-resolve-element.mjs), they still tell the two layouts apart. A property a value records
// at another setting's default (a flex layout's `flex-wrap: wrap`, the wrap setting's block.json default on the same element)
// is that setting showing through and is no evidence. The calibration has the shape a band-less block's discovery records:
// every effect on the root. A value whose layout mode the draft contradicts (stack's column against an initial row) is no answer
// before any tie (layout-mode-contradiction.test.mjs), so stack's distinguishing effect here is one that switches no mode: it
// recorded `justify-content: center`, against the initial `normal` of a draft that declares none.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDiscovered } from '../lib/resolve.mjs';

const THREE = [ 375, 768, 1440 ];
const every = ( v ) => Object.fromEntries( THREE.map( ( w ) => [ w, v ] ) );
// sgs/trust-bar's block.json: flexWrap defaults to `wrap`.
const BLOCK = 'sgs/trust-bar';
const cal = ( settings = { flexWrap: { slot: '', slots: [ '' ], property: 'flex-wrap' } } ) => ( {
	elements: { '': every( { display: 'grid', 'flex-direction': 'row', 'flex-wrap': 'nowrap', 'justify-content': 'normal' } ) },
	settings,
	discovered: { layout: {
		display: { slots: [ '' ], values: { '': every( 'block' ), flex: every( 'flex' ), stack: every( 'flex' ) } },
		'flex-wrap': { slots: [ '' ], values: { flex: every( 'wrap' ) } },
		'justify-content': { slots: [ '' ], values: { stack: every( 'center' ) } },
	} },
} );
const pick = ( input, c = cal() ) => resolveDiscovered( { block: BLOCK, slot: '', prop: 'display', perWidth: every( 'flex' ), ...input }, c );
const ROW = { 'justify-content': every( 'normal' ), 'flex-wrap': every( 'nowrap' ) };

test( 'MUST FAIL: a flex row whose justification and wrap are unstated initial values picks flex; without them the tie stays', () => {
	assert.deepEqual( pick( { initials: ROW } ).writes, [ { attr: 'layout', value: 'flex', merge: 'replace' } ] );
	assert.equal( pick( {} ).gap, 'ambiguous', 'the siblings alone hold neither property' );
} );

test( 'MUST FAIL: a recorded effect equal to another setting\'s default on the element is no evidence', () => {
	// With no wrap setting on the root, flex-wrap counts: stack keeps the draft's nowrap, flex records wrap, and the direction
	// counts the other way, so the two stay tied.
	assert.equal( pick( { initials: ROW }, cal( {} ) ).gap, 'ambiguous' );
	// A wrap setting on another element is not the root's.
	assert.equal( pick( { initials: ROW }, cal( { flexWrap: { slot: '.x', slots: [ '.x' ], property: 'flex-wrap' } } ) ).gap, 'ambiguous' );
} );

test( 'MUST FAIL: a declared nowrap on a flex row belongs to the wrap setting and is never a vote for stack', () => {
	// Stack keeps the root's nowrap and flex records the wrap setting's default `wrap`: counted, the declared nowrap would pick stack.
	assert.deepEqual( pick( { siblings: { 'flex-wrap': every( 'nowrap' ) }, initials: { 'justify-content': every( 'normal' ) } } ).writes, [ { attr: 'layout', value: 'flex', merge: 'replace' } ] );
	assert.deepEqual( pick( { siblings: { 'flex-wrap': every( 'nowrap' ) }, initials: { 'justify-content': every( 'normal' ) } }, cal( {} ) ).writes, [ { attr: 'layout', value: 'stack', merge: 'replace' } ], 'with no wrap setting on the root the nowrap is evidence' );
	// A recorded wrap other than the wrap setting's default is the layout's own effect: it counts, so the draft's nowrap picks stack.
	const own = cal();
	own.discovered.layout[ 'flex-wrap' ].values.flex = every( 'wrap-reverse' );
	assert.deepEqual( pick( { siblings: { 'flex-wrap': every( 'nowrap' ) }, initials: { 'justify-content': every( 'normal' ) } }, own ).writes, [ { attr: 'layout', value: 'stack', merge: 'replace' } ] );
} );

test( 'a centred draft still picks stack, and evidence the earlier rules already weigh is never overturned by initials', () => {
	assert.deepEqual( pick( { siblings: { 'justify-content': every( 'center' ) }, initials: { 'flex-wrap': every( 'nowrap' ) } } ).writes, [ { attr: 'layout', value: 'stack', merge: 'replace' } ] );
	// The declared justification decides before the tie rule runs; an initial nowrap (which matches stack) changes nothing.
	assert.deepEqual( pick( { siblings: { 'justify-content': every( 'normal' ) }, initials: { 'flex-wrap': every( 'nowrap' ) } } ).writes, [ { attr: 'layout', value: 'flex', merge: 'replace' } ] );
} );

test( 'MUST FAIL: an initial read at a width the row does not cover is no evidence', () => {
	// A tablet-only row: the draft's centring at 375 says nothing about it, its normal at 768 picks flex.
	assert.deepEqual( pick( { perWidth: { 768: 'flex' }, initials: { 'justify-content': { 375: 'center', 768: 'normal' } } } ).writes, [ { attr: 'layout', value: 'flex', merge: 'replace' } ] );
} );
