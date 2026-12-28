// The tie rule for settings that paint one property on different parts of a block (lib/resolve.mjs::resolve). A setting's record
// lists every element it paints and every property it paints on any of them, not which property lands on which element: a caret
// gap that sets `gap` on a menu link and `padding` on the button beside it reads as painting both properties on both. The
// framework database's placements (`setting_placements`: setting, part, the properties painted there) say which, so a tied setting
// whose placements on the slot's own part paint only other properties paints nothing of this property there and is no candidate
// while another setting is. A setting with no placement on that part is left to the other rules. Never a block, setting or part
// name: the database's own words decide.
const partOf = ( slot ) => /\.([\w-]+)(?:::?[\w-]+(?:\([^)]*\))?)*\s*$/.exec( String( slot ?? '' ).trim() )?.[ 1 ] ?? null;

const parsed = ( text, or ) => {
	try {
		return JSON.parse( text ) ?? or;
	} catch {
		return or;
	}
};

const cache = new WeakMap();
function placementsOf( db, block ) {
	if ( ! cache.has( db ) ) {
		cache.set( db, new Map() );
	}
	const byBlock = cache.get( db );
	if ( ! byBlock.has( block ) ) {
		const rows = db.prepare( 'SELECT setting, part, props FROM setting_placements WHERE block_slug = ?' ).all( block );
		const map = new Map();
		for ( const r of rows ) {
			let props = [];
			try {
				props = JSON.parse( r.props );
			} catch {
				props = [];
			}
			const key = `${ r.setting }\n${ r.part }`;
			map.set( key, [ ...( map.get( key ) ?? [] ), ...( Array.isArray( props ) ? props : [] ) ] );
		}
		byBlock.set( block, map );
	}
	return byBlock.get( block );
}

// The tied rows (attr_name) whose placements on the slot's part paint `names` (the property and the names it is stored under), else
// those with no placement on the part, or `rows` unchanged when none would remain.
export function placedOn( rows, { db, block, slot, names } ) {
	const part = partOf( slot );
	if ( rows.length < 2 || ! part ) {
		return rows;
	}
	const map = placementsOf( db, block );
	const keep = rows.filter( ( r ) => {
		const props = map.get( `${ r.attr_name }\n${ part }` );
		return ! props || props.some( ( p ) => names.includes( p ) );
	} );
	return keep.length ? keep : rows;
}

// Of settings that still tie, the placements' own selectors say where each rule applies (`.sgs-hero > .sgs-bg-media .sgs-media-el`
// paints the picture only inside the background media). A setting whose every rule names a place the element does not stand in
// drops out; of the rest, those whose rule names the most of the element's surroundings win. A surrounding is what a selector
// names before its last part: a class on an ancestor in the element's path, or a modifier on the block root, read from the node's
// own settings. A modifier no setting of the block accounts for counts neither way.
const bare = ( selector ) => String( selector ).replace( /:(?:where|not|is|has)\((?:[^()]|\([^()]*\))*\)/g, '' );
const compounds = ( selector ) => bare( selector ).trim().split( /\s*[>+~]\s*|\s+/ ).filter( Boolean );
const classesOf = ( compound ) => [ ...compound.matchAll( /\.([A-Za-z0-9_-]+)/g ) ].map( ( m ) => m[ 1 ] );
const camel = ( words ) => words.map( ( w, i ) => ( i ? w[ 0 ].toUpperCase() + w.slice( 1 ) : w ) ).join( '' );
const wordsOf = ( name ) => name.replace( /([a-z0-9])([A-Z])/g, '$1 $2' ).toLowerCase().split( ' ' );

// Whether the node's settings draw the root modifier `--<modifier>`: true, false, or undefined where no setting names it. A
// switch spelt as the modifier (`row-stripes`: rowStripes) draws it when on. A choice setting draws it when the modifier is
// words of its name followed by the value held (`pill-count-bubble`: pillCountStyle "bubble"), and a modifier opening with a
// value of a choice (`pill-…`: triggerStyle "pill") belongs to that way of drawing.
function modifierDrawn( modifier, settings, current ) {
	const words = modifier.split( '-' );
	const held = ( row ) => [ '', 'Tablet', 'Mobile' ].map( ( t ) => current[ `${ row.attr_name }${ t }` ] ).filter( ( v ) => undefined !== v && '' !== v ).concat( undefined === current[ row.attr_name ] ? [ row.fallback ] : [] );
	const answers = [];
	// A device sibling (`…Tablet`, `…Mobile`) is read with its base setting.
	for ( const row of settings.filter( ( r ) => ! /(Tablet|Mobile)$/.test( r.attr_name ) ) ) {
		if ( 'boolean' === row.attr_type && row.attr_name === camel( words ) ) {
			answers.push( held( row ).some( ( v ) => true === v || 'true' === v ) );
		}
		if ( ! row.values.length ) {
			continue;
		}
		const name = wordsOf( row.attr_name );
		for ( let k = 1; k < words.length; k++ ) {
			const value = words.slice( k ).join( '-' );
			if ( row.values.includes( value ) && words.slice( 0, k ).every( ( w, i ) => name[ i ] === w ) ) {
				answers.push( held( row ).includes( value ) );
			}
		}
		if ( words.length > 1 && row.values.includes( words[ 0 ] ) ) {
			answers.push( held( row ).includes( words[ 0 ] ) );
		}
	}
	return answers.length ? answers.every( Boolean ) : undefined;
}

// How many surroundings `selector` names for the element at `slot`, or null when it names a place the element does not stand in.
function placeNamed( selector, { block, slot, settings, current } ) {
	const root = block.replace( '/', '-' );
	const rootClasses = [ root, `wp-block-${ root }` ];
	const parts = compounds( selector );
	const path = compounds( slot );
	const around = new Set( path.slice( 0, -1 ).flatMap( classesOf ) );
	const parity = /:nth-child\((odd|even)\)/.exec( parts.at( -1 ) ?? '' )?.[ 1 ];
	const index = /:nth-of-type\((\d+)\)/.exec( path.at( -1 ) ?? '' )?.[ 1 ];
	if ( parity && index && ( 'odd' === parity ) !== ( 1 === Number( index ) % 2 ) ) {
		return null;
	}
	let named = 0;
	for ( const name of parts.slice( 0, -1 ).flatMap( classesOf ) ) {
		if ( rootClasses.includes( name ) ) {
			continue;
		}
		const modifier = rootClasses.map( ( r ) => ( name.startsWith( `${ r }--` ) ? name.slice( r.length + 2 ) : null ) ).find( Boolean );
		const drawn = modifier ? modifierDrawn( modifier, settings, current ) : around.has( name );
		if ( false === drawn ) {
			return null;
		}
		named += drawn ? 1 : 0;
	}
	return named;
}

// The tied rows (attr_name) whose rule names the most of the element's surroundings, a setting whose every rule names a place
// the element does not stand in having dropped out; `rows` unchanged where no rule tells them apart. current: the node's settings.
export function namedPlace( rows, { db, block, slot, names, current = {} } ) {
	if ( rows.length < 2 || ! slot ) {
		return rows;
	}
	const placed = db.prepare( 'SELECT setting, part, props, selector FROM setting_placements WHERE block_slug = ? AND selector IS NOT NULL' ).all( block )
		.filter( ( p ) => names.some( ( n ) => String( p.props ).includes( `"${ n }"` ) ) );
	const settings = db.prepare( 'SELECT attr_name, attr_type, enum_values, default_value FROM block_attributes WHERE block_slug = ?' ).all( block )
		.map( ( r ) => ( { ...r, values: parsed( r.enum_values, [] ), fallback: parsed( r.default_value, r.default_value ) } ) );
	const part = partOf( slot );
	const scored = rows.map( ( r ) => {
		const own = placed.filter( ( p ) => p.setting === r.attr_name );
		const onPart = own.filter( ( p ) => p.part === part );
		const found = ( onPart.length ? onPart : own ).map( ( p ) => placeNamed( p.selector, { block, slot, settings, current } ) );
		return { r, named: found.length ? found.reduce( ( a, b ) => ( null === b ? a : Math.max( a ?? 0, b ) ), null ) : 0 };
	} );
	const drawn = scored.filter( ( s ) => null !== s.named );
	const most = Math.max( ...drawn.map( ( s ) => s.named ) );
	const keep = drawn.filter( ( s ) => s.named === most ).map( ( s ) => s.r );
	return keep.length ? keep : rows;
}
