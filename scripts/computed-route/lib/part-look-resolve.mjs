// Part-look's value converter (R248, Spec 48 FR-48-87): the shop and account surfaces' looks are written through the main road's
// resolver, lib/fill-prop.mjs::resolveProperty, as a page block's look is, so a part's value meets the same baseline (the block's
// default paint), equivalence engine, tiers, clamp and fluid handling, and token snapping. This module is the seam: it names the
// settings the setting record places (`holds`), turns a part's read value into the CSS the resolver is asked about (`longhandDrafts`),
// asks it once per longhand at the setting's own slot and merges the answers (`resolveRow`). lib/fill-part-look.mjs::buildLook calls
// it for a setting the record places and keeps its own conversion (`toSetting`) only for one the record does not place (a WooCommerce
// block's, whose derived record is another card's).
//
// What the resolver cannot place is reported, never written another way: a gap is the part's `noSetting` row (Fill's unmapped rows, the run ledger and the
// sweep, lib/fill-part-look-modes.mjs::gapRows), which is where the main road files the same value.
import { resolveProperty, defaultPaint, notPainted } from './fill-prop.mjs';
import { fluidForm } from './resolve.mjs';
import { initialOf } from './css-families.mjs';
import { parseColour, round, snapColour } from './normalise.mjs';
import { deepMerge } from './deep-merge.mjs';
import { keyOfSlot } from './slot-key.mjs';
import { shadowColourAttr } from './shadow-setting.mjs';
import { SINGLE_URL, fitOfBackgroundSize } from './fill-picture-box.mjs';

export const WIDTHS = [ 1440, 768, 375 ];
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const CORNER_PROP = { topLeft: 'border-top-left-radius', topRight: 'border-top-right-radius', bottomRight: 'border-bottom-right-radius', bottomLeft: 'border-bottom-left-radius' };
const BORDER_SIDE = { border: 'top', 'border-top': 'top', 'border-bottom': 'bottom', 'border-top-style': 'top' };
const clean = ( v ) => String( v ?? '' ).trim();
// A colour as the computed style prints it, the form the siblings' reads are in (the resolver compares the two): rgb( r, g, b ) or rgba( r, g, b, a ).
const rgbText = ( v ) => {
	const c = 'string' === typeof v ? parseColour( v ) : null;
	return c ? ( c.a < 1 ? `rgba(${ c.r }, ${ c.g }, ${ c.b }, ${ round( c.a ) })` : `rgb(${ c.r }, ${ c.g }, ${ c.b })` ) : v;
};

// The properties the reader takes as the computed text itself: no family converts them, the resolver judges the text (transform,
// opacity, a gradient, a text shadow, an outline, grid tracks, an aspect ratio, a timing). A value that is the property's CSS initial
// paints nothing and is not read.
export const RAW_PROPS = new Set( [
	'transform', 'translate', 'rotate', 'scale', 'opacity', 'background-image', 'text-shadow', 'outline-style', 'outline-width', 'outline-color', 'outline-offset',
	'aspect-ratio', 'grid-template-columns', 'object-fit', 'backdrop-filter', 'text-decoration-color', 'text-decoration-thickness', 'text-underline-offset', 'left', 'top', 'right', 'bottom',
	'transition-duration', 'transition-delay', 'transition-timing-function', 'animation-duration', 'animation-delay', 'animation-timing-function',
] );
// Computed values that mean "nothing is stated" where the property's own initial is prose or differs in form.
const NOTHING = { transform: 'none', translate: 'none', rotate: 'none', scale: 'none', 'text-shadow': 'none', 'background-image': 'none', 'backdrop-filter': 'none', 'aspect-ratio': 'auto', 'grid-template-columns': 'none', 'outline-style': 'none', 'transition-duration': '0s', 'animation-duration': '0s', 'transition-delay': '0s', 'animation-delay': '0s', 'transition-timing-function': 'ease', 'animation-timing-function': 'ease', 'object-fit': 'fill', opacity: '1', left: 'auto', top: 'auto', 'text-underline-offset': 'auto' };

// How a box that draws one picture as its background fills it, as the picture fit that draws it the same way (`background-size: cover` is
// `object-fit: cover`), or null: no picture, a fit of its own already, or a size no fit draws.
const pictureFit = ( styles ) => ( SINGLE_URL.test( clean( styles?.[ 'background-image' ] ) ) && 'fill' === clean( styles?.[ 'object-fit' ] ) ? fitOfBackgroundSize( styles[ 'background-size' ] ) : null );

// One raw property of a located element: its computed text; null where it is the initial (paints nothing) unless `keep`; undefined where
// the element was not read for it. A picture fit on a box that draws its picture as a background is read from the background's size.
export function rawPrimitive( property, styles, keep = false ) {
	const v = ( 'object-fit' === property && pictureFit( styles ) ) || clean( styles?.[ property ] );
	if ( '' === v ) {
		return undefined;
	}
	// A computed leftover that paints nothing (an outline with no style, a decoration with no line, a delay on a transition that lasts 0s).
	if ( ! keep && notPainted( property, styles ) ) {
		return null;
	}
	// An outline of no style computes a width of 0 (and one of no width paints nothing).
	if ( ! keep && 'outline-width' === property && ( 0 === parseFloat( v ) || 'none' === clean( styles?.[ 'outline-style' ] ) ) ) {
		return null;
	}
	const initial = NOTHING[ property ] ?? initialOf( property );
	return ! keep && null !== initial && undefined !== initial && v === initial ? null : v;
}

// The record's placement of a setting, as the resolver reads it: { slots } or null where the record does not place it.
export function placementOf( cal, attr ) {
	const entry = cal?.settings?.[ attr ];
	if ( ! entry ) {
		return null;
	}
	const slots = [ ...new Set( [ entry.slot, ...( entry.slots || [] ) ].filter( ( s ) => 'string' === typeof s ) ) ];
	return slots.length ? { slots } : null;
}

export { shadowColourAttr };

// A setting that holds one look in several parts of its own (a shadow with a colour setting beside it, a border object of width, style and
// colour) is converted by part-look's own writer (lib/fill-part-look.mjs::toSetting): the resolver places one property at a time.
export const composite = ( row, family, names ) => ( 'shadow' === family && !! shadowColourAttr( row.attr_name, names ) ) || ( 'border' === family && 'object' === row.attr_type );

// The resolver for one block: `holds( row )` says whether the record places the row's setting, `resolve( input )` is resolveProperty
// with the block's record, the framework database and the site's snapshot (null when the block has no record).
export function partResolver( { block, cal, db, snapshot, log = [], record = [] } ) {
	if ( ! cal || ! db ) {
		return null;
	}
	return {
		block, cal, db, snapshot, log,
		holds: ( row ) => !! placementOf( cal, row.attr_name ),
		placement: ( row ) => placementOf( cal, row.attr_name ),
		// Whether the block's measured default paints something of the row's property where the record places the setting, read by the same reader
		// as the draft (`read`, lib/fill-part-look.mjs::primitive): a draft that paints nothing there is then a look to write. An inherited property
		// the block's stylesheet sets on the element is read where the site look records it (`_own:<property>`), and counts where the draft's element
		// reads otherwise (never an alignment: `OWN_UNREAD`). A line height is left out: every element inherits one, and what a draft's `normal` is as a number is read only for a
		// listed part (lib/part-own-paint.mjs). So is a property the draft's element cannot show: how a picture fills its box (`object-fit`) on an
		// element that is no picture and draws none as its background.
		paintsOwn: ( row, read, drawn = {} ) => 'line-height' !== row.css_property && ( 'object-fit' !== row.css_property || Object.values( drawn ).flat().some( ( i ) => /^(img|video|canvas)$/.test( i.tag ) || pictureFit( i.styles ) ) ) && ( placementOf( cal, row.attr_name )?.slots || [] ).some( ( slot ) => {
			const paint = cal.elements?.[ keyOfSlot( cal.elements, slot ) ];
			const stated = ( v ) => ! [ undefined, null ].includes( v );
			return WIDTHS.some( ( w ) => {
				const at = paint?.[ String( w ) ];
				if ( ! at ) {
					return false;
				}
				if ( stated( read( row.css_property, at, row ) ) ) {
					return true;
				}
				const set = OWN_UNREAD.has( row.css_property ) ? undefined : at[ `_own:${ row.css_property }` ];
				const own = undefined === set ? null : read( row.css_property, { ...at, [ row.css_property ]: set }, row );
				const theirs = stated( own ) ? read( row.css_property, drawn[ w ]?.[ 0 ]?.styles ?? {}, row, true ) : undefined;
				return stated( theirs ) && String( theirs ) !== String( own );
			} );
		} ),
		// The parts whose settings, once saved, switch off what the block draws by default for a row's property on the row's own element (the
		// `record`'s `switched-on` rows, the block's setting record: a close cross's size drops its button's tap floor), so a value equal to that default is still to write.
		switchedOffBy: ( row ) => {
			const own = record.filter( ( r ) => r.setting === row.attr_name ).map( ( r ) => r.part );
			const props = String( row.css_property ).split( ',' );
			const others = record.filter( ( r ) => 'switched-on' === r.kind && r.setting !== row.attr_name && own.includes( r.part ) && r.props.some( ( p ) => props.includes( p ) ) ).map( ( r ) => r.setting );
			const element = db.prepare( 'SELECT css_element FROM block_attributes WHERE block_slug = ? AND attr_name = ?' );
			return [ ...new Set( others.map( ( a ) => element.get( block, a )?.css_element ).filter( ( e ) => e && e !== row.css_element ) ) ];
		},
		resolve: ( input ) => resolveProperty( { node: { attributes: {} }, block, calibration: cal, db, snapshot, log, ...input } ),
	};
}

// The sides of a box whose border the element draws (a style and a width): a side it does not draw states no colour or style, so the
// resolver is asked about the drawn sides alone and is not shown the others' computed currentcolor as a conflicting value.
const drawnSides = ( styles ) => {
	const drawn = SIDES.filter( ( s ) => ! /^(none|hidden|)$/.test( clean( styles?.[ `border-${ s }-style` ] ) ) && parseFloat( styles?.[ `border-${ s }-width` ] ) > 0 );
	return drawn.length ? drawn : SIDES;
};
const px = ( n ) => `${ round( n ) }px`;
const fontPxAt = ( styles ) => parseFloat( styles?.[ 'font-size' ] );

// The longhands a row's plain value (lib/fill-part-look.mjs::primitive) stands for, each as the CSS text the main reader would give the
// resolver: { property: text }. `family` is the row's property family there, `styles` the located element's computed styles at the width
// (the plain value alone is lossy: a font stack, a line height as a ratio). Null where the plain value has no CSS form.
export function longhandDrafts( { family, property, plain, styles } ) {
	if ( null === plain || undefined === plain ) {
		return null;
	}
	if ( RAW_PROPS.has( property ) ) {
		return { [ property ]: String( plain ) };
	}
	switch ( family ) {
		case 'colour':
			return 'border-color' === property ? Object.fromEntries( drawnSides( styles ).map( ( s ) => [ `border-${ s }-color`, rgbText( plain ) ] ) ) : { [ property ]: rgbText( plain ) };
		case 'keyword':
			if ( 'text-decoration' === property ) {
				return { 'text-decoration-line': plain };
			}
			return 'border-style' === property ? Object.fromEntries( drawnSides( styles ).map( ( s ) => [ `border-${ s }-style`, plain ] ) ) : { [ property ]: String( plain ) };
		case 'font':
			return { 'font-family': clean( styles?.[ 'font-family' ] ) || String( plain ) };
		case 'number':
			if ( 'line-height' === property ) {
				return { 'line-height': 'number' === typeof plain && fontPxAt( styles ) ? px( plain * fontPxAt( styles ) ) : String( plain ) };
			}
			return { [ property ]: 'number' === typeof plain ? px( plain ) : String( plain ) };
		case 'length': {
			const text = 'number' === typeof plain ? px( plain ) : String( plain );
			return 'gap' === property ? { 'row-gap': text, 'column-gap': text } : { [ property ]: text };
		}
		case 'box': {
			const prefix = 'border-width' === property ? ( s ) => `border-${ s }-width` : ( s ) => `${ property }-${ s }`;
			return Object.fromEntries( SIDES.filter( ( s ) => s in plain ).map( ( s ) => [ prefix( s ), px( plain[ s ] ) ] ) );
		}
		case 'inline':
			return { 'padding-left': px( plain ), 'padding-right': px( plain ) };
		case 'radius':
			return Object.fromEntries( Object.entries( plain ).map( ( [ k, v ] ) => [ CORNER_PROP[ k ], px( v ) ] ) );
		case 'border': {
			const side = BORDER_SIDE[ property ];
			return { [ `border-${ side }-width` ]: px( plain.width ), [ `border-${ side }-style` ]: plain.style, [ `border-${ side }-color` ]: rgbText( plain.colour ) };
		}
		case 'shadow':
			if ( 'none' === plain ) {
				return { 'box-shadow': plain };
			}
			return { 'box-shadow': `${ [ plain.x, plain.y, plain.blur, plain.spread ].map( px ).join( ' ' ) } ${ rgbText( plain.colour ) }` };
		default:
			return null;
	}
}

// A colour the draft draws, as the site's palette names it (the snapshot's slug) or else as a hex literal: the part-look token step the main
// road does with the draft's own variables (lib/fill-token-ref.mjs::tokenWrites), which a part read from computed styles has none of. Walks a
// written value (a tier object, a side box) and leaves anything that is not exactly a colour as it is.
export function snapColours( value, { snapshot, log = [], where = '', native = false } ) {
	if ( ! snapshot ) {
		return value;
	}
	if ( 'string' === typeof value ) {
		const hit = parseColour( value ) && /^(#|rgb)/i.test( value.trim() ) ? snapColour( value, snapshot, { log, where } ) : null;
		// A block's own colour setting (source 'native') holds a CSS colour: a palette colour is its preset variable.
		return hit ? ( native && 'slug' === hit.form ? `var(--wp--preset--color--${ hit.value })` : hit.value ) : value;
	}
	return isObj( value ) ? Object.fromEntries( Object.entries( value ).map( ( [ k, v ] ) => [ k, snapColours( v, { snapshot, log, where, native } ) ] ) ) : value;
}

const isObj = ( v ) => v && 'object' === typeof v && ! Array.isArray( v );

// The draft's declared fluid value for one longhand ({ width: text } when one clamp(), min() or max() is declared at every width), else null.
function declaredFluidOf( prop, byWidth ) {
	const decl = WIDTHS.map( ( w ) => clean( byWidth[ w ]?.[ `decl:${ prop }` ] ) ).filter( ( v ) => v );
	const form = fluidForm( decl[ 0 ] );
	return form && decl.length === WIDTHS.filter( ( w ) => byWidth[ w ] ).length && decl.every( ( v ) => v === decl[ 0 ] ) ? Object.fromEntries( WIDTHS.filter( ( w ) => byWidth[ w ] ).map( ( w ) => [ w, decl[ 0 ] ] ) ) : null;
}

// The block's default paint of a property at a slot and width, as the baseline a draft value is compared against. The colour of a side the
// block draws no border on is the element's text colour (currentcolor), not a look the block gives that border: a draft border of that
// colour is not "what the block draws by default" once the border is drawn, so it has no baseline and is written.
function drawnBaseline( cal, slot, w, prop ) {
	const side = /^border-(top|right|bottom|left)-color$/.exec( prop )?.[ 1 ];
	if ( side ) {
		const style = defaultPaint( cal, slot, w, `border-${ side }-style` );
		const width = parseFloat( defaultPaint( cal, slot, w, `border-${ side }-width` ) );
		if ( 'none' === style || 'hidden' === style || width <= 0 ) {
			return undefined;
		}
	}
	return defaultPaint( cal, slot, w, prop );
}

// A setting the record places under a class (a sidebar's width, painted while WooCommerce marks the sidebar, or the layout holding
// it, `.is-large`) is no state the draft must show: where the block's default look carries that class on the painted element or on
// an element holding it, the setting paints it at rest, and the resting look is what it is asked about.
function atRest( cal, entry ) {
	const name = /^\.([\w-]+)$/.exec( entry?.state ?? '' )?.[ 1 ];
	const steps = String( entry?.slot ?? '' ).split( ' > ' );
	const carried = !! name && steps.some( ( _, i ) => ( cal.pathClasses?.[ keyOfSlot( cal.pathClasses, steps.slice( 0, i + 1 ).join( ' > ' ) ) ] || [] ).includes( name ) );
	return carried ? { ...entry, state: null } : entry;
}

// Another plugin's block (WooCommerce's cart and checkout) pads its boxes and sets their gaps differently from one release to the next,
// and the record holds the default look of one release: a site on another may draw a different one, so no captured padding or gap is a
// baseline there and the draft's own is written.
const RELEASE_BOUND = /^(?:row-gap|column-gap|padding-(?:top|right|bottom|left))$/;
const releaseBound = ( block, prop ) => ! String( block ).startsWith( 'sgs/' ) && RELEASE_BOUND.test( prop );

// Inherited properties whose computed value on the draft's element proves nothing: a box as narrow as its words inherits a
// `text-align` that places nothing, and written onto a wider live box it would move them.
const OWN_UNREAD = new Set( [ 'text-align' ] );

const varies = ( stylesAt, property ) => WIDTHS.some( ( w ) => clean( stylesAt[ w ]?.[ 'keep:varies' ] ).split( ' ' ).includes( property ) );

// One setting's answer from the resolver: the longhands of its property, each asked at the setting's own slots. `plainAt` is the part's
// reading of the row per width ({ width: plain value | null | undefined }), `stylesAt` the located element's computed styles per width
// ({ width: styles }). Returns { status: 'written' | 'equal' | 'gap', writes, gap?, detail?, how? }.
export function resolveRow( { resolver, row, family, plainAt, stylesAt } ) {
	const place = resolver.placement( row );
	const state = row.css_state || null;
	const byProp = {};
	for ( const w of WIDTHS ) {
		const drafts = longhandDrafts( { family, property: row.css_property, plain: plainAt[ w ], styles: stylesAt[ w ] } );
		for ( const [ prop, text ] of Object.entries( drafts || {} ) ) {
			( byProp[ prop ] ||= {} )[ w ] = text;
		}
	}
	const props = Object.keys( byProp );
	if ( ! props.length ) {
		return { status: 'gap', gap: 'no-value', detail: `the draft's ${ row.css_property } has no CSS form to ask the resolver about` };
	}
	const siblings = {};
	for ( const w of WIDTHS ) {
		const undrawn = SIDES.filter( ( x ) => ! drawnSides( stylesAt[ w ] ).includes( x ) ).flatMap( ( x ) => [ 'color', 'style', 'width' ].map( ( m ) => `border-${ x }-${ m }` ) );
		for ( const [ k, v ] of Object.entries( stylesAt[ w ] || {} ) ) {
			if ( ! k.includes( ':' ) && '' !== clean( v ) && ! undrawn.includes( k ) ) {
				( siblings[ k ] ||= {} )[ w ] = v;
			}
		}
	}
	const fontPx = Object.fromEntries( WIDTHS.map( ( w ) => [ w, fontPxAt( stylesAt[ w ] ) ] ).filter( ( [ , v ] ) => v > 0 ) );
	// The setting this row names is the only one the resolver may choose from (the part's css_element row pairs the setting, the resolver
	// converts the value), and each longhand's answer is put on the node so the next longhand sees a box's other sides as written.
	const node = { attributes: {} };
	const calibration = { ...resolver.cal, settings: { [ row.attr_name ]: atRest( resolver.cal, resolver.cal.settings[ row.attr_name ] ) } };
	const answers = [];
	const meta = {};
	for ( const prop of props ) {
		const draft = byProp[ prop ];
		const fluid = state ? null : declaredFluidOf( prop, stylesAt );
		const res = resolver.resolve( {
			node, calibration, prop, draft, slots: place.slots, state, siblings, fontPx, declaredFluid: fluid,
			// A property the block paints differently from copy to copy (`keep:varies`: WooCommerce spaces every field of a step but the
			// first) has no one default to compare with.
			baseline: ( slot, w ) => ( state || varies( stylesAt, row.css_property ) || releaseBound( resolver.block, prop ) ? undefined : drawnBaseline( resolver.cal, slot, w, prop ) ),
		} );
		answers.push( res );
		for ( const w of 'written' === res.status ? res.writes || [] : [] ) {
			node.attributes[ w.attr ] = 'deep' === w.merge && isObj( w.value ) ? deepMerge( node.attributes[ w.attr ], w.value ) : w.value;
			meta[ w.attr ] = w;
		}
	}
	const written = answers.filter( ( a ) => 'written' === a.status );
	if ( written.length ) {
		const writes = Object.keys( meta ).map( ( attr ) => ( { ...meta[ attr ], value: snapColours( node.attributes[ attr ], { snapshot: resolver.snapshot, log: resolver.log, where: attr, native: 'native' === row.source } ) } ) );
		return { status: 'written', writes, how: written.map( ( a ) => a.how ).find( Boolean ), ...( written.some( ( a ) => a.fluid?.accepted ) ? { fluid: true } : {} ) };
	}
	const gap = answers.find( ( a ) => 'gap' === a.status );
	return gap ? { status: 'gap', gap: gap.gap, detail: gap.detail, writes: [] } : { status: 'equal', writes: [] };
}
