// What a value Fill writes on a part of a block gives the parts below it (Spec 48 FR-48-117). An inherited property (font family,
// colour, size, line height, letter spacing) a setting paints on one part of a block reaches every element inside that part. Fill judged
// each part against what the node's own root shows, read before the pass wrote anything, so a trailing icon sitting in a link whose
// font the pass had just written was judged equal to the root's font and its own setting (`itemTrailingIconFontFamily`) was never
// written: the clone showed the link's font on the icon.
//
// `st.shownParts` holds, per node and property, the value each part paints once Fill writes it, keyed by the part's painted path with
// its :nth-of-type steps dropped (a setting paints every item, not only the one read). The baseline of an inherited property
// (lib/fill-resolve-state.mjs::baselineSourceFn, source `part-written`) takes the nearest part above the slot that holds one. A part
// is judged after the inherited properties of the parts above it (lib/fill-resolve.mjs::fillTree runs those ahead of the part's turn when the skeleton lists it first), so the order the skeleton lists them in never decides the verdict.
import { LOOSE } from './slot-key.mjs';

const STEPS = ( slot ) => String( slot ?? '' ).split( /\s*>\s*/ ).filter( Boolean );

// The part paths a setting paints, or the slot the write was resolved at where the record names none. The root ('') is left out: its
// value is the node's shown value (st.shown), and a part below it reads that.
function paintedPaths( cal, attr, fallback ) {
	const s = cal?.settings?.[ attr ];
	return ( s?.slots ?? [ s?.slot ?? fallback ] ).filter( ( p ) => 'string' === typeof p && '' !== p && ! p.includes( '::' ) ).map( LOOSE );
}

// Records what the kept writes of an inherited property paint on parts. `draft`: { width: value } read at the element; `widths`: the
// widths the write answers (lib/fill-resolve-element.mjs::answeredWidths); `res`: the resolver's written result with its kept writes.
// The first value recorded for a part stands, as the first write to a setting does (lib/fill-resolve-element.mjs::ownerKeeps).
export function recordPartPaint( { st, rec, cal, prop, draft, widths, res } ) {
	const byPath = ( ( st.shownParts ??= new Map() ).get( `${ rec.index }|${ prop }` ) ?? new Map() );
	for ( const w of res.writes || [] ) {
		for ( const path of paintedPaths( cal, w.attr, res.slot ) ) {
			const held = byPath.get( path ) ?? {};
			for ( const width of widths ) {
				undefined !== draft[ width ] && undefined === held[ width ] && ( held[ width ] = draft[ width ] );
			}
			Object.keys( held ).length && byPath.set( path, held );
		}
	}
	byPath.size && st.shownParts.set( `${ rec.index }|${ prop }`, byPath );
}

// The value the nearest part above `slot` shows for an inherited property at a width, as { value, depth } (the depth is the number of
// steps of the part's path), or undefined where no part above it holds one. A line height is carried as its ratio of the part's font
// size to the font size of the element it is read for (`ownFontPx`), as lib/fill-resolve-state.mjs::shownAt carries the root's.
export function partWritten( { st, index, prop, slot, width, ownFontPx } ) {
	const held = st.shownParts?.get( `${ index }|${ prop }` );
	if ( ! held ) {
		return undefined;
	}
	const steps = STEPS( LOOSE( slot ) );
	for ( let depth = steps.length - 1; depth >= 1; depth-- ) {
		const path = steps.slice( 0, depth ).join( ' > ' );
		const v = held.get( path )?.[ width ];
		if ( undefined === v ) {
			continue;
		}
		if ( 'line-height' !== prop || ! ownFontPx ) {
			return { value: v, depth };
		}
		const fs = parseFloat( st.shownParts.get( `${ index }|font-size` )?.get( path )?.[ width ] ?? st.shown?.get( `${ index }|font-size` )?.[ width ] );
		return { value: fs ? `${ Math.round( ( parseFloat( v ) / fs ) * ownFontPx * 100 ) / 100 }px` : v, depth };
	}
	return undefined;
}

// The node's other targets whose part sits above `target`'s, nearest last: every one whose path, positions dropped, is the start of
// the target's. The root (slot '') is no part here: what it shows is the node's shown value.
export function partsAbove( targets, target ) {
	const mine = LOOSE( target.slot );
	return targets.filter( ( t ) => t !== target && '' !== LOOSE( t.slot ) && mine.startsWith( `${ LOOSE( t.slot ) } > ` ) ).sort( ( a, b ) => STEPS( a.slot ).length - STEPS( b.slot ).length );
}
