// The logic reader (Spec 48 FR-48-7, FR-48-24, READING-DC-FILES §1 and §4): the value every hole of every template element
// resolves to at each read width, through the live logic instance's `renderVals()` in the sandboxed page. The draft's own
// logic runs there and never in Node; Node only plans which holes to ask for and files the answers. The width is set by
// resizing the page's viewport (so a draft that measures its own container sets its own tier) and the page given a
// moment to settle. A hole resolves with the runtime's own template grammar (dotted paths, numeric segments, bracket
// lookups, literals, `!`, and the comparisons `===`, `!==`, `==`, `!=` with parentheses) over `{ ...props, ...renderVals() }`
// and, inside an `sc-for`, each item of its list. The elements a width does not render are answered too: `renderVals()`
// holds the values for all of them. A hole that cannot resolve, and every hole of a component with no live instance, is a gap row.
import { tplKeyOf } from '../../parity/lib/collect.mjs';
import { widthConditions } from './read-logic-conditions.mjs';
import { readStatics, readStateValues, stateJobsOf, holesByState, valueGaps } from './read-logic-statics.mjs';

export const READ_WIDTHS = [ 375, 768, 1440 ];
const MAX_LOOP = 60;
const MAX_SCOPES = 200;
const MAX_VALUES = 8;

// In-page. in: { comps: { <component>: [ { k, expr, loops: [ { list, as } ], when: [ expr ] } ] }, keyOf (tplKeyOf's source) }.
// Returns { <component>: { mounted, error?, holes: { <k>: answer } } }. An answer is { v: [ summary ] (the distinct values),
// n (scopes read), loop, at?, off?, byHost?, err? }. A loop's answer also holds `at` (for each scope in order, the place of its
// value in `v`) and `off` (the scopes a condition on a loop item leaves undrawn, listed only when there are any), so a reader
// takes a copy's own value (summaryAt). A component drawn more than once whose answers differ also holds `byHost`
// ({ <host chain under the root>: { v, n, loop, at, off } }); `v`, `n` and `at` outside it are the first instance's. A summary
// is { t, v? } with t one of string, number, boolean, null, undefined, function, element, array (n), object (keys).
function resolveInPage( { comps, keyOf } ) {
	const parentHost = ( x ) => ( x.parentElement ? x.parentElement.closest( '.sc-host' ) : null );
	const tpl = keyOf ? new Function( `return (${ keyOf });` )() : null;
	// The host's place under the root host (`ProductCard@52#3`), from any element the template stamped in it; '' for the root.
	const chainOf = ( host ) => {
		const child = tpl && [ ...host.querySelectorAll( '[data-dc-tpl]' ) ].find( ( e ) => parentHost( e ) === host );
		return child ? tpl( child ).replace( /\/\d+#\d+$/, '' ).split( '>' ).slice( 1 ).join( '>' ) : '';
	};
	const instancesOf = ( name ) => {
		const out = [];
		for ( const host of document.querySelectorAll( `.sc-host[data-sc-name="${ CSS.escape( name ) }"]` ) ) {
			const key = Object.keys( host ).find( ( k ) => k.startsWith( '__reactFiber$' ) );
			let f = key ? host[ key ] : null;
			while ( f && ! ( f.stateNode && f.stateNode.logic && f.stateNode.__name === name ) ) {
				f = f.return;
			}
			const logic = f ? f.stateNode.logic : null;
			logic && ! out.some( ( i ) => i.logic === logic ) && out.push( { logic, chain: chainOf( host ) } );
		}
		return out;
	};
	const matching = ( s, at ) => {
		let depth = 0;
		let quote = null;
		for ( let i = at; i < s.length; i++ ) {
			const c = s[ i ];
			if ( quote ) {
				quote = c === quote ? null : quote;
			} else if ( '"' === c || "'" === c ) {
				quote = c;
			} else if ( '(' === c || '[' === c ) {
				depth++;
			} else if ( ')' === c || ']' === c ) {
				depth--;
				if ( ! depth ) {
					return i;
				}
			}
		}
		return -1;
	};
	const topOperator = ( s ) => {
		let depth = 0;
		let quote = null;
		let last = null;
		for ( let i = 0; i < s.length; i++ ) {
			const c = s[ i ];
			if ( quote ) {
				quote = c === quote ? null : quote;
			} else if ( '"' === c || "'" === c ) {
				quote = c;
			} else if ( '(' === c || '[' === c ) {
				depth++;
			} else if ( ')' === c || ']' === c ) {
				depth--;
			} else if ( ! depth ) {
				const op = [ '===', '!==', '==', '!=' ].find( ( o ) => s.startsWith( o, i ) );
				if ( op && i > 0 ) {
					last = { op, i };
					i += op.length - 1;
				}
			}
		}
		// The last operator splits the expression, so a chain groups left to right as in JS.
		return last;
	};
	const lookup = ( scope, vals, name ) => ( name in scope ? scope[ name ] : vals[ name ] );
	const evalExpr = ( text, scope, vals ) => {
		let s = text.trim();
		while ( '(' === s[ 0 ] && matching( s, 0 ) === s.length - 1 ) {
			s = s.slice( 1, -1 ).trim();
		}
		const top = topOperator( s );
		if ( top ) {
			const l = evalExpr( s.slice( 0, top.i ), scope, vals );
			const r = evalExpr( s.slice( top.i + top.op.length ), scope, vals );
			// eslint-disable-next-line eqeqeq
			return { '===': l === r, '!==': l !== r, '==': l == r, '!=': l != r }[ top.op ];
		}
		if ( '!' === s[ 0 ] ) {
			return ! evalExpr( s.slice( 1 ), scope, vals );
		}
		if ( /^'.*'$|^".*"$/s.test( s ) ) {
			return s.slice( 1, -1 );
		}
		if ( /^-?\d+(?:\.\d+)?$/.test( s ) ) {
			return Number( s );
		}
		if ( 'true' === s || 'false' === s ) {
			return 'true' === s;
		}
		if ( 'null' === s ) {
			return null;
		}
		if ( 'undefined' === s ) {
			return undefined;
		}
		const head = /^[A-Za-z_$][\w$]*/.exec( s );
		if ( ! head ) {
			throw new Error( `not a path: ${ s }` );
		}
		let cur = lookup( scope, vals, head[ 0 ] );
		let i = head[ 0 ].length;
		while ( i < s.length ) {
			if ( '.' === s[ i ] ) {
				const seg = /^[\w$]+/.exec( s.slice( i + 1 ) );
				if ( ! seg ) {
					throw new Error( `bad segment in ${ s }` );
				}
				cur = null == cur ? undefined : cur[ seg[ 0 ] ];
				i += 1 + seg[ 0 ].length;
			} else if ( '[' === s[ i ] ) {
				const end = matching( s, i );
				if ( end < 0 ) {
					throw new Error( `unclosed bracket in ${ s }` );
				}
				const key = evalExpr( s.slice( i + 1, end ), scope, vals );
				cur = null == cur ? undefined : cur[ key ];
				i = end + 1;
			} else {
				throw new Error( `unexpected ${ s[ i ] } in ${ s }` );
			}
		}
		return cur;
	};
	const summary = ( v ) => {
		if ( undefined === v ) {
			return { t: 'undefined' };
		}
		if ( null === v ) {
			return { t: 'null' };
		}
		const t = typeof v;
		if ( 'function' === t ) {
			return { t: 'function' };
		}
		if ( 'string' === t ) {
			return { t, v: v.length > 200 ? `${ v.slice( 0, 200 ) }…` : v };
		}
		if ( 'number' === t || 'boolean' === t ) {
			return { t, v };
		}
		if ( v.$$typeof ) {
			return { t: 'element' };
		}
		if ( Array.isArray( v ) ) {
			return { t: 'array', n: v.length };
		}
		return { t: 'object', keys: Object.keys( v ).slice( 0, 12 ) };
	};
	const answer = ( h, vals ) => {
		let scopes = [ {} ];
		for ( const loop of h.loops ) {
			const next = [];
			for ( const sc of scopes ) {
				const list = evalExpr( loop.list.replace( /^\s*\{\{|\}\}\s*$/g, '' ), sc, vals );
				( Array.isArray( list ) ? list.slice( 0, h.maxLoop ) : [] ).forEach( ( item, i ) => next.push( { ...sc, [ loop.as ]: item, $index: i } ) );
			}
			scopes = next.slice( 0, h.cap );
		}
		const loop = h.loops.length > 0;
		const seen = new Map();
		const at = [];
		const off = [];
		scopes.forEach( ( sc, i ) => {
			const s = summary( evalExpr( h.expr, sc, vals ) );
			const id = JSON.stringify( s );
			seen.has( id ) || seen.set( id, { place: seen.size, s } );
			at.push( seen.get( id ).place );
			const drawn = ( h.when || [] ).every( ( w ) => {
				try {
					return !! evalExpr( w, sc, vals );
				} catch {
					return true;
				}
			} );
			drawn || off.push( i );
		} );
		const all = [ ...seen.values() ].map( ( x ) => x.s );
		// A loop keeps every distinct value: `at` points into the list.
		return { v: loop ? all : all.slice( 0, h.max ), n: scopes.length, loop, ...( loop ? { at, ...( off.length ? { off } : {} ) } : {} ), ...( ! loop && all.length > h.max ? { more: all.length - h.max } : {} ) };
	};
	const out = {};
	for ( const [ comp, holes ] of Object.entries( comps ) ) {
		const instances = instancesOf( comp );
		if ( ! instances.length ) {
			out[ comp ] = { mounted: false, holes: {} };
			continue;
		}
		const read = [];
		let threw = null;
		for ( const { logic, chain } of instances ) {
			try {
				read.push( { chain, vals: { ...logic.props, ...logic.renderVals() } } );
			} catch ( e ) {
				threw = threw || `renderVals() threw: ${ String( e && e.message || e ).split( '\n' )[ 0 ] }`;
			}
		}
		if ( ! read.length ) {
			out[ comp ] = { mounted: true, error: threw, holes: {} };
			continue;
		}
		const res = {};
		for ( const h of holes ) {
			try {
				const per = read.map( ( r ) => ( { chain: r.chain, a: answer( h, r.vals ) } ) );
				const first = JSON.stringify( per[ 0 ].a );
				res[ h.k ] = per.some( ( p ) => JSON.stringify( p.a ) !== first ) ? { ...per[ 0 ].a, byHost: Object.fromEntries( per.map( ( p ) => [ p.chain, p.a ] ) ) } : per[ 0 ].a;
			} catch ( e ) {
				res[ h.k ] = { v: [], n: 0, loop: h.loops.length > 0, err: String( e && e.message || e ).split( '\n' )[ 0 ] };
			}
		}
		out[ comp ] = { mounted: true, holes: res };
	}
	return out;
}

// The summary of one drawn copy of an element from a hole's answer, or { gap: why }. `copy` is the copy's place among the
// element's drawn copies in its component; `chain` the instance's host chain (a finder's `<chain>` part), needed where the
// component is drawn more than once with different answers. A loop's answer that records no positions is refused: it holds
// its distinct values only, so no copy's value can be read from it.
export function summaryAt( answer, copy, chain = '' ) {
	if ( ! answer || answer.err ) {
		return { gap: `the binding did not resolve (${ answer?.err || 'no answer' })` };
	}
	const under = String( chain ).split( '>' ).slice( 1 ).join( '>' );
	const a = answer.byHost ? answer.byHost[ under ] : answer;
	if ( ! a ) {
		return { gap: `the record holds no answer for the instance ${ under || 'drawn at the root' }` };
	}
	if ( ! a.loop ) {
		return a.v?.[ 0 ] ?? { gap: 'the binding has no value' };
	}
	if ( ! a.at ) {
		return a.n > 1 ? { gap: 'the record holds no positions for this loop, so no copy\'s value can be read from it: run intake --facts again' } : a.v?.[ copy ] ?? { gap: `the binding has no value for copy ${ copy }` };
	}
	const drawn = a.at.map( ( _, i ) => i ).filter( ( i ) => ! a.off?.includes( i ) );
	// An element the read state draws no copy of (every item's condition false there, drawn in another state) has no positions;
	// one value across the whole loop is still each copy's.
	const only = ! drawn.length && 1 === a.v.length ? a.v[ 0 ] : null;
	return a.v[ a.at[ drawn[ copy ] ] ] ?? only ?? { gap: `the binding has no value for copy ${ copy }` };
}

// Whether an answer draws any copy for one host: a value outside a loop, or a loop with a scope its conditions leave drawn.
export function drawsCopies( answer, chain = '' ) {
	const a = answer?.byHost ? answer.byHost[ String( chain ).split( '>' ).slice( 1 ).join( '>' ) ] : answer;
	if ( ! a || a.err ) {
		return false;
	}
	return ! a.loop || ( a.at ? a.at.length > ( a.off?.length || 0 ) : a.n > 0 );
}

// The state reads that draw a hole at one width, [ [ <surface id>:<state>, answer ] ]: those of the surface being read
// (`surfaces`: its id, then its parent's) where one of them draws it, else all of them. A record holds a state's answer only
// for elements inside that state's surface (lib/read-logic-statics.mjs::holesByState).
function stateAnswers( logic, holeId, width, chain, surfaces ) {
	const all = Object.entries( logic?.holesByState || {} ).map( ( [ job, holes ] ) => [ job, holes?.[ holeId ]?.[ width ] ] ).filter( ( [ , a ] ) => drawsCopies( a, chain ) );
	return surfaces.filter( Boolean ).map( ( id ) => all.filter( ( [ job ] ) => job.startsWith( `${ id }:` ) ) ).find( ( own ) => own.length ) ?? all;
}

// The answers to read a hole from at one width: the resting one where it draws a copy; else the state reads that draw it (a
// list that is empty until a panel opens or a page state holds); else the resting one. Every reader of a hole's values takes
// them from here or from copyValue, never from `logic.holes` alone.
export function answersAt( logic, holeId, width, { chain = '', surfaces = [] } = {} ) {
	const rest = logic?.holes?.[ holeId ]?.[ width ];
	const states = drawsCopies( rest, chain ) ? [] : stateAnswers( logic, holeId, width, chain, surfaces );
	return states.length ? states.map( ( [ , a ] ) => a ) : [ rest ].filter( Boolean );
}

// Every answer of one hole over the record's widths, for a reader of the set of values a binding takes.
export function holeAnswers( logic, holeId ) {
	const widths = new Set( [ logic?.holes, ...Object.values( logic?.holesByState || {} ) ].flatMap( ( holes ) => Object.keys( holes?.[ holeId ] || {} ) ) );
	return [ ...widths ].flatMap( ( w ) => answersAt( logic, holeId, w ) );
}

// The answer the surface being read (else its parent) records in its own default state, or undefined. A record lists a state's
// answer only where it differs from the resting one, and the resting one is the first page that draws the element: an element
// several pages draw (a page banner) has another value on this page exactly where this answer exists.
const ownAnswer = ( logic, holeId, width, chain, surfaces ) => surfaces.filter( Boolean ).map( ( id ) => logic?.holesByState?.[ `${ id }:default` ]?.[ holeId ]?.[ width ] ).find( ( a ) => drawsCopies( a, chain ) );

// One copy's summary of a hole at one width, by position (summaryAt): from the surface's own default state where it records
// one, else from the resting answer where it draws a copy, else from the state reads that draw it. States that give the copy
// different values are a gap: nothing says which one is meant.
export function copyValue( logic, holeId, width, copy, { chain = '', surfaces = [] } = {} ) {
	const own = ownAnswer( logic, holeId, width, chain, surfaces );
	if ( own ) {
		return summaryAt( own, copy, chain );
	}
	const rest = logic?.holes?.[ holeId ]?.[ width ];
	const states = drawsCopies( rest, chain ) ? [] : stateAnswers( logic, holeId, width, chain, surfaces );
	const got = states.map( ( [ job, a ] ) => [ job, summaryAt( a, copy, chain ) ] ).filter( ( [ , v ] ) => ! v.gap );
	if ( ! got.length ) {
		return summaryAt( rest, copy, chain );
	}
	if ( new Set( got.map( ( [ , v ] ) => JSON.stringify( v ) ) ).size > 1 ) {
		return { gap: `the states that draw this list give copy ${ copy } different values (${ got.map( ( [ job ] ) => job ).join( ', ' ) })` };
	}
	return got[ 0 ][ 1 ];
}

// The holes to ask each component for: { <component>: [ { k: '<n>|<hole id>', expr, loops (outermost first), when (the
// element's conditions that name a loop item, which decide which items are drawn), cap, maxLoop, max } ] } from
// lib/read-template.mjs's elements.
export function planHoles( template ) {
	const comps = {};
	for ( const key of template.order ) {
		const rec = template.elements[ key ];
		if ( ! rec.holes.length ) {
			continue;
		}
		const loops = [ ...rec.membership.scFor ].reverse().map( ( l ) => ( { list: l.list ?? '', as: l.as } ) );
		const items = new Set( loops.map( ( l ) => l.as ) );
		const when = ( rec.membership.scIf || [] ).map( ( c ) => String( c.value ?? '' ).replace( /^\s*\{\{|\}\}\s*$/g, '' ).trim() ).filter( ( c ) => items.has( /^[!(\s]*([A-Za-z_$][\w$]*)/.exec( c )?.[ 1 ] ) );
		( comps[ rec.component ] ||= [] ).push( ...rec.holes.map( ( h ) => ( { k: `${ rec.n }|${ h.id }`, expr: h.expr, loops, when, cap: MAX_SCOPES, maxLoop: MAX_LOOP, max: MAX_VALUES } ) ) );
	}
	return comps;
}

// A page of the draft whose intervals never fire: a carousel index or a countdown stays where it starts, so the resting answers
// and the per-state answers are read from one state and two reads of one handoff folder agree.
const visitStill = ( sandbox, file, width ) => sandbox.visit( file, { width, stopIntervals: true } );

// Resizes the page and waits for the draft's resize handling to settle.
export async function resizeTo( page, width ) {
	await page.setViewportSize( { width, height: 900 } );
	await page.evaluate( () => new Promise( ( done ) => requestAnimationFrame( () => requestAnimationFrame( () => setTimeout( done, 150 ) ) ) ) );
}

// Answers a plan (planHoles' shape) in the page's current state.
export const askHoles = ( page, comps ) => page.evaluate( resolveInPage, { comps, keyOf: tplKeyOf.toString() } );

// The logic facts of a template read. `sandbox`: an open intake sandbox (lib/intake-sandbox.mjs::openSandbox); `sources`:
// the census sources (each `component`, `file`, `via`, `logic`, `stamped`); `template`: lib/read-template.mjs's result.
// Returns { holes: { <template key>: { <hole id>: { <width>: answer (resolveInPage) } } }, conditions: { <sc-if key>:
// { value, width } }, mounted: { <component>: { <width>: boolean } }, state: { <component>: { keys, widthKeys } }, statics: { <component>:
// { entries, functions } } (lib/read-logic-statics.mjs), holesByState: { <template key>: { <surface id>:<state name>: { <hole id>:
// { <width>: { v, n, loop } } } } } (only where a state's value differs from resting, on an element inside the state's surface),
// stateSideEffects: { <surface id>:<state name>: [ template key ] } (elements outside the surface whose value the state changes),
// staticsTruncated, gaps }. `surfaces`: lib/read-surfaces.mjs's
// `surfaces`, whose states' keys are applied in turn.
export async function readLogic( { sandbox, entry, sources, template, widths = READ_WIDTHS, surfaces = {} } ) {
	const plan = planHoles( template );
	const gaps = [];
	const holes = {};
	const mounted = {};
	const answers = {};
	const statics = {};
	let staticsNodes = 0;
	let staticsTruncated = false;
	const noInstance = new Set();
	let states = {};
	const { jobs, skipped } = stateJobsOf( surfaces );
	const keep = ( comp, width, res ) => {
		mounted[ comp ] = { ...( mounted[ comp ] || {} ), [ width ]: res.mounted };
		answers[ comp ] = { ...( answers[ comp ] || {} ), [ width ]: res };
	};
	const page = await visitStill( sandbox, entry, widths[ widths.length - 1 ] );
	try {
		for ( const w of widths ) {
			await resizeTo( page, w );
			const got = await askHoles( page, plan );
			for ( const [ comp, res ] of Object.entries( got ) ) {
				keep( comp, w, res );
			}
		}
		const first = await readStatics( { page, components: [ ...new Set( [ ...sources.map( ( s ) => s.component ), ...Object.keys( plan ) ] ) ] } );
		Object.assign( statics, first.statics );
		first.missing.forEach( ( c ) => noInstance.add( c ) );
		staticsNodes = first.nodes;
		staticsTruncated = first.truncated;
		states = await readStateValues( { page, plan, jobs, widths, ask: askHoles, resize: resizeTo } );
		// The state reads put every key back: the resting answers at the last width are read again and must not have moved.
		const last = widths[ widths.length - 1 ];
		const again = jobs.length ? await askHoles( page, plan ) : {};
		for ( const [ comp, res ] of Object.entries( again ) ) {
			res.mounted && answers[ comp ]?.[ last ]?.mounted && JSON.stringify( res.holes ) !== JSON.stringify( answers[ comp ][ last ].holes ) && gaps.push( { construct: 'state-values', draftId: comp, error: `the resting values of ${ comp } at ${ last } changed after the state reads: a state was not put back` } );
		}
	} finally {
		await page.close();
	}
	// A component the entry page never mounted is read in its own file (the root component there).
	for ( const src of sources ) {
		const comp = src.component;
		const need = widths.filter( ( w ) => ! answers[ comp ]?.[ w ]?.mounted );
		if ( ! plan[ comp ] || ! need.length ) {
			continue;
		}
		const alone = await visitStill( sandbox, src.file, widths[ widths.length - 1 ] );
		try {
			const root = await alone.evaluate( () => window.__dcRootName() );
			for ( const w of need ) {
				await resizeTo( alone, w );
				const got = root === comp ? await askHoles( alone, { [ comp ]: plan[ comp ] } ) : {};
				keep( comp, w, got[ comp ] || { mounted: false, holes: {} } );
			}
			if ( root === comp ) {
				const own = await readStatics( { page: alone, components: [ comp ], used: staticsNodes } );
				Object.assign( statics, own.statics );
				own.missing.length || noInstance.delete( comp );
				staticsNodes = own.nodes;
				staticsTruncated = staticsTruncated || own.truncated;
			}
		} finally {
			await alone.close();
		}
	}
	for ( const key of template.order ) {
		const rec = template.elements[ key ];
		for ( const h of rec.holes ) {
			const per = {};
			const bad = [];
			for ( const w of widths ) {
				const res = answers[ rec.component ]?.[ w ];
				const r = res?.holes[ `${ rec.n }|${ h.id }` ];
				if ( r && ! r.err ) {
					per[ w ] = r;
				} else {
					per[ w ] = r || { v: [], n: 0, loop: false, err: res?.error || 'the component has no live logic instance at this width' };
					bad.push( `${ w }: ${ per[ w ].err }` );
				}
			}
			( holes[ key ] ||= {} )[ h.id ] = per;
			bad.length && gaps.push( { construct: 'hole', draftId: `${ key } ${ h.id }`, error: `{{ ${ h.expr } }} did not resolve (${ bad.join( '; ' ) })` } );
		}
	}
	const conditions = {};
	const state = {};
	for ( const src of sources ) {
		const scIfs = template.order.map( ( k ) => template.elements[ k ] ).filter( ( r ) => r.component === src.component && 'sc-if' === r.tag ).map( ( r ) => ( { key: r.key, n: r.n, value: r.own.value } ) );
		// An element's own `display: {{ key }}` binding is a visibility gate too (Spec 48 FR-48-50): it reads like an sc-if around the element.
		const displays = template.order.map( ( k ) => template.elements[ k ] ).filter( ( r ) => r.component === src.component ).flatMap( ( r ) => r.holes.filter( ( h ) => 'style:display' === h.where ).map( ( h ) => ( { key: r.key, value: `{{ ${ h.expr } }}` } ) ) );
		const c = widthConditions( { source: src, scIfs, displays } );
		Object.assign( conditions, c.conditions );
		gaps.push( ...c.gaps );
		c.state && ( state[ src.component ] = c.state );
	}
	gaps.push( ...valueGaps( { jobs, skipped, states, noInstance: [ ...noInstance ], truncated: staticsTruncated } ) );
	const elements = template.order.map( ( k ) => ( { key: k, component: template.elements[ k ].component, n: template.elements[ k ].n, parentChain: template.elements[ k ].parentChain, holes: template.elements[ k ].holes } ) );
	return { holes, conditions, mounted, state, statics, staticsTruncated, ...holesByState( { elements, rest: answers, states, widths, surfaces } ), gaps };
}
