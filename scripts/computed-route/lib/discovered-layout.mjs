import { appliesIn } from './css-equivalence/inert.mjs';
import { hasValue } from './discovered-reads.mjs';

// Which discovered values may answer a row (lib/resolve.mjs::resolveDiscovered, lib/css-equivalence/effect.mjs::discoveredWrite). A
// discovered setting's value that records a layout effect (display, flex-direction or grid tracks on any element) is a layout mode:
// it answers a layout row and no other. An option picker's `tile` style draws a cocoa border and a 44px minimum height and also turns its
// options into a one-column grid, so neither the border nor the height row may be answered by it (Mama's Help chips, 2026-11-19).

// The properties a layout mode may answer.
export const LAYOUT_ROW = /^(?:display|flex(?:-[a-z]+)?|grid(?:-[a-z]+)*|gap|row-gap|column-gap|justify-[a-z]+|align-[a-z]+|place-[a-z]+|order|position|float)$/;
// The recorded effects that mark a value as a layout mode.
export const LAYOUT_EFFECTS = [ 'display', 'flex-direction', 'grid-template-columns', 'grid-template-rows' ];

// Whether a discovered value (`props`: the setting's recorded effects by property) may answer a row for `prop`.
export const mayAnswer = ( props, value, prop ) => LAYOUT_ROW.test( prop ) || ! LAYOUT_EFFECTS.some( ( l ) => hasValue( props?.[ l ], value ) );

// The properties that say where a box places its children: they are judged by the axis they give (childAxis), never by name.
export const AXIS_PROPS = [ 'display', 'flex-direction', 'grid-template-columns' ];
// A display's kind: flex, grid or other ('inline-flex' is flex).
export const displayKind = ( d ) => ( /(?:^|[-\s])flex$/.test( String( d ).trim() ) ? 'flex' : /(?:^|[-\s])grid$/.test( String( d ).trim() ) ? 'grid' : 'other' );

// How many column tracks a grid-template-columns value lays out: 0 for none, a `repeat( n, ... )` counted n times its tracks, an
// automatic repeat (auto-fill, auto-fit) as several; line names never count.
export function columnTracks( value ) {
	const v = String( value ?? '' ).trim();
	if ( '' === v || 'none' === v ) {
		return 0;
	}
	let n = 0;
	let depth = 0;
	let token = '';
	const flush = () => {
		const t = token.trim();
		token = '';
		if ( ! t || t.startsWith( '[' ) ) {
			return;
		}
		const rep = /^repeat\(\s*([^,]+),(.*)\)$/.exec( t );
		n += rep ? ( /^\d+$/.test( rep[ 1 ].trim() ) ? Number( rep[ 1 ].trim() ) * Math.max( 1, columnTracks( rep[ 2 ] ) ) : 2 ) : 1;
	};
	for ( const ch of v ) {
		depth += '(' === ch || '[' === ch ? 1 : ')' === ch || ']' === ch ? -1 : 0;
		if ( /\s/.test( ch ) && 0 === depth ) {
			flush();
		} else {
			token += ch;
		}
	}
	flush();
	return n;
}
// Where a box places its children: 'row' (side by side) or 'column' (stacked). A flex box by its direction, a grid by its
// column tracks (more than one is a row), any other box stacks them. null where the display, a flex box's direction or a grid's
// columns are unknown, or the box draws none (display none or contents).
export function childAxis( display, direction, columns ) {
	const d = String( display ?? '' ).trim();
	if ( '' === d || 'none' === d || 'contents' === d ) {
		return null;
	}
	if ( 'flex' === displayKind( d ) ) {
		return undefined === direction || null === direction || '' === direction ? null : ( String( direction ).startsWith( 'column' ) ? 'column' : 'row' );
	}
	if ( 'grid' === displayKind( d ) ) {
		return undefined === columns || null === columns || '' === columns ? null : ( columnTracks( columns ) > 1 ? 'row' : 'column' );
	}
	return 'column';
}

// Whether a discovered value contradicts the layout the draft draws on one element at one width, through what it records on the
// element's display, flex-direction or grid tracks (LAYOUT_EFFECTS), so its fit on a row is no answer (a client's mega panels,
// 2026-12-09: the panel style `minimal` paints the band's flex-wrap nowrap and also turns its row into a column; `cards` paints it
// by making the band a grid, where flex-wrap paints nothing). It contradicts where
//   - it places the element's children on another axis than the draft (childAxis); or
//   - on the row's own element (`own`), its display differs from the draft's and the row's property applies to no box of that
//     display (lib/css-equivalence/inert.mjs::appliesIn): the value matches only with a value that paints nothing. A row on an
//     axis property (display, flex-direction, grid columns) is judged by the axis alone.
// `draft( property )` is what the draft draws on the element, `mine( property )` what the value paints there (its recorded
// effect, else the element's default paint). An element whose display or axis property the draft does not state is not judged.
export function layoutContradicts( { prop, own, draft, mine } ) {
	const want = childAxis( draft( 'display' ), draft( 'flex-direction' ), draft( 'grid-template-columns' ) );
	const got = childAxis( mine( 'display' ), mine( 'flex-direction' ), mine( 'grid-template-columns' ) );
	if ( want && got && want !== got ) {
		return true;
	}
	const shown = mine( 'display' );
	return own && ! AXIS_PROPS.includes( prop ) && undefined !== shown && undefined !== draft( 'display' ) && displayKind( shown ) !== displayKind( draft( 'display' ) ) && false === appliesIn( prop, { display: String( shown ) } ).applies;
}

// Whether a discovered value is the look the draft draws, judged on the other properties it records on the row's own element:
// a mode value (a tab style, a card style) paints several properties at once, and a match on the row's property alone proves
// nothing, since a different look can paint the same value there (`boxed` and the default underline both paint border-bottom-style
// solid on a tab, and boxed also draws a white 1px-bordered box where the draft draws a 2px bottom border and no ground). `matched`
// counts the draft's other properties the value paints at the draft's value; `contradicted` counts those it records differently at
// some width the draft states (a property the value records nothing for says nothing either way). The row's own
// property is one more match, so the value is outvoted, and answers no row, when the draft contradicts it more often than it agrees.
export const outvoted = ( matched, contradicted ) => contradicted > matched + 1;

// Whether another setting of the block already writes `p2` on the row's element at the draft's value (its enumReads: sgs/trust-bar's
// flexWrap nowrap on the root): it is written by that setting whichever value `attr` takes, so `p2` is no evidence for or against a
// value of `attr`. `pw` is the draft's { width: value } of `p2`; `fits( values, pw )` whether recorded values equal them; `lp` the
// slot key. The twin of lib/resolve.mjs::resolveDiscovered's heldBySetting, which adds shownThrough, and of lib/css-equivalence/
// effect.mjs::discoveredWrite's.
export const heldElsewhere = ( { calibration, slot, lp, attr, p2, pw, fits } ) => Object.keys( pw ).length > 0 && Object.entries( calibration?.settings || {} ).some( ( [ other, s ] ) => other !== attr
	&& ( s?.slots || [ s?.slot ] ).map( lp ).includes( lp( slot ) )
	&& Object.values( s?.enumReads || {} ).some( ( reads ) => reads?.[ p2 ] && fits( reads[ p2 ], pw ) ) );
