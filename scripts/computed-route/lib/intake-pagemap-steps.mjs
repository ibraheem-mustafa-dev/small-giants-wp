// Whether a group of pick lists is shown in steps (Spec 48 FR-48-30): a choice flow asks its questions one step at a time,
// so its pick lists never all render together. Read from the draft's code, never from words or position:
//   - gated steps: two of the lists sit behind `sc-if` gates (inside the group's element) that compare the same state key
//     with different values (`lq0: L.step === 0`, `lq1: L.step === 1`, or named constants `S.step === FIRST`), so at most
//     one of them shows;
//   - a moving step: the click handlers of two of the lists write the same state key with different literal values
//     (`setL({ use: o.k, step: 1 })`, `setL({ thick: o.k, step: 2 })`);
//   - a counted step: a list's pick, or another control of the group (a Next button), moves a state key by a number from
//     its own value (`step: L.step + 1`), and that key is one a gate inside the group reads or one the logic indexes a
//     list with (`STEPS[ L.step ]`).
// Writes are read through `setState` (or its updater), through a local patch helper that calls it, and through the
// logic's own functions and methods a handler calls, to a depth of 3. Pick lists that all render together and move no
// shared state (a product builder showing every choice at once) are no stepped group: they stay part of their page.
import { attrOf, readBinding, propName, keyName, isFn, isThisMember, subtree } from './intake-ast.mjs';
import { renderValsOf } from './skeleton-narrowing.mjs';

const LITERAL = new Set( [ 'StringLiteral', 'NumericLiteral', 'BooleanLiteral' ] );
const literal = ( n ) => ( LITERAL.has( n?.type ) ? String( n.value ) : null );
const MOVED = '±';
const DEPTH = 3;

const bindingExpr = ( value ) => {
	try {
		return value ? readBinding( value )?.expr ?? null : null;
	} catch {
		return null;
	}
};

// Every node of an expression tree (one parsed from a binding, outside the logic's index).
function walk( n, out = [] ) {
	if ( n && 'object' === typeof n && 'string' === typeof n.type ) {
		out.push( n );
		for ( const [ k, v ] of Object.entries( n ) ) {
			if ( ! [ 'loc', 'start', 'end', 'extra', 'range' ].includes( k ) ) {
				( Array.isArray( v ) ? v : [ v ] ).forEach( ( c ) => walk( c, out ) );
			}
		}
	}
	return out;
}
const nodesOf = ( d, n ) => ( d.idx && logicOf( d ).inIdx.has( n ) ? subtree( d.idx, n ) : walk( n ) );

// A dotted path of a non-computed member chain (`L.step`, `STEPS.first`), else null.
const pathOf = ( n ) => ( 'Identifier' === n?.type ? n.name : 'MemberExpression' === n?.type && ! n.computed && pathOf( n.object ) ? `${ pathOf( n.object ) }.${ n.property.name }` : null );

// The logic's object properties of a name (fallback when a binding does not resolve through renderVals).
const propsNamed = ( d, name ) => ( name && d.idx ? d.idx.all.filter( ( n ) => ( 'ObjectProperty' === n.type || 'ObjectMethod' === n.type ) && keyName( n ) === name ) : [] );
const valueOf = ( p ) => ( 'ObjectMethod' === p.type ? p : p.value );

// The logic nodes a template binding expression names: a renderVals key, a member of a renderVals object literal
// (`{{ wraps.options }}`), else every property of its last name (a loop variable's member).
function resolve( d, expr ) {
	const vals = d.idx ? renderValsOf( d ) : new Map();
	if ( 'Identifier' === expr?.type ) {
		return vals.has( expr.name ) ? [ vals.get( expr.name ) ] : propsNamed( d, expr.name ).map( valueOf );
	}
	if ( 'MemberExpression' === expr?.type && ! expr.computed ) {
		const own = resolve( d, expr.object ).filter( ( o ) => 'ObjectExpression' === o?.type )
			.flatMap( ( o ) => o.properties.filter( ( p ) => 'ObjectProperty' === p.type && ! p.computed && keyName( p ) === expr.property.name ).map( ( p ) => p.value ) );
		return own.length ? own : propsNamed( d, expr.property.name ).map( valueOf );
	}
	return [];
}

// The state keys an expression reads as `<x>.key` (non-computed members), and those it indexes with (`a[ S.key ]`).
const memberKeys = ( nodes ) => nodes.filter( ( n ) => 'MemberExpression' === n.type && ! n.computed ).map( ( n ) => n.property.name );

// The `key=value` an sc-if gate tests: its bound expression (or the value of the renderVals name it binds) compares
// `<x>.key` with `==`/`===` against a literal (its value) or a named constant (`@<path>`).
export function gateTest( d, gate ) {
	const expr = bindingExpr( attrOf( gate, 'value' ) );
	for ( const v of 'BinaryExpression' === expr?.type ? [ expr ] : resolve( d, expr ) ) {
		if ( 'BinaryExpression' === v?.type && /^={2,3}$/.test( v.operator ) ) {
			for ( const [ mem, other ] of [ [ v.left, v.right ], [ v.right, v.left ] ] ) {
				const value = literal( other ) ?? ( pathOf( other ) ? `@${ pathOf( other ) }` : null );
				if ( propName( mem ) && null !== value && ! ( 'MemberExpression' === other.type && propName( other ) === propName( mem ) ) ) {
					return `${ propName( mem ) }=${ value }`;
				}
			}
		}
	}
	return null;
}

// The state keys an sc-if gate's expression reads (`<x>.key` anywhere in it, an index included).
function gateKeys( d, gate ) {
	const expr = bindingExpr( attrOf( gate, 'value' ) );
	return 'Identifier' === expr?.type || 'MemberExpression' === expr?.type ? resolve( d, expr ).flatMap( ( v ) => memberKeys( nodesOf( d, v ) ) ) : memberKeys( walk( expr ) );
}

// Per draft, once: the logic's named functions (local consts and function declarations, class methods, function-valued
// properties) by name, the names whose body reaches `setState` (directly or through another of them), and the state keys
// the logic indexes a list with.
const cache = new WeakMap();
function logicOf( d ) {
	if ( cache.has( d ) ) {
		return cache.get( d );
	}
	const fns = new Map();
	const add = ( name, fn ) => name && fn && fns.set( name, [ ...( fns.get( name ) || [] ), fn ] );
	for ( const n of d.idx?.all || [] ) {
		if ( 'VariableDeclarator' === n.type && 'Identifier' === n.id?.type && isFn( n.init ) ) {
			add( n.id.name, n.init );
		} else if ( 'FunctionDeclaration' === n.type ) {
			add( n.id?.name, n );
		} else if ( /ClassMethod|ObjectMethod/.test( n.type ) ) {
			add( keyName( n ), n );
		} else if ( ( 'ObjectProperty' === n.type || 'ClassProperty' === n.type ) && isFn( n.value ) ) {
			add( keyName( n ), n.value );
		}
	}
	const calleeName = ( c ) => ( 'Identifier' === c?.type ? c.name : propName( c ) );
	const callsIn = ( fn ) => subtree( d.idx, fn ).filter( ( x ) => 'CallExpression' === x.type );
	const setters = new Set();
	for ( let grew = true; grew; ) {
		grew = false;
		for ( const [ name, list ] of fns ) {
			if ( ! setters.has( name ) && list.some( ( fn ) => callsIn( fn ).some( ( c ) => 'setState' === propName( c.callee ) || ( ( 'Identifier' === c.callee.type || isThisMember( c.callee ) ) && setters.has( calleeName( c.callee ) ) ) ) ) ) {
				setters.add( name );
				grew = true;
			}
		}
	}
	const indexKeys = new Set( ( d.idx?.all || [] ).filter( ( n ) => 'MemberExpression' === n.type && n.computed ).flatMap( ( n ) => memberKeys( subtree( d.idx, n.property ) ) ) );
	const out = { fns, setters, indexKeys, calleeName, inIdx: new Set( d.idx?.all || [] ) };
	cache.set( d, out );
	return out;
}

// A written value: its literal, MOVED when it is the key's own value plus or minus a number (`step: L.step + 1`), else null.
function written( key, v ) {
	if ( null !== literal( v ) ) {
		return literal( v );
	}
	const own = ( n ) => 'MemberExpression' === n?.type && ! n.computed && n.property.name === key;
	if ( 'BinaryExpression' === v?.type && /^[+-]$/.test( v.operator ) && ( ( own( v.left ) && 'NumericLiteral' === v.right.type ) || ( own( v.right ) && 'NumericLiteral' === v.left.type ) ) ) {
		return MOVED;
	}
	return 'UpdateExpression' === v?.type && own( v.argument ) ? MOVED : null;
}

// The `key=value` pairs the calls inside `node` write to component state (`value` a literal, or MOVED): an object
// literal passed to `setState` (or returned by its updater) or to a function that reaches it (a patch helper), following
// the logic's own functions a call names to a depth of 3.
export function stateWrites( d, node, depth = 0, seen = new Set() ) {
	if ( ! d.idx || ! node || depth > DEPTH ) {
		return [];
	}
	const { fns, setters, calleeName } = logicOf( d );
	const out = [];
	for ( const call of nodesOf( d, node ).filter( ( n ) => 'CallExpression' === n.type ) ) {
		const name = calleeName( call.callee );
		// Only a call of the logic's own function is followed: a local name or `this.<name>`, never another object's method.
		const own = 'Identifier' === call.callee.type || isThisMember( call.callee );
		const arg = 'setState' === name || ( own && setters.has( name ) ) ? call.arguments[ 0 ] : null;
		const obj = 'ObjectExpression' === arg?.type ? arg : isFn( arg ) && 'ObjectExpression' === arg.body?.type ? arg.body : null;
		for ( const p of ( obj?.properties || [] ).filter( ( x ) => 'ObjectProperty' === x.type && ! x.computed ) ) {
			const value = written( keyName( p ), p.value );
			null !== value && out.push( `${ keyName( p ) }=${ value }` );
		}
		for ( const fn of own && 'setState' !== name && fns.has( name ) ? fns.get( name ) : [] ) {
			if ( ! seen.has( fn ) ) {
				seen.add( fn );
				out.push( ...stateWrites( d, fn, depth + 1, seen ) );
			}
		}
	}
	return out;
}

// Whether two of the lists hold the same key with different literal values (`sets[i]` the `key=value` pairs of list i).
function moves( sets ) {
	const seen = new Map();
	for ( const [ i, set ] of sets.entries() ) {
		for ( const kv of set ) {
			const at = kv.indexOf( '=' );
			const [ key, value ] = [ kv.slice( 0, at ), kv.slice( at + 1 ) ];
			if ( MOVED === value ) {
				continue;
			}
			const prior = seen.get( key ) || [];
			if ( prior.some( ( p ) => p.list !== i && p.value !== value ) ) {
				return true;
			}
			seen.set( key, [ ...prior, { list: i, value } ] );
		}
	}
	return false;
}

// Whether the pick lists `lists` (sc-for nodes) inside the element `node` of draft `d` are shown in steps. Lists bound to
// the same logic (the same binding, or bindings resolving to the same nodes) count once.
export function steppedLists( d, node, lists ) {
	const inside = ( x ) => {
		for ( let up = x.parent; up && '#root' !== up.name; up = up.parent ) {
			if ( up === node ) {
				return true;
			}
		}
		return false;
	};
	const gateOf = ( list ) => {
		for ( let up = list.parent; up && up !== node && '#root' !== up.name; up = up.parent ) {
			if ( 'sc-if' === up.name ) {
				return up;
			}
		}
		return null;
	};
	const owned = new Map();
	for ( const l of lists ) {
		const targets = resolve( d, bindingExpr( attrOf( l, 'list' ) ) );
		const key = targets.length ? targets.map( ( t ) => `${ t.start }:${ t.end }` ).sort().join( '|' ) : `list:${ attrOf( l, 'list' ) }`;
		owned.has( key ) || owned.set( key, { list: l, targets } );
	}
	const groups = [ ...owned.values() ];
	if ( moves( groups.map( ( g ) => [ gateOf( g.list ) && gateTest( d, gateOf( g.list ) ) ].filter( Boolean ) ) ) ) {
		return true;
	}
	const handlers = groups.map( ( g ) => g.targets.flatMap( ( t ) => stateWrites( d, t ) ) );
	if ( moves( handlers ) ) {
		return true;
	}
	// A counted step: a key some list's pick or another control of the group moves by a number, read by a gate of the
	// group or used as a list index.
	const others = descendantsOf( node ).filter( ( x ) => attrOf( x, 'onClick' ) && ! lists.some( ( l ) => isUnder( x, l ) ) )
		.flatMap( ( x ) => resolve( d, bindingExpr( attrOf( x, 'onClick' ) ) ) ).flatMap( ( t ) => stateWrites( d, t ) );
	const counted = new Set( [ ...handlers.flat(), ...others ].filter( ( kv ) => kv.endsWith( `=${ MOVED }` ) ).map( ( kv ) => kv.slice( 0, kv.indexOf( '=' ) ) ) );
	if ( ! counted.size ) {
		return false;
	}
	const read = new Set( [ ...logicOf( d ).indexKeys, ...descendantsOf( node ).filter( ( x ) => 'sc-if' === x.name && inside( x ) ).flatMap( ( g ) => gateKeys( d, g ) ) ] );
	return [ ...counted ].some( ( k ) => read.has( k ) );
}

const descendantsOf = ( n ) => n.children.flatMap( ( c ) => [ c, ...descendantsOf( c ) ] );
const isUnder = ( x, anc ) => {
	for ( let up = x.parent; up; up = up.parent ) {
		if ( up === anc ) {
			return true;
		}
	}
	return false;
};

// The one line a pick builder's gap row and missing-features row carry (a page-map part of kind `builder`), with where
// it sits: `row` the page-map row holding it (a WooCommerce row's buy box may hold it in its Pick a set mode, Spec 27
// FR-27-PS1; the header row holds a builder on no page, in a shared component).
export const builderLine = ( part, row = null ) => {
	const where = 'sgs_header' === row?.postType ? ' It sits in a shared component on no page, so the site chrome (the header row) holds it.' : row?.woo ? ` It sits on the WooCommerce ${ row.slug } page: check whether the buy box's Pick a set mode (Spec 27 FR-27-PS1) holds it before building it.` : '';
	return `pick builder "${ part.label }" (${ part.draftId }) shows every choice at once, with no steps: its layout is built on its page from native blocks, and the interactive builder itself is a custom build no SGS block holds.${ where }`;
};
