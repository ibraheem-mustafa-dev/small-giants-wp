// What each option of a choice-flow question holds and does, read option by option from the draft's code (Spec 48 FR-48-6,
// Spec 43). The fact record keeps the distinct values a hole takes across a loop, so "included" on two options of four cannot be
// paired with them; here the list the loop draws (`useOptions`) is followed to its items through lib/intake-ast-eval.mjs and
// every field is read on the item itself. Nothing is guessed: a field that is not one static value is UNREAD.
//   field    what a template hole of the item prints (`{{ o.price }}`), null when the item does not hold it;
//   writes   the state fields the item's click writes ({ use: 'distance', step: 1 }), through `setState` or the component's own
//            helper around it, with the state object they sit in (`lens`), on the branches that item takes;
//   calls    the names of the functions the click runs on those branches.
import { classMethod, isFn, isThisMember, keyName, propName, resolveName, subtree } from './intake-ast.mjs';
import { elementsOf, oneString, propRefs, ref, resolveRefs, staticTruth } from './intake-ast-eval.mjs';
import { initialStateObject } from './intake-state-objects.mjs';
import { written } from './catalogue-options.mjs';

export const UNREAD = Symbol( 'unread' );
const LITERAL = new Set( [ 'StringLiteral', 'NumericLiteral', 'BooleanLiteral' ] );

// The one static value of an expression: a string, number, boolean or null, else UNREAD.
function valueAt( idx, node, env ) {
	if ( LITERAL.has( node?.type ) ) {
		return node.value;
	}
	if ( 'NullLiteral' === node?.type ) {
		return null;
	}
	const truth = node ? staticTruth( idx, node, env ) : null;
	return truth ?? ( node ? oneString( idx, node, env ) : null ) ?? UNREAD;
}

// The items of the list a render value holds, or [] when it cannot be followed to its data.
export function itemsOf( d, binding ) {
	const node = d?.values.get( binding );
	return node ? elementsOf( d.idx, ref( node ) ) : [];
}

// The value of an item's field: null when the item does not hold it.
export function fieldOf( d, item, name ) {
	const refs = propRefs( d.idx, [ item ], name );
	return refs.length > 1 ? UNREAD : refs.length ? valueAt( d.idx, refs[ 0 ].node, refs[ 0 ].env ) : null;
}

// The calls a function runs for one item: a branch its test rules out, and what follows a branch that returns, are left out.
function callsIn( idx, fn, env ) {
	const dead = [];
	const nodes = subtree( idx, fn );
	for ( const t of nodes.filter( ( n ) => /^(IfStatement|ConditionalExpression)$/.test( n.type ) ) ) {
		const truth = staticTruth( idx, t.test, env );
		if ( null === truth ) {
			continue;
		}
		const taken = truth ? t.consequent : t.alternate;
		const left = truth ? t.alternate : t.consequent;
		left && dead.push( [ left.start, left.end ] );
		const last = 'BlockStatement' === taken?.type ? taken.body.at( -1 ) : taken;
		'ReturnStatement' === last?.type && dead.push( [ t.end, idx.parent.get( t )?.end ?? t.end ] );
	}
	return nodes.filter( ( n ) => 'CallExpression' === n.type && ! dead.some( ( [ from, to ] ) => n.start >= from && n.end <= to ) );
}

// The function a call runs when it is the component's own (a method or a local), else null.
function calledFn( idx, call ) {
	const m = isThisMember( call.callee ) ? classMethod( idx, propName( call.callee ) ) : 'Identifier' === call.callee.type ? resolveName( idx, call.callee )?.init : null;
	const fn = 'ClassProperty' === m?.type ? m.value : m;
	return isFn( fn ) ? fn : null;
}

// The state object a helper merges its argument into (`patch => this.setState( s => ( { lens: { ...s.lens, ...patch } } ) )` gives
// `lens`; one that passes it on whole gives ''), or null when the helper writes no state from it.
function holderOf( idx, fn ) {
	const param = fn.params[ 0 ]?.name;
	for ( const c of param ? subtree( idx, fn ).filter( ( n ) => 'CallExpression' === n.type && isThisMember( n.callee, 'setState' ) ) : [] ) {
		const names = ( n ) => subtree( idx, n ).some( ( x ) => 'Identifier' === x.type && param === x.name );
		const body = written( c );
		if ( 'Identifier' === body?.type && param === body.name ) {
			return '';
		}
		const key = ( 'ObjectExpression' === body?.type ? body.properties : [] ).find( ( p ) => 'ObjectProperty' === p.type && names( p.value ) );
		if ( key ) {
			return keyName( key );
		}
	}
	return null;
}

// What an item's click does: { writes [{ holder ('' for the state itself), key, value, next (the value is the field plus one) }],
// calls [name] }, or null when its handler is no function the draft holds.
export function clickOf( d, item, handler ) {
	const { idx } = d;
	const at = propRefs( idx, [ item ], handler ).find( ( r ) => isFn( r.node ) );
	if ( ! at ) {
		return null;
	}
	const out = { writes: [], calls: [] };
	for ( const c of callsIn( idx, at.node, at.env ) ) {
		const name = propName( c.callee ) ?? c.callee.name;
		name && out.calls.push( name );
		const own = isThisMember( c.callee, 'setState' );
		const fn = own ? null : calledFn( idx, c );
		const holder = own ? '' : fn ? holderOf( idx, fn ) : null;
		const body = null === holder ? null : written( c );
		for ( const p of 'ObjectExpression' === body?.type ? body.properties : [] ) {
			if ( 'ObjectProperty' === p.type && keyName( p ) ) {
				const key = keyName( p );
				const sum = 'BinaryExpression' === p.value.type && '+' === p.value.operator && key === propName( p.value.left ) && 1 === p.value.right.value;
				out.writes.push( { holder, key, value: valueAt( idx, p.value, at.env ), next: sum } );
			}
		}
	}
	return out;
}

// The value a state field holds when the component starts, or UNREAD.
export function initialValue( d, { holder, key } ) {
	const state = initialStateObject( d.idx );
	const of = ( obj, name ) => ( 'ObjectExpression' === obj?.type ? obj.properties.find( ( p ) => 'ObjectProperty' === p.type && name === keyName( p ) )?.value : null );
	const node = of( holder ? of( state, holder ) : state, key );
	return node ? valueAt( d.idx, node, new Map() ) : UNREAD;
}

// The state field a render value compares with one value (`lq1: L.step === 1` gives { key: 'step', value: 1 }), or null.
export function comparedField( d, binding ) {
	const n = d?.values.get( binding );
	return 'BinaryExpression' === n?.type && /^===?$/.test( n.operator ) && propName( n.left ) && LITERAL.has( n.right.type ) ? { key: propName( n.left ), value: n.right.value } : null;
}

// The words a render value takes for each value of a state field, from the list it indexes by that field
// (`… + stepNames[ L.step ]`): an array of strings, or null.
export function wordsByField( d, binding, key ) {
	const node = d?.values.get( binding );
	const pick = ( node ? subtree( d.idx, node ) : [] ).find( ( n ) => 'MemberExpression' === n.type && n.computed && key === propName( n.property ) );
	const words = pick ? elementsOf( d.idx, ref( pick.object ) ).map( ( r ) => valueAt( d.idx, r.node, r.env ) ) : [];
	return words.length && words.every( ( w ) => 'string' === typeof w ) ? words : null;
}

const FIND = new Set( [ 'find', 'findLast' ] );

// The item field a render value takes from the chosen item of a list (`finishOptions.find( o => o.k === L.finish )`, kept in a
// name, then `.filter`), or null when it reads no item of that list.
export function chosenField( d, binding, list ) {
	const { idx } = d;
	const listNode = d.values.get( list );
	const held = ( n ) => ( 'Identifier' === n?.type ? resolveName( idx, n )?.init ?? n : n );
	const source = held( listNode );
	const finds = ( n ) => ( n ? subtree( idx, n ) : [] ).some( ( c ) => 'CallExpression' === c.type && FIND.has( propName( c.callee ) ) && source && held( c.callee.object ) === source );
	const node = d.values.get( binding );
	const read = ( node ? subtree( idx, node ) : [] ).find( ( n ) => 'MemberExpression' === n.type && ! n.computed && finds( held( n.object ) ) );
	return read ? propName( read ) : null;
}

// The words an expression gives when the state field `key` holds `value`: text, sums of text, names, and a table indexed by that
// field (`{ distance: 'Distance' }[ L.use ]`). Returns { words (null when not read), by (the expression reads the field) }.
function wordsWhen( d, node, key, value, depth = 0 ) {
	const { idx } = d;
	if ( 'StringLiteral' === node?.type ) {
		return { words: node.value, by: false };
	}
	if ( 'Identifier' === node?.type && depth < 12 ) {
		return wordsWhen( d, resolveName( idx, node )?.init ?? null, key, value, depth + 1 );
	}
	if ( 'BinaryExpression' === node?.type && '+' === node.operator ) {
		const [ a, b ] = [ node.left, node.right ].map( ( n ) => wordsWhen( d, n, key, value, depth + 1 ) );
		return { words: null === a.words || null === b.words ? null : a.words + b.words, by: a.by || b.by };
	}
	if ( 'MemberExpression' === node?.type && node.computed && key === propName( node.property ) ) {
		const refs = propRefs( idx, resolveRefs( idx, ref( node.object ) ), String( value ) );
		const words = 1 === refs.length ? valueAt( idx, refs[ 0 ].node, refs[ 0 ].env ) : null;
		return { words: 'string' === typeof words ? words : null, by: true };
	}
	return { words: null, by: false };
}

// How the running lines name each answer of a question. fields: the line's two printed fields ([ 'k', 'v' ]); key: the state field
// the question's click writes; values: the value each option writes. The line whose first field reads that field names each
// answer itself ("Distance lenses"); one whose second field alone does has a fixed name ("Prescription") and words per answer
// ("Sending it later"). Returns { label (the fixed name, or null), words [per option, null when not read] }, or null.
export function lineWords( d, { fields, key, values } ) {
	const { idx } = d;
	const prop = ( o, name ) => o.properties.find( ( p ) => 'ObjectProperty' === p.type && name === keyName( p ) )?.value ?? null;
	const lines = subtree( idx, d.method ).filter( ( n ) => 'ObjectExpression' === n.type && fields.every( ( f ) => prop( n, f ) ) );
	for ( const at of [ 0, 1 ] ) {
		for ( const line of lines ) {
			const read = values.map( ( v ) => wordsWhen( d, prop( line, fields[ at ] ), key, v ) );
			const label = at ? wordsWhen( d, prop( line, fields[ 0 ] ), key, null ) : null;
			if ( read.some( ( r ) => r.by && null !== r.words ) && ( ! at || null !== label.words ) ) {
				return { label: label?.words ?? null, words: read.map( ( r ) => r.words ) };
			}
		}
	}
	return null;
}
