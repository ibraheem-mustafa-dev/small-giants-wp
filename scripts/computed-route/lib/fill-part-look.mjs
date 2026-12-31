// Fill's reader of the shop look settings (template-rework Task 4, Spec 48 FR-48-87): the Cart, Checkout, `sgs/account` and
// `sgs/cart` blocks hold a look setting per WooCommerce part (a part is the framework database's `css_element`), and the
// draft's own element for each part carries the value. This module pairs the two and says what to write.
//
// Everything about a setting comes from the framework database rows handed in (FP-1): its attribute name, the part it paints
// (`css_element`), its CSS property, its type, its tier shape. The draft side is `data/part-locators.json`, run in the page by
// lib/fill-part-look-page.mjs::findPartsInPage (re-exported here). Nothing in this module names an attribute.
//
// The rules:
//   - A part with settings and no locator is `noLocator`; a part with a locator the draft has no element for is `unpaired`.
//   - A value is never averaged: when the instances of one part (two basket lines) differ at a width, the part's setting is
//     not written and both values are reported (`conflicts`).
//   - A responsive setting is written per device only where the draft's narrower value differs from the wider one; a setting
//     that holds one value for every width takes the 1440 value and the widths that differ are reported (`widthVaries`).
//   - A value that is the CSS initial of a look that paints nothing (normal, none, transparent) is not written. Every other
//     value is written and flagged `defaultNotRead`: the block's own default is not read here, so a value that equals it is
//     written all the same.
//   - A look the located element carries that no setting of its part holds is `noSetting`, shaped for a Custom CSS writer:
//     block, part, the look table's selector for the part where it has one, the CSS property, the draft value per width.
import { judgedCopies } from './per-width.mjs';
import { apartFromHolder } from './part-holder.mjs';
import { heightPadded, initialApart, lineWord, ownPointer, tallerInside, writeTwins } from './part-look-fit.mjs';
import { beyondLooks } from './part-look-beyond.mjs';
import { crossFit, lucideSvg } from './close-glyph.mjs';
import { deltaE, parseColour, parseLength, round, snapColour, snapFontFamily, toHex, transformShape } from './normalise.mjs';
import { PX_TOL, SCALE_TOL } from './css-equivalence/tolerance.mjs';
import { sideWord } from './css-equivalence/keywords.mjs';
import { DEFAULT_PROPS } from '../../parity/lib/collect.mjs';
import { RAW_PROPS, composite, rawPrimitive, resolveRow, shadowColourAttr } from './part-look-resolve.mjs';

export { findPartsInPage } from './fill-part-look-page.mjs';
export { heightPadded };

export const WIDTHS = [ 1440, 768, 375 ];
export const TIER_OF = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const CORNERS = [ [ 'topLeft', 'top-left' ], [ 'topRight', 'top-right' ], [ 'bottomRight', 'bottom-right' ], [ 'bottomLeft', 'bottom-left' ] ];

// The computed properties the finder reads from each located element: the main reader's own list (parity/lib/collect.mjs::
// DEFAULT_PROPS, so a part is read for every property a page block is, transform, opacity, gradient, text shadow, outline, grid
// tracks, aspect ratio, every transition and animation timing among them), less the icon properties collectPair reads off the
// painted shape (not computed styles of an element), plus the ones only a part's own look needs (sizes, flex and the four sides
// of margin, border style and corner radius, which the shorthands of the main list do not give one by one).
const PART_PROPS = [
	'width', 'height', 'min-width', 'max-width', 'flex-direction', 'flex-wrap', 'overflow-x', 'scrollbar-width', 'align-self', 'position', 'right', 'bottom', 'font-variant-numeric', 'background-size', 'cursor',
	...SIDES.flatMap( ( s ) => [ `margin-${ s }`, `border-${ s }-style` ] ),
	...CORNERS.map( ( [ , c ] ) => `border-${ c }-radius` ),
];
export const READ_PROPS = [ ...new Set( [ ...DEFAULT_PROPS.filter( ( p ) => ! /^icon-/.test( p ) ), ...PART_PROPS ] ) ];

// What each CSS property a setting can paint is, and how its computed value becomes the setting's value. A property not listed
// is `unsupported` (a boolean switch, a transition, a grid track list): counted, never written.
export const FAMILY = {
	color: 'colour', 'background-color': 'colour', 'border-color': 'colour', 'border-top-color': 'colour', 'border-right-color': 'colour', 'border-bottom-color': 'colour', 'border-left-color': 'colour',
	'font-weight': 'keyword', 'font-style': 'keyword', 'text-transform': 'keyword', 'text-decoration': 'keyword', 'text-align': 'keyword', 'border-style': 'keyword', 'font-family': 'font',
	'align-items': 'keyword', 'align-self': 'keyword', 'justify-content': 'keyword', 'flex-wrap': 'keyword', 'flex-grow': 'keyword', position: 'keyword', 'font-variant-numeric': 'keyword', 'object-fit': 'keyword', cursor: 'keyword',
	'font-size': 'number', 'line-height': 'number', 'letter-spacing': 'number',
	'stroke-width': 'length', width: 'length', height: 'length', 'min-height': 'length', 'min-width': 'length', 'max-width': 'length', gap: 'length', 'column-gap': 'length', 'row-gap': 'length', 'margin-top': 'length', 'margin-bottom': 'length', 'margin-left': 'length', 'margin-right': 'length', 'padding-top': 'length', 'padding-right': 'length', 'padding-bottom': 'length', 'padding-left': 'length', 'border-top-width': 'length', 'border-right-width': 'length', 'border-bottom-width': 'length', 'border-left-width': 'length',
	margin: 'box', padding: 'box', 'border-width': 'box', 'padding-inline': 'inline',
	'border-radius': 'radius',
	border: 'border', 'border-top': 'border', 'border-bottom': 'border', 'border-top-style': 'border',
	'box-shadow': 'shadow',
	'inset-inline-start': 'length',
};
const SIZES = new Set( [ 'width', 'height', 'min-width', 'min-height', 'max-width' ] );
// The editor controls that store a bare number (a size in px with no unit).
const SLIDERS = new Set( [ 'RangeControl', 'NumberControl' ] );
const PX = /^-?[\d.]+px$/;
// A max-width the draft states against the viewport (100vw, 92vw, 100%): the element's own width is the size the draft chose.
const VIEWPORT_CAP = /^(\d+(\.\d+)?vw|100%)$/;
// What the draft states for a size setting's property: { text, own } (`own` when the property itself is stated, so the computed value
// is read), or null when the draft states none. Also stated:
//   - a width stated as a minimum alone, where the box sits at it;
//   - a column's width as a flex basis, or as its track of a two-track grid whose declared columns hold a fraction (`1.35fr 1fr`,
//     measured in the page as `track:width` at each width where the grid has two columns, with `track:share`, the fraction track as its share of
//     the row less the gap, which a typed length setting holds in its place), or the whole row a label is laid apart in (`spread:width`);
//   - a min-height as a declared height (a button drawn `height:66px` is at least that tall), and a min-width as a declared width
//     (a tick box drawn `width:18px` is at least that wide, so a block's own larger minimum never widens it), also where the draft
//     resets the minimum to 0 (`min-width:0`) beside that size;
//   - a max-width capped by the viewport as the declared width (`width:440px;max-width:100vw`); a width of the whole viewport is 100%.
export function statedSize( property, s ) {
	const own = s( `decl:${ property }` );
	// A minimum of 0 is a flex reset (`min-width:0` lets a box shrink), not a size the draft chose: where the draft also declares the box's
	// size in px, that size is the floor, so the tick box's `width:18px;min-width:0` stays 18px wide and WooCommerce's own 20px minimum
	// does not widen it.
	const reset = ( 'min-width' === property || 'min-height' === property ) && /^0(px)?$/.test( own ) && PX.test( s( 'min-height' === property ? 'decl:height' : 'decl:width' ) );
	if ( own && ! reset && ! ( 'max-width' === property && VIEWPORT_CAP.test( own ) ) ) {
		return { text: own, own: true };
	}
	if ( 'width' === property ) {
		if ( s( 'decl:flex-basis' ) ) {
			return { text: s( 'decl:flex-basis' ), own: true };
		}
		const laid = s( 'track:width' ) || s( 'spread:width' );
		if ( laid ) {
			return { text: laid, own: false, ...( s( 'track:share' ) ? { share: s( 'track:share' ) } : {} ) };
		}
		// A width the draft states as a minimum alone (a stepper's number drawn `min-width:22px`): where the box sits at that minimum it is
		// the width the draft chose, so a block that fixes its own width takes the draft's.
		const floor = s( 'decl:min-width' );
		return PX.test( floor ) && px( floor ) > 0 && px( s( 'width' ) ) === px( floor ) ? { text: floor, own: false } : null;
	}
	// A height the draft states as a minimum alone (`min-height:48px`, no height): where the box sits at that minimum its height is the size the
	// draft chose, so a block that fixes its own height (a field WooCommerce draws 50px tall) takes the draft's.
	if ( 'height' === property && PX.test( s( 'decl:min-height' ) ) && px( s( 'height' ) ) === px( s( 'decl:min-height' ) ) ) {
		return { text: s( 'decl:min-height' ), own: false };
	}
	if ( 'min-height' === property || 'min-width' === property ) {
		const size = s( 'min-height' === property ? 'decl:height' : 'decl:width' );
		return size ? { text: size, own: false } : null;
	}
	if ( 'max-width' === property && own ) {
		const width = s( 'decl:width' );
		return width ? { text: '100vw' === width ? '100%' : width, own: false } : { text: own, own: true };
	}
	return null;
}
// The padding the browser gives a button of its own (1px 6px): a draft that states no padding has not chosen it.
const UA_BUTTON_PADDING = { top: 1, right: 6, bottom: 1, left: 6 };
const BORDER_SIDE = { border: 'top', 'border-top': 'top', 'border-bottom': 'bottom', 'border-top-style': 'top' };

// A value that paints nothing (the CSS initial of a look): never written.
const INITIAL = { 'font-style': 'normal', 'text-transform': 'none', 'text-decoration': 'none', 'text-align': 'left', 'box-shadow': 'none', cursor: 'auto' };
// A position is read as whether the part takes room in its parent's flow: static, relative and sticky keep its place (`static`),
// absolute and fixed lift it out (`absolute`), so a count nudged in place reads the same as one left in place. `static` is a
// value, not a look that paints nothing: a count in the flow on a desktop and on the corner on a phone writes both devices.
const FLOW = { static: 'static', relative: 'static', sticky: 'static', absolute: 'absolute', fixed: 'absolute' };

const px = ( v ) => {
	const l = parseLength( v );
	return l && ( 'px' === l.unit || ( '' === l.unit && 0 === l.n ) ) ? l.n : null;
};
const pxText = ( n ) => `${ round( n ) }px`;
const isZero = ( n ) => null === n || Math.abs( n ) < 0.01;
const clean = ( v ) => String( v ?? '' ).trim();

// Whether a part's styles draw a border on one side: a side with no style or no width draws nothing.
const drawsSide = ( s, d ) => ! [ '', 'none', 'hidden' ].includes( s( `border-${ d }-style` ) ) && ! isZero( px( s( `border-${ d }-width` ) ) );
// The first side (top, right, bottom, left) a part's styles draw a border on.
const drawnSide = ( s ) => SIDES.find( ( d ) => drawsSide( s, d ) );
// The colour of one side's line alone (a setting that paints a single side).
const SIDE_COLOUR = /^border-(top|right|bottom|left)-color$/;
const SIDE_COLOURS = SIDES.map( ( d ) => `border-${ d }-color` );

// The size and line thickness at which the live Lucide cross draws the ink of the cross the draft types (a part whose locator names it,
// `glyphCross`): { size, line } (lib/close-glyph.mjs::crossFit), the size in px and the line as the part's setting holds it: a plain number of
// the live glyph's own viewBox units where the locator names that box (`glyphStroke`), rendered px otherwise. null where the part names no
// cross or the read carries no ink width or line thickness. s: a reader of the instance's styles.
function typedCross( s ) {
	const name = s( 'glyph:cross' );
	const ink = Number( s( 'glyph:w' ) );
	const line = Number( s( 'glyph:line' ) );
	const fit = name && ink > 0 && line > 0 ? crossFit( { svg: lucideSvg( name ), ink, line } ) : null;
	return fit ? { size: fit.size, line: s( 'glyph:grid' ) ? fit.stroke : pxText( line ) } : null;
}

// A locator that stands for another part (`sameAs`: a second spelling of one element, which the database's typography and colour rows
// name differently) reads the same element, so it also reads it the same way: the lists of properties the live block paints beyond the
// CSS initial (`keepInitial`) are joined. Returns the parts with those lists carried.
export function sharedReadFlags( parts ) {
	const flags = ( name, seen = new Set() ) => {
		const p = parts[ name ];
		if ( ! p || seen.has( name ) ) {
			return [];
		}
		seen.add( name );
		return [ ...( p.keepInitial || [] ), ...( p.sameAs ? flags( p.sameAs, seen ) : [] ) ];
	};
	return Object.fromEntries( Object.entries( parts ).map( ( [ name, p ] ) => {
		const keep = p.sameAs ? [ ...new Set( flags( name ) ) ] : [];
		return [ name, keep.length ? { ...p, keepInitial: keep } : p ];
	} ) );
}

// The copies of a part with the space its next sibling's own top margin adds below it (`next:space`, lib/fill-part-look-page.mjs) in its
// bottom margin, where it has a bottom margin of its own to extend and `unheld( the sibling's key )` says no setting holds the sibling's.
export function spacedBelow( instances, unheld ) {
	const spaced = ( i ) => {
		const extra = parseFloat( i.styles?.[ 'next:space' ] ) || 0;
		if ( ! extra || ! ( parseFloat( i.styles[ 'margin-bottom' ] ) > 0 ) || ! unheld( i.styles[ 'next:key' ] ) ) {
			return i;
		}
		return { ...i, styles: { ...i.styles, 'margin-bottom': `${ round( parseFloat( i.styles[ 'margin-bottom' ] ) + extra ) }px` } };
	};
	return Object.fromEntries( Object.entries( instances ).map( ( [ w, list ] ) => [ w, list.map( spaced ) ] ) );
}

// A part whose locator marks its padding as drawn (`paddingDrawn`: the block pads it more than a browser pads a button, so
// an unstated padding makes the box taller than the draft's) holds the padding it is read with as the draft's own,
// after any padding a stated height asks of it (heightPadded).
const drawnPadding = ( instances ) => Object.fromEntries( Object.entries( instances ).map( ( [ w, list ] ) => [ w, list.map( ( i ) => ( { ...i, styles: { ...i.styles, ...Object.fromEntries( SIDES.map( ( n ) => [ `decl:padding-${ n }`, i.styles?.[ `padding-${ n }` ] ] ) ) } } ) ) ] ) );

// One axis (0 across, 1 down) of how far an element is moved at rest, from its `translate` or from a `transform` that only
// moves it; null when it is not moved on that axis, undefined when a transform also turns or resizes it.
function offsetAxis( axis, styles ) {
	const own = clean( styles.translate );
	let value = own && 'none' !== own ? own.split( /\s+/ )[ axis ] ?? '0px' : null;
	if ( null === value ) {
		const shape = transformShape( styles.transform );
		if ( ! shape?.pure ) {
			return undefined;
		}
		value = `${ round( 0 === axis ? shape.tx : shape.ty ) }px`;
	}
	return 0 === parseFloat( value ) ? null : value;
}

// An offset setting pair (`…OffsetX` holds translate, its partner translate-y) takes one axis each.
const isOffset = ( property, row ) => 'translate-y' === property || ( 'translate' === property && /OffsetX$/.test( row.attr_name ?? '' ) );
// A shop look table's opacity (`sgs-ext`) is painted as the value it holds and has no measured record to resolve it against, so it
// is converted as a named value: one of the panel's options, or not written.
const isTableOpacity = ( row ) => 'sgs-ext' === row.source && 'opacity' === row.css_property;
const familyOf = ( row ) => ( isOffset( row.css_property, row ) ? 'length' : isTableOpacity( row ) ? 'keyword' : FAMILY[ row.css_property ] );

// A percentage a hovered or chosen element is scaled by (`…Scale`, a number): the draft's own `scale` and the scale of its
// `transform`, 100 where it states neither (a transform that only moves it included), undefined where it turns, skews or
// stretches it.
const isScale = ( row ) => 'transform' === row.css_property && !! row.css_state && 'number' === row.attr_type && /Scale$/.test( row.attr_name ?? '' );
function scalePercent( styles ) {
	const matrix = /^matrix\(([^)]*)\)$/.exec( clean( styles.transform ) );
	const [ a, b, c, d ] = matrix ? matrix[ 1 ].split( ',' ).map( Number ) : [ 1, 0, 0, 1 ];
	const own = clean( styles.scale );
	const [ x, y = x ] = own && 'none' !== own ? own.split( /\s+/ ).map( Number ) : [ 1 ];
	const unread = ! matrix && ! [ '', 'none' ].includes( clean( styles.transform ) );
	return unread || b || c || Math.abs( a - d ) > 0.001 || x !== y ? undefined : round( 100 * a * x );
}

// One computed-style reading of a part's element as the plain value its setting's property holds, or null when the look paints
// nothing, or undefined when it cannot be read. `row` carries css_property and attr_type.
export function primitive( property, styles, row = {}, keepAsked = false ) {
	if ( isOffset( property, row ) ) {
		return offsetAxis( 'translate' === property ? 0 : 1, styles );
	}
	if ( isScale( row ) ) {
		return scalePercent( styles );
	}
	// A mark the live block places by its centre (byCentre): its offset is where the draft mark's centre sits.
	if ( ( 'top' === property || 'right' === property ) && clean( styles[ `centre:${ property }` ] ) ) {
		return clean( styles[ `centre:${ property }` ] );
	}
	// A property no family converts (transform, opacity, a gradient, a timing) is read as its computed text, for the resolver to judge.
	if ( RAW_PROPS.has( property ) ) {
		return rawPrimitive( property, styles, keepAsked || clean( styles[ 'keep:initial' ] ).split( ' ' ).includes( property ) );
	}
	const s = ( p ) => clean( styles[ p ] );
	// A property the part's locator lists as one the live block paints beyond the CSS initial (keepInitial) is read as a forced one.
	const keep = keepAsked || s( 'keep:initial' ).split( ' ' ).includes( property );
	switch ( FAMILY[ property ] ) {
		case 'colour': {
			// A border's colour is that of the first side the draft draws (top, right, bottom, left): a rule on the bottom side alone
			// (a link underlined by `border-bottom`) is the border, and a side with no style or no width draws nothing.
			// A one-side colour (`border-bottom-color`) is read from that side alone, and holds nothing where no line is drawn there.
			const one = SIDE_COLOUR.exec( property )?.[ 1 ];
			if ( one && ! drawsSide( s, one ) ) {
				return null;
			}
			const side = 'border-color' === property ? drawnSide( s ) : 'drawn';
			if ( ! side ) {
				return keep ? 'transparent' : null;
			}
			// A legend that cuts its box's line with no fill of its own takes the colour behind the box (cut:ground).
			const own = parseColour( s( 'border-color' === property ? `border-${ side }-color` : property ) );
			const c = 'background-color' === property && ! ( own && own.a > 0 ) && s( 'cut:ground' ) ? parseColour( s( 'cut:ground' ) ) : own;
			return c && c.a > 0 ? toHex( c ) : ( keep && c ? 'transparent' : null );
		}
		case 'keyword': {
			if ( 'text-decoration' === property ) {
				const v = s( 'text-decoration-line' );
				return 'none' === v && ! keep ? null : v;
			}
			if ( 'border-style' === property ) {
				// The style of the first side the draft draws (a link ruled on its bottom side alone), else the top side's.
				const drawn = drawnSide( s );
				return s( `border-${ drawn || 'top' }-style` ) || undefined;
			}
			let v = s( property );
			if ( 'text-align' === property ) {
				v = { start: 'left', end: 'right' }[ v ] || v;
			}
			if ( 'position' === property ) {
				v = FLOW[ v ] ?? v;
			}
			// Wrapping is a look of a flex row alone: on any other box the computed value says nothing about the draft.
			if ( 'flex-wrap' === property && ! /flex/.test( s( 'display' ) ) ) {
				return null;
			}
			if ( keep ) {
				return '' === v ? undefined : v;
			}
			return '' === v || INITIAL[ property ] === v || 'normal' === v || ( 'auto' === v && 'align-self' === property ) || ( '0' === v && 'flex-grow' === property ) ? null : v;
		}
		case 'font': {
			// A control's browser font (the page read's ua:font: no family stated for it) is no look of the draft's: nothing to write.
			if ( '1' === s( 'ua:font' ) ) {
				return null;
			}
			// The first family of the stack: the fallbacks after it differ between a draft and a theme without changing the look.
			const v = s( 'font-family' ).split( ',' )[ 0 ].trim().replace( /^["']|["']$/g, '' );
			return v || undefined;
		}
		case 'number': {
			if ( 'font-size' === property ) {
				return px( s( 'font-size' ) ) ?? undefined;
			}
			if ( 'line-height' === property ) {
				const size = px( s( 'font-size' ) );
				const lh = px( s( 'line-height' ) );
				// A draft `normal` where the live block paints another line height (keepInitial), or in another font than the page's, is the
				// ratio of one line box of that font (read only there), or the word itself for a writer of CSS (`row.word`).
				const normal = null === lh ? Number( s( 'normal:ratio' ) ) : 0;
				return null === lh || ! size ? ( normal > 0 ? ( row.word ? 'normal' : round( normal ) ) : keep ? 'normal' : null ) : round( lh / size );
			}
			const ls = px( s( 'letter-spacing' ) );
			return keep ? ( null === ls ? 0 : ls ) : ( null === ls || 0 === ls ? null : ls );
		}
		case 'length': {
			// The width of one side's rule (a link's bottom rule that replaces its underline): drawn only where that side has a style and a
			// width. A rule the live block draws there by itself (keepInitial) is 0 where the draft draws none, unless the draft underlines the words:
			// a rule setting written 0 would also drop an underline drawn as text decoration.
			if ( /^border-(top|right|bottom|left)-width$/.test( property ) ) {
				const side = property.split( '-' )[ 1 ];
				const width = px( s( property ) );
				const drawn = null !== width && width > 0 && ! /^(none|hidden)$/.test( s( `border-${ side }-style` ) );
				return drawn ? width : keep && ! /underline/.test( `${ s( 'text-decoration-line' ) } ${ s( 'text-decoration' ) }` ) ? 0 : null;
			}
			// A typed cross where the live block draws a Lucide cross (glyphCross): the size and line thickness that draw the same ink, as the
			// nav drawer's close is fitted (typedCross).
			const cross = typedCross( s );
			if ( cross && [ 'width', 'height', 'stroke-width' ].includes( property ) ) {
				return 'stroke-width' === property ? cross.line : cross.size;
			}
			// A glyph the draft draws as text where the live block draws a drawing (glyphInk): the live glyph's size is the one whose ink fills
			// the draft glyph's ink box (the box of the text itself, not the button around it).
			const ink = Number( s( `glyph:${ 'width' === property ? 'w' : 'h' }` ) );
			const share = Number( s( 'glyph:share' ) );
			if ( ( 'width' === property || 'height' === property ) && share > 0 && ink > 0 ) {
				return round( ink / share );
			}
			// The line of a drawing the draft draws as a drawing (glyphStroke): its width in the live glyph's own viewBox.
			if ( 'stroke-width' === property && s( 'glyph:stroke' ) ) {
				return Number( s( 'glyph:stroke' ) );
			}
			// A size is the draft's look only where the draft states it: an undeclared width or height is the layout's.
			if ( SIZES.has( property ) ) {
				const stated = statedSize( property, s );
				if ( ! stated ) {
					// A minimum height the live block floors on its own (keepInitial) that the draft states none for: the draft's is 0. A width it
					// caps on its own: the draft's part fills its room.
					return keep ? { 'min-height': 0, 'max-width': '100%' }[ property ] ?? null : null;
				}
				if ( '100%' === stated.text && ! stated.own && ( 'max-width' === property || 'width' === property ) ) {
					return '100%';
				}
				// A column the draft states as a share of its row is written as that share where the setting holds a typed length, one per device included;
				// a number or slider setting holds the px read.
				if ( stated.share && ! row.pxOnly && ( 'string' === row.attr_type || 'tier_object' === row.tier_shape ) && ! SLIDERS.has( row.inspector_control_type ) ) {
					return stated.share;
				}
				if ( ! PX.test( stated.text ) ) {
					return undefined;
				}
				if ( ! stated.own ) {
					return px( stated.text );
				}
			}
			let v;
			if ( 'gap' === property ) {
				// A flex or grid element reads its own gap. A gap it never states computes `normal`, which says nothing unless the live block's own
				// stylesheet paints a gap on the part (keepInitial): then it is 0, so the block's gap stops adding to the draft's flush children.
				// An element laid out any other way (block flow) has none: its children are spaced by their own margins, so its gap is 0, and the
				// block's default gap stops adding to them. No display read: nothing is said.
				const flex = /flex|grid/.test( s( 'display' ) );
				const side = s( 'column' === s( 'flex-direction' ) ? 'row-gap' : 'column-gap' );
				v = flex ? ( 'normal' === side && keep ? 0 : px( side ) ) : s( 'display' ) ? 0 : null;
			} else if ( 'inset-inline-start' === property ) {
				// Measured in the page (`start:inset`): a draft places the part with an offset, or with its box's padding.
				v = px( s( 'start:inset' ) );
			} else if ( 'row-gap' === property ) {
				// A row gap is the look only where the element draws more than one row (`rows:gap`): on one row it paints nothing, so
				// the width states none (undefined), and a setting is written only for the widths that stack (tiersFor).
				if ( ! s( 'rows:gap' ) ) {
					return undefined;
				}
				v = px( s( 'rows:gap' ) );
			} else {
				v = px( s( property ) );
			}
			// The space below a copy that a stack draws with its gap (a column of cards 16px apart) is that gap.
			if ( 'margin-bottom' === property && isZero( v ) && px( s( 'stack:gap' ) ) ) {
				v = px( s( 'stack:gap' ) );
			}
			// A label that holds its field draws the space between its words and the field inside itself (a column gap): that
			// space is the label's gap, which a label above its field holds as its bottom margin.
			if ( 'margin-bottom' === property && isZero( v ) && ! s( 'stack:read' ) && px( s( 'label:gap' ) ) ) {
				v = px( s( 'label:gap' ) );
			}
			// A heading the draft's column puts a gap under (stackGapBelow) adds it to its own bottom margin: the live heading sits outside
			// the form, so the form's gap does not reach it.
			if ( 'margin-bottom' === property && null !== v && px( s( 'stack:gap-below' ) ) ) {
				v += px( s( 'stack:gap-below' ) );
			}
			// The space a column draws above a part under an earlier sibling (stackGapBefore) is part of its top margin, as in a box.
			if ( 'margin-top' === property && null !== v && px( s( 'stack:gap-before' ) ) ) {
				v += px( s( 'stack:gap-before' ) );
			}
			// A part whose live holder draws the space below it (heldSpace) has none of its own.
			if ( 'margin-bottom' === property && null !== v && 'true' === s( 'space:held' ) ) {
				v = 0;
			}
			return null === v || ( isZero( v ) && /^(min-|max-)/.test( property ) ) ? null : v;
		}
		case 'box': {
			const key = ( n ) => ( 'border-width' === property ? `border-${ n }-width` : `${ property }-${ n }` );
			// A stand-in read for some sides alone (a locator branch's `only`) states a box of those sides.
			const box = Object.fromEntries( SIDES.filter( ( n ) => key( n ) in styles ).map( ( n ) => [ n, px( s( key( n ) ) ) ] ) );
			if ( ! Object.keys( box ).length || Object.values( box ).includes( null ) ) {
				return undefined;
			}
			// The space below a copy that its stack draws with a gap (checkout steps 40px apart) is the copy's bottom margin.
			if ( 'margin' === property && isZero( box.bottom ) && px( s( 'stack:gap' ) ) ) {
				box.bottom = px( s( 'stack:gap' ) );
			}
			// A label holding its field below its words: the space between them is the label's bottom margin (see 'length').
			if ( 'margin' === property && isZero( box.bottom ) && ! s( 'stack:read' ) && px( s( 'label:gap' ) ) ) {
				box.bottom = px( s( 'label:gap' ) );
			}
			// A heading the draft's column puts a gap under (stackGapBelow): the gap is added to its own bottom margin (see 'length').
			if ( 'margin' === property && px( s( 'stack:gap-below' ) ) ) {
				box.bottom += px( s( 'stack:gap-below' ) );
			}
			// The space a column draws above a box under an earlier sibling (the gift box 16px under the basket's lines) is added to its own top
			// margin: the two never collapse in a flex column or a grid.
			if ( 'margin' === property && px( s( 'stack:gap-before' ) ) ) {
				box.top += px( s( 'stack:gap-before' ) );
			}
			// A checkout row under one that already brings a larger margin (rowAbove): the two collapse to the larger, so the space
			// the draft draws is reached by the difference, a negative top margin.
			if ( 'margin' === property && box.top < ( px( s( 'row:above' ) ) ?? 0 ) - PX_TOL ) {
				box.top = Math.round( ( box.top - px( s( 'row:above' ) ) ) * 100 ) / 100;
			}
			// A heading the draft draws cut out of its box's top border (cutsBorder: a fieldset's legend): the live heading's box rides up the
			// same distance, a negative top margin, so the box's line runs behind it.
			if ( 'margin' === property && px( s( 'border:cut' ) ) < -PX_TOL ) {
				box.top = px( s( 'border:cut' ) );
				// The box's top padding sits between a legend and the content, so it is the live heading's space below.
				box.bottom += px( s( 'cut:below' ) ) ?? 0;
			}
			// A choice tile that draws its mark in flow (a dot, then the words): WooCommerce draws its own mark inside the left padding,
			// so the tile's left padding is where the draft's words start.
			if ( 'padding' === property && px( s( 'mark:text-left' ) ) ) {
				box.left = px( s( 'mark:text-left' ) );
			}
			// A part whose live holder draws the space below it (heldSpace, a checkout step heading in its heading box) has none of
			// its own: the holder's margin setting takes the draft's.
			if ( 'margin' === property && 'true' === s( 'space:held' ) ) {
				box.bottom = 0;
			}
			// A padding the draft never states that equals a button's own browser padding is the browser's, not the draft's look.
			const undeclared = 'padding' === property && SIDES.every( ( n ) => ! s( `decl:padding-${ n }` ) );
			return undeclared && SIDES.every( ( n ) => box[ n ] === UA_BUTTON_PADDING[ n ] ) ? null : box;
		}
		case 'inline': {
			// The left and right padding as one length (a select's padding-inline): none where the two differ, nothing at zero (a
			// browser select's own padding).
			const [ l, r ] = [ px( s( 'padding-left' ) ), px( s( 'padding-right' ) ) ];
			if ( null === l || null === r || Math.abs( l - r ) > PX_TOL ) {
				return undefined;
			}
			return isZero( l ) ? null : l;
		}
		case 'radius': {
			const corners = Object.fromEntries( CORNERS.map( ( [ k, c ] ) => [ k, s( `border-${ c }-radius` ) ] ) );
			if ( Object.values( corners ).some( ( v ) => /\s/.test( v ) || null === px( v ) ) ) {
				return undefined;
			}
			return Object.fromEntries( Object.entries( corners ).map( ( [ k, v ] ) => [ k, px( v ) ] ) );
		}
		case 'border': {
			const side = BORDER_SIDE[ property ];
			const width = px( s( `border-${ side }-width` ) );
			const style = s( `border-${ side }-style` );
			const colour = parseColour( s( `border-${ side }-color` ) );
			return undefined === width || null === width || ! colour ? undefined : { width, style, colour: toHex( colour ) };
		}
		case 'shadow': {
			const v = s( 'box-shadow' );
			if ( ! v || 'none' === v ) {
				// A listed part (keepInitial) says "no shadow" in the block's own word, which takes the live block's shadow away.
				return keep && 'none' === v ? 'none' : null;
			}
			if ( /\),\s*\S/.test( v ) ) {
				return undefined;
			}
			const colour = v.match( /rgba?\([^)]+\)/ )?.[ 0 ];
			const nums = v.replace( colour || '', '' ).trim().split( /\s+/ ).filter( ( t ) => 'inset' !== t );
			const c = parseColour( colour || '' );
			return /inset/.test( v ) || nums.length < 2 || ! c ? undefined : { x: px( nums[ 0 ] ), y: px( nums[ 1 ] ), blur: px( nums[ 2 ] ?? '0px' ), spread: px( nums[ 3 ] ?? '0px' ), colour: toHex( c ) };
		}
		default:
			return undefined;
	}
}

// Whether two plain values are the same look: colours within delta E 2, lengths within half a pixel, everything else equal.
export function samePrimitive( a, b ) {
	if ( a === b ) {
		return true;
	}
	if ( null === a || null === b || undefined === a || undefined === b ) {
		return false;
	}
	if ( 'object' === typeof a && 'object' === typeof b ) {
		const keys = new Set( [ ...Object.keys( a ), ...Object.keys( b ) ] );
		return [ ...keys ].every( ( k ) => samePrimitive( a[ k ], b[ k ] ) );
	}
	if ( 'number' === typeof a && 'number' === typeof b ) {
		return Math.abs( a - b ) <= PX_TOL || Math.abs( a - b ) <= SCALE_TOL;
	}
	const [ ca, cb ] = [ parseColour( a ), parseColour( b ) ];
	if ( ca && cb && /^(#|rgb)/i.test( String( a ) ) && /^(#|rgb)/i.test( String( b ) ) ) {
		return Math.abs( ca.a - cb.a ) < 0.02 && deltaE( ca, cb ) <= 2;
	}
	return String( a ) === String( b );
}

// The sides of a box every copy holds the same length on: { side: length }, undefined where none is (or a copy is no box).
const agreedSides = ( values ) => {
	const boxes = values.every( ( v ) => v && 'object' === typeof v && SIDES.every( ( x ) => x in v ) );
	const same4 = boxes ? SIDES.filter( ( x ) => values.every( ( v ) => samePrimitive( v[ x ], values[ 0 ][ x ] ) ) ) : [];
	return same4.length ? Object.fromEntries( same4.map( ( x ) => [ x, values[ 0 ][ x ] ] ) ) : undefined;
};

// A part's reading at each width as { 1440: value, 768: value, 375: value } plus the instance conflicts:
// `instances` is { width: [ { key, styles } ] }. A width with no element gives undefined for the part.
// `policy` 'majority' (a surface whose block holds one value for every instance, a card template): the value most instances hold is
// the part's, when exactly one value has the most, and the instances that differ are reported as `minority`, never averaged in.
// `policy` 'near-first' (a part's locator, `instances`): the block holds one value for copies a draft spaces almost alike, so lengths
// no more than NEAR_PX from the first copy's read as the first copy's, and the others are reported as `minority`.
// A box (padding, margin, border width) whose copies agree on some sides alone (the summary's rows: no side padding on any, a top one on the
// first) reads as those sides; the sides that differ are reported as a conflict and left to the block.
const NEAR_PX = 4;
const nearFirst = ( values ) => values.every( ( v ) => 'number' === typeof v && 'number' === typeof values[ 0 ] && Math.abs( v - values[ 0 ] ) <= NEAR_PX );

export function readPart( property, instances, row, keep = false, policy = null ) {
	const perWidth = {};
	const conflicts = [];
	const minority = [];
	for ( const w of WIDTHS ) {
		const list = instances[ w ] || [];
		if ( ! list.length ) {
			perWidth[ w ] = undefined;
			continue;
		}
		const values = list.map( ( i ) => primitive( property, i.styles, row, keep ) );
		const first = values[ 0 ];
		if ( values.every( ( v ) => samePrimitive( v, first ) ) ) {
			perWidth[ w ] = first;
		} else {
			const groups = [];
			values.forEach( ( v, n ) => {
				const g = groups.find( ( x ) => samePrimitive( x.value, v ) );
				g ? g.at.push( n ) : groups.push( { value: v, at: [ n ] } );
			} );
			groups.sort( ( a, b ) => b.at.length - a.at.length );
			if ( 'majority' === policy && groups[ 0 ].at.length > groups[ 1 ].at.length && undefined !== groups[ 0 ].value ) {
				perWidth[ w ] = groups[ 0 ].value;
				groups.slice( 1 ).forEach( ( g ) => g.at.forEach( ( n ) => minority.push( { width: w, instance: list[ n ].text || list[ n ].key, value: g.value } ) ) );
			} else if ( 'near-first' === policy && nearFirst( values ) ) {
				perWidth[ w ] = first;
				values.forEach( ( v, n ) => samePrimitive( v, first ) || minority.push( { width: w, instance: list[ n ].text || list[ n ].key, key: list[ n ].key, value: v } ) );
			} else {
				const agreed = agreedSides( values );
				perWidth[ w ] = agreed;
				conflicts.push( { width: w, ...( agreed ? { sides: SIDES.filter( ( x ) => ! ( x in agreed ) ) } : {} ), values: list.map( ( i, n ) => ( { instance: i.text || i.key, value: values[ n ] } ) ) } );
			}
		}
	}
	return { perWidth, conflicts, minority };
}

const unitCompanion = ( attr, names ) => ( names.has( `${ attr }Unit` ) ? `${ attr }Unit` : null );

// A shape setting names its corners instead of measuring them: `square` for none, `round` for corners at least half the box
// the draft draws them on (99px on a 20px dot). `box`: the draft element's styles; with no size read only a pill radius is
// round. Null for any other radius, or a setting that does not list the name.
const PILL_PX = 999;
function shapeName( row, value, box ) {
	const names = JSON.parse( row.enum_values );
	const corners = Object.values( value );
	const sides = [ parseFloat( box?.width ), parseFloat( box?.height ) ].filter( ( n ) => n > 0 );
	const half = sides.length ? Math.min( ...sides ) / 2 : PILL_PX;
	if ( names.includes( 'square' ) && corners.every( ( v ) => 0 === v ) ) {
		return 'square';
	}
	return names.includes( 'round' ) && corners.every( ( v ) => v >= half - PX_TOL ) ? 'round' : null;
}

// The setting's value for one plain value. Returns { value, extra: { companion: value } } or { why }.
export function toSetting( row, value, ctx ) {
	const fam = familyOf( row );
	const names = ctx.names;
	const log = ctx.log || [];
	const slug = ( c, where ) => {
		const hit = ctx.snapshot ? snapColour( c, ctx.snapshot, { log, where } ) : null;
		return hit ? hit.value : c;
	};
	if ( 'radius' === fam && row.enum_values && 'string' === row.attr_type ) {
		const named = shapeName( row, value, ctx.layout );
		if ( named ) {
			return { value: named };
		}
	}
	if ( row.enum_values && 'keyword' !== fam && 'font' !== fam && 'string' === row.attr_type ) {
		return { why: `${ row.attr_name } takes named values (${ String( row.enum_values ).replace( /[\[\]"]/g, '' ) }) and the route has no rule to name the draft's ${ row.css_property }` };
	}
	if ( isScale( row ) ) {
		return { value };
	}
	switch ( fam ) {
		case 'colour': {
			// A block's own colour setting (source 'native', WooCommerce's chip colours) holds a CSS colour, never an SGS palette
			// slug: a palette colour is written as its preset variable, so it still follows the client's palette.
			const held = slug( value, row.attr_name );
			return { value: 'native' === row.source && held !== value && /^[a-z][a-z0-9-]*$/.test( held ) ? `var(--wp--preset--color--${ held })` : held };
		}
		case 'keyword':
			if ( row.enum_values ) {
				const allowed = String( row.enum_values ).replace( /^\[|\]$/g, '' ).split( /[,|]/ ).map( ( t ) => t.trim().replace( /^["']|["']$/g, '' ) );
				const held = allowed.includes( value ) ? value : sideWord( row.css_property, allowed, value, ctx.layout );
				if ( allowed.length > 1 && undefined === held ) {
					return { why: `${ value } is not one of ${ allowed.join( ', ' ) }` };
				}
				return { value: String( held ?? value ) };
			}
			return { value: String( value ) };
		case 'font': {
			const preset = ctx.snapshot ? snapFontFamily( value, ctx.snapshot, { log, where: row.attr_name } ) : null;
			return { value: preset || String( value ).split( ',' )[ 0 ].trim().replace( /^["']|["']$/g, '' ) };
		}
		case 'number': {
			if ( 'number' !== typeof value ) {
				return { why: `the draft's ${ row.css_property } is ${ value }, which no number holds` };
			}
			const unit = unitCompanion( row.attr_name, names );
			// A text setting with no unit beside it holds the CSS length itself (`12px`); a bare number there is read as a spacing
			// preset or dropped by the block's length sanitiser. A line height stays unitless.
			if ( ! unit && 'string' === row.attr_type ) {
				return { value: 'line-height' === row.css_property ? String( round( value ) ) : pxText( value ) };
			}
			const extra = unit ? { [ unit ]: 'line-height' === row.css_property ? '' : 'px' } : {};
			return { value: round( value ), extra };
		}
		case 'length':
			// A width of the whole viewport is held as 100% (statedSize); every other length is a number of pixels, held bare by a
			// setting edited with a slider or number field (the framework database's inspector_control_type: the cart's iconSize).
			// A text setting edited with a slider or number field, or a line width (unitless user units, printed as a number), holds the bare
			// number as text (`2.7`): a block attribute typed string drops a number, and a `px` suffix fails the number check.
			if ( 'number' === typeof value && 'string' === row.attr_type && ( SLIDERS.has( row.inspector_control_type ) || 'stroke-width' === row.css_property ) ) {
				return { value: String( round( value ) ) };
			}
			if ( 'string' === typeof value ) {
				return { value };
			}
			return { value: SLIDERS.has( row.inspector_control_type ) ? round( value ) : pxText( value ) };
		case 'box':
			// A text setting holds one length for every side (`2px`): the four sides are written as one where they agree.
			if ( 'string' === row.attr_type ) {
				const sides = SIDES.map( ( s ) => value[ s ] );
				return sides.every( ( v ) => Math.abs( v - sides[ 0 ] ) <= PX_TOL ) ? { value: pxText( sides[ 0 ] ) } : { why: `${ row.attr_name } holds one ${ row.css_property } for every side and the draft's sides differ (${ sides.map( pxText ).join( ' ' ) })` };
			}
			return { value: Object.fromEntries( SIDES.filter( ( s ) => s in value ).map( ( s ) => [ s, pxText( value[ s ] ) ] ) ) };
		case 'inline':
			return { value: pxText( value ) };
		case 'radius': {
			if ( 'object' === row.attr_type ) {
				return { value: Object.fromEntries( Object.entries( value ).map( ( [ k, v ] ) => [ k, pxText( v ) ] ) ) };
			}
			const all = Object.values( value );
			return all.every( ( v ) => Math.abs( v - all[ 0 ] ) <= PX_TOL ) ? { value: pxText( all[ 0 ] ) } : { why: `${ row.attr_name } holds one radius and the draft's corners differ (${ all.map( pxText ).join( ' ' ) })` };
		}
		case 'border':
			return { value: { width: pxText( value.width ), style: value.style, colour: slug( value.colour, row.attr_name ) } };
		case 'shadow': {
			if ( 'none' === value ) {
				return { value };
			}
			const colourAttr = shadowColourAttr( row.attr_name, names );
			const text = [ value.x, value.y, value.blur, value.spread ].map( ( n ) => ( isZero( n ) ? '0' : pxText( n ) ) ).join( ' ' );
			return colourAttr ? { value: text, extra: { [ colourAttr ]: slug( value.colour, colourAttr ) } } : { value: `${ text } ${ value.colour }` };
		}
		default:
			return { why: `no way to write a ${ row.css_property } value` };
	}
}

// A look-table row's attribute names, by the writer's own naming (prefix plus the column's attribute suffixes): the set of
// settings a row paints, for the rows with no selector on a block.
export function tableAttrs( table ) {
	const out = {};
	const pascal = ( id ) => id.split( '_' ).map( ( p ) => p.charAt( 0 ).toUpperCase() + p.slice( 1 ) ).join( '' );
	for ( const [ id, row ] of Object.entries( table.rows || {} ) ) {
		for ( const col of row.columns || [] ) {
			for ( const [ suffix ] of table.columns?.[ col ]?.attrs || [] ) {
				out[ `${ row.prefix || `sgs${ pascal( id ) }` }${ suffix }` ] = { row: id, column: col };
			}
		}
	}
	return out;
}

// The look table's selector for a part (a row id is the part's css_element with hyphens for underscores), or null.
export function tableSelector( table, part, blockKey ) {
	const row = table.rows?.[ part.replace( /-/g, '_' ) ];
	return row ? ( row[ blockKey ] ?? null ) : null;
}

const same = ( a, b ) => samePrimitive( a, b );

// The tiers one setting holds from its three width readings. `shape` is 'tiers' (a per-device object), 'flat' (one value) or
// 'tier-attr' (a sibling attribute that holds one device's value, row.css_tier). Returns { tiers: { desktop, tablet?, mobile? },
// widthVaries } or { skip: reason }.
function tiersFor( row, perWidth ) {
	const [ d, t, m ] = [ perWidth[ 1440 ], perWidth[ 768 ], perWidth[ 375 ] ];
	if ( 'tablet' === row.css_tier || 'mobile' === row.css_tier ) {
		const wide = 'mobile' === row.css_tier && undefined !== t && null !== t && ! same( t, d ) ? t : d;
		const own = 'tablet' === row.css_tier ? t : m;
		if ( undefined === own || null === own || undefined === wide || null === wide ) {
			return { skip: 'no draft difference' };
		}
		return same( own, wide ) ? { skip: 'no draft difference' } : { tiers: { only: own } };
	}
	if ( undefined === d ) {
		// A part the draft shows only on a narrower device (an icon-only basket button, a phone's add-to-basket bar) is written for those
		// devices alone; a setting that holds one value for every device takes the widest of them.
		const drawnAt = [ t, m ].filter( ( v ) => undefined !== v && null !== v );
		if ( 'tier_object' !== row.tier_shape && drawnAt.length ) {
			return { tiers: { desktop: drawnAt[ 0 ] }, widthVaries: drawnAt.some( ( v ) => ! same( v, drawnAt[ 0 ] ) ) };
		}
		const narrow = 'tier_object' === row.tier_shape ? { ...( undefined !== t && null !== t ? { tablet: t } : {} ), ...( undefined !== m && null !== m && ! same( m, t ) ? { mobile: m } : {} ) } : {};
		return Object.keys( narrow ).length ? { tiers: narrow } : { skip: 'the draft shows no element at 1440' };
	}
	if ( null === d ) {
		return { skip: 'initial value' };
	}
	const tiered = 'tier_object' === row.tier_shape;
	const tiers = { desktop: d };
	let widthVaries = false;
	if ( undefined !== t && null !== t && ! same( t, d ) ) {
		tiers.tablet = t;
	}
	const eff = tiers.tablet ?? d;
	if ( undefined !== m && null !== m && ! same( m, eff ) ) {
		tiers.mobile = m;
	}
	if ( ! tiered ) {
		widthVaries = undefined !== tiers.tablet || undefined !== tiers.mobile;
		return { tiers: { desktop: d }, widthVaries, flat: true };
	}
	return { tiers };
}

// Why a value the draft's element carries at 1440 is not read: a size names what the draft states (`50%`, `100vw`, `3em`), anything else
// the computed value the setting cannot take.
export function unreadWhy( property, styles ) {
	const s = ( p ) => clean( styles?.[ p ] );
	if ( 'row-gap' === property && ! s( 'rows:gap' ) ) {
		return 'the draft draws the children of this element on one row at every width, so its row gap paints nothing';
	}
	if ( SIZES.has( property ) ) {
		return `the draft states ${ property } as ${ statedSize( property, s )?.text || s( property ) || 'nothing' } at 1440, not a length in px the setting takes`;
	}
	return `the draft's ${ property } at 1440${ s( property ) ? ` (${ s( property ) })` : '' } is not a value the route reads for this setting`;
}

// Whether a part's own locator finds only the current element (a menu's item marked aria-current) or only the chosen one (a pressed
// chip, a ticked tile, in every alternative the locator gives): its rest read IS the current look.
// A locator that names another (sameAs) is followed to the one it names.
export function readsCurrent( locators, part ) {
	let loc = locators?.parts?.[ part ];
	for ( let guard = 0; loc?.sameAs && guard < 8; guard++ ) {
		loc = locators.parts?.[ loc.sameAs ] ?? locators.anchors?.[ loc.sameAs ];
	}
	const only = ( match ) => true === match?.ariaCurrent || true === match?.ariaOn;
	return only( loc?.match ) || ( loc?.any?.length > 0 && loc.any.every( ( one ) => only( one.match ) ) );
}

// The part whose located elements show a part's chosen state: a locator's `checkedFrom` (the chosen delivery card for the delivery
// cards, the radio dot inside it for the dot, the pressed chip for a filter's chips), followed through a locator that names another
// (sameAs). Null when the part's locator names none, so its checked rows, and the current rows of a part it names one for, are not read.
export function checkedFromOf( locators, part ) {
	let loc = locators?.parts?.[ part ];
	for ( let guard = 0; loc && ! loc.checkedFrom && loc.sameAs && guard < 8; guard++ ) {
		loc = locators.parts?.[ loc.sameAs ] ?? locators.anchors?.[ loc.sameAs ];
	}
	return loc?.checkedFrom ?? null;
}

// The two names a stored setting's chosen state goes by.
const CHOSEN_STATES = [ 'checked', 'current' ];

// The look rows the reader pairs: every rest-state row with a part and a property, every current-state or checked-state row whose part's
// locator finds the current or chosen element itself (readsCurrent), read from that element as the hover reader reads a hovered one, and every
// checked-state row whose part's locator names where the chosen element is found (checkedFromOf), read from that element.
export const lookRowsOf = ( rows, locators ) => rows.filter( ( r ) => r.css_element && r.css_property && ( ! r.css_state || ( CHOSEN_STATES.includes( r.css_state ) && readsCurrent( locators, r.css_element ) ) || isChosenRow( r, locators ) ) );
// Whether a row holds a part's look while it is chosen, read from the part's `checkedFrom` elements: a checked-state row, or a
// current-state one (a pressed chip's), of a part whose own locator does not already find only the chosen element.
export const isChosenRow = ( r, locators ) => CHOSEN_STATES.includes( r.css_state ) && !! checkedFromOf( locators, r.css_element ) && ! readsCurrent( locators, r.css_element );

// The hover-state rows of a located part the reader pairs: a hover setting for a colour the part's hovered instance shows (the page
// read gains `hover` on each instance: lib/part-look-hover.mjs). Not part of lookRowsOf, whose rows the verify compares at rest.
export const HOVER_LOOK_PROPS = [ 'background-color', 'color', 'border-color', 'box-shadow' ];
export const hoverRowsOf = ( rows ) => rows.filter( ( r ) => r.css_element && 'hover' === r.css_state && HOVER_LOOK_PROPS.includes( r.css_property ) && 'boolean' !== r.attr_type );
// The hover-state lift settings of a part no built-in button declares (a commerce button): lib/fill-builtin-button.mjs writes them.
export const liftRowsOf = ( rows, buttons = [] ) => rows.filter( ( r ) => r.css_element && 'hover' === r.css_state && 'transform' === r.css_property && /HoverLiftDistance$/.test( r.attr_name ) && ! buttons.some( ( b ) => `${ b.prefix }HoverLiftDistance` === r.attr_name ) );

// An instance as the pointer on it shows it: its resting styles with the hovered values over them, and `read` false for an instance no
// hover was read from. A border-top-color the hover changes stands for the colour of every side; one it leaves as at rest says nothing
// about the other sides (a side the element does not draw computes the text colour, which is no line of its own).
const hoveredView = ( instance ) => {
	const h = instance.hover;
	if ( ! h ) {
		return { ...instance, read: false };
	}
	const over = { ...h };
	if ( h[ 'border-top-color' ] && h[ 'border-top-color' ] !== instance.styles?.[ 'border-top-color' ] ) {
		[ 'right', 'bottom', 'left' ].forEach( ( side ) => ( over[ `border-${ side }-color` ] = h[ 'border-top-color' ] ) );
	}
	return { ...instance, styles: { ...instance.styles, ...over }, read: true };
};

// Whether every located instance of a part gets its width only from its grid column (statedSize's track: no width and no flex basis
// of its own, and a track at some width).
export function widthOnlyFromTrack( instances ) {
	const all = WIDTHS.flatMap( ( w ) => instances?.[ w ] || [] );
	return all.some( ( i ) => i.styles?.[ 'track:width' ] ) && all.every( ( i ) => ! i.styles?.[ 'decl:width' ] && ! i.styles?.[ 'decl:flex-basis' ] );
}

// The properties that paint a part's own box (not its words): where a part's element is the very element its holder paints these on, the
// holder's setting carries them.
const BOX_PAINT = new Set( [ 'padding', 'border-color', ...SIDE_COLOURS, 'border-width', 'border-style', 'border-radius', 'background-color', 'box-shadow' ] );
// The box paint that one drawn thing spreads over several properties: a border's colour, width and style are one line, so a holder
// that paints any of them holds all three (the band's width and style with no colour of its own drew in the text colour, a second
// dark line under the holder's hairline: a cart drawer, R131). Every other box property is a family of its own.
const BOX_FAMILY = { 'border-color': 'border', ...Object.fromEntries( SIDE_COLOURS.map( ( p ) => [ p, 'border' ] ) ), 'border-width': 'border', 'border-style': 'border' };
const boxFamily = ( property ) => BOX_FAMILY[ property ] || property;
// Whether a part's box paint is already written by the part that holds it. A locator's `insideOf` names the part whose live element
// holds this one's (the free-delivery band inside the drawer's footer); when the draft draws both as one element (the same draft
// element at every width either is read), a property both have a setting for, or one the holder's setting covers through its family
// (BOX_FAMILY), is the holder's, and writing it on the inner part too paints it twice (the band's 24px side padding inside the
// footer's 24px, the delivery line 364px wide where the draft's is 412px) or paints it unfinished (a border width with no colour).
// A padding is the exception that is still written, as 0: the block may pad the inner part itself.
function drawnByHolder( part, loc, property, reads, look ) {
	const holder = loc?.insideOf;
	return look.some( ( r ) => r.css_element === holder && boxFamily( r.css_property ) === boxFamily( property ) ) && oneWithHolder( part, holder, reads );
}

// Whether the draft draws a part and the part its locator's `insideOf` names as one element, at every width either is shown as the page
// opens (a copy only a press shows, `folded`, says nothing about it). Its box
// paint is then the holder's, a look no setting holds included (that is the holder's own Custom CSS row): the summary card's shadow, read
// on the order lines' box because the draft puts the lines straight in the card, drew a second shadow inside the card.
function oneWithHolder( part, holder, reads ) {
	const keys = ( p ) => WIDTHS.map( ( w ) => ( reads?.[ p ]?.[ w ] || [] ).filter( ( i ) => ! i.folded ).map( ( i ) => i.key ).sort().join( '|' ) ).filter( Boolean );
	const mine = keys( part );
	const theirs = keys( holder );
	return mine.length > 0 && mine.length === theirs.length && mine.every( ( k, i ) => k === theirs[ i ] );
}

const SPACE_PROPS = [ 'margin', 'padding' ].flatMap( ( p ) => SIDES.map( ( side ) => `${ p }-${ side }` ) );
// Space a copy takes beside its own box, read from its stack or label (`stack:gap` and the like).
const SPACE_BESIDE = [ 'stack:gap', 'stack:gap-before', 'stack:gap-below', 'next:space', 'label:gap' ];

// A part's copies with, at each width where `container` is read only after a press (`folded`) and holds no such part, a copy
// taking no space: the draft draws no such element there, so the space the block adds for it comes to nothing. For a part
// whose locator names that container (`noneWhenFolded`): one the block still draws while the container is folded.
export function emptiedWhereFolded( instances, container, reads ) {
	const out = { ...instances };
	WIDTHS.forEach( ( w, i ) => {
		const folded = reads[ container ]?.[ w ]?.length && reads[ container ][ w ].every( ( x ) => x.folded );
		const donor = WIDTHS.slice( 0, i ).reverse().concat( WIDTHS.slice( i + 1 ) ).map( ( other ) => instances[ other ]?.find( ( x ) => ! x.folded && ! x.fallback ) ).find( Boolean );
		if ( folded && donor && ! instances[ w ]?.length ) {
			out[ w ] = [ { ...donor, folded: true, styles: { ...donor.styles, ...Object.fromEntries( SPACE_PROPS.map( ( p ) => [ p, '0px' ] ) ), ...Object.fromEntries( SPACE_BESIDE.map( ( p ) => [ p, '' ] ) ) } } ];
		}
	} );
	return out;
}

// The copies of a part as drawn with no padding of their own.
const unpadded = ( inst ) => Object.fromEntries( Object.entries( inst ).map( ( [ w, list ] ) => [ w, list.map( ( i ) => ( { ...i, styles: { ...i.styles, ...Object.fromEntries( SIDES.map( ( x ) => [ `padding-${ x }`, '0px' ] ) ), 'mark:text-left': '' } } ) ) ] ) );

// The last compound selector of each selector in a list (`.a .b.is-x > .c` gives `.c`, and `.a .b.is-x` for its parent side).
const lastCompound = ( sel ) => String( sel ).trim().split( /\s+/ ).pop();
// Whether a compound selector is `base` itself or `base` narrowed by more classes, states or attributes (`.layout.is-large`).
const narrows = ( compound, base ) => !! base && compound.startsWith( base ) && /^([.:[#]|$)/.test( compound.slice( base.length ) );

// Whether a part's live element is the column of the grid the draft draws it in. The draft's grid is the element its parent part is
// located at (the part whose draft element is this part's draft element's parent); the part is that grid's column on the live page
// when its live selector names it as a direct child (`A > B`) of that part's live element. A column width the draft gives only as a
// grid track belongs there: another part paired with the same draft element (a card inside the column) fills the column, so the
// track width is not its own, and on a part painted at every width it would also hold where the grid stacks.
export function holdsColumn( part, reads, liveSelectors = {} ) {
	const keysOf = ( p ) => WIDTHS.flatMap( ( w ) => ( reads?.[ p ]?.[ w ] || [] ).map( ( i ) => i.key ) ).filter( ( k ) => 'string' === typeof k && k.includes( '>' ) );
	const parents = new Set( keysOf( part ).map( ( k ) => k.slice( 0, k.lastIndexOf( '>' ) ) ) );
	const grids = Object.keys( reads || {} ).filter( ( g ) => g !== part && liveSelectors[ g ] && keysOf( g ).some( ( k ) => parents.has( k ) ) );
	return String( liveSelectors[ part ] || '' ).split( ',' ).some( ( one ) => {
		const child = /^(.*\S)\s*>\s*[^\s>]+$/.exec( one.trim() );
		return !! child && grids.some( ( g ) => String( liveSelectors[ g ] ).split( ',' ).some( ( gs ) => narrows( lastCompound( child[ 1 ] ), lastCompound( gs ) ) ) );
	} );
}

// Pairs the draft with the settings. Inputs:
//   block, rows (the block's settings: attr_name, attr_type, css_property, css_element, css_state, css_tier, is_responsive,
//   tier_shape, enum_values), names (every attribute name of the block, for companions), locators ({ anchors, parts }),
//   reads ({ part: { width: [ instance ] } }), snapshot, selectorOf( part ) (the look table's selector or null),
//   faultOf( attr ) (a known-fault reason or null), partRows (the look table's parts present on this block), liveSelectors
//   ({ part: the selector that finds the part on the live page }, lib/part-look-verify.mjs::liveSelectorsFor: which part is a grid's
//   column, holdsColumn).
// Returns { writes, settings, unpaired, noLocator, noSetting, conflicts, unsupported, widthVaries, counts }.
export function buildLook( { block, rows, names, locators, reads, snapshot = null, selectorOf = () => null, faultOf = () => null, tableParts = [], switches = null, force = null, policy = null, liveSelectors = {}, hoverSkip = [], resolver = null, bodyLineHeight = null } ) {
	const out = { block, writes: [], settings: {}, unpaired: [], noLocator: [], noSetting: [], conflicts: [], minority: [], gaps: [], unsupported: {}, widthVaries: [], atInitial: [], log: [] };
	const nameSet = names instanceof Set ? names : new Set( names );
	const apart = apartFromHolder( reads );
	const look = lookRowsOf( rows, locators );
	// `hoverSkip`: parts whose hover look another reader owns (a built-in button's preset match, lib/fill-builtin-button.mjs).
	const hoverRows = hoverRowsOf( rows ).filter( ( r ) => ! hoverSkip.includes( r.css_element ) && ! look.includes( r ) );
	const stateful = rows.filter( ( r ) => r.css_element && r.css_property && r.css_state && ! look.includes( r ) && ! hoverRows.includes( r ) );
	const parts = [ ...new Set( [ ...look, ...hoverRows ].map( ( r ) => r.css_element ) ) ].sort();
	const mark = ( row, status, reason, extra = {} ) => {
		out.settings[ row.attr_name ] = { status, reason, part: row.css_element, ...extra };
	};
	for ( const r of stateful ) {
		mark( r, 'not-written', `a state setting (${ r.css_state }) the route does not read`, { code: 'state' } );
	}
	for ( const part of parts ) {
		const partRows = look.filter( ( r ) => r.css_element === part && ! isChosenRow( r, locators ) );
		const checkedRows = look.filter( ( r ) => r.css_element === part && isChosenRow( r, locators ) );
		const hoverHere = [ ...hoverRows.filter( ( r ) => r.css_element === part ), ...checkedRows ];
		const loc = locators.parts[ part ];
		const onlyBlocks = loc?.blocks;
		if ( ! loc || ( onlyBlocks && ! onlyBlocks.includes( block ) ) ) {
			out.noLocator.push( { part, settings: partRows.length + hoverHere.length, tableRow: tableParts.includes( part ) } );
			[ ...partRows, ...hoverHere ].forEach( ( r ) => mark( r, 'not-written', 'no locator', { code: 'noLocator' } ) );
			continue;
		}
		// A part drawn in two states (a delivery card chosen and not) is read at rest from the copies not in the checked state, and its
		// checked rows from the chosen copies (checkedFromOf): the chosen card's own look no longer reads as a conflict among the cards.
		const chosenFrom = checkedFromOf( locators, part );
		const chosen = chosenFrom ? reads[ chosenFrom ] || {} : {};
		const chosenKeys = new Set( WIDTHS.flatMap( ( w ) => ( chosen[ w ] || [] ).map( ( i ) => i.key ) ).filter( Boolean ) );
		const restOf = ( byWidth = {} ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, ( byWidth[ w ] || [] ).filter( ( i ) => ! chosenKeys.has( i.key ) ) ] ) );
		const everyone = reads[ part ] || {};
		const unchosen = restOf( everyone );
		const instances = chosenKeys.size && WIDTHS.some( ( w ) => unchosen[ w ].length ) ? unchosen : everyone;
		const found = ( name ) => WIDTHS.some( ( w ) => ( ( 'string' === typeof name ? reads[ name ] : instances )?.[ w ] || [] ).length );
		// A visibility switch hides its part when the draft draws no such element at any width, and only where the part's
		// neighbours are found (a failed read never hides anything). Which value hides comes from the data file, never the name.
		// An instance read only as a stand-in for a part the draft does not draw (`fallback`, the row for the rule between rows) does not count as
		// the part drawn: its look is read, but the switch still hides the part.
		const drawn = ( w ) => ( instances[ w ] || [] ).some( ( i ) => ! i.fallback );
		const isSwitch = ( r ) => 'boolean' === r.attr_type && ( 'boolean-visibility' === r.role || undefined !== switches?.roles?.[ r.role ]?.[ r.css_property ]?.setWhenDrawn );
		for ( const row of partRows.filter( isSwitch ) ) {
			const hides = switches?.roles?.[ row.role ]?.[ row.css_property ];
			const draft = Object.fromEntries( WIDTHS.map( ( w ) => [ w, drawn( w ) ? 'drawn' : 'absent' ] ) );
			if ( ! hides ) {
				mark( row, 'not-written', 'the database does not say which value hides this part and the switches data names none', { code: 'switchDirection' } );
			} else if ( hides.setWhenDrawn ) {
				if ( WIDTHS.some( drawn ) && ( loc.neighbours || [] ).every( found ) ) {
					const fault = faultOf( row.attr_name );
					out.writes.push( { attr: row.attr_name, value: true, part, property: row.css_property, draft, visibility: false, structure: true, ...( fault ? { knownFault: fault } : {} ) } );
					mark( row, 'written', null, { code: 'drawn' } );
				} else {
					mark( row, 'not-written', 'the draft does not draw this part (or its neighbours are not found), so the switch stays off', { code: 'notDrawn' } );
				}
			} else if ( WIDTHS.some( drawn ) ) {
				mark( row, 'not-written', 'the draft draws this part, so it stays', { code: 'drawn' } );
			} else if ( ! ( loc.neighbours || [] ).length || ! loc.neighbours.every( found ) ) {
				mark( row, 'not-written', 'the neighbours of the part are not found in the draft, so nothing is hidden', { code: 'neighboursNotFound' } );
			} else {
				const fault = faultOf( row.attr_name );
				out.writes.push( { attr: row.attr_name, value: hides.hideWhen, part, property: row.css_property, draft, visibility: true, ...( fault ? { knownFault: fault } : {} ) } );
				mark( row, 'written', null, { code: 'hidden' } );
			}
		}
		const partLook = partRows.filter( ( r ) => ! isSwitch( r ) );
		// The space below the part includes the next element's own top margin where that element has no margin setting to hold it.
		const unheld = ( key ) => ! Object.entries( reads ).some( ( [ other, byWidth ] ) => WIDTHS.some( ( w ) => ( byWidth[ w ] || [] ).some( ( i ) => i.key === key ) ) && look.some( ( r ) => r.css_element === other && /^margin/.test( r.css_property ?? '' ) ) );
		const hovered = Object.fromEntries( WIDTHS.map( ( w ) => [ w, ( instances[ w ] || [] ).map( hoveredView ) ] ) );
		const stateInst = ( r ) => ( isChosenRow( r, locators ) ? chosen : hovered );
		if ( ! found() ) {
			if ( partLook.length || hoverHere.length ) {
				out.unpaired.push( { part, settings: partLook.length + hoverHere.length, tableRow: tableParts.includes( part ) } );
				[ ...partLook, ...hoverHere ].forEach( ( r ) => mark( r, 'not-written', 'the draft has no element for this part', { code: 'unpaired' } ) );
			}
			continue;
		}
		// A part whose locator reads one property from another part's element (`propsFrom`: a stepper's weight is its number's).
		// A margin the other element does not draw (a picker's box with no space above it) is still read from the part's own element.
		const readFrom = ( r ) => {
			const other = loc.propsFrom?.[ r.css_property ];
			if ( ! other || ! found( other ) ) {
				return instances;
			}
			const bare = /^margin/.test( r.css_property ) && WIDTHS.every( ( w ) => ( reads[ other ][ w ] || [] ).every( ( i ) => ! parseFloat( i.styles?.[ r.css_property ] ) ) );
			return bare ? instances : reads[ other ];
		};
		// A control the draft gives a height that the block has no height setting for is that tall by its padding.
		const heightless = ! rows.some( ( r ) => r.css_element === part && /(^|,)(min-)?height(,|$)/.test( r.css_property ?? '' ) );
		const taller = tallerInside( { reads, lineHeight: bodyLineHeight, held: !! liveSelectors?.[ part ] && !! controlHeight( instances ) } );
		const padded = ( r ) => ( loc.paddingDrawn ? drawnPadding( heightless ? heightPadded( readFrom( r ), bodyLineHeight, false, taller ) : readFrom( r ) ) : heightPadded( instances, bodyLineHeight, loc.stretchPadded, taller ) );
		for ( let [ stored, inst ] of [ ...partLook.map( ( r ) => [ r, 'padding' === r.css_property && ( loc.paddingDrawn || heightless ) ? padded( r ) : /^margin(-bottom)?$/.test( r.css_property ?? '' ) && ! loc.stackGap && ! loc.stackGapBelow ? spacedBelow( readFrom( r ), unheld ) : readFrom( r ) ] ), ...hoverHere.map( ( r ) => [ r, stateInst( r ) ] ) ] ) {
			if ( loc.noneWhenFolded && /^(margin|padding)/.test( stored.css_property ?? '' ) && ! stored.css_state ) {
				inst = emptiedWhereFolded( inst, loc.noneWhenFolded, reads );
			}
			// A setting that paints several properties of one kind at once (an icon's `height,width`) is read as its first, and
			// written only where the draft states the same value for every one of them.
			const together = String( stored.css_property ).split( ',' );
			const kinds = new Set( together.map( ( p ) => FAMILY[ p ] ) );
			const row = 1 < together.length && 1 === kinds.size && ! kinds.has( undefined ) ? { ...stored, css_property: together[ 0 ] } : stored;
			const fam = familyOf( row );
			// A property no family converts is read as its computed text where the record places the setting (the resolver judges it).
			const raw = ! fam && RAW_PROPS.has( row.css_property ) && !! resolver?.holds( row );
			if ( ( ! fam && ! raw ) || 'boolean' === row.attr_type ) {
				out.unsupported[ row.css_property ] = ( out.unsupported[ row.css_property ] || 0 ) + 1;
				mark( row, 'not-written', `${ row.css_property } is not a look the route reads`, { code: 'unsupported' } );
				continue;
			}
			// A wrapper read from a borrowed element (`borrowed`: the draft draws no box of its own for it) gives space only: the rest of
			// that element's look is painted by the part whose element it is.
			if ( ! /^(margin|padding|gap|row-gap|column-gap)/.test( row.css_property ?? '' ) && WIDTHS.some( ( w ) => ( inst[ w ] || [] ).some( ( i ) => i.borrowed ) ) ) {
				inst = Object.fromEntries( WIDTHS.map( ( w ) => [ w, ( inst[ w ] || [] ).filter( ( i ) => ! i.borrowed ) ] ) );
				if ( ! WIDTHS.some( ( w ) => inst[ w ].length ) ) {
					mark( row, 'not-written', 'the draft draws no box of its own for this wrapper, so only its space is read', { code: 'borrowed' } );
					continue;
				}
			}
			if ( 'width' === row.css_property && widthOnlyFromTrack( inst ) && ! holdsColumn( part, reads, liveSelectors ) ) {
				mark( row, 'not-written', 'the draft gives this element its width only as a grid column, and on the live page this part is not that column (the column\'s own setting holds the width; the part fills it)', { code: 'notColumn' } );
				continue;
			}
			// The holder's own padding is the one the draft draws: the part inside it has none, whatever the live block pads it by.
			const inner = 'padding' === row.css_property && drawnByHolder( part, loc, row.css_property, reads, look );
			if ( ! inner && BOX_PAINT.has( row.css_property ) && drawnByHolder( part, loc, row.css_property, reads, look ) ) {
				mark( row, 'not-written', `the draft draws this part and ${ loc.insideOf } as one element, and ${ loc.insideOf } holds ${ row.css_property } (the part sits inside it on the live page, so writing it again paints it twice)`, { code: 'heldByOuter' } );
				continue;
			}
			if ( 'hover' === stored.css_state && ! WIDTHS.some( ( w ) => ( inst[ w ] || [] ).some( ( i ) => i.read ) ) ) {
				mark( row, 'not-written', `a state setting (${ stored.css_state }) the pointer was not put on in the draft, so it is not read from the resting look`, { code: 'state' } );
				continue;
			}
			if ( isChosenRow( stored, locators ) && ! WIDTHS.some( ( w ) => ( inst[ w ] || [] ).length ) ) {
				mark( row, 'not-written', `a state setting (${ stored.css_state }) the draft shows no chosen element for, so it is not read from the resting look`, { code: 'state' } );
				continue;
			}
			const own = !! force?.has( row.attr_name ) || !! resolver?.paintsOwn?.( row, primitive, inst );
			const initial = ! own && initialApart( { row: stored, part, plain: readPart( row.css_property, inst, row, false, loc.instances || policy ).perWidth, apart } );
			const asked = own || initial;
			let { perWidth, conflicts, minority } = readPart( row.css_property, inner ? unpadded( inst ) : inst, row, asked, loc.instances || policy );
			// What only a press shows does not unsettle what the page shows as it opens: a width read that way whose copies differ stays unread.
			const unsettled = conflicts.filter( ( c ) => inst[ c.width ].every( ( i ) => i.folded ) ).map( ( c ) => c.width );
			if ( unsettled.length ) {
				inst = { ...inst, ...Object.fromEntries( unsettled.map( ( w ) => [ w, [] ] ) ) };
				( { perWidth, conflicts, minority } = readPart( row.css_property, inner ? unpadded( inst ) : inst, row, asked, loc.instances || policy ) );
			}
			// A chosen look on a property the part's locator lists (`keepChosen`) is written even when it equals the resting one: the live
			// block paints its chosen element its own way there (the selected thumbnail's border takes the primary colour), so the
			// resting value on the chosen element is a look to set, not nothing.
			const ownChosen = isChosenRow( stored, locators ) && ( loc.keepChosen || [] ).includes( row.css_property );
			// A scale the block sets by default is a look the state has already, so a draft that is not scaled there still has a value to write.
			const scaledByDefault = isScale( row ) && Number( row.default_value || 100 ) !== 100;
			if ( ( 'hover' === stored.css_state || isChosenRow( stored, locators ) ) && ! ownChosen && ! scaledByDefault && ! conflicts.length ) {
				// Written only where the state changes the look: a hovered or chosen value equal to the resting one is nothing to set.
				const rest = readPart( row.css_property, instances, row, asked, policy ).perWidth;
				if ( WIDTHS.every( ( w ) => samePrimitive( rest[ w ], perWidth[ w ] ) ) ) {
					mark( row, 'not-written', `the draft shows the same look ${ 'hover' === stored.css_state ? 'hovered' : 'chosen' } as at rest`, { code: 'noDifference' } );
					continue;
				}
			}
			minority.length && out.minority.push( { part, attr: row.attr_name, property: row.css_property, perWidth, minority } );
			conflicts.length && out.conflicts.push( { part, attr: row.attr_name, property: row.css_property, conflicts } );
			if ( conflicts.length && ! ( 'tier_object' === row.tier_shape && conflicts.every( ( c ) => c.sides ) ) ) {
				mark( row, 'not-written', 'the part\'s instances differ', { code: 'conflict' } );
				continue;
			}
			// (a property whose instances differ reads undefined at that width, so it differs from the first's value there)
			const split = together.slice( 1 ).some( ( p ) => {
				const other = readPart( p, inst, { ...stored, css_property: p }, asked, policy ).perWidth;
				return WIDTHS.some( ( w ) => ! samePrimitive( other[ w ], perWidth[ w ] ) );
			} );
			if ( split ) {
				mark( row, 'not-written', `the draft states different values for the properties the setting paints together (${ stored.css_property })`, { code: 'splitLook' } );
				continue;
			}
			// A typed cross's size and line are a conversion of the glyph's ink, which no measured paint predicts: written as converted.
			const converted = [ 'width', 'height', 'stroke-width' ].includes( row.css_property ) && judgedCopies( inst ).some( ( i ) => typedCross( ( p ) => String( i.styles?.[ p ] ?? '' ) ) );
			// A state's scale is a plain percentage and `translate-y` names one axis of `translate`: neither is a CSS declaration the
			// resolver can be asked about, so both are written as read.
			const plainNumber = isScale( row ) || 'translate-y' === row.css_property;
			// The block's default for this property is off once a sibling part's setting is saved, so it is no baseline to judge against.
			const unfloored = !! resolver?.switchedOffBy?.( row ).some( ( e ) => found( e ) );
			// A setting the record places is written through the main road's resolver (lib/part-look-resolve.mjs): baseline, equivalence,
			// tiers, clamp and tokens are its. A reading that paints nothing at every width has nothing to ask it.
			// A part drawn only after a press (`revealedBy`) was never painted in the block's site look, so the resolver has no effect to
			// match: its value is written directly, as a border is. A property read as text has no other writer.
			const unpainted = !! loc.revealedBy && ! raw;
			if ( ! converted && ! plainNumber && ! unfloored && ! unpainted && resolver?.holds( row ) && ! composite( row, fam, nameSet ) && WIDTHS.some( ( w ) => null !== perWidth[ w ] && undefined !== perWidth[ w ] ) ) {
				const stylesAt = Object.fromEntries( WIDTHS.map( ( w ) => [ w, ( inst[ w ] || [] )[ 0 ]?.styles ] ) );
				let res = resolveRow( { resolver, row, family: fam, plainAt: perWidth, stylesAt } );
				// One value for every width: what only a press shows does not unsettle what the page shows as it opens.
				const folded = WIDTHS.filter( ( w ) => inst[ w ]?.length && inst[ w ].every( ( i ) => i.folded ) );
				if ( 'gap' === res.status && 'shape' === res.gap && folded.length && folded.length < WIDTHS.length ) {
					const shown = ( byWidth ) => Object.fromEntries( Object.entries( byWidth ).filter( ( [ w ] ) => ! folded.includes( Number( w ) ) ) );
					res = resolveRow( { resolver, row, family: fam, plainAt: shown( perWidth ), stylesAt: shown( stylesAt ) } );
				}
				// A share the resolver refuses (the setting's record shows no typed length) is written as the px read: the property is never left unwritten for it.
				if ( 'gap' === res.status && WIDTHS.some( ( w ) => String( perWidth[ w ] ).startsWith( 'calc(' ) ) ) {
					perWidth = readPart( row.css_property, inner ? unpadded( inst ) : inst, { ...row, pxOnly: true }, asked, loc.instances || policy ).perWidth;
					res = resolveRow( { resolver, row, family: fam, plainAt: perWidth, stylesAt } );
				}
				const base = ( a ) => String( a ).replace( /(Tablet|Mobile|Tier|Unit)$/, '' );
				const mine = ( res.writes || [] ).filter( ( x ) => base( x.attr ) === base( row.attr_name ) );
				const fault = faultOf( row.attr_name );
				if ( 'written' === res.status && mine.length ) {
					const draft = Object.fromEntries( WIDTHS.map( ( w ) => [ w, perWidth[ w ] ] ) );
					for ( const x of mine ) {
						const own = x.attr === row.attr_name;
						out.writes.push( { attr: x.attr, value: x.value, part, property: own ? stored.css_property : `${ row.css_property } (companion of ${ row.attr_name })`, draft, resolved: res.how || true, ...( own ? {} : { companionOf: row.attr_name } ), ...( own && fault ? { knownFault: fault } : {} ), ...( res.fluid ? { fluid: true } : {} ) } );
						const companion = own ? null : rows.find( ( r ) => r.attr_name === x.attr && r.css_state && ! look.includes( r ) );
						companion && mark( companion, 'written', null, { code: 'companion' } );
					}
					mark( row, 'written', null, { code: 'resolved', ...( fault ? { knownFault: fault } : {} ) } );
				} else if ( 'written' === res.status ) {
					mark( row, 'not-written', `the resolver placed the draft's ${ row.css_property } on ${ ( res.writes || [] ).map( ( x ) => x.attr ).join( ', ' ) }, not on this setting`, { code: 'resolvedElsewhere' } );
				} else if ( 'equal' === res.status ) {
					mark( row, 'not-written', 'the draft shows what the block draws by default', { code: 'atDefault', draft: Object.fromEntries( WIDTHS.map( ( w ) => [ w, perWidth[ w ] ] ) ) } );
				} else {
					out.gaps.push( { block, setting: row.attr_name, what: `${ res.gap }: ${ res.detail }`, evidence: JSON.stringify( perWidth ) } );
					out.noSetting.push( { block, part, selector: selectorOf( part ), property: stored.css_property, draft: Object.fromEntries( WIDTHS.map( ( w ) => [ w, perWidth[ w ] ?? null ] ) ), state: stored.css_state || 'rest', why: res.detail } );
					mark( row, 'not-written', res.detail, { code: 'resolverGap', gap: res.gap } );
				}
				// An initial value the part's own box does not give it is written though the resolver measured no difference from the block.
				if ( ! initial || 'equal' !== res.status ) {
					continue;
				}
			}
			// A line the draft leaves to the font is the word, held in the setting's unit with no number beside it (lib/resolve.mjs).
			const unit = ! row.css_state && lineWord( { row, instances: inst, read: perWidth, names: nameSet } );
			if ( unit ) {
				out.writes.push( { attr: unit, value: 'normal', part, property: `line-height (companion of ${ row.attr_name })`, draft: Object.fromEntries( WIDTHS.map( ( w ) => [ w, 'normal' ] ) ), companionOf: row.attr_name, defaultNotRead: true } );
				mark( row, 'written', null, { code: 'natural' } );
				continue;
			}
			const t = tiersFor( row, perWidth );
			if ( t.skip ) {
				if ( 'initial value' === t.skip ) {
					out.atInitial.push( { part, attr: row.attr_name } );
				}
				const size = SIZES.has( row.css_property );
				// An element the draft does draw at 1440 whose value the route cannot read is not an absent element: say what it states.
				const shown = t.skip.startsWith( 'the draft shows' ) && ( inst[ 1440 ] || [] ).length;
				if ( shown ) {
					mark( row, 'not-written', unreadWhy( row.css_property, inst[ 1440 ][ 0 ].styles ), { code: 'unreadable' } );
					continue;
				}
				mark( row, 'not-written', t.skip, { code: 'initial value' === t.skip ? ( size ? 'undeclared' : 'initial' ) : ( t.skip.startsWith( 'the draft shows' ) ? 'absent' : 'noDifference' ) } );
				continue;
			}
			const shaped = {};
			let failed = null;
			const entries = 'only' in t.tiers ? [ [ 'only', t.tiers.only ] ] : Object.entries( t.tiers );
			for ( const [ tier, v ] of entries ) {
				const s = toSetting( row, v, { names: nameSet, snapshot, log: out.log, layout: ( inst[ 1440 ] || inst[ 768 ] || inst[ 375 ] || [] )[ 0 ]?.styles } );
				if ( s.why ) {
					failed = s.why;
					break;
				}
				shaped[ tier ] = s;
			}
			if ( failed ) {
				mark( row, 'not-written', failed, { code: 'shape' } );
				continue;
			}
			const tierObject = 'tier_object' === row.tier_shape && ! ( 'only' in shaped );
			const value = 'only' in shaped ? shaped.only.value : ( tierObject ? Object.fromEntries( Object.entries( shaped ).map( ( [ k, s ] ) => [ k, s.value ] ) ) : shaped.desktop.value );
			const extra = Object.assign( {}, ...Object.values( shaped ).map( ( s ) => s.extra || {} ) );
			const fault = faultOf( row.attr_name );
			const pairedColour = 'shadow' === fam ? Object.keys( extra )[ 0 ] : undefined;
			const draft = Object.fromEntries( WIDTHS.map( ( w ) => [ w, perWidth[ w ] ] ) );
			out.writes.push( { attr: row.attr_name, value, part, property: stored.css_property, draft, defaultNotRead: true, ...( pairedColour ? { pairedColour } : {} ), ...( fault ? { knownFault: fault } : {} ), ...( t.widthVaries ? { widthVaries: true } : {} ) } );
			for ( const [ attr, v ] of Object.entries( extra ) ) {
				out.writes.push( { attr, value: v, part, property: `${ row.css_property } (companion of ${ row.attr_name })`, draft, companionOf: row.attr_name, defaultNotRead: true } );
				const companion = rows.find( ( r ) => r.attr_name === attr && r.css_state && ! look.includes( r ) );
				companion && mark( companion, 'written', null, { code: 'companion' } );
			}
			t.widthVaries && out.widthVaries.push( { part, attr: row.attr_name, draft } );
			mark( row, 'written', null, { ...( fault ? { knownFault: fault } : {} ) } );
		}
		// A current-state part's other looks are its menu item's, held by that part's rest settings: no Custom CSS row for them.
		const drawnOutside = look.some( ( r ) => r.css_element === loc.insideOf && ! r.css_state ) && oneWithHolder( part, loc.insideOf, reads );
		partRows.some( ( r ) => ! r.css_state ) && out.noSetting.push( ...noSettingFor( { block, part, partRows, instances, selector: selectorOf( part ) } ).filter( ( n ) => ! ( drawnOutside && BOX_PAINT.has( n.property ) ) && ownPointer( { block, reads } )( n ) ) );
	}
	writeTwins( { build: out, rows, shared: sharedParts( reads ) } );
	out.counts = {
		parts: parts.length,
		written: out.writes.filter( ( w ) => ! w.companionOf ).length,
		companions: out.writes.filter( ( w ) => w.companionOf ).length,
		unpaired: out.unpaired.length,
		noLocator: out.noLocator.length,
		noSetting: out.noSetting.length,
		conflicts: out.conflicts.length,
		unsupported: Object.values( out.unsupported ).reduce( ( a, b ) => a + b, 0 ),
		knownFaults: out.writes.filter( ( w ) => w.knownFault ).length,
	};
	return out;
}

// The looks a located element carries that no rest-state setting of its part holds. Each is { block, part, selector, property,
// draft: { width: value }, state: 'rest' }, the draft's computed value at each width, for a Custom CSS writer that does not
// re-read the draft. A look that paints nothing (the CSS initial) is left out; so are sizes the layout decides (width, height).
export const LOOKS = [
	[ 'color', 'colour' ], [ 'background-color', 'colour' ], [ 'font-family', 'font' ], [ 'font-size', 'number' ], [ 'font-weight', 'keyword' ], [ 'font-style', 'keyword' ], [ 'line-height', 'number' ],
	[ 'letter-spacing', 'number' ], [ 'text-transform', 'keyword' ], [ 'text-decoration', 'keyword' ], [ 'text-align', 'keyword' ], [ 'border-radius', 'radius' ], [ 'border-width', 'box' ],
	[ 'border-style', 'keyword' ], [ 'border-color', 'colour' ], [ 'box-shadow', 'shadow' ], [ 'padding', 'box' ], [ 'margin', 'box' ], [ 'cursor', 'keyword' ],
	// the computed text of what no family converts, less the offsets a layout places (left, top, right, bottom)
	...[ ...RAW_PROPS ].filter( ( p ) => ! [ 'left', 'top', 'right', 'bottom' ].includes( p ) ).map( ( p ) => [ p, 'raw' ] ),
];
export const COVERS = { 'border-width': [ 'border-width', 'border-top-width', 'border-bottom-width', 'border', 'border-top', 'border-bottom', 'border-top-style' ], 'border-style': [ 'border-style', 'border', 'border-top', 'border-bottom', 'border-top-style' ], 'border-color': [ 'border-color', 'border', 'border-top', 'border-bottom', 'border-top-style' ], padding: [ 'padding', 'padding-top' ], margin: [ 'margin', 'margin-top', 'margin-bottom' ], 'min-height': [ 'min-height', 'height' ] };
const ZERO_BOX = ( v ) => v && 'object' === typeof v && SIDES.every( ( s ) => isZero( v[ s ] ) );

// For a surface's located parts ({ part: { width: [ instance ] } }), a lookup of `at`, the draft elements a part was read from, `shares`, the other parts
// read from any of them, and `sameBox`, those and the parts read from the same element where the draft gives it no address (`key`, its place in the page).
export function sharedParts( reads ) {
	const each = ( of ) => new Map( Object.entries( reads ).map( ( [ part, byWidth ] ) => [ part, new Set( Object.entries( byWidth ).flatMap( ( [ w, l ] ) => l.map( ( i ) => of( i, w ) ) ).filter( Boolean ) ) ] ) );
	const ats = each( ( i ) => i.named );
	const elements = each( ( i, w ) => ( i.key ? `${ w } ${ i.key }` : null ) );
	const others = ( map, part ) => [ ...map ].filter( ( [ other, l ] ) => other !== part && [ ...l ].some( ( a ) => map.get( part )?.has( a ) ) ).map( ( [ other ] ) => other );
	return ( part ) => ( { at: [ ...( ats.get( part ) || [] ) ], shares: others( ats, part ), sameBox: [ ...new Set( [ ...others( ats, part ), ...others( elements, part ) ] ) ] } );
}

// The value `of( instance )` states per width where every copy of a part at that width states the same one, or null where none does.
export function statedAcross( byWidth, of ) {
	const out = {};
	for ( const w of WIDTHS ) {
		const said = [ ...new Set( ( byWidth?.[ w ] || [] ).map( ( i ) => clean( of( i ) ) ) ) ];
		1 === said.length && said[ 0 ] && ( out[ w ] = said[ 0 ] );
	}
	return Object.keys( out ).length ? out : null;
}

// The height in px the draft states for a button or link (`height`, else `min-height`), per width: what the control is at least as tall as,
// whatever line box and padding the clone gives it.
export const controlHeight = ( byWidth ) => statedAcross( byWidth, ( i ) => {
	const stated = [ 'decl:height', 'decl:min-height' ].map( ( p ) => String( i.styles?.[ p ] ?? '' ).trim() ).find( ( v ) => PX.test( v ) );
	return [ 'button', 'a' ].includes( i.tag ) ? stated ?? '' : '';
} );

// A part's look that hides the scroll bar of a row sliding sideways (lib/fill-part-css.mjs writes both engines' rules).
export const HIDDEN_BAR = '(hidden-bar)';
const hidBar = ( i ) => /^(auto|scroll)$/.test( clean( i.styles?.[ 'overflow-x' ] ) ) && 'none' === clean( i.styles?.[ 'scrollbar-width' ] );

// The looks of a surface no setting of its block holds, for lib/fill-part-css.mjs: the build's own rows with the part's live selector, then
// every look of the parts data/part-live-selectors.json `beyondSettings` names, whose settings do not reach that place (lib/part-look-beyond.mjs); a part written whole there has no second rule from its own rows.
// A tick's size, gap and margin land on the part's live selector, else the one `beyondSettings` names for it.
// `apart` marks a look the draft draws differently from the box the part sits in. `at` is the draft elements the part was read from and `shares` the other parts read from any of them, whose settings may hold the look.
export function cssLooksOf( { block, build, live = {}, beyond = {}, reads = {}, locators = {} } ) {
	const where = sharedParts( reads );
	const apart = apartFromHolder( reads );
	const tickSelector = ( part ) => live[ part ] ?? ( 'string' === typeof beyond[ part ] ? beyond[ part ] : beyond[ part ]?.selector ) ?? null;
	const all = [
		...Object.entries( beyond ).flatMap( ( [ part, entry ] ) => beyondLooks( { part, entry, reads, read: ( name, instances ) => noSettingFor( { block, part: name, partRows: [], instances, selector: null } ) } ).map( ( n ) => ( { block, ...n, ...where( part ) } ) ) ),
		...Object.entries( reads ).flatMap( ( [ part, byWidth ] ) => [
			[ 'min-height', controlHeight( byWidth ), { sized: true } ],
			[ '--sgs-checkbox-size', statedAcross( byWidth, ( i ) => i.styles?.[ 'tick:size' ] ), { token: 'size' } ],
			[ '--sgs-checkbox-gap', statedAcross( byWidth, ( i ) => i.styles?.[ 'tick:gap' ] ), { token: 'gap' } ],
			[ 'margin', statedAcross( byWidth, ( i ) => i.styles?.[ 'tick:margin' ] ), { token: 'margin', inner: 'input[type="checkbox"]' } ],
		].flatMap( ( [ property, draft, how ] ) => ( draft ? [ { block, part, selector: how.token ? tickSelector( part ) : live[ part ] ?? null, property, draft, state: 'rest', ...how, ...where( part ) } ] : [] ) ) ),
		...build.noSetting.filter( ( n ) => 'rest' === ( n.state ?? 'rest' ) && ! beyond[ n.part ]?.whole ).map( ( n ) => ( { ...n, ...where( n.part ), selector: live[ n.part ] ?? null } ) ),
		...Object.entries( reads ).flatMap( ( [ part, byWidth ] ) => {
			const draft = Object.fromEntries( WIDTHS.filter( ( w ) => byWidth[ w ]?.length ).map( ( w ) => [ w, byWidth[ w ].every( hidBar ) ? 'none' : null ] ) );
			return live[ part ] && Object.values( draft ).includes( 'none' ) ? [ { block, part, selector: live[ part ], property: HIDDEN_BAR, draft, state: 'rest', ...where( part ) } ] : [];
		} ),
		...Object.entries( reads ).flatMap( ( [ part, byWidth ] ) => {
			const mark = iconMarkOf( byWidth );
			return mark && live[ part ] ? [ { block, part, selector: live[ part ], property: ICON_MARK, draft: Object.fromEntries( WIDTHS.map( ( w ) => [ w, mark ] ) ), state: 'rest', ...where( part ) } ] : [];
		} ),
	];
	// A control drawn as the whole of a line that carries its padding in the line's margin (`padInMargin`): the padding takes no room of its own.
	const lines = Object.keys( locators ).filter( ( p ) => locators[ p ].padInMargin );
	const inLine = ( part ) => lines.some( ( line ) => line !== part && oneWithHolder( part, line, reads ) );
	return all.filter( ownPointer( { block, reads } ) ).map( ( l ) => ( { ...l, ...( apart( l.part, l.property ) ? { apart: true } : {} ), ...( inLine( l.part ) ? { inLine: true } : {} ) } ) );
}

// The look name of a drawing a draft element carries beside its words that the live block draws no mark for (data/part-locators.json `iconMark`).
export const ICON_MARK = '(icon-mark)';

// The drawing every instance of a part carries at the widest width it is shown ({ side, w, h, svg }, lib/fill-part-look-page.mjs `icon:mark`), or null where the instances
// draw none or differ.
export function iconMarkOf( byWidth ) {
	const marks = judgedCopies( byWidth ).map( ( i ) => clean( i.styles?.[ 'icon:mark' ] ) );
	if ( ! marks.length || ! marks[ 0 ] || marks.some( ( m ) => m !== marks[ 0 ] ) ) {
		return null;
	}
	try {
		const mark = JSON.parse( marks[ 0 ] );
		return mark?.svg && [ 'before', 'after' ].includes( mark.side ) && mark.w > 0 && mark.h > 0 ? mark : null;
	} catch {
		return null;
	}
}

// Whether the draft's copies of an element read from its first one each state a value of their own for `property` (`copies:differ`, lib/fill-part-look-page.mjs).
const copiesDiffer = ( instance, property ) => {
	const [ stem, end ] = /^(border)-(\w+)$/.exec( property )?.slice( 1 ) || [ property, '' ];
	return clean( instance.styles?.[ 'copies:differ' ] ).split( ' ' ).some( ( p ) => p === property || ( p.startsWith( `${ stem }-` ) && ( end ? p.endsWith( `-${ end }` ) : SHORTHANDS.includes( stem ) ) ) );
};
const SHORTHANDS = [ 'padding', 'margin', 'text-decoration' ];

export function noSettingFor( { block, part, partRows, instances, selector } ) {
	// (verify.mjs reads the live page for each of these and drops the ones that already match)
	const held = new Set( partRows.flatMap( ( r ) => String( r.css_property ).split( ',' ) ) );
	const out = [];
	// A one-side line colour setting holds the border colour where the draft draws a line on no side the part has no setting for.
	const sidesHold = SIDE_COLOURS.some( ( p ) => held.has( p ) ) && WIDTHS.every( ( w ) => ( instances[ w ] || [] ).every( ( i ) => SIDES.every( ( d ) => held.has( `border-${ d }-color` ) || ! drawsSide( ( p ) => clean( i.styles?.[ p ] ), d ) ) ) );
	for ( const [ property ] of LOOKS ) {
		if ( ( COVERS[ property ] || [ property ] ).some( ( p ) => held.has( p ) ) || ( 'border-color' === property && sidesHold ) ) {
			continue;
		}
		const { perWidth, conflicts } = readPart( property, instances, { css_property: property, word: true } );
		// Where the live block pads or rounds the part itself (`keep:initial`), a draft that does neither is a look.
		const own = WIDTHS.some( ( w ) => ( instances[ w ] || [] ).some( ( i ) => clean( i.styles[ 'keep:initial' ] ).split( ' ' ).includes( property ) ) );
		const shown = WIDTHS.filter( ( w ) => undefined !== perWidth[ w ] && null !== perWidth[ w ] && ( own || ! ZERO_BOX( perWidth[ w ] ) ) );
		if ( ! shown.length && ! conflicts.length ) {
			continue;
		}
		if ( ! own && 'border-radius' === property && shown.every( ( w ) => Object.values( perWidth[ w ] ).every( isZero ) ) && ! conflicts.length ) {
			continue;
		}
		if ( 'border-width' === property && judgedCopies( instances ).every( ( i ) => /^(none|hidden)$/.test( clean( i.styles[ 'border-top-style' ] ) ) ) ) {
			continue;
		}
		const unlike = conflicts.length ? conflicts : WIDTHS.filter( ( w ) => ( instances[ w ] || [] ).some( ( i ) => copiesDiffer( i, property ) ) ).map( ( width ) => ( { width, copies: true } ) );
		out.push( { block, part, selector, property, draft: Object.fromEntries( WIDTHS.map( ( w ) => [ w, perWidth[ w ] ?? null ] ) ), ...( unlike.length ? { conflicts: unlike } : {} ), ...( WIDTHS.some( ( w ) => 'normal' === perWidth[ w ] && 'line-height' === property ) ? { normal: Number( instances[ 1440 ]?.[ 0 ]?.styles?.[ 'normal:ratio' ] ) || null } : {} ), state: 'rest' } );
	}
	return out;
}
