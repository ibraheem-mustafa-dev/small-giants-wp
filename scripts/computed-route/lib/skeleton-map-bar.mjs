// The address bar a draft lays over the foot of a map (Spec 48 FR-48-6, rules.mapPicture.addressBar). A link to a map whose box a
// drawn picture fills (rules.mapPicture) stands for sgs/business-info's map display; when a child of that link spans the link's
// width, ends at its foot and holds an address (a UK postcode), the draft shows the business's address with a short link beside it
// ("644 Washwood Heath Rd, B8 2HQ" and "Directions"), which the block prints under its map when `mapAddressBar` is on
// (`mapAddressText` holds the draft's wording of the address, `mapDirectionsLabel` the link's words). The bar, its address and its link are parts of that block with settings of
// their own, so their elements are read at the parts' slots (rules.mapPicture.addressBar.parts). Pure: the link and the model
// in, the bar's facts out.

// `a` is the map link, `m` the skeleton model, `rule` rules.mapPicture.addressBar, `isAddress(text)` the address test
// (siteInfoPatterns.address). Returns { bar, label, address, link, over }, or null when the link holds no bar: the bar element;
// the link's words or null; the element holding the address and the link's element (null when the bar's own text holds one); and
// whether the bar lies over the drawn picture.
import { judgedWidth } from './per-width.mjs';

export function mapBar( a, { m, rule, isAddress } ) {
	const w = judgedWidth( a );
	const box = a.box?.[ w ];
	if ( ! rule || ! box ) {
		return null;
	}
	const inside = ( e ) => m.kids( e ).flatMap( ( k ) => [ k, ...inside( k ) ] );
	const atFoot = ( e ) => {
		const b = e.box?.[ w ];
		return !! b && Math.abs( b.y + b.h - ( box.y + box.h ) ) <= rule.edgeTolerance && b.w >= box.w * rule.minWidthShare;
	};
	const holdsAddress = ( e ) => [ e, ...inside( e ) ].some( ( x ) => isAddress( m.words( x ) ) );
	const bar = m.kids( a ).find( ( k ) => ! [ 'svg', 'img' ].includes( k.tag ) && atFoot( k ) && holdsAddress( k ) );
	if ( ! bar ) {
		return null;
	}
	const within = inside( bar );
	const link = within.find( ( x ) => {
		const w = m.words( x );
		return w && ! isAddress( w ) && w.split( /\s+/ ).length <= rule.maxLabelWords;
	} );
	const address = within.find( ( x ) => isAddress( m.words( x ) ) );
	const top = bar.box[ w ].y;
	const over = inside( a ).some( ( x ) => [ 'svg', 'img' ].includes( x.tag ) && x !== bar && ! within.includes( x ) && x.box?.[ w ] && x.box[ w ].y + x.box[ w ].h > top + rule.edgeTolerance );
	return { bar, label: link ? m.words( link ) : null, address: address || null, link: link || null, over };
}
