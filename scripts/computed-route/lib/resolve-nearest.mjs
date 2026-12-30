// The tie rule for settings that all paint one property on one element (lib/resolve.mjs::resolve). The setting record lists every
// element a setting changes (its `slots`, and the elements its inherited value reached, `reaches`), so a setting
// on an ancestor (a button width a bar's percentage follows, a nav colour a bar inherits) ties with the setting on the
// element itself or on its nearest ancestor. The setting whose own element (the record's `slot`, its home) is the read
// element, or the nearest ancestor of it, is the one that paints it: a value set further up reaches the element only
// through the nearer one. The tie breaks only when every tied setting's home is the element or one of its ancestors and
// one home is deeper than every other setting's; any other tie stays ambiguous.

// Whether the element at path `home` is the element at `slot` or one of its ancestors (paths are calibration's
// `.a > .b > .c` element paths from the block root ''); an undefined home (an uncalibrated setting) encloses nothing.
export function encloses( home, slot ) {
	return home === slot || '' === home || slot.startsWith( `${ home } ` );
}

const depth = ( p ) => ( '' === p ? 0 : p.split( /\s*>\s*|\s+/ ).length );

// The tied rows whose home is nearest the read element (lib/resolve.mjs::resolve still refuses two settings there), or
// null when no row's home can be compared. rows: the tied rows (attr_name, tier_shape); homeOf: row -> its calibrated home path,
// undefined when calibration has none; slot: the read element.
export function nearestHome( rows, homeOf, slot ) {
	const homes = rows.map( ( r ) => homeOf( r ) );
	if ( homes.some( ( h ) => ! encloses( h, slot ) ) ) {
		return null;
	}
	const deepest = Math.max( ...homes.map( depth ) );
	const at = rows.filter( ( r, i ) => depth( homes[ i ] ) === deepest );
	return at;
}

// Two settings can name their own element (`css_element`) on parts the block keeps apart while one placement set holds the
// other's: a note box's own padding (the textarea) beside a fields' padding (the inputs and the textarea). The setting whose
// placed parts are a strict subset of every rival's parts paints only what they share, so it is the narrower home.
// Settings naming one element between them are left to the other tie rules.
// rows: the settings a tie leaves (a flat tier row counts as its base setting); partsOf: base name -> Set of placed parts.
// Returns the winning setting's rows, else every row.
export function narrowestParts( rows, partsOf ) {
	const base = ( r ) => ( 'flat_sibling' === r.tier_shape ? r.attr_name.replace( /(Tablet|Mobile)$/, '' ) : r.attr_name );
	const names = [ ...new Set( rows.map( base ) ) ];
	const elements = new Set( rows.map( ( r ) => r.css_element ) );
	if ( names.length < 2 || ! rows.every( ( r ) => r.css_element ) || elements.size < names.length ) {
		return rows;
	}
	const parts = names.map( partsOf );
	const inside = ( a, b ) => a.size > 0 && a.size < b.size && [ ...a ].every( ( part ) => b.has( part ) );
	const won = names.filter( ( name, i ) => parts.every( ( other, j ) => i === j || inside( parts[ i ], other ) ) );
	return 1 === won.length ? rows.filter( ( r ) => base( r ) === won[ 0 ] ) : rows;
}
