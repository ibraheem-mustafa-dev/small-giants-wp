/**
 * @jest-environment jsdom
 *
 * sgs/post-grid: the pressed filter holds for every later page, "All" returns to the block's own query, and the
 * pagination follows the filtered page count.
 */

const card = '<article class="sgs-post-grid__card">n</article>';
let urls;
let totals;
let observed;
let intersect;

const tick = () => new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
const sent = ( i = urls.length - 1 ) => {
	const params = new URL( urls[ i ], 'http://x.test' ).searchParams;
	return { page: params.get( 'page' ), categories: params.get( 'categories' ), tags: params.get( 'tags' ) };
};
const $ = ( selector ) => document.querySelector( selector );
const press = async ( selector ) => {
	$( selector ).click();
	await tick();
};

async function mount( { pagination, query = {}, controls } ) {
	jest.resetModules();
	urls = [];
	observed = [];
	window.history.replaceState( null, '', '/' );
	window.matchMedia = () => ( { matches: false, addEventListener() {} } );
	window.requestAnimationFrame = ( f ) => f();
	window.HTMLElement.prototype.scrollIntoView = () => {};
	window.IntersectionObserver = class {
		constructor( callback ) {
			intersect = async () => {
				await callback( [ { isIntersecting: true } ] );
				await tick();
			};
		}
		observe( el ) {
			observed.push( el );
		}
		unobserve() {}
		disconnect() {}
	};
	jest.doMock( '../../src/shared/rest-nonce', () => ( {
		fetchWithNonce: async ( url ) => {
			urls.push( String( url ) );
			const params = new URL( url, 'http://x.test' ).searchParams;
			const key = params.get( 'categories' ) || params.get( 'tags' ) || '';
			return {
				ok: true,
				json: async () => ( {
					html: card,
					totalPages: totals[ key ] ?? 5,
					totalPosts: 9,
					currentPage: Number( params.get( 'page' ) ),
				} ),
			};
		},
	} ) );
	jest.doMock( '../../src/blocks/post-grid/view-carousel.js', () => ( { initCarousel: () => {} } ) );
	document.body.innerHTML = `
		<div class="sgs-post-grid" data-pagination="${ pagination }" data-layout="grid" data-sgs-query='${ JSON.stringify( { postType: 'post', postsPerPage: 3, filterTaxonomy: 'category', ...query } ) }'>
			<div class="sgs-post-grid__live-region"></div>
			<div class="sgs-post-grid__filters">
				<button class="sgs-post-grid__filter" data-filter-id="" aria-pressed="true">All</button>
				<button class="sgs-post-grid__filter" data-filter-id="7" aria-pressed="false">Seven</button>
				<button class="sgs-post-grid__filter" data-filter-id="9" aria-pressed="false">Nine</button>
			</div>
			<div class="sgs-post-grid__inner"><article>a</article></div>
			${ controls }
		</div>`;
	await import( '../../src/blocks/post-grid/view.js' );
}

const loadMore = '<div class="sgs-post-grid__load-more-wrap"><button class="sgs-post-grid__load-more" data-current-page="1" data-total-pages="5">More</button></div>';
const numbered = '<nav class="sgs-post-grid__pagination">' + [ 1, 2, 3, 4, 5 ].map( ( p ) => `<button type="button" class="sgs-post-grid__page-btn${ 1 === p ? ' sgs-post-grid__page-btn--current' : '' }" data-page="${ p }"${ 1 === p ? ' aria-current="page"' : '' }>${ p }</button>` ).join( '' ) + '</nav>';
const sentinel = '<div class="sgs-post-grid__sentinel" data-current-page="1" data-total-pages="5"></div>';

beforeEach( () => {
	totals = { 7: 2, 9: 4 };
} );

test( 'load more after a filter asks for the filtered page 2', async () => {
	await mount( { pagination: 'load-more', controls: loadMore } );
	await press( '[data-filter-id="7"]' );
	await press( '.sgs-post-grid__load-more' );
	expect( sent() ).toEqual( { page: '2', categories: '7', tags: null } );
} );

test( 'a load more button that reached the last page comes back with the next filter, from page 2', async () => {
	await mount( { pagination: 'load-more', controls: loadMore } );
	await press( '[data-filter-id="7"]' );
	await press( '.sgs-post-grid__load-more' );
	expect( $( '.sgs-post-grid__load-more-wrap' ).hidden ).toBe( true );
	await press( '[data-filter-id="9"]' );
	expect( $( '.sgs-post-grid__load-more-wrap' ).hidden ).toBe( false );
	expect( $( '.sgs-post-grid__load-more' ).disabled ).toBe( false );
	expect( $( '.sgs-post-grid__load-more' ).textContent ).toBe( 'More' );
	await press( '.sgs-post-grid__load-more' );
	expect( sent() ).toEqual( { page: '2', categories: '9', tags: null } );
} );

test( '"All" keeps the block\'s own categories, for the filtered load and the pages after it', async () => {
	await mount( { pagination: 'load-more', query: { categories: '3,4' }, controls: loadMore } );
	await press( '[data-filter-id="7"]' );
	await press( '[data-filter-id=""]' );
	expect( sent() ).toEqual( { page: '1', categories: '3,4', tags: null } );
	await press( '.sgs-post-grid__load-more' );
	expect( sent() ).toEqual( { page: '2', categories: '3,4', tags: null } );
} );

test( 'a tag filter asks by tag and keeps the block\'s categories', async () => {
	await mount( { pagination: 'load-more', query: { filterTaxonomy: 'post_tag', categories: '3', tags: '5' }, controls: loadMore } );
	await press( '[data-filter-id="9"]' );
	expect( sent() ).toEqual( { page: '1', categories: '3', tags: '9' } );
	await press( '[data-filter-id=""]' );
	expect( sent() ).toEqual( { page: '1', categories: '3', tags: '5' } );
} );

test( 'numbered pages follow the filtered count and stay filtered', async () => {
	await mount( { pagination: 'standard', controls: numbered } );
	await press( '[data-filter-id="7"]' );
	expect( document.querySelectorAll( '.sgs-post-grid__page-btn' ) ).toHaveLength( 2 );
	expect( $( '[aria-current="page"]' ).textContent ).toBe( '1' );
	await press( '.sgs-post-grid__page-btn[data-page="2"]' );
	expect( sent() ).toEqual( { page: '2', categories: '7', tags: null } );
	expect( window.location.search ).toBe( '' );
	await press( '[data-filter-id=""]' );
	expect( document.querySelectorAll( '.sgs-post-grid__page-btn' ) ).toHaveLength( 5 );
	await press( '.sgs-post-grid__page-btn[data-page="4"]' );
	expect( window.location.search ).toBe( '?pg=4' );
	await press( '[data-filter-id="9"]' );
	expect( window.location.search ).toBe( '' );
} );

test( 'infinite scroll carries the filter and starts again after reaching the end', async () => {
	await mount( { pagination: 'infinite', controls: sentinel } );
	await press( '[data-filter-id="7"]' );
	await intersect();
	expect( sent() ).toEqual( { page: '2', categories: '7', tags: null } );
	expect( $( '.sgs-post-grid__sentinel' ).hidden ).toBe( true );
	const watched = observed.length;
	await press( '[data-filter-id="9"]' );
	expect( $( '.sgs-post-grid__sentinel' ).hidden ).toBe( false );
	expect( observed.length ).toBeGreaterThan( watched );
	await intersect();
	expect( sent() ).toEqual( { page: '2', categories: '9', tags: null } );
} );
