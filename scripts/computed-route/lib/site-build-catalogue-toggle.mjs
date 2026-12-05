// The shop's on-off filter (Spec 48 FR-48-61): a catalogue facet whose field is true or false (`kind: boolean`, Polarised on a frame)
// is a one-switch filter in the filter panel, never a filter block of WooCommerce's. The site build's shop step places it in the shop
// template as an `sgs/filter-switch` block (lib/site-build-shop-options.mjs::planShopBlocks, lib/site-build-shop-blocks.mjs::placeFilterSwitch):
// its attributes are the facet's attribute slug (without `pa_`), `source` `attribute`, the slug WooCommerce gave the facet's term (read
// from the site: toggleStatePhp) and the draft's toggle text as `label` (blank: the block prints "<term> only"); its place in the panel,
// first or last, is where the draft's switch row sits. The catalogue step writes no theme mod for it. The block holds one switch, so a
// second boolean facet is a note.
import { writtenFacets } from './site-build-catalogue-facets.mjs';

const b64 = ( v ) => Buffer.from( JSON.stringify( v ) ).toString( 'base64' );

// The boolean facet the switch shows: { facet, notes }, facet null when the catalogue has none.
export function toggleFacet( catalogue ) {
	const all = writtenFacets( catalogue ).filter( ( f ) => 'boolean' === f.kind );
	return { facet: all[ 0 ] || null, notes: all.slice( 1 ).map( ( f ) => `the boolean facet "${ f.label }" has no switch: the shop template holds one on-off filter, given to "${ all[ 0 ].label }"` ) };
}

// The read: the slug of the facet's term on the site ('' when the attribute or term is not made yet).
export function toggleStatePhp( facet ) {
	return `$in = json_decode( base64_decode( '${ b64( { tax: `pa_${ facet.slug }`, term: facet.terms[ 0 ].name } ) }' ), true );
$t = taxonomy_exists( $in['tax'] ) ? get_term_by( 'name', $in['term'], $in['tax'] ) : false;
echo wp_json_encode( array( 'termSlug' => $t && ! is_wp_error( $t ) ? (string) $t->slug : '' ) );`;
}

const parse = ( text ) => JSON.parse( String( text ).slice( Math.max( 0, String( text ).indexOf( '{' ) ) ) );

// Runs the switch part of the catalogue step: it writes nothing (the site build places the block), and says what the site build will
// place and whether the term is made yet. Returns 0.
export function runToggle( { catalogue, runPhp, log } ) {
	const { facet, notes } = toggleFacet( catalogue );
	notes.forEach( ( n ) => log( `note: ${ n }` ) );
	if ( ! facet ) {
		return 0;
	}
	const { termSlug } = parse( runPhp( toggleStatePhp( facet ) ) );
	log( `  on-off filter: pa_${ facet.slug } ${ termSlug ? `term ${ termSlug }` : `term "${ facet.terms[ 0 ].name }" is not made yet` } becomes an sgs/filter-switch block in the shop template (the site build places it${ termSlug ? '' : ', once the term exists' })` );
	return 0;
}
