/**
 * An address card's title row is centred; WooCommerce's own address page, which has no card, lines its title up by the letters.
 */
const fs = require( 'fs' );
const path = require( 'path' );

const css = fs.readFileSync( path.resolve( __dirname, '../../src/blocks/account/style.css' ), 'utf8' ).replace( /\r/g, '' ).replace( /\/\*[\s\S]*?\*\//g, '' );

const rules = css
	.split( '}' )
	.filter( ( block ) => block.includes( '{' ) )
	.map( ( block ) => ( { selector: block.slice( 0, block.indexOf( '{' ) ).trim(), body: block.slice( block.indexOf( '{' ) + 1 ) } ) )
	.filter( ( { selector, body } ) => selector.includes( '.woocommerce-Address-title' ) && /align-items\s*:/.test( body ) );

describe( 'account address title', () => {
	test( 'the letter line-up leaves out a title inside an address card, at the strength it had', () => {
		const baseline = rules.filter( ( { body } ) => /align-items\s*:\s*baseline/.test( body ) );
		expect( baseline.map( ( r ) => r.selector ) ).toEqual( [ '.sgs-account .woocommerce-Address-title:where(:not(.sgs-account__addr > *))' ] );
	} );

	test( 'the card centres its row at zero strength, so a saved setting still wins', () => {
		const card = rules.find( ( { selector } ) => selector === ':where(.sgs-account__addr .woocommerce-Address-title)' );
		expect( card.body ).toMatch( /align-items\s*:\s*center/ );
	} );
} );
