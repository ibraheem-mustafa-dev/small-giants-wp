/**
 * A mouse click leaves an element focused but not keyboard-focused, so a rule on `:focus:not(:focus-visible)` that
 * paints the colour, fill, border or underline overrides the element's own saved look and its hover until it loses
 * focus. No block stylesheet and no generated-CSS helper may do it. Keyboard focus is styled on `:focus-visible`;
 * a ring drawn for a pointer-focused control (outline, box-shadow) stays allowed.
 */

const fs = require( 'fs' );
const path = require( 'path' );

const ROOT = path.resolve( __dirname, '../..' );
const PAINTS = /(^|[;{\s])(color|background[a-z-]*|border[a-z-]*|text-decoration[a-z-]*|opacity|font-weight)\s*:/;

const walk = ( dir, ext ) =>
	fs.readdirSync( dir, { withFileTypes: true } ).flatMap( ( e ) => {
		const full = path.join( dir, e.name );
		if ( e.isDirectory() ) {
			return walk( full, ext );
		}
		return ext.test( e.name ) ? [ full ] : [];
	} );

const stripComments = ( s ) => s.replace( /\/\*[\s\S]*?\*\//g, '' ).replace( /(^|[\s;{}(])\/\/[^\n]*/g, '$1' );

/** The stylesheet rules that paint a look on pointer focus. */
const offendingRules = ( css ) =>
	stripComments( css )
		.split( '}' )
		.filter( ( chunk ) => {
			const at = chunk.lastIndexOf( '{' );
			return at > -1 && chunk.slice( 0, at ).includes( ':focus:not(:focus-visible)' ) && PAINTS.test( chunk.slice( at ) );
		} );

/** Source lines that build such a selector in PHP or JS. */
const offendingLines = ( code ) =>
	stripComments( code )
		.split( '\n' )
		.filter( ( line ) => line.includes( ':focus:not(:focus-visible)' ) );

describe( 'no rule repaints an element on pointer focus', () => {
	it( 'the detector refuses a reset and allows a focus ring', () => {
		expect( offendingRules( '.a:focus:not(:focus-visible){color:inherit;}' ) ).toHaveLength( 1 );
		expect( offendingRules( 'x:hover,.a:focus:not(:focus-visible) { text-decoration: none }' ) ).toHaveLength( 1 );
		expect( offendingRules( 'input:focus:not(:focus-visible){outline:2px solid;box-shadow:none;outline-offset:1px}' ) ).toHaveLength( 0 );
		expect( offendingRules( '/* .a:focus:not(:focus-visible){color:red} */ .a:focus-visible{color:red}' ) ).toHaveLength( 0 );
		expect( offendingLines( "$rest = $sel . ':focus:not(:focus-visible)';\n// about :focus:not(:focus-visible)" ) ).toHaveLength( 1 );
	} );

	it( 'no block stylesheet has one', () => {
		const found = walk( path.join( ROOT, 'src' ), /\.(css|scss)$/ )
			.filter( ( file ) => offendingRules( fs.readFileSync( file, 'utf8' ) ).length )
			.map( ( file ) => path.relative( ROOT, file ) );

		expect( found ).toEqual( [] );
	} );

	it( 'no CSS builder writes one', () => {
		const found = [ ...walk( path.join( ROOT, 'includes' ), /\.php$/ ), ...walk( path.join( ROOT, 'src' ), /\.(php|js)$/ ) ]
			.filter( ( file ) => offendingLines( fs.readFileSync( file, 'utf8' ) ).length )
			.map( ( file ) => path.relative( ROOT, file ) );

		expect( found ).toEqual( [] );
	} );
} );
