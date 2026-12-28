// Which instances one block's plan holds (FR-47-2): a default per fixture variant, then one marked
// instance per setting and marker, each carrying the preconditions its element needs to render, plus one instance
// per enum value of a setting with no css_property (discovery). No browser, no site; it reads the block manifests and data/shared-state-elements.json.
import { markersFor, borderPartners, shadowPartners, defOf, types, everyTier } from './calibrate-markers.mjs';
import { modifierOf } from './db.mjs';
import fs from 'fs';
import { blockElements, blockWrapperElements } from './resolve.mjs';
import { MARKER_HEX, longhands } from './calibrate-props.mjs';
import { stateRows } from './state-vocab.mjs';
import { HOVER_PROPS, FOCUS_PROPS } from '../../parity/lib/collect.mjs';
// The vocabulary rows that enter a state with no dedicated trigger (the framework DB's `states` rows: an attribute set, a
// class added, a pseudo-class forced), in vocabulary order. A prefix token (`[data-state`, `is-effect-`) names no single
// value to apply, so it is left out.
const PROBE_REACHES = [ 'set-attribute', 'toggle-class', 'force-pseudo' ];
export function probeMechanisms( state, rows = stateRows() ) {
	return rows.filter( ( r ) => r.state === state && PROBE_REACHES.includes( r.reach ) && 'media' !== r.kind && ! ( r.token.startsWith( '[' ) && ! r.token.endsWith( ']' ) ) && ! r.token.endsWith( '-' ) );
}
// Elements shared code prints inside many blocks (the shared wrapper's overlay, the link helper's `a`), by css_element.
const SHARED_STATE_ELEMENTS = JSON.parse( fs.readFileSync( new URL( '../data/shared-state-elements.json', import.meta.url ), 'utf8' ) );

// How each setting state is reached before a marker is read (§3.2): 'hover' under a real mouse on the styled element;
// 'focus' by keyboard-visible focus on it; 'scroll' by scrolling the window past the header offset (the header script
// toggles is-header-scrolled); 'class' by adding the state's ancestor class (a shrunk header row sets
// is-header-shrunk on its ancestors); 'open' by opening a disclosure the instance owns, unless the fixture renders one
// open already (the state's own opener); 'fixture' when the fixture renders the state at rest (the first tab, a nav
// item linking to the page itself). Any other state the state vocabulary can enter gets
// 'probe' (probeMechanisms: the vocabulary's mechanisms tried on the target and its ancestors); a state with
// neither is reported, never calibrated.
export const STATE_TRIGGERS = { hover: 'hover', focus: 'focus', 'focus-visible': 'focus', scrolled: 'scroll', shrunk: 'class', open: 'open', current: 'fixture' };
export const STATE_CLASSES = { shrunk: 'is-header-shrunk' };

// The trigger for a setting state (null = rest), or undefined when the state has none.
export const triggerFor = ( state ) => {
	if ( ! state ) {
		return null;
	}
	return STATE_TRIGGERS[ state ] ?? ( probeMechanisms( state ).length ? 'probe' : undefined );
};

const kebab = ( s ) => s.replace( /([a-z0-9])([A-Z])/g, '$1-$2' ).toLowerCase();

// The properties a state's look is recorded for: what the walker compares in a hover or keyboard-focus state.
export const STATE_LOOK_PROPS = [ ...new Set( [ ...HOVER_PROPS, ...FOCUS_PROPS ] ) ];

// The longhands a block's site look reads in a state: the list above with every property one of its own state settings
// paints (block_attributes rows with a css_state), so no state look goes unrecorded (a current item's font weight). Another
// block's settings are left out: they would put every block's look out of date whenever one block changes.
export function stateLookProps( db, block ) {
	const rows = db.prepare( "SELECT DISTINCT css_property FROM block_attributes WHERE block_slug = ? AND css_state IS NOT NULL AND css_property IS NOT NULL AND css_property NOT LIKE 'input:%' ORDER BY css_property" ).all( block );
	return [ ...new Set( [ ...STATE_LOOK_PROPS, ...rows.flatMap( ( r ) => longhands( r.css_property ) ) ] ) ];
}

// What a state instance shows in its state, as values: every STATE_LOOK_PROPS value on the setting's slots at each
// width, except the setting's own properties (own, its marker). A change against the fixture's resting look is not
// enough: a block's default hover colour equal to the fixture's resting colour (a nav link turning primary over primary
// text) changes nothing there, yet it is the value a draft's hover is compared with (lib/fill-state.mjs::defaultStateLook).
// stateReads: { width: { path: { prop: value } } }, the instance read in its state. Returns { path: { prop: { width: value } } }.
export function stateLook( stateReads, slots, own = [] ) {
	const out = {};
	for ( const [ w, els ] of Object.entries( stateReads || {} ) ) {
		for ( const path of slots ) {
			for ( const prop of STATE_LOOK_PROPS.filter( ( p ) => ! own.includes( p ) ) ) {
				const v = els?.[ path ]?.[ prop ];
				if ( undefined !== v && '' !== v ) {
					( ( out[ path ] ??= {} )[ prop ] ??= {} )[ w ] = v;
				}
			}
		}
	}
	return out;
}

// The element a hover or focus marker is applied to: the selector the block's manifest declares for css_element
// (post-grid's read-more element is .sgs-post-grid__readmore), else its BEM name, or the instance root (null) for the
// wrapper and for an element the manifest marks isWrapper. A selector that matches nothing leaves the state untested
// (the marked target); it is never read on the root instead.
export function stateTarget( block, row ) {
	const el = row.css_element;
	if ( ! el || /^(wrapper|root|block)$/.test( el ) || blockWrapperElements( block ).has( el ) ) {
		return null;
	}
	const declared = blockElements( block )[ el ];
	if ( declared ) {
		return declared;
	}
	const own = `.${ block.replace( /^sgs\//, 'sgs-' ) }__${ kebab( el ) }`;
	const shared = SHARED_STATE_ELEMENTS[ el ]?.selector;
	return shared ? `${ own }, ${ shared }` : own;
}

// A boolean "show/enable/has/use X" setting that is off by default and gates the element a setting styles: the
// longest stem the setting's name starts with (showBadge gates badgeColour, badgeTextColour). Fill writes the same switch
// beside a setting it writes (lib/fill-fixture.mjs::gateFor), since calibration measured the setting with it on.
export function gatingToggle( attr, schema, current ) {
	let best = null;
	for ( const [ name, def ] of Object.entries( schema ) ) {
		const m = name.match( /^(show|enable|has|use)([A-Z]\w*)$/ );
		if ( ! m || ! types( def ).includes( 'boolean' ) || true === ( current[ name ] ?? def.default ) ) {
			continue;
		}
		const stem = m[ 2 ].charAt( 0 ).toLowerCase() + m[ 2 ].slice( 1 );
		if ( attr.startsWith( stem ) && attr !== stem && ( ! best || stem.length > best.stem.length ) ) {
			best = { name, stem };
		}
	}
	return best ? { [ best.name ]: true } : {};
}

// The one planning context for a block's style and content instances: its variant data, the site's media object and
// the fixture's per-setting `preconditions`, so a content setting gated by another attribute (business-info's
// addressLink renders only under displayType address) gets the same preconditions as a style setting.
export function instanceCtx( variant, image, fixture = {} ) {
	return { ...variant, image, settingPreconditions: fixture.preconditions || {}, familyPreconditions: fixture.familyPreconditions || {} };
}

// The attributes a setting's element needs before the setting can paint, from the framework's own data: its variant
// (blocks.variant_attr + variant_slots), the toggle gating it, its border partners, and a background image under an
// overlay. ctx: { variantAttr, variantSlots: [ { variant_value, unique_slot } ], image }.
export function preconditionsFor( row, schema, current = {}, ctx = {} ) {
	const out = {};
	// A text, presence or link setting paints no CSS property at all, so every property test reads an empty list.
	const properties = String( row.css_property ?? '' ).split( ',' ).map( ( p ) => p.trim() ).filter( Boolean );
	const first = properties[ 0 ] || '';
	const slot = ( ctx.variantSlots || [] ).find( ( s ) => s.unique_slot === row.attr_name );
	if ( slot && ctx.variantAttr && current[ ctx.variantAttr ] !== slot.variant_value ) {
		// A per-device variant setting (a gallery's layout) holds the value at every tier.
		out[ ctx.variantAttr ] = 'object' === schema[ ctx.variantAttr ]?.type ? everyTier( slot.variant_value ) : slot.variant_value;
	}
	// A variant whose media renders only with an image (hero's split media is absent without a splitSource) gets
	// the calibration image in that variant's own Source slots, so its media settings have an element to paint.
	if ( slot && ctx.image ) {
		for ( const s of ( ctx.variantSlots || [] ).filter( ( x ) => x.variant_value === slot.variant_value ) ) {
			const name = s.unique_slot;
			if ( 'object' !== schema[ name ]?.type || ! /Source$|^source$/.test( name ) || ! isEmpty( current[ name ] ) ) {
				continue;
			}
			out[ name ] = imageSource( ctx.image );
		}
	}
	// A setting the render gates on another attribute's value that no toggle or variant names: the block's fixture lists
	// it under `preconditions`.
	for ( const [ attr, value ] of Object.entries( ctx.settingPreconditions?.[ row.attr_name ] || {} ) ) {
		if ( schema[ attr ] && current[ attr ] !== value ) {
			out[ attr ] = value;
		}
	}
	// A family of settings one attribute gates, whatever the attribute is called (`stepCounter` gates every stepCounter*
	// setting, `savedProgress` every savedNotice* setting): the fixture's `familyPreconditions`, by the name each family
	// starts with. A gate is never its own precondition, because its marker has to be read against it being off.
	for ( const [ stem, attrs ] of Object.entries( ctx.familyPreconditions || {} ) ) {
		for ( const [ attr, value ] of Object.entries( row.attr_name.startsWith( stem ) ? attrs : {} ) ) {
			if ( attr !== row.attr_name && schema[ attr ] && JSON.stringify( current[ attr ] ) !== JSON.stringify( value ) ) {
				out[ attr ] = value;
			}
		}
	}
	// An opacity paints nothing until its colour partner holds a colour (an overlay's backgroundOverlayColour is empty by
	// default; a scrim's colour defaults to black and is left alone).
	const partner = row.attr_name.replace( /Opacity$/, 'Colour' );
	if ( partner !== row.attr_name && schema[ partner ] && '' === ( current[ partner ] ?? schema[ partner ].default ?? '' ) ) {
		out[ partner ] = MARKER_HEX;
	}
	// An overlay hover paints on the overlay the shared wrapper prints, and it prints one only under a resting overlay
	// colour or gradient (includes/class-sgs-container-wrapper.php). The resting colour is not the marker, so only the
	// hover marker can be credited.
	if ( /overlay/i.test( row.attr_name ) && /Hover$/.test( row.attr_name ) && schema.backgroundOverlayColour && '' === ( current.backgroundOverlayColour ?? schema.backgroundOverlayColour.default ?? '' ) ) {
		out.backgroundOverlayColour = OVERLAY_REST_HEX;
	}
	Object.assign( out, gatingToggle( row.attr_name, schema, current ) );
	Object.assign( out, borderPartners( row.attr_name, first, schema ) );
	Object.assign( out, shadowPartners( row.attr_name, first, schema ) );
	// A background image under an overlay or scrim, and under a setting that only shapes an image (its size, position,
	// attachment, repeat, origin, clip or blend): none of them paints on a block with no image.
	if ( ( /overlay|scrim/i.test( row.attr_name ) || IMAGE_SHAPING.test( row.attr_name ) || properties.some( ( p ) => IMAGE_SHAPING_PROPS.test( p ) ) ) && ctx.image && 'object' === schema.backgroundSource?.type && isEmpty( current.backgroundSource ) ) {
		out.backgroundSource = imageSource( ctx.image );
	}
	return out;
}

// The calibration image as a Source value (Spec 49 section 8): one desktop entry every device inherits.
const imageSource = ( image ) => ( { desktop: { kind: 'image', id: image.id, url: image.url } } );
const isEmpty = ( v ) => undefined === v || null === v || '' === v || ( 'object' === typeof v && 0 === Object.keys( v ).length );

// The resting overlay colour an overlay hover is read over: any colour but MARKER_HEX.
const OVERLAY_REST_HEX = '#2b2b2b';
const IMAGE_SHAPING = /^background(Fit|Focal|Pinned|Repeat|TileSize|Opacity|Blend|Origin|Clip)/;
const IMAGE_SHAPING_PROPS = /^background-(size|position|attachment|repeat|origin|clip|blend-mode)$/;

const LAYOUT_PROPS = /^(flex-direction|flex-wrap|justify-content|align-items|align-content|grid-template-columns|grid-template-rows|gap|row-gap|column-gap)$/;
const LAYOUT_VALUES = [ 'flex', 'grid', 'row', 'stack', 'columns', 'inline', 'horizontal', 'carousel' ];

// The block's layout-mode settings: enums offering a flex or grid layout. A layout property paints only under its mode,
// so its markers are also tried under each other value of each mode setting.
export function layoutModes( schema, current = {} ) {
	return Object.entries( schema ).filter( ( [ , d ] ) => Array.isArray( d.enum ) && d.enum.some( ( v ) => LAYOUT_VALUES.includes( v ) ) )
		.map( ( [ name, d ] ) => ( { name, values: d.enum.filter( ( v ) => '' !== v && v !== ( current[ name ] ?? d.default ) ) } ) )
		.filter( ( m ) => m.values.length );
}

// One variant's attributes: the fixture's base attributes with the variant's laid over them, where a variant value of null
// removes that attribute (a variant with no image is `{ layerSource: null }`: the block then has no such setting at all, which
// the page builder accepts, where an object setting given null is refused and the instance is lost).
export function variantAttributes( base = {}, variant = {} ) {
	const out = { ...( base || {} ), ...variant };
	for ( const [ k, v ] of Object.entries( variant ) ) {
		null === v && delete out[ k ];
	}
	return out;
}

// Every instance for one block. rows: the block's routed settings; enumRows: its enum settings with no css_property.
// Returns { instances, noMarker }.
export function planInstances( block, { rows, enumRows = [], schema, snapshot, fixture, ctx = {} } ) {
	const variants = ( fixture.variants || [ {} ] ).map( ( v ) => variantAttributes( fixture.attributes, v ) );
	const instances = [];
	const noMarker = new Set();
	const addBase = ( vi, vattrs, base ) => {
		const baseKey = `${ vi }:${ JSON.stringify( base ) }`;
		if ( ! instances.some( ( i ) => i.isBase && i.baseKey === baseKey ) ) {
			instances.push( { key: `base-${ Object.keys( base ).join( '-' ) }-v${ vi }-${ instances.length }`, attrs: { ...vattrs, ...base }, variant: vi, isBase: true, baseKey } );
		}
		return baseKey;
	};
	// A paint state (the setting record's fixtures.json `paintStates`) is a way the block renders whose resting paint differs from
	// the default instance's (an empty Floating layer is inert, a layer holding blocks takes pointer events): one more
	// default instance each, read for its paint only, never for a setting. A state drawn with attributes it needs only to
	// render (an empty layer's border and size) names in `props` the properties its render shape changes, and keeps only
	// those, so the settings it was drawn with never read as the block's resting paint.
	for ( const ps of fixture.paintStates || [] ) {
		instances.push( { key: `paint-${ ps.name }`, attrs: variantAttributes( fixture.attributes, ps.attributes || {} ), inner: ps.inner, paintState: { name: ps.name, when: ps.when || {}, ...( Array.isArray( ps.props ) ? { props: ps.props } : {} ), ...( ps.unsure ? { unsure: true } : {} ) } } );
	}
	variants.forEach( ( vattrs, vi ) => {
		instances.push( { key: `default-v${ vi }`, attrs: vattrs, variant: vi, isDefault: true } );
		for ( const row of rows ) {
			const ms = markersFor( row, schema, snapshot, vattrs, ctx );
			if ( ! ms.length ) {
				noMarker.add( row.attr_name );
			}
			const pre = preconditionsFor( row, schema, vattrs, ctx );
			// A modifier row (`grid-template-columns:count`) is a layout property like the one it modifies.
			const listed = row.css_property.split( ',' )[ 0 ].trim();
			const prop = modifierOf( listed ) || listed;
			const modes = LAYOUT_PROPS.test( prop ) ? layoutModes( schema, vattrs ) : [];
			// Each marker as written, then once more under each other layout mode of the block.
			const runs = [ { suffix: '', extra: {} }, ...modes.flatMap( ( m ) => m.values.map( ( v ) => ( { suffix: `-${ m.name }-${ v }`, extra: { [ m.name ]: v } } ) ) ) ];
			for ( const m of ms ) {
				for ( const run of runs ) {
					// A marker needing partners (preconditions, a mode, a companion width) is read against a baseline instance
					// of this variant carrying the same partners, one per distinct set.
					const base = { ...pre, ...run.extra, ...( m.base || {} ) };
					const baseKey = Object.keys( base ).length ? addBase( vi, vattrs, base ) : null;
					instances.push( {
						key: `${ row.attr_name }-${ m.label }${ run.suffix }-v${ vi }`,
						row,
						marker: m,
						attrs: { ...vattrs, ...base, ...m.attrs },
						variant: vi,
						hover: 'hover' === row.css_state,
						trigger: triggerFor( row.css_state ),
						target: stateTarget( block, row ),
						stateClass: STATE_CLASSES[ row.css_state ] || null,
						companionClass: fixture.companionClass || null,
						baseKey,
					} );
				}
			}
		}
		// Enum settings with no css_property: one instance per value against the plain fixture (variant 0), to discover
		// what each value paints.
		for ( const row of vi ? [] : enumRows ) {
			const def = defOf( row, schema );
			for ( const v of JSON.parse( row.enum_values || '[]' ) ) {
				if ( v !== vattrs[ row.attr_name ] && v !== ( def.default ?? '' ) ) {
					// A per-device setting holds the value in its desktop tier (the smaller tiers inherit it).
					const held = 'tier_object' === row.tier_shape ? { desktop: v } : v;
					instances.push( { key: `${ row.attr_name }-discover-${ v || 'none' }-v${ vi }`, discover: { attr: row.attr_name, value: v, tier: row.tier_shape || null }, attrs: { ...vattrs, [ row.attr_name ]: held }, variant: vi } );
				}
			}
		}
	} );
	return { instances, noMarker };
}
