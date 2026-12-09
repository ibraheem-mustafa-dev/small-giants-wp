// The tie rule for settings that paint one property on one element in different modes of the block (lib/resolve.mjs::resolve). A
// block that draws one element two ways (a basket trigger drawn as an icon button or as a pill) gives each way its own settings, and
// prints only those of the way it is drawn: the framework database names the way on each setting (`css_element`) with the same word
// the block's choice setting lists (`enum_values`). A tied setting named for a value the node does not hold on any device
// paints nothing on it, so the tie goes to the others. Never a block, setting or mode name: the database's own words decide.
const listOf = ( text ) => {
	try {
		const v = JSON.parse( text );
		return Array.isArray( v ) ? v.filter( ( x ) => 'string' === typeof x && '' !== x ) : [];
	} catch {
		return [];
	}
};

// The device each read width stands for, and the choice setting that holds its way of drawing: a Tablet or Mobile sibling left
// empty takes the way of the device above it.
const TIERS = { 1440: [ '' ], 768: [ 'Tablet', '' ], 375: [ 'Mobile', 'Tablet', '' ] };

// The tied rows (attr_name, css_element) the node's modes draw, or `rows` unchanged when no choice of the block tells them apart or
// none would remain. current: the node's settings, an unset one holding its stored default; a choice's Tablet and Mobile
// settings are rows of their own with the same values. `widths` (the widths the value was read at): a way is drawn when the
// device of one of those widths draws it (a trigger drawn as a pill on a desktop and as an icon on a phone, read only at 1440,
// is the pill); without widths, a way any device draws is drawn.
export function inMode( rows, { db, block, current = {}, widths = null } ) {
	const parts = [ ...new Set( rows.map( ( r ) => r.css_element ).filter( Boolean ) ) ];
	if ( parts.length < 2 ) {
		return rows;
	}
	const choices = db.prepare( 'SELECT attr_name, enum_values, default_value FROM block_attributes WHERE block_slug = ? AND enum_values IS NOT NULL' ).all( block )
		.map( ( c ) => ( { ...c, values: listOf( c.enum_values ) } ) ).filter( ( c ) => parts.every( ( p ) => c.values.includes( p ) ) );
	if ( ! choices.length ) {
		return rows;
	}
	const valueOf = ( c ) => {
		const v = current[ c.attr_name ];
		return undefined === v || null === v || '' === v ? listOf( `[${ c.default_value || '""' }]` )[ 0 ] : v;
	};
	const byName = new Map( choices.map( ( c ) => [ c.attr_name, c ] ) );
	const bases = choices.filter( ( c ) => ! /(Tablet|Mobile)$/.test( c.attr_name ) );
	const read = ( widths || [] ).map( Number ).filter( ( w ) => TIERS[ w ] );
	const held = new Set( read.length && bases.length ? bases.flatMap( ( b ) => read.map( ( w ) => TIERS[ w ].map( ( t ) => byName.get( `${ b.attr_name }${ t }` ) ).filter( Boolean ).map( valueOf ).find( Boolean ) ) ) : choices.map( valueOf ) );
	const drawn = rows.filter( ( r ) => ! r.css_element || held.has( r.css_element ) );
	return drawn.length ? drawn : rows;
}
