// site-check.mjs: test products a shopper can see, and pictures whose file is gone.
import { SKU_PREFIX } from './shop-fixtures.mjs';

// Self-contained. The page's own-origin picture addresses (a lazy one too: the address is read, not the loaded file).
export const imageSrcsInPage = () => [ ...new Set( [ ...document.images ].map( ( i ) => i.currentSrc || i.src ).filter( ( s ) => s.startsWith( `${ location.origin }/` ) ) ) ];

// The addresses of `srcs` that do not answer. `request`: a Playwright request context; `known`: url -> status, shared
// between pages so each file is asked for once.
export async function missingImages( srcs, request, known = new Map() ) {
	const out = [];
	for ( const src of srcs ) {
		if ( ! known.has( src ) ) {
			const res = await request.head( src ).catch( () => null );
			known.set( src, res ? res.status() : null );
		}
		const status = known.get( src );
		( null === status || status >= 400 ) && out.push( `${ src } (${ status ?? 'no answer' })` );
	}
	return out;
}

// The fixture products the shop or its search lists, as "name (id)". The Store API lists hidden products unless a
// visibility is asked for.
export async function listedFixtures( request, base ) {
	const found = new Map();
	for ( const visibility of [ 'catalog', 'search' ] ) {
		for ( let page = 1; ; page++ ) {
			const res = await request.get( `${ base }/wp-json/wc/store/v1/products?per_page=100&page=${ page }&catalog_visibility=${ visibility }` );
			if ( ! res.ok() ) {
				throw new Error( `the Store API answered ${ res.status() } for its product list` );
			}
			const list = await res.json();
			list.filter( ( p ) => String( p.sku || '' ).startsWith( SKU_PREFIX ) ).forEach( ( p ) => found.set( p.id, `${ p.name } (${ p.id })` ) );
			if ( list.length < 100 ) {
				break;
			}
		}
	}
	return [ ...found.values() ];
}
