/**
 * R092: block.json element maps (supports.sgs.elements.*.attrMap) name real attributes, and every setting that paints a
 * part of the buy box / order items has a part to be paired through. Read straight from block.json (the source the
 * framework DB's css_element is reseeded from), so the test runs in milliseconds and needs no database.
 *
 *  - every attrMap value of the buybox is a declared attribute (its main-photo-frame names seven that do not exist);
 *  - the buybox's real main-photo attributes (mainBackground, mainBorderColour, mainRadius, mainBoxShadow, ...) sit in an element map;
 *  - pickSelectedTextColour and pickerPillSelectedTextColour (the picked option's text) are painted as css:color,
 *    pickerPillBorderWidth and pickPricedPadding have a part;
 *  - galleryStickerBackgroundColour is mapped as css:background-color (the colour alias table keys on it);
 *  - order-items' thumb* settings have a part (the media-slot generator writes the element mapping).
 */
const fs = require( 'fs' );
const path = require( 'path' );

const BLOCKS = path.resolve( __dirname, '../../src/blocks' );
const load = ( slug ) => JSON.parse( fs.readFileSync( path.join( BLOCKS, slug, 'block.json' ), 'utf8' ) );

/** Every attrMap in an element tree: [ { path, key, attr } ]. */
function mapped( node, trail = '' ) {
	const out = [];
	if ( node && 'object' === typeof node ) {
		for ( const [ k, v ] of Object.entries( node ) ) {
			if ( 'attrMap' === k && v && 'object' === typeof v ) {
				Object.entries( v ).forEach( ( [ key, attr ] ) => 'string' === typeof attr && out.push( { path: trail, key, attr } ) );
			} else {
				out.push( ...mapped( v, `${ trail }/${ k }` ) );
			}
		}
	}
	return out;
}
const rows = ( slug ) => mapped( load( slug ).supports?.sgs?.elements || {} );

describe( 'R092 element maps name real attributes', () => {
	it( 'every attrMap value of the buybox is a declared attribute', () => {
		// Only the buybox is pinned here: other blocks (image-sequence, product-card, site-header, testimonial-slider)
		// map attributes a shared kit declares at registration, so the all-blocks detector the card asks for must read
		// the kit declarations too (the builder's detector; this test pins the known fault).
		const declared = load( 'buybox' ).attributes || {};
		const bad = rows( 'buybox' )
			.filter( ( r ) => ! r.attr.startsWith( 'native:' ) && ! ( r.attr in declared ) )
			.map( ( r ) => `${ r.path }:${ r.key }=${ r.attr }` );
		expect( bad ).toEqual( [] );
	} );

	it( 'the buybox main photo frame maps the real attributes', () => {
		const attrs = rows( 'buybox' ).map( ( r ) => r.attr );
		const want = [ 'mainBackground', 'mainBorderColour', 'mainBorderStyle', 'mainBorderWidth', 'mainRadius', 'mainBoxShadow', 'mainBoxShadowColour' ];
		expect( want.filter( ( a ) => ! attrs.includes( a ) ) ).toEqual( [] );
	} );

	it( 'the picked option text, picker pill border width and priced-pick padding each have a part', () => {
		const attrs = rows( 'buybox' ).map( ( r ) => r.attr );
		const want = [ 'pickSelectedTextColour', 'pickerPillSelectedTextColour', 'pickerPillBorderWidth', 'pickPricedPadding' ];
		expect( want.filter( ( a ) => ! attrs.includes( a ) ) ).toEqual( [] );
	} );

	it( 'the selected-text settings are painted as css:color', () => {
		const colour = rows( 'buybox' ).filter( ( r ) => 'css:color' === r.key ).map( ( r ) => r.attr );
		expect( [ 'pickSelectedTextColour', 'pickerPillSelectedTextColour' ].filter( ( a ) => ! colour.includes( a ) ) ).toEqual( [] );
	} );

	it( 'galleryStickerBackgroundColour is css:background-color, not css:background', () => {
		const r = rows( 'buybox' ).find( ( x ) => 'galleryStickerBackgroundColour' === x.attr );
		expect( r && r.key ).toBe( 'css:background-color' );
	} );

	it( 'order-items thumb* settings have a part', () => {
		const attrs = rows( 'order-items' ).map( ( r ) => r.attr );
		const thumbs = Object.keys( load( 'order-items' ).attributes ).filter( ( a ) => /^thumb(Fit|Ratio|Width|Height|Shape|Radius|Border(Width|Style|Colour))$/.test( a ) );
		expect( thumbs.filter( ( a ) => ! attrs.includes( a ) ) ).toEqual( [] );
	} );

	// Widened (R092): the draft's values, not mere presence. Each setting sits under the CSS property it paints, on the part that carries it.
	const keyOf = ( slug, attr ) => {
		const hit = [];
		const walk = ( node, trail ) => {
			Object.entries( node || {} ).forEach( ( [ k, v ] ) => {
				if ( 'attrMap' === k ) {
					Object.entries( v ).forEach( ( [ key, a ] ) => a === attr && hit.push( `${ trail }|${ key }` ) );
				} else if ( v && 'object' === typeof v ) {
					walk( v, `${ trail }/${ k }` );
				}
			} );
		};
		walk( load( slug ).supports.sgs.elements, '' );
		return hit;
	};

	it( 'the main photo frame maps each real attribute under the property it paints', () => {
		const want = {
			mainBackground: '/main-photo-frame|css:background-color',
			mainBorderWidth: '/main-photo-frame|css:border-width',
			mainBorderStyle: '/main-photo-frame|css:border-style',
			mainBorderColour: '/main-photo-frame|css:border-color',
			mainRadius: '/main-photo-frame|css:border-radius',
			mainBoxShadow: '/main-photo-frame|css:box-shadow',
			mainBoxShadowColour: '/main-photo-frame|css:box-shadow-color',
			mainBorderColourHover: '/main-photo-frame/states/hover|css:border-color',
		};
		Object.entries( want ).forEach( ( [ attr, at ] ) => expect( [ attr, keyOf( 'buybox', attr ) ] ).toEqual( [ attr, [ at ] ] ) );
	} );

	it( 'the picked text colours sit on the part that paints them, and the picker pill border width and priced padding on their pills', () => {
		expect( keyOf( 'buybox', 'pickSelectedTextColour' ) ).toEqual( [ '/pick-option|css:color' ] );
		expect( keyOf( 'buybox', 'pickerPillSelectedTextColour' ) ).toEqual( [ '/pick-pill-look/states/current|css:color' ] );
		expect( keyOf( 'buybox', 'pickerPillBorderWidth' ) ).toEqual( [ '/picker-pill|css:border-width' ] );
		expect( keyOf( 'buybox', 'pickPricedPadding' ) ).toEqual( [ '/pick-priced-pill|css:padding' ] );
	} );

	it( 'order-items thumbnail settings are mapped on the thumbnail part under the property each paints', () => {
		const want = {
			thumbFit: 'css:object-fit',
			thumbRatio: 'css:aspect-ratio',
			thumbWidth: 'css:width',
			thumbHeight: 'css:height',
			thumbRadius: 'css:border-radius',
			thumbBorderWidth: 'css:border-width',
			thumbBorderStyle: 'css:border-style',
			thumbBorderColour: 'css:border-color',
		};
		Object.entries( want ).forEach( ( [ attr, key ] ) => expect( [ attr, keyOf( 'order-items', attr ) ] ).toEqual( [ attr, [ `/thumb-image|${ key }` ] ] ) );
		expect( keyOf( 'order-items', 'thumbBorderColourHover' ) ).toEqual( [ '/thumb-image/states/hover|css:border-color' ] );
		expect( load( 'order-items' ).supports.sgs.elements[ 'thumb-image' ].selector ).toBe( '.sgs-order-items__thumb' );
	} );

	it( 'control: settings that were already on a part stay on it', () => {
		expect( keyOf( 'buybox', 'pickSelectedBackgroundColour' ) ).toEqual( [ '/pick-option|css:background-color' ] );
		expect( keyOf( 'buybox', 'galleryStickerTextColour' ) ).toEqual( [ '/gallery-sticker|css:color' ] );
		expect( keyOf( 'order-items', 'rowBorderColour' ) ).toEqual( [ '/row|css:border-color' ] );
	} );

	it( 'control: the buybox thumbnail rail and preview slots, which name no element, gain no media element', () => {
		const names = Object.keys( load( 'buybox' ).supports.sgs.elements );
		expect( names.filter( ( n ) => /^(preview|thumb)-image$/.test( n ) ) ).toEqual( [] );
	} );

	it( 'the element-map detector passes on every block, with a negative control (no framework DB read)', () => {
		const { spawnSync } = require( 'child_process' );
		const run = ( args ) => spawnSync( 'python', [ path.resolve( __dirname, '../../scripts/check-element-map-attributes.py' ), ...args, '--db', path.join( __dirname, 'no-such-framework.db' ) ], { encoding: 'utf8' } );
		expect( run( [ '--self-test' ] ).status ).toBe( 0 );
		const checked = run( [ '--check' ] );
		expect( checked.stdout + checked.stderr ).toMatch( /OK/ );
		expect( checked.status ).toBe( 0 );
	} );
} );
