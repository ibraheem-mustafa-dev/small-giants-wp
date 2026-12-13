// The length expression reader (lib/length-expression.mjs): what a declared `min(84vh, 820px)` measures in the draft's own viewport
// (812px tall at 375, 900px above, lib/fill-read.mjs::openPage), and which expressions it refuses to hold.
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateLength, safeLengthExpression, isLengthExpression, parseLength, viewportAt } from '../lib/length-expression.mjs';

const px = ( text, w, font ) => evaluateLength( text, w, font ).px;

test( 'the draft\'s viewport is 812px tall at a phone width and 900px from the tablet up', () => {
	assert.deepEqual( viewportAt( 375 ), { width: 375, height: 812 } );
	assert.deepEqual( viewportAt( 768 ), { width: 768, height: 900 } );
	assert.deepEqual( viewportAt( 1440 ), { width: 1440, height: 900 } );
} );

test( 'Eye Care\'s hero: min(84vh, 820px) is 756px and 82vh is 665.84px', () => {
	assert.equal( px( 'min(84vh, 820px)', 1440 ), 756 );
	assert.ok( Math.abs( px( '82vh', 375 ) - 665.84 ) < 1e-9 );
	assert.equal( px( 'min(84vh, 820px)', 375 ), 682.08 );
	assert.equal( px( 'min(120vh, 820px)', 1440 ), 820, 'the px argument wins where it is smaller' );
} );

test( 'max, clamp and calc, nested and with a unary minus', () => {
	assert.equal( px( 'max(40vh, 300px)', 1440 ), 360 );
	assert.equal( px( 'clamp(320px, 60vh, 640px)', 1440 ), 540 );
	assert.equal( px( 'clamp(320px, 20vh, 640px)', 1440 ), 320, 'below the floor' );
	assert.equal( px( 'clamp(320px, 90vh, 640px)', 1440 ), 640, 'above the ceiling' );
	assert.equal( px( 'calc(100vh - 80px)', 1440 ), 820 );
	assert.equal( px( 'calc(100vh - 80px)', 375 ), 732 );
	assert.equal( px( 'calc(50vh + 2 * 10px)', 1440 ), 470 );
	assert.equal( px( 'calc((100vh - 100px) / 2)', 1440 ), 400 );
	assert.equal( px( 'min(max(10vh, 50px), 60px)', 1440 ), 60 );
	assert.equal( px( 'calc(-10px + 20vh)', 1440 ), 170 );
} );

test( 'viewport units: vw is the width, vmin and vmax follow the smaller and larger side, the small, large and dynamic forms are the same', () => {
	assert.equal( px( '10vw', 1440 ), 144 );
	assert.equal( px( '10vmin', 375 ), 37.5 );
	assert.equal( px( '10vmax', 375 ), 81.2 );
	for ( const u of [ 'svh', 'lvh', 'dvh' ] ) {
		assert.equal( px( `50${ u }`, 1440 ), 450, u );
	}
	assert.equal( px( '10svw', 768 ), 76.8 );
} );

test( 'rem is 16px and em is the element\'s font size, unread without one', () => {
	assert.equal( px( '30rem', 1440 ), 480 );
	assert.equal( px( '2em', 1440, 20 ), 40 );
	assert.match( evaluateLength( '2em', 1440, null ).error, /em length with no font size/ );
} );

test( 'NEGATIVE CONTROL: what cannot be evaluated says why and never gives a number', () => {
	for ( const [ text, why ] of [
		[ 'min(50%, 400px)', /percentage/ ],
		[ 'var(--h)', /not a length expression/ ],
		[ 'round(3vh, 5px)', /round\(\) is not a function/ ],
		[ 'calc(1px * 2px)', /two lengths multiplied/ ],
		[ 'calc(100vh / 0)', /division/ ],
		[ 'calc(100vh + 5)', /sum of a length and a bare number/ ],
		[ 'min(1px', /not closed|ends early/ ],
		[ 'clamp(1px, 2px)', /wrong number of arguments/ ],
		[ 'min(1px, 2)', /mixes a bare number with lengths/ ],
		[ 'calc(2 * 3)', /bare number, not a length/ ],
		[ 'min(1px, 2)', /mixes a bare number with lengths/ ],
		[ 'calc(2 * 3)', /bare number, not a length/ ],
		[ '12', /bare number/ ],
		[ '5furlongs', /not one this reads|not a length expression/ ],
		[ 'min(84vh, 820px) 3px', /text is left/ ],
	] ) {
		const r = evaluateLength( text, 1440, 16 );
		assert.equal( undefined, r.px, text );
		assert.match( r.error, why, text );
	}
} );

test( 'a length expression is a function call or a viewport or relative unit, never a plain number', () => {
	for ( const t of [ 'min(84vh, 820px)', 'CLAMP(1px, 2vh, 3px)', 'calc(1px + 2px)', '82vh', '10dvh', '2rem', '1.5em', '50svw' ] ) {
		assert.equal( isLengthExpression( t ), true, t );
	}
	for ( const t of [ '600px', '600', 'auto', '100%', 'fit-content', 'var(--h)', '', undefined ] ) {
		assert.equal( isLengthExpression( t ), false, String( t ) );
	}
} );

test( 'the sanitiser and the grammar must both keep an expression; the twin of sgs_css_length_value refuses breakout characters', () => {
	assert.deepEqual( safeLengthExpression( ' min(84vh,   820px) ' ), { value: 'min(84vh, 820px)' }, 'whitespace runs collapse as the PHP sanitiser collapses them' );
	assert.equal( safeLengthExpression( '82vh' ).value, '82vh' );
	for ( const bad of [ 'calc(}body{color:red)', 'min(1px; 2px)', 'calc(1px=2px)', 'url(x)', 'calc(1px /* x */ + 2px)', 'min(84vh, 820px', '', 'foo', 'min(1px)(2px)', '3' ] ) {
		assert.ok( safeLengthExpression( bad ).error, `${ bad } is refused` );
	}
} );

test( 'parseLength gives the tree or the one reason', () => {
	assert.ok( parseLength( 'min(1px, 2px)' ).tree );
	assert.equal( parseLength( '' ).error, 'not a length expression' );
} );
