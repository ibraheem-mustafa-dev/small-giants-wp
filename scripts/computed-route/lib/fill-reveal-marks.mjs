// Reveal marks (Spec 48 FR-48-102, FR-38A-19): a draft element that carries a scroll-reveal mark (`data-reveal`, kept by the
// skeleton inventory as the element's `data`, lib/skeleton-inventory.mjs) is shown by the draft's own script as it scrolls into
// view. Its block takes the entrance on its root, trigger `scroll`. Where the draft's code states the tween that plays the
// mark (`drawnReveal`), the entrance has that tween's distance, time and curve, delayed by the element's place among its
// marked siblings. Otherwise it is the framework's token entrance: the `entrance-fade-up` preset, its duration, easing and
// travel the client's `entrance` tokens (settings.custom.entrance). Marks on the items a block prints itself (its
// `supports.sgs.motionItems` part) become that block's entrance with the helper's stagger, which its items take. A block
// whose draft element carries no mark gets nothing, and a block that already holds a root entrance (a record or a sampled
// entrance wrote it) keeps it.
//
// A `data-` mark counts only when something reads it and the drawn element carries it: writing the attribute in markup plays
// nothing. `drawnCarries` is the second half, shared with the behaviours a script finds by a marker (lib/fill-motion.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { elementMotion } from './fill-motion-element.mjs';
import { ownCopies } from './fill-rest-rotate.mjs';
import { staggerOf } from './list-delay.mjs';
import { normaliseReveals } from './motion-reveal.mjs';
import { clientPalette, clientTokens, tokenTypes } from './motion-tokens.mjs';
import { setAttr } from './tree.mjs';
import { validateMotionWrite, verdictProblems } from './motion-validate.mjs';

// The `data-` names (without the prefix) the drafts use for a scroll reveal.
export const REVEAL_MARKS = /^(?:reveal|scroll-reveal)$/;
export const REVEAL_PRESET = 'entrance-fade-up';

// Whether an inventory element's `data` holds a reveal mark.
export const isRevealed = ( data ) => Object.keys( data || {} ).some( ( k ) => REVEAL_MARKS.test( k ) );

// The draft's own scripts and stylesheets: every component's file, its scripts and its token sheets (`support.js` is the
// draft runtime, which every draft shares, not this draft's code).
export function draftSources( folder ) {
	const dirs = folder ? [ folder, path.join( folder, 'tokens' ) ].filter( ( d ) => fs.existsSync( d ) ) : [];
	return dirs.flatMap( ( d ) => fs.readdirSync( d ).filter( ( f ) => /\.(?:html|js|css)$/.test( f ) && 'support.js' !== f ).sort().map( ( f ) => fs.readFileSync( path.join( d, f ), 'utf8' ) ) );
}

// Whether something reads the mark `data-<name>`: a selector `[data-name`, a quoted 'data-name' or `dataset.name` in the
// draft's sources, or a motion record's element or trigger naming the selector.
export function markIsRead( name, { sources = [], records = [] } = {} ) {
	const camel = name.replace( /-([a-z])/g, ( m, c ) => c.toUpperCase() );
	const read = new RegExp( `\\[data-${ name }(?![\\w-])|['"\`]data-${ name }['"\`]|dataset(?:\\.${ camel }(?![\\w$])|\\[\\s*['"]${ camel }['"])` );
	return sources.some( ( s ) => read.test( s ) ) || ( records || [] ).some( ( r ) => read.test( JSON.stringify( [ r.element, r.trigger ] ) ) );
}

// Whether the drawn element at `ref` (a tpl instance key) carries the marker a `[data-x]` selector names. A loop's card
// (`loop`) is read once for its whole list, so any copy of it in that list may carry it. True where the selector names no
// `data-` mark or the inventory does not hold the element: there is nothing to read.
export function drawnCarries( inventory, ref, selector, loop = false ) {
	const name = /^\[data-([a-z0-9-]+)\]$/i.exec( selector )?.[ 1 ];
	const elements = inventory?.elements || [];
	const drawn = loop ? ownCopies( elements, ref ) : elements.filter( ( e ) => e.key === ref );
	return ! name || ! drawn.length || drawn.some( ( e ) => name in ( e.data || {} ) );
}

// The draft's own tween that plays the mark `data-<name>`: the scroll reveal (lib/motion-reveal.mjs::normaliseReveals) whose
// element, or whose code's write that hides the element beforehand, is found by that selector; null when the code states none.
export function drawnReveal( name, records ) {
	const all = normaliseReveals( records || [] );
	const hook = new RegExp( `\\[data-${ name }(?![\\w-])` );
	const finds = ( r ) => hook.test( String( r.element?.selector ?? '' ) );
	const hiders = new Set( all.filter( finds ).map( ( r ) => r.source?.function ).filter( Boolean ) );
	return all.find( ( r ) => r.reveal && ( finds( r ) || ( r.callers || [] ).some( ( f ) => hiders.has( f ) ) ) ) ?? null;
}

// The list blocks that hold their one item template's stagger (includes/motion/support-registration.php::STAGGER_LIST_BLOCKS).
const STAGGER_LIST_BLOCKS = [ 'woocommerce/product-collection' ];

// The nearest block round node `n` that holds a list's stagger; null when none does.
function listHolder( n, nodes ) {
	for ( let at = n.parent; Number.isInteger( at ); at = nodes[ at ]?.parent ) {
		if ( STAGGER_LIST_BLOCKS.includes( nodes[ at ]?.name ) ) {
			return nodes[ at ];
		}
	}
	return null;
}

// Writes the entrance on every skeleton node whose draft element carries a reveal mark. nodes: skeletonNodes();
// flat: tree nodes by index; refOf: tree node to ref; inventory: the surface's skeleton inventory ({ elements: [ { key, data } ] },
// null: nothing written); mdb: lib/motion-db.mjs::motionDb; schema: the motion schema; reads: what reads a mark
// (markIsRead; null: every mark counts), its `records` also the source of the tween; itemsPart( block ): the part a block
// declares as its printed items; look: { css, snapshot }, the draft's CSS and the client's theme snapshot that the tween's
// values are written against. Returns { writes, unmapped, notes }.
export function revealMarkWrites( { nodes, flat, refOf, inventory, mdb, schema, reads = null, itemsPart = () => null, look = {} } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	const revealing = ( inventory?.elements || [] ).filter( ( e ) => isRevealed( e.data ) );
	const names = [ ...new Set( revealing.flatMap( ( e ) => Object.keys( e.data ).filter( ( k ) => REVEAL_MARKS.test( k ) ) ) ) ];
	const unread = null === reads ? [] : names.filter( ( n ) => ! markIsRead( n, reads ) );
	const marked = new Set( revealing.filter( ( e ) => Object.keys( e.data ).some( ( k ) => REVEAL_MARKS.test( k ) && ! unread.includes( k ) ) ).map( ( e ) => e.key ) );
	unread.forEach( ( n ) => out.notes.push( `the draft marks elements data-${ n }, which none of its scripts, stylesheets or motion records reads, so no entrance is written from it` ) );
	if ( ! marked.size ) {
		return out;
	}
	const preset = mdb.presets( 'entrance' ).find( ( p ) => p.slug === REVEAL_PRESET );
	const markOf = ( e ) => Object.keys( e.data ).find( ( k ) => REVEAL_MARKS.test( k ) );
	const byKey = new Map( revealing.filter( ( e ) => marked.has( e.key ) ).map( ( e ) => [ e.key, e ] ) );
	const siblings = ( e ) => [ ...byKey.values() ].filter( ( x ) => x.parentKey === e.parentKey );
	const drawnAsBlock = new Set( nodes.flatMap( ( n ) => [ n.node.draftRef?.tpl, n.node.loopCell?.tpl ] ).filter( Boolean ) );
	const tweens = new Map();
	const tweenOf = ( name ) => tweens.get( name ) ?? tweens.set( name, drawnReveal( name, reads?.records ) ).get( name );
	const ctx = { types: tokenTypes( schema ), tokens: clientTokens( look.snapshot ), palette: clientPalette( look.snapshot ), css: look.css, records: reads?.records, template: null };
	// The tween as this block's `entrance.base`, `delay` ms late; null when no entrance setting holds it.
	const tweenLayer = ( record, delay ) => ( record ? elementMotion( [ { ...record, delay_ms: delay, stagger: null } ], { mdb, ctx, target: 'root' } ).element.entrance?.base ?? null : null );
	const writeListStagger = ( node, block, step, mark ) => {
		const held = node.attributes?.sgsMotion;
		if ( held?.stagger ) {
			out.notes.push( `${ refOf( node ) } ${ block }: already holds a stagger; kept` );
			return;
		}
		const doc = { ...( structuredClone( held ) || { v: 1 } ), stagger: { ...step, perRow: false } };
		const verdict = validateMotionWrite( doc, schema );
		const where = { node: refOf( node ), block, slot: '' };
		if ( ! verdict.valid ) {
			out.unmapped.push( { ...where, property: 'scroll reveal', value: `data-${ mark }`, reason: `sgsMotion refused: ${ verdictProblems( verdict ).join( '; ' ) }` } );
			return;
		}
		const { before, after } = setAttr( node, { attr: 'sgsMotion', value: doc } );
		out.writes.push( { ...where, prop: `scroll reveal (data-${ mark }): the list's step between cards`, attr: 'sgsMotion', before, after, widths: [], how: 'reveal-mark' } );
	};
	for ( const n of nodes ) {
		// A product tile's card is read at the card it mounts; the mark may be on the tile's own cell (`loopCell`, lib/skeleton-propose.mjs).
		const key = n.node.draftRef?.tpl;
		const own = [ key, n.node.loopCell?.tpl ].map( ( k ) => k && byKey.get( k ) ).find( Boolean );
		// The marked elements this block prints as its own items: direct children of its draft element that are no block.
		const part = itemsPart( n.name );
		const items = ! own && part && key ? [ ...byKey.values() ].filter( ( e ) => e.parentKey === key && ! drawnAsBlock.has( e.key ) ) : [];
		if ( ! own && ! items.length ) {
			continue;
		}
		const node = flat[ n.index ];
		const ref = refOf( node );
		const where = { node: ref, block: n.name, slot: '' };
		const mark = markOf( own ?? items[ 0 ] );
		const refuse = ( reason ) => out.unmapped.push( { ...where, property: 'scroll reveal', value: `data-${ mark }`, reason } );
		if ( ! preset ) {
			refuse( `the framework holds no ${ REVEAL_PRESET } entrance preset` );
			continue;
		}
		if ( ! mdb.targetsOf( n.name ).some( ( t ) => 'root' === t.target ) ) {
			refuse( `the draft reveals this element on scroll and ${ n.name } has no motion target to hold an entrance` );
			continue;
		}
		const held = node.attributes?.sgsMotion;
		if ( held?.elements?.root?.entrance?.base || ( items.length && held?.stagger ) ) {
			out.notes.push( `${ ref } ${ n.name }: carries a reveal mark and already holds a ${ held.elements?.root?.entrance?.base ? 'root entrance' : 'stagger' }; kept` );
			continue;
		}
		const tween = tweenOf( mark );
		// The draft delays each marked element by its place among its marked siblings. A printed item's delay is the block's stagger.
		const stated = tween?.stagger ? staggerOf( { stagger: tween.stagger } ) : null;
		const step = stated && ! stated.refused ? stated : null;
		const at = own && step ? siblings( own ).indexOf( own ) : 0;
		// One card template drawn for a whole list cannot hold a delay per card: the list's block holds the step, and the card
		// states no delay of its own, so each printed card reads the one the server gives it.
		const eachCard = Boolean( n.node.eachRecord && own && step && siblings( own ).length > 1 );
		const holder = eachCard ? listHolder( n, nodes ) : null;
		const delay = step && ! holder ? Math.min( step.offset + step.step * at, step.cap ?? Infinity ) : 0;
		const fromDraft = tweenLayer( tween, delay );
		if ( items.length && ! fromDraft ) {
			refuse( `the draft reveals the ${ items.length } items ${ n.name } prints, and its code states no tween an entrance holds` );
			continue;
		}
		const doc = structuredClone( held && 'object' === typeof held ? held : { v: 1, elements: {} } );
		doc.v ??= 1;
		doc.elements ??= {};
		doc.elements.root = { ...( doc.elements.root || {} ), entrance: { ...( doc.elements.root?.entrance || {} ), base: fromDraft ?? { preset: REVEAL_PRESET, trigger: 'scroll', values: structuredClone( preset.values ) } } };
		if ( items.length && step ) {
			// One run over every item, as the draft counts them, not one run per row.
			doc.stagger = { apply: true, ...step, order: 'flatten' };
		}
		const verdict = validateMotionWrite( doc, schema );
		if ( ! verdict.valid ) {
			refuse( `sgsMotion refused: ${ verdictProblems( verdict ).join( '; ' ) }` );
			continue;
		}
		if ( eachCard && ! holder ) {
			refuse( `the draft delays each of this list's cards by ${ step.step }ms${ step.cap ? ` up to ${ step.cap }ms` : '' }; one card template is written for them all, and no block holding the list takes a stagger, so the step has no home` );
		}
		if ( holder ) {
			// One run over every card, as the draft counts them, not one run per row.
			writeListStagger( flat[ holder.index ], holder.name, step, mark );
		}
		const { before, after } = setAttr( node, { attr: 'sgsMotion', value: doc } );
		const what = fromDraft ? `the draft's own tween (${ tween.id })${ items.length ? ` on its ${ items.length } printed items` : '' }` : REVEAL_PRESET;
		out.writes.push( { ...where, prop: `scroll reveal (data-${ mark }): ${ what }`, attr: 'sgsMotion', before, after, widths: [], how: 'reveal-mark' } );
	}
	return out;
}
