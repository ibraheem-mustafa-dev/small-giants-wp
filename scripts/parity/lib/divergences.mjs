// Divergence ledger (GAP-CHECKLIST.md section 16, Spec 48 FR-47-5). A config may name a site's divergences.json
// (`divergences: '<path>'`, relative to the config file). Each entry records an intended difference:
//   { id, scope, node, path?, state, property, widths, expected: { value } | { rule }, reason, register: [ register item ids ], decided }
// A row matches an entry on node (its ref, its block, or '*'), state, property (or '*', every property) and width (and, when the entry names a `path`, the row's element path). A rule entry accepts the
// row; a value entry accepts it only while live shows that value, and otherwise reports the expected value as the
// row's draft side. An entry that names its `surfaces` is read on those surfaces only. An entry that names a `block` covers that
// block alone, there the element its `part` names (`*` the block and every part, none the block's own box). A part whose element
// carries no class of that name states the class in `on`, which also finds it inside another block's ref.
// The computed route's ledger (lib/ledger.mjs) shares `blockClass`, `OWN_BOX` and `partCovers`; the walker imports nothing from it.
import fs from 'fs';
import path from 'path';
import { sameValue } from './compare.mjs';
import { rulesTextColour } from './text-colour-ruling.mjs';

export function loadDivergences( cfgPath, cfg ) {
	if ( ! cfg.divergences ) {
		return [];
	}
	const file = path.resolve( path.dirname( cfgPath ), cfg.divergences );
	const entries = JSON.parse( fs.readFileSync( file, 'utf8' ) );
	if ( ! Array.isArray( entries ) ) {
		throw new Error( `${ file }: a divergences file is an array of entries` );
	}
	return entries.filter( ( e ) => ! e.surfaces || e.surfaces.includes( cfg.name ) );
}

// A block's slug as its root class: sgs/site-footer-row paints .sgs-site-footer-row, woocommerce/cart .wp-block-woocommerce-cart.
export const blockClass = ( slug ) => ( String( slug ).includes( '/' ) && ! /^sgs\//.test( slug ) ? `wp-block-${ String( slug ).replace( '/', '-' ) }` : `sgs-${ String( slug ).replace( /^sgs\//, '' ) }` );

// The names a block's own box goes by, as a setting's element.
export const OWN_BOX = [ '', 'root', 'wrapper' ];

// Whether an entry's `part` covers an element of its block: an entry naming no part covers the block's own box only, `*` the box
// and every part, a name that part alone (a slot written in words is covered by any one of its words).
export function partCovers( ruled, part ) {
	const at = String( part ?? '' ).toLowerCase();
	if ( '*' === ruled ) {
		return true;
	}
	if ( ! ruled ) {
		return OWN_BOX.includes( at );
	}
	const name = String( ruled ).toLowerCase();
	return at === name || at.split( /\s+/ ).includes( name );
}

// Whether an entry naming a `block` covers the row's element: { block (root class), path (elementPath) or part (a slot name) }.
function blockOk( e, diff ) {
	if ( ! e.block ) {
		return true;
	}
	const steps = String( diff.path ?? '' ).split( ' > ' ).map( ( s ) => s.replace( /:nth-of-type\(\d+\)$/, '' ) );
	if ( e.on && steps.includes( `.${ e.on }` ) ) {
		return true;
	}
	if ( blockClass( e.block ) !== diff.block ) {
		return false;
	}
	if ( undefined !== diff.part ) {
		return partCovers( e.part, diff.part );
	}
	return '*' === e.part || ( e.part ? steps.some( ( s ) => s.endsWith( `__${ e.part }` ) ) : '' === ( diff.path ?? '' ) );
}

export function divergenceFor( entries, ctx, diff ) {
	// state 'hover' matches hover rows (the hover end state); any other state names the walker state.
	const stateOk = ( e ) => '*' === e.state || ( 'hover' === e.state ? 'hover' === diff.kind : e.state === ctx.state );
	// A pseudo layer's row (diff.pseudo) matches only an entry naming that layer (e.pseudo), and an element's entry only
	// the element's own rows.
	// An entry with a `path` (FR-48-9) covers only the row on that element path and wins over a path-less entry.
	const hits = entries.filter( ( e ) => stateOk( e ) &&
		( e.pseudo ?? null ) === ( diff.pseudo ?? null ) &&
		( e.textColour ? rulesTextColour( e, { property: diff.key, draft: diff.draft, live: diff.live } ) : '*' === e.property || e.property === diff.key ) &&
		( ! e.widths || e.widths.includes( ctx.width ) ) &&
		( undefined === e.path || e.path === diff.path ) &&
		( '*' === e.node || e.node === diff.ref || ( diff.block && e.node.includes( '/' ) && blockClass( e.node ) === diff.block ) ) &&
		blockOk( e, diff ) );
	return hits.find( ( e ) => undefined !== e.path ) || hits[ 0 ] || null;
}

// Judges one row against the ledger: returns the accept reason, or null with the row's draft swapped for the
// expected value when a value entry does not hold. Every covered row carries `decided: { id, value }`, the value a
// settings writer must hold there: a value entry's decided value, or for a rule entry what live shows (accepted as it
// is). The draft side stays a plain value, so anything parsing it reads the decided value.
// A box row's decided value is a number of pixels (a size or a position), compared within the box tolerance; every
// other row's is a CSS value string, compared as the walker compares styles.
const holds = ( diff, expected, pxTol, boxTol ) => ( 'number' === typeof expected || 'number' === typeof diff.live
	? Math.abs( Number( expected ) - Number( diff.live ) ) <= boxTol
	: sameValue( diff.key, expected, diff.live, pxTol ) );

export function judgeDivergence( entries, ctx, diff, pxTol, boxTol = 2 ) {
	const e = divergenceFor( entries, ctx, diff );
	if ( ! e ) {
		return null;
	}
	if ( e.expected?.rule ) {
		diff.decided = { id: e.id, rule: e.expected.rule, value: diff.live };
		return `${ e.id } (${ e.expected.rule }): ${ e.reason }`;
	}
	diff.decided = { id: e.id, value: e.expected.value };
	if ( holds( diff, e.expected.value, pxTol, boxTol ) ) {
		return `${ e.id } (value ${ e.expected.value }): ${ e.reason }`;
	}
	diff.draft = e.expected.value;
	return null;
}
