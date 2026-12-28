// A property a setting of the block already owns, so a Custom CSS rule for it would cancel the setting (Spec 48 FR-48-109:
// a rule never fights a setting). The framework DB records no CSS property for these settings (`block_attributes.css_property`
// is null for `markerType`), so the block's own `block.json` names them (`sgs.ownsCss`, a list of CSS properties) and the
// seeder stores them in `block_attributes.owns_css` (plugins/sgs-blocks/scripts/sgs-update-v2.py::_populate_owned_css, FP-1).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalName, initialOf, longhandsOf } from './css-families.mjs';
import { measuredHomes } from './css-equivalence/effect.mjs';
import { sameCanonical } from './css-equivalence/values.mjs';
import { settingStates } from './db.mjs';

const filled = ( v ) => null !== v && undefined !== v && '' !== v;

// The default a `block_attributes.default_value` cell holds (JSON text), or undefined where the setting has none.
function defaultOf( cell ) {
	if ( null === cell || undefined === cell || '' === cell ) {
		return undefined;
	}
	try {
		return JSON.parse( cell );
	} catch {
		return cell;
	}
}

// The owned properties of one block's settings: [ { attr, props, fallback } ] for each setting that names some (`fallback`:
// the setting's default, undefined where it has none; a block with none gives []). A DB seeded before the column existed is
// refused, not read as "no setting owns anything".
export function ownedProperties( db, block ) {
	if ( ! db.prepare( 'PRAGMA table_info(block_attributes)' ).all().some( ( c ) => 'owns_css' === c.name ) ) {
		throw new Error( 'the framework DB has no block_attributes.owns_css column: reseed it (/sgs-update)' );
	}
	return db.prepare( "SELECT attr_name, owns_css, default_value FROM block_attributes WHERE block_slug = ? AND owns_css IS NOT NULL AND source IN ( 'sgs', 'sgs-ext' )" ).all( block )
		.map( ( r ) => ( { attr: r.attr_name, props: JSON.parse( r.owns_css ), fallback: defaultOf( r.default_value ) } ) );
}

// The attribute of `attributes` (the node's settings) that owns `prop` and holds a value, or null. A setting the node does
// not save holds its default, which the block's own stylesheet draws (the icon list's `markerType` defaults to `icon` and its
// style.css draws `list-style: none` for it), so a rule would cancel that default too; a default of false, 0 or '' (an option
// switched off) draws nothing, so it holds nothing, and neither does a saved false, 0 or '' (`holds`). A shorthand a setting owns owns its
// longhands.
export function ownedBySetting( db, block, prop, attributes ) {
	for ( const { attr, props, fallback } of ownedProperties( db, block ) ) {
		const saved = attributes?.[ attr ];
		const unsaved = null === saved || undefined === saved;
		if ( ( unsaved ? filled( fallback ) && ! [ false, 0, '' ].includes( fallback ) : holds( saved ) ) && props.some( ( p ) => p === prop || longhandsOf( p ).includes( prop ) ) ) {
			return attr;
		}
	}
	return null;
}

// ---------------------------------------------------------------- what a setting this node holds already paints on an element

// Whether a saved setting value holds something: a non-empty string or number, true, or an object or list with such a leaf. False,
// 0, '' and empty objects hold nothing.
export function holds( v ) {
	if ( ! filled( v ) || false === v || 0 === v ) {
		return false;
	}
	return Array.isArray( v ) ? v.some( holds ) : 'object' === typeof v ? Object.values( v ).some( holds ) : true;
}

const bare = ( p ) => String( p ?? '' ).replace( /:nth-of-type\(\d+\)/g, '' );
// A size is a value of its own (the circle's diameter, a map's height), so a setting that only switches a shape on does not fix it.
const SIZE = /^(min-|max-)?(width|height|inline-size|block-size)$|^aspect-ratio$/;
const OVERFLOW = /^overflow(-x|-y|-block|-inline)?$/;
// Padding and margin are lengths the draft chooses: no setting's effect fixes them.
const SPACING = /^(padding|margin)(-|$)/;
// A pseudo-element layer drawn through a mask is a ring round the element's border box: a setting's `::before|-webkit-mask` effect.
const MASKED_LAYER = /^(-webkit-)?mask(-composite)?$/;
let modesFile = null;
// The part-look mode rules (data/part-look-modes.json): a setting such as a card's showShadow is decided from what the draft draws, not
// from a CSS property, and its rule names the part and property it reads (`from.look`). The part `wrapper` is the block's own box.
function modeRules( block ) {
	modesFile ??= JSON.parse( fs.readFileSync( path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'data', 'part-look-modes.json' ), 'utf8' ) );
	return modesFile.blocks?.[ block ]?.rules ?? [];
}

// Whether a held value is a colour filling the part (a non-empty string of a setting that calibration measured as a hex or slug): it
// switches the part's whole shape on. A flag, a tier object, a number or an enum string is not (stickyFooter true touches the footer's
// padding, which the draft still chooses).
const switchesOn = ( value, setting ) => ( 'string' === typeof value && '' !== value && ( setting?.forms || [] ).some( ( f ) => 'hex' === f || 'slug' === f ) );

// The setting this node holds that already paints `prop` on the element at `slot`, so a Custom CSS rule for it would paint it twice
// or undo it: { attr, why } or null. `stated` lists the values the draft states for the row, `none( value )` says whether one is "no
// paint" (a zero shadow). The held setting is one of these:
//   a mode setting off   the block's own box has a mode setting (part-look-modes.json `from.look`) saved false for the property, and
//                        the row states no paint: the block draws none already (a card with showShadow false);
//   a masked ring        the row clips (overflow other than visible) an element whose masked pseudo-element layer a held setting draws
//                        (a gradient border is a mask ring outside the padding box: any overflow but visible clips it to a sliver);
//   a measured effect    calibration measured that a colour filling the part (a held setting such as iconBackground) changes `prop` on this part (`measuredHomes`, via
//                        `effect`: iconBackground draws the circle's radius, centring and shrink), except a size, which the setting does not fix.
//                        A setting that takes a value (sgsPosition, gap, layout, maxWidth, pillBadgePosition), a flag (stickyFooter), a state setting and a padding or margin are never refused by its effect: calibration
//                        names the properties it touches, not the value it draws, so the draft's own value stays.
export function paintedByHeld( { block, attributes, cal, slot, prop, state = null, stated = [], none = () => false } ) {
	const canon = canonicalName( prop );
	const held = ( attr ) => holds( attributes?.[ attr ] );
	if ( ! state && '' === bare( slot ) ) {
		const rule = modeRules( block ).find( ( r ) => r.from?.look && 'wrapper' === r.from.look.part && canonicalName( r.from.look.property ) === canon && false === attributes?.[ r.setting ] );
		if ( rule && stated.length && stated.every( ( v ) => sameCanonical( canon, v, initialOf( canon ) ) || none( v ) ) ) {
			return { attr: rule.setting, why: `${ rule.setting } is off and the block's own box draws no ${ canon }, which is what the draft states` };
		}
	}
	if ( OVERFLOW.test( canon ) && stated.some( ( v ) => 'visible' !== String( v ).trim().toLowerCase() ) ) {
		for ( const [ attr, c ] of Object.entries( cal?.settings || {} ) ) {
			const ring = held( attr ) && ( c.effects || [] ).some( ( e ) => {
				const [ part, prop2 ] = [ e.slice( 0, e.lastIndexOf( '|' ) ), e.slice( e.lastIndexOf( '|' ) + 1 ) ];
				return /::(before|after)$/.test( part ) && bare( part.replace( /::(before|after)$/, '' ) ) === bare( slot ) && MASKED_LAYER.test( prop2 );
			} );
			if ( ring ) {
				return { attr, ring: true, why: `${ attr } draws a masked ring on this element, which ${ canon } other than visible clips to a sliver` };
			}
		}
	}
	if ( ! SIZE.test( canon ) && ! SPACING.test( canon ) ) {
		// Only a colour filling the part at rest (iconBackground) fixes this
		// property whatever the draft states. A setting that takes a value of its own (a position, a gap, a layout, a max width, a
		// state colour) draws one, which calibration records by name only, so the draft's value stays in a rule.
		const home = state ? null : measuredHomes( cal, { slot, prop: canon, state } ).find( ( h ) => 'effect' === h.via && switchesOn( attributes?.[ h.attr ], cal?.settings?.[ h.attr ] ) );
		if ( home ) {
			return { attr: home.attr, why: `${ home.attr } is set and draws ${ canon } on ${ slot || 'the root' } itself` };
		}
	}
	return null;
}

// The states of the node's settings that paint `prop` on the element at `slot` while this node holds them: a resting rule for the
// property must not apply in those states, or it outranks the setting's own state rule. [ 'hover', ... ], empty where none.
export function heldStatesFor( { db, block, attributes, cal, slot, prop } ) {
	const canon = canonicalName( prop );
	return [ ...settingStates( db, block ) ].filter( ( st ) => measuredHomes( cal, { slot, prop: canon, state: st } ).some( ( h ) => [ 'property', 'reaches' ].includes( h.via ) && holds( attributes?.[ h.attr ] ) ) );
}
