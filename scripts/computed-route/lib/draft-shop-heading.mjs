// The heading a shop draft names after its filter state (Spec 48 FR-48-61): a heading element bound to a chain of
// "exactly one choice of this filter: that choice's words" falling to a state key that links set.
//   h1: {{ title }}   title: q.brands.length === 1 ? q.brands[0] : (q.shapes.length === 1 ? q.shapes[0] : S.section)
// The shape is what is read, never the names: every filter is a key a list's filter callback reads, and the fall-back is
// a state key with a starting word. `names` are the other words the draft's handlers set that key to on a click
// (lib/intake-routing.mjs::readRouting), which the built shop picks by address (includes/woocommerce/shop-settings/
// heading.php). A draft with no such heading answers null.
// `lines` are the elements beside it that follow the same chain with fixed words (a small line above the heading):
//   p: {{ eyebrow }}  eyebrow: q.brands.length === 1 ? 'Brand' : (q.shapes.length === 1 ? 'Shape' : 'Shop')
// the same tests in the same order as the heading's, each giving words of its own, falling to fixed words (`own`).
import { resolveName, subtree } from './intake-ast.mjs';
import { catalogueSources } from './catalogue-source.mjs';
import { readRouting } from './intake-routing.mjs';
import { parseTemplate } from './shop-parts-read.mjs';
import { valuesOf } from './shop-parts-logic.mjs';

const HEADINGS = new Set( [ 'h1', 'h2', 'h3', 'h4', 'h5', 'h6' ] );
const HOLE = /^\s*\{\{\s*([\w$]+)\s*\}\}\s*$/;

// The bindings the elements of a template print as their only words, those of `tags` when given.
function soleBindings( node, tags = null, out = [] ) {
	const kids = node.children || [];
	if ( ( ! tags || tags.has( node.tag ) ) && 1 === kids.length && HOLE.test( kids[ 0 ].text || '' ) ) {
		out.push( HOLE.exec( kids[ 0 ].text )[ 1 ] );
	}
	kids.filter( ( c ) => c.tag ).forEach( ( c ) => soleBindings( c, tags, out ) );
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

// A value's conditionals as [ { key, then } ] and what they fall to, or null when a test is not "exactly one".
function stepsOf( L, value ) {
	let node = 'Identifier' === value?.type ? resolveName( L, value )?.init : value;
	const steps = [];
	while ( 'ConditionalExpression' === node?.type ) {
		const key = onlyOne( node.test );
		if ( ! key ) {
			return null;
		}
		steps.push( { key, then: node.consequent } );
		node = node.alternate;
	}
	return steps.length ? { steps, last: node } : null;
}

// { filters, key } of one heading value, or null when it is not the chain.
function chainOf( L, value ) {
	const read = stepsOf( L, value );
	const shows = ( { key, then } ) => 'MemberExpression' === then.type && then.computed && isNumber( then.property, 0 ) && nameOf( then.object ) === key;
	if ( ! read?.steps.every( shows ) ) {
		return null;
	}
	const key = nameOf( 'LogicalExpression' === read.last?.type ? read.last.left : read.last );
	return key ? { filters: read.steps.map( ( s ) => s.key ), key } : null;
}

const fixedWords = ( n ) => ( 'StringLiteral' === n?.type && n.value.trim() ? n.value : null );

// { words, own } of one line value: fixed words for each of the heading's `filters`, in its order, falling to fixed words.
function lineChainOf( L, value, filters ) {
	const read = stepsOf( L, value );
	if ( ! read || read.steps.length !== filters.length || read.steps.some( ( s, i ) => s.key !== filters[ i ] ) ) {
		return null;
	}
	const words = read.steps.map( ( s ) => fixedWords( s.then ) );
	const own = fixedWords( read.last );
	return own && words.every( Boolean ) ? { words, own } : null;
}

// The elements of the heading's template whose words follow its chain: [ { binding, words, own } ].
function linesOf( idx, template, filters ) {
	return [ ...new Set( soleBindings( template ) ) ].flatMap( ( binding ) => {
		const chain = valuesOf( idx, binding ).map( ( value ) => lineChainOf( idx, value, filters ) ).find( Boolean );
		return chain ? [ { binding, ...chain } ] : [];
	} );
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

// { binding, key, start, filters, names, lines } for a handoff folder, or null. `facts`: lib/draft-shop-query.mjs::logicFacts'
// `defaults` (each state key's starting word) and `filtered` (the keys a list's filter reads).
export function headingOf( { folder, facts } ) {
	for ( const src of catalogueSources( folder ).sources.filter( ( s ) => 'logic' === s.kind ) ) {
		const template = parseTemplate( src.text );
		for ( const binding of soleBindings( template, HEADINGS ) ) {
			for ( const value of valuesOf( src.idx, binding ) ) {
				const chain = chainOf( src.idx, value );
				const start = chain ? facts.defaults?.[ chain.key ] : undefined;
				if ( chain && 'string' === typeof start && ! facts.filtered.has( chain.key ) && chain.filters.every( ( k ) => facts.filtered.has( k ) ) ) {
					return { binding, key: chain.key, start, filters: chain.filters, names: namesSet( folder, chain.key, start ), lines: linesOf( src.idx, template, chain.filters ) };
				}
			}
		}
	}
	return null;
}

// The parts a joined value prints, in order: a `+` chain or a template literal.
function partsOf( node ) {
	if ( 'BinaryExpression' === node?.type && '+' === node.operator ) {
		return [ ...partsOf( node.left ), ...partsOf( node.right ) ];
	}
	if ( 'TemplateLiteral' === node?.type ) {
		return node.quasis.flatMap( ( q, i ) => [ { type: 'StringLiteral', value: q.value.cooked }, ...( node.expressions[ i ] ? partsOf( node.expressions[ i ] ) : [] ) ] );
	}
	return [ node ];
}

// The facet key a variable's own value reads (`O.find( o => o.id === S.occ )` reads "occ"), or null.
function facetKeyOf( idx, identifier, keys ) {
	const init = 'Identifier' === identifier?.type ? resolveName( idx, identifier )?.init : null;
	const read = init ? subtree( idx, init ).find( ( n ) => 'MemberExpression' === n.type && ! n.computed && keys.includes( n.property.name ) ) : null;
	return read ? read.property.name : null;
}

// A chosen record's name, as written or in small letters: { holder, lower }, or null.
function chosenName( node ) {
	const lower = 'CallExpression' === node?.type && 'toLowerCase' === node.callee?.property?.name;
	const member = lower ? node.callee.object : node;
	return 'MemberExpression' === member?.type && ! member.computed && 'Identifier' === member.object.type ? { holder: member.object, lower } : null;
}

// `cur ? 'before' + cur.name + 'after' : 'own'` with `cur` picked by a facet key: { key, before, after, lower, own }, or null.
function chosenHeading( idx, value, keys ) {
	const own = 'ConditionalExpression' === value?.type ? fixedWords( value.alternate ) : null;
	const key = own ? facetKeyOf( idx, value.test, keys ) : null;
	if ( ! key ) {
		return null;
	}
	const parts = partsOf( value.consequent );
	const at = parts.findIndex( ( p ) => chosenName( p )?.holder.name === value.test.name );
	if ( -1 === at || parts.some( ( p, i ) => i !== at && 'StringLiteral' !== p.type ) ) {
		return null;
	}
	const words = ( list ) => list.map( ( p ) => p.value ).join( '' );
	return { key, before: words( parts.slice( 0, at ) ), after: words( parts.slice( at + 1 ) ), lower: chosenName( parts[ at ] ).lower, own };
}

const lengthName = ( n ) => ( 'MemberExpression' === n?.type && 'length' === n.property?.name && 'Identifier' === n.object.type ? n.object.name : null );

// A joined value holding a filtered list's `.length`: its words with {count}, and {s} for the plural "s" a choice on
// that length adds. Null for any other value.
function countedWords( idx, value, keys ) {
	const parts = partsOf( value );
	const counts = parts.filter( ( p ) => lengthName( p ) && facetKeyOf( idx, p.object, keys ) );
	if ( 1 !== counts.length || 1 === parts.length ) {
		return null;
	}
	const name = lengthName( counts[ 0 ] );
	const words = parts.map( ( p ) => {
		if ( p === counts[ 0 ] ) {
			return '{count}';
		}
		if ( 'ConditionalExpression' === p.type && lengthName( p.test?.left ) === name && isNumber( p.test.right, 1 ) ) {
			const [ one, many ] = [ p.consequent, p.alternate ].map( ( n ) => ( 'StringLiteral' === n.type ? n.value : null ) );
			return null !== one && many === `${ one }s` ? `${ one }{s}` : null;
		}
		return 'StringLiteral' === p.type ? p.value : null;
	} );
	return words.every( ( w ) => null !== w ) && words.some( ( w ) => '{count}' !== w && w.trim() ) ? { words: words.join( '' ) } : null;
}

// A content page's own filtered list (lib/skeleton-filter-rail.mjs::listPass): the words its draft builds round the chosen
// term and round the number of results. `keys`: the catalogue's facet keys. { headings, counts }.
export function listWordsOf( { folder, file, keys } ) {
	const out = { headings: [], counts: [] };
	for ( const src of catalogueSources( folder ).sources.filter( ( s ) => 'logic' === s.kind && s.file === file ) ) {
		for ( const binding of new Set( soleBindings( parseTemplate( src.text ) ) ) ) {
			for ( const value of valuesOf( src.idx, binding ) ) {
				const heading = chosenHeading( src.idx, value, keys );
				const count = heading ? null : countedWords( src.idx, value, keys );
				heading && out.headings.push( heading );
				count && out.counts.push( count );
			}
		}
	}
	return out;
}
