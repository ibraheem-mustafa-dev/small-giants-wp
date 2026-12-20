/**
 * The page-wide paragraph link underline skips links an SGS block styles itself, as the list-link selector already does,
 * or a block's own underline gains a second line under it.
 */
const fs = require( 'fs' );
const path = require( 'path' );

const css = fs.readFileSync( path.resolve( __dirname, '..', '..', 'assets/css/extensions.css' ), 'utf8' );

test( 'every paragraph link selector excludes SGS-classed links', () => {
	const selectors = css.match( /\.entry-content p a[^,{]*/g );
	// Four today: the resting rule, its ::after, and the :hover and .sgs-pressed twins the hover-on-touch contract added
	// (0ac0ef949). The count only guards against the regex matching nothing; the loop is the assertion.
	expect( selectors.length ).toBeGreaterThanOrEqual( 3 );
	selectors.forEach( ( selector ) => expect( selector ).toContain( ':not([class*="sgs-"])' ) );
} );

test( 'a block\'s own underline setting puts its line back on a text link and takes the sliding one away', () => {
	const reset = /\.entry-content p a:not\(\[class\*="sgs-"\]\),\s*\.entry-content li a[^{]*\{\s*text-decoration-line: var\(--sgs-link-line, none\);/;
	expect( css ).toMatch( reset );
	const slide = css.match( /\.entry-content p a:not\(\[class\*="sgs-"\]\)::after,[^{]*\{([^}]*)\}/ );
	expect( slide[ 1 ] ).toContain( 'height: var(--sgs-link-slide, 1px);' );
} );
