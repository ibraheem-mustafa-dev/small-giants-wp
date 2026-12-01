/**
 * No block stylesheet names a font family of its own (Spec 32), through scripts/check-block-font-family.js, which the fast
 * gate `check-block-font-family` also runs. Found 2026-12-01: the product card's percentage-off badge and stock line in Inter.
 */

const path = require( 'path' );
const { offenders, scan } = require( '../../scripts/check-block-font-family.js' );

describe( 'block stylesheets take type from the site, never a named font', () => {
	it( 'MUST FAIL: no block stylesheet names a font family of its own', () => {
		expect( scan() ).toEqual( [] );
	} );

	it( 'negative control: the reader flags a named family and passes inherit, a token, a generic family and a token fallback', () => {
		const file = path.join( __dirname, 'x.css' );
		expect( offenders( ".a { font-family: 'Inter', sans-serif; }", file ) ).toHaveLength( 1 );
		expect( offenders( '.a { font-family: Georgia; }', file ) ).toHaveLength( 1 );
		expect( offenders( '.a { font-family: inherit; } .b { font-family: monospace; } .c { font-family: var(--wp--preset--font-family--body, sans-serif); }', file ) ).toEqual( [] );
		// A platform-styled block states the platform's font as an overridable token's default, never as the value.
		expect( offenders( ".r { font-family: var(--sgs-review-font, 'Helvetica Neue', Arial, sans-serif); }", file ) ).toEqual( [] );
		expect( offenders( ".r { font-family: 'Helvetica Neue', Arial, sans-serif; }", file ) ).toHaveLength( 1 );
	} );
} );
