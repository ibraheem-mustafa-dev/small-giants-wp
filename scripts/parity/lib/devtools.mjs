// What DevTools reads, through the Chrome DevTools Protocol, for draft-live-walk.mjs (Spec 48 A-1,
// GAP-CHECKLIST.md section 19): the page read once its animations finish, every pair's hover
// end state by forcing :hover (no pointer, no hand-picked pairs), and the values the matched CSS rules declare beside
// the computed ones (a declared 168px or 50% width where computed style gives only the used pixels).

import { resolveVars, resolvedOrRaw, hasVar } from './css-vars.mjs';
import { fireScrollReveals } from '../../computed-route/lib/scroll-reveals.mjs';
import { HOVER_SRC } from './hover-subjects.mjs';

// The sizes whose computed value is a used size: their declared values are read from the matched rules.
export const DECLARED_PROPS = [ 'width', 'max-width', 'min-width', 'height', 'min-height', 'max-height', 'left', 'top' ];
// The declarations a walk reads of each pair at rest: the used sizes, and the margins, whose computed pixels hide a declared `auto`
// (computed-route/lib/solve-rows.mjs::autoMarginWidths keeps such a margin from being written in pixels).
export const WALK_DECLARED = [ ...DECLARED_PROPS, 'margin-top', 'margin-right', 'margin-bottom', 'margin-left' ];

// Node side: a CDP session on a page with the DOM and CSS domains on (CSS.forcePseudoState and
// CSS.getMatchedStylesForNode need both).
export async function openDevtools( page ) {
	const cdp = await page.context().newCDPSession( page );
	await cdp.send( 'DOM.enable' );
	await cdp.send( 'CSS.enable' );
	return cdp;
}

// In-page: the animations and transitions still to finish under `root` (the document when null). Only finite ones on
// the document timeline count: an infinite loop never finishes and a scroll-driven one waits for a scroll.
export function unfinishedAnimations( rootSelector ) {
	const root = rootSelector ? document.querySelector( rootSelector ) : null;
	const list = root ? root.getAnimations( { subtree: true } ) : document.getAnimations();
	return list.filter( ( a ) => ( 'running' === a.playState || a.pending ) && a.timeline === document.timeline && Number.isFinite( a.effect?.getComputedTiming?.().endTime ) ).length;
}

// In-page: takes every running CSS transition to its end and resolves, two frames later, how many it ended: a transition's
// end is the state's own look, so the end is read without playing it. CSS and script animations are left to play: a script may act
// when one ends (a carousel's progress bar moves the slide).
export function endTransitions() {
	const list = document.getAnimations().filter( ( a ) => a instanceof CSSTransition && 'finished' !== a.playState );
	list.forEach( ( a ) => a.finish() );
	return list.length ? new Promise( ( done ) => requestAnimationFrame( () => requestAnimationFrame( () => done( list.length ) ) ) ) : 0;
}

// In-page: resolves once the page has drawn two frames and run the tasks they queued. An IntersectionObserver's callback and an
// animation's events are delivered by a drawn frame, which a busy machine can draw long after a timer has run.
export function framesDrawn() {
	return new Promise( ( done ) => requestAnimationFrame( () => requestAnimationFrame( () => setTimeout( done, 0 ) ) ) );
}

// The most a wait for drawn frames takes: only a page whose frames do not run reaches it.
const FRAMES_MS = 10000;

export async function drawnFrames( page ) {
	let timer;
	const guard = new Promise( ( resolve ) => ( timer = setTimeout( resolve, FRAMES_MS ) ) );
	await Promise.race( [ page.evaluate( framesDrawn ).catch( () => {} ), guard ] );
	clearTimeout( timer );
}

// The ceiling for one Playwright action (click, check, hover, innerText) that waits for its element to be visible, stable and
// enabled. The action returns the moment the element is ready; a busy machine can make that take seconds, so the ceiling is generous
// and only a page that never shows the element reaches it.
export const ACTION_MS = 20000;

// Waits `ms` on the page's own timer queue, not the caller's clock: a timer the page set a moment before (a script adding its
// hover class after 100 ms) is due before this one, however long a busy machine makes the page take to run either. It then waits
// for drawn frames (drawnFrames), so what a frame delivers has arrived too; `frames` false leaves them out, and a zero dwell is
// no wait at all. A page whose timers do not run (a virtual clock
// installed, a page that is closing) is waited on by the caller's clock instead, after `2 * ms + 1500` ms, so this never waits
// for ever.
export async function pageDwell( page, ms, { frames = ms > 0 } = {} ) {
	let ran = true;
	if ( ms > 0 ) {
		let timer;
		const guard = new Promise( ( resolve ) => ( timer = setTimeout( () => resolve( false ), ( 2 * ms ) + 1500 ) ) );
		const own = page.evaluate( ( t ) => new Promise( ( done ) => setTimeout( done, t ) ), ms ).catch( () => page.waitForTimeout( ms ).catch( () => {} ) );
		ran = await Promise.race( [ own.then( () => true ), guard ] );
		clearTimeout( timer );
	}
	if ( ran && frames ) {
		await drawnFrames( page );
	}
}

// In-page: the finite document-timeline animations and transitions still running that end within `withinMs` from now. One that
// ends later is decorative (a slow background drift), not the reaction to what the caller just did, and is not waited for.
export function motionLeft( withinMs ) {
	return document.getAnimations().filter( ( a ) => {
		if ( ! ( 'running' === a.playState || a.pending ) || a.timeline !== document.timeline ) {
			return false;
		}
		const t = a.effect?.getComputedTiming?.();
		return !! t && Number.isFinite( t.endTime ) && ( t.endTime - ( a.currentTime ?? 0 ) ) / ( a.playbackRate || 1 ) <= withinMs;
	} ).length;
}

// What to call after an action (a hover, a click, a resize, a scroll, a page load) before reading what it changed. Waits `floorMs` on the
// page's own clock (pageDwell: scripts that react late, which nothing in the page announces; set it above the longest such delay), then
// until no animation or transition the action set off is still running, up to `cap` ms (the ceiling, wide enough that only a hang
// reaches it). Ends none of them. Returns { settled, waited }: settled is false when the ceiling was reached.
export async function settleAfter( page, floorMs, { cap = 5000 } = {} ) {
	const start = Date.now();
	await pageDwell( page, floorMs );
	let timer;
	const guard = new Promise( ( resolve ) => ( timer = setTimeout( () => resolve( false ), cap + 1500 ) ) );
	const quiet = page.evaluate( ( [ src, within, ceiling ] ) => new Promise( ( done ) => {
		const left = new Function( `return (${ src });` )();
		const end = Date.now() + ceiling;
		const look = () => {
			const n = left( within );
			if ( ! n || Date.now() >= end ) {
				done( ! n );
				return;
			}
			setTimeout( look, 50 );
		};
		look();
	} ), [ motionLeft.toString(), cap, cap ] ).catch( () => true );
	const settled = await Promise.race( [ quiet, guard ] );
	clearTimeout( timer );
	return { settled, waited: Date.now() - start };
}

// In-page: resolves true once the page has not changed for `quiet` ms (no element, attribute or text change, no new network resource, no
// picture still loading), or false after `ceiling` ms. A page that never stops changing (a marquee a script moves) takes the whole ceiling.
export function quietInPage( [ quiet, ceiling ] ) {
	return new Promise( ( done ) => {
		const end = performance.now() + ceiling;
		let last = performance.now();
		let loaded = performance.getEntriesByType( 'resource' ).length;
		const watch = new MutationObserver( () => ( last = performance.now() ) );
		watch.observe( document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true } );
		const look = () => {
			const now = performance.now();
			const count = performance.getEntriesByType( 'resource' ).length;
			if ( count !== loaded || [ ...document.images ].some( ( i ) => ! i.complete && 'lazy' !== i.loading ) ) {
				loaded = count;
				last = now;
			}
			if ( now - last >= quiet || now >= end ) {
				watch.disconnect();
				done( now < end );
				return;
			}
			setTimeout( look, 50 );
		};
		setTimeout( look, 50 );
	} );
}

// The quiet window a read waits for after an action.
export const QUIET_MS = 350;

// What to call instead of a fixed wait of `ceiling` ms: returns as soon as the page has been quiet for `quiet` ms and no finite animation
// the action set off is still running, never waiting longer than the fixed wait it replaces plus that motion (settleAfter).
export async function quietAfter( page, ceiling, { quiet = QUIET_MS } = {} ) {
	let timer;
	const guard = new Promise( ( resolve ) => ( timer = setTimeout( resolve, ( 2 * ceiling ) + 1500 ) ) );
	// What the action's scroll or state change delivers by a drawn frame is in before the page is watched for quiet.
	await drawnFrames( page );
	await Promise.race( [ page.evaluate( quietInPage, [ Math.min( quiet, ceiling ), ceiling ] ).catch( () => pageDwell( page, ceiling ) ), guard ] );
	clearTimeout( timer );
	return settleAfter( page, 0 );
}

// Waits `floor` ms (scripts that start an animation late), then takes every CSS transition to its end (endTransitions),
// those an ended one sets off included, and waits until no finite animation is left, up to `cap` ms: a read sees the page's
// end state without a transition being played out. Returns { settled, waited, pending }.
export async function settleAnimations( page, { floor = 300, cap = 6000, step = 50, frames } = {} ) {
	const start = Date.now();
	await pageDwell( page, floor, { frames } );
	for ( ;; ) {
		if ( await page.evaluate( endTransitions ).catch( () => 0 ) && Date.now() - start < cap ) {
			continue;
		}
		const pending = await page.evaluate( unfinishedAnimations, null ).catch( () => 0 );
		const waited = Date.now() - start;
		if ( ! pending || waited >= cap ) {
			return { settled: ! pending, waited, pending };
		}
		// A poll interval: the loop's own condition (no finite animation left) is read every `step` ms, up to `cap`.
		await page.waitForTimeout( step );
	}
}

// Waits `floor` ms, then until no finite animation is left, up to `cap` ms, ending none: for a read that samples motion
// while it plays (lib/fill-entrance.mjs's probe, which an ended transition would show as a jump). Every read of an end state
// uses settleAnimations. Returns { settled, waited, pending }.
export async function waitForMotion( page, { floor = 300, cap = 6000, step = 50 } = {} ) {
	const start = Date.now();
	await pageDwell( page, floor );
	for ( ;; ) {
		const pending = await page.evaluate( unfinishedAnimations, null ).catch( () => 0 );
		const waited = Date.now() - start;
		if ( ! pending || waited >= cap ) {
			return { settled: ! pending, waited, pending };
		}
		await page.waitForTimeout( step );
	}
}

// In-page: the entrances still holding their un-played start pose. An armed entrance is a finite document-timeline
// animation that is paused (created by animation-observer.js and played once its element nears the viewport), so
// unfinishedAnimations never counts it and an element read now sits at its start frame. This is the one list builder:
// with no argument it returns one descriptor per armed element, { index, tag, id, cls, animation, top } with `top` the
// page-relative offset; given a number it scrolls the element at that index of the same list to the middle of the
// viewport and returns true (false when the list has no such element).
export function armedEntrances( scrollIndex = null ) {
	const elements = [];
	const animations = [];
	const add = ( el, animation ) => {
		elements.push( el );
		animations.push( animation );
	};
	for ( const a of document.getAnimations() ) {
		const el = a.effect?.target;
		if ( 'paused' !== a.playState || a.timeline !== document.timeline || ! el || elements.includes( el ) || ! Number.isFinite( a.effect.getComputedTiming().endTime ) ) {
			continue;
		}
		add( el, el.getAttribute( 'data-sgs-animation' ) || '' );
	}
	// A CSS scroll reveal (Spec 38A) is armed until the reveal module sets data-sgs-in; a load entrance never waits for it.
	for ( const el of document.querySelectorAll( '[data-sgs-me~="scroll"]:not([data-sgs-in])' ) ) {
		if ( ! elements.includes( el ) ) {
			add( el, el.getAttribute( 'data-sgs-me' ) || '' );
		}
	}
	if ( null !== scrollIndex ) {
		const el = elements[ scrollIndex ];
		if ( ! el ) {
			return false;
		}
		const r = el.getBoundingClientRect();
		window.scrollTo( { top: Math.max( 0, r.top + window.scrollY - window.innerHeight / 2 + r.height / 2 ), behavior: 'instant' } );
		return true;
	}
	return elements.map( ( el, index ) => ( {
		index,
		tag: el.localName,
		id: el.id || '',
		cls: String( el.getAttribute( 'class' ) || '' ),
		animation: animations[ index ],
		top: Math.round( el.getBoundingClientRect().top + window.scrollY ),
	} ) );
}

// Scrolls the `index`th armed element (as armedEntrances lists them) to the middle of the viewport. Returns false when it is gone.
export const scrollArmedIntoView = ( page, index ) => page.evaluate( armedEntrances, index );

// Scrolls every armed entrance into view so its trigger fires, lets the animations settle, then puts the scroll back.
// Returns { armed, played, unfired } where `unfired` lists the descriptors of entrances still paused after their own
// scroll and a settle: each is a `reveal-unfired` finding (a reveal that never plays), never a settled element.
export async function triggerArmed( page, { floor = 250, cap = 6000 } = {} ) {
	const armed = await page.evaluate( armedEntrances );
	if ( ! armed.length ) {
		return { armed: 0, played: 0, unfired: [] };
	}
	const y = await page.evaluate( () => window.scrollY );
	const keyOf = ( d ) => `${ d.tag }|${ d.id }|${ d.cls }|${ d.animation }|${ d.top }`;
	const unfired = [];
	for ( const d of armed ) {
		const target = ( await page.evaluate( armedEntrances ) ).find( ( s ) => keyOf( s ) === keyOf( d ) );
		if ( ! target ) {
			continue;
		}
		await scrollArmedIntoView( page, target.index );
		await settleAnimations( page, { floor, cap } );
		if ( ( await page.evaluate( armedEntrances ) ).some( ( s ) => keyOf( s ) === keyOf( d ) ) ) {
			unfired.push( d );
		}
	}
	await page.evaluate( ( t ) => window.scrollTo( { top: t, behavior: 'instant' } ), y );
	// A deliberate dwell after the scroll: the entrances it set off start before the caller counts the armed ones left.
	await pageDwell( page, 60 );
	return { armed: armed.length, played: armed.length - unfired.length, unfired };
}

// The one settle every read of a live page goes through (the walker's rest reads, which Solve spawns, and the trial's page): the
// armed entrances the page names (triggerArmed) are played, then the whole page is scrolled through (the computed route's
// scroll-reveals.mjs) so a reveal no marker names, a script's observer holding a section at opacity 0, has run too, the animations
// end, and the page goes back to the scroll it was at. Returns triggerArmed's result.
export async function settleReveals( page ) {
	const armed = await triggerArmed( page );
	const y = await page.evaluate( () => window.scrollY );
	await fireScrollReveals( page );
	await page.evaluate( ( t ) => window.scrollTo( { top: t, behavior: 'instant' } ), y );
	await settleAnimations( page, { floor: 60 } );
	return armed;
}

// The DOM nodeIds of a finder's element and its ancestors (nearest first), or null when it resolves to nothing. The
// remote objects it makes are released before it returns (one object group per call). DOM.getDocument renumbers every
// node, so a caller still holding nodeIds (a read inside forcedPseudo) passes keepDocument and the ids it holds stay valid.
const GROUP = 'sgs-walk';
async function nodeChain( cdp, finder, resolveSrc, ancestors, keepDocument = false ) {
	try {
		return await chainOf( cdp, finder, resolveSrc, ancestors, keepDocument );
	} finally {
		await cdp.send( 'Runtime.releaseObjectGroup', { objectGroup: GROUP } ).catch( () => {} );
	}
}

async function chainOf( cdp, finder, resolveSrc, ancestors, keepDocument ) {
	const { result } = await cdp.send( 'Runtime.evaluate', { expression: `(${ resolveSrc })(${ JSON.stringify( finder ) })`, objectGroup: GROUP } );
	if ( ! result?.objectId ) {
		return null;
	}
	if ( ! keepDocument ) {
		await cdp.send( 'DOM.getDocument', { depth: 0 } );
	}
	const ids = [];
	for ( let objectId = result.objectId; objectId; ) {
		ids.push( ( await cdp.send( 'DOM.requestNode', { objectId } ) ).nodeId );
		if ( ! ancestors ) {
			break;
		}
		const up = await cdp.send( 'Runtime.callFunctionOn', { objectId, objectGroup: GROUP, functionDeclaration: 'function () { return this.parentElement; }' } );
		objectId = up.result?.objectId || null;
	}
	return ids;
}

// A pointer over an element, or a press on it, hovers or presses every element under the pointer, its descendants at that
// point too (`.link:hover .shape` inside an icon block whose root is the pair). The finder of the deepest element at the
// visible centre of the finder's element that lies inside it (the element itself when nothing inside it is there), so
// the forced chain runs from there up through the element and its ancestors. Visually hidden, pointer-transparent and
// svg-internal elements are passed over the way a pointer passes over them.
// `aim` ({ paintSrc, others, textOthers }, the walker's read options, state-passes.mjs::readOpts) moves the pointer onto the
// element the read is of: when the text carrier or the painting element hoverStyles reads sits inside an element the page's own
// CSS gives a hover look (hover-subjects.mjs) that is not the pair's element itself, the pointer goes there, as
// collect.mjs::hoverPointOf aims the real pointer. The pair's centre otherwise lands between a row of date circles, and the
// circle's own hover rule never applies to the read.
export function pointerTarget( finder, resolveSrc, aim = null ) {
	return { js: `() => {
		const resolve = (${ resolveSrc });
		const el = resolve(${ JSON.stringify( finder ) });
		if ( ! el ) {
			return null;
		}
		${ aim ? `const ownedOf = ( list ) => new Set( ( list || [] ).map( ( f ) => resolve( f ) || ( 'string' === typeof f ? document.querySelector( f ) : null ) ).filter( ( o ) => o && o !== el ) );
		const { textCarrier, paintElement } = new Function( ${ JSON.stringify( `${ aim.paintSrc }; return { textCarrier, paintElement };` ) } )();
		const subjects = new Function( ${ JSON.stringify( `${ HOVER_SRC }; return hoverSubjectSelectors;` ) } )()().joined;
		if ( subjects ) {
			const owned = ownedOf( ${ JSON.stringify( aim.others || [] ) } );
			const read = [ textCarrier( el, ${ aim.textOthers ? `ownedOf( ${ JSON.stringify( aim.textOthers ) } )` : 'owned' } ), paintElement( el, owned ) ];
			for ( const start of read.filter( ( x ) => x && x !== el && el.contains( x ) ) ) {
				for ( let a = start; a && a !== el; a = a.parentElement ) {
					if ( a.matches( subjects ) ) {
						const svg = start.closest ? start.closest( 'svg' ) : null;
						return svg && el.contains( svg ) && svg !== el ? svg : start;
					}
				}
			}
		}` : '' }
		const r = el.getBoundingClientRect();
		const x = Math.min( Math.max( r.left + r.width / 2, 0 ), innerWidth - 1 );
		const y = Math.min( Math.max( r.top + r.height / 2, 0 ), innerHeight - 1 );
		let hit = document.elementsFromPoint( x, y ).find( ( e ) => el.contains( e ) ) || el;
		const svg = hit.closest ? hit.closest( 'svg' ) : null;
		return svg && el.contains( svg ) && svg !== el ? svg : hit;
	}` };
}

// What an ancestor of the forced element matches while the element is in a state: a pointer over or a press on an
// element hovers or presses the whole chain (so `.card:hover .title` and `.card:active .title` rules apply); focus on an
// element makes each ancestor :focus-within, never :focus.
const ANCESTOR_STATE = { hover: 'hover', active: 'active', focus: 'focus-within', 'focus-visible': 'focus-within' };

// One pair's end state with `states` (any of hover, active, focus, focus-visible) forced on its element through the
// DevTools protocol, and the matching state on every ancestor, with its transitions at their end; the force is cleared after.
// read( ) reads the styles in the page (collect.mjs::hoverStyles). Returns its result, or null for a missing element.
export async function forcedPseudo( cdp, page, finder, resolveSrc, states, read, aim = null ) {
	const pointer = states.some( ( s ) => 'hover' === s || 'active' === s );
	const ids = await nodeChain( cdp, pointer ? pointerTarget( finder, resolveSrc, aim ) : finder, resolveSrc, true );
	if ( ! ids ) {
		return null;
	}
	const up = [ ...new Set( states.map( ( s ) => ANCESTOR_STATE[ s ] ).filter( Boolean ) ) ];
	const force = ( own, above ) => Promise.all( ids.map( ( nodeId, i ) => cdp.send( 'CSS.forcePseudoState', { nodeId, forcedPseudoClasses: 0 === i ? own : above } ) ) );
	await force( states, up );
	try {
		// A forced state is style alone: no script hears of it and no frame delivers anything, so no frame is waited for.
		await settleAnimations( page, { floor: 30, cap: 3000, frames: false } );
		return await read();
	} finally {
		await force( [], [] );
		await settleAnimations( page, { floor: 0, cap: 3000 } );
	}
}

// The hover end state of one pair: forcedPseudo with :hover (read( ) is collect.mjs::hoverStyles).
export const forcedHover = ( cdp, page, finder, resolveSrc, read, aim = null ) => forcedPseudo( cdp, page, finder, resolveSrc, [ 'hover' ], read, aim );

// Node side: the declared value of `prop` from CSS.getMatchedStylesForNode's answer, as the cascade picks it: the
// matched author rules in ascending precedence then the inline style, the last declaration winning, an !important
// one over any normal one. User-agent rules are ignored (they declare no design). Null when nothing declares it.
export function cascadeWinner( matched, prop ) {
	// A presentation attribute (an svg's width="18") is an author declaration below every rule; SVG reads a unitless
	// length as px.
	const attrs = ( matched.attributesStyle?.cssProperties || [] ).map( ( p ) => ( /^\d*\.?\d+$/.test( String( p.value ).trim() ) && /width|height|^(x|y|r|rx|ry|cx|cy)$/.test( p.name ) ? { ...p, value: `${ String( p.value ).trim() }px` } : p ) );
	// Each declaration with where it sits: matched rules arrive in normal cascade order (earlier layers, later layers,
	// unlayered; specificity within each), so a normal declaration's winner is the last one.
	const sources = [
		{ style: { cssProperties: attrs }, layer: null, inline: false },
		...( matched.matchedCSSRules || [] ).filter( ( m ) => 'user-agent' !== m.rule?.origin ).map( ( m ) => ( { style: m.rule.style, layer: ( m.rule.layers || [] ).map( ( l ) => l.text ).join( '.' ) || null, inline: false } ) ),
		...( matched.inlineStyle ? [ { style: matched.inlineStyle, layer: null, inline: true } ] : [] ),
	];
	const decls = sources.flatMap( ( s ) => ( s.style?.cssProperties || [] ).filter( ( p ) => p.name === prop && ! p.disabled && false !== p.parsedOk && '' !== String( p.value ).trim() ).map( ( p ) => ( { p, layer: s.layer, inline: s.inline } ) ) );
	const important = decls.filter( ( d ) => d.p.important );
	let win = decls.at( -1 );
	if ( important.length ) {
		// Important declarations reverse the layer order (CSS Cascade 5): inline wins, then the earliest layer (the
		// first layered one in cascade order), then unlayered; within one of those the last declaration wins.
		const inline = important.filter( ( d ) => d.inline );
		const firstLayer = important.find( ( d ) => d.layer )?.layer;
		const pool = inline.length ? inline : ( firstLayer ? important.filter( ( d ) => d.layer === firstLayer ) : important );
		win = pool.at( -1 );
	}
	return win ? String( win.p.value ).replace( /\s*!important\s*$/, '' ).trim() : null;
}

// Every longhand an author declaration names on the element (presentation attributes, author rules, inline style). A
// shorthand is left out (Chrome lists its longhands beside it, an implied one with the value `initial`), and so are
// custom properties: they paint nothing themselves and reach the properties that use them.
export function declaredNames( matched ) {
	const styles = [ matched.attributesStyle, ...( matched.matchedCSSRules || [] ).filter( ( m ) => 'user-agent' !== m.rule?.origin ).map( ( m ) => m.rule.style ), matched.inlineStyle ];
	const names = styles.flatMap( ( s ) => ( s?.cssProperties || [] ).filter( ( p ) => ! p.disabled && false !== p.parsedOk && '' !== String( p.value ).trim() && ! p.longhandProperties ).map( ( p ) => p.name ) );
	return [ ...new Set( names ) ].filter( ( n ) => ! n.startsWith( '--' ) ).sort();
}

// The declared values of `props` on a finder's element: { prop: value } for each prop some rule declares; `props`
// null reads every property an author declaration names (declaredNames). keepDocument: read without renumbering the
// document's nodes (inside forcedPseudo's read, whose forced nodes must stay addressable).
// tokens: read a declaration written with the page's tokens (`color: var(--ink)`, `border: var(--line)`) as its value
// (withTokens); a draft read passes it, a read of a built page keeps the declarations as written. written: an object that
// receives, for each prop read as a token's value, the declaration as the author wrote it (`var(--ink)`), for the token
// reference writer (computed-route/lib/fill-token-ref.mjs).
export async function declaredValues( cdp, finder, resolveSrc, props = DECLARED_PROPS, { keepDocument = false, tokens = false, written = null } = {} ) {
	const ids = await nodeChain( cdp, finder, resolveSrc, false, keepDocument );
	if ( ! ids ) {
		return null;
	}
	const raw = await cdp.send( 'CSS.getMatchedStylesForNode', { nodeId: ids[ 0 ] } );
	const matched = tokens ? await withTokens( cdp, ids[ 0 ], raw ) : raw;
	const out = Object.fromEntries( ( props ?? declaredNames( matched ) ).map( ( p ) => [ p, cascadeWinner( matched, p ) ] ).filter( ( [ , v ] ) => null !== v ) );
	if ( written && matched !== raw ) {
		// The same cascade over the declarations as written (a longhand of a shorthand written as one token takes that token).
		const asWritten = structuredClone( matched );
		[ asWritten.attributesStyle, ...( asWritten.matchedCSSRules || [] ).map( ( r ) => r.rule?.style ), asWritten.inlineStyle ].filter( Boolean ).forEach( ( s ) => ( s.cssProperties || [] ).forEach( ( p ) => ( p.value = p.asWritten ?? p.value ) ) );
		for ( const p of Object.keys( out ) ) {
			const as = cascadeWinner( asWritten, p );
			hasVar( as ) && ( written[ p ] = as );
		}
	}
	return out;
}

// In-page: each [ shorthand, value ] expanded to its longhands by the browser's own parser: [ { longhand: value } ].
function expandShorthands( pairs ) {
	const probe = document.createElement( 'div' ).style;
	return pairs.map( ( [ name, value ] ) => {
		probe.cssText = '';
		probe.setProperty( name, value );
		return Object.fromEntries( [ ...probe ].map( ( n ) => [ n, probe.getPropertyValue( n ) ] ) );
	} );
}

// A CSS.getMatchedStylesForNode answer with every declaration written with a token (`var()`) read as its value, from
// the custom properties the browser computed for the node (the draft's own token files and :root rules, as they reach
// it) through the shared reader (css-vars.mjs::resolveVars). A shorthand written with a var() reaches CDP as longhands
// with empty values; those take the longhands of the resolved shorthand. A var() with no value and no fallback stays
// as written. An answer with no var() is returned as it is.
export async function withTokens( cdp, nodeId, matched ) {
	const styles = ( m ) => [ m.attributesStyle, ...( m.matchedCSSRules || [] ).map( ( r ) => r.rule?.style ), m.inlineStyle ].filter( Boolean );
	if ( ! styles( matched ).some( ( s ) => ( s.cssProperties || [] ).some( ( p ) => hasVar( p.value ) ) ) ) {
		return matched;
	}
	const computed = await cdp.send( 'CSS.getComputedStyleForNode', { nodeId } );
	const vars = new Map( ( computed.computedStyle || [] ).filter( ( c ) => c.name.startsWith( '--' ) ).map( ( c ) => [ c.name, c.value ] ) );
	const lookup = ( name ) => vars.get( name );
	const copy = structuredClone( matched );
	const shorthands = [];
	for ( const s of styles( copy ) ) {
		for ( const e of ( s.shorthandEntries || [] ).filter( ( x ) => hasVar( x.value ) ) ) {
			const value = resolveVars( e.value, lookup );
			null !== value && shorthands.push( { s, name: e.name, value, written: e.value, single: /^var\([^()]*(\([^()]*\)[^()]*)*\)$/i.test( String( e.value ).trim() ) } );
		}
	}
	const expanded = shorthands.length ? ( await cdp.send( 'Runtime.evaluate', { expression: `(${ expandShorthands.toString() })(${ JSON.stringify( shorthands.map( ( x ) => [ x.name, x.value ] ) ) })`, returnByValue: true } ) ).result?.value || [] : [];
	shorthands.forEach( ( x, i ) => {
		for ( const [ name, value ] of Object.entries( expanded[ i ] || {} ) ) {
			x.s.cssProperties.filter( ( p ) => p.name === name && '' === String( p.value ).trim() ).forEach( ( p ) => Object.assign( p, { value }, x.single ? { asWritten: x.written } : {} ) );
		}
	} );
	for ( const s of styles( copy ) ) {
		for ( const p of ( s.cssProperties || [] ).filter( ( q ) => hasVar( q.value ) ) ) {
			Object.assign( p, { asWritten: p.value, value: resolvedOrRaw( p.value, lookup ) } );
		}
	}
	return copy;
}
