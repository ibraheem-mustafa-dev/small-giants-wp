/**
 * The timeline's view script reads the same switch width the server printed: `data-sgs-tl-switch` on the root gives the
 * narrow-form media query (below the width), and a root without it keeps the framework's mobile query (767.98px and below).
 */
import { narrowQueryOf } from '../../src/blocks/timeline/switch-query';
import { QUERY_MOBILE } from '../../src/utils/breakpoints';

const root = ( attrs = {} ) => {
	const el = document.createElement( 'div' );
	Object.entries( attrs ).forEach( ( [ k, v ] ) => el.setAttribute( k, v ) );
	return el;
};

describe( 'narrowQueryOf', () => {
	it( 'MUST FAIL: a root that carries a switch width is narrow below it', () => {
		expect( narrowQueryOf( root( { 'data-sgs-tl-switch': '1024' } ) ) ).toBe(
			'(max-width:1023.98px)'
		);
		expect( narrowQueryOf( root( { 'data-sgs-tl-switch': '900' } ) ) ).toBe(
			'(max-width:899.98px)'
		);
	} );

	it( 'a root with no switch width, or a bad one, keeps the mobile query', () => {
		for ( const attrs of [
			{},
			{ 'data-sgs-tl-switch': '' },
			{ 'data-sgs-tl-switch': 'wide' },
			{ 'data-sgs-tl-switch': '0' },
			{ 'data-sgs-tl-switch': '1' },
		] ) {
			expect( narrowQueryOf( root( attrs ) ) ).toBe( QUERY_MOBILE );
		}
		expect( narrowQueryOf( null ) ).toBe( QUERY_MOBILE );
	} );
} );
