// The clone difference ledger's known noisy keys (lib/ledger-compare.mjs, lib/register-status.mjs): a row whose presence or label
// flips between two reads of one unchanged page, so a compare would show it gone or new and a register item mapped to it would
// flip between fixed and still. Each rule is named, says why, and is matched by a pure function; the churn each one covers was
// measured in repeat runs of one scratch copy (see its `seen`). A rule is added only for churn measured in two runs of one unchanged
// copy, never to quiet a row that moved between two builds. Pure functions.

// hover-relabel: a hover row of an element is read once. When the rest read catches the element hovering it is `hover`; when it does
// not, a state read of the same page (a click state: `gucci hover`, `accordion-open hover`) reads it and the row carries that
// state's label, since a state keeps only the rows the rest read does not show (lib/ledger-states.mjs::stateOnly). The element,
// property and values are the same; only the label differs.
export const NOISE_RULES = {
	'hover-relabel': {
		why: 'one hover row is read in the rest read in one run and in a click state in another: the label flips, the element, property and values do not',
		seen: 'a product page, Root/359#0 transform, 1440: `hover` against `gucci hover`, draft none, live matrix(1, 0, 0, 1, 0, -3), in two runs of one copy',
	},
	'grid-tracks-fractional': {
		why: 'a grid whose tracks are sized by their text resolves to fractional px that move with how the text was laid out when read; the row is there in one run and judged equal or absent in the next',
		seen: 'a help page, Root/43#0 grid-template-columns, 375: draft 165.891px 81.1094px against live 145.906px 101.094px in one run, no row in the next of the same copy',
	},
};

// grid-tracks-fractional: a computed track list (grid-template-columns or -rows) with a fractional px track on a side.
export const GRID_TRACKS = /^grid-template-(?:columns|rows)$/;
export const isFractionalTrackRow = ( row ) => GRID_TRACKS.test( String( row.property ?? row.key ?? '' ) ) && [ row.draft, row.live ].some( ( v ) => /\d\.\d+px/.test( String( v ?? '' ) ) );

// The hover label of a state: `hover` for `hover` and for `<surface state> hover`, null for any other state.
export const hoverLabel = ( state ) => ( /^(?:\S+ )*hover$/.test( String( state ?? '' ) ) ? 'hover' : null );

// The identity of a hover row with the surface state left out: surface, element, part, property, pseudo layer, width. Null for a row
// that is not a hover row.
export function hoverRelabelKey( row, width = row.width ) {
	if ( ! hoverLabel( row.state ) ) {
		return null;
	}
	const who = null === row.draftKey || undefined === row.draftKey ? `ref:${ row.ref ?? row.id ?? '' }` : row.draftKey;
	return [ row.surface, who, row.part ?? row.slot ?? '', row.property ?? row.key ?? '', row.pseudo ?? '', width ].join( '|' );
}

// Takes the rows gone and new between two runs (entries of lib/ledger-compare.mjs::entriesOf) and sets aside each pair that is one
// hover row under two labels with the same draft and live value, and each fractional track-list row read in one run only. Returns { gone, new, noisy: [ { rule, before, after } ] }.
export function splitNoise( gone, nw ) {
	const left = [ ...nw ];
	const keptGone = [];
	const noisy = [];
	for ( const g of gone ) {
		const k = hoverRelabelKey( g );
		const at = k ? left.findIndex( ( n ) => hoverRelabelKey( n ) === k && n.state !== g.state && String( n.draft ) === String( g.draft ) && String( n.live ) === String( g.live ) ) : -1;
		if ( -1 === at ) {
			keptGone.push( g );
			continue;
		}
		noisy.push( { rule: 'hover-relabel', before: g, after: left[ at ] } );
		left.splice( at, 1 );
	}
	// A fractional track list read in one run and absent in the other: neither gone nor new.
	const stillGone = [];
	for ( const g of keptGone ) {
		( isFractionalTrackRow( g ) ? noisy.push( { rule: 'grid-tracks-fractional', before: g, after: null } ) : stillGone.push( g ) );
	}
	const stillNew = [];
	for ( const n of left ) {
		( isFractionalTrackRow( n ) ? noisy.push( { rule: 'grid-tracks-fractional', before: null, after: n } ) : stillNew.push( n ) );
	}
	return { gone: stillGone, new: stillNew, noisy };
}
