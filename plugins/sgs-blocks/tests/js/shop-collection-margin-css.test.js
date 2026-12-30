/**
 * WooCommerce's fixed margin under a product row is off in the shop layout and on a row that closes its section.
 */
const fs = require( 'fs' );
const path = require( 'path' );

const css = fs.readFileSync( path.resolve( __dirname, '../../../../theme/sgs-theme/assets/css/woocommerce.css' ), 'utf8' ).replace( /\r/g, '' ).replace( /\/\*[\s\S]*?\*\//g, '' );

const selectorsTakingTheMarginOff = css
	.split( '}' )
	.filter( ( block ) => block.includes( '{' ) && /margin-bottom\s*:\s*0\s*;/.test( block.slice( block.indexOf( '{' ) ) ) )
	.flatMap( ( block ) => block.slice( 0, block.indexOf( '{' ) ).split( ',' ).map( ( s ) => s.trim() ) )
	.filter( ( s ) => s.endsWith( '.wp-block-woocommerce-product-collection' ) || s.includes( '.wp-block-woocommerce-product-collection:' ) );

describe( 'product row margin', () => {
	test( 'off in the shop layout and on a row that closes its section, and nowhere wider', () => {
		expect( selectorsTakingTheMarginOff.sort() ).toEqual( [
			'.sgs-shop-layout .wp-block-woocommerce-product-collection',
			'.wp-block-woocommerce-product-collection:last-child',
		] );
	} );
} );
