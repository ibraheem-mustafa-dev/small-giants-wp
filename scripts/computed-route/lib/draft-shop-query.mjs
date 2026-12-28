// The shop query a draft's own filter settings make (Spec 48 FR-48-6 "Links"): what a click handler sets on the shop's filter
// state (lib/intake-routing.mjs::filterParts) as the address parameters the built shop reads.
//   - brands, categories and tags: `brands=<term slug>`;
//   - a filter the client's catalogue holds as a facet (catalogue.json `facets`, matched by the draft state key):
//     `filter_<slug>=<term slug>` (several choices of one facet add `query_type_<slug>=or`), a yes/no one the slug of its one term;
//   - a number the draft's filter compares with the product's price, or a choice of a price facet: `max_price` or `min_price`;
//   - a sort order the shop can offer (lib/template-piece-shop-sort.mjs::sortOptionsOf's orders): `orderby`;
//   - words for the key the shop's heading falls back to (lib/draft-shop-heading.mjs): `sgs_heading=<their slug>`, the
//     saved heading the built shop prints;
//   - a value that is the state's own starting value sets nothing, and neither does a key the draft's filter never reads (a
//     heading, an open menu).
// A setting the filter reads that the site has no parameter for is named (`why`) and no query is made: an address that shows
// more than the draft does is the wrong destination.
// A query that filters by one brand and nothing else (a saved heading's words narrow nothing) also names it (`brand`), the
// link writer's cue to use the brand's own page (lib/draft-link.mjs).
import { catalogueSources } from './catalogue-source.mjs';
import { testOf } from './catalogue-facets.mjs';
import { headingOf } from './draft-shop-heading.mjs';
import { isFn, keyName, subtree } from './intake-ast.mjs';
import { orderFor } from './template-piece-shop-sort.mjs';
import { productFieldsOf } from './template-pieces-context.mjs';

// WooCommerce's taxonomy query keys (`?brands=`, `?categories=`, `?tags=`), written under the draft's own key, and the
// taxonomy each filters.
export const SHOP_GROUP_TAXONOMIES = { brands: 'product_brand', categories: 'product_cat', tags: 'product_tag' };
export const SHOP_FILTER_GROUPS = Object.keys( SHOP_GROUP_TAXONOMIES );

// WordPress's slug for a term name (sanitize_title: accents folded, entities and every character outside a-z 0-9 space _ - dropped,
// runs of spaces and dashes one dash), the slug the catalogue builder's wp_set_object_terms gives a brand named so.
export const termSlug = ( name ) => String( name ).normalize( 'NFKD' ).replace( /[\u0300-\u036f]/g, '' ).toLowerCase().replace( /&.+?;/g, '' )
	.replace( /[^a-z0-9 _-]/g, '' ).replace( /\s+/g, '-' ).replace( /-+/g, '-' ).replace( /^-+|-+$/g, '' );

const LITERAL = /^(?:String|Numeric|Boolean)Literal$/;
const COMPARE = { '<': 'max', '<=': 'max', '>': 'min', '>=': 'min' };
const member = ( n ) => ( 'MemberExpression' === n?.type && ! n.computed ? n.property.name : null );

// The comparisons of the price in one list filter's callback: the record's price (`param.<price field>`) against a member
// of something else (`p.price <= f.price` bounds the price from above by the state key `price`).
function boundsIn( src, body, param, priceFields, bounds ) {
	const ofRecord = ( n ) => priceFields.includes( member( n ) ) && param === n.object.name;
	for ( const n of subtree( src.idx, body ).filter( ( x ) => 'BinaryExpression' === x.type && COMPARE[ x.operator ] ) ) {
		const [ key, side ] = ofRecord( n.left ) ? [ member( n.right ), COMPARE[ n.operator ] ] : ofRecord( n.right ) ? [ member( n.left ), 'max' === COMPARE[ n.operator ] ? 'min' : 'max' ] : [];
		key && ( bounds[ key ] = side );
	}
}

// What the draft's logic says about its filter state: `defaults` (each state key's starting literal, read from the object of
// the state that holds most filtered keys), `bounds` (state key -> 'max' or 'min', boundsIn) and `filtered` (the keys a
// list's filter callback reads).
export function logicFacts( sources, priceFields = [] ) {
	const defaults = {};
	const bounds = {};
	const filtered = new Set();
	for ( const src of sources ) {
		for ( const n of src.idx.all ) {
			const fn = 'CallExpression' === n.type && 'filter' === member( n.callee ) ? n.arguments[ 0 ] : null;
			if ( fn && isFn( fn ) && 'Identifier' === fn.params[ 0 ]?.type ) {
				testOf( src, fn.body, fn.params[ 0 ].name ).keys.forEach( ( k ) => filtered.add( k ) );
				boundsIn( src, fn.body, fn.params[ 0 ].name, priceFields, bounds );
			}
		}
	}
	const holders = [];
	for ( const src of sources ) {
		const starts = src.idx.all.filter( ( n ) => ( /^(?:Class)?Property$/.test( n.type ) && n.key && 'state' === keyName( n ) && n.value )
			|| ( 'AssignmentExpression' === n.type && 'ThisExpression' === n.left.object?.type && 'state' === member( n.left ) ) );
		for ( const start of starts ) {
			holders.push( ...subtree( src.idx, start.value ?? start.right ).filter( ( x ) => 'ObjectExpression' === x.type ).map( ( x ) => x.properties.filter( ( p ) => 'ObjectProperty' === p.type ) ) );
		}
	}
	const held = ( props ) => props.filter( ( p ) => filtered.has( keyName( p ) ) ).length;
	for ( const props of holders.sort( ( a, b ) => held( a ) - held( b ) ) ) {
		props.filter( ( p ) => LITERAL.test( p.value.type ) ).forEach( ( p ) => ( defaults[ keyName( p ) ] = p.value.value ) );
	}
	return { defaults, bounds, filtered };
}

// The facts a shop query is made from, for one client: the handoff folder's logic and the draft catalogue (null: none).
export function shopFacts( { folder, catalogue = null } ) {
	const { sources } = catalogueSources( folder );
	const fields = productFieldsOf( folder );
	const order = ( key, value ) => sources.map( ( s ) => orderFor( s.idx, key, value, fields ) ).find( ( o ) => undefined !== o );
	const facts = logicFacts( sources, fields.price );
	return { facets: catalogue?.facets || [], ...facts, order, heading: headingOf( { folder, facts } ) };
}

// The values one item gives the handler's settings: Map( key -> values ), or { why } when the item holds no value for one.
function valuesBy( set, item ) {
	const by = new Map();
	for ( const p of set ) {
		const value = p.field ? String( item?.[ p.field ] ?? '' ).trim() : p.value;
		if ( p.field && ! termSlug( value ) ) {
			return { why: `filtered by its item's ${ p.field } (${ p.key }), and the item names no such value` };
		}
		by.set( p.key, [ ...( by.get( p.key ) || [] ), value ] );
	}
	return { by };
}

// { query: [ [ name, value ] ], brand? } for one handler's settings (`set`: [ { key, value } | { key, field } ], `field` the item's own
// value), or { why }. `facts` null or empty: only brands, categories and tags are known.
export function shopQuery( set, item, facts = null ) {
	const { by, why } = valuesBy( set, item );
	if ( why ) {
		return { why };
	}
	const query = [];
	let brand = null;
	const slugs = ( values ) => values.map( termSlug ).join( ',' );
	for ( const [ key, all ] of by ) {
		const values = all.filter( ( v ) => '' !== v && v !== facts?.defaults?.[ key ] && false !== v );
		if ( ! values.length ) {
			continue;
		}
		if ( facts?.heading?.key === key ) {
			facts.heading.names.includes( values[ 0 ] ) && query.push( [ 'sgs_heading', termSlug( values[ 0 ] ) ] );
			continue;
		}
		const facet = facts?.facets?.find( ( f ) => f.key === key );
		const order = facet || SHOP_FILTER_GROUPS.includes( key ) || facts?.bounds?.[ key ] ? undefined : facts?.order?.( key, values[ 0 ] );
		if ( SHOP_FILTER_GROUPS.includes( key ) ) {
			brand = 'brands' === key && 1 === values.length ? values[ 0 ] : brand;
			query.push( [ key, slugs( values ) ] );
		} else if ( 'price' === facet?.kind ) {
			const term = facet.terms.find( ( t ) => t.value === values[ 0 ] );
			[ 'min', 'max' ].forEach( ( side ) => undefined !== term?.[ side ] && query.push( [ `${ side }_price`, String( term[ side ] ) ] ) );
		} else if ( facet && 'boolean' === facet.kind ) {
			query.push( [ `filter_${ facet.slug }`, termSlug( facet.terms[ 0 ]?.name ?? facet.slug ) ] );
		} else if ( facet ) {
			query.push( [ `filter_${ facet.slug }`, slugs( values ) ], ...( values.length > 1 ? [ [ `query_type_${ facet.slug }`, 'or' ] ] : [] ) );
		} else if ( facts?.bounds?.[ key ] && 'number' === typeof values[ 0 ] ) {
			query.push( [ `${ facts.bounds[ key ] }_price`, String( values[ 0 ] ) ] );
		} else if ( order ) {
			'menu_order' !== order && query.push( [ 'orderby', order ] );
		} else if ( null === order || facts?.filtered?.has( key ) ) {
			return { why: `narrowed by the draft's "${ key }", which the site holds no address parameter for` };
		}
	}
	const narrows = query.filter( ( [ name ] ) => 'sgs_heading' !== name );
	return { query, ...( null !== brand && 1 === narrows.length ? { brand } : {} ) };
}

// The settings of the handler one item runs, from a loop's cases ([ { of?, set } ], `of` the item's own literal words): the one
// handler all items share, else the case whose words the item prints. null when no one case is the item's.
export function caseFor( cases, item ) {
	const shared = cases.filter( ( c ) => ! c.of );
	const mine = shared.length ? shared : cases.filter( ( c ) => {
		const held = Object.keys( c.of ).filter( ( k ) => undefined !== item?.[ k ] && null !== item[ k ] );
		return held.length && held.every( ( k ) => termSlug( item[ k ] ) === termSlug( c.of[ k ] ) );
	} );
	return 1 === new Set( mine.map( ( c ) => JSON.stringify( c.set ) ) ).size ? mine[ 0 ].set : null;
}
