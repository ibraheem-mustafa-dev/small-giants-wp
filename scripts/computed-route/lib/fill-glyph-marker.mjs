// A block's leading marker layer (`::before`, lib/skeleton-conserve-slots.mjs::LEADING_LAYER) paints its colour as a background
// (the label's `dotColour` is a `background-color`, cut to a dot, a line or an icon mask). Where the draft draws that marker as a
// glyph (an <svg> the layer's finder lands on: lib/skeleton-drawn-lead.mjs), the svg's own `background-color` is transparent and
// says nothing about the colour it shows: the glyph's colour is its painted fill, else its stroke, with currentColor resolved
// to the element's colour (read in the page as `glyphColour`, lib/fill-read-collect.mjs, because Fill's read leaves out the walker's
// `icon-*` properties). So for such a target the read's
// `background-color` is the glyph's painted colour; a glyph that paints nothing leaves no `background-color` in the read, so the
// block keeps its own default rather than a transparent one. The declared read and the sweep drop the svg's background too.
import { LEADING_LAYER } from './skeleton-conserve-slots.mjs';

const BACKGROUNDS = [ 'background-color', 'background' ];

// result: readDraft's result ({ widths, declared, sweep }); jobs: fill-read.mjs::jobsFor's jobs. Changes the result in place.
export function glyphMarkerColour( result, jobs ) {
	const ids = jobs.filter( ( j ) => ! j.root && LEADING_LAYER === j.slot ).map( ( j ) => j.id );
	for ( const id of ids ) {
		for ( const by of Object.values( result.widths ) ) {
			const rec = by?.[ id ];
			if ( ! rec?.styles || ! rec.glyphColour ) {
				continue;
			}
			const colour = rec.glyphColour;
			colour && 'none' !== colour ? ( rec.styles[ 'background-color' ] = colour ) : delete rec.styles[ 'background-color' ];
			for ( const w of Object.keys( result.declared || {} ) ) {
				BACKGROUNDS.forEach( ( p ) => result.declared[ w ]?.[ id ] && delete result.declared[ w ][ id ][ p ] );
			}
			delete result.sweep?.[ id ]?.[ 'background-color' ];
		}
	}
	return result;
}
