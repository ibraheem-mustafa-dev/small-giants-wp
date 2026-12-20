// A transition the draft binds to a script value (`transform:{{ navX }}; transition: transform .32s`): the draft's code gives the value
// at rest (`translateX(-105%)`) and the one a state the draft opens it in gives (`translateX(0)`), and the transition plays between them
// whenever the state changes. That is the opening surface's own movement, with the draft's distance, time and easing: the record is
// returned with the two values as its poses and `boundState` naming the state, so lib/fill-motion-element.mjs::elementMotion writes it as the
// part's open entrance (and the closing movement back, the same timing). The values are read from the fact record's holes: the
// element's `logic.holes` at rest and `logic.holesByState` in each state. A record whose value does not change in one state, or
// changes to several, is returned as it is. Never a block, a slot or a state name.
const HOLE = /^\{\{\s*([\w.$]+)\s*\}\}$/;
const WIDTHS = [ 375, 768, 1440 ];

const stringAt = ( by ) => {
	for ( const w of WIDTHS ) {
		const v = by?.[ w ]?.v;
		if ( Array.isArray( v ) && 1 === v.length && 'string' === v[ 0 ].t ) {
			return String( v[ 0 ].v );
		}
	}
	return null;
};

// element: the fact record's element ({ template: { holes }, logic: { holes, holesByState } }).
export function boundTransition( record, { element } ) {
	if ( 'css-transition' !== record?.mechanism || 'state' !== record.trigger?.type || 1 !== ( record.properties || [] ).length ) {
		return record;
	}
	const [ p ] = record.properties;
	const expr = HOLE.exec( String( p.from ?? '' ) )?.[ 1 ];
	const hole = expr ? ( element?.template?.holes || [] ).find( ( h ) => h.expr === expr && h.where === `style:${ p.property }` ) : null;
	const rest = hole ? stringAt( element.logic?.holes?.[ hole.id ] ) : null;
	if ( null === rest ) {
		return record;
	}
	const states = Object.entries( element.logic?.holesByState || {} ).map( ( [ job, holes ] ) => [ job, stringAt( holes?.[ hole.id ] ) ] ).filter( ( [ , v ] ) => null !== v && v !== rest );
	const others = [ ...new Set( states.map( ( [ , v ] ) => v ) ) ];
	if ( 1 !== others.length ) {
		return record;
	}
	return { ...record, properties: [ { property: p.property, from: rest, to: others[ 0 ] } ], boundState: states[ 0 ][ 0 ] };
}
