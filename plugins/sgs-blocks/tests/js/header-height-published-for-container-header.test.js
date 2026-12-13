/**
 * A page whose header is built from a container block (a plain <header>, no `sgs/site-header`) still publishes
 * `--sgs-header-height`: 0px while the header is not pinned, so a sticky consumer (the checkout summary column, the buy box,
 * the shop filter column) pins at its own gap and not 80px lower (the theme's static default in utilities.css), and the header's
 * own height plus its top offset while it is pinned. A page with a site-header block keeps publishing for that header.
 * A <header> inside the page content (an article's or a section's) is never the page header.
 */
function boot( html, headerStyles = {}, height = 64 ) {
	jest.resetModules();
	document.documentElement.removeAttribute( 'style' );
	document.body.innerHTML = html;
	window.matchMedia = () => ( { matches: false, addEventListener() {}, removeEventListener() {} } );
	for ( const [ selector, rules ] of Object.entries( headerStyles ) ) {
		const el = document.querySelector( selector );
		Object.assign( el.style, rules );
		el.getBoundingClientRect = () => ( { height, top: 0, bottom: height, left: 0, right: 0, width: 0 } );
	}
	global.ResizeObserver = undefined;
	// eslint-disable-next-line global-require
	require( '../../src/header-behaviours/view.js' );
	return document.documentElement.style.getPropertyValue( '--sgs-header-height' );
}

const BANNER = '<header class="sgs-container sgs-on-light" id="top"><p>Menu</p></header><main><article><header id="in-article"><h1>T</h1></header></article></main>';

test( 'a container header that is not pinned publishes an explicit 0px', () => {
	expect( boot( BANNER, { '#top': { position: 'relative' } } ) ).toBe( '0px' );
} );

test( 'control: a container header that is pinned publishes its own height', () => {
	expect( boot( BANNER, { '#top': { position: 'sticky', top: '0px' } } ) ).toBe( '64px' );
} );

test( 'a <header> inside an article is not taken for the page header', () => {
	expect( boot( '<main><article><header id="in-article"><h1>T</h1></header></article></main>', { '#in-article': { position: 'relative' } } ) ).toBe( '' );
} );

test( 'control: a page with a site-header block still publishes for it', () => {
	expect( boot( '<header class="sgs-site-header" id="top"></header>' + BANNER.replace( 'id="top"', 'id="second"' ), { '#top': { position: 'relative' } } ) ).toBe( '0px' );
} );
