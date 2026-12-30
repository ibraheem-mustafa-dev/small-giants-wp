// One owner per property and part: a Custom CSS writer states no declaration that a setting the node saved already states on that
// part. What a setting states is the framework's record of what it paints at rest (`setting_placements`, a value kind, measured or
// on a part its fixture did not draw) read with the node's saved value at each width the declaration is for. A setting holding
// another value does not count, so the draft's value is still written; nor does a placement measured under a modifier class.
import { parseColour, snapColour, toHex } from './normalise.mjs';
import { RATIO_TOL } from './css-equivalence/tolerance.mjs';
import { sameCanonical } from './css-equivalence/values.mjs';

const TIER_OF = { 375: [ 'mobile', 'tablet', 'desktop' ], 768: [ 'tablet', 'desktop' ], 1440: [ 'desktop' ] };
const TIER_KEYS = [ 'desktop', 'tablet', 'mobile' ];
export const SIDE_KEYS = [ 'top', 'right', 'bottom', 'left' ];
export const SIDE_OF = /^(?:padding|margin|border)-(top|right|bottom|left)(?:-(?:width|style|color))?$/;
const scalar = ( v ) => [ 'string', 'number' ].includes( typeof v ) && '' !== v;

// What a saved value (flat, per device, or per side) holds at one width; undefined where it holds nothing there.
export function heldAtWidth( attrValue, width, side = null ) {
	if ( scalar( attrValue ) ) {
		return attrValue;
	}
	if ( ! attrValue || 'object' !== typeof attrValue ) {
		return undefined;
	}
	const keys = Object.keys( attrValue );
	if ( keys.length && keys.every( ( k ) => TIER_KEYS.includes( k ) ) ) {
		for ( const t of TIER_OF[ width ] ?? [] ) {
			const v = heldAtWidth( attrValue[ t ], width, side );
			if ( undefined !== v ) {
				return v;
			}
		}
		return undefined;
	}
	return side && keys.length && keys.every( ( k ) => SIDE_KEYS.includes( k ) ) && scalar( attrValue[ side ] ) ? attrValue[ side ] : undefined;
}

const TOKEN = /^var\(--wp--preset--(color|spacing|font-size)--([\w-]+)\)$/;

// Whether a saved line height (its number, its unit setting) says what the CSS value says where one of the two is the word `normal`; null where
// neither is. `normal`: one line box of the element's own font over its size, measured in the draft (lib/fill-part-look-page.mjs `normal:ratio`).
export function lineWordShows( { saved, unit, css, normal } ) {
	const mine = 'normal' === unit ? unit : saved;
	if ( 'normal' !== mine && 'normal' !== css ) {
		return null;
	}
	const ratio = ( v ) => ( 'normal' === v ? normal ?? NaN : scalar( v ) ? Number( v ) : NaN );
	return mine === css || Math.abs( ratio( mine ) - ratio( css ) ) < RATIO_TOL;
}

// Whether a saved value says what the CSS value says: a palette or spacing token by its name or its value, a colour in any
// spelling, a number with its unit setting.
export function sameAsSaved( { prop, saved, css, unit = '', snapshot = null } ) {
	const [ mine, theirs ] = [ TOKEN.exec( String( saved ).trim() ), TOKEN.exec( String( css ).trim() ) ];
	const slug = mine?.[ 2 ] ?? String( saved );
	if ( theirs ) {
		return slug === theirs[ 2 ];
	}
	const colour = parseColour( String( css ) );
	if ( colour ) {
		const held = mine ? null : parseColour( String( saved ) );
		if ( held ) {
			return toHex( held ) === toHex( colour );
		}
		const token = snapshot?.palette ? snapColour( String( css ), snapshot ) : null;
		return 'slug' === token?.form && token.value === slug;
	}
	if ( 'spacing' === mine?.[ 1 ] ) {
		const size = snapshot?.spacing?.find( ( t ) => t.slug === slug );
		return !! size && sameCanonical( prop, `${ size.px }px`, css );
	}
	// A bare number takes its unit setting, else it is px where the CSS value is.
	const bare = /^-?(\d+\.?\d*|\.\d+)$/.test( String( saved ) );
	const own = bare && ( unit || /px$/.test( String( css ) ) ) ? `${ saved }${ unit || 'px' }` : saved;
	return sameCanonical( prop, own, css );
}

const placed = new WeakMap();
// The rest placements of one block's part: [ { setting, props } ].
function placementsOf( db, block, part ) {
	if ( ! placed.has( db ) ) {
		const columns = new Set( db.prepare( 'PRAGMA table_info(setting_placements)' ).all().map( ( c ) => c.name ) );
		placed.set( db, columns.has( 'unproved' ) ? db.prepare( "SELECT setting, props, selector FROM setting_placements WHERE block_slug = ? AND part = ? AND state = '' AND kind = 'value' AND ( unproved IS NULL OR unproved = 'part-not-rendered' )" ) : null );
	}
	return ( placed.get( db )?.all( block, part ) ?? [] ).filter( ( r ) => ! /--[\w-]/.test( String( r.selector ?? '' ) ) ).map( ( r ) => ( { setting: r.setting, props: JSON.parse( r.props ) } ) );
}

// The part a selector path ends on: its last class, `ROOT` for the block's own box, null for anything else (a pseudo-element, a
// state, one copy of a repeated part, an element inside a part).
export function partOfPath( path ) {
	const text = String( path ?? '' ).trim();
	if ( '' === text ) {
		return 'ROOT';
	}
	return /(?:^|[\s>+~])(?:\.[\w-]+)*\.([\w-]+)$/.exec( text )?.[ 1 ] ?? null;
}

// The setting of the node that already states `prop: value` on `part` at every width of `values` ({ width: CSS value }), or null.
export function settingHolding( { db, block, attributes, part, prop, values, snapshot = null, normal = null } ) {
	const widths = Object.entries( values ?? {} );
	if ( ! part || ! widths.length ) {
		return null;
	}
	const side = SIDE_OF.exec( prop )?.[ 1 ] ?? null;
	const hit = placementsOf( db, block, part ).find( ( r ) => r.props.includes( prop ) && widths.every( ( [ w, css ] ) => {
		const saved = heldAtWidth( attributes?.[ r.setting ], Number( w ), side );
		const unit = heldAtWidth( attributes?.[ `${ r.setting }Unit` ], Number( w ) ) ?? '';
		const word = 'line-height' === prop ? lineWordShows( { saved, unit, css, normal } ) : null;
		return word ?? ( undefined !== saved && sameAsSaved( { prop, saved, css, unit, snapshot } ) );
	} ) );
	return hit?.setting ?? null;
}
