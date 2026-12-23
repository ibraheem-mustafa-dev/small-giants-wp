// The records the retired calibration left in a site's database, which every copy of that database (a scratch copy, a
// push to a test site) carries: its published test product (`_sgs_cr_fixture` meta), its two brands and its attributes
// (`cr-…`). Nothing makes them any more; the catalogue step takes them off the site it builds. The product goes to the
// bin; a brand or attribute goes only when no other product uses it. Fixtures other tools make (`_sgs_fixture`,
// `sgs-fixture-`) are theirs and are left.

const BRAND_SLUGS = [ 'cr-calibration-brand', 'cr-calibration-brand-two' ];
const ATTRIBUTES = [ 'cr-colour', 'cr-size', 'cr-feature' ];

// The PHP both runs share: $sgs_left(), what the site still holds: { products: [ ids ], brands: [ term ids ], attributes: [ ids ] }.
const FIND = `$sgs_left = function () {
	$products = array_map( 'intval', get_posts( array( 'post_type' => 'product', 'post_status' => array( 'publish', 'draft', 'pending', 'private', 'future' ), 'numberposts' => -1, 'fields' => 'ids', 'meta_key' => '_sgs_cr_fixture', 'suppress_filters' => true ) ) );
	$unused = function ( $term_ids, $taxonomy ) use ( $products ) {
		$used = $term_ids ? get_objects_in_term( $term_ids, $taxonomy ) : array();
		foreach ( is_wp_error( $used ) ? array( 0 ) : array_map( 'intval', $used ) as $id ) {
			if ( ! in_array( $id, $products, true ) && ! get_post_meta( $id, '_sgs_cr_fixture', true ) ) { return false; }
		}
		return true;
	};
	$brands = array();
	foreach ( taxonomy_exists( 'product_brand' ) ? array( '${ BRAND_SLUGS.join( "', '" ) }' ) : array() as $slug ) {
		$t = get_term_by( 'slug', $slug, 'product_brand' );
		if ( $t && $unused( array( (int) $t->term_id ), 'product_brand' ) ) { $brands[] = (int) $t->term_id; }
	}
	$attributes = array();
	foreach ( function_exists( 'wc_attribute_taxonomy_id_by_name' ) ? array( '${ ATTRIBUTES.join( "', '" ) }' ) : array() as $name ) {
		$id = (int) wc_attribute_taxonomy_id_by_name( $name );
		$tax = 'pa_' . $name;
		$terms = $id && taxonomy_exists( $tax ) ? get_terms( array( 'taxonomy' => $tax, 'hide_empty' => false, 'fields' => 'ids' ) ) : array();
		if ( $id && ! is_wp_error( $terms ) && $unused( $terms, $tax ) ) { $attributes[] = $id; }
	}
	return array( 'products' => $products, 'brands' => $brands, 'attributes' => $attributes );
};`;

export const leftoverStatePhp = () => `${ FIND }
$leftovers = $sgs_left();`;

// The plan's lines from the state read.
export function planLeftovers( state ) {
	const l = state.leftovers || {};
	return [
		[ l.products, 'test product(s) to the bin' ],
		[ l.brands, 'test brand(s) deleted' ],
		[ l.attributes, 'test attribute(s) deleted' ],
	].filter( ( [ ids ] ) => ids?.length ).map( ( [ ids, what ] ) => `retired calibration: ${ ids.length } ${ what } (${ ids.join( ', ' ) })` );
}

export const leftoverApplyPhp = () => `${ FIND }
$left = $sgs_left();
foreach ( $left['products'] as $id ) { if ( wp_trash_post( $id ) ) { $done[] = 'retired calibration product ' . $id . ' binned'; } else { $issues[] = 'retired calibration product ' . $id . ' not binned'; } }
foreach ( $left['brands'] as $id ) { if ( true === wp_delete_term( $id, 'product_brand' ) ) { $done[] = 'retired calibration brand ' . $id . ' deleted'; } else { $issues[] = 'retired calibration brand ' . $id . ' not deleted'; } }
foreach ( $left['attributes'] as $id ) { if ( wc_delete_attribute( $id ) ) { $done[] = 'retired calibration attribute ' . $id . ' deleted'; } else { $issues[] = 'retired calibration attribute ' . $id . ' not deleted'; } }`;
