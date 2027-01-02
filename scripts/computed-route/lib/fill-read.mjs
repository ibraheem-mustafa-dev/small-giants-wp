// Reading the draft for Fill (FR-47-4 step 1): the draft rendered in a real browser, every target's computed styles
// read through the walker's own collectors (scripts/parity/lib/collect.mjs::collectPair, ::resolveFinder), so Fill sees
// exactly what a later walk of the built page will compare against.
import { loadDraft } from './draft-boot.mjs';
import { INTERNET_HOSTS, answerFromCopy, routesInternet } from './draft-internet.mjs';
import fs from 'fs';
import path from 'path';
import { DEFAULT_PROPS, PSEUDO_PROPS, resolveFinder, collectPair } from '../../parity/lib/collect.mjs';
import { REF_PROPS } from '../../parity/lib/ref-trace.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';
import { openDevtools, settleAnimations, declaredValues, settleAfter } from '../../parity/lib/devtools.mjs';
import { makeHelpers } from '../../parity/lib/helpers.mjs';
import { SCOPE_ATTR, scopeFinder, scopeSelector, finderKind } from './fill-skeleton.mjs';
import { contentType } from './draft.mjs';
import { FLUID_WIDTHS, SWEEP_WIDTHS, LENGTH_PROPS } from './fill-values.mjs';
import { readExtras, missingExtras, unreadDeclared, declaredLines } from './fill-declared.mjs';
import { alternateJobs, mergeAlternates } from './fill-read-alternates.mjs';
import { readStates } from './fill-state-read.mjs';
import { readLogicStates } from './fill-logic-state.mjs';
import { readInnerOpen } from './fill-open-inner.mjs';
import { readCurrentItems } from './fill-current-item.mjs';
import { currentAttrJobs, readCurrentAttr } from './fill-current-attr.mjs';
import { settleOddRows } from './fill-odd-row.mjs';
import { collectMany } from './fill-read-collect.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { glyphMarkerColour } from './fill-glyph-marker.mjs';
import { standInJobs } from './region-stand-in.mjs';
import { openState } from './fill-open.mjs';
import { controlsInPage } from './opener-offered.mjs';
import { fireScrollReveals } from './scroll-reveals.mjs';
import { showBranches } from './fill-data-branches.mjs';
import { setDraftState, reachDraftState, snapshotDraftState, restoreDraftState, draftStateChanged } from './intake-state.mjs';
import { viewportAt } from './length-expression.mjs';
import { picturesReady } from './pictures-ready.mjs';
import { fontsArrived, onFreshPage, watchFonts } from './page-fonts.mjs';
import { readLettersTwice } from './fill-read-letters.mjs';

const RESOLVE = resolveFinder.toString();
const COLLECT = collectPair.toString();

// The widths every property is read at, and the widths only lengths are (the fluid samples).
export const READ_WIDTHS = [ 375, 768, 1440 ];
// The sweep series that records whether the element rendered at all at each width.
export const PRESENT = '(rendered)';
// The properties Fill resolves. Motion timings of an entrance are Fill's entrance step; icon sizes belong to a slot
// naming the svg; the `gap` shorthand is the row-gap and column-gap reads.
// The walker's list reads only the top border's style; a border on any other side needs its own, or a width written
// without a style would paint nothing.
const SIDE_STYLES = [ 'border-right-style', 'border-bottom-style', 'border-left-style' ];
// A block's flex sizing is its root's as a flex item (sgsChildSizing), so on a root these are read on the flex item the
// root is: the element itself, or a wrapper holding only it that paints nothing (flexItemsInPage). They are never swept
// (the sweep reads each element's own value).
export const FLEX_ITEM_PROPS = [ 'flex-shrink' ];
// A flex item's size is its grow, shrink and basis together, and a block's stylesheet paints them as one `flex` rule (the product
// card's `.title-row:has(> .attribute-tag) > :first-child { flex: 1 1 0 }`), so the basis is read beside the grow the walker reads: a
// draft's `flex-grow: 0` written alone would keep the block's 0 basis, and the item would collapse to no width.
export const FLEX_SIZE_PROPS = [ 'flex-basis' ];
// Read so the resolver can tell apart settings that all paint one property by what else each paints (a text gradient
// clips its background to the text, lib/resolve-side-effects.mjs), never resolved or written from the computed read; a
// draft that declares one is still resolved through its declarations (lib/fill-resolve-element.mjs::fillElement). A background's
// size is read for the residual Custom CSS writer, which will not write a background image whose size the draft sets
// (lib/fill-residual-css.mjs): the image alone would fill the box. A transition's property list is read with the background size
// to tell a link's growing underline (`linkUnderline: sweep`, lib/fill-underline-sweep.mjs) from a static gradient. A grid's row
// tracks are read so lib/fill-prop.mjs::gapPaintsNothing can tell a grid of one row, whose row gap paints nothing, from one of
// several (the column tracks are read as a compared property). A swipe row's left scroll padding is read so
// lib/fill-scroll-row.mjs can tell a row whose cards rest against the screen edge (`auto`) from one that holds them in line.
export const TIE_PROPS = [ 'background-clip', 'background-size', 'transition-property', 'grid-template-rows', 'scroll-padding-left' ];
// `align-self` is read on every element, declared or not: a ratio box's start is stated by the read (lib/fill-read-collect.mjs).
// `cursor` is read on every element too: the draft's pointer shape is often declared on a box or a part no setting names.
export const PROPS = [ ...new Set( [ ...DEFAULT_PROPS, ...REF_PROPS, ...SIDE_STYLES, ...FLEX_ITEM_PROPS, ...FLEX_SIZE_PROPS, ...TIE_PROPS, 'align-self', 'cursor' ] ) ].filter( ( p ) => ! /^(animation-|icon-)/.test( p ) && 'gap' !== p );

// Playwright, from the route's own pinned install (scripts/computed-route/node_modules, FR-48-75).
export async function loadChromium() {
	try {
		return await import( 'playwright' );
	} catch ( e ) {
		throw new Error( `playwright is not installed for the route (run npm ci in scripts/computed-route): ${ e.message }` );
	}
}

// Whether the draft page may load a URL: its own origin, inline data, or anything when `external` is set. Blocking the rest
// keeps a read the same offline and keeps a local draft on this machine (its web fonts fall back to system fonts).
export const requestAllowed = ( url, origin, external ) => external || url.startsWith( `${ origin }/` ) || url === origin || /^(data|blob):/.test( url );

// Routes a browser context's requests for a draft read: a URL in `mirror` ({ url: local file }) is answered from that file
// (a draft's CDN script served from a local copy, so the draft renders without leaving the machine), a URL
// requestAllowed accepts goes through, everything else is aborted.
export async function routeDraft( ctx, { origin, external = false, mirror = {}, aborted = null } ) {
	routesInternet( ctx );
	await ctx.route( '**/*', ( route ) => {
		const u = route.request().url();
		const file = mirror[ u ] || mirror[ u.split( '#' )[ 0 ] ];
		if ( file ) {
			return route.fulfill( { status: 200, body: fs.readFileSync( file ), contentType: contentType( file ) } );
		}
		if ( requestAllowed( u, origin, external ) ) {
			// The draft's internet files come from this computer's copy (lib/draft-internet.mjs).
			return INTERNET_HOSTS.test( u ) ? answerFromCopy( route ).catch( () => {} ) : route.continue();
		}
		aborted?.add( u );
		return route.abort();
	} );
}

// The named failure for a read width that resolved none of its targets (R-48-3: no silent failure). A Claude Design draft
// may load its runtime from the internet, and then with the external-request block on nothing renders and every target reads
// missing.
export function emptyReadError( width, count, aborted ) {
	const urls = [ ...aborted ];
	return new Error( `Fill read ${ width }px: 0 of ${ count } targets resolved. The route aborted ${ urls.length } request(s)${ urls.length ? `: ${ urls.slice( 0, 8 ).join( ', ' ) }${ urls.length > 8 ? ', ...' : '' }` : '' }. A Claude Design draft may load its runtime (React, Babel) from the internet, so run Fill with --allow-external; otherwise the finders match nothing on the draft.` );
}

// Node side: the jobs for one read of every target: roots first so their slots can scope to them. A tpl finder names one
// exact draft element page-wide (parity/lib/collect.mjs resolves it, `within` only filters), so it is never scoped: a part
// the block draws from outside its root's element (an absorbed drawer opener, the nav's burger) or a root the draft does
// not draw at that width would otherwise never be found.
// Whether a node reads a part of its own below its root: a calibrated slot whose element sits inside the root's (a tile's label and
// description spans), not a pseudo layer (`::before`) and not one of the named reads a node makes of the elements around it
// (`>band-wrapper:`, `>space-after`, `>host-grid`: lib/fill-skeleton.mjs).
export const hasPartBelow = ( n ) => n.targets.some( ( t ) => ! t.innerPadding && '' !== ( t.slot ?? '' ) && ! String( t.slot ).startsWith( '>' ) && ! /::/.test( t.slot ) );

// Whether a block inside the node, at any depth, reads an element of the draft. A block placed with no draft element (the gift note inside
// the basket block, which the draft draws in its panel) prints no word the node's own parts show. An index the list does not hold counts.
export function hasDrawnBlock( nodes, n ) {
	return n.children.some( ( i ) => {
		const child = nodes.find( ( x ) => x.index === i );
		return ! child || child.targets.length > 0 || hasDrawnBlock( nodes, child );
	} );
}

// Whether a target reads its own text styles (`own`) instead of those of the first words beneath it. A node with child nodes does at every
// target, its root and its slots alike (a row's content band): a text descendant there is another node's element, never this one's look. A
// part of a node whose child blocks have no draft element reads the words it holds, as with no child: they are the node's own. A block that
// draws its items as child blocks (`itemChildren`, lib/fill-list-content.mjs::markItemChildren) has them once Fill places the items. A root
// that holds a part of its own (the words sit in the part) reads its own too: the first text descendant there is the part's element, whose
// look the part's own target reads, never the root's. A width alternative's targets answer the same (lib/fill-read-alternates.mjs).
export const ownsText = ( nodes, n, slot ) => ( n.children.length > 0 && ( '' === slot || hasDrawnBlock( nodes, n ) ) ) || !! n.itemChildren || ( '' === slot && hasPartBelow( n ) );

export function jobsFor( nodes ) {
	return nodes.flatMap( ( n ) => n.targets.map( ( t ) => ( {
		id: t.id,
		finder: t.scoped && 'tpl' !== finderKind( t.finder ) ? scopeFinder( t.finder, scopeSelector( n.index ) ) : t.finder,
		mark: t.scoped ? null : n.index,
		owner: n.index,
		root: '' === ( t.slot ?? '' ),
		slot: t.slot ?? '',
		// The node's own content words (a field's hint): an element after the node's box holding one of them is a part of the node
		// (flexItemsInPage, the space below).
		...( '' === ( t.slot ?? '' ) ? { words: Object.values( n.node?.attributes ?? {} ).filter( ( v ) => 'string' === typeof v && v.trim() ).map( ( v ) => v.replace( /\s+/g, ' ' ).trim() ) } : {} ),
		own: ownsText( nodes, n, t.slot ?? '' ),
		// The state the draft element is drawn in at load (draftSlotStates): the target reads that state's look.
		...( t.state ? { state: t.state } : {} ),
		// Read for its box alone: the node's parts are not looked for inside it (lib/fill-read-collect.mjs).
		...( t.boxOnly ? { boxOnly: true } : {} ),
		// A target only a draft state shows (lib/fill-skeleton.mjs::skeletonNodes `reveal`) is read in that state (readRevealed).
		...( t.reveal ? { reveal: t.reveal } : {} ),
	} ) ) );
}

// The jobs of one read of the draft: every target (`jobs`, with the elements of a node drawn from width alternatives, lib/fill-read-alternates.mjs),
// and those plus the stand-in blocks' elements, which the read stamps as their own and reads nothing at (`stamped`, lib/region-stand-in.mjs).
export function readJobs( nodes ) {
	const jobs = [ ...jobsFor( nodes ), ...alternateJobs( nodes ) ];
	return { jobs, stamped: [ ...jobs, ...standInJobs( nodes ) ] };
}

const REVEAL_SLOT = 'revealed-read';

// The targets only a draft state shows (each job's `reveal`, { component, keys }: an accordion's answer when the draft opens
// no item at load, lib/skeleton-child-slots.mjs::unitSlots). The rest read finds none of them; for each state the keys are set
// on the live component (lib/intake-state.mjs::setDraftState, the path intake revealed them by), the re-render settles, the
// state's targets are read as the rest read reads every target (`props`, `pseudo`: the collectMany lists for this width) and,
// with `cdp`, their declared values, then the state is put back; with `measure` (a px tolerance) what stands around each element
// (flexItemsInPage) is read in that state too. Returns { widths: { id: snapshot }, declared: { id: values }, items: { id: flex
// item }, unreached: [ { ids, reason } ] }; a state that cannot be set leaves its targets missing, with the reason.
export async function readRevealed( { page, cdp = null, jobs, props, pseudo = null, states = [], measure = null, log = () => {} } ) {
	const out = { widths: {}, declared: {}, unreached: [] };
	const groups = new Map();
	for ( const j of jobs.filter( ( x ) => x.reveal ) ) {
		const id = JSON.stringify( [ j.reveal.component, j.reveal.keys ?? null, j.reveal.calls ?? null, j.reveal.render ?? null ] );
		( groups.get( id ) ?? groups.set( id, { reveal: j.reveal, jobs: [] } ).get( id ) ).jobs.push( j );
	}
	for ( const g of groups.values() ) {
		await snapshotDraftState( page, REVEAL_SLOT );
		try {
			const reached = await ( g.reveal.calls ? reachDraftState( page, { component: g.reveal.component, calls: g.reveal.calls, keep: g.reveal.keep ?? [] } ) : setDraftState( page, g.reveal ) ).catch( () => 0 );
			if ( ! reached ) {
				out.unreached.push( { ids: g.jobs.map( ( j ) => j.id ), reason: g.reveal.calls ? `the setState calls cannot be run: ${ g.reveal.component } is not mounted or a call threw` : `the keys ${ Object.keys( g.reveal.keys ).join( ', ' ) } cannot be set: ${ g.reveal.component } is not mounted or its setState refused them` } );
				continue;
			}
			await settleAnimations( page, { floor: 120, cap: 3000 } );
			await fontsArrived( page, { what: 'Fill read of a revealed state', log } );
			await picturesReady( page );
			Object.assign( out.widths, await page.evaluate( collectMany, [ g.jobs, COLLECT, RESOLVE, PAINT_SRC, props, pseudo, SCOPE_ATTR ] ) );
			null !== measure && Object.assign( out.items ??= {}, await page.evaluate( flexItemsInPage, [ g.jobs, RESOLVE, measure ] ) );
			for ( const j of cdp ? g.jobs.filter( ( x ) => ! out.widths[ x.id ]?.missing ) : [] ) {
				out.declared[ j.id ] = await declaredValues( cdp, j.finder, RESOLVE, null, { tokens: true } ).catch( () => null );
			}
			// What the code declares beyond Fill's list is read rendered here too, as every other target's is at rest (FR-48-8): the element
			// exists only in this state, so a property such as `right` has no other moment to be read.
			const shown = g.jobs.filter( ( j ) => out.declared[ j.id ] && out.widths[ j.id ]?.styles );
			const extras = Object.fromEntries( shown.map( ( j ) => [ j.id, unreadDeclared( out.declared[ j.id ], out.widths[ j.id ].styles, props ) ] ) );
			for ( const [ id, styles ] of Object.entries( await readExtras( page, shown, extras, RESOLVE ) ) ) {
				out.widths[ id ].styles = { ...out.widths[ id ].styles, ...styles };
			}
			// Their state looks (FR-48-81) are read here too: once the state is put back the element is gone, and a look left unread
			// would be held as one the draft does not change.
			if ( states.length && shown.length ) {
				const looks = await readStates( { page, cdp, jobs: shown, rows: states, rest: out.declared, resolveSrc: RESOLVE, log, draftTokens: true } );
				out.states ??= { looks: {}, unreached: [] };
				Object.assign( out.states.looks, looks.looks );
				out.states.unreached.push( ...looks.unreached );
			}
		} finally {
			g.reveal.render && await setDraftState( page, { ...g.reveal, keys: null } ).catch( () => 0 );
			await restoreDraftState( page, REVEAL_SLOT );
			await settleAnimations( page, { floor: 60, cap: 3000 } );
			await draftStateChanged( page, REVEAL_SLOT ) && log( `revealed state ${ JSON.stringify( g.reveal.keys ) } of ${ g.reveal.component } was not fully restored` );
		}
	}
	return out;
}

// In-page. For each root job, the flex item its element is: the outermost of the element and the wrappers above it that
// sits in a flex container, a wrapper counting only while it holds just the one below and paints nothing (no background,
// border, padding, shadow, outline or text of its own) and is no other node's element. Returns { id: { shrink, w, h,
// depth (wrappers climbed), held (only when true: a nowrap item its content holds at its width, `shrink` then '0'), gapBelow,
// roomBelow (the space beneath, lib/fill-gap-margin.mjs::gapUnheld) } | null (neither); a job whose element is not found is left out.
export function flexItemsInPage( [ jobs, resolveSrc, pxTol ] ) {
	// eslint-disable-next-line no-new-func
	const resolve = new Function( `return (${ resolveSrc });` )();
	const SIDES = [ 'Top', 'Right', 'Bottom', 'Left' ];
	const flexParent = ( el ) => !! el.parentElement && /flex$/.test( getComputedStyle( el.parentElement ).display );
	const bare = ( el, owner ) => {
		const cs = getComputedStyle( el );
		const own = el.getAttribute( 'data-fill-owner' );
		return 1 === el.children.length && ! [ ...el.childNodes ].some( ( n ) => 3 === n.nodeType && n.textContent.trim() ) && ( null === own || own === owner )
			&& 'rgba(0, 0, 0, 0)' === cs.backgroundColor && 'none' === cs.backgroundImage && 'none' === cs.boxShadow && ( 'none' === cs.outlineStyle || 0 === parseFloat( cs.outlineWidth ) )
			&& SIDES.every( ( s ) => 0 === parseFloat( cs[ `border${ s }Width` ] ) && 0 === parseFloat( cs[ `padding${ s }` ] ) );
	};
	// Whether an element is a part of the job's own node: stamped as that node's and no other's, or, unstamped, holding one of the
	// node's content words.
	const partOfNode = ( e, j ) => {
		const owners = [ e, ...e.querySelectorAll( '[data-fill-owner]' ) ].map( ( x ) => x.getAttribute( 'data-fill-owner' ) ).filter( ( o ) => null !== o );
		return owners.length ? owners.every( ( o ) => o === String( j.owner ) ) : !! j.words?.includes( e.textContent.replace( /\s+/g, ' ' ).trim() );
	};
	// The room a form control drawn on a line of text leaves beneath it (the line reaches below the box for letters that hang
	// down), in the control's own px; 0 where the line ends at the box. Measured to a mark set at the foot of that line.
	const roomUnder = ( el ) => {
		if ( ! /^(INPUT|TEXTAREA|SELECT)$/.test( el.tagName ) || ! /^inline/.test( getComputedStyle( el ).display ) || ! /^(block|flow-root|list-item)$/.test( getComputedStyle( el.parentElement ).display ) ) {
			return 0;
		}
		const mark = document.createElement( 'sgs-line-probe' );
		mark.setAttribute( 'style', 'display:inline-block!important;width:0!important;height:0!important;margin:0!important;padding:0!important;border:0!important;vertical-align:bottom!important' );
		el.after( mark );
		const box = el.getBoundingClientRect();
		const scale = el.offsetHeight && Math.abs( box.height / el.offsetHeight - 1 ) > 0.01 ? box.height / el.offsetHeight : 1;
		const room = ( mark.getBoundingClientRect().bottom - box.bottom ) / scale - parseFloat( getComputedStyle( el ).marginBottom );
		mark.remove();
		return room >= 1 ? Math.round( room * 100 ) / 100 : 0;
	};
	const out = {};
	for ( const j of jobs.filter( ( x ) => x.root ) ) {
		const el = resolve( j.finder );
		if ( ! el ) {
			continue;
		}
		const chain = [ el ];
		while ( chain[ 0 ].parentElement && bare( chain[ 0 ].parentElement, String( j.owner ) ) ) {
			chain.unshift( chain[ 0 ].parentElement );
		}
		// The outermost flex item of the chain: a wrapper that is itself a flex container holds the element as its own one
		// item, so the box that sits in the row is the wrapper.
		const item = chain.find( flexParent );
		const r = item?.getBoundingClientRect();
		// A nowrap item in a row, its own minimum `auto` and its overflow visible (else its used minimum is 0; a replaced element clips),
		// drawn at its min-content width, cannot shrink in the draft whatever its flex-shrink says (the content-based minimum holds
		// it), so it is read as one that does not shrink.
		const held = !! item && ( () => {
			const cs = getComputedStyle( item );
			if ( ! ( parseFloat( cs.flexShrink ) > 0 ) || ! /^(nowrap|pre)$/.test( cs.whiteSpace ) || 'auto' !== cs.minWidth || 'visible' !== cs.overflowX || ! /^row/.test( getComputedStyle( item.parentElement ).flexDirection )
				|| ! item.textContent.trim() ) {
				return false;
			}
			const orig = item.getAttribute( 'style' );
			let probe;
			try {
				item.style.setProperty( 'transition', 'none', 'important' );
				item.style.setProperty( 'flex', '0 0 min-content', 'important' );
				probe = item.getBoundingClientRect().width;
			} finally {
				// Back to the item's own style with its transitions still off, flushed, and only then its own transition: restoring both
				// at once starts a transition from the probe's flex to the item's, which a later read of flex-shrink would catch mid-way.
				item.setAttribute( 'style', `${ orig ?? '' };transition:none !important` );
				void getComputedStyle( item ).flexShrink;
				null === orig ? item.removeAttribute( 'style' ) : item.setAttribute( 'style', orig );
			}
			return Math.abs( probe - r.width ) < pxTol;
		} )();
		const room = roomUnder( el );
		// The row gap the draft parent puts below this box before a later sibling (lib/fill-gap-margin.mjs::gapUnheld): a flex column
		// or a grid, read above any `display: contents` wrapper. 0 for the last box drawn and for a parent laying out in a row.
		const gap = ( () => {
			let p = chain[ 0 ].parentElement;
			while ( p && 'contents' === getComputedStyle( p ).display ) {
				p = p.parentElement;
			}
			const cs = p && getComputedStyle( p );
			if ( ! cs || ! ( /grid$/.test( cs.display ) || ( /flex$/.test( cs.display ) && /^column/.test( cs.flexDirection ) ) ) ) {
				return 0;
			}
			const bottom = chain[ 0 ].getBoundingClientRect().bottom;
			for ( let next = chain[ 0 ].nextElementSibling; next; next = next.nextElementSibling ) {
				const b = next.getBoundingClientRect();
				if ( b.height > 0 && b.top >= bottom - pxTol && ! partOfNode( next, j ) ) {
					return parseFloat( cs.rowGap ) || 0;
				}
			}
			return 0;
		} )();
		out[ j.id ] = item || gap || room ? {
			...( item ? { shrink: held ? '0' : getComputedStyle( item ).flexShrink, w: Math.round( r.width * 1000 ) / 1000, h: Math.round( r.height * 1000 ) / 1000, depth: chain.length - 1 - chain.indexOf( item ), ...( held ? { held: true } : {} ) } : {} ),
			...( gap ? { gapBelow: gap } : {} ),
			...( room ? { roomBelow: room } : {} ),
		} : null;
	}
	return out;
}

// The flex item reads (flexItemsInPage) into the snapshots: a root target that is a flex item holds the item's values in
// place of its element's own, and the item's box as `flexItem`; every other target keeps its element's own read.
export function applyFlexItems( widths, jobs, items ) {
	for ( const j of jobs ) {
		const snap = widths?.[ j.id ];
		const item = j.root ? items?.[ j.id ] : null;
		if ( ! item || ! snap || snap.missing || ! snap.styles ) {
			continue;
		}
		for ( const key of [ 'gapBelow', 'roomBelow' ] ) {
			item[ key ] && ( snap[ key ] = item[ key ] );
		}
		if ( undefined === item.shrink ) {
			continue;
		}
		snap.styles[ 'flex-shrink' ] = item.shrink;
		snap.flexItem = { w: item.w, h: item.h, depth: item.depth, ...( item.held ? { held: true } : {} ) };
	}
}

// Opens one page on the draft at a width (a phone at 375, as the walker reads it), runs the draft's open step (a click
// on the text of a navigation link in a single-page draft), applies the surface's state opener when it has one
// (lib/fill-open.mjs::openState: `opened` is its verdict, null without one) and waits for its animations to finish. A page whose web
// fonts are missing throws, and so does a later wait on it (a state or a width that first draws words asks for their font only then):
// every caller reads inside lib/page-fonts.mjs::onFreshPage, which starts that reading again on a fresh page.
async function openPage( browser, devices, { url, open, opener = null, width, origin, external, mirror, aborted, branches = [], trouble = [], log = () => {} } ) {
	const phone = width < 500 ? devices[ 'iPhone 13' ] : {};
	const ctx = await browser.newContext( { ...phone, viewport: viewportAt( width ) } );
	await routeDraft( ctx, { origin, external, mirror, aborted } );
	const page = watchFonts( await ctx.newPage() );
	const h = makeHelpers( page, 'draft', { cb: ( u ) => u, RESOLVE, onAction: null } );
	// A page whose runtime did not start would read every target missing, as if the surface were hidden at this width.
	const { pictures } = await loadDraft( page, () => h.goto( url ), { what: `Fill read ${ width }px`, refused: aborted, log } );
	pictures.length && trouble.push( `read ${ width }px: ${ pictures.length } picture(s) did not arrive: ${ pictures.slice( 0, 3 ).join( ', ' ) }` );
	if ( open ) {
		await h.clickText( open, { wait: 900 } );
	}
	await settleAnimations( page, { floor: 900 } );
	// A section the draft's script holds hidden until it scrolls into view is read after its reveal ran (lib/scroll-reveals.mjs).
	await fireScrollReveals( page );
	// The scroll sets off motion of its own (a section fading in): it ends before anything is read.
	await settleAnimations( page, { floor: 0 } );
	// The runtime has mounted its components by now: a state is set on a live instance, never before it exists.
	const controls = opener?.state ? await page.evaluate( controlsInPage, { component: opener.component, root: opener.root ?? null } ) : null;
	const opened = opener?.state ? await openState( page, opener, width ) : null;
	opened && await settleAnimations( page, { floor: 300 } );
	// The data branches the surface's inventory read show for this read too (lib/fill-data-branches.mjs).
	await showBranches( page, branches ) && await settleAnimations( page, { floor: 300 } );
	await fontsArrived( page, { what: `Fill read ${ width }px`, log } );
	// A picture's natural size is read with the rest, so every picture on its way has to have arrived.
	await picturesReady( page );
	return { ctx, page, h, opened, controls };
}

// Runs `use( page )` on the draft at rest at one width, then closes the page: the reads that decide which targets the surface has
// (lib/fill-appearing.mjs) before the full read. Same page set-up as every read (the draft's open step, its scroll reveals, its branches).
export async function withDraftPage( { url, open = null, width = 1440, external = false, mirror = {}, branches = [], headless = true }, use ) {
	const { chromium, devices } = await loadChromium();
	const browser = await chromium.launch( { headless, args: [ '--hide-scrollbars' ] } );
	try {
		return await onFreshPage( browser, async ( own ) => {
			const { ctx, page } = await openPage( own, devices, { url, open, width, origin: new URL( url ).origin, external, mirror, aborted: new Set(), branches } );
			try {
				return await use( page );
			} finally {
				await ctx.close();
			}
		}, { what: `Fill read ${ width }px` } );
	} finally {
		await browser.close();
	}
}

// How many pages share the width sweep.
const SWEEP_PAGES = 4;

// Runs `read( width, own )` for every width at once and, when all have ended, hands each width's `own` record to `merge`
// in the order the widths were given, so what is logged and recorded does not depend on which page finished first. The
// first width in that order that threw is thrown.
export async function inWidthOrder( widths, read, merge ) {
	const owns = widths.map( () => {
		const lines = [];
		return { lines, log: ( l ) => lines.push( l ), trouble: [], emptyWidths: [], failures: [] };
	} );
	const ended = await Promise.allSettled( widths.map( ( width, n ) => read( width, owns[ n ] ) ) );
	for ( const [ n, end ] of ended.entries() ) {
		merge( owns[ n ] );
		if ( 'rejected' === end.status ) {
			throw end.reason;
		}
	}
}

// What every read of the draft returns:
//   widths[w][targetId]   the collectPair snapshot (plus rect, position, inFlow, words, href, and textLines and directText for an element
//                         read for its own text look: directText is whether the words sit directly in it; every element carries cutLine, its words' size where it cuts them all on one line with "…", else 0); { missing: true } when the finder
//                         found nothing visible. READ_WIDTHS carry every property, the other fluid widths only lengths.
//   declared[w][targetId] every longhand the draft's matched rules declare (FR-48-8), at READ_WIDTHS; the ones the snapshot
//                         holds no value for (lib/fill-declared.mjs::unreadDeclared) are read rendered into
//                         widths[w][targetId].styles too.
//   declaredWritten[w][targetId] { prop: the declaration as written } for each declared value written with a draft token
//                         (`var(--ink)`), which declared[w] holds as the token's value (parity/lib/devtools.mjs::withTokens).
//   sweep[targetId][prop] [{ width, value }] every 16px from 320 to 1920 (lengths and keywords as read).
//   states[w]             each target's state looks at READ_WIDTHS (lib/fill-state-read.mjs::readStates), when `states`
//                         (the state vocabulary, lib/db.mjs::statesVocabulary) is given; with `logicRows` (the state map's
//                         `scIf` rows) it also holds the looks behind each set-state sc-if (lib/fill-logic-state.mjs::readLogicStates)
//                         in the same shape, and `logicGaps`; with `currentGroups` (lib/fill-current-item.mjs::currentItemGroups) it holds
//                         the current-item looks of a repeated list too; with `opener.inner` (lib/fill-open-inner.mjs::innerOpens) it holds the
//                         `open` look of a repeated item that opens inside the open surface (a drawer's accordion row).
//   opener                { widths: { [width]: openState's verdict }, controls: { [width]: the controls the page at rest shows before the
//                         state is set, lib/opener-offered.mjs::controlsInPage } } when `opener` (lib/fill-open.mjs::stateOpener) is given: the draft
//                         is read with its state open, at the widths where the state's surface renders; a width it does not render at
//                         is not read (every target missing there) and a state that rendered nowhere leaves every read missing.
//   failures              [{ id, owner (the node index), width, read: 'declared', reason }] each declared read that threw,
//                         so nothing about that target's declared values there is judged (lib/fill-report.mjs::readFailureRows).
// nodes: lib/fill-skeleton.mjs::skeletonNodes. open: the regex source of the text to click first. external: allow the
// draft to load anything beyond its own origin (off by default, so a read is the same offline). branches: the data branches
// the surface's inventory read (lib/fill-data-branches.mjs::branchesShown), shown on every page before it is read. marksOf( node, slot, state ):
// the paint properties the node's block can hold as a marked row's look (lib/fill-odd-row.mjs::markedProps); none given, no row is taken as marked.
export async function readDraft( { url, nodes, open = null, headless = true, sweep = true, external = false, mirror = {}, states = [], logicRows = [], currentGroups = [], currentAttr = { keys: [], pages: [], rootComponent: null }, opener = null, branches = [], marksOf = () => [], trouble = [], log = () => {} } ) {
	const { chromium, devices } = await loadChromium();
	const origin = new URL( url ).origin;
	const { jobs, stamped } = readJobs( nodes );
	const browser = await chromium.launch( { headless, args: [ '--hide-scrollbars' ] } );
	const result = { origin, widths: {}, declared: {}, declaredWritten: {}, sweep: {}, states: {}, failures: [], ...( opener ? { opener: { widths: {}, controls: {} } } : {} ) };
	const aborted = new Set();
	const emptyWidths = [];
	const flexItems = {};
	try {
		// Each width is read on a page of its own, all of them at once; `record` collects what one width logs and records as failed. What a
		// turn whose fonts did not arrive recorded goes with it.
		const readWidth = ( width, own ) => onFreshPage( browser, async ( tabs ) => {
			const record = { ...own, trouble: [], emptyWidths: [], failures: [] };
			await readWidthOnce( tabs, width, record );
			[ 'trouble', 'emptyWidths', 'failures' ].forEach( ( k ) => own[ k ].push( ...record[ k ] ) );
		}, { what: `Fill read ${ width }px`, log: own.log } );
		const readWidthOnce = async ( browser, width, record ) => {
			const { log, trouble, emptyWidths } = record;
			const widthFrom = Date.now();
			const full = READ_WIDTHS.includes( width );
			// A state with no usable key is refused before any page opens (lib/fill-open.mjs::stateOpener's `refused`).
			const refusedAll = opener && ! opener.state;
			const { ctx, page, opened, controls } = refusedAll ? { ctx: null, page: null, opened: { reached: 0, rendered: 0, expected: 0, ok: false, reason: 'no usable state key' } } : await openPage( browser, devices, { url, open, opener, width, origin, external, mirror, aborted, branches, trouble, log } );
			if ( opener ) {
				result.opener.widths[ width ] = opened;
				controls && ( result.opener.controls[ width ] = controls );
				if ( ! opened.ok ) {
					result.widths[ width ] = Object.fromEntries( jobs.map( ( j ) => [ j.id, { missing: true } ] ) );
					full && ( result.declared[ width ] = {} );
					full && states.length && ( result.states[ width ] = { looks: {}, unreached: [] } );
					log( `read ${ width }px: state ${ opener.state ? `"${ opener.state }" ` : '' }not open (${ opened.reason }); not read` );
					await ctx?.close();
					return;
				}
			}
			result.widths[ width ] = await page.evaluate( collectMany, [ stamped, COLLECT, RESOLVE, PAINT_SRC, full ? PROPS : LENGTH_PROPS, full ? PSEUDO_PROPS : null, SCOPE_ATTR ] );
			// A target only a draft state shows is read in that state, its declared values with it at the full widths.
			const cdpRevealed = full && jobs.some( ( j ) => j.reveal ) ? await openDevtools( page ) : null;
			const revealed = await readRevealed( { page, cdp: cdpRevealed, jobs, props: full ? PROPS : LENGTH_PROPS, pseudo: full ? PSEUDO_PROPS : null, states: full ? states : [], measure: full ? PX_TOL : null, log } );
			Object.assign( result.widths[ width ], revealed.widths );
			revealed.unreached.forEach( ( u ) => {
				trouble.push( `read ${ width }px: ${ u.ids.join( ', ' ) } not read` );
				log( `read ${ width }px: ${ u.ids.join( ', ' ) } not read: ${ u.reason }` );
			} );
			// A width that resolves none is legitimate when the surface is hidden there by design; it is a failure when the route
			// aborted a request (the draft's runtime never loaded), or when every width resolves none.
			if ( jobs.length && jobs.every( ( j ) => result.widths[ width ][ j.id ]?.missing ) ) {
				emptyWidths.push( width );
				if ( aborted.size > 0 ) {
					log( `read ${ width }px: 0 of ${ jobs.length } targets` );
					throw emptyReadError( width, jobs.length, aborted );
				}
			}
			if ( full ) {
				// A target only a draft state shows is measured in that state: at rest its finder lands on another element.
				flexItems[ width ] = { ...await page.evaluate( flexItemsInPage, [ jobs.filter( ( x ) => ! x.reveal ), RESOLVE, PX_TOL ] ), ...revealed.items };
				const cdp = await openDevtools( page );
				result.declared[ width ] = {};
				result.declaredWritten[ width ] = {};
				const found = jobs.filter( ( x ) => ! x.reveal && ! result.widths[ width ][ x.id ]?.missing );
				Object.assign( result.declared[ width ], revealed.declared );
				for ( const j of found ) {
					// A read that throws, or finds no element where the computed read found one, is a recorded outcome (`failures`,
					// lib/fill-report.mjs::readFailureRows), never only a log line.
					let reason = null;
					const written = {};
					const own = await declaredValues( cdp, j.finder, RESOLVE, null, { tokens: true, written } ).catch( ( e ) => {
						reason = e.message;
						return null;
					} );
					if ( null === own ) {
						reason ??= 'the devtools read found no element where the computed read found one';
						log( `declared read failed for ${ j.id } at ${ width }px (its declared values are not judged there): ${ reason }` );
						record.failures.push( { id: j.id, owner: j.owner, width, read: 'declared', reason } );
						trouble.push( `declared read of ${ j.id } at ${ width }px failed` );
					}
					result.declared[ width ][ j.id ] = own;
					Object.keys( written ).length && ( result.declaredWritten[ width ][ j.id ] = written );
				}
				// A wrapper that only holds an svg or img the draft sizes takes that size as its declared size.
				for ( const j of found ) {
					const sized = result.widths[ width ][ j.id ]?.childSize;
					const own = result.declared[ width ][ j.id ];
					if ( sized && own ) {
						for ( const side of [ 'width', 'height' ] ) {
							( ! own[ side ] || 'auto' === own[ side ] ) && ( own[ side ] = sized[ side ] );
						}
					}
				}
				// What the code declares beyond Fill's list, read rendered too (FR-48-8), into the same snapshot.
				const extras = Object.fromEntries( found.map( ( j ) => [ j.id, unreadDeclared( result.declared[ width ][ j.id ], result.widths[ width ][ j.id ]?.styles, PROPS ) ] ) );
				for ( const [ id, styles ] of Object.entries( await readExtras( page, found, extras, RESOLVE ) ) ) {
					result.widths[ width ][ id ].styles = { ...result.widths[ width ][ id ].styles, ...styles };
				}
				// The one row of a repeated list the draft paints otherwise (the page on show) rests in the look the other rows share (lib/fill-odd-row.mjs).
				const odd = await settleOddRows( { page, cdp, jobs, widths: result.widths[ width ], declared: result.declared[ width ], resolveSrc: RESOLVE, held: ( job, state ) => marksOf( nodes.find( ( n ) => n.index === job.owner ), job.slot, state ) } );
				odd.rows.forEach( ( r ) => log( `read ${ width }px: ${ r.id } is a marked row: ${ Object.keys( r.base ).join( ', ' ) } read from the other rows` ) );
				// Each target's state looks (FR-48-81), every target included: a state often reveals one hidden at rest.
				if ( states.length ) {
					result.states[ width ] = await readStates( { page, cdp, jobs, rows: states, rest: odd.rest, resolveSrc: RESOLVE, log, draftTokens: true } );
					for ( const [ id, looks ] of Object.entries( odd.looks ) ) {
						( result.states[ width ].looks[ id ] ??= [] ).push( ...looks );
					}
					for ( const [ id, looks ] of Object.entries( revealed.states?.looks || {} ) ) {
						( result.states[ width ].looks[ id ] ??= [] ).push( ...looks );
					}
					result.states[ width ].unreached.push( ...( revealed.states?.unreached || [] ) );
					if ( logicRows.length ) {
						const logic = await readLogicStates( { page, cdp, jobs, rest: odd.rest, logicRows, vocab: states, resolveSrc: RESOLVE, log } );
						for ( const [ id, looks ] of Object.entries( logic.looks ) ) {
							( result.states[ width ].looks[ id ] ??= [] ).push( ...looks );
						}
						result.states[ width ].logicGaps = logic.gaps;
					}
					// A row of a list that opens inside the open surface (a drawer's accordion row, lib/fill-open-inner.mjs): the open look.
					if ( opener?.inner?.length ) {
						const inner = await readInnerOpen( { page, cdp, jobs, inner: opener.inner, resolveSrc: RESOLVE, log } );
						for ( const [ id, looks ] of Object.entries( inner.looks ) ) {
							( result.states[ width ].looks[ id ] ??= [] ).push( ...looks );
						}
						result.states[ width ].logicGaps = [ ...( result.states[ width ].logicGaps || [] ), ...inner.gaps ];
					}
					// A list item the draft's logic marks current (lib/fill-current-item.mjs): its look against a non-current copy.
					if ( currentGroups.length ) {
						const current = await readCurrentItems( { page, cdp, jobs, groups: currentGroups, resolveSrc: RESOLVE } );
						for ( const [ id, looks ] of Object.entries( current.looks ) ) {
							( result.states[ width ].looks[ id ] ??= [] ).push( ...looks );
						}
						result.states[ width ].logicGaps = [ ...( result.states[ width ].logicGaps || [] ), ...current.gaps ];
						result.states[ width ].indicators = { ...( result.states[ width ].indicators || {} ), ...current.indicators };
					}
					// A list item whose current value the draft binds as an attribute (lib/fill-current-attr.mjs), read on the draft's other pages.
					const attrJobs = currentAttr.keys.length ? currentAttrJobs( currentAttr.keys, jobs.filter( ( j ) => ! result.widths[ width ][ j.id ]?.missing ), currentAttr.rootComponent ) : [];
					if ( attrJobs.length ) {
						let unfonted = null;
						const attr = await readCurrentAttr( {
							jobs: attrJobs, pages: currentAttr.pages.map( ( r ) => new URL( r, url ).href ).filter( ( u ) => u !== url ), resolveSrc: RESOLVE, log,
							openSibling: async ( u ) => {
								const s = await openPage( browser, devices, { url: u, open: null, opener, width, origin, external, mirror, aborted, branches, trouble, log } ).catch( ( e ) => {
									e.fonts && ( unfonted = e );
									throw e;
								} );
								return { page: s.page, cdp: await openDevtools( s.page ), close: () => s.ctx.close() };
							},
						} );
						if ( unfonted ) {
							throw unfonted;
						}
						for ( const [ id, looks ] of Object.entries( attr.looks ) ) {
							( result.states[ width ].looks[ id ] ??= [] ).push( ...looks );
						}
						result.states[ width ].logicGaps = [ ...( result.states[ width ].logicGaps || [] ), ...attr.gaps ];
					}
				}
			}
			log( `read ${ width }px: ${ Object.values( result.widths[ width ] ).filter( ( s ) => ! s.missing ).length } of ${ jobs.length } targets (${ ( ( Date.now() - widthFrom ) / 1000 ).toFixed( 1 ) } s)` );
			await ctx.close();
		};
		await inWidthOrder( [ ...new Set( [ ...READ_WIDTHS, ...FLUID_WIDTHS ] ) ], readWidth, ( own ) => {
			own.lines.forEach( ( l ) => log( l ) );
			trouble.push( ...own.trouble );
			emptyWidths.push( ...own.emptyWidths );
			result.failures.push( ...own.failures );
		} );
		if ( jobs.length && emptyWidths.length === new Set( [ ...READ_WIDTHS, ...FLUID_WIDTHS ] ).size ) {
			throw emptyReadError( emptyWidths.join( '/' ), jobs.length, aborted );
		}
		// A width stated in letters is read a second time on a page opened afresh; one that differs is named and not used.
		! ( opener && ! opener.state ) && await readLettersTwice( {
			result, jobs, widths: READ_WIDTHS, trouble, log,
			again: ( width, list ) => onFreshPage( browser, async ( tabs ) => {
				const { ctx, page } = await openPage( tabs, devices, { url, open, opener, width, origin, external, mirror, aborted, branches, trouble, log } );
				const read = await page.evaluate( collectMany, [ list, COLLECT, RESOLVE, PAINT_SRC, PROPS, null, SCOPE_ATTR ] );
				await ctx.close();
				return read;
			}, { what: `Fill read ${ width }px, again`, log } ),
		} );
		// A property the code declares beyond PROPS at one width is read at every read width, so its value at the others
		// (a default, or another declaration) is known and one width's value is never carried to the rest.
		const missing = missingExtras( result, PROPS, READ_WIDTHS );
		Object.keys( missing ).length && ! ( opener && ! opener.state ) && await onFreshPage( browser, async ( tabs ) => {
			const { ctx, page } = await openPage( tabs, devices, { url, open, opener, width: 1440, origin, external, mirror, aborted, branches, trouble, log } );
			for ( const width of READ_WIDTHS ) {
				await page.setViewportSize( { width, height: 900 } );
				await settleAfter( page, 80 );
				await fontsArrived( page, { what: `Fill read ${ width }px`, log } );
				const want = Object.fromEntries( Object.entries( missing ).map( ( [ id, by ] ) => [ id, Object.fromEntries( ( by[ width ] || [] ).map( ( p ) => [ p, true ] ) ) ] ) );
				for ( const [ id, styles ] of Object.entries( await readExtras( page, jobs.filter( ( j ) => ! j.reveal && result.widths[ width ][ j.id ] && ! result.widths[ width ][ j.id ].missing ), want, RESOLVE ) ) ) {
					result.widths[ width ][ id ].styles = { ...result.widths[ width ][ id ].styles, ...styles };
				}
			}
			await ctx.close();
		}, { what: 'Fill read of the declared properties', log } );
		// A fraction of a px in a line width (a 1.5px border) is the declared value, not the snapped computed one: at rest and
		// in every state look (lib/fill-declared.mjs::declaredLine).
		for ( const width of READ_WIDTHS ) {
			for ( const [ id, snap ] of Object.entries( result.widths[ width ] || {} ) ) {
				declaredLines( snap.styles, result.declared[ width ]?.[ id ] );
			}
			for ( const look of Object.values( result.states[ width ]?.looks || {} ).flat() ) {
				look.rendered && declaredLines( look.rendered, look.declared );
			}
		}
		// Last, so no later read of the element's own value replaces the flex item's.
		for ( const width of READ_WIDTHS ) {
			applyFlexItems( result.widths[ width ], jobs, flexItems[ width ] );
		}
		// A leading marker drawn as a glyph gives its painted colour, not the svg's transparent background (lib/fill-glyph-marker.mjs).
		glyphMarkerColour( result, jobs );
		if ( sweep && ! ( opener && ! opener.state ) ) {
			const sweepFrom = Date.now();
			// The widths are shared between pages that resize side by side; their series are built in width order below.
			const swept = new Map();
			const share = Math.ceil( SWEEP_WIDTHS.length / SWEEP_PAGES );
			await Promise.all( Array.from( { length: SWEEP_PAGES }, ( _, n ) => onFreshPage( browser, async ( tabs ) => {
				const { ctx, page } = await openPage( tabs, devices, { url, open, opener, width: 1440, origin, external, mirror, aborted, branches, trouble, log } );
				for ( const width of SWEEP_WIDTHS.slice( n * share, ( n + 1 ) * share ) ) {
					await page.setViewportSize( { width, height: 900 } );
					await settleAfter( page, 80 );
					await fontsArrived( page, { what: `Fill sweep ${ width }px`, log } );
					swept.set( width, await page.evaluate( collectMany, [ stamped, COLLECT, RESOLVE, PAINT_SRC, PROPS, null, SCOPE_ATTR ] ) );
				}
				await ctx.close();
			}, { what: 'Fill sweep', log } ) ) );
			for ( const width of SWEEP_WIDTHS ) {
				for ( const [ id, s ] of Object.entries( swept.get( width ) ) ) {
					const series = ( result.sweep[ id ] ??= {} );
					( series[ PRESENT ] ??= [] ).push( { width, value: s.missing ? 'absent' : 'present' } );
					// The sweep reads no declarations: the nearest read width's stand for it, and apply only where they snap to what it read.
					const at = READ_WIDTHS.reduce( ( near, w ) => ( Math.abs( w - width ) < Math.abs( near - width ) ? w : near ) );
					declaredLines( s.styles, result.declared[ at ]?.[ id ] );
					for ( const prop of PROPS.filter( ( p ) => ! FLEX_ITEM_PROPS.includes( p ) ) ) {
						( series[ prop ] ??= [] ).push( { width, value: s.styles?.[ prop ] } );
					}
				}
			}
			log( `swept ${ SWEEP_WIDTHS.length } widths (${ ( ( Date.now() - sweepFrom ) / 1000 ).toFixed( 1 ) } s)` );
		}
	} finally {
		await browser.close();
	}
	return mergeAlternates( result, jobs );
}
