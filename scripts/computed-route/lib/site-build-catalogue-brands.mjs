// The catalogue step's brands (Spec 48 FR-48-92): every brand of catalogue.json's `brands` is a WooCommerce `product_brand`
// term, with or without a product. A term that exists is never renamed, merged or removed; its logo (`thumbnail_id`, the
// field WooCommerce and the brand logo helpers read) and its description take the draft's only where it has none. Each
// term's WordPress link is read for catalogue.json's `sites.<site>.brands`.

const b64 = ( v ) => Buffer.from( JSON.stringify( v ) ).toString( 'base64' );

export const brandsOf = ( catalogue ) => catalogue?.brands || [];

// The state read's part: $brands, { draft name: { id, link, logo, words } } for each listed brand the site holds.
export function brandStatePhp( catalogue ) {
	return `$brands = array();
foreach ( taxonomy_exists( 'product_brand' ) ? json_decode( base64_decode( '${ b64( brandsOf( catalogue ).map( ( b ) => b.name ) ) }' ), true ) : array() as $name ) {
	$found = term_exists( $name, 'product_brand' );
	$t = $found ? get_term( (int) ( is_array( $found ) ? $found['term_id'] : $found ), 'product_brand' ) : null;
	if ( ! $t || is_wp_error( $t ) ) { continue; }
	$link = get_term_link( $t );
	$brands[ $name ] = array( 'id' => (int) $t->term_id, 'link' => is_wp_error( $link ) ? '' : wp_make_link_relative( $link ), 'logo' => (int) get_term_meta( $t->term_id, 'thumbnail_id', true ) > 0, 'words' => '' !== trim( (string) $t->description ) );
}`;
}

// { actions: [ { name, action: create|complete|exists, logo, words, say } ], notes } from the catalogue and the state read.
export function planBrands( catalogue, state ) {
	const listed = brandsOf( catalogue );
	const notes = [];
	if ( ! listed.length ) {
		catalogue.products?.some( ( p ) => p.brand ) && ! catalogue.brands && notes.push( `catalogue.json lists no brands (it predates catalogue.brands), so only the brands a product carries are made: run node scripts/computed-route/intake.mjs --catalogue ${ catalogue.client }, then this step again` );
		return { actions: [], notes };
	}
	if ( ! state.brandTaxonomy ) {
		notes.push( `the site has no product_brand taxonomy (WooCommerce Brands), so the draft's ${ listed.length } brands are not made` );
		return { actions: [], notes };
	}
	const actions = listed.map( ( b ) => {
		const have = state.brands?.[ b.name ];
		const logo = b.logo && ! have?.logo ? b.logo.url || b.logo.asset : null;
		const words = b.words && ! have?.words ? b.words : null;
		const action = ! have ? 'create' : logo || words ? 'complete' : 'exists';
		const adds = [ logo && 'its logo', words && 'its words' ].filter( Boolean ).join( ' and ' );
		return { name: b.name, action, logo, words, say: `${ action } brand ${ b.name }${ adds ? ` with ${ adds }` : '' }` };
	} );
	return { actions, notes };
}

// The apply's part, after $image_id and before the products (which find the term by name): makes and completes the terms.
export function brandApplyPhp( actions = [] ) {
	return `foreach ( json_decode( base64_decode( '${ b64( actions.filter( ( a ) => 'exists' !== a.action ) ) }' ), true ) as $b ) {
	$found = term_exists( $b['name'], 'product_brand' );
	if ( ! $found ) {
		$found = wp_insert_term( wp_slash( $b['name'] ), 'product_brand' );
		if ( is_wp_error( $found ) ) { $issues[] = 'brand ' . $b['name'] . ': ' . $found->get_error_message(); continue; }
		$done[] = 'brand ' . $b['name'];
	}
	$tid = (int) ( is_array( $found ) ? $found['term_id'] : $found );
	if ( $b['logo'] && ! (int) get_term_meta( $tid, 'thumbnail_id', true ) ) {
		$att = $image_id( $b['logo'] );
		if ( $att ) { update_term_meta( $tid, 'thumbnail_id', $att ); $done[] = 'brand ' . $b['name'] . ': logo'; }
	}
	if ( $b['words'] && '' === trim( (string) get_term( $tid, 'product_brand' )->description ) ) {
		$r = wp_update_term( $tid, 'product_brand', array( 'description' => wp_slash( sanitize_textarea_field( $b['words'] ) ) ) );
		is_wp_error( $r ) ? ( $issues[] = 'brand ' . $b['name'] . ': ' . $r->get_error_message() ) : ( $done[] = 'brand ' . $b['name'] . ': words' );
	}
}`;
}
