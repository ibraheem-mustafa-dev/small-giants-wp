// Whether a group of pick lists is shown in steps (Spec 48 FR-48-30): a choice flow asks its questions one step at a time,
// so its pick lists never all render together. Read from the draft's code, never from words or position:
//   - gated steps: two of the lists sit behind `sc-if` gates (inside the group's element) that compare the same state key
//     with different values (`lq0: L.step === 0`, `lq1: L.step === 1`, or named constants `S.step === FIRST`), so at most
//     one of them shows;
//   - a moving step: the click handlers of two of the lists write the same state key with different literal values
//     (`setL({ use: o.k, step: 1 })`, `setL({ thick: o.k, step: 2 })`);
//   - a counted step: a list's pick, or another control of the group (a Next button), moves a state key by a number from
//     its own value (`step: L.step + 1`), and that key is one a gate hiding a list of the group compares (outside the
//     lists, by equality or order), or one a list of the group is picked by (`cur: STEPS[ L.step ]`, `{{ cur.options }}`).
// Writes are read through `setState` (or its updater), through a function that passes its argument on to it (a patch
// helper), and through the functions a handler calls, each call resolved to its own binding in scope (a local function,
// or the class method for `this.x`), to a depth of 3. Pick lists that all render together and move no shared state (a
// product builder showing every choice at once) are no stepped group: they stay part of their page.
import { attrOf, readBinding, propName, keyName, isFn, isThisMember, subtree, enclosingFn } from './intake-ast.mjs';
import { renderValsOf } from './skeleton-narrowing.mjs';
import { descendants } from './intake-pagemap-surfaces.mjs';

const LITERAL = new Set( [ 'StringLiteral', 'NumericLiteral', 'BooleanLiteral' ] );
const literal = ( n ) => ( LITERAL.has( n?.type ) ? String( n.value ) : null );
const MOVED = '±';
const DEPTH = 3;
const COMPARE = /^(?:={2,3}|!={1,2}|<=?|>=?)$/;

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

// The value a plain name stands for: the init of its declarator, or the function or class method of that name; [] when
// the logic declares none.
const declared = ( d, name ) => ( d.idx?.all || [] ).filter( ( n ) => ( 'VariableDeclarator' === n.type && 'Identifier' === n.id?.type && n.id.name === name && n.init )
	|| ( 'FunctionDeclaration' === n.type && n.id?.name === name ) || ( 'ClassMethod' === n.type && keyName( n ) === name ) ).map( ( n ) => ( 'VariableDeclarator' === n.type ? n.init : n ) );

// The logic nodes a template binding expression names: a renderVals key (a plain name it returns, `return { sizes }`,
// followed to its declaration), a member of a renderVals object literal (`{{ wraps.options }}`), else every property of
// its last name (a loop variable's member).
function resolve( d, expr ) {
	const vals = d.idx ? renderValsOf( d ) : new Map();
	const follow = ( v ) => ( 'Identifier' === v?.type ? declared( d, v.name ) : [ v ] );
	if ( 'Identifier' === expr?.type ) {
		const own = vals.has( expr.name ) ? follow( vals.get( expr.name ) ) : [];
		return own.length ? own : propsNamed( d, expr.name ).map( valueOf ).flatMap( follow );
	}
	if ( 'MemberExpression' === expr?.type && ! expr.computed ) {
		const own = resolve( d, expr.object ).filter( ( o ) => 'ObjectExpression' === o?.type )
			.flatMap( ( o ) => o.properties.filter( ( p ) => 'ObjectProperty' === p.type && ! p.computed && keyName( p ) === expr.property.name ).map( ( p ) => p.value ) ).flatMap( follow );
		return own.length ? own : propsNamed( d, expr.property.name ).map( valueOf ).flatMap( follow );
	}
	return [];
}

// The state keys read as `<x>.key` (non-computed members) among `nodes`.
const memberKeys = ( nodes ) => nodes.filter( ( n ) => 'MemberExpression' === n.type && ! n.computed ).map( ( n ) => n.property.name );

// The expressions an sc-if gate tests: its bound expression, or the value of the renderVals name it binds.
const gateExprs = ( d, gate ) => {
	const expr = bindingExpr( attrOf( gate, 'value' ) );
	return 'Identifier' === expr?.type || 'MemberExpression' === expr?.type ? resolve( d, expr ) : expr ? [ expr ] : [];
};

// The `key=value` an sc-if gate tests: it compares `<x>.key` with `==`/`===` against a literal (its value) or a named
// constant (`@<path>`).
export function gateTest( d, gate ) {
	for ( const v of gateExprs( d, gate ) ) {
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

// The state keys an sc-if gate compares (equality or order): a side of a comparison that is `<x>.key`, or an index read
// by one (`PAGES[ S.step ] === 'size'`).
function comparedKeys( d, gate ) {
	return gateExprs( d, gate ).flatMap( ( e ) => nodesOf( d, e ) ).filter( ( n ) => 'BinaryExpression' === n.type && COMPARE.test( n.operator ) )
		.flatMap( ( b ) => [ b.left, b.right ] ).flatMap( ( s ) => ( 'MemberExpression' === s.type && ! s.computed ? [ s.property.name ] : 'MemberExpression' === s.type ? memberKeys( nodesOf( d, s.property ) ) : [] ) );
}

// The state keys a pick list is picked by: an index read in its binding (`{{ steps[ S.step ].options }}`) or in the value
// of the renderVals object it is a member of (`cur: STEPS[ L.step ]` for `{{ cur.options }}`).
function pickedBy( d, list ) {
	const expr = bindingExpr( attrOf( list, 'list' ) );
	const roots = [];
	for ( let e = expr; 'MemberExpression' === e?.type; e = e.object ) {
		e.computed && roots.push( ...memberKeys( walk( e.property ) ) );
		'Identifier' === e.object?.type && roots.push( ...resolve( d, e.object ).filter( ( v ) => 'MemberExpression' === v?.type && v.computed ).flatMap( ( v ) => memberKeys( nodesOf( d, v.property ) ) ) );
	}
	return roots;
}

// Per draft, once: the logic's local functions (declarators and function declarations, each with the scope it is seen
// in) and class methods, which of them pass their first argument on to `setState` (a patch helper, directly or through
// another of them), and the logic's node set.
const cache = new WeakMap();
function logicOf( d ) {
	if ( cache.has( d ) ) {
		return cache.get( d );
	}
	const locals = [];
	const methods = new Map();
	for ( const n of d.idx?.all || [] ) {
		if ( 'VariableDeclarator' === n.type && 'Identifier' === n.id?.type && isFn( n.init ) ) {
			locals.push( { name: n.id.name, fn: n.init, scope: enclosingFn( d.idx, n ) } );
		} else if ( 'FunctionDeclaration' === n.type && n.id ) {
			locals.push( { name: n.id.name, fn: n, scope: enclosingFn( d.idx, n ) } );
		} else if ( 'ClassMethod' === n.type || ( 'ClassProperty' === n.type && isFn( n.value ) ) ) {
			methods.set( keyName( n ), [ ...( methods.get( keyName( n ) ) || [] ), 'ClassMethod' === n.type ? n : n.value ] );
		}
	}
	const out = { locals, methods, inIdx: new Set( d.idx?.all || [] ), passes: new Map() };
	cache.set( d, out );
	return out;
}

// The functions a call names, resolved to its own binding: for `name(…)` the local function of that name whose scope
// holds the call (the innermost), for `this.name(…)` the class method; any other callee resolves to none.
function calleesOf( d, call ) {
	const { locals, methods } = logicOf( d );
	if ( isThisMember( call.callee ) ) {
		return methods.get( call.callee.property.name ) || [];
	}
	if ( 'Identifier' !== call.callee.type ) {
		return [];
	}
	const holds = ( s ) => ! s || ( s.start <= call.start && call.end <= s.end );
	const seen = locals.filter( ( l ) => l.name === call.callee.name && holds( l.scope ) ).sort( ( a, b ) => ( b.scope?.start ?? -1 ) - ( a.scope?.start ?? -1 ) );
	return seen.length ? [ seen[ 0 ].fn ] : [];
}

// Whether a function passes its first argument on to `setState` (inside the arguments of a `setState` call, spread or
// merged, or as the first argument of a function that passes it on), to a depth of 3.
function passesFirst( d, fn, depth = 0 ) {
	const cached = logicOf( d ).passes;
	if ( cached.has( fn ) ) {
		return cached.get( fn );
	}
	cached.set( fn, false );
	const param = 'Identifier' === fn.params?.[ 0 ]?.type ? fn.params[ 0 ].name : null;
	const named = ( n ) => !! n && nodesOf( d, n ).some( ( x ) => 'Identifier' === x.type && x.name === param );
	const result = !! param && depth <= DEPTH && subtree( d.idx, fn ).filter( ( x ) => 'CallExpression' === x.type ).some( ( c ) => ( 'setState' === propName( c.callee ) && c.arguments.some( named ) )
		|| ( 'Identifier' === c.arguments[ 0 ]?.type && c.arguments[ 0 ].name === param && calleesOf( d, c ).some( ( f ) => passesFirst( d, f, depth + 1 ) ) ) );
	cached.set( fn, result );
	return result;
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
// literal passed to `setState` (or returned by its updater) or to a function that passes it on to `setState`, following
// each call to the function it resolves to (calleesOf) to a depth of 3.
export function stateWrites( d, node, depth = 0, seen = new Set() ) {
	if ( ! d.idx || ! node || depth > DEPTH ) {
		return [];
	}
	const out = [];
	for ( const call of nodesOf( d, node ).filter( ( n ) => 'CallExpression' === n.type ) ) {
		const callees = 'setState' === propName( call.callee ) ? [] : calleesOf( d, call );
		const arg = 'setState' === propName( call.callee ) || callees.some( ( f ) => passesFirst( d, f ) ) ? call.arguments[ 0 ] : null;
		const obj = 'ObjectExpression' === arg?.type ? arg : isFn( arg ) && 'ObjectExpression' === arg.body?.type ? arg.body : null;
		for ( const p of ( obj?.properties || [] ).filter( ( x ) => 'ObjectProperty' === x.type && ! x.computed ) ) {
			const value = written( keyName( p ), p.value );
			null !== value && out.push( `${ keyName( p ) }=${ value }` );
		}
		for ( const fn of callees.filter( ( f ) => ! seen.has( f ) ) ) {
			seen.add( fn );
			out.push( ...stateWrites( d, fn, depth + 1, seen ) );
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

const isUnder = ( x, anc ) => {
	for ( let up = x.parent; up; up = up.parent ) {
		if ( up === anc ) {
			return true;
		}
	}
	return false;
};

// Whether the pick lists `lists` (sc-for nodes) inside the element `node` of draft `d` are shown in steps. Every list's
// own gate is read; for their handlers' writes, lists bound to the same logic (the same binding, or bindings resolving
// to the same nodes) count once.
export function steppedLists( d, node, lists ) {
	const gateOf = ( list ) => {
		for ( let up = list.parent; up && up !== node && '#root' !== up.name; up = up.parent ) {
			if ( 'sc-if' === up.name ) {
				return up;
			}
		}
		return null;
	};
	if ( moves( lists.map( ( l ) => [ gateOf( l ) && gateTest( d, gateOf( l ) ) ].filter( Boolean ) ) ) ) {
		return true;
	}
	const owned = new Map();
	for ( const l of lists ) {
		const targets = resolve( d, bindingExpr( attrOf( l, 'list' ) ) );
		const key = targets.length ? targets.map( ( t ) => `${ t.start }:${ t.end }` ).sort().join( '|' ) : `list:${ attrOf( l, 'list' ) }`;
		owned.has( key ) || owned.set( key, targets );
	}
	const handlers = [ ...owned.values() ].map( ( targets ) => targets.flatMap( ( t ) => stateWrites( d, t ) ) );
	if ( moves( handlers ) ) {
		return true;
	}
	// A counted step: a key some list's pick or another control of the group moves by a number, which a gate hiding one
	// of the lists compares (a gate outside the lists) or which picks one of the lists.
	const others = descendants( node ).filter( ( x ) => attrOf( x, 'onClick' ) && ! lists.some( ( l ) => isUnder( x, l ) ) )
		.flatMap( ( x ) => resolve( d, bindingExpr( attrOf( x, 'onClick' ) ) ) ).flatMap( ( t ) => stateWrites( d, t ) );
	const counted = new Set( [ ...handlers.flat(), ...others ].filter( ( kv ) => kv.endsWith( `=${ MOVED }` ) ).map( ( kv ) => kv.slice( 0, kv.indexOf( '=' ) ) ) );
	if ( ! counted.size ) {
		return false;
	}
	const stepGates = [ ...new Set( lists.map( gateOf ).filter( Boolean ) ) ].filter( ( g ) => ! lists.some( ( l ) => isUnder( g, l ) ) );
	const read = new Set( [ ...stepGates.flatMap( ( g ) => comparedKeys( d, g ) ), ...lists.flatMap( ( l ) => pickedBy( d, l ) ) ] );
	return [ ...counted ].some( ( k ) => read.has( k ) );
}

// The one line a pick builder's gap row and missing-features row carry (a page-map part of kind `builder`), with where
// it sits: `row` the page-map row holding it (a WooCommerce row's buy box may hold it in its Pick a set mode, Spec 27
// FR-27-PS1; the header row holds a builder on no page, in a shared component).
export const builderLine = ( part, row = null ) => {
	const where = 'sgs_header' === row?.postType ? ' It sits in a shared component on no page, so the site chrome (the header row) holds it.' : row?.woo ? ` It sits on the WooCommerce ${ row.slug } page: check whether the buy box's Pick a set mode (Spec 27 FR-27-PS1) holds it before building it.` : '';
	return `pick builder "${ part.label }" (${ part.draftId }) shows every choice at once, with no steps: its layout is built on its page from native blocks, and the interactive builder itself is a custom build no SGS block holds.${ where }`;
};
