// One painted edge, one writer: a block's Separators setting and an item border setting both draw on the same edge of each item,
// so a node saving both paints every line twice. Read from the framework DB, nothing named here: the separators settings and their
// axes are the block's `supports.sgs.separators`, the item border settings are its `block_attributes` rows drawn on an item element
// (`css_element` item or grid-item) as `border-width`.
const ITEM_ELEMENTS = [ 'item', 'grid-item' ];
const AXIS_SIDES = { row: [ 'top', 'bottom' ], column: [ 'left', 'right' ] };

const drawn = ( v ) => null != v && parseFloat( v ) > 0;
const anyTier = ( width ) => ( width && 'object' === typeof width ? Object.values( width ) : [ width ] );
const sidesOf = ( value ) => {
	const found = new Set();
	const read = ( v ) => {
		if ( ! v || 'object' !== typeof v ) {
			drawn( v ) && [ 'top', 'right', 'bottom', 'left' ].forEach( ( s ) => found.add( s ) );
			return;
		}
		for ( const [ k, x ] of Object.entries( v ) ) {
			if ( [ 'top', 'right', 'bottom', 'left' ].includes( k ) ) {
				drawn( x ) && found.add( k );
			} else {
				read( x );
			}
		}
	};
	read( value );
	return found;
};

// The edges two settings of one node paint: [ { separators, border, sides } ].
export function doubleLines( { db, block, attributes = {} } ) {
	let declared = {};
	try {
		declared = JSON.parse( db.prepare( "SELECT support_value FROM block_supports WHERE block_slug = ? AND support_name = 'sgs'" ).get( block )?.support_value ?? 'null' )?.separators ?? {};
	} catch {
		return [];
	}
	const borders = db.prepare( "SELECT attr_name, css_element FROM block_attributes WHERE block_slug = ? AND css_property = 'border-width'" ).all( block ).filter( ( r ) => ITEM_ELEMENTS.includes( r.css_element ) );
	const out = [];
	for ( const [ attr, d ] of Object.entries( declared ) ) {
		const lines = ( d?.axes ?? [] ).filter( ( a ) => anyTier( attributes[ attr ]?.[ a ]?.width ).some( drawn ) );
		for ( const axis of lines ) {
			for ( const { attr_name: border } of borders ) {
				const sides = [ ...sidesOf( attributes[ border ] ) ].filter( ( s ) => AXIS_SIDES[ axis ].includes( s ) );
				sides.length && out.push( { separators: attr, border, sides } );
			}
		}
	}
	return out;
}

export const doubleLineReason = ( d ) => `${ d.separators } and ${ d.border } both draw the ${ d.sides.join( ' and ' ) } edge of every item: one painted edge has one writer`;

// The edge a write would give a second writer: the node's settings with `writes` ([ { attr, value, unset } ]) applied paint an edge
// twice that they did not before. Returns the reason, or null.
export function secondWriter( { db, block, attributes = {}, writes = [] } ) {
	const next = { ...attributes };
	writes.forEach( ( w ) => ( w.unset ? delete next[ w.attr ] : ( next[ w.attr ] = w.value ) ) );
	const before = new Set( doubleLines( { db, block, attributes } ).map( doubleLineReason ) );
	return doubleLines( { db, block, attributes: next } ).map( doubleLineReason ).find( ( r ) => ! before.has( r ) ) ?? null;
}

// The same over a whole tree: [ { node, block, ...edge } ] in document order.
export function treeDoubleLines( { db, tree } ) {
	const out = [];
	const walk = ( list ) => ( list || [] ).forEach( ( n ) => {
		doubleLines( { db, block: n.name, attributes: n.attributes || {} } ).forEach( ( d ) => out.push( { node: n.attributes?.className ?? n.attributes?.anchor ?? '', block: n.name, ...d } ) );
		walk( n.innerBlocks );
	} );
	walk( tree );
	return out;
}
