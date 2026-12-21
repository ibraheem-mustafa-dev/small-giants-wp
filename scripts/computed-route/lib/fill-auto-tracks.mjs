// The draft's own auto-fill or auto-fit track list on one element (Spec 48 FR-48-8). A grid the draft declares as
// `repeat(auto-fill, minmax(150px, 1fr))` has as many columns as fit at each width, and the count flips at widths no
// read width sees. Fill reads the grid at 375, 768 and 1440 (and sweeps it every 16px), so a column-count setting or a
// ladder of pixel windows can only follow it to within a sweep step; the declared list itself is exact at every width, as the
// draft's browser works it out, wherever the box it fills is as wide as the draft's. Returns the declared list when the draft
// declares the same one at every read width the element is drawn at, else null.
import { READ_WIDTHS } from './fill-read.mjs';

const AUTO_LIST = /^repeat\(\s*auto-(?:fill|fit)\s*,[^;{}]*\)$/i;
const squash = ( v ) => String( v ).replace( /\s+/g, ' ' ).trim();

export function autoTrackList( { reads, target, widths = READ_WIDTHS } ) {
	const seen = widths.filter( ( w ) => reads?.widths?.[ w ]?.[ target.id ] && ! reads.widths[ w ][ target.id ].missing );
	const lists = seen.map( ( w ) => reads.declared?.[ w ]?.[ target.id ]?.[ 'grid-template-columns' ] );
	if ( ! seen.length || lists.some( ( l ) => undefined === l || ! AUTO_LIST.test( squash( l ) ) ) ) {
		return null;
	}
	const first = squash( lists[ 0 ] );
	return lists.every( ( l ) => squash( l ) === first ) ? first : null;
}
