// EC-248: a margin the draft declares `auto` (a phone card pinned to the bottom of the drawer) computes to the free space the
// draft's box had. Fill writes `auto`; Solve then wrote the draft's pixels over it (169px at 768, 81px at 375), so the clone's
// card followed its links instead of the bottom of the panel. The hold is judged per width and per side: a width whose tier does
// not hold `auto` on that side (a length, or unset) stays correctable, so a centred block's side margins are still solved.
import test from 'node:test';
import assert from 'node:assert/strict';
import { autoMarginWidths, dropAutoMarginWidths } from '../lib/solve-rows.mjs';

const W = ( ...ws ) => ws.map( String );

test( 'MUST FAIL TO WRITE PIXELS OVER AUTO: a side held as auto at a tier is held at that tier\'s width', () => {
	assert.deepEqual( autoMarginWidths( 'margin-top', { desktop: { top: 'auto' } }, W( 1440 ) ), [ '1440' ] );
	assert.deepEqual( autoMarginWidths( 'margin-bottom', { desktop: { bottom: 'auto' }, mobile: { bottom: 'auto' } }, W( 375, 768, 1440 ) ), [ '375', '1440' ] );
	assert.deepEqual( autoMarginWidths( 'margin-left', { desktop: { left: ' auto ' } }, W( 1440 ) ), [ '1440' ] );
} );

test( 'MUST FAIL before the narrowing: a tier that sets a length, or leaves the side unset, is not auto, so its width stays correctable', () => {
	assert.deepEqual( autoMarginWidths( 'margin-top', { desktop: { top: 'auto' }, mobile: { top: '81px' } }, W( 375, 768, 1440 ) ), [ '1440' ] );
	assert.deepEqual( autoMarginWidths( 'margin-top', { desktop: { top: '12px' } }, W( 1440 ) ), [] );
	assert.deepEqual( autoMarginWidths( 'margin-top', { desktop: {} }, W( 1440 ) ), [] );
	assert.deepEqual( autoMarginWidths( 'margin-top', undefined, W( 1440 ) ), [] );
} );

test( 'MUST FAIL before the narrowing: a centred block (auto left and right) keeps a side Solve can correct at a width where the tier is unset', () => {
	const margin = { desktop: { left: 'auto', right: 'auto' } };
	const perWidth = { 375: '16px', 1440: '320px' };
	assert.equal( dropAutoMarginWidths( 'margin-left', margin, perWidth ), false, 'the mobile width is left to write' );
	assert.deepEqual( perWidth, { 375: '16px' }, 'only the desktop width is held' );
	const both = { 1440: '320px' };
	assert.equal( dropAutoMarginWidths( 'margin-right', margin, both ), true, 'every measured width held: a used-value gap' );
	assert.deepEqual( both, {} );
} );

test( 'one side is judged on its own: auto on the bottom says nothing about the top', () => {
	assert.deepEqual( autoMarginWidths( 'margin-top', { desktop: { bottom: 'auto' } }, W( 1440 ) ), [] );
	const perWidth = { 1440: '40px' };
	assert.equal( dropAutoMarginWidths( 'margin-top', { desktop: { bottom: 'auto' } }, perWidth ), false );
	assert.deepEqual( perWidth, { 1440: '40px' } );
} );

test( 'only a margin is judged, and only at the measured tiers', () => {
	assert.deepEqual( autoMarginWidths( 'padding-top', { desktop: { top: 'auto' } }, W( 1440 ) ), [] );
	assert.deepEqual( autoMarginWidths( 'width', { desktop: { top: 'auto' } }, W( 1440 ) ), [] );
	assert.deepEqual( autoMarginWidths( 'margin-top', { desktop: { top: 'auto' } }, W( 1000 ) ), [] );
} );

test( 'MUST FAIL before the fix: a phone and tablet left unset under a desktop auto are held where the draft declares auto there too (the group at the foot of a drawer)', () => {
	const margin = { desktop: { top: 'auto' } };
	const declared = { 375: 'auto', 768: 'auto', 1440: 'auto' };
	const perWidth = { 375: '81px', 768: '169px', 1440: '169px' };
	assert.equal( dropAutoMarginWidths( 'margin-top', margin, perWidth, declared ), true );
	assert.deepEqual( perWidth, {}, 'no width is written in pixels' );
	// A width whose own tier is a length, or whose draft declares a length, stays correctable; a narrower tier's auto says nothing about a wider width.
	assert.deepEqual( autoMarginWidths( 'margin-top', { desktop: { top: 'auto' }, tablet: { top: '40px' } }, W( 375, 768, 1440 ), declared ), [ '1440' ], 'the phone shows the tablet\'s 40px' );
	assert.deepEqual( autoMarginWidths( 'margin-top', margin, W( 375, 768, 1440 ), { 375: '16px', 768: 'auto', 1440: 'auto' } ), [ '768', '1440' ] );
	assert.deepEqual( autoMarginWidths( 'margin-top', { mobile: { top: 'auto' } }, W( 375, 1440 ), declared ), [ '375' ] );
} );
