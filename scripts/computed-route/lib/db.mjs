// Read-only access to the framework database (R-47-2). Opened with node:sqlite in read-only mode, which refuses
// every write; the route never seeds, migrates or writes it.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { axisOf, reachedBy, storedKeys } from './css-families.mjs';

import { frameworkDbPath } from './framework-db.mjs';

export const DB_PATH = frameworkDbPath();

const COLS = 'block_slug, attr_name, attr_type, default_value, enum_values, is_responsive, css_property, css_element, css_state, css_tier, tier_shape, box_family, source, role';

// How long a read waits for a writer that holds the database (a reseed or a publish committing, on the shared file): SQLite's
// own default is not to wait, so a reader that arrived during a commit failed with "database is locked" although the commit
// ends within moments.
export const BUSY_MS = 60000;

// Opens the database read-only. `file` overrides the path (tests).
export function openDb( file = DB_PATH ) {
	return new DatabaseSync( file, { readOnly: true, timeout: BUSY_MS } );
}

const plain = ( r ) => ( { ...r } );

// The namespaces whose stored css_property is a PSEUDO-property: the text after the colon names no CSS property of
// its own, so `anim:duration` can never be matched by asking for `anim`. Every other colon in a stored css_property
// belongs to a real property carrying a modifier (`grid-template-columns:count`), which must keep its exact string.
export const PSEUDO_NAMESPACES = [ 'anim', 'fx' ];

// The one leaf map: which CSS property each pseudo-namespace leaf stands for. A leaf that is absent maps to nothing,
// so the setting is deliberately unmatchable rather than wrongly matched (fx:pin, anim:stagger, anim:trigger paint no
// single CSS property).
const PSEUDO_LEAVES = { duration: 'animation-duration', easing: 'animation-timing-function', ease: 'animation-timing-function', preset: 'animation-name' };

// The stored css_property of a link-text setting, which names the part it paints (the anchor) in the property's own name: it paints
// the plain property on that part, so the setting is reached and planned as that property (`color-link` paints `color`,
// `font-weight-link` paints `font-weight`). Both readers of a stored property (cssPropertiesOf here and
// lib/calibrate-props.mjs::longhands) go through this one table; the `-link-gradient` keys are GRADIENT_PAINTS' below.
export const LINK_PSEUDO_PROPERTIES = { 'color-link': 'color', 'font-weight-link': 'font-weight' };

// A gradient setting's stored css_property names its paint mechanism, because two gradients on one element must stay
// apart in the framework DB's slots (a text gradient and a background gradient both paint background-image). Each key
// reads as the CSS properties it paints; the keys live in plugins/sgs-blocks/scripts/data/gradient-paint-keys.json,
// shared with the seeder and its gate.
export const GRADIENT_PAINTS = Object.fromEntries( Object.entries( JSON.parse( readFileSync( new URL( '../../../plugins/sgs-blocks/scripts/data/gradient-paint-keys.json', import.meta.url ), 'utf8' ) ).keys ).map( ( [ k, v ] ) => [ k, v.paints ] ) );

// The stored css_property split into its namespace and leaf, or null when it carries no colon.
const namespaced = ( stored ) => {
	const m = /^([a-z][a-z0-9-]*):(.+)$/.exec( String( stored ?? '' ).trim() );
	return m ? { ns: m[ 1 ], leaf: m[ 2 ] } : null;
};

// Whether a stored css_property is a pseudo-property (its namespace is one of PSEUDO_NAMESPACES). A pseudo-property
// holds a keyword slug (fast, medium, slow), never a measured CSS value.
export function isPseudoProperty( stored ) {
	const n = namespaced( stored );
	return !! n && PSEUDO_NAMESPACES.includes( n.ns );
}

// The CSS properties ONE stored css_property value matches. The single definition both readers use (lib/db.mjs's
// `candidates` and lib/triage.mjs's `settingFits`), so the two cannot drift:
//   "padding"                     → [ 'padding' ]                   a plain property matches itself
//   "anim:duration"               → [ 'animation-duration' ]        a pseudo-property through the leaf map
//   "fx:pin"                      → [ ]                             a pseudo leaf that names no property: unmatchable
//   "grid-template-columns:count" → [ 'grid-template-columns:count' ] a real property with a modifier keeps its string
//   "color-gradient"              → [ 'background-image' ]          a gradient key through GRADIENT_PAINTS
//   "color-link"                  → [ 'color' ]                     a link-text pseudo name through LINK_PSEUDO_PROPERTIES
export function cssPropertiesOf( stored ) {
	const s = String( stored ?? '' ).trim();
	if ( ! s ) {
		return [];
	}
	if ( GRADIENT_PAINTS[ s ] ) {
		return GRADIENT_PAINTS[ s ];
	}
	if ( LINK_PSEUDO_PROPERTIES[ s ] ) {
		return [ LINK_PSEUDO_PROPERTIES[ s ] ];
	}
	const n = namespaced( s );
	if ( ! n || ! PSEUDO_NAMESPACES.includes( n.ns ) ) {
		return [ s ];
	}
	const leaf = PSEUDO_LEAVES[ n.leaf ];
	return leaf ? [ leaf ] : [];
}

// The property a modifier row modifies (`grid-template-columns:count` → `grid-template-columns`), or null. A modifier
// row is a FITTING setting for that property (triage can cite it) but never a resolver candidate for it: it holds a
// track count, not the property's value.
export function modifierOf( stored ) {
	const n = namespaced( stored );
	return n && ! PSEUDO_NAMESPACES.includes( n.ns ) ? n.ns : null;
}

// Every CSS property a comma list of stored css_property values matches.
export const listedProperties = ( stored ) => String( stored ?? '' ).split( ',' ).flatMap( ( s ) => cssPropertiesOf( s ) );

// Every setting of one block that paints a CSS property, SGS-owned only (R-47-10: never native_wp or core style).
export function attrsFor( db, block ) {
	return db.prepare( `SELECT ${ COLS } FROM block_attributes WHERE block_slug = ? AND source IN ( 'sgs', 'sgs-ext' ) AND ${ PAINT_SQL }` ).all( block ).map( plain );
}

// A block's routed settings' editor control types, { attr_name: inspector_control_type }, for a marker whose stored
// shape only its control states (lib/calibrate-markers.mjs: the tri-state on/off switch).
export function controlsOf( db, block ) {
	return Object.fromEntries( db.prepare( `SELECT attr_name, inspector_control_type FROM block_attributes WHERE block_slug = ? AND source IN ( 'sgs', 'sgs-ext' ) AND ${ PAINT_SQL } AND inspector_control_type IS NOT NULL` ).all( block ).map( ( r ) => [ r.attr_name, r.inspector_control_type ] ) );
}

// A block's enum settings with no css_property (a layout mode, say): calibration discovers what each value changes.
export function enumSettings( db, block ) {
	return db.prepare( `SELECT ${ COLS } FROM block_attributes WHERE block_slug = ? AND source IN ( 'sgs', 'sgs-ext' ) AND ${ NO_PAINT_SQL } AND enum_values IS NOT NULL` ).all( block ).map( plain );
}

// The settings of a block that paint `prop` (a CSS shorthand such as "padding", or one listed in a comma list such
// as "padding-bottom,padding-left,...") in `state` (null = rest). Namespaced values go through `cssPropertiesOf`, so
// `anim:duration` is reached by asking for `animation-duration` and `grid-template-columns:count` is reached only by
// its exact stored string — never by `grid-template-columns`, whose value it cannot hold. A longhand also reaches the
// setting of its shorthand family (`border-top-left-radius` reaches a `border-radius` setting, `overflow-x` an `overflow`
// one) and a logical spelling the physical one (lib/css-families.mjs::reachedBy), in any of the block's stored spellings; a
// padding side also reaches the setting of its axis (`padding-top` a `padding-block` one, lib/css-families.mjs::axisOf).
export function candidates( db, block, prop, state = null ) {
	const wanted = [ ...reachedBy( prop ), axisOf( prop ) ].filter( Boolean );
	return attrsFor( db, block ).filter( ( r ) => listedProperties( r.css_property ).some( ( stored ) => storedKeys( stored ).some( ( k ) => wanted.includes( k ) ) ) &&
		sameState( db, r.css_state, state ) );
}

// One name per state. The setting records keep the pseudo-class a rule waits on (`checked`), block_attributes the state it
// belongs to (`current`); the `states` table joins them (`:checked` is a mechanism of `current`). A word that is no
// pseudo-class of the vocabulary is its own name.
const PSEUDO_STATES = new WeakMap();
export function sameState( db, a, b ) {
	if ( ( a || null ) === ( b || null ) ) {
		return true;
	}
	if ( ! a || ! b ) {
		return false;
	}
	if ( ! PSEUDO_STATES.has( db ) ) {
		PSEUDO_STATES.set( db, new Map( statesVocabulary( db ).rows.filter( ( r ) => 'pseudo-class' === r.kind ).map( ( r ) => [ r.token.slice( 1 ), r.state ] ) ) );
	}
	const named = ( s ) => PSEUDO_STATES.get( db ).get( s ) ?? s;
	return named( a ) === named( b );
}

// The settings that paint `prop` on the part `element`. Asked at rest, a part that stands for a state (form-field-tiles'
// tile-selected: every setting of it is filed under one state, none at rest) answers with the settings of that state.
export function partCandidates( db, block, prop, element, state = null ) {
	const at = ( s ) => candidates( db, block, prop, s ).filter( ( r ) => r.css_element === element );
	const found = at( state );
	if ( found.length || state ) {
		return found;
	}
	const states = new Set( attrsFor( db, block ).filter( ( r ) => r.css_element === element && paintsCss( r ) ).map( ( r ) => r.css_state || null ) );
	return 1 === states.size && ! states.has( null ) ? at( [ ...states ][ 0 ] ) : [];
}

// The setting states the framework holds (block_attributes.css_state), or one block holds when `block` is given: a
// state look is written through one of them.
export function settingStates( db, block = null ) {
	const rows = block ? db.prepare( 'SELECT DISTINCT css_state FROM block_attributes WHERE css_state IS NOT NULL AND block_slug = ?' ).all( block ) : db.prepare( 'SELECT DISTINCT css_state FROM block_attributes WHERE css_state IS NOT NULL' ).all();
	return new Set( rows.map( ( r ) => r.css_state ) );
}

// The state vocabulary (the `states` table, seeded from plugins/sgs-blocks/scripts/data/states.json): every mechanism
// that expresses a state, its state word and how a reader reaches it. { rows, missing } — missing names why it is
// empty (a DB seeded before the table existed), so a caller reports it rather than reading nothing silently.
export function statesVocabulary( db ) {
	const has = db.prepare( "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'states'" ).get();
	if ( ! has ) {
		return { rows: [], missing: 'the framework DB has no states table: reseed it (sgs-update-v2.py) to read state looks' };
	}
	return { rows: db.prepare( 'SELECT state, family, kind, token, reach, call, note FROM states ORDER BY id' ).all().map( plain ), missing: null };
}

// Whether a setting's row paints a CSS property. The seeder keys a mode or switch that paints none under `input:<name>` (a source
// mode, a layout choice, a stack-below width) once a block's element map names it, so a row with that key decides what the block
// draws and paints nothing: a skeleton carries it as an attribute, never as a decided look. `paintsCss` is the test on a row;
// `NO_PAINT_SQL` is the same test in a query on block_attributes.
export const paintsCss = ( row ) => !! row?.css_property && ! String( row.css_property ).startsWith( 'input:' );
export const NO_PAINT_SQL = "( css_property IS NULL OR css_property LIKE 'input:%' )";
// The same test as `paintsCss`, in a query: a row that names a CSS property to paint.
export const PAINT_SQL = "( css_property IS NOT NULL AND css_property NOT LIKE 'input:%' )";

// The other rows sharing a flat_sibling base name (width, widthTablet, widthMobile).
export function siblings( db, block, attr ) {
	const base = attr.replace( /(Tablet|Mobile)$/, '' );
	return attrsFor( db, block ).filter( ( r ) => 'flat_sibling' === r.tier_shape && r.attr_name.replace( /(Tablet|Mobile)$/, '' ) === base );
}

// One setting's row whatever its source (lint: is this attribute native_wp or a core style?).
export function attrRow( db, block, attr ) {
	const r = db.prepare( `SELECT ${ COLS } FROM block_attributes WHERE block_slug = ? AND attr_name = ?` ).get( block, attr );
	return r ? plain( r ) : null;
}

// A block's variant setting and the settings that render only under one of its values (blocks.variant_attr and
// variant_slots): calibration sets the variant before marking such a setting.
export function variantInfo( db, block ) {
	const b = db.prepare( 'SELECT variant_attr FROM blocks WHERE slug = ?' ).get( block );
	if ( ! b?.variant_attr ) {
		return { variantAttr: null, variantSlots: [] };
	}
	return { variantAttr: b.variant_attr, variantSlots: db.prepare( 'SELECT variant_value, unique_slot FROM variant_slots WHERE block_slug = ?' ).all( block ).map( plain ) };
}

// The settings only one value of a block's variant setting has (variant_slots.unique_slot): the settings of that way of
// drawing the block, whose calibrated slots are the parts it draws.
export function modeSettingsOf( db, block, value ) {
	return db.prepare( 'SELECT unique_slot FROM variant_slots WHERE block_slug = ? AND variant_value = ? ORDER BY unique_slot' ).all( block, value ).map( ( r ) => r.unique_slot );
}

// The property_equivalents rows for one draft property (lib/fill-equivalents.mjs evaluates their conditions), or none
// when the DB predates the table.
export function equivalentRows( db, prop ) {
	if ( ! db ) {
		return [];
	}
	try {
		return db.prepare( 'SELECT draft_property, setting_property, hop, condition FROM property_equivalents WHERE draft_property = ? ORDER BY setting_property' ).all( prop );
	} catch ( e ) {
		if ( /no such table/.test( e.message ) ) {
			return [];
		}
		throw e;
	}
}

// The block's settings from the framework database: every row (for companion names and the part rows), the block's own
// settings an SGS extension paints included (source 'native': WooCommerce's chip colours). Read-only.
export function blockRows( block, db = openDb() ) {
	const rows = db.prepare( "SELECT attr_name, attr_type, role, css_property, css_element, css_state, css_tier, is_responsive, tier_shape, enum_values, default_value, source, inspector_control_type FROM block_attributes WHERE block_slug = ? AND source IN ( 'sgs', 'sgs-ext', 'native' )" ).all( block ).map( ( r ) => ( { ...r } ) );
	return { rows, names: new Set( rows.map( ( r ) => r.attr_name ) ) };
}

// Whether a block is one field of a form: its own element is its control, and its label is a box of its own.
export const isFormFieldBlock = ( slug ) => /^sgs\/form-field-/.test( slug );
