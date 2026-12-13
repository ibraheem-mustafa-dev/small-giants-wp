// The tie rule for settings that paint one property on different parts of a block (lib/resolve.mjs::resolve). A setting's record
// lists every element it paints and every property it paints on any of them, not which property lands on which element: a caret
// gap that sets `gap` on a menu link and `padding` on the button beside it reads as painting both properties on both. The
// framework database's placements (`setting_placements`: setting, part, the properties painted there) say which, so a tied setting
// whose placements on the slot's own part paint only other properties paints nothing of this property there and is no candidate
// while another setting is. A setting with no placement on that part is left to the other rules. Never a block, setting or part
// name: the database's own words decide.
const partOf = ( slot ) => /\.([\w-]+)(?:::?[\w-]+(?:\([^)]*\))?)*\s*$/.exec( String( slot ?? '' ).trim() )?.[ 1 ] ?? null;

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
