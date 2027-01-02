// The interactive widgets a surface holds, recognised by what the draft's code does (Spec 48 FR-48-6, the standing rules
// `accordion`, `slider` and `tabs`): never by a name, a class or a word in the copy. Read once per surface from the fact
// record (each template element's loop, condition, events and `ref`) and the draft's logic syntax tree
// (lib/skeleton-narrowing.mjs::draftLogicOf), never run:
//   - an accordion is two or more sibling units (copies of one loop template, or siblings each holding a control) where
//     each unit holds one control (an element with a click handler) and a panel that renders only under a condition whose
//     value reads a state key that control's handler toggles (the written value flips on that key's prior value, or the handler
//     both sets and clears it), and the unit's words outside its panel are all its control's. A write whose value is an object
//     with a computed key (a keyed map) lets several open at once; any other write opens one at a time.
//   - a slider is a track (an element bound to a `ref`) holding two or more copies of one loop template, with controls
//     whose click handlers scroll that ref (scrollTo, scrollBy, scrollIntoView, or a scrollLeft write, followed through the
//     component's own methods), or write a state key the track's own style reads; a timer that does the same is autoplay.
//     Review cards nothing moves (a still grid, or a row the visitor swipes) are the same block with its arrows, dots and
//     autoplay off.
//   - tabs are two or more sibling controls each writing one state key to its own value, with panels outside them that
//     render under a condition comparing that key with a value; the panel a control shows is the one whose compared value
//     is the value the control writes.
// The handoff's surfaces.json `kind` (the fact record's surfaces) is a cross-check only: a mechanism and a record that
// agree are noted as agreeing, a mechanism with no record keeps its block with a note, and a record of the kind shown on
// the surface with no matching mechanism is a proposal problem naming the record.
import path from 'path';
import { draftLogicOf, stateReads } from './skeleton-narrowing.mjs';
import { isThisMember, isFn, subtree, resolveName, classMethod, keyName } from './intake-ast.mjs';
import { propRefs, elementsOf, oneString } from './intake-ast-eval.mjs';
import { rootData, holeField } from './fill-list-items.mjs';
import { matchFields, keyRoles, fieldRoles, contentKeysSql } from './fill-list-content.mjs';
import { mountBinding } from './mount-handler.mjs';
import { isRing } from './skeleton-child-slots.mjs';
import { lucideNearest } from './fill-icon.mjs';
import { stable } from './reveal-merge.mjs';
import { parseInstanceKey } from './fact-key.mjs';

const MAX_DEPTH = 4;
const SCROLL_CALLS = new Set( [ 'scrollTo', 'scrollBy', 'scrollIntoView' ] );
const SCROLL_PROPS = new Set( [ 'scrollLeft', 'scrollTop' ] );
const bound = ( v ) => /^\{\{\s*([\w$.]+)\s*\}\}$/.exec( String( v ?? '' ).trim() )?.[ 1 ] ?? null;
const literal = ( n ) => ( [ 'StringLiteral', 'NumericLiteral', 'BooleanLiteral' ].includes( n?.type ) ? n.value : undefined );

// The loop a template element is a copy of: the innermost of the loops it sits in (the one nearest in its parent chain), whatever
// order the record lists them in. A question inside a group's list (`g.items` inside `b.groups`) is a copy of the item loop, not of
// the page's group loop. t: the record's template entry ({ membership: { scFor: [ { key, list, as } ] }, parentChain }).
export function innermostLoop( t ) {
	const rank = ( f ) => ( ( t?.parentChain || [] ).indexOf( f.key ) + 1 ) || Infinity;
	return [ ...( t?.membership?.scFor || [] ) ].sort( ( a, b ) => rank( a ) - rank( b ) )[ 0 ] ?? null;
}

// The text a panel element printed in the copy of its template that belongs to a unit, when the draft was read with every panel open
// (the inventory's `revealed`): the unit's control and its panel are stamped by the same loop, so they carry the same copy number.
// revealed: the inventory's revealed elements; templateOf( element ): an element's template key; panel: the panel template's key;
// control: the unit's control element key. Null when no revealed element is that panel's copy.
export function revealedPanel( { revealed, templateOf, panel, control } ) {
	const copy = parseInstanceKey( control )?.copy;
	return ( null == copy ? null : revealed.find( ( r ) => templateOf( r ) === panel && parseInstanceKey( r.key )?.copy === copy ) ) ?? null;
}

export function revealedText( args ) {
	const hit = revealedPanel( args );
	return hit ? String( hit.words || hit.allText || '' ).trim() || null : null;
}

// The logic readings of one component's draft: `d` as lib/skeleton-narrowing.mjs::draftLogicOf returns it.
export function logicReadings( d ) {
	// The first property named `name` inside `node`: an object method itself, else the property's value.
	const propIn = ( node, name ) => {
		const p = node && subtree( d.idx, node ).find( ( n ) => ( 'ObjectProperty' === n.type || 'ObjectMethod' === n.type ) && ! n.computed && keyName( n ) === name );
		if ( ! p ) {
			return null;
		}
		return 'ObjectMethod' === p.type ? p : p.value;
	};
	// The logic node a template binding names (`f.toggle` for a loop variable `f`, `prev`, `rd.down`): the renderVals value
	// of the loop's list or of the head, then each later part as a property inside it.
	// A value that is a local name (renderVals' shorthand `{ pdpAcc }` for `const pdpAcc = list.map( … )`) is read through the
	// name's declaration.
	const declOf = ( n ) => {
		const r = 'Identifier' === n?.type ? resolveName( d.idx, n ) : null;
		return 'var' === r?.kind && r.init ? r.init : n;
	};
	// A loop inside a loop (`q` over `g.items`, `g` over `b.groups`, `b` over `blocks`): the inner list is a field of the outer item, so
	// it names no renderVals key itself; the outermost loop's list is the key, and the later parts are searched inside its value, which
	// holds the nested maps that build the inner items.
	const rootList = ( t, list, depth = 0 ) => {
		const head = String( list ?? '' ).split( '.' )[ 0 ];
		const outer = depth < MAX_DEPTH ? ( t?.membership?.scFor || [] ).find( ( f ) => f.as === head ) : null;
		return outer ? rootList( t, bound( outer.list ), depth + 1 ) : list;
	};
	const valueOf = ( t, expr ) => {
		const parts = String( expr ?? '' ).split( '.' );
		const loop = ( t?.membership?.scFor || [] ).find( ( f ) => f.as === parts[ 0 ] );
		let n = declOf( d.values.get( loop ? rootList( t, bound( loop.list ) ) : parts[ 0 ] ) ?? null );
		for ( const p of parts.slice( 1 ) ) {
			n = n && declOf( propIn( n, p ) );
		}
		return n;
	};
	// The value copy `i` of a loop's control writes, read from the loop's list when it is `<array>.map( ( item, index ) => ( { ... } ) )`
	// over an array literal of `count` items and the written value is the callback's own `item`, an element or property of it
	// (`t[ 0 ]`, `t.key`) or its `index`: the item's literal, else undefined (the write holds anything this cannot read).
	const mapItemValue = ( list, value, i, count ) => {
		const call = 'CallExpression' === list?.type && 'MemberExpression' === list.callee?.type && 'map' === list.callee.property?.name ? list : null;
		const cb = call && isFn( call.arguments[ 0 ] ) ? call.arguments[ 0 ] : null;
		const [ first, second ] = cb?.params ?? [];
		const is = ( n, param ) => 'Identifier' === n?.type && 'Identifier' === param?.type && n.name === param.name;
		if ( is( value, second ) ) {
			return i;
		}
		const items = cb ? declOf( call.callee.object ) : null;
		if ( 'ArrayExpression' !== items?.type || items.elements.length !== count ) {
			return undefined;
		}
		const item = declOf( items.elements[ i ] );
		if ( is( value, first ) ) {
			return literal( item );
		}
		if ( 'MemberExpression' === value?.type && is( value.object, first ) ) {
			const at = value.computed ? literal( value.property ) : value.property.name;
			if ( 'ArrayExpression' === item?.type && Number.isInteger( at ) ) {
				return literal( item.elements[ at ] );
			}
			const named = 'ObjectExpression' === item?.type ? item.properties.find( ( q ) => 'ObjectProperty' === q.type && ! q.computed && keyName( q ) === String( at ) ) : null;
			return named ? literal( named.value ) : undefined;
		}
		return undefined;
	};
	// The function a node is: itself, a local function a name declares, or the component method `this.name` is.
	const fnOf = ( n ) => {
		if ( ! n ) {
			return null;
		}
		if ( isFn( n ) ) {
			return n;
		}
		if ( 'Identifier' === n.type ) {
			const r = resolveName( d.idx, n );
			return 'var' === r?.kind && isFn( r.init ) ? r.init : null;
		}
		if ( isThisMember( n ) ) {
			const m = classMethod( d.idx, n.property.name );
			if ( ! m ) {
				return null;
			}
			return 'ClassMethod' === m.type ? m : m.value;
		}
		return null;
	};
	// The functions a function reaches: itself and the component methods it calls (`this.step( 1 )`), a few levels deep.
	const reach = ( fn ) => {
		const out = [];
		const visit = ( f, depth ) => {
			if ( ! f || out.includes( f ) || depth > MAX_DEPTH ) {
				return;
			}
			out.push( f );
			subtree( d.idx, f ).filter( ( n ) => 'CallExpression' === n.type && isThisMember( n.callee ) && 'setState' !== n.callee.property.name ).forEach( ( n ) => visit( fnOf( n.callee ), depth + 1 ) );
		};
		visit( fn, 0 );
		return out;
	};
	// The object of a keyed map write holding its computed keys: the value itself (`{ ...s.open, [ i ]: ! s.open[ i ] }`), or
	// the last object argument holding one of an `Object.assign( {}, s.open, { [ i ]: ! s.open[ i ] } )`; else null.
	const keyedObject = ( v ) => {
		const computed = ( o ) => 'ObjectExpression' === o?.type && o.properties.some( ( q ) => q.computed );
		if ( computed( v ) ) {
			return v;
		}
		const assign = 'CallExpression' === v?.type && 'MemberExpression' === v.callee?.type && 'Object' === v.callee.object?.name && 'assign' === v.callee.property?.name;
		return assign ? v.arguments.filter( computed ).at( -1 ) ?? null : null;
	};
	// The state writes a function makes (its own and its methods'): [{ key, value, keyed }], `keyed` when the value is a keyed
	// map write (keyedObject, a map of open items), whose `value` is then the object holding the computed keys.
	const writesOf = ( fn ) => reach( fn ).flatMap( ( f ) => subtree( d.idx, f ) )
		.filter( ( n ) => 'CallExpression' === n.type && isThisMember( n.callee, 'setState' ) )
		.flatMap( ( n ) => {
			const arg = n.arguments[ 0 ];
			let obj = null;
			if ( 'ObjectExpression' === arg?.type ) {
				obj = arg;
			} else if ( isFn( arg ) && 'ObjectExpression' === arg.body?.type ) {
				obj = arg.body;
			}
			return ( obj?.properties || [] ).filter( ( p ) => 'ObjectProperty' === p.type && ! p.computed && keyName( p ) ).map( ( p ) => {
				const map = keyedObject( p.value );
				return { key: keyName( p ), value: map ?? p.value, keyed: !! map };
			} );
		} );
	// The keys a component method handed the state reads off it (`this.isOpen( this.state )`, `this.isOpen( s )` in an updater).
	const handedReads = ( call ) => ( fnOf( call.callee )?.params ?? [] ).flatMap( ( p, i ) => {
		const a = call.arguments[ i ];
		return 'Identifier' === p.type && a && ( 'Identifier' === a.type || isThisMember( a, 'state' ) )
			? subtree( d.idx, fnOf( call.callee ) ).filter( ( x ) => 'MemberExpression' === x.type && ! x.computed && p.name === x.object?.name ).map( ( x ) => x.property.name )
			: [];
	} );
	// The state keys an expression reads, following the local names it uses to their declarations and the state it hands a method.
	const readsOf = ( node, seen = new Set() ) => {
		const out = new Set( node ? stateReads( d, node ) : [] );
		for ( const n of node ? subtree( d.idx, node ) : [] ) {
			if ( 'CallExpression' === n.type && isThisMember( n.callee ) && 'setState' !== n.callee.property.name ) {
				handedReads( n ).forEach( ( k ) => out.add( k ) );
			}
			if ( 'Identifier' !== n.type || seen.has( n.name ) ) {
				continue;
			}
			const r = resolveName( d.idx, n );
			if ( 'var' === r?.kind && r.init && seen.size < MAX_DEPTH * 4 ) {
				readsOf( r.init, new Set( [ ...seen, n.name ] ) ).forEach( ( k ) => out.add( k ) );
			}
		}
		return out;
	};
	// The refs a function scrolls: the `this.<ref>` names it passes or reads itself (else those its methods read), when it
	// or a method it reaches scrolls an element. `refs` are the component's ref names.
	const scrolledRefs = ( fn, refs ) => {
		const fns = reach( fn );
		const scrolls = fns.some( ( f ) => subtree( d.idx, f ).some( ( n ) => ( 'CallExpression' === n.type && 'MemberExpression' === n.callee.type && SCROLL_CALLS.has( n.callee.property?.name ) )
			|| ( 'AssignmentExpression' === n.type && 'MemberExpression' === n.left.type && SCROLL_PROPS.has( n.left.property?.name ) ) ) );
		if ( ! scrolls ) {
			return new Set();
		}
		const named = ( list ) => new Set( list.flatMap( ( f ) => subtree( d.idx, f ) ).filter( ( n ) => isThisMember( n ) && refs.has( n.property.name ) ).map( ( n ) => n.property.name ) );
		const own = named( [ fn ] );
		return own.size ? own : named( fns );
	};
	// The class selectors a function scrolls through a document query (`document.querySelector('.rev-rail').scrollBy(…)`):
	// each `.name` a querySelector call it or a method it reaches passes as a string, when one of them scrolls an element.
	const scrolledSelectors = ( fn ) => {
		const fns = reach( fn );
		const all = fns.flatMap( ( f ) => subtree( d.idx, f ) );
		const scrolls = all.some( ( n ) => ( 'CallExpression' === n.type && 'MemberExpression' === n.callee.type && SCROLL_CALLS.has( n.callee.property?.name ) )
			|| ( 'AssignmentExpression' === n.type && 'MemberExpression' === n.left.type && SCROLL_PROPS.has( n.left.property?.name ) ) );
		if ( ! scrolls ) {
			return new Set();
		}
		return new Set( all.filter( ( n ) => 'CallExpression' === n.type && 'MemberExpression' === n.callee.type && 'querySelector' === n.callee.property?.name && 'string' === typeof literal( n.arguments[ 0 ] ) )
			.map( ( n ) => literal( n.arguments[ 0 ] ).trim() ).filter( ( sel ) => /^\.[A-Za-z_-][\w-]*$/.test( sel ) ) );
	};
	// The timers the component starts: [{ fn, delay }] for each setInterval whose first argument is a function.
	const timers = () => d.idx.all.filter( ( n ) => 'CallExpression' === n.type && ( 'setInterval' === n.callee.name || 'setInterval' === n.callee.property?.name ) )
		.map( ( n ) => ( { fn: fnOf( n.arguments[ 0 ] ), delay: literal( n.arguments[ 1 ] ) } ) ).filter( ( t ) => t.fn );
	// Each item of a renderVals list, read from the logic (every item, shown or not): [ref] in list order.
	const listElements = ( listKey ) => {
		const list = propRefs( d.idx, rootData( d.idx ), listKey )[ 0 ];
		return list ? elementsOf( d.idx, list ) : [];
	};
	// One field of one list item as a static string, or null.
	const itemField = ( item, field ) => propRefs( d.idx, [ item ], field ).map( ( r ) => oneString( d.idx, r.node, r.env ) ).find( ( v ) => null !== v ) ?? null;
	// The value a condition compares a state key with (`S.tab === 'a'`), when it is one literal.
	const comparedValue = ( node, key ) => {
		for ( const n of node ? subtree( d.idx, node ) : [] ) {
			if ( 'BinaryExpression' === n.type && /^[!=]==?$/.test( n.operator ) ) {
				let side = null;
				if ( readsOf( n.left ).has( key ) ) {
					side = n.right;
				} else if ( readsOf( n.right ).has( key ) ) {
					side = n.left;
				}
				if ( side && undefined !== literal( side ) ) {
					return literal( side );
				}
			}
		}
		const id = 'Identifier' === node?.type ? resolveName( d.idx, node ) : null;
		return 'var' === id?.kind && id.init ? comparedValue( id.init, key ) : undefined;
	};
	// Whether `writes` (a handler's writesOf) toggle `key`: a value (or, in a keyed map, an item's value) that flips on the key's own
	// prior value (`! S.open[ i ]`, `open ? -1 : i` with `open` reading the key), or two writes of the key, one clearing it (null,
	// false, -1, undefined or '') and one not. An add that only grows the key (a basket count) never toggles.
	const reads = ( n, key ) => readsOf( n ).has( key ) || subtree( d.idx, n ).some( ( x ) => 'MemberExpression' === x.type && ! x.computed && key === x.property?.name );
	const flips = ( v, key ) => ( 'UnaryExpression' === v?.type && '!' === v.operator && reads( v.argument, key ) ) || ( 'ConditionalExpression' === v?.type && reads( v.test, key ) );
	const clears = ( v ) => [ 'NullLiteral' ].includes( v?.type ) || ( 'Identifier' === v?.type && 'undefined' === v.name ) || ( 'UnaryExpression' === v?.type && '-' === v.operator && 1 === literal( v.argument ) ) || false === literal( v ) || '' === literal( v );
	const toggles = ( writes, key ) => {
		const mine = writes.filter( ( w ) => w.key === key );
		const values = mine.flatMap( ( w ) => ( w.keyed ? w.value.properties.filter( ( q ) => q.computed ).map( ( q ) => q.value ) : [ w.value ] ) );
		return values.some( ( v ) => flips( v, key ) ) || ( values.some( clears ) && values.some( ( v ) => ! clears( v ) ) );
	};
	return { d, valueOf, mapItemValue, fnOf, reach, writesOf, readsOf, scrolledRefs, scrolledSelectors, timers, listElements, itemField, comparedValue, toggles };
}

// The problem lines of the accordion-kind handoff records no accordion mechanism took (`widgetModel(...).unclaimed`), minus the
// records a block that draws its own disclosure rows has absorbed: a record is dropped when every inventory element of its
// roots lies inside an element absorbed into a block of the skeleton for which `drawsDisclosure( blockKey )` is true (its
// calibration draws a summary part, lib/skeleton-part-pairing.mjs::drawsSummaryPart: a navigation block's own accordion rows).
// An element the rows do not list (a panel closed at rest) is read through its nearest ancestor that has a row. rows: the
// proposal's rows; byKey: the inventory model's elements by key.
export function listUnclaimed( { unclaimed, rows, byKey, drawsDisclosure } ) {
	const drawn = ( key ) => {
		for ( let e = byKey[ key ]; e; e = byKey[ e.parentKey ] ) {
			const row = rows.find( ( r ) => r.key === e.key );
			if ( row ) {
				return 'absorbed' === row.action && !! row.into && drawsDisclosure( row.into );
			}
		}
		return false;
	};
	return unclaimed.filter( ( u ) => ! ( u.elements.length && u.elements.every( drawn ) ) ).map( ( u ) => u.line );
}

// o: { m (lib/skeleton-model.mjs), view (lib/skeleton-record.mjs::recordView), facts, R (decisions rules), surface,
// declared (an element's declared style), topBlock (the block an element's plain scoring proposes), narrows (whether a
// control's choice narrows a rendered list, rule optionSetFilter), runOfParent (whether a child is a run of its parent's own words,
// lib/skeleton-classify.mjs), settingText (an element's words as a setting holds them, lib/skeleton-write-content.mjs) }. Returns { of( e ) -> { rule, model, ... } | null,
// accordions, sliders, tabs, problems, notes, closedPanel, itemWords, toggleIcon }.
export function widgetModel( { m, view, facts, R, surface = {}, declared = () => ( {} ), topBlock = () => null, narrows = () => false, runOfParent = () => false, settingText = () => null } ) {
	const out = { accordions: [], sliders: [], tabs: [], problems: [], notes: [], unclaimed: [] };
	const at = new Map();
	const none = { ...out, of: () => null, closedPanel: () => ( { inner: [], handover: [] } ), itemWords: () => ( { attributes: {}, handover: [] } ), toggleIcon: () => ( { attributes: {}, notes: [] } ) };
	if ( ! ( R.accordion || R.slider || R.tabs ) || ! facts.repo || ! facts.client || ! view.sources ) {
		return none;
	}
	const folder = path.join( facts.repo, 'sites', facts.client, 'handoff' );
	const logics = new Map();
	const logic = ( component ) => {
		if ( ! logics.has( component ) ) {
			const d = component ? draftLogicOf( { folder, record: { sources: view.sources }, component } ) : null;
			logics.set( component, d ? logicReadings( d ) : null );
		}
		return logics.get( component );
	};
	const tplOf = ( e ) => view.entry( e )?.template ?? null;
	const tkOf = ( e ) => tplOf( e )?.key ?? null;
	const desc = ( e ) => m.blockKids( e ).flatMap( ( k ) => [ k, ...desc( k ) ] );
	const within = ( e, a ) => {
		for ( let x = e; x; x = m.byKey[ x.parentKey ] ) {
			if ( x === a ) {
				return true;
			}
		}
		return false;
	};
	const inNav = ( e ) => {
		for ( let x = m.byKey[ e.parentKey ]; x; x = m.byKey[ x.parentKey ] ) {
			if ( 'nav' === view.realTag( x ) ) {
				return true;
			}
		}
		return false;
	};
	const clickOf = ( e ) => ( tplOf( e )?.events || [] ).find( ( ev ) => /^onClick$/i.test( ev.name ) )?.expr ?? null;
	const isControl = ( e ) => !! clickOf( e );
	const loopOf = ( e ) => innermostLoop( tplOf( e ) );
	// The mount host a control sits in (the element the runtime stamps for a dc-import), or null.
	const mountOf = ( e ) => {
		for ( let x = m.byKey[ e.parentKey ]; x; x = m.byKey[ x.parentKey ] ) {
			if ( 'dc-import' === x.srcTag ) {
				return x;
			}
		}
		return null;
	};
	// A control's click handler in the logic `L` of the unit holding it. A control inside a mounted component whose handler
	// is a prop the mount passes (lib/mount-handler.mjs) is read through the mount's binding in L, as a control drawn where
	// it stands is.
	const handlerOf = ( L, c ) => {
		const t = tplOf( c );
		const host = mountOf( c );
		const mount = host ? tplOf( host ) : null;
		if ( t && mount && mount.component !== t.component ) {
			const binding = mountBinding( { control: t, mount, own: logic( t.component ) } );
			if ( binding ) {
				return L.fnOf( L.valueOf( mount, binding ) );
			}
		}
		return L.fnOf( L.valueOf( t, clickOf( c ) ) );
	};
	// Runs of sibling elements that are copies of one loop template (two or more).
	const loopRuns = ( p ) => {
		const by = new Map();
		m.blockKids( p ).filter( ( k ) => loopOf( k ) ).forEach( ( k ) => by.set( tkOf( k ), [ ...( by.get( tkOf( k ) ) || [] ), k ] ) );
		return [ ...by.values() ].filter( ( r ) => r.length >= 2 );
	};
	const templates = ( component ) => Object.values( view.elements || {} ).map( ( x ) => x.template ).filter( ( t ) => t.component === component );
	const recordsOf = ( kind ) => Object.values( view.surfaces || {} ).filter( ( s ) => s.kind === kind );
	const shownHere = ( s ) => ( s.roots || [] ).some( ( k ) => m.els.some( ( e ) => tkOf( e ) === k ) );
	const recordFor = ( kind, keys ) => recordsOf( kind ).find( ( s ) => ( s.roots || [] ).some( ( k ) => keys.has( k ) ) ) ?? null;
	const textBlock = facts.replacedBy?.[ facts.tagMap.p?.core_block_slug ] ?? facts.tagMap.p?.core_block_slug ?? null;
	const textAttr = ( block ) => ( block ? facts.firstAttrByRole( block, 'text-content' ) : null );
	const letters = ( s ) => /[\p{L}\p{N}]/u.test( s );
	const sizePx = ( e ) => {
		const n = /^(-?[\d.]+)(px|rem|em)$/.exec( String( declared( e )[ 'font-size' ] ?? '' ).trim() );
		if ( ! n ) {
			return null;
		}
		return Number( n[ 1 ] ) * ( 'px' === n[ 2 ] ? 1 : 16 );
	};
	// Whether an element's words belong to a text above it in the control (`<b>Is</b> it vegan?`).
	const inText = ( k, c ) => k !== c && ( runOfParent( k ) || inText( m.byKey[ k.parentKey ] ?? c, c ) );
	// The texts a control shows: each element with words of its own that hold a letter or a digit, unless hidden from assistive
	// technology; an inline run of a text is that text.
	const controlTexts = ( c ) => [ c, ...desc( c ) ].filter( ( k ) => letters( m.words( k ) ) && 'true' !== String( view.attr( k, 'aria-hidden' ) ?? '' ) && ! inText( k, c ) );
	// A text of a control as the setting `attr` of `block` holds it: its own words with its inline runs among them.
	const textOf = ( k, block, attr ) => ( m.blockKids( k ).some( ( x ) => runOfParent( x ) ) ? settingText( k, { block, attr }, ( x ) => ! runOfParent( x ) ) : null ) ?? { html: m.words( k ), handover: [] };
	// A control's title (its largest declared text, else its last) and its other texts, the first of them its category.
	const wordParts = ( c ) => {
		const texts = controlTexts( c );
		if ( ! texts.length ) {
			return { title: null, rest: [] };
		}
		const sizes = texts.map( sizePx );
		const ti = sizes.every( ( s ) => null != s ) ? sizes.lastIndexOf( Math.max( ...sizes ) ) : texts.length - 1;
		return { title: texts[ ti ], rest: texts.filter( ( x, i ) => i !== ti ) };
	};
	// Whether an element sits in a link, up to (not including) `stop`.
	const inLink = ( k, stop ) => {
		for ( let y = k; y && y !== stop; y = m.byKey[ y.parentKey ] ) {
			if ( 'a' === view.realTag( y ) ) {
				return true;
			}
		}
		return false;
	};

	// ---- accordions ----
	if ( R.accordion ) {
		const item = facts.composition[ R.accordion.block ]?.accepts?.[ 0 ] ?? null;
		const unitOf = ( u, L ) => {
			const controls = desc( u ).filter( isControl );
			if ( 1 !== controls.length ) {
				return null;
			}
			const [ control ] = controls;
			const ct = tplOf( control );
			const writes = L.writesOf( handlerOf( L, control ) );
			const keys = new Set( writes.map( ( w ) => w.key ) );
			const ut = tplOf( u );
			// A static unit with no record entry has no template to find its panels in.
			if ( ! ut ) {
				return null;
			}
			const reading = ( t ) => ( t.membership?.scIf || [] ).filter( ( c ) => t.parent === c.key ).flatMap( ( c ) => [ ...L.readsOf( L.valueOf( t, bound( c.value ) ) ) ] ).filter( ( k ) => keys.has( k ) );
			// The panel templates: inside the unit's template and outside the control's, directly under a condition that reads
			// a key the control writes.
			const panels = templates( ut.component ).filter( ( t ) => ( t.parentChain || [] ).includes( ut.key ) && t.key !== ct.key && ! ( t.parentChain || [] ).includes( ct.key ) && reading( t ).length );
			if ( ! panels.length ) {
				return null;
			}
			const panelKeys = new Set( panels.map( ( t ) => t.key ) );
			const rendered = desc( u ).filter( ( k ) => panelKeys.has( tkOf( k ) ) );
			// A panel that holds only links is a navigation disclosure, which a navigation block draws.
			const linksOnly = rendered.length > 0 && rendered.every( ( p ) => {
				const worded = [ p, ...desc( p ) ].filter( ( k ) => m.words( k ) );
				return worded.length > 0 && worded.every( ( k ) => inLink( k, m.byKey[ p.parentKey ] ) );
			} );
			const key = reading( panels[ 0 ] )[ 0 ];
			// A disclosure's control toggles the very key its panel reads; a control that only sets it (an add to basket whose
			// "In basket" note reads the basket) opens nothing.
			if ( ! L.toggles( writes, key ) ) {
				return null;
			}
			// A question-and-answer row's words outside its panel are its control's (the question): a unit with other words of its
			// own (a product card's name and price beside its button) is a card, never an accordion item.
			const inPanel = ( k ) => {
				for ( let x = k; x && x !== u; x = m.byKey[ x.parentKey ] ) {
					if ( panelKeys.has( tkOf( x ) ) ) {
						return true;
					}
				}
				return false;
			};
			if ( desc( u ).some( ( k ) => k !== control && ! within( k, control ) && ! inPanel( k ) && letters( m.words( k ) ) && 'true' !== String( view.attr( k, 'aria-hidden' ) ?? '' ) ) ) {
				return null;
			}
			// The control's title and category elements are the unit's title and category parts (lib/skeleton-child-slots.mjs::unitSlots).
			const words = wordParts( control );
			return { el: u, control, panels, rendered, key, keyed: writes.some( ( w ) => w.key === key && w.keyed ), linksOnly, title: words.title, category: words.rest[ 0 ] ?? null };
		};
		for ( const p of m.els.filter( ( e ) => ! m.isPart( e ) && m.blockKids( e ).length >= 2 ) ) {
			const comp = tplOf( p )?.component;
			const L = comp ? logic( comp ) : null;
			if ( ! L || inNav( p ) ) {
				continue;
			}
			const runs = loopRuns( p );
			// Static siblings each holding one control count as one run too.
			const statics = m.blockKids( p ).filter( ( k ) => ! loopOf( k ) && 1 === desc( k ).filter( isControl ).length );
			statics.length >= 2 && runs.push( statics );
			for ( const run of runs ) {
				if ( run.some( ( u ) => at.has( u.key ) ) ) {
					continue;
				}
				const units = run.map( ( u ) => unitOf( u, L ) );
				if ( units.some( ( u ) => ! u ) || new Set( units.map( ( u ) => u.key ) ).size !== 1 ) {
					continue;
				}
				if ( units.some( ( u ) => u.linksOnly ) ) {
					out.notes.push( `${ p.key }: ${ units.length } disclosure units whose panels hold only links are a navigation disclosure, not an accordion` );
					continue;
				}
				const rec = recordFor( R.accordion.recordKind, new Set( run.map( tkOf ) ) );
				const multiple = units.some( ( u ) => u.keyed );
				const open = units.map( ( u, i ) => ( u.rendered.length ? i : -1 ) ).filter( ( i ) => i >= 0 );
				const whole = m.blockKids( p ).length === run.length;
				const model = { kind: 'accordion', host: whole ? p : null, parent: p, units, key: units[ 0 ].key, multiple, open, record: rec?.id ?? null, item, list: loopOf( units[ 0 ].el )?.list ?? null };
				out.accordions.push( model );
				whole && at.set( p.key, { rule: 'accordion', model } );
				units.forEach( ( u, i ) => {
					at.set( u.el.key, { rule: 'accordionItem', model, index: i } );
					at.set( u.control.key, { rule: 'accordionControl', model, into: u.el.key } );
				} );
			}
		}
		// One button that declares it opens a panel (aria-expanded), and that no loop repeats, is an accordion of one item on the same
		// proof. Its unit is the nearest box round it that holds no other control and passes that proof. Where the draft draws the
		// panel open from a width up and the button's mark only below it, the button is one only below: `split` holds the read widths
		// of the fold (`below`) and of the box drawn with its panel open (`from`).
		for ( const c of m.els.filter( ( e ) => ! m.isPart( e ) && isControl( e ) && null != view.attr( e, 'aria-expanded' ) && ! loopOf( e ) && ! at.has( e.key ) && ! inNav( e ) ) ) {
			for ( let u = m.byKey[ c.parentKey ]; u?.parentKey && 1 === desc( u ).filter( isControl ).length; u = m.byKey[ u.parentKey ] ) {
				const comp = tplOf( u )?.component;
				const L = comp ? logic( comp ) : null;
				const unit = L && ! at.has( u.key ) ? unitOf( u, L ) : null;
				if ( ! unit || unit.linksOnly || ! unit.title ) {
					continue;
				}
				const from = unit.rendered.length ? m.shownAt( unit.rendered[ 0 ] ) : [];
				const below = [ 375, 768, 1440 ].filter( ( w ) => ! from.includes( w ) );
				const inside = ( x ) => m.kids( x ).flatMap( ( k ) => [ k, ...inside( k ) ] );
				const marked = inside( c ).some( ( k ) => String( m.shownAt( k ) ) === String( below ) );
				const split = marked && from.length && below.length && below.at( -1 ) < from[ 0 ] ? { below, from } : null;
				const rec = recordFor( R.accordion.recordKind, new Set( [ tkOf( u ) ] ) );
				const model = { kind: 'accordion', host: null, parent: m.byKey[ u.parentKey ], units: [ unit ], key: unit.key, multiple: false, open: ! split && unit.rendered.length ? [ 0 ] : [], record: rec?.id ?? null, item, list: null, split };
				out.accordions.push( model );
				at.set( u.key, { rule: 'accordionItem', model, index: 0 } );
				at.set( c.key, { rule: 'accordionControl', model, into: u.key } );
				break;
			}
		}
	}

	// ---- sliders ----
	if ( R.slider ) {
		const refOf = ( L, t ) => {
			const v = L.d.values.get( bound( t.attrs.ref ) );
			return isThisMember( v ) ? v.property.name : bound( t.attrs.ref );
		};
		// A track is bound to a ref, or carries a class its controls find with a document query and scroll (the draft's
		// `document.querySelector('.rev-rail').scrollBy(…)`, decisions rules.slider.classTrack).
		const classesOf = ( t ) => String( t?.attrs?.class ?? '' ).split( /\s+/ ).filter( ( c ) => /^[A-Za-z_-][\w-]*$/.test( c ) );
		const classTrack = !! R.slider.classTrack;
		// The slides' item fields (the loop variable's paths their elements print), matched to each listed block's child
		// settings by name and role (lib/fill-list-content.mjs::matchFields): a block fits when its listed roles are taken.
		const slideFit = ( t, slides ) => {
			const loop = loopOf( slides[ 0 ] );
			// The template element that prints each item field (the first), so a slide's own copy of it can be found.
			const fieldElement = new Map();
			const fields = [ ...new Map( templates( t.component ).filter( ( x ) => ( x.membership?.scFor || [] ).some( ( f ) => f.key === loop.key ) )
				.flatMap( ( x ) => ( x.holes || [] ).map( ( h ) => holeField( h, x.realTag || x.tag ) ).filter( ( f ) => f && f.head === loop.as ).map( ( f ) => ( fieldElement.has( f.name ) || fieldElement.set( f.name, x.key ), f ) ) ).map( ( f ) => [ f.name, { name: f.name, image: f.image } ] ) ).values() ];
			const childKeys = ( child ) => facts.q( contentKeysSql(), child ).map( ( r ) => ( { key: r.attr_name, type: r.attr_type, role: r.role } ) );
			const fit = ( R.slider.blocks || [] ).find( ( b ) => {
				const child = facts.composition[ b.block ]?.accepts?.[ 0 ];
				const keys = child ? childKeys( child ) : [];
				const { map } = matchFields( fields, keys );
				const taken = Object.values( map ).map( ( k ) => keys.find( ( x ) => x.key === k ) ).filter( Boolean );
				return child && ( b.roles || [] ).every( ( role ) => taken.some( ( k ) => keyRoles( k )[ 0 ] === role ) );
			} ) ?? null;
			// The slide block's content settings the loop's fields fill, each with the template element that prints it: what a slide's
			// parts are read from (lib/skeleton-child-slots.mjs::slideSlots).
			const slideChild = fit ? facts.composition[ fit.block ]?.accepts?.[ 0 ] : null;
			const slideFields = slideChild ? Object.entries( matchFields( fields, childKeys( slideChild ) ).map ).filter( ( [ name ] ) => fieldElement.has( name ) ).map( ( [ name, key ] ) => ( { key, element: fieldElement.get( name ) } ) ) : [];
			return { fields, fit, slideFields, fieldElement };
		};
		// The rating each slide prints as a run of stars, as its block's own settings (decisions rules.slider.rating): the filled
		// stars are the score, whatever words stand beside them. A slide that prints no run, or a block with no such settings, has none.
		const partsOf = ( x ) => [ x, ...m.kids( x ).flatMap( partsOf ) ];
		const ratingsOf = ( fit, slides ) => {
			const g = R.slider.rating;
			const child = fit ? facts.composition[ fit.block ]?.accepts?.[ 0 ] : null;
			const known = g && child && facts.attr( child, g.show ) && facts.attr( child, g.stars );
			const run = ( s ) => partsOf( s ).map( ( x ) => m.words( x ).replace( /\s+/g, '' ) ).find( ( w ) => new RegExp( g.run, 'u' ).test( w ) );
			return new Map( ( known ? slides : [] ).filter( run ).map( ( s ) => [ s.key, { [ g.show ]: true, [ g.stars ]: [ ...run( s ).matchAll( new RegExp( g.filled, 'gu' ) ) ].length } ] ) );
		};
		for ( const track of m.els.filter( ( e ) => ! m.isPart( e ) && ( bound( tplOf( e )?.attrs?.ref ) || ( classTrack && classesOf( tplOf( e ) ).length ) ) && ! at.has( e.key ) ) ) {
			const t = tplOf( track );
			const L = logic( t.component );
			const slides = L && ! inNav( track ) ? loopRuns( track ).find( ( r ) => r.length === m.blockKids( track ).length ) : null;
			if ( ! slides ) {
				continue;
			}
			const refs = new Set( templates( t.component ).filter( ( x ) => bound( x.attrs?.ref ) ).map( ( x ) => refOf( L, x ) ) );
			const own = bound( t.attrs?.ref ) ? refOf( L, t ) : null;
			const ownSelectors = classTrack ? new Set( classesOf( t ).map( ( c ) => `.${ c }` ) ) : new Set();
			const queried = ( fn ) => [ ...L.scrolledSelectors( fn ) ].some( ( sel ) => ownSelectors.has( sel ) );
			// The state keys the track's own style reads (a transform bound to an index).
			const styleKeys = new Set( ( t.holes || [] ).filter( ( h ) => /^style:/.test( h.where ) ).flatMap( ( h ) => [ ...L.readsOf( L.valueOf( t, h.path ) ) ] ) );
			const drives = ( fn ) => ( null !== own && L.scrolledRefs( fn, refs ).has( own ) ) || queried( fn ) || L.writesOf( fn ).some( ( w ) => styleKeys.has( w.key ) );
			const controls = m.els.filter( ( c ) => c !== track && ! within( c, track ) && tplOf( c )?.component === t.component && isControl( c ) && drives( handlerOf( L, c ) ) );
			if ( ! controls.length ) {
				continue;
			}
			const timer = L.timers().find( ( x ) => drives( x.fn ) ) ?? null;
			const events = new Set( ( t.events || [] ).map( ( ev ) => ev.name.toLowerCase() ) );
			const drag = [ 'pointer', 'mouse', 'touch' ].some( ( k ) => events.has( `on${ k }down` ) || events.has( `on${ k }start` ) ) && [ 'pointer', 'mouse', 'touch' ].some( ( k ) => events.has( `on${ k }move` ) );
			const dots = controls.filter( ( c ) => loopOf( c ) );
			const arrows = controls.filter( ( c ) => ! loopOf( c ) );
			const { fields, fit, slideFields } = slideFit( t, slides );
			// The controls and the wrappers that hold nothing but controls go into the slider, which draws its own arrows and dots.
			const controlsOnly = ( x ) => controls.includes( x ) || ( ! m.words( x ) && m.blockKids( x ).length > 0 && m.blockKids( x ).every( controlsOnly ) );
			const parts = new Set( controls.map( ( c ) => {
				let top = c;
				for ( let up = m.byKey[ c.parentKey ]; up && ! within( track, up ) && controlsOnly( up ); up = m.byKey[ up.parentKey ] ) {
					top = up;
				}
				return top;
			} ) );
			const S = R.slider.settings || {};
			// A track its controls scroll is a native scroll row: it stops at its ends, where the slider block loops unless told not to.
			const scrolls = controls.some( ( c ) => ( null !== own && L.scrolledRefs( handlerOf( L, c ), refs ).has( own ) ) || queried( handlerOf( L, c ) ) );
			const model = { kind: 'slider', track, slides, slideFields, slideRatings: ratingsOf( fit, slides ), controls, parts: [ ...parts ], arrows: arrows.length, dots: dots.length, timer, drag, fields: fields.map( ( f ) => f.name ), block: fit?.block ?? null };
			if ( fit ) {
				const has = ( a ) => a && facts.attr( fit.block, a );
				const speed = timer && Number.isFinite( timer.delay ) ? timer.delay : undefined;
				model.attributes = Object.fromEntries( [ [ S.arrows, arrows.length > 0 ], [ S.dots, dots.length > 0 ], [ S.autoplay, !! timer ], [ S.speed, speed ], [ S.loop, scrolls ? false : undefined ] ].filter( ( [ a, val ] ) => has( a ) && undefined !== val ) );
				at.set( track.key, { rule: 'slider', model } );
				model.parts.forEach( ( x ) => at.set( x.key, { rule: 'sliderControl', model, into: track.key } ) );
			} else if ( scrolls && R.slider.scrollRow ) {
				// Controls that scroll a row no slider block takes are the row's own block's arrows and dots: the row stays the box
				// it is, switches on those the draft draws and takes the draft's buttons (rules.slider.scrollRow).
				const row = R.slider.scrollRow;
				model.scrollRow = { block: row.block, attributes: Object.fromEntries( [ [ row.arrows, arrows.length > 0 ], [ row.dots, dots.length > 0 ] ].filter( ( [ , on ] ) => on ) ) };
				model.parts.forEach( ( x ) => at.set( x.key, { rule: 'sliderControl', model, into: track.key } ) );
			} else {
				const held = [ ...new Set( ( R.slider.otherCapabilities || [] ).flatMap( ( c ) => facts.blocksWithCap( c ) ) ) ];
				model.missing = `a slider of ${ slides.length } slides (item fields ${ model.fields.join( ', ' ) || 'none' }) that no listed slider block takes (${ ( R.slider.blocks || [] ).map( ( b ) => `${ b.block } needs ${ ( b.roles || [] ).join( ' and ' ) }` ).join( '; ' ) }); the blocks with capability ${ ( R.slider.otherCapabilities || [] ).join( ' or ' ) } (${ held.join( ', ' ) || 'none' }) hold no such slides, so the slides keep their proposal`;
				out.problems.push( `${ track.key }: ${ model.missing }` );
			}
			out.sliders.push( model );
		}
		// The still form (decisions rules.slider.still): a holder of loop copies no control or timer moves, whose items fill a listed
		// block's roles as a slider's do and whose every copy reads as a review: it shows a rating or a quotation, no price, and its
		// author is no heading (a service or product card is headed by its name).
		const still = R.slider.still;
		const shows = ( p ) => ( text ) => new RegExp( p, 'iu' ).test( text );
		for ( const holder of still ? m.els.filter( ( e ) => ! m.isPart( e ) && ! at.has( e.key ) && ! inNav( e ) && ! isControl( e ) ) : [] ) {
			const t = tplOf( holder );
			const slides = t && loopRuns( holder ).find( ( r ) => r.length === m.blockKids( holder ).length );
			const { fields, fit, slideFields, fieldElement } = slides ? slideFit( t, slides ) : {};
			if ( ! fit ) {
				continue;
			}
			const review = ( slide ) => {
				const all = partsOf( slide );
				const text = all.flatMap( ( x ) => [ m.words( x ), view.attr( x, 'aria-label' ) ?? '' ] ).join( '\n' );
				const headed = fields.some( ( f ) => 'author' === fieldRoles( f.name )[ 0 ] && all.some( ( x ) => tkOf( x ) === fieldElement.get( f.name ) && /^h[1-6]$/.test( view.realTag( x ) ) ) );
				return ! headed && ! shows( still.price )( text ) && ( shows( still.rating )( text ) || all.some( ( x ) => [ 'blockquote', 'q' ].includes( view.realTag( x ) ) ) || all.some( ( x ) => shows( still.quotation )( m.words( x ) ) ) );
			};
			if ( ! slides.every( review ) ) {
				continue;
			}
			const S = R.slider.settings || {};
			const model = { kind: 'slider', still: true, track: holder, slides, slideFields, slideRatings: ratingsOf( fit, slides ), controls: [], parts: [], arrows: 0, dots: 0, timer: null, drag: false, fields: fields.map( ( f ) => f.name ), block: fit.block, attributes: Object.fromEntries( [ S.arrows, S.dots, S.autoplay, S.loop ].filter( ( a ) => a && facts.attr( fit.block, a ) ).map( ( a ) => [ a, false ] ) ) };
			at.set( holder.key, { rule: 'slider', model } );
			out.sliders.push( model );
		}
	}

	// ---- tabs ----
	if ( R.tabs && ! ( R.tabs.refuseSurfaceKinds || [] ).includes( surface.kind ) ) {
		for ( const p of m.els.filter( ( e ) => ! m.isPart( e ) && ! inNav( e ) && ! at.has( e.key ) ) ) {
			const controls = m.blockKids( p );
			const comp = tplOf( p )?.component;
			const L = comp && controls.length >= 2 && controls.every( isControl ) && ! controls.some( ( c ) => at.has( c.key ) ) ? logic( comp ) : null;
			// A link with a real address navigates (route navigation), never a tab.
			if ( ! L || controls.some( ( c ) => 'a' === view.realTag( c ) && c.attrs?.href && '#' !== c.attrs.href ) ) {
				continue;
			}
			const writes = controls.map( ( c ) => L.writesOf( handlerOf( L, c ) ) );
			const shared = [ ...new Set( writes[ 0 ].map( ( w ) => w.key ) ) ].filter( ( k ) => writes.every( ( ws ) => ws.some( ( w ) => w.key === k && ! L.readsOf( w.value ).has( k ) ) ) );
			// A choice that narrows a rendered list is a filter (rule optionSetFilter), never tabs.
			const key = narrows( controls[ 0 ] ) ? null : shared[ 0 ];
			if ( ! key ) {
				continue;
			}
			// The value a control writes: a literal, or (a loop of controls) the loop's own item read from the array the loop maps.
			const valueOf = ( c, i ) => {
				const written = writes[ i ].find( ( x ) => x.key === key ).value;
				const lit = literal( written );
				const loop = loopOf( c );
				return undefined !== lit || ! loop ? lit : L.mapItemValue( L.valueOf( tplOf( c ), bound( loop.list ) ), written, i, controls.length );
			};
			const pt = tplOf( p );
			const panels = templates( comp ).filter( ( t ) => ! ( t.parentChain || [] ).includes( pt.key ) && t.key !== pt.key )
				.map( ( t ) => ( { t, c: ( t.membership?.scIf || [] ).find( ( c ) => t.parent === c.key && L.readsOf( L.valueOf( t, bound( c.value ) ) ).has( key ) ) } ) ).filter( ( x ) => x.c )
				.map( ( x ) => ( { ...x, value: L.comparedValue( L.valueOf( x.t, bound( x.c.value ) ), key ) } ) );
			const rendered = panels.map( ( x ) => ( { ...x, el: m.els.find( ( e ) => tkOf( e ) === x.t.key && ! m.isPart( e ) ) } ) ).filter( ( x ) => x.el );
			const tabs = controls.map( ( c, i ) => ( { control: c, value: valueOf( c, i ), label: m.words( c ) ? textOf( c, facts.composition[ R.tabs.block ]?.accepts?.[ 0 ], R.tabs.settings?.label ).html : controlTexts( c ).map( m.words ).join( ' ' ) } ) );
			if ( 1 !== rendered.length || tabs.some( ( x ) => undefined === x.value ) || ! tabs.some( ( x ) => x.value === rendered[ 0 ].value ) ) {
				continue;
			}
			// The tabs block is the nearest element holding both the controls and the shown panel, holding nothing else.
			let host = m.byKey[ p.parentKey ];
			while ( host && ! within( rendered[ 0 ].el, host ) ) {
				host = m.byKey[ host.parentKey ];
			}
			const kids = host ? m.blockKids( host ) : [];
			const panelTop = kids.find( ( k ) => within( rendered[ 0 ].el, k ) );
			const listTop = kids.find( ( k ) => within( p, k ) );
			if ( ! host || ! panelTop || ! listTop || kids.some( ( k ) => k !== listTop && k !== panelTop ) || at.has( host.key ) ) {
				continue;
			}
			const shown = tabs.findIndex( ( x ) => x.value === rendered[ 0 ].value );
			const model = { kind: 'tabs', host, list: p, panel: panelTop, tabs, shown, key };
			out.tabs.push( model );
			at.set( host.key, { rule: 'tabs', model } );
			at.set( listTop.key, { rule: 'tabsList', model, into: host.key } );
			at.set( panelTop.key, { rule: 'tab', model, index: shown } );
			// The other tabs' panels: the elements the draft shows only while the state key holds that tab's value (the inventory's
			// `revealed`, read from the draft with that tab chosen, lib/skeleton-reveal.mjs). Each is one element under the host, put
			// into the model after the panel before it, so it is built as the shown panel is and the tab holds it.
			let after = panelTop.key;
			tabs.forEach( ( x, i ) => {
				const records = i === shown ? [] : m.revealed.filter( ( r ) => stable( r.reveal?.keys ) === stable( { [ key ]: x.value } ) );
				if ( ! records.length ) {
					return;
				}
				const have = new Set( records.map( ( r ) => r.key ) );
				const tops = records.filter( ( r ) => ! have.has( r.parentKey ) );
				const clash = records.filter( ( r ) => m.byKey[ r.key ] );
				if ( 1 !== tops.length || tops[ 0 ].parentKey !== host.key || clash.length ) {
					out.problems.push( `tabs on ${ key }: the panel of tab "${ x.label }" is not built: ${ clash.length ? `its elements share keys with the opening state's (${ clash.slice( 0, 3 ).map( ( r ) => r.key ).join( ', ' ) })` : `the state shows ${ tops.length } top elements${ 1 === tops.length ? ' not under the tabs element' : '' }, not one panel under it` }` );
					return;
				}
				m.addRecords( records, after );
				after = tops[ 0 ].key;
				x.panel = tops[ 0 ];
				at.set( tops[ 0 ].key, { rule: 'tab', model, index: i } );
			} );
		}
	}

	// A handoff record of the accordion kind shown on this surface that no accordion took is a proposal problem, unless a block
	// that draws its own disclosure rows has absorbed its roots (lib/skeleton-propose.mjs decides that once the rows are known, so
	// each such record is returned in `unclaimed` with the inventory elements of its roots and the problem line it would give).
	if ( R.accordion ) {
		const taken = new Set( out.accordions.map( ( a ) => a.record ).filter( Boolean ) );
		recordsOf( R.accordion.recordKind ).filter( ( s ) => shownHere( s ) && ! taken.has( s.id ) )
			.forEach( ( s ) => out.unclaimed.push( {
				id: s.id,
				elements: ( s.roots || [] ).flatMap( ( k ) => m.els.filter( ( e ) => tkOf( e ) === k ).map( ( e ) => e.key ) ),
				line: `handoff record ${ s.id } ("${ s.name }", kind ${ s.kind }) names ${ ( s.roots || [] ).join( ', ' ) } on this surface and no accordion mechanism was found there (a control whose handler writes a state key its unit's panel condition reads): it stays as proposed`,
			} ) );
	}

	// The content an accordion item's panel holds when the draft shows it closed at rest: each panel element printing one
	// field of the loop item, its value read from the logic's data for that item, in the block the shown item's same panel
	// element proposes (reading that element's look). { inner: [node], handover: [entry] }.
	const revealedAnswer = ( t, u ) => revealedText( { revealed: m.revealed, templateOf: tkOf, panel: t.key, control: u.control.key } );
	const closedPanel = ( model, index, finder ) => {
		const u = model.units[ index ];
		const L = logic( tplOf( u.el ).component );
		const loop = loopOf( u.el );
		const listKey = loop ? bound( loop.list ) : null;
		const item = listKey ? L.listElements( listKey )[ index ] : null;
		const shownUnit = model.units.find( ( x ) => x.rendered.length );
		const inner = [];
		const handover = [];
		for ( const t of u.panels ) {
			const texts = ( t.holes || [] ).map( ( h ) => holeField( h, t.realTag || t.tag ) ).filter( ( f ) => f?.text && f.head === loop?.as );
			if ( 1 !== texts.length ) {
				continue;
			}
			// The answer the draft's data holds for this item, else the answer the draft itself printed when every panel was opened (the
			// inventory's `revealed`: a list inside another list, a group's questions, has no static list to read the item from).
			const value = ( item ? L.itemField( item, texts[ 0 ].name ) : null ) ?? revealedAnswer( t, u );
			const shownEl = shownUnit?.rendered.find( ( r ) => tkOf( r ) === t.key ) ?? null;
			const block = ( shownEl && topBlock( shownEl ) ) || textBlock;
			const attr = textAttr( block );
			if ( null === value || ! attr ) {
				handover.push( { owner: 'content-page', kind: 'text', detail: `the panel of item ${ index + 1 } ("${ m.words( u.control ) || controlTexts( u.control ).map( m.words ).join( ' ' ) }") is not readable from the draft's data (field ${ texts[ 0 ].name }): write it in the item` } );
				continue;
			}
			// With no unit open at load the answer is linked to the element the draft printed when it was opened, with the state
			// that shows it, so Fill reads its look there.
			const hit = shownEl ? null : revealedPanel( { revealed: m.revealed, templateOf: tkOf, panel: t.key, control: u.control.key } );
			const answer = shownEl ?? hit;
			const ref = answer ? finder( answer ) : null;
			const reveal = ref && hit?.reveal ? { draftReveal: { component: hit.reveal.component, keys: hit.reveal.keys, panel: true } } : {};
			inner.push( { name: block, attributes: { [ attr ]: value }, ...( ref ? { draftRef: ref } : {} ), ...reveal, innerBlocks: [] } );
		}
		return { inner, handover };
	};

	// The title and category an item's control shows: the largest declared text is the title, another single text the
	// category, which the item also shows over its title (categoryShown); any further text is a handover. The setting
	// names are the decisions entry's (rules.accordion.settings).
	const itemWords = ( u ) => {
		const S = R.accordion?.settings || {};
		const { title, rest } = wordParts( u.control );
		if ( ! title || ! S.title ) {
			return { attributes: {}, handover: [] };
		}
		const item = facts.composition[ R.accordion.block ]?.accepts?.[ 0 ] ?? null;
		const handover = [];
		const write = ( k, attr ) => {
			const said = textOf( k, item, attr );
			handover.push( ...said.handover );
			return said.html;
		};
		const attributes = { [ S.title ]: write( title, S.title ) };
		if ( rest.length && S.category ) {
			attributes[ S.category ] = write( rest[ 0 ], S.category );
			S.categoryShown && ( attributes[ S.categoryShown ] = true );
		}
		return { attributes, handover: [ ...handover, ...rest.slice( S.category ? 1 : 0 ).map( ( x ) => ( { owner: 'content-page', kind: 'text', detail: `the item's control also shows "${ m.words( x ) }", which the item has no setting for` } ) ) ] };
	};

	// The accordion's toggle icon from what its units' controls draw (rules.accordion.toggle): the glyph typed in a closed
	// unit's icon ring (or typed bare in its control where no ring is drawn) is the open icon, by the entry's glyph list; in the open unit's ring, a different glyph is the close
	// icon, and the same glyph turned further (its declared rotate) is the close icon of the shape the turn ends on (turns). A
	// glyph or turn the lists do not name, or neither a ring nor a typed glyph, writes no icon and is said. A ring that types no
	// character may draw its glyph (an svg the draft's code puts in it): the Lucide icon it follows (lib/fill-icon.mjs::lucideNearest),
	// when the glyph list names that icon. A mark the draft TYPES is its own: the block's Custom CSS prints that character at the
	// draft's type size on the icon part, with the library drawing hidden (rules.accordion.toggle.typed), on the open part and on
	// the close part where the open unit types another character or shows the same one unturned. Returns { attributes, notes }.
	const toggleIcon = ( model ) => {
		const T = R.accordion?.toggle;
		const none = { attributes: {}, notes: [] };
		if ( ! T?.glyphs || ! T.settings ) {
			return none;
		}
		const glyphOf = ( r ) => String( r?.words ?? '' ).trim();
		const drawingOf = ( r ) => ( r ? r.drawnLead?.svg ?? r.svg ?? desc( r ).find( ( x ) => x.svg )?.svg ?? null : null );
		const iconOf = ( r ) => {
			if ( glyphOf( r ) ) {
				return T.glyphs[ glyphOf( r ) ] ?? null;
			}
			const svg = drawingOf( r );
			const name = svg ? lucideNearest( svg, T.tolerance, undefined, T.outlineTolerance ) : null;
			return Object.values( T.glyphs ).includes( name ) ? name : null;
		};
		// The element a unit's control draws its toggle with: the icon ring, else (no ring) a bare typed glyph: a descendant of the control
		// whose only text is a character the glyph list names (a plus typed in a span with no square box round it).
		const ringOf = ( u ) => ( u ? [ u.control, ...desc( u.control ) ].find( isRing ) ?? desc( u.control ).find( ( x ) => Object.hasOwn( T.glyphs, glyphOf( x ) ) ) ?? null : null );
		const turnOf = ( r ) => {
			const d = declared( r );
			const t = /rotate\(\s*(-?[\d.]+)deg\s*\)/.exec( String( d.transform ?? '' ) ) ?? /^(-?[\d.]+)deg$/.exec( String( d.rotate ?? '' ).trim() );
			return t ? Number( t[ 1 ] ) : 0;
		};
		const shut = ringOf( model.units.find( ( u, i ) => ! model.open.includes( i ) ) );
		const shown = ringOf( model.units.find( ( u, i ) => model.open.includes( i ) ) );
		// A typed mark: words that hold no letter or digit. Its size is the nearest declared one in px or rem, up the tree from the
		// mark; its weight is the one it is computed at (declared, where no computed value was read) and its typeface the nearest
		// declared one. What the draft states none of is left to inherit.
		const typedOf = ( r ) => ( glyphOf( r ) && ! /[\p{L}\p{N}]/u.test( glyphOf( r ) ) ? glyphOf( r ) : null );
		const nearest = ( r, prop ) => {
			for ( let x = r; x; x = m.byKey[ x.parentKey ] ) {
				const value = String( declared( x )[ prop ] ?? '' ).trim();
				if ( value && 'inherit' !== value ) {
					return value;
				}
			}
			return '';
		};
		// `resolved` is keyed by width, which enumerates narrowest first: the last one is the widest.
		const weightOf = ( r ) => String( Object.values( r.resolved ?? {} ).at( -1 )?.[ 'font-weight' ] || nearest( r, 'font-weight' ) );
		const typeOf = ( r ) => [
			[ 'font-size', nearest( r, 'font-size' ), /^[\d.]+(px|rem)$/ ],
			[ 'font-weight', weightOf( r ), /^([1-9]00|normal|bold)$/ ],
			[ 'font-family', nearest( r, 'font-family' ), /^[^{};<>]+$/ ],
		].filter( ( [ , value, ok ] ) => ok.test( value ) ).map( ( [ prop, value ] ) => `${ prop }:${ value };` ).join( '' );
		const printed = ( part, r ) => {
			const content = typedOf( r ).replace( /["\\]/g, '\\$&' );
			return `${ part } svg{display:none}${ part }::before{content:"${ content }";${ typeOf( r ) }line-height:1}`;
		};
		const turned = shut && shown && glyphOf( shown ) === glyphOf( shut ) && turnOf( shown ) !== turnOf( shut );
		const css = T.typed && shut && typedOf( shut ) ? [ printed( T.typed.open, shut ), ...( shown && typedOf( shown ) && ! turned ? [ printed( T.typed.close, shown ) ] : [] ) ].join( '' ) : '';
		const own = css ? { sgsCustomCss: css, sgsCustomCssNote: T.typed.note } : {};
		const icon = shut ? iconOf( shut ) : null;
		if ( ! icon ) {
			return { attributes: own, notes: [ shut ? `the closed unit's icon ring draws "${ glyphOf( shut ) }", which rules.accordion.toggle.glyphs names no icon for: ${ css ? 'the typed mark is printed by Custom CSS' : 'the accordion keeps its toggle icon' }` : 'no closed unit draws an icon ring or a typed toggle glyph: the accordion keeps its toggle icon' ] };
		}
		const attributes = { [ T.settings.open ]: icon, ...own };
		const notes = [];
		if ( ! shown ) {
			notes.push( 'the draft shows no open unit, so what the toggle becomes when open is not read: the close icon stays' );
		} else if ( glyphOf( shown ) !== glyphOf( shut ) || iconOf( shown ) !== icon ) {
			const close = iconOf( shown );
			close ? ( attributes[ T.settings.close ] = close ) : notes.push( `the open unit's icon ring draws "${ glyphOf( shown ) }", which rules.accordion.toggle.glyphs names no icon for: the close icon stays` );
		} else {
			const turn = ( ( ( turnOf( shown ) - turnOf( shut ) ) % 360 ) + 360 ) % 360;
			// The same glyph unturned stays the same icon when open; turned, the close icon is the shape the turn ends on
			// (rules.accordion.toggle.turns: a plus turned 45 degrees is a cross). The turn itself is a style value, never a skeleton's:
			// the clone cross-fades the two icons, and the draft's turning transition is the motion route's.
			const as = 0 === turn ? icon : ( T.turns || [] ).find( ( t ) => t.icon === icon && ( t.by || [] ).includes( turn ) )?.is;
			as ? ( attributes[ T.settings.close ] = as ) : notes.push( `the open unit's icon ring turns "${ glyphOf( shut ) }" by ${ turn } degrees, which rules.accordion.toggle.turns names no icon for: the close icon stays` );
			turn > 0 && as && notes.push( `the close icon is ${ as }, the shape the draft's ${ turn }-degree turn ends on; the clone cross-fades the two icons` );
		}
		return { attributes, notes };
	};

	return { ...out, of: ( e ) => at.get( e.key ) ?? null, closedPanel, itemWords, toggleIcon };
}
