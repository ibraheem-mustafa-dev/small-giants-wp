/**
 * R096: while the pointer is over a shadow-bleed band that covers a control (the All articles button under the
 * carousel's 80px bleed band), the band is given `.sgs-bleed-band--pointer`; that class must let the pointer
 * through (pointer-events: none) so the control beneath takes the hover and the click natively, and the band must stay
 * marked while the pointer is still on it (no flicker as the class toggles).
 */
const fs = require( 'fs' );
const path = require( 'path' );

const CSS = fs.readFileSync(
	path.join( __dirname, '../../assets/css/extensions.css' ),
	'utf8'
);

function declarationsOf( selector ) {
	const escaped = selector.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );
	const re = new RegExp( '(^|[}/])\\s*' + escaped + '\\s*\\{([^}]*)\\}', 'g' );
	let all = '';
	let m;
	while ( ( m = re.exec( CSS ) ) !== null ) {
		all += m[ 2 ];
	}
	return all;
}

describe( 'R096 the pointer-armed bleed band lets the pointer through', () => {
	it( '.sgs-bleed-band--pointer carries pointer-events: none', () => {
		const decls = declarationsOf( '.sgs-bleed-band--pointer' );
		expect( decls ).toMatch( /cursor:\s*pointer/ ); // the rule exists (control)
		expect( decls ).toMatch( /pointer-events:\s*none/ );
	} );

	it( 'only the armed class takes the band out of hit testing: the armed-for-touch class and the band itself do not', () => {
		expect( declarationsOf( '.sgs-bleed-band--armed' ) ).not.toMatch(
			/pointer-events:\s*none/
		);
		expect( CSS.match( /pointer-events:\s*none/g ).length ).toBeGreaterThan( 0 );
		// No stylesheet rule for a band element itself (the marker) removes its pointer events.
		const bands = CSS.split( '}' ).filter( ( r ) =>
			/--sgs-bleed-band\s*:\s*1/.test( r )
		);
		bands.forEach( ( r ) =>
			expect( r ).not.toMatch( /pointer-events:\s*none/ )
		);
	} );
} );
