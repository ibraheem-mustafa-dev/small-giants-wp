// The heading a shop draft names after its filter state (Spec 48 FR-48-61): a heading element bound to a chain of
// "exactly one choice of this filter: that choice's words" falling to a state key that links set.
//   h1: {{ title }}   title: q.brands.length === 1 ? q.brands[0] : (q.shapes.length === 1 ? q.shapes[0] : S.section)
// The shape is what is read, never the names: every filter is a key a list's filter callback reads, and the fall-back is
// a state key with a starting word. `names` are the other words the draft's handlers set that key to on a click
// (lib/intake-routing.mjs::readRouting), which the built shop picks by address (includes/woocommerce/shop-settings/
// heading.php). A draft with no such heading answers null.
import { resolveName } from './intake-ast.mjs';
import { catalogueSources } from './catalogue-source.mjs';
import { readRouting } from './intake-routing.mjs';
import { parseTemplate } from './shop-parts-read.mjs';
import { valuesOf } from './shop-parts-logic.mjs';

const HEADINGS = new Set( [ 'h1', 'h2', 'h3', 'h4', 'h5', 'h6' ] );
const HOLE = /^\s*\{\{\s*([\w$]+)\s*\}\}\s*$/;

// The bindings the heading elements of a template print as their only words.
function headingBindings( node, out = [] ) {
	const kids = node.children || [];
	if ( HEADINGS.has( node.tag ) && 1 === kids.length && HOLE.test( kids[ 0 ].text || '' ) ) {
		out.push( HOLE.exec( kids[ 0 ].text )[ 1 ] );
	}
	kids.filter( ( c ) => c.tag ).forEach( ( c ) => headingBindings( c, out ) );
	return out;
}

// The name a value reads: a member's property (`q.brands`), else a variable's own name.
const nameOf = ( n ) => ( 'MemberExpression' === n?.type && ! n.computed ? n.property.name : 'Identifier' === n?.type ? n.name : null );
const isNumber = ( n, value ) => 'NumericLiteral' === n?.type && value === n.value;

// The filter key a test `<key>.length === 1` asks about, or null.
function onlyOne( test ) {
	if ( 'BinaryExpression' !== test?.type || ! /^===?$/.test( test.operator ) ) {
		return null;
	}
	const length = isNumber( test.right, 1 ) ? test.left : isNumber( test.left, 1 ) ? test.right : null;
	return 'MemberExpression' === length?.type && 'length' === length.property?.name ? nameOf( length.object ) : null;
}

// { filters, key } of one heading value, or null when it is not the chain.
function chainOf( L, value ) {
	let node = 'Identifier' === value?.type ? resolveName( L, value )?.init : value;
	const filters = [];
	while ( 'ConditionalExpression' === node?.type ) {
		const key = onlyOne( node.test );
		const first = node.consequent;
		if ( ! key || 'MemberExpression' !== first.type || ! first.computed || ! isNumber( first.property, 0 ) || nameOf( first.object ) !== key ) {
			return null;
		}
		filters.push( key );
		node = node.alternate;
	}
	const key = nameOf( 'LogicalExpression' === node?.type ? node.left : node );
	return filters.length && key ? { filters, key } : null;
}

// Every literal word a click handler sets the key to, the starting word left out. A draft whose routing no adapter reads
// (FR-48-26) has no such handler to follow.
function namesSet( folder, key, start ) {
	let links = [];
	try {
		links = readRouting( { folder } ).links;
	} catch {
		links = [];
	}
	const sets = links.flatMap( ( l ) => ( l.filter || [] ).flatMap( ( c ) => c.set ) );
	return [ ...new Set( sets.filter( ( s ) => s.key === key && 'string' === typeof s.value && s.value && s.value !== start ).map( ( s ) => s.value ) ) ];
}

// { binding, key, start, filters, names } for a handoff folder, or null. `facts`: lib/draft-shop-query.mjs::logicFacts'
// `defaults` (each state key's starting word) and `filtered` (the keys a list's filter reads).
export function headingOf( { folder, facts } ) {
	for ( const src of catalogueSources( folder ).sources.filter( ( s ) => 'logic' === s.kind ) ) {
		for ( const binding of headingBindings( parseTemplate( src.text ) ) ) {
			for ( const value of valuesOf( src.idx, binding ) ) {
				const chain = chainOf( src.idx, value );
				const start = chain ? facts.defaults?.[ chain.key ] : undefined;
				if ( chain && 'string' === typeof start && ! facts.filtered.has( chain.key ) && chain.filters.every( ( k ) => facts.filtered.has( k ) ) ) {
					return { binding, key: chain.key, start, filters: chain.filters, names: namesSet( folder, chain.key, start ) };
				}
			}
		}
	}
	return null;
}
