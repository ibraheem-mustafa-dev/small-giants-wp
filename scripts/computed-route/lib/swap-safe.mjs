// Whether a page with product filters changes its list in place. WooCommerce reloads the whole page instead, and marks the page, when a block
// inside the list does not state it is safe to swap in (`supports.interactivity` in its block.json). The check before a clone reads the filled
// tree (tools/value-check-worker.mjs), the check after one reads the page (after-clone.mjs).
import fs from 'node:fs';
import path from 'node:path';

const FILTERS = 'woocommerce/product-filters';
const LIST = 'woocommerce/product-collection';
const MARK = /"clientNavigationDisabled"\s*:\s*true/;

export const reloadsPage = ( html ) => html.includes( 'wp-block-woocommerce-product-filters' ) && MARK.test( html );

export const swapSafe = ( s ) => true === s || true === s?.clientNavigation;

// The SGS blocks of a tree, inside a product list, that a filter press cannot swap in; none on a tree with no filters.
export function unsafeInLists( tree, statements ) {
	let filters = false;
	const found = new Set();
	const walk = ( list, inList ) => list.forEach( ( n ) => {
		filters ||= FILTERS === n.name;
		inList && n.name?.startsWith( 'sgs/' ) && ! swapSafe( statements[ n.name ] ) && found.add( n.name );
		walk( n.innerBlocks ?? [], inList || LIST === n.name );
	} );
	walk( tree, false );
	return filters ? [ ...found ].sort() : [];
}

// Every SGS block's statement, as one checkout declares it: { 'sgs/<block>': supports.interactivity }.
export function statementsOf( repo ) {
	const root = path.join( repo, 'plugins', 'sgs-blocks', 'src', 'blocks' );
	return Object.fromEntries( fs.readdirSync( root, { recursive: true } ).map( String ).filter( ( f ) => 'block.json' === path.basename( f ) ).map( ( f ) => {
		const meta = JSON.parse( fs.readFileSync( path.join( root, f ), 'utf8' ) );
		return [ meta.name, meta.supports?.interactivity ];
	} ) );
}
