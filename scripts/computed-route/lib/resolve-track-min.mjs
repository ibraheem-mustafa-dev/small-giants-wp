// A derived record places two settings on the grid-template-columns of one Woo block: a track count (`count` form) and a track
// minimum (`min` form, the smallest a card shrinks to before the row wraps; lib/setting-record-host.mjs). Which of them a draft
// grid gives is told by the draft's own declared tracks: `repeat(auto-fill|auto-fit, minmax(<length>, 1fr))` is a minimum, any
// other list is a count. So of the derived rows tied on the property, the minimum is a candidate only where the draft declares
// that form at a width it states (`minmax(220px, 1fr)` or `minmax(min(100%, 220px), 1fr)`), and the count only where it does not; the minimum is written as the declared length per device.
// Other rows (a setting of a record that has no `min` form) are never touched.
const AUTO = /^repeat\(\s*auto-(?:fill|fit)\s*,\s*minmax\(\s*(?:min\(\s*100%\s*,\s*)?(\d+(?:\.\d+)?)px/i;
const TIERS = [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ];

// The declared minimum of an auto-fill or auto-fit track list, or null.
export const autoMin = ( declared ) => {
	const n = AUTO.exec( String( declared ?? '' ).trim() )?.[ 1 ];
	return undefined === n ? null : `${ Number( n ) }px`;
};

const formsOf = ( calibration, row ) => calibration?.settings?.[ row.attr_name ]?.forms || [];

// { rows } the candidate rows left after the form rule, or { write } the minimum setting's write when the draft declares one.
export function trackMinTie( { rows, calibration, declaredForm = {} } ) {
	const derived = rows.filter( ( r ) => calibration?.settings?.[ r.attr_name ]?.derived );
	const mins = derived.filter( ( r ) => formsOf( calibration, r ).includes( 'min' ) );
	if ( ! mins.length ) {
		return { rows };
	}
	const stated = TIERS.filter( ( [ , w ] ) => undefined !== declaredForm[ w ] );
	const auto = stated.filter( ( [ , w ] ) => autoMin( declaredForm[ w ] ) );
	if ( ! auto.length || 1 !== mins.length ) {
		return { rows: rows.filter( ( r ) => ! mins.includes( r ) ) };
	}
	const value = {};
	let above;
	for ( const [ tier, w ] of stated ) {
		const min = autoMin( declaredForm[ w ] ) ?? above;
		if ( undefined !== min && ( 'desktop' === tier || min !== above ) ) {
			value[ tier ] = min;
		}
		above = min;
	}
	// The draft's tracks give a minimum, so the count has nothing to write (the caller writes this and stops).
	return { write: { attr: mins[ 0 ].attr_name, value, merge: 'deep' } };
}
