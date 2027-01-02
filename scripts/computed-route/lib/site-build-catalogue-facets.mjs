// The facets of the catalogue step of the site build (Spec 48 FR-48-92): each facet of catalogue.json
// (lib/catalogue-facets.mjs) made on one site as a global WooCommerce attribute (`pa_<slug>`, type select, ordered by
// the terms' custom order) with its terms, each colour term's `_sgs_swatch_color`, and each product's terms as a
// filter-only product attribute (not a variation, not shown on the product page), the shape the hand-built seeds of the
// client sites use. A facet a variation attribute already is (`axis`) is not written again, but its global attribute (made by
// the products step as that variation attribute) is read and its id recorded like a written facet's (`attributeFacets`), so the
// shop's filter by it carries an attribute id.
//   - plan (reads only): per facet `create` (no attribute has its slug), `complete` (it lacks a term, or a term lacks its
//     swatch) or `exists`; a slug WooCommerce reserves stops the run; an attribute of that slug under another name is
//     noted and used as it is. A product lacks a facet when it does not carry the attribute, or lacks one of its terms
//     and either the catalogue made it or it has none of that attribute's terms (a product another author made keeps the
//     terms it has);
//   - apply: creates what is missing and adds terms; it never removes a term or renames an attribute.
// A colour dot (`_sgs_swatch_color`), a facet's or a product choice's: written where the term has none. One in another colour
// than the catalogue's is corrected only when every product wearing the term is one the route made (its SKU, the mark that
// decides prices); a term any other product wears keeps its dot.
import { SKU_PREFIX } from './catalogue-read.mjs';

// `$sgs_dot_ours( $term, $mine )`: is this term's dot the route's to correct? `$mine` is a product the route made that is
// about to wear a term nothing wears yet.
export const DOT_OURS_PHP = `$sgs_dot_ours = function ( $t, $mine = false ) {
	$wearers = get_objects_in_term( (int) $t->term_id, $t->taxonomy );
	if ( is_wp_error( $wearers ) || ( ! $wearers && ! $mine ) ) { return false; }
	foreach ( $wearers as $w ) {
		if ( 0 !== strpos( (string) get_post_meta( (int) $w, '_sku', true ), '${ SKU_PREFIX }' ) ) { return false; }
	}
	return true;
};`;

const b64 = ( v ) => Buffer.from( JSON.stringify( v ) ).toString( 'base64' );

// A term name as WordPress reads it back, decoded: its name sanitiser stores `&` as `&amp;` (and quotes and angle brackets as
// their entities), while the catalogue holds the draft's own words, so the site's names are decoded before they are compared
// (the draft's never are: a name the draft writes with a literal `&amp;` is stored `&amp;amp;` and decodes back to it).
const ENTITIES = { '&amp;': '&', '&#038;': '&', '&#38;': '&', '&quot;': '"', '&#039;': "'", '&#39;': "'", '&apos;': "'", '&lt;': '<', '&gt;': '>' };
export const decodeName = ( s ) => String( s ?? '' ).replace( /&(?:amp|quot|apos|lt|gt|#0?38|#0?39);/g, ( e ) => ENTITIES[ e ] ?? e );

// The dots of a product's choices and pick groups the site holds in another colour than the catalogue's, of those the route may
// correct (`s.dots`: { taxonomy: { term name: colour } }), as the plan names them.
export function dotLacks( p, s ) {
	return [ ...( p.attributes || [] ), ...( p.picks || [] ) ].flatMap( ( a ) => {
		const held = Object.fromEntries( Object.entries( s.dots?.[ `pa_${ a.slug }` ] || {} ).map( ( [ name, colour ] ) => [ decodeName( name ), colour ] ) );
		return a.options.filter( ( o ) => o.swatch && held[ o.term ] && held[ o.term ].toLowerCase() !== o.swatch.toLowerCase() ).map( ( o ) => `dot ${ o.swatch } for ${ o.term } (now ${ held[ o.term ] })` );
	} );
}

export const writtenFacets = ( catalogue ) => attributeFacets( catalogue ).filter( ( f ) => ! f.axis );
// Every facet that is a global attribute on the site: the written ones and the variation axes a facet names (the attribute the
// products step makes for a product's choice). Their ids are read and recorded in `sites.<site>.attributes`.
// A price facet is WooCommerce's own price filter, never an attribute.
export const attributeFacets = ( catalogue ) => ( catalogue.facets || [] ).filter( ( f ) => 'price' !== f.kind );
const taxOf = ( slug ) => `pa_${ slug }`;

// The facets plan: { actions: [{ slug, action, say }], notes, problems }.
export function planFacets( catalogue, state ) {
	const actions = [];
	const notes = [];
	const problems = [];
	for ( const f of writtenFacets( catalogue ) ) {
		const s = state.facets?.[ f.slug ] || { id: 0, label: '', reserved: false, terms: {} };
		const list = f.terms.map( ( t ) => `${ t.name }${ t.swatch ? ` ${ t.swatch }` : '' }` ).join( ', ' );
		if ( s.reserved ) {
			problems.push( `facet "${ f.label }": WooCommerce reserves the attribute slug "${ f.slug }"` );
			continue;
		}
		if ( ! s.id ) {
			actions.push( { slug: f.slug, action: 'create', say: `create attribute ${ taxOf( f.slug ) } "${ f.label }" (${ f.kind }${ f.wildcard ? `, "${ f.wildcard }" carries every term` : '' }) with ${ f.terms.length } term(s): ${ list }` } );
			continue;
		}
		if ( s.label && s.label !== f.label ) {
			notes.push( `attribute ${ taxOf( f.slug ) } is named "${ s.label }" on the site, the draft's filter "${ f.label }"; its name is left` );
		}
		const terms = Object.fromEntries( Object.entries( s.terms || {} ).map( ( [ k, v ] ) => [ decodeName( k ), v ] ) );
		const held = ( t ) => Object.prototype.hasOwnProperty.call( terms, t.name );
		const lack = f.terms.filter( ( t ) => ! held( t ) );
		const bare = f.terms.filter( ( t ) => t.swatch && held( t ) && ! terms[ t.name ] );
		const what = [ lack.length && `term(s) ${ lack.map( ( t ) => t.name ).join( ', ' ) }`, bare.length && `the swatch of ${ bare.map( ( t ) => t.name ).join( ', ' ) }` ].filter( Boolean );
		actions.push( { slug: f.slug, action: what.length ? 'complete' : 'exists', say: what.length ? `complete attribute ${ taxOf( f.slug ) } (id ${ s.id }): add ${ what.join( ' and ' ) }` : `exists attribute ${ taxOf( f.slug ) } (id ${ s.id })` } );
	}
	return { actions, notes, problems };
}

// What one found product lacks of its facets (names, for the plan line). ours: the catalogue made it (its SKU).
export function facetLack( catalogue, p, s ) {
	const out = [];
	const ours = s.sku === p.sku;
	for ( const f of writtenFacets( catalogue ) ) {
		const want = p.facets?.[ f.slug ] || [];
		if ( ! want.length ) {
			continue;
		}
		const have = ( s.facets?.[ f.slug ] || [] ).map( decodeName );
		const lack = want.filter( ( n ) => ! have.includes( n ) );
		if ( ! ( s.attributes || [] ).includes( taxOf( f.slug ) ) || ( lack.length && ( ours || ! have.length ) ) ) {
			out.push( `${ f.label } ${ ( lack.length ? lack : want ).join( '/' ) }` );
		}
	}
	return out;
}

// The plan line's facet part for a product to create.
export const facetSay = ( catalogue, p ) => {
	const parts = writtenFacets( catalogue ).filter( ( f ) => p.facets?.[ f.slug ]?.length ).map( ( f ) => `${ f.label } ${ p.facets[ f.slug ].join( '/' ) }` );
	return parts.length ? `; filters ${ parts.join( ', ' ) }` : '';
};

export const tallyFacets = ( actions ) => Object.fromEntries( [ 'create', 'complete', 'exists' ].map( ( k ) => [ k, actions.filter( ( a ) => a.action === k ).length ] ) );

// The read's PHP: `$facets` (per slug of every attribute facet, axes included: id, label, reserved, terms name -> swatch) and
// `$sgs_product_facets( $id )` (per written slug: the product's term names).
export function facetStatePhp( catalogue ) {
	return `$facet_in = json_decode( base64_decode( '${ b64( writtenFacets( catalogue ).map( ( f ) => f.slug ) ) }' ), true );
$attribute_in = json_decode( base64_decode( '${ b64( attributeFacets( catalogue ).map( ( f ) => f.slug ) ) }' ), true );
$facets = array();
foreach ( $attribute_in as $slug ) {
	$tax = wc_attribute_taxonomy_name( $slug );
	$aid = (int) wc_attribute_taxonomy_id_by_name( $tax );
	$terms = array();
	$got = $aid && taxonomy_exists( $tax ) ? get_terms( array( 'taxonomy' => $tax, 'hide_empty' => false ) ) : array();
	foreach ( is_array( $got ) ? $got : array() as $t ) { $terms[ $t->name ] = (string) get_term_meta( $t->term_id, '_sgs_swatch_color', true ); }
	$attr = $aid ? wc_get_attribute( $aid ) : null;
	$facets[ $slug ] = array( 'id' => $aid, 'label' => $attr ? (string) $attr->name : '', 'reserved' => (bool) wc_check_if_attribute_name_is_reserved( $slug ), 'terms' => (object) $terms );
}
$sgs_product_facets = function ( $id ) use ( $facet_in ) {
	$out = array();
	foreach ( $facet_in as $slug ) {
		$tax = wc_attribute_taxonomy_name( $slug );
		$names = taxonomy_exists( $tax ) ? wp_get_object_terms( $id, $tax, array( 'fields' => 'names' ) ) : array();
		$out[ $slug ] = is_wp_error( $names ) ? array() : $names;
	}
	return (object) $out;
};
`;
}

// The write's PHP: makes or completes each facet's attribute and terms (needs the `$attribute` and `$term` closures
// and `$done` / `$issues`), and defines `$sgs_assign_facets( $id, $p, $ours )`, which gives one product its terms.
export function facetApplyPhp( catalogue ) {
	const facets = writtenFacets( catalogue ).map( ( f ) => ( { slug: f.slug, label: f.label, terms: f.terms } ) );
	return `${ DOT_OURS_PHP }
$sgs_dot = function ( $t, $colour, $mine = false ) use ( $sgs_dot_ours, &$done ) {
	$to = sanitize_hex_color( (string) $colour );
	$was = (string) get_term_meta( $t->term_id, '_sgs_swatch_color', true );
	if ( ! $to || 0 === strcasecmp( $was, $to ) || ( '' !== $was && ! $sgs_dot_ours( $t, $mine ) ) ) { return; }
	update_term_meta( $t->term_id, '_sgs_swatch_color', $to );
	if ( '' !== $was ) { $done[] = 'swatch ' . $t->name . ' ' . $to . ' in place of ' . $was; }
};
$facet_defs = json_decode( base64_decode( '${ b64( facets ) }' ), true );
$facet_tax = array();
foreach ( $facet_defs as $f ) {
	$tax = $attribute( $f['label'], $f['slug'] );
	if ( ! $tax ) { $issues[] = 'facet attribute ' . $f['slug'] . ' not created'; continue; }
	foreach ( $f['terms'] as $pos => $ft ) {
		$had = get_term_by( 'name', $ft['name'], $tax );
		$t = $had ? $had : $term( $ft['name'], $tax );
		if ( ! $t ) { $issues[] = 'facet term ' . $tax . ' ' . $ft['name'] . ' not created'; continue; }
		if ( ! $had ) { update_term_meta( $t->term_id, 'order', (int) $pos ); $done[] = 'term ' . $tax . ' ' . $ft['name']; }
		$sgs_dot( $t, $ft['swatch'] );
	}
	$facet_tax[ $f['slug'] ] = $tax;
}
$sgs_assign_facets = function ( $id, $p, $ours ) use ( $facet_tax, &$done ) {
	$wc = wc_get_product( $id );
	if ( ! $wc ) { return; }
	$attrs = $wc->get_attributes();
	$changed = array();
	foreach ( (array) ( $p['facets'] ?? array() ) as $slug => $names ) {
		if ( ! isset( $facet_tax[ $slug ] ) ) { continue; }
		$tax = $facet_tax[ $slug ];
		if ( isset( $attrs[ $tax ] ) && $attrs[ $tax ]->get_variation() ) { continue; }
		$have = wp_get_object_terms( $id, $tax, array( 'fields' => 'ids' ) );
		$have = is_wp_error( $have ) ? array() : array_map( 'intval', $have );
		if ( $have && ! $ours && isset( $attrs[ $tax ] ) ) { continue; }
		$ids = $have;
		foreach ( $names as $n ) {
			$t = get_term_by( 'name', $n, $tax );
			if ( $t && ! in_array( (int) $t->term_id, $ids, true ) ) { $ids[] = (int) $t->term_id; }
		}
		if ( $ids === $have && isset( $attrs[ $tax ] ) ) { continue; }
		// A copy: WooCommerce writes only an attribute list that differs (!==) from the one it holds, so an attribute edited in
		// place is never saved.
		$a = isset( $attrs[ $tax ] ) ? clone $attrs[ $tax ] : new WC_Product_Attribute();
		if ( ! isset( $attrs[ $tax ] ) ) {
			$a->set_id( wc_attribute_taxonomy_id_by_name( $tax ) );
			$a->set_name( $tax );
			$a->set_visible( false );
			$a->set_variation( false );
			$a->set_position( count( $attrs ) );
		}
		$a->set_options( $ids );
		$attrs[ $tax ] = $a;
		wp_set_object_terms( $id, $ids, $tax );
		$changed[] = $tax;
	}
	if ( $changed ) {
		$wc->set_attributes( $attrs );
		$wc->save();
		$done[] = $p['draftId'] . ': filters ' . implode( ', ', $changed );
	}
};
`;
}

// The shop's category filter keeps the draft's order (Spec 48 FR-48-92): catalogue.json `categories` lists the categories in the
// order of the draft's chip list, and the shop's category filter sorts by WooCommerce's term `order` meta (the skeleton's
// sortOrder menu_order-asc, data/skeleton-decisions.json `optionSetFilter.categoryFilter`). A term is found as WordPress finds it
// when a product is given the category by name (term_exists: its slug, then its name, case-insensitively).
// The categories in the draft's order that a product the run keeps names (a dropped product's category is not made).
export function shopCategories( catalogue ) {
	const named = new Set( ( catalogue.products || [] ).filter( ( p ) => ! ( catalogue.dropped || [] ).includes( p.draftId ) ).flatMap( ( p ) => p.categories || [] ) );
	return ( catalogue.categories || [] ).filter( ( c ) => named.has( c ) );
}

// The categories plan: { actions: [{ name, action: 'create' | 'complete' | 'exists', place, say }], notes }. `state.categories`:
// name -> { id, order } (order null when the term has no `order` meta), as categoryStatePhp reads it; a read without it plans none.
//   - every category has an order and no two share one: a deliberate order (a person's drag in Products > Categories, or the draft's
//     placed by an earlier run), kept; noted when it differs from the draft's;
//   - some order is unique, not 0 and not the category's own draft place (an order equal to its place is the route's, written by an
//     earlier run) while others are missing or shared: partly set by a person, left as it is and noted;
//   - otherwise (missing, or tied, as the 0 WooCommerce gives every category made in wp-admin): each category takes its place in
//     the draft's order. `place` is null on a term that is only made.
export function planCategories( catalogue, state ) {
	if ( ! state.categories ) {
		return { actions: [], notes: [] };
	}
	const names = shopCategories( catalogue );
	const rows = names.map( ( name, place ) => {
		const s = state.categories[ name ] || {};
		const order = s.id && null !== s.order && undefined !== s.order && '' !== s.order && Number.isFinite( Number( s.order ) ) ? Number( s.order ) : null;
		return { name, place, id: s.id || 0, order };
	} );
	const orders = rows.map( ( r ) => r.order );
	const shared = ( o ) => orders.filter( ( x ) => x === o ).length > 1;
	const site = () => rows.map( ( r ) => `${ r.name } ${ null === r.order ? 'none' : r.order }` ).join( ', ' );
	const made = ( r, place ) => ( { name: r.name, action: 'create', place, say: `create category "${ r.name }"${ null === place ? '' : ` at place ${ place } of the shop's order` }` } );
	const exists = ( r ) => ( { name: r.name, action: 'exists', place: null, say: `exists category "${ r.name }" (term ${ r.id }, order ${ r.order ?? 'none' })` } );
	if ( rows.every( ( r ) => null !== r.order ) && ! orders.some( shared ) ) {
		const follows = orders.every( ( o, i ) => 0 === i || o > orders[ i - 1 ] );
		return { actions: rows.map( exists ), notes: follows ? [] : [ `the shop's category order on the site (${ site() }) differs from the draft's (${ names.join( ', ' ) }); it is a deliberate order, so it is left: change it in Products > Categories` ] };
	}
	if ( rows.some( ( r ) => null !== r.order && 0 !== r.order && ! shared( r.order ) && r.order !== r.place ) ) {
		return { actions: rows.map( ( r ) => ( r.id ? exists( r ) : made( r, null ) ) ), notes: [ `the shop's category order on the site is partly set by a person (${ site() }), so the draft's order (${ names.join( ', ' ) }) is not written: set it in Products > Categories` ] };
	}
	return { actions: rows.map( ( r ) => ( ! r.id ? made( r, r.place ) : r.order === r.place ? exists( r ) : { name: r.name, action: 'complete', place: r.place, say: `complete category "${ r.name }" (term ${ r.id }, order ${ r.order ?? 'none' }): its place ${ r.place } in the shop's order` } ) ), notes: [] };
}

// The read's PHP: `$categories` (per category name: its product_cat term id and its `order` meta, null when it has none).
export function categoryStatePhp( catalogue ) {
	return `$category_in = json_decode( base64_decode( '${ b64( shopCategories( catalogue ) ) }' ), true );
$categories = array();
foreach ( $category_in as $name ) {
	$tid = $sgs_cat_id( $name );
	$categories[ $name ] = array( 'id' => $tid, 'order' => $tid && metadata_exists( 'term', $tid, 'order' ) ? (string) get_term_meta( $tid, 'order', true ) : null );
}
`;
}

// The write's PHP, run after the products (whose categories make their terms): each planned category (planCategories' create and
// complete actions) is made when no product made it and takes its place where the plan gives one. Needs `$sgs_cat_id`, `$done`
// and `$issues`.
export function categoryApplyPhp( actions ) {
	const steps = ( actions || [] ).filter( ( a ) => 'create' === a.action || 'complete' === a.action ).map( ( a ) => ( { name: a.name, place: a.place ?? null } ) );
	return `$category_steps = json_decode( base64_decode( '${ b64( steps ) }' ), true );
foreach ( $category_steps as $c ) {
	$tid = $sgs_cat_id( $c['name'] );
	if ( ! $tid ) { $r = wp_insert_term( $c['name'], 'product_cat' ); $tid = is_wp_error( $r ) ? 0 : (int) $r['term_id']; }
	if ( ! $tid ) { $issues[] = 'category ' . $c['name'] . ' not created'; continue; }
	if ( null !== $c['place'] ) { update_term_meta( $tid, 'order', (int) $c['place'] ); $done[] = 'category ' . $c['name'] . ' at place ' . $c['place']; }
}
`;
}
