// What no setting holds goes into Custom CSS (Spec 48 FR-48-109, FR-48-86's last sentence): a draft declaration every one of
// the equivalence engine's five layers failed for its block and part (lib/css-equivalence/index.mjs::consult) is written as
// a scoped rule in the block's own Additional CSS (`sgsCustomCss`, through lib/fill-width-gate.mjs::scopedCssPuts, printed
// and scoped to the instance by the plugin's includes/custom-css.php), and each distinct (block, part, property, state) is a
// gap row naming the setting the framework could add.
//
// Fill's last style pass. Every UNMAPPED row left by the passes before it is classified first (classifyRow):
//   residual   all five layers failed and no setting of the block paints the property on that part (class a);
//   route      a setting of the block paints or reaches the property there, or one paints the same box, or the row is a
//              setting's shape, pairing, reach or conflict verdict: the route's or the setting's fault, never Custom CSS,
//              which would fight that setting when someone changes it in the editor (class b);
//   unneeded   held as the block's default paint, inert, a shadow of zero lengths, or a non-inherited property's initial
//              value where calibration measured no other paint: nothing the page needs (class c);
//   outside    not a style row (content, a motion record, a walker state), a timing longhand the motion pass owns, or a
//              state look the block paints and the draft lacks.
// Only `residual` rows reach the writer, which also refuses (and lists, each with its reason): a block with no Custom CSS
// setting (framework DB); on a surface read open, what shows or hides it (lib/fill-open-machinery.mjs); `display`, and a `position` that takes the element out of flow, with the offsets and transform
// that place it (the block's own markup decides its structure, and an absolute or sticky element is placed against an ancestor
// the clone may not share; a fixed one is placed against the screen and is written with the offsets the draft declares on it, and an absolute block root is written where
// its containing block is the nearest positioned ancestor block in the draft and in the clone, lib/fill-placement-host.mjs); a
// layout property the draft does not state at every read width; a state with no CSS pseudo
// class; a part path naming one copy of a repeated element (a part of a `sc-for` loop the draft draws alike in every copy is
// written on its class instead, lib/fill-loop-copy.mjs::copyClassSlot); a value or element path that is not safe CSS; and
// anything past the page's byte cap.
// Two parts of one block that read one draft element (the same box at every read width, and the same element where the read
// records it) take a property once, on the inner part (then on the one more of the block's own settings paint); the other
// row is settled as written there. A resting paint, box or type row on the outer part is settled whatever became of the inner
// part's row (a setting, its default paint, or a rule here): the inner part is the element that paints.
// Values per width follow the width ladder's ranges (lib/fill-width-ladder.mjs::widthSpans: the sweep's threshold, snapped to
// a tier); a value the snapshot carries as a token is written as that token's reference (a palette colour, a font family, a
// font size or spacing preset of the same px).
import { presetSizeAt } from './fill-token-ref.mjs';
import { moveHolder } from './hover-move-owner.mjs';
import { zeroGapOnClone } from './css-equivalence/inert.mjs';
import { widestFirst } from './fill-report.mjs';
import { ownedBySetting, paintedByHeld, heldStatesFor } from './fill-residual-owned.mjs';
import { followsTextColour } from './fill-colour-echo.mjs';
import { SIDE_KEYS, SIDE_OF, heldAtWidth, partOfPath, settingHolding } from './setting-holds.mjs';
import { restingPaint, placedOn } from './fill-part-css.mjs';
import { liveValue } from './block-sheet.mjs';
import { textHome, textLeak, textOpen } from './fill-text-home.mjs';
import { statesInitialOnly } from './fill-part-pairing.mjs';
import { inheritPins, pinThroughSetting, settingPins, nests } from './fill-inherit-pin.mjs';
import { opensOrCloses } from './fill-open-machinery.mjs';
import { isCssProperty, canonicalName, initialOf, isInherited, longhandsOf, paintedProps } from './css-families.mjs';
import { measuredHomes, paintAt } from './css-equivalence/effect.mjs';
import { sameCanonical } from './css-equivalence/values.mjs';
import { candidates, attrRow } from './db.mjs';
import { calSameBox } from './fill-same-box.mjs';
import { WIDTHS, rowTarget, rowValues, perNode, regroup, answer } from './fill-regap.mjs';
import { widthSpans, STATE_PSEUDO, safeCss, effectOf } from './fill-width-ladder.mjs';
import { mediaRule, scopedCssPuts, snapEntry, tplKey } from './fill-width-gate.mjs';
import { setAttr } from './tree.mjs';
import { rowWidthValues } from './fill-row-widths.mjs';
import { alikeSlot, copyClassSlot } from './fill-loop-copy.mjs';
import { variantOf, variantSpec } from './fill-item-variant.mjs';
import { loopKeyOf } from './loop-body.mjs';
import { placementHost } from './fill-placement-host.mjs';
import { bleedMargin } from './fill-bleed.mjs';
import { parseColour, snapColour, snapFontFamily, snapLength, toHex, toPx } from './normalise.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { lineHeld } from './fill-item-lines.mjs';
import { tiltPerspective } from './fill-tilt-perspective.mjs';
import { otherDrawingPaint } from './fill-icon.mjs';
import { controlPartSlot } from './fill-control-part.mjs';
import { textareaBox, ownMarginsInGap } from './fill-own-part-looks.mjs';
import { ALIGN, CHILD_ALIGN, unlistedAlignment, sameAlignAxis } from './fill-align-row.mjs';
import { onRootClass, scopedSelector, partNotPrinted } from './fill-scoped-selector.mjs';
export { onRootClass };
import { reachesChildren } from './fill-parent-preset.mjs';
import { stateDrafts } from './fill-state-reach.mjs';
import { idOfTpl } from './apply-owned.mjs';

export const PASS = 'residual-css';
// A page's residual rules stop at a fifth of the 100 KB per-page CSS budget; what is left over is listed, not written.
export const PAGE_CAP_BYTES = 20 * 1024;

const MOTION = /^(transition|animation)(-|$)/;
// The background sizes under which an image fills the element's box (a gradient has no size of its own).
const FILLS_BOX = /^(auto|cover|contain|100%|auto auto|100% 100%|100% auto|auto 100%)$/;
// Properties that size or place the element in its parent's layout: written only where the draft states them at every
// read width, so a rule never holds one width's layout at another.
const LAYOUT = /^(display|position|top|right|bottom|left|inset(-.+)?|float|clear|(min-|max-)?(width|height)|(min-|max-)?(inline|block)-size|flex(-.+)?|grid(-.+)?|order|justify-.+|align-.+|place-.+|gap|row-gap|column-gap|margin(-.+)?|aspect-ratio)$/;
// The properties that place an element out of flow.
const PLACING = /^(position|top|right|bottom|left|inset(-.+)?|z-index)$/;
const MOTION_REST = /^(transform|transform-origin|rotate)$/;
// Whether a declared transform only centres its box on an offset (`translateX(-50%)`, `translate(-50%, -50%)`): a part of the
// element's placement, which no resting field of the motion layer holds.
export const centringShift = ( v ) => {
	const t = String( v ?? '' ).replace( /\s+/g, '' );
	return /^(translate[XY]?\((-50%|0(px|%)?)(,(-50%|0(px|%)?))?\))+$/.test( t ) && t.includes( '-50%' );
};
// The properties the motion layer holds at rest: its `rest` fields' CSS properties, and `transform` (with `rotate`) where
// a rest field is a rotation custom property the transform reads (`--sgs-rot-rest`). Read once per database.
const rests = new WeakMap();
export function restPose( db ) {
	if ( ! db ) {
		return new Set();
	}
	if ( ! rests.has( db ) ) {
		const has = db.prepare( "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'motion_fields'" ).get();
		const props = has ? db.prepare( "SELECT DISTINCT css_property FROM motion_fields WHERE state = 'rest' AND css_property IS NOT NULL" ).all().map( ( r ) => r.css_property ) : [];
		rests.set( db, new Set( [ ...props.filter( ( x ) => ! x.startsWith( '--' ) ), ...( props.some( ( x ) => /^--sgs-r(ot|x|y)-rest$/.test( x ) ) ? [ 'transform', 'rotate' ] : [] ) ] ) );
	}
	return rests.get( db );
}
// A display as the inner layout it gives the element's children.
const innerDisplay = ( display ) => String( display ).replace( /^inline-(?=(?:flex|grid)$)/, '' );
// Where a block's own wrapper round a part has a margin of its own on the side the draft states one (a slider's controls row
// round its dots), the margin is written on the wrapper: on the part it would add to the wrapper's. The wrapper is a column or a
// block with no draft element of its own, and the part its first child (top) or last (bottom) with no margin there.
export function wrapperMarginSlot( { cal, slot, prop, targets = [] } ) {
	const side = /^margin-(top|bottom)$/.exec( prop )?.[ 1 ];
	const steps = String( slot ?? '' ).split( ' > ' );
	if ( ! side || steps.length < 2 || slot.includes( '::' ) ) {
		return slot;
	}
	const wrapper = steps.slice( 0, -1 ).join( ' > ' );
	const at = ( path, k ) => paintAt( cal, path, k, 1440 )?.value;
	const children = Object.keys( cal?.elements || {} ).filter( ( k ) => k.startsWith( `${ wrapper } > ` ) && ! k.includes( '::' ) && ! k.slice( wrapper.length + 3 ).includes( ' > ' ) );
	const column = 'block' === at( wrapper, 'display' ) || 'column' === at( wrapper, 'flex-direction' );
	const edge = 'top' === side ? children[ 0 ] : children.at( -1 );
	return column && edge === slot && 0 === parseFloat( at( slot, prop ) ) && parseFloat( at( wrapper, prop ) ) && ! targets.some( ( t ) => t.slot === wrapper ) ? wrapper : slot;
}

// Properties that lay out the element's children.
const CONTAINER = /^(justify-content|justify-items|align-items|align-content|place-(content|items)|gap|row-gap|column-gap|flex-direction|flex-wrap|flex-flow|grid-template(-.+)?|grid-auto(-.+)?)$/;
// The properties a flex container's item takes from its own parent: the grow, shrink and basis (and the shorthand) of the item.
const FLEX_ITEM = /^flex(-(grow|shrink|basis))?$/;
// Why a flex-item value read on the draft element of a block's root is not the value the clone's element takes, or null: the draft
// reads it under the draft element's own parent, and the clone puts the block's root straight in the block above's layout, so it
// holds only where that parent is the block above's own draft element (the block above's draft element, or one of its parts', is
// the parent). A draft element nested in a wrapper the block above does not draw was measured as an item of that wrapper. A read
// without places (`el`) at a width judges nothing there.
function strayItemParent( { nodes, rec, reads, target, widths } ) {
	const above = null === rec.parent || undefined === rec.parent ? null : nodes.find( ( n ) => n.index === rec.parent );
	if ( ! above || '' !== ( target.slot ?? '' ) ) {
		return null;
	}
	for ( const w of widths ) {
		const el = reads.widths?.[ w ]?.[ target.id ]?.el;
		const parents = above.targets.map( ( t ) => reads.widths?.[ w ]?.[ t.id ]?.el ).filter( ( e ) => undefined !== e );
		if ( undefined !== el && parents.length && ! parents.some( ( p ) => el.startsWith( `${ p }.` ) && ! el.slice( p.length + 1 ).includes( '.' ) ) ) {
			return `the draft element (place ${ el }) is not a direct child of ${ above.name }'s draft element (place ${ parents.join( ', ' ) }) but of a wrapper the clone does not draw, so its value was measured as an item of that wrapper`;
		}
	}
	return null;
}
// The properties that share a box's free space out among what it holds.
const SPREAD = /^(justify-content|align-content)$/;
const SPREADS = /space-(between|around|evenly)/;
// Whether a block part holds more content than the draft element it is paired with: more drawn, in-flow child parts than
// the draft element has children holding them (a child part whose draft element is beside the box counts too). Null where it
// does not. `last` is the child part alone in the draft's last child box, with the side its space goes on: the one the
// draft's shared space keeps apart from the rest.
export function crowdedPart( { rec, reads, target, widths } ) {
	const slot = target.slot ?? '';
	const w = '' === slot ? undefined : widths.find( ( x ) => reads.widths?.[ x ]?.[ target.id ]?.el && reads.widths[ x ][ target.id ].rect?.w > 0 );
	if ( undefined === w ) {
		return null;
	}
	const snaps = reads.widths[ w ];
	const box = snaps[ target.id ].el;
	const parts = new Set();
	const held = new Map();
	for ( const t of rec.targets ) {
		const s = String( t.slot ?? '' ).startsWith( `${ slot } > ` ) ? snaps[ t.id ] : null;
		if ( ! s?.el || s.el === box || s.missing || false === s.inFlow || ! ( s.rect?.w > 0 && s.rect.h > 0 ) ) {
			continue;
		}
		const child = t.slot.slice( slot.length + 3 ).split( ' > ' )[ 0 ];
		parts.add( child );
		if ( s.el.startsWith( `${ box }.` ) ) {
			const at = Number( s.el.slice( box.length + 1 ).split( '.' )[ 0 ] );
			held.has( at ) || held.set( at, new Map() );
			held.get( at ).set( child, s.rect );
		}
	}
	if ( parts.size <= held.size ) {
		return null;
	}
	const order = [ ...held.keys() ].sort( ( a, b ) => a - b );
	const tail = order.length > 1 ? [ ...held.get( order.at( -1 ) ) ] : [];
	const before = order.length > 1 ? [ ...held.get( order.at( -2 ) ).values() ] : [];
	const apart = ( a, size ) => 1 === tail.length && before.every( ( r ) => tail[ 0 ][ 1 ][ a ] >= r[ a ] + r[ size ] - PX_TOL );
	const side = apart( 'x', 'w' ) ? 'margin-inline-start' : apart( 'y', 'h' ) ? 'margin-block-start' : null;
	return { parts: parts.size, boxes: held.size, last: side ? { child: tail[ 0 ][ 0 ], side } : null };
}
// Why a wrap or flex-item row of a part is not written because of what a part holds (crowdedPart), or null.
function crowdedRow( { rec, reads, target, prop, widths } ) {
	if ( 'flex-wrap' === prop || 'flex-flow' === prop ) {
		const crowd = crowdedPart( { rec, reads, target, widths } );
		return crowd ? `the block's part holds ${ crowd.parts } content parts and the draft element ${ crowd.boxes } boxes of them, so its wrapping would set side by side what the draft keeps apart` : null;
	}
	const cut = String( target.slot ?? '' ).lastIndexOf( ' > ' );
	const above = FLEX_ITEM.test( prop ) && cut > 0 ? rec.targets.find( ( t ) => t.slot === target.slot.slice( 0, cut ) ) : null;
	if ( ! above || ! crowdedPart( { rec, reads, target: above, widths } ) ) {
		return null;
	}
	const stray = widths.some( ( w ) => {
		const [ el, box ] = [ reads.widths?.[ w ]?.[ target.id ]?.el, reads.widths?.[ w ]?.[ above.id ]?.el ];
		return el && box && ! ( el.startsWith( `${ box }.` ) && ! el.slice( box.length + 1 ).includes( '.' ) );
	} );
	return stray ? `the draft element is not a direct child of the box paired with ${ above.slot }, so its value was measured as an item of another box` : null;
}
// Out-of-flow positions placed against an ancestor, and the properties that only place an element that is positioned. A
// fixed position is placed against the screen, which the clone shares, so it is written with its offsets.
const OUT_OF_FLOW = /^(absolute|sticky)$/;
const PLACED_BY_POSITION = /^(top|right|bottom|left|inset(-.+)?|transform|translate|z-index)$/;

// The selector part that keeps a resting rule out of the states a setting of the node paints: `:where(:not(:hover):not(:focus-visible))`
// (no specificity of its own), or '' where the node holds no state setting for the property.
const guardOf = ( states ) => {
	const pseudos = [ ...new Set( states.map( ( s ) => STATE_PSEUDO[ s ] ).filter( Boolean ) ) ];
	return pseudos.length ? `:where(${ pseudos.map( ( p ) => `:not(${ p })` ).join( '' ) })` : '';
};

const holdsAttr = ( db, block, attr ) => !! db?.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( block, attr );
const LOOSE = ( p ) => String( p ?? '' ).replace( /:nth-of-type\(\d+\)/g, '' );
// Whether a setting's place is a part: the same path, or, for a part named by one class, any class the record lists at that place (a
// card's picture is filed under the shared picture's name and known to the card by its own).
const samePlace = ( cal, place, part ) => LOOSE( place ) === LOOSE( part )
	|| ( /^\.[\w-]+$/.test( String( part ?? '' ) ) && ( cal?.pathClasses?.[ place ] || [] ).includes( String( part ).slice( 1 ) ) );

// The offsets (top, right, bottom, left) the draft declares on an element at any of `widths` that no kept row of the block's pass
// writes on the same part: `inset`, `inset-block` and `inset-inline` stand for the sides they set, `auto` for none. An element
// whose declared values are not read has them unknown, returned as `(not read)`.
const SIDES = { top: [ 'top' ], right: [ 'right' ], bottom: [ 'bottom' ], left: [ 'left' ], inset: [ 'top', 'right', 'bottom', 'left' ], 'inset-block': [ 'top', 'bottom' ], 'inset-inline': [ 'left', 'right' ] };
export function offsetsNotWritten( { target, kept, reads, widths, also = [] } ) {
	const read = widths.map( ( w ) => reads.declared?.[ w ]?.[ target.id ] );
	if ( read.some( ( d ) => ! d ) ) {
		return [ '(not read)' ];
	}
	// `also`: parts that read the same draft element, whose declared offsets are the element's too (a part's read drops what a
	// root setting paints, lib/part-derive.mjs::dropSharedReads, so the offsets such a setting holds show only there).
	widths.forEach( ( w ) => also.forEach( ( t ) => reads.declared?.[ w ]?.[ t.id ] && read.push( reads.declared[ w ][ t.id ] ) ) );
	const need = new Set( read.flatMap( ( d ) => Object.entries( SIDES ).filter( ( [ name ] ) => undefined !== d[ name ] && 'auto' !== String( d[ name ] ).trim() ).flatMap( ( [ , sides ] ) => sides ) ) );
	const written = new Set( kept.filter( ( k ) => k.target.slot === target.slot && ! k.row.state ).flatMap( ( k ) => SIDES[ canonicalName( k.row.property ) ] ?? [ canonicalName( k.row.property ) ] ) );
	return [ ...need ].filter( ( side ) => ! written.has( side ) );
}

// The row's value at each width it states ({ width: value }), from its own value only (lib/fill-row-widths.mjs).
function statedValues( row ) {
	return Object.fromEntries( Object.entries( rowWidthValues( row, WIDTHS ) ).filter( ( [ w ] ) => WIDTHS.includes( Number( w ) ) ) );
}

// Whether a box-shadow value paints nothing: every shadow's lengths are 0 (an inset one included).

export const zeroShadow = ( v ) => String( v ).split( /,(?![^(]*\))/ ).every( ( s ) => {
	const lengths = s.replace( /rgba?\([^)]*\)|#[0-9a-f]+|\binset\b|[a-z]+(?![\d.])/gi, ' ' ).trim().split( /\s+/ ).filter( Boolean );
	return lengths.length >= 2 && lengths.every( ( l ) => /^-?0(\.0+)?(px|em|rem)?$/.test( l ) );
} );

// The path the record measures a part at: the slot itself, or, for a slot that is one bare class, the one measured path that ends in it.
const measuredPath = ( cal, slot ) => {
	const ends = Object.keys( cal?.elements || {} ).filter( ( k ) => k.endsWith( ` > ${ slot }` ) );
	return undefined === cal?.elements?.[ slot ] && '' !== slot && ! /[\s>]/.test( slot ) && 1 === ends.length ? ends[ 0 ] : slot;
};

// Whether a margin row states a zero length at every width it reads where the block's own paint of that margin side on the part is
// `auto`: the block places the part by that auto margin (a drawer's close button at the end of its chrome strip), and a rule's
// `margin-left: 0px` would cancel it and leave the part at the start. `values`: { width: stated value }. A part only: a block's root is centred by its width cap and its
// auto margins together (lib/fill-capped-place.mjs), and a zero margin there is the draft's own value.
const MARGIN_SIDE = /^margin-(left|right|top|bottom|inline-start|inline-end|block-start|block-end)$/;
const ZERO_LENGTH = /^-?0+(\.0+)?(px|em|rem|%)?$/;
export function autoMarginPlaced( { cal, slot, prop, values } ) {
	const entries = Object.entries( values );
	if ( ! MARGIN_SIDE.test( prop ) || ! entries.length || '' === String( slot ?? '' ) ) {
		return false;
	}
	const at = measuredPath( cal, slot );
	return entries.every( ( [ w, v ] ) => ZERO_LENGTH.test( String( v ).trim() ) && 'auto' === String( paintAt( cal, at, prop, Number( w ) )?.value ?? '' ).trim() );
}

// Whether a side-margin row on a block's root only restates the draft's full-width shell round a width band the skeleton unwrapped,
// or null (the detail that settles it). A header panel's draft is a shell (an absolutely placed box as wide as the page, margins 0)
// holding a wrapper that caps the width and centres itself (`max-width: 1440px; margin: 0 auto`); the skeleton drops the wrapper and
// the block's own cap setting stands for it (a skeleton `decided` setting that paints `max-width` on the root, with the look
// `margin-auto`: lib/skeleton-panel-rules.mjs::bandOf). The shell's side margins are 0 at every width, which the block's own auto
// margins give wherever the cap is no narrower than the page, but written as a rule they cancel the centring above that width. So a
// zero margin on a root whose cap is such a decided setting, whose draft element carries no cap of its own and whose block paints that
// side `auto`, is the shell's and not the capped box's: nothing to write. `values`: { width: stated value }.
const ROOT_SIDE = /^margin-(left|right|inline-start|inline-end)$/;
export function bandCentred( { decided, cal, target, prop, values, reads } ) {
	const entries = Object.entries( values ?? {} );
	if ( ! ROOT_SIDE.test( prop ) || '' !== String( target?.slot ?? '' ) || ! entries.length || ! decided ) {
		return null;
	}
	const cap = Object.keys( decided ).find( ( attr ) => {
		const c = cal?.settings?.[ attr ];
		return c && paintedProps( c ).includes( 'max-width' ) && ! c.state && ( c.slots || [ c.slot ] ).includes( '' );
	} );
	if ( ! cap ) {
		return null;
	}
	const own = ( w ) => String( reads?.widths?.[ w ]?.[ target.id ]?.styles?.[ 'max-width' ] ?? 'none' ).trim();
	const placed = entries.every( ( [ w, v ] ) => ZERO_LENGTH.test( String( v ).trim() ) && 'auto' === String( paintAt( cal, '', prop, Number( w ) )?.value ?? '' ).trim() && [ 'none', '' ].includes( own( w ) ) );
	return placed ? `${ cap } is the skeleton's cap for the width wrapper it unwrapped, and the block centres that capped box with its own auto ${ prop }; the draft's ${ entries[ 0 ][ 1 ] } belongs to the full-width shell round it` : null;
}

// The measured widths at which the block draws a part as a layer (position absolute or fixed), or [] when the part is not a layer
// at every width its record measures. A block's root is no part here: lib/fill-placement-host.mjs judges a root's position.
const LAYER = /^(absolute|fixed)$/;
const layerWidths = ( cal, slot ) => {
	const at = [ 375, 768, 1440 ].filter( ( w ) => undefined !== paintAt( cal, slot, 'position', w ) );
	return at.length && at.every( ( w ) => LAYER.test( String( paintAt( cal, slot, 'position', w )?.value ?? '' ).trim() ) ) ? at : [];
};

// A column its parent pushes to the foot, with no height of its own (declared longhands of one element at one width).
const footColumn = ( d ) => 'auto' === String( d?.[ 'margin-top' ] ?? '' ).trim() && /^column/.test( String( d?.[ 'flex-direction' ] ?? '' ) ) && undefined === d.height && undefined === d[ 'min-height' ];

// Why a draft's flow placement of a part is not written where the block draws that part as a layer (card-grid's caption overlay: absolute,
// inset 0, its text at the foot by justify-content), or null. The layer's own placement is the block's; a copied copy of the draft's
// flow placement undoes it:
//   - a `position` of relative or static at every stated width puts the layer back in the flow, below the box it covers;
//   - a margin the draft declares `auto` at every stated width is the draft's flow alignment (`margin-top: auto` pushes a flex item to
//     the foot), and the used pixels read are that box's free space at the read width (lib/fill-auto-centre.mjs: a computed `auto`
//     margin is a pixel offset at read time, never the value); a layer has no flow to align in.
//   - a start-edge `justify-content` on a column the draft pushes to the foot (`margin-top: auto`, no height of its own): that box
//     is as tall as what it holds, so where it starts its column paints nothing, and copied onto the layer it lifts the text to the top.
// A margin the draft states as a length is a real offset and is written. `values`: { width: stated value }; `declared`: ( width ) =>
// the draft element's declared longhands at that width (reads.declared), undefined where they were not read.
export function layerPlaced( { cal, slot, prop, values, declared } ) {
	const entries = Object.entries( values ?? {} );
	if ( ! entries.length || '' === String( slot ?? '' ) || ! layerWidths( cal, slot ).length ) {
		return null;
	}
	if ( 'position' === prop && entries.every( ( [ , v ] ) => /^(relative|static)$/.test( String( v ).trim() ) ) ) {
		return 'the block draws this part as a layer (position absolute); a relative position would put it back in the flow, below the box it covers';
	}
	if ( 'justify-content' === prop && entries.every( ( [ w, v ] ) => /^(normal|start|flex-start)$/.test( String( v ).trim() ) && footColumn( declared?.( Number( w ) ) ) ) ) {
		return 'the draft pushes this column to the foot (margin-top: auto) and gives it no height, so it is as tall as what it holds and its start edge paints nothing; the block\'s layer places the text by its own justify-content';
	}
	if ( MARGIN_SIDE.test( prop ) && entries.every( ( [ w ] ) => 'auto' === String( declared?.( Number( w ) )?.[ prop ] ?? '' ).trim() ) ) {
		return `the draft's ${ prop } is auto (its flow alignment, ${ entries.map( ( [ w, v ] ) => `${ v } at ${ w }` ).join( ', ' ) } is the free space of the draft's box at the read width), and the block places this part as a layer`;
	}
	return null;
}

// Whether a row only lifts a size cap that cannot bind, or null. A draft element with no cap (`max-width: none`) beside a block
// that caps the same element at the whole of its container (`max-width: 100%`, the theme's reset for a picture) paints alike
// wherever the draft's box fits inside its container's at every stated width: the cap removes nothing the draft draws. Written
// as a rule it is worse than nothing: an element whose width is its own (a picture's width attribute) is no longer held to its
// container, and the picture is drawn at its file's width inside a frame that crops it. `values`: { width: stated value };
// `boxes`: ( width ) => { own, container } (drawn boxes), or null (capContainer).
const CAP_AXIS = { 'max-width': 'w', 'max-height': 'h' };
export function capUnbound( { cal, slot, prop, values, boxes } ) {
	const axis = CAP_AXIS[ prop ];
	const entries = Object.entries( values ?? {} );
	if ( ! axis || ! entries.length || ! entries.every( ( [ , v ] ) => 'none' === String( v ).trim() ) ) {
		return null;
	}
	for ( const [ w ] of entries ) {
		const cap = /^(\d+(?:\.\d+)?)%$/.exec( String( paintAt( cal, slot, prop, Number( w ), true )?.value ?? '' ).trim() );
		const b = boxes( Number( w ) );
		if ( ! cap || Number( cap[ 1 ] ) < 100 || ! b || b.own[ axis ] > b.container[ axis ] + PX_TOL ) {
			return null;
		}
	}
	return `the block caps this part at its container (${ prop } 100%) and the draft's box fits inside its container's at ${ entries.map( ( [ w ] ) => w ).join( ', ' ) }, so ${ prop } none draws nothing the cap does not`;
}

// The boxes capUnbound compares at one width: the target's own drawn box and the box of the nearest part of the block that
// holds it (the deepest target whose path the target's nests under), or null where either is not drawn there.
function capContainer( { rec, reads, target, w } ) {
	const drawn = ( t ) => {
		const r = reads.widths?.[ w ]?.[ t.id ]?.rect;
		return r && r.w > 0 && r.h > 0 ? r : null;
	};
	const own = drawn( target );
	const outer = rec.targets.filter( ( t ) => t.id !== target.id && nests( t.slot, target.slot ) && drawn( t ) ).sort( ( a, b ) => String( b.slot ?? '' ).length - String( a.slot ?? '' ).length )[ 0 ];
	return own && outer ? { own, container: drawn( outer ) } : null;
}

// Whether a computed value is what the property computes to where nothing sets it: its initial value, `0px` for an initial length
// of 0, a line's width of `0px` (a border, outline or column rule whose style is `none` computes to no width, whatever its initial
// `medium` says) and an `auto` minimum's `0px` on a box out of flow (`position`, when read; a flex item's 0px is a stated one).
const LINE_WIDTH = /^(border-.+|outline|column-rule)-width$/;
export function isUnsetValue( canon, value, position = null ) {
	const initial = initialOf( canon );
	if ( null === initial ) {
		return false;
	}
	const zero = ZERO_LENGTH.test( String( value ).trim() );
	return sameCanonical( canon, value, initial, { position } ) || ( zero && ( ZERO_LENGTH.test( initial ) || LINE_WIDTH.test( canon ) ) );
}

// Whether the block's box at a part holds parts the draft keeps outside the row paired with it (a review's stars and date
// are one row in the draft, its words the next box; the block lays all of them out in one). The row's gap between lines then falls
// between things the row never held. Judged where both are drawn, on the widths read.
const partsOutsideRow = ( { rec, target, reads, prop } ) => {
	const at = ( id ) => WIDTHS.map( ( w ) => reads.widths?.[ w ]?.[ id ] ).map( ( r ) => ( r && ! r.missing && r.rect?.h > 0 ? r : null ) );
	const row = at( target.id );
	const across = row.every( ( r ) => ! r || ( /^column/.test( r.styles?.[ 'flex-direction' ] ) ? 'column-gap' : 'row-gap' ) === prop && /flex$/.test( r.layoutDisplay ?? r.styles?.display ?? '' ) );
	const outside = ( a, b ) => a.y >= b.y + b.h - 1 || a.y + a.h <= b.y + 1 || a.x >= b.x + b.w - 1 || a.x + a.w <= b.x + 1;
	return across && row.some( Boolean ) && ( rec.targets ?? [] ).some( ( t ) => String( t.slot ?? '' ).startsWith( `${ target.slot } > ` )
		&& ( ( part ) => part.some( ( p, i ) => p && row[ i ] ) && part.every( ( p, i ) => ! p || ! row[ i ] || outside( p.rect, row[ i ].rect ) ) )( at( t.id ) ) );
};

// The class of one UNMAPPED row: { cls: 'residual' | 'route' | 'unneeded' | 'outside', cause }. ctx: { calFor, db, positionAt(width)?
// (the draft element's position there), ownsText(property)? (the element read holds words of its own to show that text look),
// boxResized? (this run sizes a box holding the row's element) }.
// A value refused because its setting paints another part (`unpaired-part`) is judged like one with no setting: no setting paints it
// where it was read.
export function classifyRow( row, { calFor, db, positionAt = () => null, declaredAt = () => null, ownsText = () => true, partsOutside = () => false, boxResized = false } ) {
	const reason = String( row.reason ?? '' );
	const prop = String( row.property ?? '' );
	if ( ! isCssProperty( prop ) ) {
		return { cls: 'outside', cause: 'not a style property (content, a motion record or a walker state)' };
	}
	if ( MOTION.test( prop ) || /^timing-/.test( reason ) ) {
		return { cls: 'outside', cause: 'timing: the motion pass owns it' };
	}
	// A size held as the block's own was measured in the block's own box: where this run sizes that box, the block's size moves with it, so the draft's is written.
	const moved = boxResized && 'held:default' === row.code;
	if ( /^held:/.test( row.code ?? '' ) && ! moved ) {
		return { cls: 'unneeded', cause: `held as ${ row.code.slice( 5 ) } by the equivalence engine` };
	}
	if ( /^default-state:/.test( reason ) ) {
		return { cls: 'outside', cause: 'default-state: the block paints a state look the draft lacks (the gap is a setting that turns it off)' };
	}
	// A position keyword the setting's list of choices cannot hold has no setting: written as CSS with the offsets it places.
	// So is an alignment word the list lacks.
	const unlisted = ( 'position' === canonicalName( prop ) && / is not one of /.test( reason ) ) || unlistedAlignment( row, Object.values( statedValues( row ) ) );
	// Not a state's look on the root: that is its parts' own (lib/fill-text-home.mjs judges root text at rest only).
	const unpaired = /^unpaired-part:/.test( reason ) && ! ( row.state && '' === ( row.slot ?? '' ) );
	if ( ! /^no-setting:/.test( reason ) && ! unlisted && ! unpaired ) {
		const word = ( /^([a-z-]+):/.exec( reason )?.[ 1 ] ) ?? ( / is not one of /.test( reason ) ? 'enum' : 'other' );
		return { cls: 'route', cause: `${ word }: a setting of the block is named for it (${ reason.slice( 0, 120 ) })` };
	}
	if ( / held \((default|inert)\)/.test( reason ) && ! moved ) {
		return { cls: 'unneeded', cause: 'held by the equivalence engine' };
	}
	if ( unpaired && /^(color|font-(?:weight|family|size|style)|letter-spacing|text-transform)$/.test( canonicalName( prop ) ) && ! ownsText( canonicalName( prop ) ) ) {
		return { cls: 'route', cause: 'unpaired-part: the element read holds no words of its own, so this text look is a part\'s inside it' };
	}
	if ( unpaired && partsOutside( canonicalName( prop ) ) ) {
		return { cls: 'route', cause: 'unpaired-part: the block\'s box holds parts the draft keeps outside this row, so its space between lines is not the row\'s' };
	}
	const cal = calFor( row.block );
	if ( ! cal ) {
		return { cls: 'route', cause: 'uncalibrated: the block has no calibration, so no setting can be ruled out' };
	}
	const canon = canonicalName( prop );
	const slot = row.slot ?? '';
	const state = row.state ?? null;
	// A yes/no setting tied to display is a visibility toggle: it paints only the hidden state (lib/resolve.mjs::resolve's
	// holdsDisplay), so it is no home for a display the draft shows the element with.
	const values = Object.entries( statedValues( row ) );
	const toggle = ( attr ) => 'display' === canon && ! values.some( ( [ , v ] ) => 'none' === String( v ).trim() ) && 'boolean' === db?.prepare( 'SELECT attr_type FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( row.block, attr )?.attr_type;
	// A setting not in force at the row's widths (`notInForce`: the block draws another mode there, lib/fill-device-mode.mjs)
	// paints nothing there, so it is no home for them.
	const off = new Set( row.notInForce || [] );
	// A setting whose choices lack the keyword is no home for it, however it paints the property.
	const homes = unlisted ? [] : measuredHomes( cal, { slot, prop: canon, state } ).filter( ( h ) => ( 'property' === h.via || 'reaches' === h.via ) && ! toggle( h.attr ) && ! off.has( h.attr ) );
	if ( homes.length ) {
		return { cls: 'route', cause: `equal-judging: ${ homes.map( ( h ) => h.attr ).join( ', ' ) } ${ 1 === homes.length ? 'paints' : 'paint' } ${ canon } on this part (calibration), so the value is a setting's to hold` };
	}
	// A setting of the block for the property that paints a part calibration measured as the same box as this one.
	const same = ! unlisted && candidates( db, row.block, canon, state ).find( ( r ) => {
		const c = off.has( r.attr_name.replace( /(Tablet|Mobile)$/, '' ) ) ? null : cal.settings?.[ r.attr_name.replace( /(Tablet|Mobile)$/, '' ) ];
		return c && [ ...( c.slots || [ c.slot ] ), ...( c.reaches || [] ) ].some( ( p ) => undefined !== p && LOOSE( p ) !== LOOSE( slot ) && ! String( p ).startsWith( '@' ) && calSameBox( cal, slot, p ) );
	} );
	if ( same ) {
		return { cls: 'route', cause: `pairing: ${ same.attr_name } paints ${ canon } on a part that is the same box as this one` };
	}
	// The block's motion layer holds a resting pose (motion_fields rows of state `rest`: a resting origin, and resting rotations
	// as custom properties the transform reads): a resting transform or origin on a block with motion targets is the motion
	// pass's to write, never Custom CSS, which would fight the pose someone later sets in the motion panel.
	const centres = 'transform' === canon && values.length > 0 && values.every( ( [ w ] ) => centringShift( declaredAt( w ) ) );
	if ( ! state && ! centres && MOTION_REST.test( canon ) && restPose( db ).has( canon ) && db.prepare( 'SELECT 1 FROM motion_targets WHERE block_slug = ?' ).get( row.block ) ) {
		return { cls: 'route', cause: `motion-rest: the block's motion layer holds a resting ${ canon } (motion_fields, state rest)` };
	}
	// A value that does at every width what the block's part already paints (the width ladder's effect rule: `normal`
	// justify-content in a flex container is its start) needs nothing.
	if ( ALIGN.test( canon ) && values.length && values.every( ( [ w, v ] ) => {
		const ctx = { display: String( paintAt( cal, slot, 'display', Number( w ) )?.value ?? '' ) };
		const painted = paintAt( cal, slot, canon, Number( w ) )?.value;
		return undefined !== painted && effectOf( canon, v, ctx ) === effectOf( canon, painted, ctx );
	} ) ) {
		return { cls: 'unneeded', cause: `equal in effect to the ${ canon } the block's part already paints` };
	}
	const unpainted = ( w ) => [ undefined, 'none' ].includes( paintAt( cal, slot, canon, Number( w ) )?.value );
	if ( 'box-shadow' === canon && values.length && values.every( ( [ w, v ] ) => zeroShadow( v ) && unpainted( w ) ) ) {
		return { cls: 'unneeded', cause: 'a shadow whose offsets, blur and spread are all 0 paints nothing, and the block paints no shadow there' };
	}
	// An inherited property takes its parent's value, not its initial one, so an unmeasured paint proves nothing there. The
	// pointer's shape is the exception: reading `auto` means nothing above the element passes it another one.
	const noOtherPaint = ( w ) => {
		const painted = paintAt( cal, measuredPath( cal, slot ), canon, Number( w ) )?.value;
		// A state's value is what a resting rule is undone with, so the resting paint settles nothing for it.
		return undefined === painted || ( ! state && isUnsetValue( canon, painted, positionAt( w ) ) );
	};
	if ( ( ! isInherited( canon ) || 'cursor' === canon ) && values.length && values.every( ( [ w, v ] ) => isUnsetValue( canon, v, positionAt( w ) ) && noOtherPaint( w ) ) ) {
		return { cls: 'unneeded', cause: `what ${ canon } computes to where nothing sets it, where calibration measured no other paint` };
	}
	// A property the block's own script paints from live data (how full the free-delivery bar is): the draft shows its sample, and a rule
	// would freeze the live one there.
	const live = state || ! slot ? null : liveValue( row.block, slot, canon );
	if ( live ) {
		return { cls: 'unneeded', cause: `live value: the block paints ${ canon } there from ${ live }, which its script sets while the page runs` };
	}
	return { cls: 'residual', cause: 'all five equivalence layers failed and no setting of the block paints it on this part' };
}

// A value with each token the snapshot carries replaced by its reference: a palette colour (exact or within the route's
// ΔE), a font family's first family, a font size or spacing preset of the same px. A font size is named only where the
// preset renders it at every width in `widths` (the theme steps some down on small screens). Returns { value, refs }.
export function tokenised( prop, value, snapshot, widths = WIDTHS ) {
	if ( ! snapshot ) {
		return { value, refs: [] };
	}
	const refs = [];
	let out = String( value ).replace( /rgba?\([^)]*\)|#[0-9a-f]{3,8}\b/gi, ( c ) => {
		const s = snapColour( c, snapshot );
		if ( 'slug' === s?.form ) {
			refs.push( `${ c } is the palette's ${ s.value }` );
			return `var(--wp--preset--color--${ s.value })`;
		}
		return c;
	} );
	if ( 'font-family' === prop ) {
		const slug = snapFontFamily( out, snapshot );
		if ( slug ) {
			refs.push( `${ out } is the font family ${ slug }` );
			out = `var(--wp--preset--font-family--${ slug })`;
		}
	}
	const presets = 'font-size' === prop ? [ 'fontSizes', 'font-size' ] : ( /^(padding|margin)(-.+)?$|^(row-|column-)?gap$/.test( prop ) ? [ 'spacing', 'spacing' ] : null );
	if ( presets && /^-?\d*\.?\d+px$/.test( out.trim() ) ) {
		const hit = snapLength( toPx( out ), snapshot[ presets[ 0 ] ] || [] );
		if ( hit && 'exact' === hit.kind && ( 'font-size' !== prop || widths.every( ( w ) => presetSizeAt( hit.slug, toPx( out ), w ) === toPx( out ) ) ) ) {
			refs.push( `${ out } is the ${ presets[ 1 ] } preset ${ hit.slug }` );
			out = `var(--wp--preset--${ presets[ 1 ] }--${ hit.slug })`;
		}
	}
	return { value: out, refs };
}

// Whether two targets of a node read one draft element: the same box at every width both are read at (at least one).
function sameElement( reads, a, b ) {
	const both = WIDTHS.filter( ( w ) => reads.widths?.[ w ]?.[ a.id ]?.rect && reads.widths?.[ w ]?.[ b.id ]?.rect );
	return both.length > 0 && both.every( ( w ) => {
		const x = reads.widths[ w ][ a.id ].rect;
		const y = reads.widths[ w ][ b.id ].rect;
		return [ 'x', 'y', 'w', 'h' ].every( ( k ) => Math.abs( ( x[ k ] ?? 0 ) - ( y[ k ] ?? 0 ) ) <= PX_TOL );
	} );
}

// Whether two targets read one draft element for the same-element rule: the same box, and, where the read records which element
// it read (`el`, lib/fill-read-collect.mjs::collectMany), that element at every width. Two draft elements can share a box (a
// logo's host sized by its own height and the svg inside it at 100% of that): each holds its own value, so neither row is the
// other's.
function oneElement( reads, a, b ) {
	return sameElement( reads, a, b ) && WIDTHS.every( ( w ) => {
		const [ x, y ] = [ reads.widths?.[ w ]?.[ a.id ]?.el, reads.widths?.[ w ]?.[ b.id ]?.el ];
		return undefined === x || undefined === y || x === y;
	} );
}

// How deep a part sits in the block (the root is 0): of two parts that are one box, the inner one is the element that paints
// (the outer one wraps it), so its font, padding and paint are the draft element's.
const depth = ( slot ) => ( slot ? String( slot ).trim().split( /\s*>\s*|\s+/ ).length : 0 );
// How many of the block's own settings (not the shared extensions every block carries on its root) paint a part.
const paintedOn = ( cal, db, block, slot ) => Object.entries( cal?.settings || {} ).filter( ( [ a, c ] ) => ( c.slots || [ c.slot ] ).some( ( p ) => LOOSE( p ) === LOOSE( slot ) ) && 'sgs-ext' !== db?.prepare( 'SELECT source FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( block, a )?.source ).length;

// Whether target a's box lies inside target b's box at every width both are drawn at (at least one; a part hidden at a width, a pill's
// words on a phone, reads an empty box there).
function within( reads, a, b ) {
	const drawn = ( r ) => r && r.w > 0 && r.h > 0;
	const both = WIDTHS.filter( ( w ) => drawn( reads.widths?.[ w ]?.[ a.id ]?.rect ) && drawn( reads.widths?.[ w ]?.[ b.id ]?.rect ) );
	return both.length > 0 && both.every( ( w ) => {
		const x = reads.widths[ w ][ a.id ].rect;
		const y = reads.widths[ w ][ b.id ].rect;
		return x.x >= y.x - PX_TOL && x.y >= y.y - PX_TOL && x.x + x.w <= y.x + y.w + PX_TOL && x.y + x.h <= y.y + y.h + PX_TOL;
	} );
}

// The setting holding a row's state look on a part inside the row's own part, or null: { attr, slot }. The part reads the same
// draft element, or (for an inherited property: the words' colour) an element inside it whose setting holds the row's value at
// every width. A block whose root wraps the control the draft draws (a basket's trigger) reads the control's hover on the root
// too; the control's own settings paint it, and a rule on the root would paint everything else the root holds (an open basket
// drawer's words).
function heldInside( { cal, rec, node, reads, r, snapshot } ) {
	if ( ! r.row.state ) {
		return null;
	}
	const values = Object.values( statedValues( r.row ) );
	// A value the setting holds as a palette slug, a colour in another spelling, or the same text.
	const sameAs = ( v, x ) => {
		const [ cv, cx ] = [ parseColour( v ), parseColour( x ) ];
		return cv && cx ? toHex( cv ) === toHex( cx ) : [ v, `var(--wp--preset--color--${ v })` ].includes( tokenised( r.row.property, x, snapshot ).value );
	};
	const holds = ( v ) => 'string' === typeof v && values.length > 0 && values.every( ( x ) => sameAs( v, x ) );
	const inner = rec.targets.filter( ( t ) => t.id !== r.target.id && depth( t.slot ) > depth( r.target.slot ) );
	for ( const t of inner ) {
		const same = sameElement( reads, t, r.target );
		if ( ! same && ! ( isInherited( r.row.property ) && within( reads, t, r.target ) ) ) {
			continue;
		}
		const at = ( p ) => samePlace( cal, String( p ?? '' ).split( '::' )[ 0 ], t.slot );
		const hit = Object.entries( cal?.settings || {} ).find( ( [ attr, c ] ) => c.state === r.row.state && paintedProps( c ).some( ( p ) => p === r.row.property || longhandsOf( p ).includes( r.row.property ) ) && ( c.slots || [ c.slot ] ).some( at ) && ! [ undefined, null, '' ].includes( node.attributes?.[ attr ] ) && ( same || holds( node.attributes[ attr ] ) ) );
		if ( hit ) {
			return { attr: hit[ 0 ], slot: t.slot, same };
		}
	}
	return null;
}

// The properties of one element's box look: its border, corners and ground.
const BOX_UNIT = /^(border(-(top|right|bottom|left))?-(width|style|color)|border(-(top|bottom)-(left|right))?-radius|background(-color)?)$/;
// Whether a setting this instance holds paints, at rest, one of the matched properties on a part.
const heldOn = ( cal, node, slot, matches ) => Object.entries( cal?.settings || {} ).some( ( [ a, c ] ) => ! c.state && ! [ undefined, null, '' ].includes( node.attributes?.[ a ] ) && ( c.slots || [ c.slot ] ).some( ( p ) => samePlace( cal, p, slot ) ) && paintedProps( c ).some( ( p ) => matches( p ) || longhandsOf( p ).some( matches ) ) );

// One part draws a draft element's box. Where several parts read that element and this instance holds some of the box by a setting on one
// of them, that part, or null: a border style or radius left on a twin would draw a second box inside the first.
function boxHolder( { cal, rec, node, reads, r } ) {
	if ( r.row.state || ! BOX_UNIT.test( canonicalName( r.row.property ) ) ) {
		return null;
	}
	const holders = rec.targets.filter( ( t ) => ( t.id === r.target.id || oneElement( reads, t, r.target ) ) && heldOn( cal, node, t.slot, ( p ) => BOX_UNIT.test( p ) ) );
	return 1 === holders.length ? holders[ 0 ] : null;
}

// Whether a border style on a part would have no width but the browser's 3px `medium`: no kept row and no setting gives the part one, and
// calibration measured its default width as zero.
function widthless( { cal, node, kept, target, prop } ) {
	const side = /^border-(top|right|bottom|left)-style$/.exec( prop )?.[ 1 ];
	const sides = side ? [ side ] : SIDE_KEYS;
	const covers = ( p ) => 'border-width' === p || sides.some( ( k ) => `border-${ k }-width` === p );
	const drawn = ( v ) => ! /^0(px)?(\s+0(px)?)*$/.test( String( v ).trim() );
	if ( kept.some( ( k ) => k.target.id === target.id && covers( canonicalName( k.row.property ) ) && Object.values( statedValues( k.row ) ).some( drawn ) ) || heldOn( cal, node, target.slot, covers ) ) {
		return false;
	}
	const paint = Object.entries( cal?.elements || {} ).find( ( [ slot ] ) => LOOSE( slot ) === LOOSE( target.slot ) )?.[ 1 ];
	const widths = Object.values( paint || {} ).flatMap( ( at ) => sides.map( ( k ) => at?.[ `border-${ k }-width` ] ) ).filter( ( v ) => undefined !== v );
	return widths.length > 0 && ! widths.some( drawn );
}

// The value a flat or per-device setting holds at a read width: a tier object falls outwards (mobile to tablet to desktop), as the
// plugin's media queries do. A box object (one value per side, itself flat or inside a tier) is one value only for a `side`: the
// side of the row's property, given where the setting's own property is the four-sided shorthand that lists it (border-width for
// border-right-width); without one a box is not one value and gives undefined.
// The setting this instance already holds that paints a resting row's property on another part reading the row's draft element,
// with the value the draft states at every width it states: { attr, slot }, or null. One draft element is drawn by two parts of
// the block, the other nested inside this one's part or outside it (a list item and its link, the draft's one link row; a strip's
// link that is the tile and the name at once): the setting Fill wrote for the property sits on the part calibration places it on,
// and the row of this part, which no setting paints, would be a second rule drawing the same property again on the same box (the
// doubled padding of a list's rows, EC-040; the second separator beside a tile's border, EC-066). The setting is a candidate of
// the property by the framework DB (`candidates`: a block-axis padding setting is no home for a side padding) or paints it by
// calibration, is set, is calibrated on that other part, and holds the draft's value at every width the row states: a flat,
// per-device or (for a four-sided shorthand) per-side value, a palette slug equal to the colour the draft states. Another value,
// a side the setting does not paint and a per-side object on a setting that is not four-sided hold nothing here.
function heldAlongside( { cal, rec, node, reads, r, db, snapshot } ) {
	if ( r.row.state ) {
		return null;
	}
	const prop = canonicalName( r.row.property );
	const stated = Object.entries( statedValues( r.row ) );
	if ( 0 === stated.length ) {
		return null;
	}
	const stored = new Map( candidates( db, rec.name, prop, null ).map( ( c ) => [ c.attr_name, c.css_property ] ) );
	// The framework DB names which properties a setting paints; calibration's measured paint stands in only for a setting the DB
	// records no property for (a measured paint of the shorthand would reach a side the DB's own list leaves out).
	const paintedHere = ( attr, c ) => ! stored.has( attr ) && null == attrRow( db, rec.name, attr )?.css_property && paintedProps( c ).some( ( p ) => p === prop || longhandsOf( p ).includes( prop ) );
	// The side of a four-sided shorthand setting that the row's property is, or null where the setting is not four-sided.
	const sideOf = ( attr, c ) => {
		const side = SIDE_OF.exec( prop )?.[ 1 ];
		const own = [ stored.get( attr ), ...( stored.has( attr ) || ! c ? [] : paintedProps( c ) ) ].filter( Boolean ).flatMap( ( x ) => String( x ).split( ',' ) );
		const foursided = ( x ) => { const l = longhandsOf( x.trim() ); return l.includes( prop ) && SIDE_KEYS.every( ( k ) => l.some( ( y ) => k === SIDE_OF.exec( y )?.[ 1 ] ) ); };
		return side && own.some( foursided ) ? side : null;
	};
	// The property's own side of a two-sided setting's "start end" text (`padding-inline: 16px 0px` holds padding-left 16px).
	const member = ( attr, held ) => {
		const side = SIDE_OF.exec( prop )?.[ 1 ];
		const paired = side && 'string' === typeof held && String( stored.get( attr ) ?? '' ).split( ',' ).map( ( x ) => x.trim() ).some( ( x ) => /-(inline|block)$/.test( x ) && longhandsOf( x ).includes( prop ) );
		if ( ! paired ) {
			return held;
		}
		const [ start, end = start ] = held.trim().split( /\s+(?![^(]*\))/ );
		return [ 'left', 'top' ].includes( side ) ? start : end;
	};
	// A palette slug the draft's colour is, or the colour in another spelling, or the same text.
	const sameValue = ( held, v ) => {
		if ( sameCanonical( prop, held, v ) ) {
			return true;
		}
		const [ ch, cv ] = [ parseColour( String( held ) ), parseColour( String( v ) ) ];
		return ch && cv ? toHex( ch ) === toHex( cv ) : 'string' === typeof held && [ held, `var(--wp--preset--color--${ held })` ].includes( tokenised( prop, v, snapshot ).value );
	};
	for ( const t of rec.targets.filter( ( x ) => x.id !== r.target.id && oneElement( reads, x, r.target ) ) ) {
		const hit = Object.entries( cal?.settings || {} ).find( ( [ attr, c ] ) => ( stored.has( attr ) || paintedHere( attr, c ) ) && ! c.state && ( c.slots || [ c.slot ] ).some( ( p ) => samePlace( cal, String( p ?? '' ).split( '::' )[ 0 ], t.slot ) ) &&
			stated.every( ( [ w, v ] ) => {
				const held = member( attr, heldAtWidth( node.attributes?.[ attr ], Number( w ), sideOf( attr, c ) ) );
				return undefined !== held && sameValue( held, v );
			} ) );
		if ( hit ) {
			return { attr: hit[ 0 ], slot: t.slot };
		}
	}
	return null;
}

// The block above this node's, when this node's root reads the same draft element as the block's own root, and the setting that
// block holds for a placement row (position, offsets, transform, stacking) on it: { attr, slot } or { slot } (a position the block's
// own look draws), or null. A block that is a layer (a decorative image) and the words it carries read one draft element when the
// draft's ribbon is a single element: Fill writes the element's position and offsets on the layer (its own settings place it in the
// page), so the text inside it, which no setting places, would draw the same position again as a rule and double the offset. Only a
// row of the node's root, read at the same box as the block above's root, is held there: a part inside the node places itself.
const PLACEMENT = /^(position|top|right|bottom|left|inset(-.+)?|transform|translate|z-index)$/;
function heldByParent( { nodes, flat, rec, reads, r, db, snapshot, calFor } ) {
	const prop = canonicalName( r.row.property );
	if ( r.row.state || '' !== LOOSE( r.target.slot ) || ! PLACEMENT.test( prop ) ) {
		return null;
	}
	const parent = nodes.find( ( n ) => n.index === rec.parent );
	const root = parent?.targets?.find( ( t ) => '' === LOOSE( t.slot ) );
	if ( ! root || ! oneElement( reads, root, r.target ) ) {
		return null;
	}
	const cal = calFor( parent.name, parent );
	if ( 'position' === prop ) {
		const drawn = Object.entries( statedValues( r.row ) );
		const paint = ( w ) => cal?.elements?.[ '' ]?.[ w ]?.position;
		return drawn.length > 0 && drawn.every( ( [ w, v ] ) => paint( w ) === v ) ? { slot: '' } : null;
	}
	return heldAlongside( { cal, rec: parent, node: flat[ parent.index ], reads, r, db, snapshot } );
}

const rangeText = ( [ lo, hi ] ) => ( Infinity === hi ? ( 0 === lo ? 'every width' : `${ lo }px and up` ) : `${ lo }-${ hi - 1 }px` );

// What words carry: the inherited text properties and text decoration. A words part is one whose placed settings paint nothing else.
const wordsCarry = ( prop ) => isInherited( prop ) || prop.startsWith( 'text-decoration' );
function wordsPart( db, block, slot ) {
	const cls = /\.([\w-]+)(?::nth-of-type\(\d+\))?$/.exec( String( slot ?? '' ) )?.[ 1 ];
	const props = cls ? [ ...placedOn( db, block, cls ) ] : [];
	return props.length > 0 && props.every( wordsCarry );
}

// The padding sides of an element's border box, by the axis they take size from.
const SIDE_AXIS = { 'padding-left': 'w', 'padding-right': 'w', 'padding-top': 'h', 'padding-bottom': 'h' };
// The setting this node holds for the size on `axis` that paints a part calibration measured as the root's box on that axis
// at every width: { attr, slot }, or null.
function sizedPart( { db, cal, rec, node, axis } ) {
	for ( const c of candidates( db, rec.name, 'w' === axis ? 'width' : 'height' ) ) {
		const base = c.attr_name.replace( /(Tablet|Mobile)$/, '' );
		const slot = cal?.settings?.[ base ]?.slot;
		if ( undefined !== node.attributes?.[ base ] && undefined !== slot && '' !== slot && calSameBox( cal, '', slot, [ axis ] ) ) {
			return { attr: base, slot };
		}
	}
	return null;
}

// The setting this instance holds for the width of the box that paints the root or a part that is the root's box: { attr, slot },
// or null (a logo's `width`, which a state such as the header's shrink rewrites).
function widthSetting( { db, cal, rec, node } ) {
	for ( const c of candidates( db, rec.name, 'width' ) ) {
		const base = c.attr_name.replace( /(Tablet|Mobile)$/, '' );
		const slot = cal?.settings?.[ base ]?.slot;
		if ( undefined !== node.attributes?.[ base ] && undefined !== slot && ( '' === slot || calSameBox( cal, '', slot, [ 'w' ] ) ) ) {
			return { attr: base, slot };
		}
	}
	return null;
}

// A band whose coloured edge is a mask ring takes no `overflow` (lib/fill-residual-owned.mjs::paintedByHeld). Where the draft cuts
// what runs past it both ways, `clip-path` cuts at the border box, which the ring stays inside; a band with a shadow is left, since
// that would cut the shadow too. Returns the rows to write and the answers of the rows replaced.
function ringCut( { rows, rec, node, cal, reads } ) {
	const out = [ ...rows ];
	const answered = [];
	const cuts = ( r ) => ! r.row.state && Object.values( statedValues( r.row ) ).every( ( v ) => /^(hidden|clip)$/.test( String( v ).trim() ) );
	for ( const t of rec.targets ) {
		const both = [ 'overflow-x', 'overflow-y' ].map( ( p ) => out.find( ( r ) => r.target.id === t.id && canonicalName( r.row.property ) === p && cuts( r ) ) );
		if ( ! both.every( Boolean ) || ! paintedByHeld( { block: rec.name, attributes: node.attributes, cal, slot: t.slot, prop: 'overflow', stated: [ 'hidden' ] } )?.ring
			|| WIDTHS.some( ( w ) => ! [ undefined, 'none' ].includes( reads.widths?.[ w ]?.[ t.id ]?.styles?.[ 'box-shadow' ] ) ) ) {
			continue;
		}
		const [ x, y ] = both.map( ( r ) => Object.keys( statedValues( r.row ) ).map( Number ) );
		out.splice( out.indexOf( both[ 0 ] ), 1, { ...both[ 0 ], row: { ...both[ 0 ].row, property: 'clip-path', value: 'inset(0)', widths: x.filter( ( w ) => y.includes( w ) ) } } );
		out.splice( out.indexOf( both[ 1 ] ), 1 );
		both.forEach( ( r ) => answered.push( { ...answer( r.row, Object.keys( statedValues( r.row ) ).map( Number ) ), settledDetail: `a mask ring round ${ t.slot || 'the root' } rules out overflow; clip-path cuts what runs past it` } ) );
	}
	return { rows: out, answered };
}

// A draft element pinned by a px height beside an aspect ratio of the same shape (a logo drawn 48 by 22 with `aspect-ratio: auto 48 / 22`),
// where the instance holds the box's width in a setting: the height follows the width (a width a state rewrites, such as the header's
// shrunk logo, or one that changes per device, brings its own height), so the ratio is written without its `auto` and the px height,
// and the px width the same box repeats, are not: pinned, they would hold the box at its resting size. Returns the rows to write
// (the ratio row replaced) and the answers of the rows it dropped.
function ratioHeld( { rows, rec, node, cal, db, reads } ) {
	const kept = [];
	const answered = [];
	const setting = widthSetting( { db, cal, rec, node } );
	const rootTarget = rec.targets.find( ( t ) => '' === ( t.slot ?? '' ) );
	const drawn = ( t, w ) => {
		const r = reads.widths?.[ w ]?.[ t.id ]?.rect;
		return r && r.w > 0 && r.h > 0 ? r : null;
	};
	const ratioOf = ( t, ar ) => {
		const seen = Object.values( rowValues( ar.row, reads, t ) ).map( ( v ) => /^(?:auto\s+)?(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec( String( v ).trim() ) );
		const [ a, b ] = seen[ 0 ] ? [ Number( seen[ 0 ][ 1 ] ), Number( seen[ 0 ][ 2 ] ) ] : [ 0, 0 ];
		return a > 0 && b > 0 && seen.every( ( m ) => m && Number( m[ 1 ] ) === a && Number( m[ 2 ] ) === b ) ? { a, b } : null;
	};
	const swap = new Map();
	const dropped = new Set();
	for ( const t of rec.targets ) {
		const mine = rows.filter( ( r ) => r.target.id === t.id && ! r.row.state );
		const [ ar, h, wd ] = [ 'aspect-ratio', 'height', 'width' ].map( ( p ) => mine.find( ( r ) => canonicalName( r.row.property ) === p ) );
		const ratio = setting && ar && h ? ratioOf( t, ar ) : null;
		if ( ! ratio ) {
			continue;
		}
		const at = WIDTHS.filter( ( w ) => drawn( t, w ) );
		const heights = rowValues( h.row, reads, t );
		const follows = '' === ( t.slot ?? '' ) || ( !! rootTarget && at.every( ( w ) => drawn( rootTarget, w ) && Math.abs( drawn( rootTarget, w ).w - drawn( t, w ).w ) <= PX_TOL ) );
		// The height drawn: the part's own box, or for a part that fills the root's width the root's (a picture read before it settled
		// keeps its natural shape, a height the draft's own px row overrules).
		const boxH = ( w ) => ( '' === ( t.slot ?? '' ) || ! follows ? drawn( t, w ) : drawn( rootTarget, w ) ).h;
		const shaped = at.length > 0 && at.every( ( w ) => Math.abs( drawn( t, w ).w * ratio.b / ratio.a - boxH( w ) ) <= PX_TOL && Math.abs( toPx( heights[ w ] ) - boxH( w ) ) <= PX_TOL );
		if ( ! shaped || ! follows ) {
			continue;
		}
		swap.set( ar, { ...ar, row: { ...ar.row, value: `${ ratio.a } / ${ ratio.b }` } } );
		dropped.add( h );
		wd && dropped.add( wd );
		answered.push( { ...answer( h.row, Object.keys( statedValues( h.row ) ).map( Number ) ), settledDetail: `the height follows the width ${ setting.attr } holds, through the aspect ratio ${ ratio.a } / ${ ratio.b } written on ${ t.slot || 'the root' }; a px height would pin the box at its resting size` } );
		wd && answered.push( { ...answer( wd.row, Object.keys( statedValues( wd.row ) ).map( Number ) ), settledDetail: `${ setting.attr } holds the width of the root's box, which ${ t.slot || 'the root' } fills; a px width would pin it` } );
	}
	kept.push( ...rows.filter( ( r ) => ! dropped.has( r ) ).map( ( r ) => swap.get( r ) ?? r ) );
	return { rows: kept, answered };
}

// The pass. Returns { writes, unmapped (the rows left), answered, notes, ledger, rules (one per written rule: node, block,
// part, state, range, declarations, css, bytes, reason), refused ([ { node, block, slot, property, state, value, reason } ]),
// gaps (one per written rule, the customCssGaps shape), backlog (one per distinct block, part, property and state: the
// framework's gap rows), classes ({ residual, route, unneeded, outside } counts, and causes), bytes }. opened: the surface was
// read through its state opener (lib/fill-open.mjs::stateOpener), so its one top-level node's root is the element the state opens.
// A size of this element that a width or height written in this run on a part holding it can change.
const SIZE = /^(width|height)$/;
const inside = ( slot, box ) => '' !== box && slot.startsWith( box ) && /^(\s*>|\s+(?![\s+~>]))/.test( slot.slice( box.length ) );
const sizesBox = ( writes, index, row ) => SIZE.test( row.property ) && writes.some( ( w ) => w.index === index && SIZE.test( w.prop ) && inside( String( row.slot ?? '' ), String( w.slot ?? '' ) ) );
// The settings of the block's other forms (variantSpec): they size no part of the form this node draws.
function otherForms( db, rec, flat, nodes ) {
	const spec = variantSpec( db, rec.name );
	const own = spec?.variants[ variantOf( db, rec, flat, nodes ) ] || [];
	return spec ? Object.values( spec.variants ).flat().filter( ( a ) => ! own.includes( a ) ) : [];
}

export function residualCssWrites( { nodes, flat, refOf, reads, db, unmapped, writes = [], calFor = () => null, snapshot = null, scope = '', entries = [], date = new Date().toISOString().slice( 0, 10 ), cap = PAGE_CAP_BYTES, facts = null, rootComponent = null, opened = false } ) {
	const tops = nodes.filter( ( n ) => null === n.parent );
	const out = { writes: [], unmapped: [], answered: [], notes: [], ledger: [], rules: [], refused: [], gaps: [], backlog: [], classes: { residual: 0, route: 0, unneeded: 0, outside: 0 }, causes: {}, bytes: 0 };
	const byNode = new Map();
	// The parts whose out-of-flow position no setting wrote and no rule here will (the row is a setting's or another pass's).
	const adrift = new Map();
	for ( const row of perNode( unmapped ) ) {
		// Each row is judged against its own node's view of the look (`calFor( block, rec )`, lib/fill-resolve.mjs::nodeCalFor):
		// the block's merged look holds parts only some nodes print (a layer's own picture), and a part this node never prints
		// is no same-box home for the row (lib/fill-same-box.mjs::calSameBox).
		const at = rowTarget( { nodes, flat, refOf }, row );
		const resized = null !== at && sizesBox( writes, at.rec.index, row );
		const judged = resized ? { ...row, notInForce: [ ...( row.notInForce || [] ), ...otherForms( db, at.rec, flat, nodes ) ] } : row;
		const classed = classifyRow( judged, { calFor: ( block ) => calFor( block, at?.rec ?? null ), db, boxResized: resized, positionAt: ( w ) => reads.widths?.[ w ]?.[ at?.target.id ]?.position ?? null, declaredAt: ( w ) => reads.declared?.[ w ]?.[ at?.target.id ]?.transform ?? null,
			ownsText: ( prop ) => ! WIDTHS.map( ( w ) => reads.widths?.[ w ]?.[ at?.target.id ] ).filter( ( r ) => r && ! r.missing ).every( ( r ) => r.notOwnText?.includes( prop ) ),
			partsOutside: ( prop ) => null !== at && partsOutsideRow( { rec: at.rec, target: at.target, reads, prop } ) } );
		// An inherited text property read on the root, refused only because the setting that paints it sits on a part below the root,
		// is still the root's own value for every text of the block no setting holds (a separator glyph beside the messages): when a part
		// that prints text keeps neither a setting nor the draft's value by default, it is the root's rule to write, and the row is
		// judged below like any other root text rule (lib/fill-text-home.mjs::textHome). A value that is the property's initial one
		// (`letter-spacing: normal`) states nothing, and a line height is judged by its own guards (a px read of `normal` is no value
		// the draft states), so neither is promoted.
		const textProp = canonicalName( row.property );
		const open = ( 'route' === classed.cls || 'residual' === classed.cls ) && at && '' === ( row.slot ?? '' ) && ! row.state && 'line-height' !== textProp && /^(?:unpaired-part|reach-only):/.test( String( row.reason ?? '' ) )
			? textOpen( { db, rec: at.rec, node: flat[ at.rec.index ], reads, target: at.target, cal: calFor( at.rec.name, at.rec ), prop: textProp } )
			: null;
		// Where the parts print the words, the row is the root's only while one of them is left without the value.
		const rootText = open?.unheld.length > 0 && ! statesInitialOnly( textProp, statedValues( row ) );
		const { cls, cause } = rootText ? { cls: 'residual', cause: 'text: a part of the block prints text no setting of it holds and that shows the draft\'s value only through the root' }
			: open?.shown.length && 'residual' === classed.cls ? { cls: 'route', cause: 'text: the block prints these words in parts, and each of them holds the value' } : classed;
		out.classes[ cls ]++;
		const key = `${ cls }: ${ cause.split( ':' )[ 0 ] }`;
		out.causes[ key ] = ( out.causes[ key ] || 0 ) + 1;
		const hit = 'residual' === cls ? at : null;
		if ( ! hit ) {
			if ( at && 'unneeded' !== cls && 'position' === canonicalName( row.property ) && Object.entries( statedValues( row ) ).some( ( [ w, v ] ) => /^(absolute|fixed|sticky)$/.test( String( v ).trim() ) && String( paintAt( calFor( at.rec.name, at.rec ), row.slot ?? '', 'position', Number( w ) )?.value ) !== String( v ).trim() ) ) {
				adrift.has( at.rec.index ) || adrift.set( at.rec.index, new Map() );
				adrift.get( at.rec.index ).set( `${ at.target.slot }|${ row.state ?? '' }`, `no rule here writes its position (${ cause.split( ':' )[ 0 ] })` );
			}
			out.unmapped.push( row );
			continue;
		}
		// A property an endless animation moves on the draft element was read at one frame of the loop: the motion pass holds the loop, and a
		// rule would freeze that frame under it.
		const frame = row.state ? null : Object.keys( statedValues( row ) ).find( ( w ) => reads.widths?.[ w ]?.[ hit.target.id ]?.moving?.includes( canonicalName( row.property ) ) );
		if ( frame ) {
			out.answered.push( { ...answer( row, Object.keys( statedValues( row ) ).map( Number ) ), settledDetail: `an endless animation moves ${ row.property } on this element, so the value read is one frame of it; no rule` } );
			continue;
		}
		// A text size nothing drawn in the element shows (lib/fill-read-collect.mjs `unshownText`: every word and line inside states its own)
		// is no look of the draft's, and a rule would resize what the clone's parts size from it (an em default).
		const statedAt = Object.keys( statedValues( row ) );
		if ( ! row.state && ! row.pin && statedAt.length && statedAt.every( ( w ) => reads.widths?.[ w ]?.[ hit.target.id ]?.unshownText?.includes( canonicalName( row.property ) ) ) ) {
			out.answered.push( { ...answer( row, statedAt.map( Number ) ), settledDetail: `no word or line drawn in this element has its ${ row.property } (each states its own), so the draft shows it nowhere; no rule` } );
			continue;
		}
		// The draft's perspective on an ancestor of a card it tilts with the pointer is that tilt's own perspective, never a rule on the ancestor.
		const tilt = tiltPerspective( { row, rec: hit.rec, nodes, flat } );
		if ( tilt ) {
			out.answered.push( { ...answer( row, Object.keys( statedValues( row ) ).map( Number ) ), settledDetail: `${ tilt.value }px is the perspective of the pointer tilt on ${ tilt.tilts.map( ( t ) => `${ refOf( flat[ t.index ] ) }${ null === t.kept ? '' : ` (kept ${ t.kept }px)` }` ).join( ', ' ) } (${ tilt.tilts.every( ( t ) => t.shared ) ? 'shared on their parent, as the draft has it' : 'each its own perspective field' }), so no rule is written on ${ row.node }` } );
			continue;
		}
		const mover = 'hover' === row.state && 'transform' === row.property && moveHolder( { doc: flat[ hit.rec.index ]?.attributes?.sgsMotion, ref: row.node, tpl: hit.target.finder?.tpl, rootTpl: hit.rec.targets.find( ( x ) => '' === ( x.slot ?? '' ) )?.finder?.tpl, transforms: Object.values( statedValues( row ) ), writes } );
		if ( mover ) {
			out.answered.push( { ...answer( row, Object.keys( statedValues( row ) ).map( Number ) ), settledDetail: `the block's hover motion already moves this draft element on its ${ 'root' === mover ? 'root' : `${ mover } part` }, so a rule would move it twice; no rule` } );
			continue;
		}
		const words = textHome( { db, rec: hit.rec, node: flat[ hit.rec.index ], reads, target: hit.target, cal: calFor( hit.rec.name, hit.rec ), prop: canonicalName( row.property ), state: row.state ?? null } );
		if ( words ) {
			out.answered.push( { ...answer( row, Object.keys( statedValues( row ) ).map( Number ) ), settledDetail: `the block's words sit in its parts, where ${ words } holds it (lib/fill-text-home.mjs); no rule on the root` } );
			continue;
		}
		const leak = textLeak( { rec: hit.rec, reads, target: hit.target, cal: calFor( hit.rec.name, hit.rec ), prop: canonicalName( row.property ), state: row.state ?? null } );
		if ( leak ) {
			out.refused.push( { node: row.node, block: row.block, slot: row.slot ?? '', property: row.property, state: row.state ?? null, value: row.value, reason: `an inherited text property on the root would reach ${ leak.slot }, which the draft styles otherwise and no setting holds` } );
			out.unmapped.push( { ...row, reason: `${ row.reason }; residual-css: not written: an inherited text property on the root would reach ${ leak.slot }, which the draft styles otherwise` } );
			continue;
		}
		byNode.has( hit.rec.index ) || byNode.set( hit.rec.index, { rec: hit.rec, rows: [] } );
		byNode.get( hit.rec.index ).rows.push( { row, target: hit.target, resized } );
	}
	const refuse = ( { row, pin }, reason ) => {
		out.refused.push( { node: row.node, block: row.block, slot: row.slot ?? '', property: row.property, state: row.state ?? null, value: row.value, reason } );
		// A pin (lib/fill-inherit-pin.mjs) is no draft row: its refusal is listed, and leaves nothing unmapped.
		pin || out.unmapped.push( { ...row, reason: `${ row.reason }; residual-css: not written: ${ reason }` } );
	};
	// The parts inside a part a setting was written on inherit that write (lib/fill-inherit-pin.mjs::settingPins): their node is visited
	// even where no row of it is left unmapped, and the pins are judged beside the rows.
	const settingPinned = new Map( settingPins( { writes, nodes, flat, reads, calFor, written: out.pinned } ).map( ( x ) => [ x.rec.index, x.pins ] ) );
	settingPinned.forEach( ( pins, index ) => byNode.has( index ) || byNode.set( index, { rec: nodes.find( ( n ) => n.index === index ), rows: [] } ) );
	// A host block is visited before the blocks inside it, so a position rule written on it is there when they are checked.
	for ( const { rec, rows: found } of [ ...byNode.values() ].sort( ( a, b ) => a.rec.index - b.rec.index ) ) {
		const node = flat[ rec.index ];
		const ratio = ratioHeld( { rows: found, rec, node, cal: calFor( rec.name, rec ), db, reads } );
		const cut = ringCut( { rows: ratio.rows, rec, node, cal: calFor( rec.name, rec ), reads } );
		const rows = cut.rows;
		out.answered.push( ...ratio.answered, ...cut.answered );
		if ( ! holdsAttr( db, rec.name, 'sgsCustomCss' ) ) {
			rows.forEach( ( r ) => refuse( r, `${ rec.name } has no Custom CSS setting (sgsCustomCss, framework DB)` ) );
			continue;
		}
		const cal = calFor( rec.name, rec );
		// One home part per property and state among the parts that read one draft element.
		const kept = [];
		const twins = [];
		// A colour that follows the text colour is the colour setting's (lib/fill-colour-echo.mjs::followsTextColour), never a rule.
		const followed = ( { row, target } ) => ( row.state ? null : followsTextColour( { rec, node, target, cal, reads, prop: canonicalName( row.property ), widths: Object.keys( statedValues( row ) ).map( Number ), stated: ( slot ) => restingPaint( String( slot ), rec.name ) } ) );
		for ( const pin of ( settingPinned.get( rec.index ) || [] ).filter( ( p ) => ! followed( p ) ) ) {
			pinThroughSetting( { pin, rec, node, cal, prop: pin.row.property, ctx: { reads, db, calFor, snapshot }, out } ) || kept.push( pin );
		}
		// Whether a row of one of these targets places the element out of flow (absolute, fixed).
		const outOfFlow = ( ids ) => rows.some( ( x ) => 'position' === canonicalName( x.row.property ) && ids.includes( x.target.id ) && Object.values( statedValues( x.row ) ).some( ( v ) => /^(absolute|fixed)$/.test( String( v ).trim() ) ) );
		for ( let r of rows ) {
			const host = followed( r );
			if ( host ) {
				out.answered.push( { ...answer( r.row, Object.keys( statedValues( r.row ) ).map( Number ) ), settledDetail: `it follows the text colour of ${ host.slot || 'the root' }, which ${ host.attr } holds; no rule, so it keeps following` } );
				continue;
			}
			// Words with no element of their own are read from the element they sit in, which an outer part reads too: its box is that part's.
			const sitsIn = ! wordsCarry( canonicalName( r.row.property ) ) && wordsPart( db, rec.name, r.target.slot ) ? rec.targets.find( ( t ) => t.id !== r.target.id && nests( t.slot, r.target.slot ) && oneElement( reads, t, r.target ) ) : null;
			if ( sitsIn ) {
				out.answered.push( { ...answer( r.row, Object.keys( statedValues( r.row ) ).map( Number ) ), settledDetail: `the words sit in the element ${ sitsIn.slot || 'the root' } reads, so its box is not theirs` } );
				continue;
			}
			const inside = heldInside( { cal, rec, node, reads, r, snapshot } );
			if ( inside ) {
				out.answered.push( { ...answer( r.row, Object.keys( statedValues( r.row ) ).map( Number ) ), settledDetail: `${ inside.attr } paints it on ${ inside.slot }, which ${ inside.same ? 'reads the same draft element' : 'sits inside it and holds the same value' }` } );
				continue;
			}
			// A zero side margin of the draft's full-width shell round a width band the skeleton unwrapped: the block's own centring places the band.
			const banded = r.row.state ? null : bandCentred( { decided: rec.node?.decided, cal, target: r.target, prop: canonicalName( r.row.property ), values: statedValues( r.row ), reads } );
			if ( banded ) {
				out.answered.push( { ...answer( r.row, Object.keys( statedValues( r.row ) ).map( Number ) ), settledDetail: banded } );
				continue;
			}
			const unbound = r.row.state ? null : capUnbound( { cal, slot: r.target.slot, prop: canonicalName( r.row.property ), values: statedValues( r.row ), boxes: ( w ) => capContainer( { rec, reads, target: r.target, w } ) } );
			if ( unbound ) {
				out.answered.push( { ...answer( r.row, Object.keys( statedValues( r.row ) ).map( Number ) ), settledDetail: unbound } );
				continue;
			}
			// A border row on a repeated item (or an element in it) that the node's Separators setting draws as the draft's line: settled
			// as written there, never a second line drawn by a rule (lib/fill-item-lines.mjs).
			const drawn = r.row.state ? null : lineHeld( { node, slot: r.target.slot, draft: r.target.finder?.tpl, property: canonicalName( r.row.property ), stated: statedValues( r.row ) } );
			if ( drawn ) {
				out.answered.push( { ...answer( r.row, Object.keys( statedValues( r.row ) ).map( Number ) ), settledDetail: `${ drawn.attr } draws the draft's item line (the Separators setting), so no rule for ${ r.row.property }` } );
				continue;
			}
			// A resting row on a part another part of the block reads as the same draft element, whose setting this instance holds at the
			// draft's value (Fill wrote it on that other part): the row is settled as written there, not drawn again as a rule here.
			const alongside = heldAlongside( { cal, rec, node, reads, r, db, snapshot } );
			if ( alongside ) {
				out.answered.push( { ...answer( r.row, Object.keys( statedValues( r.row ) ).map( Number ) ), settledDetail: `${ alongside.attr } holds it on ${ alongside.slot }, which reads the same draft element at the same value` } );
				out.notes.push( `${ r.row.node } ${ rec.name } ${ r.row.property }: ${ r.target.slot || 'the root' } and ${ alongside.slot } read one draft element; ${ alongside.attr } holds it on ${ alongside.slot }, not written again on ${ r.target.slot || 'the root' }` );
				continue;
			}
			// A placement row on the node's root that the block above it reads as the same draft element and already places: held there.
			const above = heldByParent( { nodes, flat, rec, reads, r, db, snapshot, calFor } );
			if ( above ) {
				const parent = nodes.find( ( n ) => n.index === rec.parent );
				out.answered.push( { ...answer( r.row, Object.keys( statedValues( r.row ) ).map( Number ) ), settledDetail: `${ above.attr ? `${ above.attr } holds it` : 'its look draws it' } on ${ parent.name }, whose root is this element: no rule on the part inside it` } );
				out.notes.push( `${ r.row.node } ${ rec.name } ${ r.row.property }: this root and the root of ${ refOf( flat[ parent.index ] ) } ${ parent.name } read one draft element; ${ above.attr ? `${ above.attr } holds it there` : 'its look draws it there' }, not written again here` );
				continue;
			}
			// A resting paint, box or type row on a part an inner part of the block reads as the same draft element: the inner part is
			// the element that paints, and its own row for the property (written to a setting, held as its default paint, or kept
			// here) holds it. Written on the outer part too, it draws a second box round the inner one (a form field's root round its
			// input). What sizes or places the element (LAYOUT) stays with the twin rule below. An inner part that reads only the
			// properties it names (`only`: a glyph drawn as a character) holds just those.
			const holder = boxHolder( { cal, rec, node, reads, r } );
			if ( holder && holder.id !== r.target.id ) {
				const moved = holder.slot || 'the root';
				if ( rows.some( ( x ) => x.target.id === holder.id && ! x.row.state && x.row.property === r.row.property ) ) {
					out.answered.push( { ...answer( r.row, Object.keys( statedValues( r.row ) ).map( Number ) ), settledDetail: `${ moved } reads the same draft element and draws its box by a setting; its own row holds ${ r.row.property } there` } );
					continue;
				}
				out.notes.push( `${ r.row.node } ${ rec.name } ${ r.row.property }: ${ r.target.slot || 'the root' } and ${ moved } read one draft element; a setting draws its box on ${ moved }, so the row is written there` );
				r = { ...r, target: holder };
			}
			// The stacking order of a root placed out of flow goes with its position, on the root.
			const stacked = 'z-index' === canonicalName( r.row.property ) && 0 === depth( r.target.slot ) && outOfFlow( [ r.target.id, ...rec.targets.filter( ( t ) => oneElement( reads, t, r.target ) ).map( ( t ) => t.id ) ] );
			const inner = ! holder && ! stacked && ! r.row.state && ! LAYOUT.test( canonicalName( r.row.property ) ) ? rec.targets.find( ( t ) => t.id !== r.target.id && nests( r.target.slot, t.slot ) && ( ! t.only?.length || t.only.includes( r.row.property ) ) && ( wordsCarry( canonicalName( r.row.property ) ) || ! wordsPart( db, rec.name, t.slot ) ) && oneElement( reads, t, r.target ) ) : null;
			if ( inner ) {
				out.answered.push( { ...answer( r.row, Object.keys( statedValues( r.row ) ).map( Number ) ), settledDetail: `${ inner.slot } reads the same draft element and paints it; its own row holds ${ r.row.property } there` } );
				out.notes.push( `${ r.row.node } ${ rec.name } ${ r.row.property }: ${ r.target.slot || 'the root' } and ${ inner.slot } read one draft element; held on ${ inner.slot }, the inner of the two, not written on ${ r.target.slot || 'the root' }` );
				continue;
			}
			const twin = kept.find( ( k ) => k.row.property === r.row.property && ( k.row.state ?? null ) === ( r.row.state ?? null ) && k.target.id !== r.target.id && oneElement( reads, k.target, r.target ) );
			if ( ! twin ) {
				kept.push( r );
				continue;
			}
			const rank = ( x ) => [ depth( x.target.slot ), paintedOn( cal, db, rec.name, x.target.slot ) ];
			const [ a, b ] = [ rank( r ), rank( twin ) ];
			// Where the element is placed out of flow (absolute, fixed), its position and offsets move the whole block: the root's, never
			// an inner part's, which would move inside a box still taking its place in the flow.
			const placed = PLACING.test( canonicalName( r.row.property ) ) && ( 0 === a[ 0 ] || 0 === b[ 0 ] ) && outOfFlow( [ r.target.id, twin.target.id ] );
			const first = placed ? 0 === a[ 0 ] : a[ 0 ] > b[ 0 ] || ( a[ 0 ] === b[ 0 ] && a[ 1 ] > b[ 1 ] );
			const [ win, lose ] = first ? [ r, twin ] : [ twin, r ];
			kept[ kept.indexOf( twin ) ] = win;
			twins.push( { ...lose, sameAs: win } );
			out.notes.push( `${ lose.row.node } ${ rec.name } ${ lose.row.property }: ${ lose.target.slot || 'the root' } and ${ win.target.slot || 'the root' } read one draft element; written once, on ${ win.target.slot || 'the root' }, the inner of the two` );
		}
		// Out-of-flow positions are refused, and with them what only places a positioned element on that part, unless the element is
		// the block's root, absolute at every width it states, and its containing block is the positioned block above it
		// (lib/fill-placement-host.mjs::placementHost). `unplaced` maps each refused part and state to the reason.
		const unplaced = new Map( [ ...( adrift.get( rec.index ) ?? [] ) ].filter( ( [ where ] ) => ! kept.some( ( x ) => 'position' === canonicalName( x.row.property ) && `${ x.target.slot }|${ x.row.state ?? '' }` === where ) ) );
		for ( const r of kept.filter( ( x ) => 'position' === canonicalName( x.row.property ) ) ) {
			const stated = statedValues( r.row );
			if ( ! Object.values( stated ).some( ( v ) => OUT_OF_FLOW.test( String( v ).trim() ) ) ) {
				// A fixed element is placed against the screen by its position and the offsets the draft declares on it together: a
				// declared offset no row of this pass writes on the part is held elsewhere (a drawer's `inset: 0` is the panel's anchor), so
				// the bare position would pin the part at its place in the flow, shrunk to its content. Widths whose declared values were
				// not read stay as they were: the offsets are unknown there.
				if ( Object.values( stated ).some( ( v ) => 'fixed' === String( v ).trim() ) ) {
					const seen = Object.keys( stated ).map( Number ).filter( ( w ) => reads.declared?.[ w ]?.[ r.target.id ] );
					const loose = seen.length ? offsetsNotWritten( { target: r.target, kept, reads, widths: seen, also: rec.targets.filter( ( t ) => t.id !== r.target.id && oneElement( reads, t, r.target ) ) } ) : [];
					loose.length && unplaced.set( `${ r.target.slot }|${ r.row.state ?? '' }`, `its ${ loose.join( ', ' ) } ${ 1 === loose.length ? 'is' : 'are' } declared and not written by this rule, so the fixed position alone would pin it where it sits in the flow, not against the screen as the draft does` );
				}
				continue;
			}
			const rooted = '' === ( r.target.slot ?? '' ) && ! r.row.state && Object.values( stated ).every( ( v ) => 'absolute' === String( v ).trim() );
			const host = rooted ? placementHost( { rec, nodes, flat, reads, calFor, widths: Object.keys( stated ).map( Number ) } ) : { why: 'an out-of-flow element is placed against an ancestor the clone does not share' };
			// The element is placed by its position and the offsets it declares together: a declared offset no row of this pass writes is
			// held by another setting (or by a setting that does not place the element), so a bare position would place it elsewhere.
			const loose = host.host ? offsetsNotWritten( { target: r.target, kept, reads, widths: Object.keys( stated ).map( Number ) } ) : [];
			if ( host.host && loose.length ) {
				unplaced.set( `${ r.target.slot }|${ r.row.state ?? '' }`, `its ${ loose.join( ', ' ) } ${ 1 === loose.length ? 'is' : 'are' } declared and not written by this rule, so the position alone would place it elsewhere than the draft does` );
				continue;
			}
			if ( host.host ) {
				out.notes.push( `${ refOf( node ) } ${ rec.name }: position absolute is placed against ${ refOf( flat[ host.host.index ] ) } ${ host.host.name }, positioned in the draft and in the clone` );
				continue;
			}
			unplaced.set( `${ r.target.slot }|${ r.row.state ?? '' }`, host.why );
		}
		const decls = [];
		for ( const r of kept ) {
			const { row, target, resized } = r;
			const prop = canonicalName( row.property );
			const state = row.state ?? null;
			const pseudo = state ? STATE_PSEUDO[ state ] : '';
			const where = `${ target.slot }|${ state ?? '' }`;
			// A setting of the block for the property that this instance already holds with a value doing what the draft's
			// does (Fill wrote it, on whichever part calibration placed it) holds the row; a rule would repeat or fight it.
			const heldBy = ALIGN.test( prop ) ? candidates( db, rec.name, prop, state ).find( ( c ) => {
				const v = node.attributes?.[ c.attr_name ];
				const drawnSnap = widestFirst( reads ).map( ( x ) => reads.widths[ x ]?.[ target.id ] ).find( Boolean );
				const ctx = { display: String( drawnSnap?.layoutDisplay || drawnSnap?.styles?.display || '' ) };
				return 'string' === typeof v && '' !== v && Object.values( statedValues( row ) ).every( ( x ) => effectOf( prop, x, ctx ) === effectOf( prop, v, ctx ) );
			} ) : null;
			if ( heldBy ) {
				refuse( r, `${ heldBy.attr_name } already holds ${ node.attributes[ heldBy.attr_name ] } on this instance, which does what the draft's ${ row.value } does` );
				continue;
			}
			const owner = ownedBySetting( db, rec.name, prop, node.attributes );
			if ( owner ) {
				refuse( r, `${ owner } is set on this instance and draws ${ prop }; a rule would cancel it` );
				continue;
			}
			if ( ! state && autoMarginPlaced( { cal, slot: target.slot, prop, values: statedValues( row ) } ) ) {
				refuse( r, `the block places ${ target.slot || 'the root' } with an auto ${ prop }, which a rule's ${ row.value } would cancel` );
				out.notes.push( `${ row.node } ${ rec.name } ${ row.property } ${ row.value }: not written, the block's own auto ${ prop } places ${ target.slot || 'the root' } (divergence from the draft's own declaration)` );
				continue;
			}
			const layer = state ? null : layerPlaced( { cal, slot: target.slot, prop, values: statedValues( row ), declared: ( w ) => reads.declared?.[ w ]?.[ target.id ] } );
			if ( layer ) {
				refuse( r, layer );
				out.notes.push( `${ row.node } ${ rec.name } ${ row.property } ${ row.value }: not written on ${ target.slot }, ${ layer } (divergence from the draft's own declaration)` );
				continue;
			}
			// The paint of a draft outline over a glyph the block already draws as its own mark (the registry's brand glyph, a written custom
			// mark): another drawing's paint, never written onto this one (lib/fill-icon.mjs::otherDrawingPaint).
			const otherDrawing = state ? null : otherDrawingPaint( { attributes: node.attributes, slot: target.slot, prop, siblings: kept.filter( ( k ) => k.target.id === target.id && ! k.row.state ).map( ( k ) => ( { property: canonicalName( k.row.property ), values: Object.values( statedValues( k.row ) ) } ) ) } );
			if ( otherDrawing ) {
				refuse( r, `${ prop }: ${ otherDrawing }; a rule would paint it twice or over it` );
				out.notes.push( `${ row.node } ${ rec.name } ${ row.property } ${ row.value }: not written, ${ otherDrawing }` );
				continue;
			}
			// A setting this node holds that paints the property on this very element by other means than its own property (a button's
			// iconBackground draws the icon circle's radius, a card's showShadow false draws no shadow, a gradient border is a masked ring
			// that any overflow but visible clips): the block draws it, and the rule would paint it twice or undo it. What the draft's
			// own clipping did is not reproduced, and the note records it.
			const heldPaint = paintedByHeld( { block: rec.name, attributes: node.attributes, cal, slot: target.slot, prop, state, stated: Object.values( statedValues( row ) ), none: ( v ) => 'box-shadow' === prop && zeroShadow( v ) } );
			if ( heldPaint ) {
				refuse( r, `${ heldPaint.attr }: ${ heldPaint.why }; a rule would paint it twice or undo it` );
				out.notes.push( `${ row.node } ${ rec.name } ${ row.property } ${ row.value }: not written, ${ heldPaint.why } (divergence from the draft's own declaration)` );
				continue;
			}
			if ( /^border(-(top|right|bottom|left))?-style$/.test( prop ) && Object.values( statedValues( row ) ).some( ( v ) => 'none' !== String( v ).trim() ) && widthless( { cal, node, kept, target, prop } ) ) {
				refuse( r, `${ target.slot || 'the root' } has no border width, so a border style alone would draw the browser's 3px border` );
				continue;
			}
			// The draft's side padding sits inside its element's border box. A size this instance holds on a part that is the root's
			// box at rest (a disc the block draws as a shape inside its root) is that whole border box, so the root's padding added
			// on top would grow the root past the draft's size.
			const sized = SIDE_AXIS[ prop ] && '' === target.slot && ! state ? sizedPart( { db, cal, rec, node, axis: SIDE_AXIS[ prop ] } ) : null;
			if ( sized ) {
				refuse( r, `${ prop }: ${ sized.attr } holds the draft's whole ${ 'w' === SIDE_AXIS[ prop ] ? 'width' : 'height' } on ${ sized.slot }, the root's box, so the root's own padding is already inside it` );
				continue;
			}
			if ( opened && opensOrCloses( { cal, slot: target.slot, prop, state, root: '' === target.slot && 1 === tops.length && tops[ 0 ].index === rec.index } ) ) {
				refuse( r, `${ prop }: the draft was read with this surface open, and the block decides whether it shows; a resting rule would keep it showing when closed` );
				continue;
			}
			const boxed = textareaBox( { prop, state, values: Object.values( statedValues( row ) ), reads, target, slot: target.slot } );
			if ( 'display' === prop && ! boxed ) {
				refuse( r, 'display: the block\'s own markup decides how its element is laid out; a different display would fight it' );
				continue;
			}
			if ( 'position' === prop && unplaced.has( where ) ) {
				refuse( r, `position ${ row.value }: ${ unplaced.get( where ) }` );
				continue;
			}
			if ( PLACED_BY_POSITION.test( prop ) && unplaced.has( where ) ) {
				refuse( r, `${ prop } places an element whose out-of-flow position is not written` );
				continue;
			}
			// A part path naming one copy of a repeated element (`:nth-of-type`) would style that copy alone, while the draft's
			// copies share the look; the copies' shared look is the loop's to write, not one instance's.
			// lib/fill-loop-copy.mjs::copyClassSlot gives the part's class where the copies are one `sc-for` loop body the draft draws
			// alike at each width and the block draws the part at every copy; any other copy keeps the refusal.
			// A rule on the current item's hover names the part's class: `[aria-current]` picks the current copy among them.
			const loopSlot = /:nth-of-type\(/.test( target.slot ) ? ( 'current+hover' === state ? LOOSE( target.slot ) : copyClassSlot( { slot: target.slot, target, prop, state, rec, cal, db, facts, rootComponent, paint: 'part' } ) ) : target.slot;
			// A fixed set of parts (the burger's three bars) is no loop: the draft styles each copy on its own element, so every copy that
			// has a row (a copy at the block's default has none) is written, copies sharing a value included (bars of 24, 16 and 24px
			// write 24 on the first and third and 16 on the second); copies that all share one value take one rule on the class. Only a body of a `sc-for` loop (the draft's facts), whatever its
			// copies' values, and a state's value (the copies' states are not read apart) keep the one-copy refusal.
			const loopBody = !! ( facts && target.finder && loopKeyOf( facts, tplKey( target.finder, rootComponent ) ) );
			// Copies the draft draws alike take one rule on the part's class: a position counts the site look's sample rows, not the site's.
			const drawnAt = WIDTHS.filter( ( w ) => reads.widths?.[ w ]?.[ target.id ] && ! reads.widths[ w ][ target.id ].missing );
			const control = controlPartSlot( { block: rec.name, target, reads, prop } );
			// A box the run sizes with a setting is sized on every copy the block draws, so where one copy of the part inside it is read,
			// that copy's size is written on every copy.
			const sizedOnEvery = resized && 1 === rec.targets.filter( ( t ) => LOOSE( t.slot ) === LOOSE( target.slot ) ).length;
			const copySlot = control ?? ( sizedOnEvery ? LOOSE( loopSlot ) : loopBody || state ? loopSlot : alikeSlot( { slot: loopSlot, prop, targets: rec.targets, reads, widths: drawnAt } ) );
			const cssSlot = state ? copySlot : wrapperMarginSlot( { cal, slot: copySlot, prop, targets: rec.targets } );
			const staticSet = /:nth-of-type\(/.test( cssSlot ) && ! loopBody && ! state && rec.targets.some( ( t ) => t.id !== target.id && LOOSE( t.slot ) === LOOSE( target.slot ) && t.slot !== target.slot );
			if ( /:nth-of-type\(/.test( cssSlot ) && ! staticSet ) {
				refuse( r, `${ target.slot } names one copy of a repeated part; a rule there would style that copy alone` );
				continue;
			}
			// Said by the write itself: a row refused below, or dropped with a refused copy, writes no rule.
			const everyCopy = ! control && copySlot !== target.slot ? `${ row.node } ${ rec.name } ${ row.property }: ${ target.slot } is one copy of ${ sizedOnEvery ? 'a part inside a box this run sizes on every copy' : 'a part the draft draws alike in every copy' }; written as a rule on every copy (${ copySlot })` : undefined;
			const unprinted = partNotPrinted( { block: rec.name, attributes: node.attributes, slot: cssSlot, db } );
			if ( unprinted ) {
				refuse( r, unprinted );
				continue;
			}
			if ( undefined === pseudo ) {
				refuse( r, `the state ${ state } has no CSS pseudo-class` );
				continue;
			}
			// The widths the draft element is read at; a state row carries its own value.
			const read = WIDTHS.filter( ( w ) => state || ( reads.widths?.[ w ]?.[ target.id ] && ! reads.widths[ w ][ target.id ].missing ) );
			const all = rowValues( row, reads, target );
			const widths = read.filter( ( w ) => undefined !== all[ w ] );
			if ( ! widths.length ) {
				refuse( r, 'the draft element is not read at any width' );
				continue;
			}
			// A layout property is stated at every width the element is drawn at: a width where it is display none states nothing.
			const drawn = read.filter( ( w ) => state || 'none' !== reads.widths?.[ w ]?.[ target.id ]?.styles?.display );
			if ( LAYOUT.test( prop ) && ! drawn.every( ( w ) => widths.includes( w ) ) ) {
				refuse( r, `${ prop } is a layout property and the draft states it only at ${ widths.join( ', ' ) }` );
				continue;
			}
			// A flex-item value read under another parent than the block above's is not written (strayItemParent).
			const stray = FLEX_ITEM.test( prop ) ? strayItemParent( { nodes, rec, reads, target, widths } ) : null;
			if ( stray ) {
				refuse( r, `${ prop }: ${ stray }` );
				continue;
			}
			const crowd = state ? null : crowdedRow( { rec, reads, target, prop, widths } );
			if ( crowd ) {
				refuse( r, `${ prop }: ${ crowd }` );
				continue;
			}
			// An inherited property written on a block passes to the blocks inside it: written only where each child block's
			// own draft element renders the same value at every width (a child read without it proves nothing).
			// A rule on a part beside the blocks inside (a disclosure's header) reaches none of them (lib/fill-parent-preset.mjs::reachesChildren).
			if ( isInherited( prop ) && ( '' === target.slot || reachesChildren( { cal, block: rec.name, slots: [ cssSlot ] } ) ) ) {
				const leaks = ( rec.children || [] ).flatMap( ( i ) => {
					const kid = nodes.find( ( n ) => n.index === i );
					const t = kid?.targets.find( ( x ) => '' === ( x.slot ?? '' ) );
					return t ? widths.filter( ( w ) => {
						const at = reads.widths?.[ w ]?.[ t.id ];
						return at && ! at.missing && String( at.styles?.[ prop ] ?? '(unread)' ) !== String( all[ w ] );
					} ).map( ( w ) => `${ kid.name } renders ${ reads.widths[ w ][ t.id ].styles?.[ prop ] ?? '(unread)' } at ${ w }` ) : [];
				} );
				// Where every element inside the draft's box shows the box's value, nothing is passed on that the draft does not show.
				// The pointer's shape is written on a box only there, since a hand over words that cannot be pressed misleads.
				const inside = '' === target.slot && widths.every( ( w ) => reads.widths?.[ w ]?.[ target.id ]?.sameInside?.includes( prop ) );
				if ( ! inside && ( leaks.length || ( 'cursor' === prop && '' === target.slot ) ) ) {
					refuse( r, `${ prop } is inherited and would pass to the blocks inside this one, whose draft elements differ (${ leaks.slice( 0, 3 ).join( '; ' ) || 'an element inside shows another value' })` );
					continue;
				}
			}
			// A property that lays out the element's children acts only where the block's part lays them out as the draft's
			// element does: the same display (and flex direction) at every width, by calibration's default paint. An `inline-flex`
			// or `inline-grid` box lays its children out as a `flex` or `grid` one does. `align-items` needs only the same axis on
			// both boxes, each a flex or grid one.
			if ( CONTAINER.test( prop ) ) {
				const differs = widths.map( ( w ) => {
					const at = reads.widths?.[ w ]?.[ target.id ] || {};
					const draft = { ...( at.styles || {} ), ...( at.layoutDisplay ? { display: at.layoutDisplay } : {} ) };
					const keys = [ 'display', ...( /flex/.test( draft.display ?? '' ) && 'flex-direction' !== prop ? [ 'flex-direction' ] : [] ) ];
					// A row gap of nothing from a draft block onto the block's column closes the column's own gap.
					const closes = 'row-gap' === prop && 'block' === draft.display && zeroGapOnClone( { prop, value: all[ w ], children: at.layoutChildren, cal, slot: target.slot, width: w } );
					const off = closes ? [] : keys.filter( ( k ) => undefined === draft[ k ] || innerDisplay( paintAt( cal, target.slot, k, w )?.value ?? '(unmeasured)' ) !== innerDisplay( draft[ k ] ) );
					const alike = 'align-items' === prop && sameAlignAxis( draft, ( k ) => paintAt( cal, target.slot, k, w )?.value );
					return off.length && ! alike ? `${ off.map( ( k ) => `${ k } ${ paintAt( cal, target.slot, k, w )?.value ?? '(unmeasured)' } against the draft's ${ draft[ k ] ?? '(unread)' }` ).join( ', ' ) } at ${ w }` : null;
				} ).filter( Boolean );
				if ( differs.length ) {
					refuse( r, `${ prop } lays out children, and the block's part lays them out differently from the draft's element (${ differs.join( '; ' ) })` );
					continue;
				}
			}
			// A background image the draft sizes (a gradient underline: 0% wide, or a 1px strip at the bottom edge) is not the whole of
			// its background: a rule holding only the image fills the box, and the size, position and repeat are not carried. A size not
			// read is undefined, which `find` returns as no match.
			if ( 'background-image' === prop ) {
				const sized = widths.map( ( w ) => reads.widths?.[ w ]?.[ target.id ]?.styles?.[ 'background-size' ] ).find( ( v ) => ! FILLS_BOX.test( String( v ).trim() ) );
				if ( undefined !== sized ) {
					refuse( r, `the draft sizes this background (background-size ${ sized }), and a rule holding only the image would fill the whole box; the size, position and repeat are not carried` );
					continue;
				}
			}
			const values = Object.fromEntries( widths.map( ( w ) => [ w, String( all[ w ] ).trim() ] ) );
			// A centring shift is written as declared: the computed matrix holds the box's px size at one width only.
			const shift = ( w ) => reads.declared?.[ w ]?.[ target.id ]?.transform;
			if ( 'transform' === prop && ! state && widths.every( ( w ) => centringShift( shift( w ) ) ) ) {
				widths.forEach( ( w ) => ( values[ w ] = String( shift( w ) ).trim() ) );
			}
			// A full-bleed element's viewport width is held by its margin setting's end side (lib/fill-bleed.mjs).
			const bled = '' === target.slot ? bleedMargin( { prop, state, values, margin: node.attributes?.margin, paintWidth: ( w ) => paintAt( cal, target.slot, 'width', w )?.value, rects: Object.fromEntries( widths.map( ( w ) => [ w, reads.widths?.[ w ]?.[ target.id ]?.rect ] ) ) } ) : null;
			if ( bled ) {
				const { before, after } = setAttr( node, bled );
				out.writes.push( { node: row.node, index: rec.index, block: rec.name, slot: '', prop: 'margin-right', covers: prop, attr: bled.attr, before, after, widths: [ ...widths ], how: 'bleed-margin' } );
				out.answered.push( { ...answer( row, widths ), settledDetail: `the draft's ${ Object.values( values )[ 0 ] } beside a viewport start margin is held by margin's end side (${ after.desktop.right }): the block leaves the element's width to its margins` } );
				out.notes.push( `${ row.node } ${ rec.name } width ${ Object.values( values )[ 0 ] }: full bleed, held by margin left and right, no Custom CSS rule` );
				continue;
			}
			if ( ! safeCss( prop, cssSlot, Object.values( values ) ) ) {
				refuse( r, 'the value or the element path is not safe CSS' );
				continue;
			}
			const series = reads.sweep?.[ target.id ]?.[ prop ];
			// A row of one mode's widths (`modeWidths`) holds its rule over those widths' ranges only: the ranges are cut among every
			// read width, and the other mode's are left out.
			// A width the row does not state (another pass settled it: not painted there, held by a setting, the other mode's) keeps
			// the draft's read value only to place the cut between ranges; no rule is written over it (lib/fill-row-widths.mjs).
			const own = new Set( Object.keys( statedValues( row ) ).map( Number ) );
			const stated = widths.filter( ( w ) => own.has( w ) );
			if ( ! stated.length ) {
				refuse( r, `the row states ${ [ ...own ].join( ', ' ) || 'no width' }, and the draft element is read at ${ read.join( ', ' ) || 'none' }` );
				continue;
			}
			// One owner: a setting of the node that already states this on the part keeps it (lib/setting-holds.mjs).
			const holder = state ? null : settingHolding( { db, block: rec.name, attributes: node.attributes, part: partOfPath( cssSlot ), prop, values: Object.fromEntries( stated.map( ( w ) => [ w, values[ w ] ] ) ), snapshot } );
			if ( holder ) {
				r.pin || out.answered.push( { ...answer( row, stated ), settledDetail: `${ holder } holds it on ${ cssSlot || 'the root' }; no rule, so the setting is its one owner` } );
				continue;
			}
			// A part the draft does not draw at a width where the block's own element is drawn (a pinned timeline's header row, absent where the
			// draft draws its swipe strip) is not styled there: the rule holds over the widths the part is drawn at, as a row of one mode's widths does.
			const rootAt = rec.targets.find( ( t ) => '' === ( t.slot ?? '' ) );
			const absent = ! rootAt ? [] : WIDTHS.filter( ( w ) => ! read.includes( w ) && reads.widths?.[ w ]?.[ rootAt.id ] && ! reads.widths[ w ][ rootAt.id ].missing );
			// The ranges are cut among every width the element is read at, so a look read at some of them (a property the draft
			// states at one width, its normal value blank at the others) is written over those widths' ranges alone.
			const cut = absent.length ? WIDTHS : read;
			const written = Object.fromEntries( widths.filter( ( w ) => Array.isArray( row.modeWidths ) || own.has( w ) ).map( ( w ) => [ w, values[ w ] ] ) );
			const spans = widthSpans( { widths: cut, values: written, series } );
			for ( const s of spans.snaps ) {
				const e = snapEntry( { scope, ref: row.node, snap: s, entries: [ ...entries, ...out.ledger ], date } );
				e && out.ledger.push( e );
			}
			const refs = [];
			const ranges = spans.ranges.map( ( s ) => {
				const t = tokenised( prop, s.value, snapshot, WIDTHS.filter( ( w ) => w >= s.range[ 0 ] && w <= s.range[ 1 ] ) );
				refs.push( ...t.refs );
				return { range: s.range, value: t.value };
			} );
			// A resting rule beside a state setting of this node for the property applies only outside that state, so the setting's own
			// state rule is never outranked by the rule's doubled scope (Spec 48 FR-48-109: a rule never fights a setting).
			const guard = state ? '' : guardOf( heldStatesFor( { db, block: rec.name, attributes: node.attributes, cal, slot: control ?? target.slot, prop } ) );
			// A look the draft gives the part from the hover of another part of this block that holds it (a button's icon) fires on
			// that part's hover, not the part's own.
			const driver = state ? stateDrafts( reads, target.id ).get( `${ state }||${ row.property }` )?.driver : undefined;
			const over = undefined === driver ? undefined : rec.targets.find( ( t ) => t !== target && ! t.state && idOfTpl( t.finder?.tpl ) === Number( driver ) && ( '' === t.slot || cssSlot.startsWith( `${ t.slot } ` ) ) )?.slot;
			// A part holding more than the draft element shares no space out (it would spread the extra parts too): the draft's
			// last box keeps its distance by taking the free space before it.
			const shares = ! state && SPREAD.test( prop ) ? ranges.filter( ( s ) => SPREADS.test( s.value ) ) : [];
			const spread = shares.length ? crowdedPart( { rec, reads, target, widths } ) : null;
			if ( spread ) {
				const why = `the block's part holds ${ spread.parts } content parts and the draft element ${ spread.boxes } boxes of them`;
				const others = ranges.filter( ( s ) => ! SPREADS.test( s.value ) );
				if ( spread.last ) {
					const slot = `${ cssSlot } > ${ LOOSE( spread.last.child ) }`;
					decls.push( { r: { row: { ...row, property: spread.last.side }, target, pin: true }, prop: spread.last.side, state, pseudo, guard: '', over, slot, ranges: shares.map( ( s ) => ( { range: s.range, value: 'auto' } ) ), widths: stated, refs: [], everyCopy } );
					out.answered.push( { ...answer( row, stated ), settledDetail: `${ why }; the draft's last box takes the free space (${ spread.last.side } auto on ${ slot })` } );
				} else {
					refuse( r, `${ prop }: ${ why }, so sharing the free space out would spread them apart` );
				}
				others.length && spread.last && decls.push( { r, prop, state, pseudo, guard, over, slot: cssSlot, ranges: others, widths: stated, refs, everyCopy } );
				continue;
			}
			decls.push( { r, prop, state, pseudo, guard, over, slot: boxed ?? cssSlot, ranges, widths: Array.isArray( row.modeWidths ) ? widths : stated, refs, everyCopy } );
			// A block's own layout can set the children's alignment, which outranks the row's: an alignment word no setting holds is
			// written on the direct children too.
			const child = ! r.pin && ! state && ! cssSlot.includes( '::' ) && unlistedAlignment( row, Object.values( statedValues( row ) ) ) ? CHILD_ALIGN[ prop ] : undefined;
			child && decls.push( { of: prop, r: { row: { ...row, property: child }, target, pin: true }, prop: child, state, pseudo, guard, over, slot: `${ cssSlot } > *`.trim(), ranges, widths: stated, refs } );
			// A margin of the block's own between two children the gap spaces goes with the gap (lib/fill-own-part-looks.mjs).
			for ( const m of state ? [] : ownMarginsInGap( { prop, slot: cssSlot, cal, widths: stated, targets: rec.targets, reads } ) ) {
				decls.push( { r: { row: { ...row, property: m.prop }, target, pin: true }, prop: m.prop, state, pseudo, guard, over, slot: m.slot, ranges: ranges.map( ( s ) => ( { range: s.range, value: '0px' } ) ), widths: stated, refs: [], goesWith: prop } );
			}
			// The words inside this part inherit it: each keeps the draft's value through a rule of its own (lib/fill-inherit-pin.mjs).
			// A pin whose part has a setting for the property is that setting, written by the main resolver; a Custom CSS rule only where none holds it.
			for ( const pin of state || r.pin ? [] : inheritPins( { rec, node, reads, target, cal, prop, widths: stated, values, row, written: out.pinned } ) ) {
				pinThroughSetting( { pin, rec, node, cal, prop, ctx: { reads, db, calFor, snapshot }, out } ) || kept.push( pin );
			}
		}
		// A rule written on a repeated part's class paints every copy, so a property that lays out children, once refused on any copy,
		// is written on none; what is written only with it (`goesWith`: the margins a gap takes off) goes too, under its one refusal.
		const copyKey = ( slot, prop, state ) => JSON.stringify( [ LOOSE( slot ), prop, state ?? null ] );
		const refusedCopies = new Set( out.refused.filter( ( x ) => x.node === refOf( node ) && /:nth-of-type\(/.test( x.slot ) ).map( ( x ) => copyKey( x.slot, canonicalName( x.property ), x.state ) ) );
		decls.splice( 0, decls.length, ...decls.filter( ( d ) => {
			// The children's alignment goes with the row's (`of`): it is one rule, listed once.
			const lays = d.goesWith ?? d.of ?? d.prop;
			const held = CONTAINER.test( lays ) && /:nth-of-type\(/.test( d.r.target.slot ) && ! /:nth-of-type\(/.test( d.slot ) && refusedCopies.has( copyKey( d.r.target.slot, lays, d.state ) );
			held && ! d.goesWith && ! d.of && refuse( d.r, `${ d.prop } lays out children, another copy of this repeated part was refused it, and a rule on the part's class would paint that copy too` );
			return ! held;
		} ) );
		// One rule per part, state and width range.
		const groups = new Map();
		for ( const d of decls ) {
			for ( const s of d.ranges ) {
				const k = JSON.stringify( [ d.slot, d.pseudo, d.guard, d.over ?? null, s.range ] );
				groups.has( k ) || groups.set( k, { slot: d.slot, pseudo: d.pseudo, guard: d.guard, over: d.over, state: d.state, range: s.range, decls: [] } );
				const list = groups.get( k ).decls;
				// One declaration per property in a rule: two rows for one property (twins the box test did not join) keep the first.
				list.some( ( x ) => x.prop === d.prop ) || list.push( { prop: d.prop, value: s.value, d } );
			}
		}
		// Rules at every width first, then the @media rules from the narrowest range up; resting before a state.
		const order = ( g ) => ( 0 === g.range[ 0 ] && Infinity === g.range[ 1 ] ? -1 : g.range[ 0 ] );
		const rules = [ ...groups.values() ].sort( ( a, b ) => order( a ) - order( b ) || a.slot.localeCompare( b.slot ) || ( a.pseudo || '' ).localeCompare( b.pseudo || '' ) || ( a.guard || '' ).localeCompare( b.guard || '' ) ).map( ( g ) => {
			const at = undefined === g.over ? scopedSelector( g.slot, `${ g.guard || '' }${ g.pseudo || '' }`, { block: rec.name, cal } ) : `&${ g.over ? ` ${ g.over }` : '' }${ g.pseudo || '' }${ g.slot.slice( g.over.length ).replace( /^(?=[^ ])/, ' ' ) }${ g.guard || '' }`;
			const body = `${ onRootClass( at, rec.name ) } { ${ g.decls.map( ( x ) => `${ x.prop }: ${ x.value };` ).join( ' ' ) } }`;
			return { ...g, css: 0 === g.range[ 0 ] && Infinity === g.range[ 1 ] ? body : mediaRule( g.range, body ) };
		} );
		if ( ! rules.length ) {
			twins.forEach( ( t ) => out.unmapped.push( t.row ) );
			continue;
		}
		const css = rules.map( ( g ) => g.css ).join( ' ' );
		const bytes = Buffer.byteLength( css );
		if ( out.bytes + bytes > cap ) {
			decls.forEach( ( d ) => refuse( d.r, `the page's residual Custom CSS would pass its cap of ${ cap } bytes` ) );
			twins.forEach( ( t ) => out.unmapped.push( t.row ) );
			continue;
		}
		const props = [ ...new Set( decls.map( ( d ) => d.prop ) ) ];
		const label = `Residual (no setting holds it): ${ props.join( ', ' ) }`;
		for ( const x of scopedCssPuts( node, { css, index: rec.index, why: 'residual', label } ) ) {
			const { before, after } = setAttr( node, { attr: x.attr, value: x.value } );
			out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: `(residual css) ${ x.prop }`, covers: props.join( ', ' ), attr: x.attr, before, after, widths: [ ...new Set( decls.flatMap( ( d ) => d.widths ) ) ].sort( ( a, b ) => a - b ), how: PASS } );
		}
		out.bytes += bytes;
		out.notes.push( ...new Set( decls.map( ( d ) => d.everyCopy ).filter( Boolean ) ) );
		const why = 'all five equivalence layers failed and no setting of the block paints it on this part';
		for ( const g of rules ) {
			const pinned = g.decls.filter( ( x ) => x.d.r.pin ).map( ( x ) => x.prop );
			const own = g.decls.filter( ( x ) => ! x.d.r.pin );
			out.rules.push( { node: refOf( node ), block: rec.name, part: g.slot, state: g.state, range: rangeText( g.range ), pinned, declarations: g.decls.map( ( x ) => `${ x.prop }: ${ x.value }` ), css: g.css, bytes: Buffer.byteLength( g.css ), reason: why, tokens: [ ...new Set( g.decls.flatMap( ( x ) => x.d.refs ) ) ] } );
			own.length && out.gaps.push( { node: refOf( node ), block: rec.name, slot: g.slot, properties: own.map( ( x ) => x.prop ), range: g.range, css: g.css, how: PASS, control: own.map( ( x ) => `a ${ x.prop }${ g.state ? ` (${ g.state })` : '' } setting on ${ g.slot || 'the root' }` ).join( '; ' ), reason: `custom-css: ${ why }` } );
		}
		for ( const d of decls.filter( ( x ) => ! x.r.pin ) ) {
			out.answered.push( { ...answer( d.r.row, d.widths ), settledDetail: `lib/fill-residual-css.mjs wrote it as Custom CSS (${ d.ranges.map( ( s ) => `${ rangeText( s.range ) } ${ s.value }` ).join( ', ' ) }): ${ why } (was: ${ d.r.row.reason })` } );
		}
		for ( const t of twins ) {
			const home = decls.find( ( d ) => d.r === t.sameAs );
			home ? out.answered.push( { ...answer( t.row, home.widths ), settledDetail: `lib/fill-residual-css.mjs wrote it as Custom CSS on ${ home.slot || 'the root' }, which reads the same draft element` } ) : out.unmapped.push( t.row );
		}
		out.notes.push( `${ refOf( node ) } ${ rec.name }: no setting holds ${ props.join( ', ' ) }; written as ${ rules.length } scoped rule${ 1 === rules.length ? '' : 's' } in Additional CSS (${ bytes } bytes)` );
	}
	// The framework's gap rows: one per distinct block, part, property and state, with its instances.
	const rows = new Map();
	for ( const g of out.rules ) {
		for ( const decl of g.declarations ) {
			const property = decl.slice( 0, decl.indexOf( ':' ) );
			if ( g.pinned?.includes( property ) ) {
				continue;
			}
			const k = JSON.stringify( [ g.block, g.part, property, g.state ?? null ] );
			rows.has( k ) || rows.set( k, { id: `residual:${ scope }:${ g.block }|${ g.part }|${ property }${ g.state ? `|${ g.state }` : '' }`, class: 'F-setting', framework: true, block: g.block, attribute: null, property, part: g.part, rowKey: g.part, state: g.state ?? null, surface: scope, instances: [], declared: [] } );
			const row = rows.get( k );
			row.instances.includes( g.node ) || row.instances.push( g.node );
			row.declared.push( `${ g.node } ${ g.range }: ${ decl.slice( decl.indexOf( ':' ) + 1 ).trim() }` );
		}
	}
	out.backlog = [ ...rows.values() ];
	out.answered = out.answered.filter( ( a, i, all ) => all.findIndex( ( b ) => JSON.stringify( [ b.node, b.slot, b.property, b.state, b.value ] ) === JSON.stringify( [ a.node, a.slot, a.property, a.state, a.value ] ) ) === i );
	out.unmapped = regroup( out.unmapped );
	return out;
}
