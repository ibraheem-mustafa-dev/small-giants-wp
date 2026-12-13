// The residual Custom CSS pass does not copy a zero margin onto a part the block places with an auto margin (lib/fill-residual-css.mjs::
// autoMarginPlaced). Real case: Indus's drawer close button. The draft's close reads `margin-left: 0px`; the block's close paints
// `margin-left: auto` (record elements ".sgs-nav-drawer__chrome > .sgs-nav-drawer__close") and so sits at the end of the chrome strip. The
// rule `margin-left: 0px` cancelled the auto margin and left the close at the start (x12, IN-009). The record is Indus's sgs/nav-drawer
// fixture (tests/fixtures/records/indus-foods).
import test from 'node:test';
import assert from 'node:assert/strict';
import { world, row, runResidual, css, calOf } from './fixtures/fix-pipeline-world.mjs';
import { autoMarginPlaced } from '../lib/fill-residual-css.mjs';

const BARE = '.sgs-nav-drawer__close';
const FULL = '.sgs-nav-drawer__chrome > .sgs-nav-drawer__close';
const residual = ( slot, property, value, state = null ) => {
	const w = world( { block: 'sgs/nav-drawer', slots: [ slot ] } );
	const out = runResidual( w, [ row( w, slot, property, value, state ) ], { client: 'indus-foods' } );
	return { css: css( w ) ?? '', out };
};

for ( const slot of [ BARE, FULL ] ) {
	test( `a draft margin-left of 0 is not written onto the close (slot ${ slot }), and the row is named as refused`, () => {
		const { css: text, out } = residual( slot, 'margin-left', '0px' );
		assert.doesNotMatch( text, /margin-(left|inline-start)\s*:/, text );
		assert.ok( out.refused.some( ( r ) => 'margin-left' === r.property && /auto/.test( r.reason ) ), JSON.stringify( out.refused ) );
		assert.ok( out.notes.some( ( n ) => /auto margin-left places/.test( n ) ) );
	} );
}

test( 'controls: a non-zero margin, an unrelated property and a zero margin on a part the block does not auto-place are still written', () => {
	assert.match( residual( FULL, 'margin-left', '9px' ).css, /margin-left: 9px/ );
	assert.match( residual( FULL, 'letter-spacing', '3px' ).css, /letter-spacing: 3px/ );
	// The close's other sides are 0px in the block's paint: a zero there is the block's own value, not an auto.
	assert.doesNotMatch( residual( FULL, 'margin-right', '0px' ).css, /margin-left/ );
} );

test( 'autoMarginPlaced: every stated width must be a zero length over an auto paint; a calibrated 12px or an unmeasured part is not', () => {
	const cal = calOf( 'sgs/nav-drawer', 'indus-foods' );
	const at = ( values, slot = FULL, c = cal ) => autoMarginPlaced( { cal: c, slot, prop: 'margin-left', values } );
	assert.equal( at( { 375: '0px', 768: '0px', 1440: '0px' } ), true );
	assert.equal( at( { 375: '0px', 1440: '8px' } ), false, 'one width states a length' );
	assert.equal( at( {} ), false );
	assert.equal( at( { 1440: '0px' }, '.sgs-nav-drawer__chrome > .sgs-nav-drawer__body' ), false, 'a part that paints no auto margin' );
	assert.equal( at( { 1440: '0px' }, '.sgs-nav-drawer__nothing' ), false, 'a part the record does not hold' );
	const fixed = structuredClone( cal );
	for ( const w of [ 375, 768, 1440 ] ) {
		fixed.elements[ FULL ][ w ][ 'margin-left' ] = '12px';
	}
	assert.equal( at( { 1440: '0px' }, FULL, fixed ), false, 'a fixed 12px margin the draft zeroes is a real override' );
	assert.equal( autoMarginPlaced( { cal, slot: FULL, prop: 'padding-left', values: { 1440: '0px' } } ), false, 'a margin only' );
	for ( const w of [ 375, 768, 1440 ] ) {
		fixed.elements[ FULL ][ w ].width = 'auto';
	}
	const root = structuredClone( cal );
	for ( const w of [ 375, 768, 1440 ] ) {
		root.elements[ '' ][ w ][ 'margin-left' ] = 'auto';
	}
	assert.equal( autoMarginPlaced( { cal: root, slot: '', prop: 'margin-left', values: { 1440: '0px' } } ), false, 'a block\'s root is not a part: its zero margin is the draft\'s own' );
	assert.equal( autoMarginPlaced( { cal: fixed, slot: FULL, prop: 'width', values: { 1440: '0px' } } ), false, 'a width that paints auto is no margin' );
} );
