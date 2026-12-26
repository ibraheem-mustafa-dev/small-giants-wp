// The re-derived inventory's targets and effects (Spec 48 FR-48-25, METHOD.md §5.2 and §5.4), on the syntax tree of
// lib/intake-inventory-code.mjs::codeModel: the element a target expression names (a ref field, a query string, a loop
// or local variable, an event's current target), a constant's literal value, a Web Animations call's keyframes and
// timing, and every JS style, text, scroll and playback writer site.
import { walkAst } from './intake-census-logic.mjs';
import { matchSelector } from './intake-inventory-css.mjs';
import { isFn, isThis, prop, globalName, textOf, ancestors, memberOf, functionName, literalOf, declaratorsOf } from './intake-inventory-code.mjs';
import { resolveArg, insertedInto } from './intake-inventory-calls.mjs';
import { cssTextProperties, expandedText } from './intake-inventory-csstext.mjs';

// The template elements a ref field is bound to: Map(field → [{ comp, n, ref }]) for one component, from each `ref`
// census row → its renderVals key's method (or a member of that name) → `this.<field> = <param>` in that method.
function refFields( model, comp ) {
	const p = model.progs.get( comp );
	const out = new Map();
	const rows = model.rowsByComp.get( comp ) || [];
	for ( const r of rows.filter( ( x ) => 'ref' === x.kind ) ) {
		const key = rows.find( ( x ) => 'renderVals-key' === x.kind && x.detail.name === r.detail.expression );
		const name = key?.detail.value?.method ?? r.detail.expression;
		const member = p?.members.get( name );
		const fn = isFn( member ) ? member : isFn( member?.value ) ? member.value : null;
		// A field holding a ref object (`heroRef = React.createRef()`) is bound by `ref="{{ key }}"` where the key hands the
		// field itself to the template: the field is the element.
		const made = member?.value?.callee ? ( prop( member.value.callee ) ?? member.value.callee.name ) : null;
		if ( 'CallExpression' === member?.value?.type && /^(createRef|useRef)$/.test( made ?? '' ) ) {
			out.set( name, [ ...( out.get( name ) || [] ), { comp, n: r.draftId.slice( r.draftId.lastIndexOf( ':' ) + 1 ), ref: r.detail.expression } ] );
			continue;
		}
		const param = fn?.params[ 0 ]?.name;
		if ( ! param ) {
			continue;
		}
		walkAst( fn.body, ( n ) => {
			if ( 'AssignmentExpression' === n.type && isThis( n.left ) && param === n.right?.name ) {
				const f = prop( n.left );
				out.set( f, [ ...( out.get( f ) || [] ), { comp, n: r.draftId.slice( r.draftId.lastIndexOf( ':' ) + 1 ), ref: r.detail.expression } ] );
			}
		} );
	}
	return out;
}

// The matches of a query that its own receiver can reach. `hero.querySelector( 'img' )` names the pictures inside `hero`, never every
// picture of the template: when the receiver resolves to stamped elements of the same source (every one it can be), only their
// descendants stay. `querySelector` returns one element, the first in document order, so a match is dropped too when an earlier one
// is on the page whenever it is (no `sc-if` or `sc-for` around the earlier that is not also around the later). A selector matched on
// its last compound only (`rule`) is not proof that the earlier one matches. With no receiver to go by, or none of the matches inside
// it (they sit in a component it holds), the matches stay as they are.
function queriedWithin( { model, comp, expr, depth, path, src, found } ) {
	const query = prop( expr.callee );
	const on = expr.callee.object;
	if ( ! /^querySelector(All)?$/.test( query ) || ! on || /^(document|window)$/.test( on.name ?? '' ) ) {
		return found.tpl;
	}
	const base = targetOf( model, comp, on, depth + 1, path );
	if ( ! base.tpl.length || base.partial || base.comp !== src.component ) {
		return found.tpl;
	}
	const elements = src.stamped.elements;
	const byN = new Map( elements.map( ( e ) => [ e.n, e ] ) );
	// The conditions and loops between an element and `root`, or null when `root` does not hold it.
	const gatesUnder = ( n, root ) => {
		const gates = new Set();
		for ( let e = byN.get( byN.get( n )?.parent ), guard = 0; e && guard < 500; e = byN.get( e.parent ), guard++ ) {
			if ( e.n === root ) {
				return gates;
			}
			/^sc-(if|for)$/.test( e.tag ) && gates.add( e.n );
		}
		return null;
	};
	const order = elements.map( ( e ) => e.n ).filter( ( n ) => found.tpl.includes( n ) );
	const held = new Set();
	for ( const root of base.tpl ) {
		const inside = order.map( ( n ) => ( { n, gates: gatesUnder( n, root ) } ) ).filter( ( x ) => x.gates );
		const first = ( x, i ) => ! inside.slice( 0, i ).some( ( e ) => [ ...e.gates ].every( ( g ) => x.gates.has( g ) ) );
		inside.filter( ( x, i ) => 'querySelectorAll' === query || found.rule || first( x, i ) ).forEach( ( x ) => held.add( x.n ) );
	}
	return held.size ? order.filter( ( n ) => held.has( n ) ) : found.tpl;
}

// The element a target expression names (METHOD.md §5.2): { tpl: [n], comp, selector, rule? }. A ref field resolves to
// its bound element, a query string to the stamped elements it matches, a loop or local variable to what it was
// taken from, `event.currentTarget` to the elements whose template handler runs the code; anything else keeps its
// source text as the selection rule (tpl empty). `path` (lib/intake-inventory-calls.mjs::callPaths) binds a helper's
// parameters to one call site's arguments; an element created in code (`document.createElement`) is `created`.
export function targetOf( model, comp, expr, depth = 0, path = null ) {
	const p = model.progs.get( comp );
	const none = ( rule ) => ( { tpl: [], comp, selector: textOf( p, expr ), rule } );
	if ( ! expr || depth > 5 ) {
		return none( 'resolved at runtime' );
	}
	if ( isThis( expr ) ) {
		const f = prop( expr );
		const bound = refFields( model, comp ).get( f );
		if ( bound?.length ) {
			return { tpl: bound.map( ( b ) => b.n ), comp, selector: `ref ${ bound[ 0 ].ref }` };
		}
		const set = ( p.refs.get( f ) || [] ).map( ( r ) => p.parents.get( r ) ).find( ( a ) => 'AssignmentExpression' === a?.type && a.left && isThis( a.left ) && prop( a.left ) === f );
		return set ? { ...targetOf( model, comp, set.right, depth + 1, path ), selector: `this.${ f } = ${ textOf( p, set.right ) }` } : none( `this.${ f } is never bound to a template element` );
	}
	if ( 'CallExpression' === expr.type && /^(querySelector|querySelectorAll|closest|getElementById|getElementsByClassName)$/.test( prop( expr.callee ) ?? '' ) ) {
		const s = literalOf( expr.arguments[ 0 ] );
		if ( 'string' !== typeof s ) {
			return none( `query by a computed selector: ${ textOf( p, expr ) }` );
		}
		const sel = { getElementById: `#${ s }`, getElementsByClassName: `.${ s }` }[ prop( expr.callee ) ] ?? s;
		const own = model.sourceOf.get( comp );
		const all = [ ...( own ? [ own ] : [] ), ...model.census.sources.filter( ( x ) => x !== own ) ];
		for ( const src of all ) {
			const m = matchSelector( src.stamped.elements, sel );
			if ( m.tpl.length ) {
				const tpl = queriedWithin( { model, comp, expr, depth, path, src, found: m } );
				return { tpl, comp: src.component, selector: sel, ...( m.rule ? { rule: m.rule } : {} ) };
			}
		}
		return none( `selector ${ sel } matches no stamped template element (code-created or external)` );
	}
	if ( 'CallExpression' === expr.type && 'createElement' === prop( expr.callee ) ) {
		return { tpl: [], comp, selector: textOf( p, expr ), rule: 'an element created in code', created: true };
	}
	if ( 'CallExpression' === expr.type && 'from' === prop( expr.callee ) && 'Array' === expr.callee.object?.name ) {
		return targetOf( model, comp, expr.arguments[ 0 ], depth + 1, path );
	}
	if ( 'MemberExpression' === expr.type && /^(currentTarget|target)$/.test( prop( expr ) ?? '' ) ) {
		const m = memberOf( p, expr );
		const rows = ( model.rowsByComp.get( comp ) || [] ).filter( ( r ) => 'handler' === r.kind && 'template' === r.detail.wiring && m && r.detail.method === m.name );
		if ( rows.length ) {
			return { tpl: rows.map( ( r ) => r.draftId.slice( r.draftId.lastIndexOf( ':' ) + 1 ) ), comp, selector: `${ textOf( p, expr ) } of ${ rows[ 0 ].detail.event }` };
		}
		return observedTargets( model, comp, expr, depth, path ) ?? none( `the event or observer entry target ${ textOf( p, expr ) }, resolved at runtime` );
	}
	// The two operands of `a || b` (or `a ?? b`) are the elements the code may reach: those that resolve are the target.
	if ( 'LogicalExpression' === expr.type && /^(\|\||\?\?)$/.test( expr.operator ) ) {
		const sides = [ expr.left, expr.right ].map( ( x ) => targetOf( model, comp, x, depth + 1, path ) );
		const tpl = [ ...new Set( sides.flatMap( ( x ) => x.tpl ) ) ];
		return tpl.length ? { tpl, comp, selector: textOf( p, expr ), ...( sides.every( ( x ) => x.tpl.length ) ? {} : { partial: true } ), rule: `the element of ${ sides.filter( ( x ) => x.tpl.length ).map( ( x ) => x.selector ).join( ' or ' ) }` } : none( `resolved at runtime: ${ textOf( p, expr ) }` );
	}
	// `.current` of a ref object is the element the ref is bound to.
	if ( 'MemberExpression' === expr.type && 'current' === prop( expr ) ) {
		const base = targetOf( model, comp, expr.object, depth + 1, path );
		if ( base.tpl.length && /^ref /.test( base.selector ) ) {
			return base;
		}
	}
	if ( 'MemberExpression' === expr.type ) {
		const base = targetOf( model, comp, expr.object, depth + 1, path );
		return { tpl: [], near: base.tpl, comp: base.comp, selector: textOf( p, expr ), rule: `a node reached from ${ base.selector }` };
	}
	if ( 'Identifier' === expr.type && resolveArg( p, expr, path ) !== expr ) {
		return targetOf( model, comp, resolveArg( p, expr, path ), depth + 1, path );
	}
	if ( 'Identifier' === expr.type ) {
		for ( const a of ancestors( p, expr ) ) {
			if ( 'ForOfStatement' === a.type && a.left.declarations?.some( ( d ) => d.id.name === expr.name ) ) {
				const base = targetOf( model, comp, a.right, depth + 1, path );
				return { ...base, rule: base.rule ?? `each element of ${ textOf( p, a.right ) }` };
			}
			if ( isFn( a ) && a.params.some( ( x ) => x.name === expr.name ) ) {
				const up = p.parents.get( a );
				if ( 'CallExpression' === up?.type && /^(forEach|map|filter|some|every)$/.test( prop( up.callee ) ?? '' ) ) {
					const base = targetOf( model, comp, up.callee.object, depth + 1, path );
					return { ...base, rule: base.rule ?? `each element of ${ textOf( p, up.callee.object ) }` };
				}
				const m = memberOf( p, a );
				const rows = model.rowsByComp.get( comp ) || [];
				const keys = rows.filter( ( x ) => 'renderVals-key' === x.kind && x.detail.value?.method === m?.name ).map( ( x ) => x.detail.name );
				const refs = m && a.params[ 0 ]?.name === expr.name ? rows.filter( ( x ) => 'ref' === x.kind && [ m.name, ...keys ].includes( x.detail.expression ) ) : [];
				return refs.length ? { tpl: refs.map( ( x ) => x.draftId.slice( x.draftId.lastIndexOf( ':' ) + 1 ) ), comp, selector: `ref ${ refs[ 0 ].detail.expression }` } : none( `parameter ${ expr.name } of ${ functionName( p, a ) }` );
			}
			if ( isFn( a ) || 'BlockStatement' === a.type || 'Program' === a.type ) {
				const body = 'BlockStatement' === a.type || 'Program' === a.type ? a : a.body;
				let decl = null;
				walkAst( body, ( n ) => {
					if ( ! decl && 'VariableDeclarator' === n.type && 'Identifier' === n.id.type && n.id.name === expr.name && n.init && n.start < expr.start ) {
						decl = n;
					}
				} );
				if ( decl ) {
					return collectionTargets( model, comp, decl, depth, path ) ?? targetOf( model, comp, decl.init, depth + 1, path );
				}
			}
		}
	}
	return none( 'resolved at runtime' );
}

// The elements an observer's entry names. `entry.target` inside the callback of `new IntersectionObserver( cb )` (or a
// Resize or Mutation observer) is any element the code hands that observer's `observe( x )`: the union of what those `x`
// resolve to. `sites` keeps each add site's tags (see collectionTargets) so a guard on the call can narrow the union
// (animatedTarget). null when the expression is not an observer entry's target.
function observedTargets( model, comp, expr, depth, path ) {
	const p = model.progs.get( comp );
	if ( 'Identifier' !== expr.object?.type ) {
		return null;
	}
	const made = ancestors( p, expr ).filter( isFn ).map( ( fn ) => p.parents.get( fn ) ).find( ( up ) => 'NewExpression' === up?.type && /Observer$/.test( up.callee?.name ?? '' ) );
	if ( ! made ) {
		return null;
	}
	const holder = p.parents.get( made );
	const name = 'AssignmentExpression' === holder?.type ? textOf( p, holder.left ) : 'VariableDeclarator' === holder?.type ? holder.id?.name : null;
	const calls = name ? p.nodes.filter( ( n ) => 'CallExpression' === n.type && 'observe' === prop( n.callee ) && name === textOf( p, n.callee.object ) ) : [];
	const parts = calls.map( ( c ) => targetOf( model, comp, c.arguments[ 0 ], depth + 1, path ) ).filter( ( x ) => x.tpl.length );
	if ( ! parts.length ) {
		return null;
	}
	const tpl = [ ...new Set( parts.flatMap( ( x ) => x.tpl ) ) ];
	return { tpl, comp: parts[ 0 ].comp, selector: textOf( p, expr ), rule: `the elements handed to ${ name }.observe(): ${ [ ...new Set( parts.map( ( x ) => x.selector ) ) ].join( ' or ' ) }`, sites: parts.flatMap( ( x ) => x.sites ?? [ { tpl: x.tpl, tags: [] } ] ) };
}

// The elements a local collection (`const targets = new Set()` or an array literal) holds: what each `targets.add( x )` or
// `.push( x )` in the program adds. Each add site is `{ tpl, tags }`, its tags the `key:value` pairs of an object literal
// the add's own function assigns (`el._rv = { kind: 'draw' }` gives 'kind:draw'), which tell the add sites apart. null for
// any other declaration.
function collectionTargets( model, comp, decl, depth, path ) {
	const p = model.progs.get( comp );
	const init = decl.init;
	if ( ! ( ( 'NewExpression' === init.type && /^(Set|Array)$/.test( init.callee?.name ?? '' ) ) || 'ArrayExpression' === init.type ) ) {
		return null;
	}
	const adds = p.nodes.filter( ( n ) => 'CallExpression' === n.type && /^(add|push)$/.test( prop( n.callee ) ?? '' ) && decl.id.name === n.callee.object?.name && n.arguments.length );
	const sites = adds.map( ( a ) => {
		const t = targetOf( model, comp, a.arguments[ 0 ], depth + 1, path );
		const fn = ancestors( p, a ).find( isFn );
		const tags = [];
		walkAst( fn?.body ?? a, ( n ) => {
			if ( 'AssignmentExpression' === n.type && 'ObjectExpression' === n.right?.type ) {
				n.right.properties.filter( ( x ) => 'ObjectProperty' === x.type && ! x.computed && 'string' === typeof literalOf( x.value ) ).forEach( ( x ) => tags.push( `${ x.key.name ?? x.key.value }:${ literalOf( x.value ) }` ) );
			}
		} );
		return { tpl: t.tpl, comp: t.comp, selector: t.selector, tags };
	} ).filter( ( x ) => x.tpl.length );
	if ( ! sites.length ) {
		return null;
	}
	return { tpl: [ ...new Set( sites.flatMap( ( x ) => x.tpl ) ) ], comp: sites[ 0 ].comp, selector: decl.id.name, rule: `the elements added to ${ decl.id.name }: ${ [ ...new Set( sites.map( ( x ) => x.selector ) ) ].join( ' or ' ) }`, sites };
}

// `key:value` pairs the guards around a node compare with `===` or `==` (`if ( rv.kind === 'draw' )` gives 'kind:draw'), for the
// branch the node sits in, not its else.
function guardTags( p, node ) {
	const tags = [];
	let child = node;
	for ( const a of ancestors( p, node ) ) {
		if ( 'IfStatement' === a.type && a.consequent === child ) {
			walkAst( a.test, ( n ) => {
				if ( 'BinaryExpression' === n.type && /^===?$/.test( n.operator ) && 'string' === typeof literalOf( n.right ) && prop( n.left ) ) {
					tags.push( `${ prop( n.left ) }:${ literalOf( n.right ) }` );
				}
			} );
		}
		child = a;
	}
	return tags;
}

const isScope = ( x ) => isFn( x ) || 'BlockStatement' === x.type || 'Program' === x.type;

// A constant's literal value: for an identifier, the declaration of that name in the nearest enclosing scope that
// declares it before the use (a function, block or program; a declaration with no literal there shadows every outer
// one, so the value is unknown), else, when no enclosing scope declares it, the one literal every declaration of the
// name in the program initialises to; for a `this.<field>` class field, its literal value; else undefined.
export function constValue( p, n ) {
	if ( 'Identifier' === n?.type ) {
		const decls = declaratorsOf( p ).get( n.name ) || [];
		if ( decls.length && p.parents ) {
			const scopeOf = ( d ) => ancestors( p, d ).find( isScope ) ?? null;
			for ( const a of ancestors( p, n ).filter( isScope ) ) {
				const own = decls.filter( ( d ) => d.start < n.start && scopeOf( d ) === a );
				if ( own.length ) {
					return literalOf( own[ own.length - 1 ].init );
				}
			}
		}
		const vals = p.nodes.filter( ( d ) => 'VariableDeclarator' === d.type && 'Identifier' === d.id.type && d.id.name === n.name ).map( ( d ) => literalOf( d.init ) );
		return vals.length && vals.every( ( v ) => undefined !== v && v === vals[ 0 ] ) ? vals[ 0 ] : undefined;
	}
	if ( isThis( n ) && p.members.has( prop( n ) ) ) {
		return literalOf( p.members.get( prop( n ) ).value );
	}
	return undefined;
}

// The offsets of a keyframe list as Web Animations computes them: a missing first offset is 0, a missing last one is 1,
// and a run of missing ones between two given offsets is spaced evenly between them. `given` holds a number or
// undefined per keyframe.
function keyframeOffsets( given ) {
	const out = given.map( ( o ) => ( 'number' === typeof o ? o : null ) );
	if ( ! out.length ) {
		return out;
	}
	out[ 0 ] ??= 0;
	out[ out.length - 1 ] ??= 1;
	let last = 0;
	for ( let i = 1; i < out.length; i++ ) {
		if ( null !== out[ i ] ) {
			for ( let j = last + 1; j < i; j++ ) {
				out[ j ] = out[ last ] + ( ( out[ i ] - out[ last ] ) * ( j - last ) ) / ( i - last );
			}
			last = i;
		}
	}
	return out;
}

// A Web Animations call's effect (METHOD.md §5.4): { properties, timing } with keyframes and options copied
// literally; a computed value is kept as its source text (`formula`). A property with more than two keyframes also
// carries `keyframes`: [ { offset (0 to 1), value } ] for every stop, in order. On a call path (`path`,
// lib/intake-inventory-calls.mjs::callPaths) a helper's parameter reads the argument its call site passes, and a local
// constant holding a keyframe list or options object is read through; an argument that is not a literal keeps the call
// site's source text.
export function waapiEffect( p, call, path = null ) {
	const [ kf, opt ] = call.arguments.map( ( n ) => objectConst( p, resolveArg( p, n, path ) ) );
	const val = ( raw ) => {
		const n = resolveArg( p, raw, path );
		const v = literalOf( n ) ?? constValue( p, n );
		return undefined === v ? { v: null, f: textOf( p, n ) } : { v };
	};
	const props = new Map();
	const at = new Map();
	let frames = null;
	if ( 'ArrayExpression' === kf?.type && kf.elements.every( ( e ) => 'ObjectExpression' === e?.type ) ) {
		frames = kf.elements.map( ( e ) => Object.fromEntries( e.properties.filter( ( x ) => 'ObjectProperty' === x.type && ! x.computed ).map( ( x ) => [ x.key.name ?? x.key.value, val( x.value ) ] ) ) );
		const offsets = keyframeOffsets( frames.map( ( f ) => f.offset?.v ) );
		frames.forEach( ( f, i ) => Object.entries( f ).filter( ( [ k ] ) => ! /^(offset|easing|composite)$/.test( k ) ).forEach( ( [ k, v ] ) => {
			props.set( k, [ ...( props.get( k ) || [] ), v ] );
			at.set( k, [ ...( at.get( k ) || [] ), offsets[ i ] ] );
		} ) );
	} else if ( 'ObjectExpression' === kf?.type ) {
		const own = kf.properties.find( ( y ) => 'ObjectProperty' === y.type && ! y.computed && 'offset' === ( y.key.name ?? y.key.value ) );
		const given = 'ArrayExpression' === own?.value.type ? own.value.elements.map( ( e ) => literalOf( e ) ) : [];
		for ( const x of kf.properties.filter( ( y ) => 'ObjectProperty' === y.type && ! y.computed ) ) {
			const k = x.key.name ?? x.key.value;
			if ( ! /^(offset|easing|composite)$/.test( k ) ) {
				const list = 'ArrayExpression' === x.value.type ? x.value.elements.map( val ) : [ val( x.value ) ];
				props.set( k, list );
				at.set( k, keyframeOffsets( list.map( ( _, i ) => given[ i ] ) ) );
			}
		}
	}
	const kebab = ( k ) => k.replace( /[A-Z]/g, ( c ) => `-${ c.toLowerCase() }` );
	const shown = ( x ) => ( undefined === x ? null : x.f ?? x.v );
	const properties = [ ...props ].map( ( [ k, vs ] ) => {
		const out = { property: kebab( k ), from: shown( vs[ 0 ] ), to: shown( vs[ vs.length - 1 ] ) };
		const f = vs.filter( ( x ) => x.f ).map( ( x ) => x.f );
		if ( f.length ) {
			out.formula = f.join( ' … ' );
		}
		if ( vs.length > 2 ) {
			out.keyframes = vs.map( ( x, i ) => ( { offset: Math.round( at.get( k )[ i ] * 10000 ) / 10000, value: shown( x ) } ) );
		}
		return out;
	} );
	if ( ! properties.length ) {
		properties.push( { property: 'keyframes', from: null, to: null, formula: kf ? textOf( p, kf ) : 'no keyframes argument' } );
	}
	const timing = { duration: 0, delay: 0, easing: 'linear', iterations: 1, direction: 'normal', fill: 'auto' };
	if ( 'ObjectExpression' === opt?.type ) {
		for ( const x of opt.properties.filter( ( y ) => 'ObjectProperty' === y.type && ! y.computed ) ) {
			const k = x.key.name ?? x.key.value;
			const n = resolveArg( p, x.value, path );
			const v = literalOf( n ) ?? constValue( p, n );
			if ( k in timing ) {
				timing[ k ] = undefined === v ? ( /^(direction|fill)$/.test( k ) ? null : textOf( p, n ) ) : v;
			}
		}
	} else if ( opt ) {
		timing.duration = literalOf( opt ) ?? constValue( p, opt ) ?? textOf( p, opt );
	}
	if ( 'infinite' !== timing.iterations && 'number' !== typeof timing.iterations ) {
		timing.iterations = String( timing.iterations );
	}
	return { properties, timing, frames: frames ? frames.length : null };
}

// The keyframe list or options object a `const` local holds (its nearest declaration in scope before the use), else the
// node itself.
function objectConst( p, n ) {
	if ( 'Identifier' !== n?.type ) {
		return n;
	}
	const scopes = ancestors( p, n ).filter( isScope );
	const own = ( declaratorsOf( p ).get( n.name ) || [] ).filter( ( d ) => d.start < n.start && 'const' === p.parents.get( d )?.kind && scopes.includes( ancestors( p, d ).find( isScope ) ) );
	const init = own[ own.length - 1 ]?.init;
	return /^(ArrayExpression|ObjectExpression)$/.test( init?.type ?? '' ) ? init : n;
}

// The element a Web Animations call animates on a call path: targetOf its receiver. An element created in code is
// named by the element it is inserted into (its host): no template element of its own, the host's as the nearest, and
// the host's selector in its own.
export function animatedTarget( model, comp, call, path = null ) {
	const p = model.progs.get( comp );
	let t = targetOf( model, comp, call.callee.object, 0, path );
	// An observer's elements added under different tags: the call's own guard (`if ( rv.kind === 'draw' )`) keeps those with the tag.
	const guards = t.sites ? guardTags( p, call ) : [];
	const kept = guards.length ? t.sites.filter( ( s ) => guards.some( ( g ) => s.tags.includes( g ) ) ) : [];
	if ( kept.length && kept.length < t.sites.length ) {
		t = { ...t, tpl: [ ...new Set( kept.flatMap( ( s ) => s.tpl ) ) ], rule: `${ t.rule } tagged ${ guards.filter( ( g ) => kept.some( ( s ) => s.tags.includes( g ) ) ).join( ' or ' ) }` };
	}
	const into = t.created ? insertedInto( p, call.callee.object, path ) : null;
	if ( ! into ) {
		return t;
	}
	const host = targetOf( model, comp, into, 0, path );
	const near = host.tpl.length ? host.tpl : host.near || [];
	return { tpl: [], near, comp: host.comp, selector: `${ textOf( p, call.callee.object ) } inserted into ${ host.selector }`, rule: `an element created in code (${ t.selector }) and inserted into ${ host.selector }` };
}

// Every JS writer site in a program (METHOD.md §4 "JS style writers"): `<x>.style.<prop> =`, `.style.cssText =`,
// `.style.setProperty(`, `Object.assign(<x>.style, …)`, `.textContent =`, `scrollTo(`/`scrollBy(`/`scrollIntoView(`,
// `.updatePlaybackRate(`, `.playbackRate =`, `.currentTime =`. Each: { node, mechanism, target (the element
// expression), properties: [{ property, to, formula? }] }.
export function writerSites( p ) {
	const out = [];
	const kebab = ( k ) => k.replace( /[A-Z]/g, ( c ) => `-${ c.toLowerCase() }` );
	const value = ( n ) => {
		const v = literalOf( n ) ?? constValue( p, n );
		if ( undefined !== v ) {
			return { to: v };
		}
		// `expanded`: the formula with its local names replaced by their definitions, when that says more.
		const formula = textOf( p, n );
		const expanded = expandedText( p, n );
		return { to: null, formula, ...( expanded !== formula ? { expanded } : {} ) };
	};
	const styleOf = ( n ) => ( 'MemberExpression' === n?.type && 'style' === prop( n ) ? n.object : null );
	for ( const n of p.nodes ) {
		if ( 'AssignmentExpression' === n.type && 'MemberExpression' === n.left.type && ! n.left.computed ) {
			const k = prop( n.left );
			const el = styleOf( n.left.object );
			if ( el ) {
				out.push( { node: n, mechanism: 'js-style-write', target: el, properties: 'cssText' === k ? cssTextProps( p, n.right ) : [ { property: kebab( k ), ...value( n.right ) } ] } );
			} else if ( /^(textContent|innerText)$/.test( k ) ) {
				out.push( { node: n, mechanism: 'js-text-write', target: n.left.object, properties: [ { property: k, ...value( n.right ) } ] } );
			} else if ( /^(playbackRate|currentTime)$/.test( k ) ) {
				out.push( { node: n, mechanism: 'waapi-control', target: n.left.object, properties: [ { property: kebab( k ), ...value( n.right ) } ] } );
			} else if ( /^(scrollTop|scrollLeft)$/.test( k ) ) {
				out.push( { node: n, mechanism: 'js-scroll', target: n.left.object, properties: [ { property: kebab( k ), ...value( n.right ) } ] } );
			}
		} else if ( 'CallExpression' === n.type && 'MemberExpression' === n.callee.type ) {
			const k = prop( n.callee );
			const el = styleOf( n.callee.object );
			if ( el && 'setProperty' === k ) {
				out.push( { node: n, mechanism: 'js-style-write', target: el, properties: [ { property: String( literalOf( n.arguments[ 0 ] ) ?? textOf( p, n.arguments[ 0 ] ?? n ) ), ...value( n.arguments[ 1 ] ) } ] } );
			} else if ( /^(scrollTo|scrollBy|scrollIntoView)$/.test( k ) ) {
				out.push( { node: n, mechanism: 'js-scroll', target: n.callee.object, properties: [ { property: 'scroll-position', to: null, formula: textOf( p, n ) } ] } );
			} else if ( 'updatePlaybackRate' === k ) {
				out.push( { node: n, mechanism: 'waapi-control', target: n.callee.object, properties: [ { property: 'playback-rate', ...value( n.arguments[ 0 ] ) } ] } );
			} else if ( 'assign' === k && 'Object' === n.callee.object?.name && styleOf( n.arguments[ 0 ] ) && 'ObjectExpression' === n.arguments[ 1 ]?.type ) {
				const props = n.arguments[ 1 ].properties.filter( ( x ) => 'ObjectProperty' === x.type && ! x.computed ).map( ( x ) => ( { property: kebab( x.key.name ?? x.key.value ), ...value( x.value ) } ) );
				out.push( { node: n, mechanism: 'js-style-write', target: styleOf( n.arguments[ 0 ] ), properties: props.length ? props : [ { property: 'style', to: null, formula: textOf( p, n.arguments[ 1 ] ) } ] } );
			}
		} else if ( 'CallExpression' === n.type && /^(scrollTo|scrollBy)$/.test( globalName( n.callee ) ?? '' ) ) {
			out.push( { node: n, mechanism: 'js-scroll', target: null, properties: [ { property: 'scroll-position', to: null, formula: textOf( p, n ) } ] } );
		}
	}
	return out;
}

// The declarations a cssText value sets: lib/intake-inventory-csstext.mjs::cssTextProperties, else the whole source text.
function cssTextProps( p, n ) {
	return cssTextProperties( p, n ) ?? [ { property: 'css-text', to: null, formula: p.text.slice( n.start, n.end ) } ];
}
