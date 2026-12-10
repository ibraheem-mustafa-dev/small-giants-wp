// The address bar a draft lays over the foot of a map (Spec 48 FR-48-6, rules.mapPicture.addressBar). A link to a map whose box a
// drawn picture fills (rules.mapPicture) stands for sgs/business-info's map display; when a child of that link spans the link's
// width, ends at its foot and holds an address (a UK postcode), the draft shows the business's address with a short link beside it
// ("644 Washwood Heath Rd, B8 2HQ" and "Directions"), which the block prints under its map from Site Info when `mapAddressBar` is
// on (`mapDirectionsLabel` holds the link's words). Pure: the link and the model in, the bar's facts out.

// `a` is the map link, `m` the skeleton model, `rule` rules.mapPicture.addressBar, `isAddress(text)` the address test
// (siteInfoPatterns.address). Returns { bar, label } (the bar element; the link's words or null), or null when the link holds no bar.
export function mapBar( a, { m, rule, isAddress } ) {
	const box = a.box?.[ 1440 ];
	if ( ! rule || ! box ) {
		return null;
	}
	const inside = ( e ) => m.kids( e ).flatMap( ( k ) => [ k, ...inside( k ) ] );
	const atFoot = ( e ) => {
		const b = e.box?.[ 1440 ];
		return !! b && Math.abs( b.y + b.h - ( box.y + box.h ) ) <= rule.edgeTolerance && b.w >= box.w * rule.minWidthShare;
	};
	const holdsAddress = ( e ) => [ e, ...inside( e ) ].some( ( x ) => isAddress( m.words( x ) ) );
	const bar = m.kids( a ).find( ( k ) => ! [ 'svg', 'img' ].includes( k.tag ) && atFoot( k ) && holdsAddress( k ) );
	if ( ! bar ) {
		return null;
	}
	const word = inside( bar ).map( ( x ) => m.words( x ) ).find( ( w ) => w && ! isAddress( w ) && w.split( /\s+/ ).length <= rule.maxLabelWords );
	return { bar, label: word || null };
}
