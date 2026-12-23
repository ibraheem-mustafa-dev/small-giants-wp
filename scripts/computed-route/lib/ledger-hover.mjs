// The clone difference ledger's hover rows (tools/clone-ledger.mjs). The page at rest is read by lib/ledger-page.mjs; here
// each paired element a node's hover settings paint is hovered with the real mouse (as the calibration does,
// calibration's trigger read: scrolled into view, moved to the middle of the viewport when a fixed or sticky box
// covers it, then hovered) on both sides, and its hover look is compared.
//   - Which elements: a target whose block's slot map records a hover setting (`state: hover`) painting the target's own
//     part, or a ::before / ::after layer of it; the properties read are those settings' properties (longhands).
//   - Hovered only where either side has a :hover rule reaching the element (a rule whose selector, :hover removed, matches
//     it), so an element nothing changes on is not hovered.
//   - A row (`state: hover`) where the two hover looks differ and at least one side changes from its rest look (a difference
//     already there at rest is the rest row's).
// Page views only: the mouse moves, nothing is clicked, typed or written.
import { covered } from './ledger-paint.mjs';
import { paintedProps } from './css-families.mjs';
import { quietAfter, settleAfter } from '../../parity/lib/devtools.mjs';
import { FOCUS_PROPS, ACTIVE_PROPS } from '../../parity/lib/collect.mjs';

// The element states the ledger puts an element in (the vocabulary's pointer-keyboard and press families, lib/state-vocab.mjs):
// the rule selectors that reach each, and how the page is put in it. hover: the real mouse over the element; focus: keyboard
// modality then focus (so :focus-visible matches); active: the mouse button held down on it (released elsewhere, so no click), the pointer still over it,
// so an element with no :active rule holds its hover look and a rule of either state reaches it.
export const ELEMENT_STATES = Object.freeze( {
	hover: { selectors: [ ':hover' ], props: null },
	focus: { selectors: [ ':focus-visible', ':focus-within', ':focus' ], props: FOCUS_PROPS },
	active: { selectors: [ ':active', ':hover' ], props: ACTIVE_PROPS },
} );

// What the keyboard can put focus on: the controls a Tab walk stops at. A paired element that is not one of these (a wrapper around the control, a
// block whose control is inside it) is focused through the first drawn one inside it, and its focus look is read on that control, where the ring is
// drawn, on both sides alike.
export const FOCUSABLE = 'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex^="-"]), [contenteditable=""], [contenteditable="true"]';

const PSEUDO = /(::(?:before|after))$/;

// Map target position n -> { props: [ property ], pseudo: { '::after': [ property ] } } for the targets a node's hover
// settings paint. targets: lib/ledger-pairs.mjs::ledgerTargets; slotMapOf: block -> its cache/<block>.json or null.
export function hoverPlan( targets, slotMapOf ) {
	const plan = new Map();
	targets.forEach( ( t, n ) => {
		if ( ! t.draftFinder ) {
			return;
		}
		const settings = slotMapOf( t.block )?.settings || {};
		const props = new Set();
		const pseudo = {};
		for ( const rec of Object.values( settings ) ) {
			if ( 'hover' !== rec?.state ) {
				continue;
			}
			const list = [ ...covered( paintedProps( rec ).join( ',' ) ) ];
			for ( const s of ( Array.isArray( rec.slots ) && rec.slots.length ? rec.slots : [ rec.slot ] ) ) {
				const m = String( s ).match( PSEUDO );
				const part = m ? String( s ).slice( 0, -m[ 1 ].length ) : String( s );
				if ( part !== ( t.slot || '' ) ) {
					continue;
				}
				for ( const p of longhandsOnly( list ) ) {
					if ( m ) {
						( pseudo[ m[ 1 ] ] ||= new Set() ).add( p );
					} else {
						props.add( p );
					}
				}
			}
		}
		if ( props.size || Object.keys( pseudo ).length ) {
			// A hover setting names the look it paints; a row that also indents or lifts itself by the box (padding, margin, translate) is read for that as well.
			plan.set( n, { props: [ ...props, ...HOVER_BOX_PROPS.filter( ( p ) => ! props.has( p ) ) ], pseudo: Object.fromEntries( Object.entries( pseudo ).map( ( [ k, v ] ) => [ k, [ ...v ] ] ) ) } );
		}
	} );
	return plan;
}

// The properties a hover commonly moves (colours, shadow, opacity and transform, and the box: a row that indents or lifts itself by padding, margin or translate): read on every paired element a :hover rule reaches when no setting of its block names a
// hover look (the slot maps hold none for most blocks, so the settings' plan alone leaves a card or a link's hover unread).
export const HOVER_BOX_PROPS = [ 'translate', 'scale', 'rotate', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left' ];
export const HOVER_PROPS = [ 'color', 'background-color', 'border-top-color', 'box-shadow', 'opacity', 'transform', 'text-decoration-line', ...HOVER_BOX_PROPS ];

// Map target position n -> { props, pseudo: {}, self: true } for each target with a draft element that `plan` (hoverPlan) leaves out;
// `self` hovers it only where a :hover rule's own selector reaches the element (a rule on an ancestor is that ancestor's target's), or an
// ancestor's rule sets what the element inherits, so the draft's words under a control are read as its hover leaves them.
export function defaultHoverPlan( targets, plan ) {
	const out = new Map();
	targets.forEach( ( t, n ) => {
		if ( t.draftFinder && ! plan.has( n ) ) {
			out.set( n, { props: HOVER_PROPS, pseudo: {}, self: true } );
		}
	} );
	return out;
}

// Map target position n -> { props, pseudo: {}, self: true } for the focus or active read of every target with a draft element
// (the properties the walker reads in that state, parity/lib/collect.mjs::FOCUS_PROPS and ACTIVE_PROPS); the read touches an element
// only where a rule of that state reaches it.
export function statePlan( targets, mode ) {
	const out = new Map();
	const props = ELEMENT_STATES[ mode ]?.props;
	if ( ! props ) {
		throw new Error( `statePlan: ${ mode } is not a focus or active read` );
	}
	targets.forEach( ( t, n ) => {
		t.draftFinder && out.set( n, { props, pseudo: {}, self: true } );
	} );
	return out;
}

// A shorthand's longhands stand for it (a computed shorthand reads as one string that hides which part moved).
function longhandsOnly( list ) {
	const all = new Set( list );
	return list.filter( ( p ) => ! [ ...covered( p ) ].some( ( x ) => x !== p && all.has( x ) ) );
}

// In-page: for each item ({ n, props, pseudo }) on the element stamped data-ledger-n~=n, its look now and whether a rule of the
// state (stateSelectors: :hover, or the focus or active selectors, ELEMENT_STATES) reaches it (the element or an ancestor matches a :hover selector with :hover removed). Returns { [n]: { found, look,
// ruled, shown } }.
export function hoverLookInPage( [ items, withRules, stateSelectors = [ ':hover' ], focusable = null ] ) {
	const hoverSels = [];
	// What a child takes from its parent: a rule on an ancestor that sets one changes the child's look too.
	const INHERITS = /^(?:--|color$|font|letter-spacing|line-height|text-transform|visibility|fill|stroke|-webkit-text-fill-color)/;
	if ( withRules ) {
		const walk = ( rules ) => {
			for ( const r of rules ) {
				if ( r.cssRules && ! r.selectorText ) {
					try {
						walk( r.cssRules );
					} catch {}
				}
				if ( r.selectorText && stateSelectors.some( ( q ) => r.selectorText.includes( q ) ) ) {
					r.selectorText.split( ',' ).filter( ( s ) => stateSelectors.some( ( q ) => s.includes( q ) ) ).forEach( ( s ) => hoverSels.push( [ stateSelectors.reduce( ( t, q ) => t.split( q ).join( '' ), s ).replace( /::?(before|after)\b/g, '' ).trim() || '*', s.trim(), [ ...( r.style ?? [] ) ].some( ( p ) => INHERITS.test( p ) ) ] ) );
				}
			}
		};
		for ( const sh of document.styleSheets ) {
			try {
				walk( sh.cssRules );
			} catch {}
		}
	}
	const out = {};
	// The layers that lie over most of the view (an open drawer or panel and its backdrop): under one, a control below the fold, whose own reach cannot be
	// asked where it stands, may be out of reach.
	const layers = ! withRules ? '' : [ ...document.querySelectorAll( 'body *' ) ].filter( ( e ) => {
		const c = getComputedStyle( e );
		if ( ( 'fixed' !== c.position && 'absolute' !== c.position ) || 'hidden' === c.visibility || 'none' === c.pointerEvents ) {
			return false;
		}
		const b = e.getBoundingClientRect();
		return Math.max( 0, Math.min( b.right, innerWidth ) - Math.max( b.left, 0 ) ) * Math.max( 0, Math.min( b.bottom, innerHeight ) - Math.max( b.top, 0 ) ) >= innerWidth * innerHeight / 2;
	} ).map( ( e ) => `${ e.tagName }.${ e.getAttribute( 'class' ) ?? '' }` ).join( '|' );
	for ( const it of items ) {
		const own = document.querySelector( `[data-ledger-n~="${ it.n }"]` );
		if ( ! own ) {
			out[ it.n ] = { found: false };
			continue;
		}
		// A focus read is of the control a Tab walk stops at: the element itself, else the first drawn one inside it; none inside, none to focus.
		const el = focusable ? ( own.matches( focusable ) ? own : [ ...own.querySelectorAll( focusable ) ].find( ( c ) => c.getClientRects().length > 0 ) ?? null ) : own;
		if ( ! el ) {
			const cs0 = getComputedStyle( own );
			out[ it.n ] = { found: true, look: Object.fromEntries( it.props.map( ( p ) => [ p, cs0.getPropertyValue( p ).trim() ] ) ), ruled: false, shown: own.getClientRects().length > 0 };
			continue;
		}
		const cs = getComputedStyle( el );
		const look = Object.fromEntries( it.props.map( ( p ) => [ p, cs.getPropertyValue( p ).trim() ] ) );
		for ( const [ ps, list ] of Object.entries( it.pseudo || {} ) ) {
			const pcs = getComputedStyle( el, ps );
			list.forEach( ( p ) => ( look[ `${ ps } ${ p }` ] = pcs.getPropertyValue( p ).trim() ) );
		}
		const reaching = withRules ? hoverSels.filter( ( [ s, , inherits ] ) => {
			try {
				return el.matches( s ) || ( ( ! it.self || inherits ) && !! el.closest( s ) );
			} catch {
				return false;
			}
		} ) : null;
		const shown = el.getClientRects().length > 0;
		// Playwright reaches no element of an empty box or a hidden one, whatever rectangles it has.
		const box = own.getBoundingClientRect();
		const blank = ! box.width || ! box.height || 'hidden' === getComputedStyle( own ).visibility;
		let seen = null;
		if ( withRules && shown ) {
			// What lies on top at the element's middle where it stands in the view, and whether that is the element.
			const b = el.getBoundingClientRect();
			const top = document.elementFromPoint( b.left + ( b.width / 2 ), b.top + ( b.height / 2 ) );
			seen = top ? el === top || el.contains( top ) : 'off';
		}
		// Two reads with one signature answer alike: the same rest look, the same state rules reaching the element, the same reach.
		const sig = withRules ? JSON.stringify( [ look, shown, seen, 'off' === seen ? layers : '', reaching.map( ( r ) => r[ 1 ] ) ] ) : undefined;
		out[ it.n ] = { found: true, look, ruled: withRules ? reaching.length > 0 : null, shown, blank, ...( sig ? { sig } : {} ) };
	}
	return out;
}

// How long a hover look that has not moved is given before it is read once more.
export const HOVER_RETRY_MS = 150;
// How long the browser may take to scroll to an element and move the mouse onto it before the hover is given up as failed. A
// hang guard: a browser starved by other builds took over the 1 to 1.5 s this used to allow, and the hover came back unread.
export const HOVER_ACTION_MS = 8000;
// How long an element no longer drawn is waited for. A panel the pointer held open closes when the pointer moves to the next item: what
// it took with it cannot be hovered, and waiting longer does not bring it back.
export const HOVER_GONE_MS = 750;
// How long the page is left still, and at most how long it is waited for, before a panel the pointer left is judged still open.
export const HOVER_LEFT_QUIET_MS = 500;
export const HOVER_LEFT_MS = 1500;

// In-page: the click and the drag a held button would end in are stopped before any handler of the page hears of them.
function swallowPresses() {
	for ( const type of [ 'click', 'dragstart' ] ) {
		window.addEventListener( type, ( e ) => {
			if ( window.__sgsPressed ) {
				e.preventDefault();
				e.stopImmediatePropagation();
			}
		}, true );
	}
}

// Reads each item at rest and under the mouse on an open page whose elements lib/ledger-page.mjs::readBatchInPage stamped.
// Returns { [n]: { rest, hover?, why? } } for every item found (`rest` and `hover` keyed by property, a pseudo layer's as
// '::after <property>'); `hover` only where a :hover rule reaches the element (else its hover look is its rest look), null
// when the hover failed.
// Transitions are switched off for the hover reads (after the rest look is read), so the look under the mouse is its end
// state at once.
// `cache` (a Map the caller keeps per side and width) spares the reads an earlier state of the page already made: an item whose signature
// (hoverLookInPage) is the one recorded takes the recorded answer. Only a read with `record` writes to it, so the answers do not depend on
// which of the later states is read first.
// `reopen` takes the state's own steps again and stamps the items again: a panel that closes when the pointer leaves it takes the items
// still to be read with it. Once one has, the pointer goes from item to item inside it, and the read leaves the panel open for the next.
export async function readHover( page, items, { mode = 'hover', cache = null, record = false, reopen = null } = {} ) {
	const sels = ELEMENT_STATES[ mode ]?.selectors;
	if ( ! sels ) {
		throw new Error( `readHover: ${ mode } is not an element state (hover, focus or active)` );
	}
	const focusable = 'focus' === mode ? FOCUSABLE : null;
	const rest = await page.evaluate( hoverLookInPage, [ items, true, sels, focusable ] );
	await page.addStyleTag( { content: '*, *::before, *::after { transition: none !important; }' } );
	// A button held down and let go elsewhere clicks what holds both places (a drawer that closes on a press outside its panel), and a link
	// dragged starts a drag: neither is let happen while the reader holds the button.
	'active' === mode && await page.evaluate( swallowPresses );
	const out = {};
	let reopened = false;
	let drawn = null;
	// An item whose panel closed under its read joins the end of the queue, once.
	const queue = [ ...items ];
	const again = new Set();
	for ( const it of queue ) {
		const r = rest[ it.n ];
		if ( ! r?.found ) {
			continue;
		}
		// An element that is not drawn (a closed panel's, a hidden width's) cannot be hovered: its rest look stands.
		if ( ! r.ruled || ! r.shown ) {
			out[ it.n ] = { rest: r.look };
			continue;
		}
		if ( r.blank ) {
			out[ it.n ] = { rest: r.look, hover: null, why: 'nothing of it is drawn for a pointer to reach' };
			continue;
		}
		const key = `${ mode } ${ it.n }`;
		const earlier = cache?.get( key );
		if ( earlier && earlier.sig === r.sig ) {
			out[ it.n ] = structuredClone( earlier.result );
			continue;
		}
		const loc = page.locator( `[data-ledger-n~="${ it.n }"]` ).first();
		try {
			if ( reopen && ! await loc.isVisible() ) {
				await reopen();
				reopened = true;
			}
			await loc.waitFor( { state: 'visible', timeout: HOVER_GONE_MS } );
			await loc.scrollIntoViewIfNeeded( { timeout: HOVER_ACTION_MS } );
			drawn ??= loc;
			// A focus read is of a control the visitor's Tab walk can reach: one that stays under something else once scrolled to the middle of the view (a header
			// behind an open drawer, whose focus trap keeps the walk inside the drawer) is not, so its read is given up with the cover named. A pointer read is of what
			// the pointer meets at the element's middle, covered or not: that is what the visitor's pointer does there.
			const cover = ! focusable ? null : await loc.evaluate( ( own, f ) => {
				const el = own.matches( f ) ? own : [ ...own.querySelectorAll( f ) ].find( ( c ) => c.getClientRects().length > 0 );
				if ( ! el ) {
					return null;
				}
				const topAt = () => {
					const b = el.getBoundingClientRect();
					return document.elementFromPoint( b.left + ( b.width / 2 ), b.top + ( b.height / 2 ) );
				};
				let top = topAt();
				if ( ! top || ! ( el === top || el.contains( top ) ) ) {
					el.scrollIntoView( { block: 'center', inline: 'center', behavior: 'instant' } );
					top = topAt();
				}
				return ! top || el === top || el.contains( top ) ? null : `${ top.tagName.toLowerCase() }${ 'string' === typeof top.className && top.className.trim() ? `.${ top.className.trim().split( /\\s+/ )[ 0 ] }` : '' }`;
			}, focusable );
			if ( cover ) {
				out[ it.n ] = { rest: r.look, hover: null, why: `covered by ${ cover }: the visitor cannot reach it in this state` };
				await page.mouse.move( 0, 0 );
				continue;
			}
			! focusable && await loc.evaluate( ( el ) => {
				const b = el.getBoundingClientRect();
				const top = document.elementFromPoint( b.left + ( b.width / 2 ), b.top + ( b.height / 2 ) );
				if ( ! top || ! ( el === top || el.contains( top ) ) ) {
					el.scrollIntoView( { block: 'center', inline: 'center', behavior: 'instant' } );
				}
			} );
			const before = ( await page.evaluate( hoverLookInPage, [ [ it ], false, undefined, focusable ] ) )[ it.n ];
			if ( 'focus' === mode ) {
				// A key press first, so the browser is in keyboard modality and the focus matches :focus-visible.
				await page.keyboard.press( 'Shift' );
				await loc.evaluate( ( own, f ) => ( own.matches( f ) ? own : [ ...own.querySelectorAll( f ) ].find( ( c ) => c.getClientRects().length > 0 ) )?.focus(), focusable );
			} else {
				await loc.hover( { force: true, timeout: HOVER_ACTION_MS } );
				if ( 'active' === mode ) {
					await page.evaluate( () => ( window.__sgsPressed = true ) );
					await page.mouse.down();
				}
			}
			await settleAfter( page, 40 );
			if ( reopen && ! again.has( it ) && ! await loc.isVisible() ) {
				throw new Error( 'the element left under the read' );
			}
			if ( 'focus' === mode ) {
				// A focus a trap or a script handed back (a modal's focus return, a control that moves focus on its own) is not a focus the visitor's Tab walk puts there.
				const held = await loc.evaluate( ( own, f ) => ( own.matches( f ) ? own : [ ...own.querySelectorAll( f ) ].find( ( c ) => c.getClientRects().length > 0 ) ) === document.activeElement, focusable );
				if ( ! held ) {
					await page.evaluate( () => document.activeElement?.blur?.() );
					out[ it.n ] = { rest: before?.look || r.look, hover: null, why: 'focus did not stay on the control (a focus trap or a script moved it)' };
					reopened || await page.mouse.move( 0, 0 );
					continue;
				}
			}
			let under = ( await page.evaluate( hoverLookInPage, [ [ it ], false, undefined, focusable ] ) )[ it.n ];
			// A look that has not moved under the mouse may be a page still reacting (a script adding its hover class a moment late): look once more.
			if ( JSON.stringify( under?.look ) === JSON.stringify( before?.look ) ) {
				await settleAfter( page, HOVER_RETRY_MS );
				under = ( await page.evaluate( hoverLookInPage, [ [ it ], false, undefined, focusable ] ) )[ it.n ];
			}
			// A panel still closing from an earlier leave can take the element between the check above and the look.
			if ( reopen && ! again.has( it ) && ! under?.shown ) {
				throw new Error( 'the element left under the read' );
			}
			// The state is left: the focus put back on the page, the held button released away from the element (a release over it would click).
			if ( 'focus' === mode ) {
				await page.evaluate( () => document.activeElement?.blur?.() );
			} else if ( 'active' === mode ) {
				await page.mouse.move( 0, 0 );
				await page.mouse.up();
				await page.evaluate( () => ( window.__sgsPressed = false ) );
			}
			out[ it.n ] = { rest: before?.look || r.look, hover: under?.look || null };
		} catch ( e ) {
			out[ it.n ] = { rest: r.look, hover: null, why: String( e.message || e ).split( '\n' )[ 0 ].slice( 0, 160 ) };
			// The button an abandoned pressed read holds down is let go away from the element.
			'active' === mode && await page.mouse.move( 0, 0 ).then( () => page.mouse.up() ).then( () => page.evaluate( () => ( window.__sgsPressed = false ) ) );
			if ( reopen && ! again.has( it ) && ! await loc.isVisible() ) {
				again.add( it );
				queue.push( it );
			}
		}
		reopened || await page.mouse.move( 0, 0 );
	}
	if ( reopen && drawn ) {
		await page.mouse.move( 0, 0 );
		// A panel closes a moment after the pointer leaves it.
		await quietAfter( page, HOVER_LEFT_MS, { quiet: HOVER_LEFT_QUIET_MS } );
		if ( ! await drawn.isVisible() ) {
			await reopen();
		}
	}
	if ( record && cache ) {
		for ( const it of items ) {
			const result = out[ it.n ];
			// A read that was given up is made again by the next state.
			rest[ it.n ]?.found && rest[ it.n ].ruled && rest[ it.n ].shown && result?.hover && cache.set( `${ mode } ${ it.n }`, { sig: rest[ it.n ].sig, result: structuredClone( result ) } );
		}
	}
	return out;
}

// Hover (or focus, or active: `state`) rows of one target at one width: [ { key, pseudo?, kind: 'style', state, draft, live } ]. d, l: readHover
// records of the draft and live sides (no `hover` on a side no :hover rule reaches: its hover look is its rest look).
// same: (prop, a, b) => boolean (the walker's sameValue). `draftStates`: only a look the draft's side changes (a hover below the pointer widths).
export function hoverDiffs( d, l, same, state = 'hover', { draftStates = false } = {} ) {
	const rows = [];
	if ( ! d?.rest || ! l?.rest ) {
		return rows;
	}
	const under = ( x, k ) => ( undefined === x.hover ? x.rest[ k ] : ( x.hover?.[ k ] ?? null ) );
	for ( const k of Object.keys( d.rest ) ) {
		const [ ps, p ] = k.includes( ' ' ) ? k.split( ' ' ) : [ null, k ];
		const dR = d.rest[ k ];
		const lR = l.rest[ k ];
		const dH = under( d, k );
		const lH = under( l, k );
		if ( undefined === dR || undefined === lR || null === dH || null === lH ) {
			continue;
		}
		const moves = ! same( p, dR, dH ) || ( ! draftStates && ! same( p, lR, lH ) );
		if ( moves && ! same( p, dH, lH ) ) {
			rows.push( { kind: 'style', key: p, ...( ps ? { pseudo: ps } : {} ), state, draft: dH, live: lH } );
		}
	}
	return rows;
}

// The pressed rows (`state: active`) of one target without the ones a hover row of the same target already names: a press is read with the pointer still
// over the element, so a look the hover row holds is not a second difference. `earlier`: the target's rows so far; `rows`: hoverDiffs' rows for the press.
export const withoutHoverRepeats = ( earlier, rows ) => rows.filter( ( r ) => ! earlier.some( ( x ) => 'hover' === x.state && x.key === r.key && ( x.pseudo ?? null ) === ( r.pseudo ?? null ) && x.draft === r.draft && x.live === r.live ) );
