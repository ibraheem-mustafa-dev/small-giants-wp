// Which surfaces' applies a surface's walk waits for (lib/site-run-solve.mjs::runPasses). An apply writes one post: the
// surface's own, or the saved template its blocks live in (lib/apply-template-surface.mjs). A walk renders its live address,
// so it reads: its own post; every post shared between pages (header, footer, drawer, menus, forms, modals, flows,
// templates); and the post of each page its walker config opens (the live address and the pages that prime a basket).
//   configPaths( text )  the live paths a walker config's text names, or null when it names none
//   walkNeeds( o )       the items whose applies must have ended before `item` is walked
//   solveNeeds( o )      the items whose Solves must have ended before `item` is Solved
import { templateOfSurface } from './apply-template-surface.mjs';

const pathOf = ( url ) => new URL( url, 'http://localhost/' ).pathname.replace( /\/*$/, '/' );

export function configPaths( text ) {
	const found = [ ...String( text ?? '' ).matchAll( /\burl"?\s*:\s*"(https?:\/\/localhost[^"]*|\/[^"]*)"/g ) ].map( ( m ) => pathOf( m[ 1 ] ) );
	return found.length ? new Set( found ) : null;
}

// `rank( item )` is lib/site-run-order.mjs::buildRank (2: a page); `config( item )` the text of the item's walker config;
// `cssInline` whether the site prints its collected CSS in the page (in file mode any save deletes the files the last one
// wrote, so a page being walked could lose its stylesheet). A template's walk, an unreadable config and file-mode CSS wait
// for every apply.
export function walkNeeds( { item, items, rank, config, cssInline } ) {
	const own = templateOfSurface( item.entry );
	const paths = cssInline && ! item.entry?.target?.template && 0 !== rank( item ) ? configPaths( config( item ) ) : null;
	if ( ! paths || ( own && 2 === rank( item ) ) ) {
		return items;
	}
	const shared = ( o ) => 2 !== rank( o ) || Boolean( templateOfSurface( o.entry ) );
	return items.filter( ( o ) => o === item || shared( o ) || ( o.address && paths.has( pathOf( o.address ) ) ) );
}

// A Solve measures the surface on its live page, so it waits for the parts that page shows: the header, footer, drawer, menus, forms,
// modals and flows (rank 1) for every template and page, and for a page also the template it is shown in (its page-map row's, or a copy made
// from it) and any template whose address its walker config opens (the shop page that fills a basket). A page with no row or an unread
// config waits for every template. A page never waits for a template it does not show: the home page is not held by the product page.
export function solveNeeds( { item, items, rank, config } ) {
	const mine = rank( item );
	const paths = 2 === mine ? configPaths( config( item ) ) : null;
	const shows = ( o ) => ! paths || ! item.row?.template || o.entry.target.template === item.row.template || o.entry.copy?.surfaces?.includes( item.key ) || ( o.address && paths.has( pathOf( o.address ) ) );
	return items.filter( ( o ) => o !== item && 1 !== mine && ( 1 === rank( o ) || ( 2 === mine && 0 === rank( o ) && shows( o ) ) ) );
}
