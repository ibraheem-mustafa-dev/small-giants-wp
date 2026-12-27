// The per-state passes of draft-live-walk.mjs that move the page: scroll-in reveals, the reveal sweep
// before a full-page shot, hover end states and keyboard focus rings.
import { DEFAULT_PROPS, HOVER_PROPS, ACTIVE_PROPS, FOCUS_PROPS, collectRunning, centreOf, hoverPointOf, hoverStyles } from './collect.mjs';
import { TEXT_CARRIED } from './ref-trace.mjs';
import { PAINT_SRC } from './paint.mjs';
import { hoverChrome } from './chrome-walk.mjs';
import { forcedPseudo, declaredValues, DECLARED_PROPS, settleAfter, pageDwell } from './devtools.mjs';
import { readStates } from './state-reach.mjs';
import { focusPass } from './focus.mjs';
import { INTERACTIVE_CAP } from './auto-compare.mjs';

export const SCROLL_PROPS = [ 'opacity', 'transform', 'translate', 'scale', 'filter' ];

// The declared used sizes (devtools.mjs::DECLARED_PROPS) of a pair's element in a state the walk puts it in (`hover`, or
// `active`), read while that state holds, into snap.declaredIn[ state ]: the state's own counterpart of snap.declared (a
// hover rule that sets width: 180px where computed style gives only the used pixels). Inside a forced state the
// document's node ids must stay as forcedPseudo holds them (keepDocument). A text run or a group measures no one element,
// so it has none; a walk without a DevTools session reads none.
export async function declaredIn( cdp, snapOf, finder, state, RESOLVE, keepDocument ) {
	if ( ! cdp || finder?.textRun || finder?.group ) {
		return;
	}
	snapOf.declaredIn = { ...( snapOf.declaredIn || {} ), [ state ]: await declaredValues( cdp, finder, RESOLVE, DECLARED_PROPS, { keepDocument } ) };
	snapOf.declaredPath ??= declaredAt( snapOf );
}

// declaredIn for a state no rule reaches: the declarations at rest, taken from snap.declared where the walk already read it.
export async function declaredAtRest( cdp, snapOf, finder, state, RESOLVE ) {
	if ( ! snapOf.declared ) {
		return declaredIn( cdp, snapOf, finder, state, RESOLVE, false );
	}
	const at = Object.fromEntries( DECLARED_PROPS.filter( ( p ) => p in snapOf.declared ).map( ( p ) => [ p, snapOf.declared[ p ] ] ) );
	snapOf.declaredIn = { ...( snapOf.declaredIn || {} ), [ state ]: at };
	snapOf.declaredPath ??= declaredAt( snapOf );
}

// readStates' requests for `pairs`: each pair's state read, stored with its declarations.
const stateRequests = ( page, pairs, side, snap, state, { cdp, RESOLVE, props, propsFor, all = pairs, aim = false } ) => pairs.map( ( p ) => {
	const opts = readOpts( all, p, side, propsFor );
	return {
		name: p.name,
		finder: p[ side ],
		aim: aim ? { paintSrc: PAINT_SRC, others: opts.others, textOthers: opts.textOthers } : null,
		read: () => page.evaluate( hoverStyles, [ p[ side ], props( p ), RESOLVE, PAINT_SRC, { ...opts, icon: true } ] ),
		declare: ( how ) => ( 'rest' === how ? declaredAtRest( cdp, snap[ p.name ], p[ side ], state, RESOLVE ) : declaredIn( cdp, snap[ p.name ], p[ side ], state, RESOLVE, true ) ),
	};
} );

// The element the declarations (snap.declared, snap.declaredIn) are read on is the pair's element; its path in the rows'
// path space (ref-trace.mjs: the live trace's `path`) is snap.declaredPath, so G2 (computed-route
// lib/draft-identity.mjs::declaredRead) answers only a row on that element. A side with no trace (the draft) has none
// until stampDeclaredPath gives it the live pair element's path, the element it is paired with.
export const declaredAt = ( snapOf ) => ( 'string' === typeof snapOf?.trace?.path ? snapOf.trace.path : null );
export function stampDeclaredPath( d, l ) {
	const at = declaredAt( l );
	for ( const s of [ d, l ] ) {
		if ( s && ! s.missing && ( s.declared || s.declaredIn ) && null == s.declaredPath && null !== at ) {
			s.declaredPath = at;
		}
	}
}

// The read options of one pair's reads (collect.mjs::collectPair, ::hoverStyles): the state's other pairs bound the paint
// walk and the parts (`others`, named in the same order in `names`); those that read text properties (`propsOf`, the walk's property list for a pair; a group
// finder reads none) own their text (`textOthers`); paint properties are read where they paint. A generated
// pair's `liveAt` (the part each property's setting paints on) goes to its live read only: the draft has no such part.
// A part the draft does draw is in `draftAt` ({ property: finder }): its draft read takes the property there.
// Its `draftLayoutAt` (the draft wrapper whose layout the block draws itself) goes to its draft read only, as `layoutAt`.
export const readOpts = ( pairs, p, side, propsOf = ( q ) => q.props || DEFAULT_PROPS ) => {
	const others = pairs.filter( ( q ) => q !== p && q[ side ] );
	const readsText = ( q ) => ! q[ side ].group && propsOf( q ).some( ( x ) => TEXT_CARRIED.includes( x ) );
	return { others: others.map( ( q ) => q[ side ] ), names: others.map( ( q ) => q.name ), textOthers: others.filter( readsText ).map( ( q ) => q[ side ] ), paintPart: true, idleCentre: true, ...( 'live' === side && p.liveAt ? { liveAt: p.liveAt } : {} ), ...( 'draft' === side && p.draftLayoutAt ? { layoutAt: p.draftLayoutAt } : {} ), ...( 'draft' === side && p.draftAt ? { draftAt: p.draftAt } : {} ) };
};

// Where the live block did not print the part a property is read on (`offPart`), the live value is the root's, so the draft's is too
// (`rootStyles`, collect.mjs::collectPair): a part against a whole block is never compared.
export function samePlace( d, l ) {
	for ( const p of l?.offPart ?? [] ) {
		if ( d?.rootStyles && p in d.rootStyles ) {
			d.styles[ p ] = d.rootStyles[ p ];
		}
	}
}

// Scroll-in pairs: the animations started ~60ms after each is scrolled to, and its pose once settled
// (`scrollWait`, default 1500ms). The pre-scroll pose is read by the caller before anything scrolls.
export async function scrollInPass( page, scrollIns, side, snap, RESOLVE ) {
	for ( const p of scrollIns ) {
		await page.evaluate( () => window.scrollTo( { top: 0, behavior: 'instant' } ) );
		await page.evaluate( centreOf, [ p[ side ], RESOLVE ] );
		await settleAfter( page, 60 );
		snap[ p.name ].scroll.running = await page.evaluate( collectRunning, [ p[ side ], RESOLVE ] );
		await settleAfter( page, p.scrollWait ?? 1500 );
		snap[ p.name ].scroll.post = await page.evaluate( hoverStyles, [ p[ side ], SCROLL_PROPS, RESOLVE, PAINT_SRC ] );
	}
}

// Scrolls the page top to bottom a screen at a time, so every scroll reveal fires on both sides before
// a full-page shot (a draft that reveals by script otherwise shows blank sections), then returns to `y`.
export async function revealSweep( page, y ) {
	const [ vh, total ] = await page.evaluate( () => [ innerHeight, document.documentElement.scrollHeight ] );
	for ( let top = 0; top < total; top += Math.round( vh * 0.8 ) ) {
		await page.evaluate( ( t ) => window.scrollTo( { top: t, behavior: 'instant' } ), top );
		// A deliberate dwell between scroll steps, so the scroll entrances a step triggers start before the next step.
		await pageDwell( page, 250 );
	}
	await page.evaluate( ( t ) => window.scrollTo( { top: t, behavior: 'instant' } ), y );
	await settleAfter( page, 1200 );
}

// Hover end states of the `hover: true` pairs, under a real pointer aimed at the visible part of the element (collect.mjs::hoverPointOf). With a DevTools session (ref-traced walks) every
// other pair's hover end state is read too, with :hover forced on the elements a style rule reacts on (state-reach.mjs),
// from the element the read is of when that sits inside an element the page's own CSS gives a hover look
// (devtools.mjs::pointerTarget).
// A phone has no hover (Bean 2026-09-28), so phones skip it.
export async function hoverPass( page, pairs, side, snap, { state, h, RESOLVE, full, phone, cdp = null, propsFor } ) {
	// A phone marks every pair it measured as having no hover, so compare.mjs::timingIrrelevant can tell "no hover to read"
	// from "hover never read".
	if ( phone ) {
		pairs.filter( ( q ) => ! snap[ q.name ].missing ).forEach( ( q ) => ( snap[ q.name ].noHover = true ) );
	}
	const forced = cdp && ! phone ? pairs.filter( ( q ) => ! q.hover && ! snap[ q.name ].missing ) : [];
	const hovered = await readStates( cdp, page, RESOLVE, 'hover', stateRequests( page, forced, side, snap, 'hover', { cdp, RESOLVE, props: ( p ) => p.hoverProps || HOVER_PROPS, propsFor, all: pairs, aim: true } ) );
	forced.forEach( ( p, i ) => ( snap[ p.name ].hover = hovered[ i ] ) );
	for ( const p of pairs.filter( ( q ) => q.hover && ! phone ) ) {
		if ( snap[ p.name ].missing ) {
			continue;
		}
		if ( full ) {
			// Re-runs the state's action when an earlier hover closed what this pair lives in.
			const reach = state[ side ] ? async () => {
				h.log = [];
				await state[ side ]( h );
			} : null;
			snap[ p.name ].hoverChrome = await hoverChrome( page, p, side, RESOLVE, hoverPointOf, reach, p.hoverWait ?? 800, snap[ p.name ].box );
			if ( snap[ p.name ].hoverChrome.unreached ) {
				continue;
			}
		} else {
			const at = await page.evaluate( hoverPointOf, [ p[ side ], RESOLVE, PAINT_SRC, readOpts( pairs, p, side, propsFor ) ] );
			if ( ! at || at.unreached ) {
				// An element no pointer can reach is reported (compare.mjs::comparePair), never read as a hover that changed nothing.
				snap[ p.name ].hoverUnreached = true;
				continue;
			}
			await page.mouse.move( at.x, at.y );
			await settleAfter( page, p.hoverWait ?? 800 );
		}
		snap[ p.name ].hover = await page.evaluate( hoverStyles, [ p[ side ], p.hoverProps || HOVER_PROPS, RESOLVE, PAINT_SRC, { ...readOpts( pairs, p, side, propsFor ), icon: true } ] );
		// Under the real pointer the matched rules are the hovered ones.
		await declaredIn( cdp, snap[ p.name ], p[ side ], 'hover', RESOLVE, false );
		await page.mouse.move( 1, 1 );
		await settleAfter( page, 400 );
	}
}

// Keyboard focus rings of the `hover: true` pairs (and `focus: true` ones), at the same widths as hover:
// a phone has no Tab key. `focus: false` opts a pair out.
export async function focusPasses( page, pairs, side, snap, RESOLVE, phone ) {
	for ( const p of pairs.filter( ( q ) => ( q.focus ?? q.hover ) && ! phone ) ) {
		if ( ! snap[ p.name ].missing ) {
			snap[ p.name ].focus = await focusPass( page, p, side, RESOLVE );
		}
	}
}

// Pressed (:active) end states, read with :active forced on the elements a style rule reacts on (state-reach.mjs), after
// the transitions finish (GAP-CHECKLIST.md section 23). `all` (a ref-traced walk, which already holds a DevTools session)
// reads every pair that does not opt out with `active: false`; otherwise only pairs flagged `active: true`. A text run or a
// group measures no one element, so it has no pressed state. Unlike hover and focus, a phone is read: a touch presses.
export async function activePass( page, pairs, side, snap, RESOLVE, cdp, { all = false, propsFor } = {} ) {
	if ( ! cdp ) {
		return;
	}
	const read = pairs.filter( ( p ) => ( all ? false !== p.active : true === p.active ) && ! snap[ p.name ].missing && ! p[ side ]?.textRun && ! p[ side ]?.group );
	const pressed = await readStates( cdp, page, RESOLVE, 'active', stateRequests( page, read, side, snap, 'active', { cdp, RESOLVE, props: ( p ) => p.activeProps || ACTIVE_PROPS, propsFor, all: pairs } ) );
	read.forEach( ( p, i ) => ( snap[ p.name ].active = pressed[ i ] ) );
}

// Focus and press feedback of the automatic check's interactive elements (auto-collect.mjs's `interactives`, window.__crInter),
// the first INTERACTIVE_CAP (60) of a state: each is read at rest and with focus and focus-visible forced (not on a phone,
// which has no Tab key), then all with :active forced (state-reach.mjs), onto auto.interactives[i].rest / .focus / .active.
// Compared by auto-compare.mjs::compareInteractive.
export async function readInteractives( page, cdp, auto, RESOLVE, { phone = false } = {} ) {
	if ( ! cdp || ! auto?.interactives?.length ) {
		return;
	}
	const rest = [ ...new Set( [ ...FOCUS_PROPS, ...ACTIVE_PROPS ] ) ];
	const pressed = [];
	for ( const [ i, c ] of auto.interactives.slice( 0, INTERACTIVE_CAP ).entries() ) {
		const finder = { js: `() => window.__crInter[${ i }]` };
		const read = ( props ) => () => page.evaluate( hoverStyles, [ finder, props, RESOLVE, PAINT_SRC ] ).catch( () => null );
		c.rest = await read( rest )();
		if ( ! c.rest ) {
			continue;
		}
		if ( ! phone ) {
			c.focus = await forcedPseudo( cdp, page, finder, RESOLVE, [ 'focus', 'focus-visible' ], read( FOCUS_PROPS ) ).catch( () => null );
		}
		pressed.push( { c, request: { name: c.label || `control ${ i }`, finder, aim: null, read: read( ACTIVE_PROPS ), declare: async () => {}, lenient: true } } );
	}
	const active = await readStates( cdp, page, RESOLVE, 'active', pressed.map( ( x ) => x.request ) );
	pressed.forEach( ( { c }, i ) => ( c.active = active[ i ] ) );
}

// Line counts (GAP-CHECKLIST.md section 25) of the pairs flagged `lines: true` and any flagged `timeline: true`: the number of
// line boxes of each pair's text (paint.mjs::lineRows) at 30, 120, 250 and 450ms after the state's action (run from
// draft-live-walk.mjs's onAction beside the motion timeline). Returns { samples: [{ t, data: { name: count|null } }], spent }.
export const LINE_SAMPLES = [ 30, 120, 250, 450 ];
const countLines = ( [ finders, resolveSrc, paintSrc ] ) => {
	// eslint-disable-next-line no-new-func
	const resolve = new Function( `return (${ resolveSrc });` )();
	// eslint-disable-next-line no-new-func
	const { lineRows } = new Function( `${ paintSrc }; return { lineRows };` )();
	return Object.fromEntries( Object.entries( finders ).map( ( [ name, f ] ) => {
		const el = resolve( f );
		return [ name, el ? lineRows( el ) : null ];
	} ) );
};
const lineRoots = ( pairs ) => pairs.filter( ( p ) => ! p.draft?.group && ! p.live?.group && ( p.lines || p.timeline ) );
export async function sampleLines( page, pairs, side, RESOLVE ) {
	const roots = lineRoots( pairs );
	if ( ! roots.length ) {
		return { samples: [], spent: 0 };
	}
	const finders = Object.fromEntries( roots.map( ( p ) => [ p.name, p[ side ] ] ) );
	const samples = [];
	let last = 0;
	for ( const t of LINE_SAMPLES ) {
		// A deliberate dwell: the line is sampled at fixed times after the action, so the time itself is the measurement.
		await page.waitForTimeout( t - last );
		last = t;
		// A tap that navigates destroys the page mid-sample: the sample reads as nothing there.
		const data = await page.evaluate( countLines, [ finders, RESOLVE, PAINT_SRC ] ).catch( () => Object.fromEntries( roots.map( ( p ) => [ p.name, null ] ) ) );
		samples.push( { t, data } );
	}
	return { samples, spent: last };
}

// Each flagged pair's settled count, then the snapshot's `lines`: { at: { <ms>: count }, settled: count }.
export async function settledLines( page, pairs, side, RESOLVE, snap, samples ) {
	const roots = lineRoots( pairs ).filter( ( p ) => snap[ p.name ] && ! snap[ p.name ].missing );
	if ( ! roots.length ) {
		return;
	}
	const finders = Object.fromEntries( roots.map( ( p ) => [ p.name, p[ side ] ] ) );
	const settled = await page.evaluate( countLines, [ finders, RESOLVE, PAINT_SRC ] ).catch( () => ( {} ) );
	for ( const p of roots ) {
		snap[ p.name ].lines = { at: Object.fromEntries( ( samples || [] ).map( ( s ) => [ s.t, s.data?.[ p.name ] ?? null ] ) ), settled: settled[ p.name ] ?? null };
	}
}
