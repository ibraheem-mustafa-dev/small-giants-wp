// Fill resolution state (FR-47-4 steps 2 and 3): the run state built once, the baselines an element is judged against,
// the divergence ledger view and the spacing-ownership plan per node.
import { blockClass } from '../../parity/lib/divergences.mjs';
import { HOVER_PROPS } from '../../parity/lib/collect.mjs';
import { blockSchema, splitProperty, LOOSE } from './resolve.mjs';
import { keyOfSlot } from './slot-key.mjs';
import { refOf, walk } from './tree.mjs';
import { READ_WIDTHS } from './fill-read.mjs';
import { INHERITED, CARRIED, FLEX_ONLY, TIER_WIDTHS, defaultPaint, gapPaintsNothing, cloneAddsMargins } from './fill-prop.mjs';
import { candidates } from './db.mjs';
import { paintedProps } from './css-families.mjs';
import { calSameBox } from './fill-same-box.mjs';
import { contentPartHomes, filledPartHomes } from './fill-part-pairing.mjs';
import { pageBaseline } from './fill-page.mjs';
import { spacingOwnership, declaredGap } from './fill-spacing.mjs';
import { noGapSetting } from './fill-gap-margin.mjs';
import { carriedSpaces, drawnReach, gapItems, innerGap } from './fill-gap-items.mjs';
import { RUN_END_SLOT } from './fill-skeleton.mjs';
import { unstyledBaseline } from './fill-fixture.mjs';
import { match as ledgerMatch } from './ledger.mjs';
import { contextDiffs, heldPainters, measuredContext, settingPaints } from './equal-context.mjs';
import { elementContext } from './fill-held.mjs';
import { ITEM_PROPS, nodeItemPaint } from './fill-parent-item.mjs';
import { hostValue } from './fill-host-paint.mjs';
import { parentPresetPaint, parentPartPaint } from './fill-parent-preset.mjs';
import { partWritten } from './fill-part-inherit.mjs';
import { fontBasis } from './fill-font-relative.mjs';

export const GAP_PROPS = [ 'row-gap', 'column-gap' ];

// Whether a gap read can go on the one gap setting an earlier gap of the same element was written to (a grid's row and column
// gaps share `gap`). Each draft is { width: value } at the widths that gap paints (a column gap paints nothing where the grid
// has one track). They agree when they hold the same value at every width both paint; the setting then holds every width
// either reads (`draft`). verdict: `conflict` (they differ at a width both paint), `held` (the earlier one already states every
// width this one does), `write` (this one states every width the earlier one does, so writing it alone holds both) or `union`
// (each states a width the other does not: the setting is written from the union). `prior` null: nothing was written yet.
export function gapAgreement( prior, draft ) {
	if ( ! prior ) {
		return { verdict: 'write', draft: { ...draft } };
	}
	const shared = Object.keys( draft ).filter( ( w ) => undefined !== prior[ w ] );
	if ( shared.some( ( w ) => String( prior[ w ] ) !== String( draft[ w ] ) ) ) {
		return { verdict: 'conflict', draft: { ...prior } };
	}
	const union = { ...prior, ...draft };
	const verdict = shared.length === Object.keys( draft ).length ? 'held' : shared.length === Object.keys( prior ).length ? 'write' : 'union';
	return { verdict, draft: union };
}

// A grid's row gap and column gap that differ at a width, as the one `gap` setting's "<row> <column>" value: { width: value } over
// every width either axis paints (the value is one length where the two agree). prior: the draft of the axis written first (named
// priorProp), draft: this axis' (named prop). null unless one is the row gap and the other the column gap, and every width both
// paint holds a length on each.
export function pairedGap( priorProp, prior, prop, draft ) {
	if ( priorProp === prop || ! [ priorProp, prop ].includes( 'row-gap' ) || ! [ priorProp, prop ].includes( 'column-gap' ) ) {
		return null;
	}
	const [ row, column ] = 'row-gap' === prop ? [ draft, prior ] : [ prior, draft ];
	const length = /^(?:0|-?\d*\.?\d+(?:px|r?em|%|vw|vh))$/;
	const out = { ...prior, ...draft };
	for ( const w of Object.keys( row ).filter( ( x ) => undefined !== column[ x ] ) ) {
		if ( ! length.test( String( row[ w ] ) ) || ! length.test( String( column[ w ] ) ) ) {
			return null;
		}
		out[ w ] = String( row[ w ] ) === String( column[ w ] ) ? String( row[ w ] ) : `${ row[ w ] } ${ column[ w ] }`;
	}
	return out;
}
export const json = ( v ) => JSON.stringify( v );

// A draft's per-width values as one readable value: the value itself when every width agrees, else { width: value }. `of`: the
// widths the element was read at; a value holding at some of them only stays { width: value } even when its widths agree, so
// the row keeps the widths it covers (a plain value reads as every width, lib/fill-row-widths.mjs). Without `of` the draft's
// own widths are every width.
export function valueText( draft, of = null ) {
	const vals = Object.values( draft );
	const covers = ! of || of.every( ( w ) => undefined !== draft[ w ] );
	return covers && vals.every( ( v ) => v === vals[ 0 ] ) ? String( vals[ 0 ] ) : json( draft );
}

// Whether a calibrated slot path reaches an element of a block nested in this one: a step named by another block's root
// class (`.sgs-button`, `.sgs-button:nth-of-type(1)`), where the block's own parts are BEM elements (`.sgs-container__inner`).
// A setting at such a slot (a parent's `child*` setting) is read from the nested block's own element, never from the parent's.
// The block's own root class (`own`, the block's name as its class: `sgs/icon-list` is `.sgs-icon-list`) opening a calibrated path is
// the block itself, not a nested one (`.sgs-icon-list > .sgs-icon-list__item`).
export const reachesChildBlock = ( slot, own = null ) => String( slot ?? '' ).split( /\s*>\s*|\s+/ ).some( ( step, i ) => ! ( 0 === i && own && step === `.${ String( own ).replace( '/', '-' ) }` ) && /^\.sgs-[a-z0-9]+(?:-[a-z0-9]+)*(?::nth-of-type\(\d+\))?$/.test( step ) );

// The box and paint properties a block's settings paint on a part of the element's own box: the border family, radius
// corners, background, box-shadow, opacity and overflow.
const BOX_PAINT = /^(background-.+|border-.+|box-shadow|opacity|overflow(-[xy])?)$/;
// The size of the element's own box: a part calibration measured as the same box at every width holds it as well (a disc the
// draft draws as one element, which the block draws as its root around a shape).
const BOX_SIZE = /^(width|height)$/;

// Whether `part` is a paint layer of the element at `own` (its `::before` or `::after`) or a part calibration measured as the
// same box (lib/fill-same-box.mjs::calSameBox): the places a setting can paint the element's own box. A part that is a
// different box (an overlay, a glyph, an inner band with its own padding) is not the element's paint.
const ownBox = ( cal, own, part ) => part === `${ own }::before` || part === `${ own }::after` || calSameBox( cal, own, part );

// The slots other than the element's own where a setting for a property could paint it, from calibration (the slot truth,
// R-47-6), except those that paint a nested block's element. A carried property (text, gap, alignment: read on the root,
// painted on an inner element) tries every such slot. A box or paint property (BOX_PAINT) or the box's size (BOX_SIZE) tries
// those of the element's own box (ownBox) when the caller names `apart`, the slots the node's other targets read and `own`
// the slot being read: a setting painting a slot another target reads, or a slot inside that target's element, is that
// element's own business (its own reading finds the setting: the glyph's size setting, measured on the glyph and the svg the
// draft reads, is never the disc's), and a part of its own box with no element of its own in the draft (a label's `::after`
// layer, an icon's shape) is not. Any other property tries none.
export function alternateSlots( cal, prop, draft = {}, apart = null, own = '', sizers = ( apart || [] ).map( ( slot ) => ( { slot } ) ) ) {
	// A layout setting calibration discovered painting display sits on the element laying out the children. A hide
	// (display:none at any width) stays on the element's own slot: the layout element is not the one the draft hides.
	if ( 'display' === prop ) {
		// One copy of a repeated item read as the element, or an element anywhere inside one (any step of its path is
		// `:nth-of-type(n)`: a post card's link), is laid out by its container: a grid item's blockified display is never the
		// container's layout (a gallery tile's `block` is no masonry grid, a card link's `flex` is no carousel).
		if ( Object.values( draft ).some( ( v ) => 'none' === String( v ).trim() ) || /:nth-of-type\(\d+\)/.test( String( own ?? '' ) ) ) {
			return [];
		}
		// One copy of a repeated item (a step, a card: its last step is `:nth-of-type(n)`) lays out its own content, not the
		// block's children: the root's grid is never an item's display (three-column steps would read as the vertical list layout).
		return Object.values( cal?.discovered || {} ).flatMap( ( d ) => d.display?.slots || [] ).filter( ( slot ) => ! /:nth-of-type\(\d+\)$/.test( String( slot ) ) );
	}
	// An item's padding the block paints on the part inside it (fill-part-pairing.mjs::contentPartHomes) is asked of that part.
	const content = apart && own ? contentPartHomes( { cal, own, prop, targets: apart.map( ( slot ) => ( { slot } ) ) } ) : [];
	if ( content.length ) {
		return content;
	}
	// The size of an element the block draws filling a box a setting sizes (filledPartHomes) is asked of that box.
	const filled = apart && own ? filledPartHomes( { cal, own, prop, targets: sizers } ) : [];
	if ( filled.length ) {
		return filled;
	}
	const carried = CARRIED.includes( prop );
	if ( ! carried && ! ( apart && ( BOX_PAINT.test( prop ) || BOX_SIZE.test( prop ) ) ) ) {
		return [];
	}
	const names = new Set( [ prop, prop.replace( /^(row|column)-gap$/, 'gap' ), splitProperty( prop ).short ] );
	// A layout property (carried, not inherited) read on an element lays out that element's children: a slot holding the element
	// lays out other children (an accordion's list, whose rows the read element is one of), so it is no alternate, unless
	// calibration measured the two as one box (a wrapper and its content band). An inherited value set on the holder reaches it.
	const holds = ( p ) => {
		const at = LOOSE( String( p ?? '' ) );
		const self = LOOSE( String( own ?? '' ) );
		return '' === at || self.startsWith( `${ at } > ` );
	};
	const layoutHolder = ( p ) => carried && ! INHERITED.includes( prop ) && holds( p ) && ! calSameBox( cal, own, String( p ?? '' ) );
	const taken = new Set( ( apart || [] ).map( ( p ) => String( p ?? '' ) ) );
	// A slot another target reads, or one inside such a target's element: that element's own business.
	const others = [ ...taken ].filter( ( t ) => t !== String( own ?? '' ) );
	const othersRead = ( p ) => others.some( ( t ) => String( p ?? '' ) === t || String( p ?? '' ).startsWith( `${ t } > ` ) );
	return Object.values( cal?.settings || {} ).filter( ( s ) => paintedProps( s ).some( ( q ) => names.has( q ) ) && ! s.state && ( carried || ! ( s.slots || [ s.slot ] ).some( othersRead ) ) ).flatMap( ( s ) => [ ...( s.slots || [ s.slot ] ), ...( s.reaches || [] ) ] ).filter( ( p ) => ! reachesChildBlock( p, cal?.block ) && ! layoutHolder( p ) && ( carried || ( ! taken.has( String( p ?? '' ) ) && ! othersRead( p ) && ownBox( cal, own, String( p ?? '' ) ) ) ) );
}

// The slots an inherited property read on the node's root is asked of (alternateSlots), the part that holds the node's own words
// first: the words the root holds are drawn by that part, so it inherits what the root reads, where the block's other words parts
// (a card's title and subline, which only another way of drawing the block shows) do not exist on the node. A part counts when
// the node's text setting for it holds words. Any other property, or a read on another element, keeps the order.
// The parts no node words hold come after the parts that reach an element the node reads (`readSlots`, the slots below the root the
// node's targets name): a setting whose calibrated `reaches` list holds a read element paints the words the draft styles there, so a
// block that draws a list heading and item descriptions it has no words for (an icon list of links) takes the root's size on its item
// setting, which reaches the link, and never on the heading or description, which the node does not draw. Of the parts that reach, the
// outermost comes first: its value inherits down to the inner parts (the item's size reaches the text, the link and the icon).
// A part the draft draws as an element of its own is asked last, its own read decides it.
export function textPartFirst( cal, prop, slots, own, attributes = {}, readSlots = [] ) {
	if ( ! INHERITED.includes( prop ) || '' !== LOOSE( own ?? '' ) ) {
		return slots;
	}
	const text = Object.entries( cal?.text || {} ).filter( ( [ name, x ] ) => x?.path && 'string' === typeof attributes?.[ name ] && '' !== attributes[ name ].trim() ).map( ( [ , x ] ) => LOOSE( x.path ) );
	const read = readSlots.filter( ( r ) => '' !== LOOSE( r ?? '' ) ).map( LOOSE );
	const reaching = ( slot ) => read.length > 0 && Object.values( cal?.settings || {} ).some( ( c ) => ( c.slots || [ c.slot ] ).some( ( p ) => 'string' === typeof p && LOOSE( p ) === LOOSE( slot ) ) && ( c.reaches || [] ).some( ( r ) => read.includes( LOOSE( r ) ) ) );
	const depth = ( slot ) => LOOSE( slot ).split( ' > ' ).length;
	// A part the draft draws as an element of its own (a read element sits at the part's own slot) takes its value from that read, never
	// from the root's: it goes last.
	const drawn = ( s ) => read.includes( LOOSE( s ) );
	const open = slots.filter( ( s ) => ! drawn( s ) );
	const words = open.filter( ( s ) => text.includes( LOOSE( s ) ) );
	const rest = open.filter( ( s ) => ! text.includes( LOOSE( s ) ) );
	const reach = rest.filter( reaching ).map( ( s, i ) => ( { s, i } ) ).sort( ( a, b ) => depth( a.s ) - depth( b.s ) || a.i - b.i ).map( ( x ) => x.s );
	// A words part comes before the parts that reach a read element only when none of them does: a list heading the node has words for,
	// while the draft read the link rows, does not hold the root's read, the part that reaches the link does.
	return [ ...( reach.length > 0 ? [ ...reach, ...words ] : words ), ...rest.filter( ( s ) => ! reaching( s ) ), ...slots.filter( drawn ) ];
}

export const RADIUS_CORNERS = [ 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius' ];

// The four corner radii of an element as one `border-radius` draft ({ width: value }), when every corner is stated at the
// same widths with one value per width (a circle's 50%, a card's 8px): the shorthand is then the one reading the slot is
// chosen for, and one row stands for four. Null when any corner is missing or two differ at a width. The corners are read only
// where the draft's code states them, so a width with the shorthand's read alone (a square photo's `0px` on another element at
// phone widths) keeps it. drafts: { prop: { width: value } }.
export function mergedRadius( drafts ) {
	const [ first, ...rest ] = RADIUS_CORNERS.map( ( p ) => drafts[ p ] || {} );
	const widths = Object.keys( first );
	if ( ! widths.length ) {
		return null;
	}
	const same = ( d ) => Object.keys( d ).length === widths.length && widths.every( ( w ) => undefined !== d[ w ] && String( d[ w ] ).trim() === String( first[ w ] ).trim() );
	return rest.every( same ) ? { ...drafts[ 'border-radius' ], ...first } : null;
}

// The state a Fill run reads: one object built once, passed to every step.
export function makeState( o ) {
	const flat = [];
	walk( o.tree, ( n, i ) => {
		flat[ i ] = n;
	} );
	return {
		...o, flat,
		out: { writes: [], unmapped: [], notes: [], handover: [], spacing: [], fluid: [], held: [], unread: [], images: [], settled: [], readSlots: {}, echoes: [] },
		shown: new Map(), // `${index}|${prop}` -> { width: value } for the node's own element, once resolved
		gapSet: new Map(), // `${index}|${prop}` -> { width: value } the parent decided from rendered gaps
		margins: new Map(), // child index -> { width: [margin sides the parent owns] }
		carried: new Map(), // child index -> { width: px }: the bottom margin a child carries for a gap no child's own margin explains (lib/fill-spacing.mjs::carriedGaps)
		pages: o.pages ?? null, // the page map rows (a hash route is written as its page's permalink)
		notedBlocks: new Set(),
		fixtureViews: new Map(), // block -> its calibration fixture's styling preconditions (lib/fill-fixture.mjs)
		page: ( ( cache ) => ( tag ) => {
			if ( ! cache.has( tag ) ) {
				cache.set( tag, pageBaseline( o.rawSnapshot, tag ) );
			}
			return cache.get( tag );
		} )( new Map() ),
	};
}

// The element tag a node paints, for the theme's element styles: a heading's level, a block's tag, the draft element's own heading
// tag (h1 to h6) for a block that takes a level (the apply stage writes that level after Fill: lib/apply-chrome-heading.mjs, so a
// heading Fill sees with its level unset ends as the draft's tag), the block's own default level or tag (a heading with its level
// unset renders the schema's `h2`, not the level its calibration fixture was measured at), else the root tag calibration saw.
const HEADING_TAG = /^h[1-6]$/;
const tagOf = ( st, rec, cal ) => {
	const a = st.flat[ rec.index ].attributes || {};
	const schema = blockSchema( rec.name ) || {};
	if ( ! a.level && ! a.tagName && schema.level ) {
		const key = rec.targets?.find( ( t ) => '' === t.slot )?.finder?.tpl;
		const drawn = 'string' === typeof key ? String( ( st.inventoryTags ??= new Map( ( st.inventory?.elements || [] ).map( ( e ) => [ e.key, e.tag ] ) ) ).get( key ) ?? '' ).toLowerCase() : '';
		if ( HEADING_TAG.test( drawn ) ) {
			return drawn;
		}
	}
	// The root's tag is recorded per width (`elements[''][1440]._tag`), the same at every width.
	return a.level || a.tagName || schema.level?.default || schema.tagName?.default || Object.values( cal?.elements?.[ '' ] || {} ).find( ( v ) => v?._tag )?._tag?.toLowerCase();
};

// The value an ancestor's element shows for an inherited property at a width, nearest first. A line height is inherited
// as a ratio of the element's own font size, so it is carried as that ratio.
function inheritedFrom( st, rec, prop, w, ownFontPx ) {
	for ( let i = rec.parent; null !== i; i = st.nodes[ i ].parent ) {
		const v = shownAt( st, i, prop, w, ownFontPx );
		if ( undefined !== v ) {
			return v;
		}
	}
	return undefined;
}

// What node `index` shows for an inherited property at a width, as the value a node of font size ownFontPx inherits.
function shownAt( st, index, prop, w, ownFontPx ) {
	const v = st.shown.get( `${ index }|${ prop }` )?.[ w ];
	if ( 'line-height' !== prop || undefined === v || ! ownFontPx ) {
		return v;
	}
	const fs = parseFloat( st.shown.get( `${ index }|font-size` )?.[ w ] );
	return fs ? `${ Math.round( ( parseFloat( v ) / fs ) * ownFontPx * 100 ) / 100 }px` : v;
}

// The block's own paint of an inherited property at a slot, where its stylesheet sets one on that element (calibration
// records it as `_own:<prop>` beside the element's font size `_fs`). A line
// height is carried as its ratio of the font size to the element's own font size fs. Undefined where the element inherits.
export function ownPaint( cal, slot, w, prop, fs ) {
	const v = defaultPaint( cal, slot, w, `_own:${ prop }` );
	const px = parseFloat( v );
	const base = parseFloat( defaultPaint( cal, slot, w, '_fs' ) );
	return 'line-height' === prop && fs && base && ! Number.isNaN( px ) ? `${ Math.round( ( px / base ) * fs * 100 ) / 100 }px` : v;
}

// What the calibration page's surroundings give an inherited property on a part: what the nearest part above it sets (for a
// font size, shows), else for a colour the root's, read off its border colour.
function surroundingPaint( cal, slot, w, prop ) {
	const steps = String( slot ).split( /\s*>\s*/ ).filter( Boolean );
	for ( let i = steps.length - 1; i >= 0; i-- ) {
		const at = steps.slice( 0, i ).join( ' > ' );
		const v = defaultPaint( cal, at, w, `_own:${ prop }` ) ?? ( 'font-size' === prop ? defaultPaint( cal, at, w, '_fs' ) : undefined );
		if ( undefined !== v ) {
			return v;
		}
	}
	return 'color' === prop ? defaultPaint( cal, '', w, 'border-top-color' ) : undefined;
}

// What a setting the node holds off its default paints of an inherited property on a slot, where calibration read that value
// painting something else than the unset block does (`discovered`): a variant's stylesheet rule (an address's line height).
// On a part the block's stylesheet sets nothing on, a value equal to the surroundings' is inherited, not the block's paint: a
// part the unset block never draws has no other read to differ from. A line height is carried as ownPaint carries it.
export function variantPaint( { cal, schema, attributes, slot, w, prop, fs } ) {
	const at = String( 1920 === w ? 1440 : w );
	for ( const [ attr, found ] of Object.entries( cal?.discovered || {} ) ) {
		const held = attributes?.[ attr ];
		const read = 'string' === typeof held && held !== schema?.[ attr ]?.default ? found?.[ prop ]?.values?.[ held ]?.[ slot ]?.[ at ] : undefined;
		const inherited = undefined === defaultPaint( cal, slot, w, `_own:${ prop }` ) && read === surroundingPaint( cal, slot, w, prop );
		if ( undefined !== read && ! inherited && read !== defaultPaint( cal, slot, w, prop ) ) {
			const base = parseFloat( defaultPaint( cal, slot, w, '_fs' ) );
			const px = parseFloat( read );
			return 'line-height' === prop && fs && base && ! Number.isNaN( px ) ? `${ Math.round( ( px / base ) * fs * 100 ) / 100 }px` : read;
		}
	}
	return undefined;
}

// The block's own paint of an inherited property on the nearest part that holds the slot's element and sets one (a glyph inside
// an icon's shape inherits the shape's colour, not the colour the block's root shows), as { value, depth } where depth is the number
// of steps of that part's path. The root is not a part here: what the root shows is the node's shown value. Undefined where no part
// between the root and the slot sets one.
export function partOwnPaintAt( cal, slot, w, prop, fs ) {
	const steps = String( slot ?? '' ).split( /\s*>\s*/ ).filter( Boolean );
	for ( let i = steps.length - 1; i >= 1; i-- ) {
		const v = ownPaint( cal, steps.slice( 0, i ).join( ' > ' ), w, prop, fs );
		if ( undefined !== v ) {
			return { value: v, depth: i };
		}
	}
	return undefined;
}

// The value alone of partOwnPaintAt.
export const partOwnPaint = ( cal, slot, w, prop, fs ) => partOwnPaintAt( cal, slot, w, prop, fs )?.value;

// The value a flex-only property (flex-wrap, flex-direction) paints once the block's layout is flex, for an element whose
// calibrated default paint is no flex container: its computed value there is the CSS initial (a block reads `nowrap`, `row`),
// which says nothing about the flex layout a clone writes. The block's own setting for the property holds that value as its
// default (sgs/container's flexWrap `wrap`), so a draft flex row that does not wrap differs from it and is written. A tier
// object default is read at the width's tier. Undefined where the default paint is already a flex container, the block has no
// such setting, or the setting has no plain default.
const TIER_OF = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
function flexLayoutDefault( st, rec, cal, prop, slot, w ) {
	const display = defaultPaint( cal, slot, w, 'display' );
	if ( ! st.db || undefined === display || /(^|-)flex$/.test( display ) ) {
		return undefined;
	}
	const schema = blockSchema( rec.name ) || {};
	for ( const row of candidates( st.db, rec.name, prop ) ) {
		const given = schema[ row.attr_name ]?.default;
		const v = given && 'object' === typeof given ? ( given[ TIER_OF[ 1920 === w ? 1440 : w ] ] ?? given.desktop ) : given;
		if ( 'string' === typeof v && '' !== v ) {
			return v;
		}
	}
	return undefined;
}

// What the node shows at a slot with nothing written. A non-inherited property shows its calibrated default paint. An
// inherited one (R-47-5) shows the block's own paint of it where its stylesheet sets one (ownPaint), else what its parent
// shows, or at the top of the surface what the theme gives the page; a theme element style (a heading's family and
// weight) beats the parent. ownFontPx( width ): the element's own font size.
export function baselineFn( st, rec, cal, prop, ownFontPx = () => undefined ) {
	const at = baselineSourceFn( st, rec, cal, prop, ownFontPx );
	const value = ( slot, w ) => at( slot, w ).value;
	// What a block above paints on the node or on a part of it where the block's own look paints another value, or undefined: the
	// equivalence engine judges the draft against that paint, not against the block's default (lib/css-equivalence/index.mjs).
	value.placedAt = ( slot, w ) => {
		const r = at( slot, w );
		return 'parent-preset' === r.source ? r.value : undefined;
	};
	// The source of the answer at a slot and width (BASELINE_SOURCES), or null.
	value.sourceAt = ( slot, w ) => at( slot, w ).source;
	value.restoredAt = ( slot, w ) => at( slot, w ).restores;
	return value;
}

// The names a baseline's source takes: what a block above paints on the node (parent-preset), the block's own stylesheet paint, the value Fill wrote on a part above the slot (part-written, lib/fill-part-inherit.mjs), the theme's style for the element, the node's own
// element (for a part), the parent's shown value, what the host surface's menu passes to a panel mounted in it
// (lib/fill-host-paint.mjs), the painting setting's flex default, what the parent block paints on every
// child's root as a flex item (lib/fill-parent-item.mjs), the calibration fixture's unstyled
// value, the calibrated default paint, the page gutter (lib/fill-gutter.mjs::gutterBaseline's substitute), what a setting
// the node holds paints there as calibration read it (contextBaseline), and the text colour the node shows, for a property that
// follows it (contextBaseline).
export const BASELINE_SOURCES = [ 'parent-preset', 'block-own', 'part-written', 'theme', 'own-element', 'parent', 'host', 'flex-default', 'parent-item', 'fixture-unstyled', 'calibrated-default', 'page-gutter', 'held-setting', 'own-colour' ];

// The display the clone shows on each element of a node, recorded as Fill resolves `display` (it is the first property an
// element resolves, lib/fill-read.mjs::PROPS): `shownAt( width )` where the caller knows it (the draft's value where it was
// written, the baseline the draft was judged equal to, which an equivalent spelling of the draft's value may differ from),
// else the block's default paint. `${ index }|${ slot }` -> { width: value }.
export function recordDisplay( st, rec, cal, slot, draft, shownAt = null ) {
	st.cloneDisplay ??= new Map();
	st.cloneDisplay.set( `${ rec.index }|${ slot }`, Object.fromEntries( Object.keys( draft ).map( ( w ) => [ Number( w ), shownAt?.( Number( w ) ) ?? defaultPaint( cal, slot, Number( w ), 'display' ) ] ) ) );
}

// The node's own context at a slot and width as the clone shows it (lib/equal-context.mjs::contextDiffs's `node`): the
// display recorded for the element and for the element it sits in (the parent node's root, or the part above), the draft's
// position, the text colour recorded for the element (`st.shownColour`, set where the element's `color` resolves, which is ahead of
// the properties that follow it), and the settings the node holds that calibration read painting the slot otherwise than `calibrated`. Null where
// the node reads no element at the slot (an alternate slot): its context is the calibrated one.
function nodeContext( st, rec, cal, prop, slot, w, calibrated ) {
	const target = ( rec.targets || [] ).find( ( t ) => t.slot === slot );
	if ( ! target || ! st.reads ) {
		return null;
	}
	const shown = ( index, at ) => st.cloneDisplay?.get( `${ index }|${ at }` )?.[ w ];
	const steps = slot.split( /\s*>\s*/ ).filter( Boolean );
	return {
		parentDisplay: steps.length ? shown( rec.index, steps.slice( 0, -1 ).join( ' > ' ) ) : null === rec.parent ? undefined : shown( rec.parent, '' ),
		display: shown( rec.index, slot ),
		position: elementContext( st, rec, target, w ).position,
		colour: st.shownColour?.get( `${ rec.index }|${ slot }` )?.[ w ],
		held: heldPainters( cal, blockSchema( rec.name ) || {}, st.flat[ rec.index ]?.attributes, slot, prop, w, calibrated ),
	};
}

// The baseline a calibrated default gives once the node's context is weighed (mechanism A): the default itself where the node
// sits in the context calibration measured it in, or where no difference changes the property (lib/equal-context.mjs::
// contextDiffs); what a setting the node holds paints there, where calibration read it (`held-setting`); the text colour the
// clone shows on the element for a property that follows it (`own-colour`: a border the node leaves unset is its text colour,
// so a draft border of that colour is equal and another is written); otherwise no baseline (`context-<kind>`), so the draft's
// value is written rather than judged equal to a value the node does not show.
function contextBaseline( st, rec, cal, prop, slot, w, found, ownFontPx ) {
	const key = keyOfSlot( cal?.elements, slot );
	const measured = measuredContext( undefined !== key ? cal.elements[ key ]?.[ String( 1920 === w ? 1440 : w ) ] : null );
	const node = nodeContext( st, rec, cal, prop, slot, w, found.value );
	const fontPx = measured && node ? fontBasis( { block: rec.name, cal, slot, prop, width: w, value: found.value } ) : undefined;
	const diffs = contextDiffs( prop, slot, fontPx ? { ...measured, fontPx } : measured, fontPx ? { ...node, fontPx: cloneFontPx( st, rec, cal, slot, w, ownFontPx, fontPx ) } : node );
	if ( ! diffs.length ) {
		return found;
	}
	// A setting of the block paints the property here, so its default is not shown to follow the text colour (a border token that
	// reads as the ink colour): the draft's value is written, never judged equal to the text colour.
	if ( 1 === diffs.length && 'own-colour' === diffs[ 0 ].kind ) {
		return settingPaints( cal, slot, prop ) ? { value: undefined, source: 'context-own-colour' } : { value: diffs[ 0 ].node, source: 'own-colour' };
	}
	const read = diffs.find( ( d ) => 'held-setting' === d.kind && d.read )?.read?.[ String( 1920 === w ? 1440 : w ) ];
	if ( undefined !== read && 1 === diffs.length ) {
		return { value: read, source: 'held-setting' };
	}
	// `restores`: the default a write brings back where the font size alone takes it from the node.
	return { value: undefined, source: `context-${ diffs[ 0 ].kind }`, ...( 1 === diffs.length && 'font-size' === diffs[ 0 ].kind ? { restores: found.value } : {} ) };
}

// The font size the clone shows on a slot's element: what Fill wrote on a part above it, else the recorded size where the
// block's own stylesheet sizes that part's text, else what the root shows, else the draft element's (which Fill writes).
function cloneFontPx( st, rec, cal, slot, w, ownFontPx, recorded ) {
	const written = partWritten( { st, index: rec.index, prop: 'font-size', slot, width: w, ownFontPx: ownFontPx( w ) } )?.value;
	const own = '' === slot ? undefined : ownPaint( cal, slot, w, 'font-size' ) ?? partOwnPaint( cal, slot, w, 'font-size' );
	return parseFloat( written ?? own ?? st.shown?.get( `${ rec.index }|font-size` )?.[ w ] ?? ownFontPx( w ) ) || recorded;
}

// A block's look alone, read once per run (a baseline asks for it at every node, property and width).
function aloneLook( st, block ) {
	st.aloneLooks ??= new Map();
	if ( ! st.aloneLooks.has( block ) ) {
		st.aloneLooks.set( block, st.calFor( block ) );
	}
	return st.aloneLooks.get( block );
}

// Whether `slot` is an element calibration recorded no paint for while a stateless setting of the block paints `prop` there
// (lib/equal-context.mjs::settingPaints).
const uncalibratedPainted = ( cal, slot, prop ) => ! Object.keys( cal?.elements || {} ).some( ( k ) => LOOSE( k ) === LOOSE( slot ) ) && settingPaints( cal, slot, prop );

// baselineFn with the source of each answer: ( slot, width ) => { value, source }, `source` one of BASELINE_SOURCES, or null
// where nothing gave a value.
export function baselineSourceFn( st, rec, cal, prop, ownFontPx = () => undefined ) {
	const page = st.page( tagOf( st, rec, cal ) );
	const first = ( steps ) => {
		let value;
		for ( const [ source, get ] of steps ) {
			value = get();
			if ( null !== value && undefined !== value ) {
				return { value, source };
			}
		}
		return { value, source: null };
	};
	return ( slot, w ) => {
		// The block draws the part two ways here and the node cannot say which (lib/paint-state.mjs): no value is judged equal.
		if ( cal?.unsure?.[ keyOfSlot( cal.elements, slot ) ]?.[ String( 1920 === w ? 1440 : w ) ]?.includes( prop ) ) {
			return { value: undefined, source: 'context-unsure-look' };
		}
		if ( INHERITED.includes( prop ) && ! slot.includes( '::' ) ) {
			const fs = ownFontPx( w );
			// A block above the node can restyle the child blocks placed in it (lib/fill-parent-preset.mjs): that paint is what the node
			// shows with nothing written, ahead of its own look, which the preset outranks.
			const preset = '' === slot && st.calFor ? parentPresetPaint( { nodes: st.nodes, rec, calFor: ( b ) => aloneLook( st, b ), ownPaint, prop, width: w, fontPx: fs } ) : undefined;
			if ( undefined !== preset ) {
				return { value: preset, source: 'parent-preset' };
			}
			const variant = variantPaint( { cal, schema: blockSchema( rec.name ), attributes: st.flat[ rec.index ]?.attributes, slot, w, prop, fs } );
			if ( undefined !== variant ) {
				return { value: variant, source: 'held-setting' };
			}
			const ownHere = ownPaint( cal, slot, w, prop, fs );
			if ( undefined !== ownHere ) {
				return { value: ownHere, source: 'block-own' };
			}
			// A part above the slot that Fill wrote the property on shows that value to the slot (lib/fill-part-inherit.mjs), unless a nearer
			// part of the block's own stylesheet sets one. An element calibration never measured is left to the setting that paints it (below).
			const ownAbove = partOwnPaintAt( cal, slot, w, prop, fs );
			const written = uncalibratedPainted( cal, slot, prop ) ? undefined : partWritten( { st, index: rec.index, prop, slot, width: w, ownFontPx: fs } );
			if ( undefined !== written && ( undefined === ownAbove || written.depth >= ownAbove.depth ) ) {
				return { value: written.value, source: 'part-written' };
			}
			if ( undefined !== ownAbove ) {
				return { value: ownAbove.value, source: 'block-own' };
			}
			if ( page.own( prop ) ) {
				return { value: page.value( prop, w, fs ), source: 'theme' };
			}
			// An element calibration never measured that a setting of the block paints (a part drawn by one look and read under another
			// class name) has no recorded own paint, and the block's stylesheet may colour it whatever its parent shows: what it shows is
			// unknown, so the draft's value is asked of the setting that paints it rather than judged equal to the parent's.
			if ( uncalibratedPainted( cal, slot, prop ) ) {
				return { value: undefined, source: 'context-uncalibrated' };
			}
			return first( [
				[ 'own-element', () => ( '' === slot ? undefined : shownAt( st, rec.index, prop, w, fs ) ) ],
				[ 'parent', () => inheritedFrom( st, rec, prop, w, fs ) ],
				[ 'host', () => hostValue( st.host, prop, w, fs ) ],
				[ 'theme', () => page.value( prop, w, fs ) ],
				[ 'calibrated-default', () => defaultPaint( cal, slot, w, prop ) ],
			] );
		}
		// A block above the node can print spacing on a part of it (lib/fill-parent-preset.mjs::parentPartPaint): that paint is what the part
		// shows with nothing written, ahead of the block's own look of the part.
		const partPreset = '' !== slot && ! slot.includes( '::' ) && st.calFor ? parentPartPaint( { nodes: st.nodes, rec, calFor: ( b ) => aloneLook( st, b ), prop, width: w, slot } ) : undefined;
		if ( undefined !== partPreset ) {
			return { value: partPreset, source: 'parent-preset' };
		}
		const flexDefault = FLEX_ONLY.includes( prop ) ? flexLayoutDefault( st, rec, cal, prop, slot, w ) : undefined;
		if ( undefined !== flexDefault ) {
			return { value: flexDefault, source: 'flex-default' };
		}
		// A root's flex-item value is compared with what its parent block paints on every child (lib/fill-parent-item.mjs).
		const item = '' === slot && ITEM_PROPS.includes( prop ) ? nodeItemPaint( st.nodes, st.calFor, rec, prop, w ) : undefined;
		if ( undefined !== item ) {
			return { value: item, source: 'parent-item' };
		}
		// A property the calibration fixture switched on (lib/fill-fixture.mjs) is compared with its unstyled value; the calibrated
		// default stands only in the context it was measured in (contextBaseline).
		const found = first( [
			[ 'fixture-unstyled', () => unstyledBaseline( st, rec.name, cal, blockSchema( rec.name ), slot, prop ) ],
			[ 'calibrated-default', () => defaultPaint( cal, slot, w, prop ) ],
		] );
		return 'calibrated-default' === found.source ? contextBaseline( st, rec, cal, prop, slot, w, found, ownFontPx ) : found;
	};
}

// Which baseline made a draft value equal, for a settled `equal` row: one source name where every width the resolver compared
// agrees (the tier widths, lib/fill-prop.mjs::tiersDiffering; a draft width beside them, 1920 or 1024, was never judged), else
// { width: name }. `sourceAt` is baselineSourceFn's function and `usedAt` the baseline the resolver was given: where the two
// differ the gutter baseline substituted the page gutter.
export function equalBaseline( sourceAt, usedAt, slot, draftWidths ) {
	const widths = draftWidths.filter( ( w ) => TIER_WIDTHS.includes( Number( w ) ) );
	const names = widths.map( ( w ) => {
		const s = sourceAt( slot, w );
		return usedAt( slot, w ) !== s.value ? 'page-gutter' : s.source ?? 'none';
	} );
	return new Set( names ).size <= 1 ? names[ 0 ] ?? null : Object.fromEntries( widths.map( ( w, i ) => [ w, names[ i ] ] ) );
}

// The divergence ledger over one property's draft values (R-47-8): a value entry replaces the draft at its widths, a rule
// entry leaves the width unwritten. Returns { draft, rules, held }.
export function ledgerView( st, rec, ref, prop, draft, pseudo ) {
	const out = { draft: { ...draft }, rules: [], held: [] };
	for ( const w of Object.keys( draft ).map( Number ) ) {
		for ( const state of st.ledgerStates.length ? st.ledgerStates : [ undefined ] ) {
			// An entry naming a part is held by the pass over every write (lib/fill-rulings.mjs), which knows each write's part.
			const e = ledgerMatch( st.ledger, { ref, block: blockClass( rec.name ), part: '', property: prop, state, width: w, kind: 'style', pseudo: pseudo || null } );
			if ( e ) {
				if ( 'value' in e.expected && HOVER_PROPS.includes( prop ) && '*' !== e.state ) {
					// The walker judges this entry against hover rows too, and Fill reads the rest state: a decided hover
					// value is never a rest value. Solve applies it where the row exists.
					out.held.push( { id: e.id, width: w, applied: false } );
				} else if ( 'value' in e.expected ) {
					out.draft[ w ] = e.expected.value;
					out.held.push( { id: e.id, width: w, applied: true } );
				} else {
					delete out.draft[ w ];
					out.rules.push( { id: e.id, width: w, rule: e.expected.rule } );
				}
				break;
			}
		}
	}
	return out;
}

// The node's element that holds its gap: the target at the calibrated slot of the block's `gap` setting when the
// skeleton gives one (a container's inner element), else the node's own element.
export const gapTarget = ( st, rec ) => {
	const slot = st.calFor( rec.name, rec )?.settings?.gap?.slot;
	return ( slot && rec.targets.find( ( t ) => t.slot === slot ) ) || rec.targets.find( ( t ) => '' === t.slot ) || null;
};

export const snapsOf = ( st, id ) => Object.fromEntries( READ_WIDTHS.map( ( w ) => [ w, st.reads.widths[ w ]?.[ id ] ] ).filter( ( [ , s ] ) => s && ! s.missing ) );
export const draftOf = ( snaps, get ) => Object.fromEntries( Object.entries( snaps ).map( ( [ w, s ] ) => [ Number( w ), get( s ) ] ).filter( ( [ , v ] ) => undefined !== v && '' !== v ) );

// Spacing ownership for one node's children, per tier (step 3), from the children's layout boxes (each read's `layoutRect`:
// its border box with transforms off, lib/fill-read-collect.mjs::collectMany; the painted box where a read has none): fills
// gapSet (the parent's gap per width) and margins (the sides each child gives up), and logs the decision. Whether the parent
// can paint a gap is lib/fill-prop.mjs::gapPaintsNothing on the gap holder's own read, the question the element's resolution
// asks of the same read before it writes a gap, so a gap is never decided here and dropped there. A parent with no
// element of its own, or children without one, decides nothing.
// A child's own margins as read, in px per side (a side the read gives no px length is left out: the pair is then unknown).
const ownMargin = ( styles ) => Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].map( ( k ) => [ k, /^-?[\d.]+px$/.test( String( styles?.[ `margin-${ k }` ] ?? '' ).trim() ) ? parseFloat( styles[ `margin-${ k }` ] ) : null ] ).filter( ( [ , v ] ) => null !== v ) );

// A block's box out to the last element of the run it is drawn from (`draftRunEnd`); the box itself where it has none.
const reaching = ( r, end ) => {
	if ( ! end ) {
		return r;
	}
	const x = Math.min( r.x, end.x );
	const y = Math.min( r.y, end.y );
	return { ...r, x, y, w: Math.max( r.x + r.w, end.x + end.w ) - x, h: Math.max( r.y + r.h, end.y + end.h ) - y };
};

export function planSpacing( st, rec ) {
	const kids = rec.children;
	if ( ! kids.length || ! rec.targets.length ) {
		return;
	}
	// A child that reads its slots only (`draftSlotsOnly`) has no box of its own to measure: it counts as unmeasured, so the list is
	// partial and the gap is the parent's own read, never the distance between the neighbours the child's box would sit between.
	const measured = kids.filter( ( c ) => st.nodes[ c ].targets.some( ( t ) => '' === t.slot ) );
	const unmeasured = kids.length - measured.length;
	const holder = gapTarget( st, rec );
	// A parent block with no gap setting owns only a gap the draft declares: a rendered one stays the children's own margins.
	const noGap = !! st.db && noGapSetting( st.db, rec.name );
	// A child whose own draft element is not drawn at a width but which holds blocks drawn there (a block the skeleton placed
	// into a wrapper from another branch of the draft: the menu at the compact bar's burger) stands at that width as the box
	// around its drawn descendants; a child with nothing drawn stays out, as one the width gate hides.
	const below = ( c ) => ( st.nodes[ c ]?.children || [] ).flatMap( ( k ) => [ k, ...below( k ) ] );
	const drawnBox = ( s ) => ( s && ! s.missing && ( s.layoutRect || s.rect ) && false !== s.inFlow ? s.layoutRect || s.rect : null );
	const standIn = ( c, w ) => {
		const boxes = below( c ).map( ( d ) => drawnBox( st.reads.widths[ w ]?.[ `${ d }:` ] ) ).filter( ( b ) => b && ( b.w > 0 || b.h > 0 ) );
		if ( ! boxes.length ) {
			return null;
		}
		const x = Math.min( ...boxes.map( ( b ) => b.x ) );
		const y = Math.min( ...boxes.map( ( b ) => b.y ) );
		return { x, y, w: Math.max( ...boxes.map( ( b ) => b.x + b.w ) ) - x, h: Math.max( ...boxes.map( ( b ) => b.y + b.h ) ) - y, inFlow: true };
	};
	for ( const w of READ_WIDTHS ) {
		const ends = measured.map( ( c ) => st.reads.widths[ w ]?.[ `${ c }:${ RUN_END_SLOT }` ] );
		const rects = measured.map( ( c, i ) => {
			const s = st.reads.widths[ w ]?.[ `${ c }:` ];
			return s && ! s.missing ? reaching( { ...( s.layoutRect || s.rect ), inFlow: s.inFlow }, drawnBox( ends[ i ] ) ) : standIn( c, w );
		} );
		// Each measured child's own margins, which sit inside the rendered gaps beside the parent's gap (lib/fill-spacing.mjs::spacingOwnership).
		measured.forEach( ( c, i ) => {
			const s = st.reads.widths[ w ]?.[ `${ c }:` ];
			// A run's margin after it is its last element's.
			const after = drawnBox( ends[ i ] ) ? ownMargin( ends[ i ].styles ) : {};
			rects[ i ] && s && ! s.missing && ( rects[ i ].margin = { ...ownMargin( s.styles ), ...Object.fromEntries( Object.entries( after ).filter( ( [ k ] ) => 'right' === k || 'bottom' === k ) ) } );
		} );
		const held = holder && st.reads.widths[ w ]?.[ holder.id ];
		const declared = ( holder && st.reads.declared?.[ w ]?.[ holder.id ] ) || null;
		const unheld = ( prop ) => ( noGap && null === declaredGap( declared, prop ) ? `${ rec.name } has no gap setting and the draft declares no gap` : null );
		const gapPaints = ( prop ) => ( held && ! held.missing ? gapPaintsNothing( prop, held.styles || {}, held ) : null ) ?? unheld( prop );
		const items = gapItems( measured, rects, held );
		const { shared, boxes } = items;
		const ownership = spacingOwnership( boxes, { unmeasured, gapPaints, declared } );
		// Spaces inside one item are the children's own; the holder keeps the gap the draft states on it (lib/fill-gap-items.mjs).
		if ( shared ) {
			ownership.owner = 'none' === ownership.owner ? 'none' : 'children';
			ownership.decisions = ownership.decisions.map( ( d ) => ( { ...d, owner: 'children', inside: 'item' } ) );
		}
		if ( 'unknown' === ownership.owner || ownership.decisions.length ) {
			st.out.spacing.push( { node: refOf( st.flat[ rec.index ] ), index: rec.index, width: w, owner: ownership.owner, count: ownership.count, decisions: ownership.decisions } );
		}
		const rendered = measured.filter( ( c, i ) => rects[ i ] && false !== rects[ i ].inFlow && ( rects[ i ].w > 0 || rects[ i ].h > 0 ) );
		// A stack the children own: the space a draft wrapper the skeleton dissolved leaves between two children (its margin,
		// collapsed through) is in no child's own margin, so the child above carries it (lib/fill-gap-items.mjs::carriedSpaces).
		if ( ownership.decisions.some( ( d ) => 'row-gap' === d.prop && 'children' === d.owner ) ) {
			const px = ( v ) => ( /^-?[\d.]+px$/.test( String( v ?? '' ).trim() ) ? parseFloat( v ) : null );
			const own = measured.map( ( c ) => {
				const styles = st.reads.widths[ w ]?.[ `${ c }:` ]?.styles;
				const last = st.reads.widths[ w ]?.[ `${ c }:${ RUN_END_SLOT }` ];
				const bottom = styles ? px( ( drawnBox( last ) ? last.styles : styles )?.[ 'margin-bottom' ] ) : null;
				return styles ? { top: px( styles[ 'margin-top' ] ), bottom: null === bottom ? null : bottom + ( shared ? innerGap( { st, rec, child: c, held, holderId: holder?.id, width: w } ) : 0 ) } : null;
			} );
			// Each child's parts drawn at this width: every other element its block reads, and the boxes folded onto its root (lib/fill-pin-stage.mjs).
			const parts = measured.map( ( c ) => Object.entries( st.reads.widths[ w ] || {} ).filter( ( [ id ] ) => id !== `${ c }:` && id.startsWith( `${ c }:` ) ).map( ( [ , s ] ) => drawnBox( s ) ).concat( st.reads.widths[ w ]?.[ `${ c }:` ]?.insideBoxes ?? [] ) );
			const reach = drawnReach( shared ? rects : boxes, own, parts );
			carriedSpaces( { ...items, rects: reach.rects, boxes: reach.rects, own: reach.own, before: measured.map( ( c ) => st.reads.widths[ w ]?.[ `${ c }:` ]?.drawnBefore ) }, ! /flex$|grid$/.test( String( held?.layoutDisplay ?? 'block' ) ) && ! cloneAddsMargins( st.calFor( rec.name, rec ), holder?.slot ?? '', w ) ).forEach( ( { at, bottom } ) => {
				const per = st.carried.get( measured[ at ] ) || {};
				per[ w ] = bottom;
				st.carried.set( measured[ at ], per );
			} );
		}
		for ( const d of ownership.decisions.filter( ( x ) => ! x.inside ) ) {
			const gaps = st.gapSet.get( `${ rec.index }|${ d.prop }` ) || {};
			gaps[ w ] = d.value;
			st.gapSet.set( `${ rec.index }|${ d.prop }`, gaps );
			if ( 'parent' !== d.owner ) {
				continue;
			}
			// Margins between siblings move into the parent's gap; a first child's leading margin and a last child's
			// trailing margin are not between siblings, so they stay.
			rendered.forEach( ( c, i ) => {
				// A margin inside its item is no part of the space between items: the child keeps it.
				const stood = items.stands[ measured.indexOf( c ) ];
				if ( stood && ! stood.self ) {
					return;
				}
				const per = st.margins.get( c ) || {};
				per[ w ] = [ ...( per[ w ] || [] ), ...d.margins.filter( ( side, k ) => ( 0 === k ? i > 0 : i < rendered.length - 1 ) ) ];
				st.margins.set( c, per );
			} );
		}
	}
}

// Lists every space that landed nowhere: a gap planSpacing gave the parent (so the children's margins were zeroed) that the
// gap holder's own resolution then settled as painting nothing at that width. One unmapped row per node, element, property and
// value, with the widths it is lost at. A `not-painted` gap on another element of the same node (a hero's media layer) is that
// element's own and says nothing about the decided gap.
export function listLostSpacing( st ) {
	const rows = new Map();
	for ( const s of st.out.spacing ) {
		const rec = st.nodes[ s.index ];
		const slot = gapTarget( st, rec )?.slot;
		for ( const d of s.decisions.filter( ( x ) => 'parent' === x.owner && '0px' !== x.value ) ) {
			const lost = st.out.settled.find( ( r ) => r.node === s.node && r.slot === slot && r.property === d.prop && 'not-painted' === r.reason && ( r.widths || [] ).includes( s.width ) );
			if ( ! lost ) {
				continue;
			}
			const key = json( [ s.node, slot, d.prop, d.value ] );
			const row = rows.get( key ) ?? { node: s.node, block: rec.name, slot, property: d.prop, value: d.value, widths: [], reason: `spacing-lost: taken from the children's margins and then dropped on the element that holds the gap (${ lost.detail })` };
			row.widths.push( s.width );
			rows.set( key, row );
		}
	}
	st.out.unmapped.push( ...rows.values() );
}
