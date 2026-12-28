// Reveal marks (Spec 48 FR-48-102, FR-38A-19): a draft element that carries a scroll-reveal mark (`data-reveal`, kept by the
// skeleton inventory as the element's `data`, lib/skeleton-inventory.mjs) is shown by the draft's own script as it scrolls into
// view, a mechanism no motion record describes (the script writes the element's inline style). Its block takes the
// framework's token entrance: the `entrance-fade-up` preset on the block's root, trigger `scroll`, its duration, easing and
// travel the client's `entrance` tokens (settings.custom.entrance). A block whose draft element carries no mark gets nothing,
// and a block that already holds a root entrance (a record or a sampled entrance wrote it) keeps it.
//
// A `data-` mark counts only when something reads it and the drawn element carries it: writing the attribute in markup plays
// nothing. `drawnCarries` is the second half, shared with the behaviours a script finds by a marker (lib/fill-motion.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { ownCopies } from './fill-rest-rotate.mjs';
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

// Writes the token entrance on every skeleton node whose draft element carries a reveal mark. nodes: skeletonNodes();
// flat: tree nodes by index; refOf: tree node to ref; inventory: the surface's skeleton inventory ({ elements: [ { key, data } ] },
// null: nothing written); mdb: lib/motion-db.mjs::motionDb; schema: the motion schema; reads: what reads a mark
// (markIsRead; null: every mark counts). Returns { writes, unmapped, notes }.
export function revealMarkWrites( { nodes, flat, refOf, inventory, mdb, schema, reads = null } ) {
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
	for ( const n of nodes ) {
		// A product tile's card is read at the card it mounts; the mark may be on the tile's own cell (`loopCell`, lib/skeleton-propose.mjs).
		const key = n.node.draftRef?.tpl;
		if ( ! [ key, n.node.loopCell?.tpl ].some( ( k ) => k && marked.has( k ) ) ) {
			continue;
		}
		const node = flat[ n.index ];
		const ref = refOf( node );
		const where = { node: ref, block: n.name, slot: '' };
		if ( ! preset ) {
			out.unmapped.push( { ...where, property: 'scroll reveal', value: 'data-reveal', reason: `the framework holds no ${ REVEAL_PRESET } entrance preset` } );
			continue;
		}
		if ( ! mdb.targetsOf( n.name ).some( ( t ) => 'root' === t.target ) ) {
			out.unmapped.push( { ...where, property: 'scroll reveal', value: 'data-reveal', reason: `the draft reveals this element on scroll and ${ n.name } has no motion target to hold an entrance` } );
			continue;
		}
		const held = node.attributes?.sgsMotion;
		if ( held?.elements?.root?.entrance?.base ) {
			out.notes.push( `${ ref } ${ n.name }: carries a reveal mark and already holds a root entrance; kept` );
			continue;
		}
		const doc = structuredClone( held && 'object' === typeof held ? held : { v: 1, elements: {} } );
		doc.v ??= 1;
		doc.elements ??= {};
		doc.elements.root = { ...( doc.elements.root || {} ), entrance: { ...( doc.elements.root?.entrance || {} ), base: { preset: REVEAL_PRESET, trigger: 'scroll', values: structuredClone( preset.values ) } } };
		const verdict = validateMotionWrite( doc, schema );
		if ( ! verdict.valid ) {
			out.unmapped.push( { ...where, property: 'scroll reveal', value: 'data-reveal', reason: `sgsMotion refused: ${ verdictProblems( verdict ).join( '; ' ) }` } );
			continue;
		}
		const { before, after } = setAttr( node, { attr: 'sgsMotion', value: doc } );
		out.writes.push( { ...where, prop: `scroll reveal (data-reveal): ${ REVEAL_PRESET }`, attr: 'sgsMotion', before, after, widths: [], how: 'reveal-mark' } );
	}
	return out;
}
