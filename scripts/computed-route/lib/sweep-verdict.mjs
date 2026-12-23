// What `sweep-matrix.mjs --check` fails on besides an unread cell: a difference a visitor would notice that the client's accepted list
// (sites/<client>/build/qa/divergences.json) does not hold. Three kinds are differences: a visible row on the surface itself (lib/sweep-visible.mjs, not
// `outside`, not under a technical rule), a hover, focus or pressed row of a paired element (rankLedgerRows' `hover`), and a movement row: an entrance
// (ledger.motion) or a press, scroll, paint or line row of tools/act-check.mjs. Pure.
//
// An accepted entry for one of these names what the row says, not a block: { id, scope (or surfaces), node: 'seen', seen: '<the row's label>', state ('*' or the
// row's state), property (the row's prop, or `missing` / `extra`, or '*'), widths?, expected: { rule } or { value: '<what the clone shows>' }, reason, decided }.
// `node: 'seen'` matches no element, so the walker, Fill and the applier pass it by.
import { rowKey, noticedLine } from './sweep-visible.mjs';

export const SEEN_NODE = 'seen';

const surfaceHit = ( e, surface ) => ( e.surfaces ? e.surfaces.includes( surface ) : String( e.scope ?? '' ).split( /\s+/ ).some( ( s ) => s === surface || '*' === s ) );

// The entry that accepts a row ({ surface, state, label, prop?, what?, live, widths }), or null. Every width the row shows at must be one the entry names.
export function acceptedSeen( entries, row ) {
	const prop = row.prop ?? row.what;
	return ( entries || [] ).find( ( e ) => e.seen === row.label && surfaceHit( e, row.surface ) &&
		( '*' === ( e.state ?? '*' ) || e.state === row.state ) && ( '*' === e.property || e.property === prop ) &&
		( ! e.widths || ( row.widths || [] ).every( ( w ) => e.widths.includes( w ) ) ) &&
		( 'rule' in ( e.expected ?? {} ) || String( e.expected?.value ) === String( row.live ) ) ) ?? null;
}

const said = ( e ) => `${ e.id } (${ e.expected?.rule ?? `value ${ e.expected?.value }` }): ${ e.reason }`;

// The reading (sweep-matrix.mjs) with the rows the accepted list holds moved from `noticed` and `motion` to `accepted`.
export function splitAccepted( reading, entries ) {
	const accepted = [ ...( reading.accepted || [] ) ];
	const keep = ( row ) => {
		const e = row.outside || row.technical ? null : acceptedSeen( entries, row );
		e && accepted.push( { ...row, ruling: said( e ) } );
		return ! e;
	};
	return { ...reading, noticed: ( reading.noticed || [] ).filter( keep ), motion: ( reading.motion || [] ).filter( keep ), accepted };
}

// The movement rows of one surface's ledger.json (`motion`: { [width]: { rows } }), one per block and difference with the widths it shows at.
export function motionRows( surface, ledger ) {
	const by = new Map();
	for ( const [ width, m ] of Object.entries( ledger.motion || {} ) ) {
		for ( const r of m.rows || [] ) {
			const key = `${ r.key }|${ r.live }`;
			const had = by.get( key ) ?? by.set( key, { surface, state: 'entrance', label: r.key, prop: 'entrance', draft: r.draft, live: r.live, widths: [] } ).get( key );
			had.widths.push( Number( width ) );
		}
	}
	return [ ...by.values() ];
}

export const motionLine = ( r ) => `- ${ r.label }: draft ${ r.draft }, clone ${ r.live } [${ r.widths.join( '/' ) }]`;

// The open differences, each said once however many surfaces and states show it: [ { surface, line } ].
export function openDifferences( reading ) {
	const found = new Map();
	const add = ( key, surface, line ) => found.has( key ) || found.set( key, { surface, line } );
	( reading.noticed || [] ).filter( ( r ) => ! r.outside && ! r.technical ).forEach( ( r ) => add( rowKey( r ), r.surface, noticedLine( r ) ) );
	( reading.hover || [] ).forEach( ( r ) => add( `hover|${ r.ref ?? r.draftKey }|${ r.slot }|${ r.key }|${ JSON.stringify( [ r.draft, r.live ] ) }`, r.surface, `${ r.ref ?? r.draftKey } ${ r.key } (${ r.state }): ${ r.draft } -> ${ r.live }` ) );
	( reading.motion || [] ).forEach( ( r ) => add( `motion|${ r.label }|${ r.draft }|${ r.live }`, r.surface, motionLine( r ) ) );
	return [ ...found.values() ];
}

// The verdict `--check` gives: { open, missing, passed, line }.
export function verdict( reading, missing ) {
	const open = openDifferences( reading ).length;
	const passed = ! open && ! missing;
	return { open, missing, passed, line: passed ? 'CHECK PASSED: every cell was read and no difference is outside the accepted list.' : `CHECK FAILED: ${ open } difference${ 1 === open ? '' : 's' } not on the accepted list, ${ missing } cell${ 1 === missing ? '' : 's' } not read.` };
}
