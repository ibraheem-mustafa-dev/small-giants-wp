/**
 * A block's built-in hover transform steps aside for the motion panel's hover movement, so an element never grows or
 * lifts twice (scripts/check-hover-transform-step-aside.js). The arrow case: `scale(1.05)` from the stylesheet and a
 * motion hover scale of 1.1 multiplied to 1.155.
 */
const fs = require( 'fs' );
const path = require( 'path' );
const { problems } = require( '../../scripts/check-hover-transform-step-aside.js' );

const BLOCKS = path.join( __dirname, '..', '..', 'src', 'blocks' );
const read = ( dir, file ) => fs.readFileSync( path.join( BLOCKS, dir, file ), 'utf8' );
const blockJson = ( dir ) => JSON.parse( read( dir, 'block.json' ) );

/** Blocks whose built-in hover transform sits on a motion target and was fixed. */
const FIXED = {
	'testimonial-slider': 'arrow',
	'icon-list': 'item icon',
	'product-card': 'wishlist heart and colour swatch',
	'card-grid': 'card',
	gallery: 'tile',
	'post-grid': 'card scale',
	'team-member': 'card',
	testimonial: 'card',
	'google-reviews': 'review lift and two buttons',
	'trust-bar': 'text badge',
	buybox: 'add to bag',
	'option-picker': 'tile pill',
	'before-after': 'handle',
};

/** The same stylesheet with every motion marker condition taken out: what the old code did. */
const withoutStepAside = ( css ) => css.replace( /\[data-sgs-mh-(?:move|scale|rotate)\]/g, '' );

describe( 'built-in hover transform steps aside for the motion hover', () => {
	it( 'finds no block with a hover transform on a motion target that lacks a step-aside', () => {
		const found = fs
			.readdirSync( BLOCKS )
			.filter( ( dir ) => fs.existsSync( path.join( BLOCKS, dir, 'style.css' ) ) && fs.existsSync( path.join( BLOCKS, dir, 'block.json' ) ) )
			.flatMap( ( dir ) => problems( dir, blockJson( dir ), read( dir, 'style.css' ) ) );
		expect( found ).toEqual( [] );
	} );

	it.each( Object.entries( FIXED ) )( '%s (%s): taking the step-aside out is caught', ( dir ) => {
		expect( problems( dir, blockJson( dir ), read( dir, 'style.css' ) ) ).toEqual( [] );
		const old = problems( dir, blockJson( dir ), withoutStepAside( read( dir, 'style.css' ) ) );
		expect( old.length ).toBeGreaterThan( 0 );
	} );

	it( 'keeps the arrow growth for an arrow with no motion hover scale', () => {
		const css = read( 'testimonial-slider', 'style.css' );
		expect( css ).toMatch( /\.sgs-testimonial-slider__arrow:hover:where\(:not\(\[data-sgs-mh-scale\]\)\)\s*\{\s*transform:\s*scale\(1\.05\);/ );
		expect( css ).not.toMatch( /\.sgs-testimonial-slider__arrow:hover\s*\{[^}]*transform:/ );
	} );
} );
