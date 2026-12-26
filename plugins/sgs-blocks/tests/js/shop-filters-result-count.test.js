/**
 * The drawer's live count (theme/sgs-theme/assets/js/sgs-shop-filters-extras.js) asks the Store API for the
 * products the page itself lists: those visible in the shop, or in search on a search page.
 */

const fs = require( 'fs' );
const path = require( 'path' );

const FILE = path.resolve( __dirname, '..', '..', '..', '..', 'theme', 'sgs-theme', 'assets', 'js', 'sgs-shop-filters-extras.js' );

function askedFor( resultCount ) {
	window.sgsShopFilters = { resultCount: { endpoint: 'https://example.test/wp-json/wc/store/v1/products', label: 'Show %d', priceDecimals: 2, ...resultCount } };
	document.body.innerHTML = '<dialog id="sgs-shop-filters"><button class="sgs-shop-filters__apply">Show</button></dialog>';
	window.fetch = jest.fn( () => Promise.resolve( { headers: { get: () => '16' } } ) );
	// eslint-disable-next-line no-new-func
	new Function( fs.readFileSync( FILE, 'utf8' ) )();
	jest.advanceTimersByTime( 500 );
	return new URL( window.fetch.mock.calls[ 0 ][ 0 ] ).searchParams;
}

describe( 'shop filter result count', () => {
	beforeEach( () => jest.useFakeTimers() );
	afterEach( () => {
		jest.useRealTimers();
		document.body.innerHTML = '';
		delete window.sgsShopFilters;
		delete window.fetch;
	} );

	test( 'on the shop it counts the products the catalogue lists', () => {
		const asked = askedFor( { visibility: 'catalog', search: '' } );
		expect( asked.get( 'catalog_visibility' ) ).toBe( 'catalog' );
		expect( asked.has( 'search' ) ).toBe( false );
	} );

	test( 'on a search page it counts what the search shows', () => {
		const asked = askedFor( { visibility: 'search', search: 'round frame' } );
		expect( asked.get( 'catalog_visibility' ) ).toBe( 'search' );
		expect( asked.get( 'search' ) ).toBe( 'round frame' );
	} );
} );
