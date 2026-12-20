// The delay a draft computes from a list item's index (`Math.min( i * 26, 320 )`, `140 + i * 55`, `80 + Math.min( k * 45, 360 )`,
// or the inventory's `stagger` field) as a start offset, a step and a maximum. Read by lib/motion-layers.mjs::delayOf (one
// item's own delay) and lib/fill-motion-stagger.mjs (the stagger of a block that prints its items).
import { parseExpression } from '@babel/parser';
import { compact } from './motion-record-text.mjs';

// The schema's ranges for the helper's three timings (motion.schema.json::$defs.Stagger).
export const LIMITS = { offset: 10000, step: 2000, cap: 20000 };
const constant = ( f ) => f && 0 === f.step && null === f.cap && null === f.index;

// The text of a name or a plain member read (`i`, `rv.i`), or null.
function nameOf( n ) {
	if ( 'Identifier' === n.type ) {
		return n.name;
	}
	const object = 'MemberExpression' === n.type && ! n.computed ? nameOf( n.object ) : null;
	return object && 'Identifier' === n.property.type ? `${ object }.${ n.property.name }` : null;
}

// One expression as the delay `min( offset + step * index, cap )` over one index name: { offset, step, cap, index, bare }
// (`bare` while the index is not yet multiplied by a step), or null for any other shape (a random term, a product of two names, a maximum, a call other than Math.min).
function linear( n ) {
	if ( 'NumericLiteral' === n.type ) {
		return { offset: n.value, step: 0, cap: null, index: null };
	}
	const name = nameOf( n );
	if ( name ) {
		return { offset: 0, step: 1, cap: null, index: name, bare: true };
	}
	if ( 'LogicalExpression' === n.type && /^(?:\|\||\?\?)$/.test( n.operator ) && 'NumericLiteral' === n.right.type && 0 === n.right.value ) {
		return linear( n.left );
	}
	if ( 'UnaryExpression' === n.type && '+' === n.operator ) {
		return linear( n.argument );
	}
	if ( 'CallExpression' === n.type && 'MemberExpression' === n.callee.type && 'Math' === n.callee.object.name && 'min' === n.callee.property.name && 2 === n.arguments.length ) {
		const [ a, b ] = n.arguments.map( linear );
		const [ c, f ] = constant( a ) ? [ a, b ] : constant( b ) ? [ b, a ] : [];
		return c && f ? { ...f, cap: null === f.cap ? c.offset : Math.min( f.cap, c.offset ) } : null;
	}
	if ( 'BinaryExpression' !== n.type ) {
		return null;
	}
	const a = linear( n.left );
	const b = linear( n.right );
	if ( ! a || ! b || ( a.index && b.index && a.index !== b.index ) ) {
		return null;
	}
	const index = a.index ?? b.index;
	if ( '+' === n.operator && ( null === a.cap || constant( b ) ) && ( null === b.cap || constant( a ) ) ) {
		const cap = null !== a.cap ? a.cap + b.offset : null !== b.cap ? b.cap + a.offset : null;
		return { offset: a.offset + b.offset, step: a.step + b.step, cap, index, bare: a.bare || b.bare };
	}
	if ( '-' === n.operator && constant( b ) ) {
		return { offset: a.offset - b.offset, step: a.step, cap: null === a.cap ? null : a.cap - b.offset, index, bare: a.bare };
	}
	if ( '*' === n.operator && ( constant( a ) || constant( b ) ) ) {
		const [ c, f ] = constant( a ) ? [ a, b ] : [ b, a ];
		return c.offset >= 0 ? { offset: f.offset * c.offset, step: f.step * c.offset, cap: null === f.cap ? null : f.cap * c.offset, index } : null;
	}
	return null;
}

// The stagger a record's delay states: { offset, step, cap } (cap the maximum total delay, the offset included), or
// { refused } for an index formula the helper cannot hold, or null when the record states no per-item delay (a literal
// delay, no delay, or a text that is not a formula). A delay expression the helper can hold is the draft's own text and
// wins over the inventory's `stagger` object ({ ms, base_ms, cap_ms }), which states the same three values with its
// `cap_ms` capping the step-times-index term only: the start offset is added on top (`80 + Math.min( i, 10 ) * 35` is
// { base_ms: 80, ms: 35, cap_ms: 350 } and its last item waits 430).
export function staggerOf( r ) {
	const text = r?.delay_ms;
	const expressed = 'string' === typeof text ? fromExpression( text ) : null;
	if ( expressed && ! expressed.refused ) {
		return expressed;
	}
	const s = r?.stagger;
	if ( s && 'object' === typeof s && 'number' === typeof s.ms ) {
		const offset = s.base_ms ?? 0;
		return checked( { offset, step: s.ms, cap: null == s.cap_ms ? null : offset + s.cap_ms }, `stagger ${ JSON.stringify( s ) }` );
	}
	return expressed;
}

// The stagger one delay expression states, or null / { refused } as staggerOf says.
function fromExpression( text ) {
	let ast;
	try {
		ast = parseExpression( text );
	} catch {
		return null;
	}
	const f = linear( ast );
	if ( f && ! f.index ) {
		return null;
	}
	// A name that no step multiplies (`delay: d`) is a value the code computes elsewhere, not an item's index.
	if ( ! f || f.bare ) {
		return { refused: `the delay "${ text }" is not a start offset plus a step times the item's index with an optional maximum, which is all the stagger helper holds (Spec 38A §8)` };
	}
	return checked( f, `the delay "${ text }"` );
}

function checked( { offset, step, cap }, what ) {
	const ok = [ offset, step, cap ?? 0 ].every( Number.isFinite ) && offset >= 0 && step > 0 && ( null === cap || cap >= offset ) && offset <= LIMITS.offset && step <= LIMITS.step && ( null === cap || cap <= LIMITS.cap );
	return ok ? compact( { offset, step, cap } ) : { refused: `${ what } gives a start offset of ${ offset }ms, a step of ${ step }ms and a maximum of ${ cap ?? 'none' }, outside what the stagger helper holds (offset 0 to ${ LIMITS.offset }ms, step above 0 to ${ LIMITS.step }ms, a maximum not below the offset up to ${ LIMITS.cap }ms)` };
}
