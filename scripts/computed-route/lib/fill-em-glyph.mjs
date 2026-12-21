// A glyph part the block draws one em square is sized by its font size (Spec 48 FR-48-6). The nav drawer's trailing icon is a box of
// `font-size` whose one svg fills it (`height: 1em; width: 1em`, the svg at 100%), so the setting that sets its size sets the part's
// font size, and the draft's glyph is read as its drawn svg: the ring a draft draws round an arrow holds an svg of 15px, and the ring's
// own font size (the button's 13.33px, inherited) says nothing of it. The part's font size reads as the width of the one svg the
// element holds, at each width where the svg is drawn square. data/glyph-parts.json `emBox` names the parts.
import fs from 'node:fs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

const PARTS = JSON.parse( fs.readFileSync( new URL( '../data/glyph-parts.json', import.meta.url ), 'utf8' ) ).parts;

// The data entry of the part a calibrated slot names (its last class step), or undefined where it is no em-box glyph part.
export const emBoxPart = ( block, slot ) => {
	const step = String( slot ?? '' ).split( /\s*>\s*|\s+/ ).filter( Boolean ).pop()?.replace( /^\./, '' ).replace( /:nth-of-type\(\d+\)$/, '' );
	return PARTS[ block ]?.[ step ]?.emBox;
};

// snaps: { width: read } of the element at `slot`. Returns { snaps, notes }: the reads with `font-size` set to the drawn svg's width.
export function emGlyphSize( { block, slot, snaps } ) {
	const entry = emBoxPart( block, slot );
	const notes = [];
	if ( ! entry ) {
		return { snaps, notes };
	}
	const out = Object.fromEntries( Object.entries( snaps ).map( ( [ w, s ] ) => {
		const size = s?.svg?.size;
		if ( 1 !== s?.glyphs || ! size || ! ( size.w > 0 ) || Math.abs( size.w - size.h ) > PX_TOL ) {
			return [ w, s ];
		}
		notes.push( `at ${ w }: the draft draws this glyph ${ size.w }px square, so its font size is ${ size.w }px (${ entry.setting } sizes the part's em box)` );
		return [ w, { ...s, styles: { ...s.styles, 'font-size': `${ size.w }px` } } ];
	} ) );
	return { snaps: out, notes };
}
