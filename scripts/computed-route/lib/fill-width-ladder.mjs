// A per-width difference no single setting holds (Spec 48 FR-48-50, FR-48-8) for Fill. The generic resolver refuses a
// one-value setting whose draft value differs by width (lib/resolve.mjs::ONE_VALUE_EVERY_WIDTH) and a value the setting's
// enum lacks (`normal` for justify-content: "is not one of"). This pass takes those gap rows, whatever the block, property or
// state, and tries four rungs in order; a value is refused only when no rung holds it:
//   1. Equal in effect. The draft's values at every width are compared by what they do (a `normal` justify-content in a flex or
//      grid container is the start value; `space-between` with at most one visible in-flow child is the start value, and
//      `space-around` / `space-evenly` with one child centre it). When one value does at every width what the draft does,
//      it is written through the generic resolver, which formats it and checks it against the setting.
//   2. A tier-shaped sibling: another setting of the block for the same property that paints the same element and holds a
//      value per device (a tier object, or Tablet / Mobile siblings): the value of each device, written where it changes; a box
//      setting (padding, margin) takes it through the resolver as one side of each device's box, and a border object (width,
//      style and colour of each device) as one member of it, never as a bare value; any other setting takes it only where it
//      can hold it (holdsValue: a setting whose default holds a number takes numbers, a border object takes objects).
//   3. The block's own breakpoint setting: a block that draws its own narrow alternative under a width (the navigation's
//      collapse point) takes the wide value; the narrow one is that alternative.
//   4. A scoped `sgsCustomCss` @media rule on the instance (lib/fill-width-gate.mjs::scopedCssPuts), one rule per width
//      range, labelled in `sgsCustomCssNote`. Where the block paints nothing of this property by default (its calibrated
//      paint is the property's initial value at every width: a layer's empty ground, which a block can fail to render at
//      all) and a setting holds the widest read width's value, that value is written to the setting and the rules cover
//      only the other ranges (`restingHeld`). Where the draft's width threshold (read by the sweep) lies within 5% of a tier
//      (768, 1024) it snaps to the tier, with a `breakpoint-snap` divergence-ledger entry.
// Which blocks and settings take part comes from the framework DB and the block's calibration, never from a list.
// A row naming several nodes (`nodes`) is judged and written on each. Returns { writes, unmapped (the rows left), answered
// (lib/fill-regap.mjs::answer: each row written or settled, with the read widths it answers), notes, ledger }.
import { textHome, textPartHome } from './fill-text-home.mjs';
import { ONE_VALUE_EVERY_WIDTH, LOOSE, isBoxRow, isBorderObject, borderMember, ownElementSetting, blockSchema } from './resolve.mjs';
import { pinEdges } from './resolve-enum.mjs';
import { siblings, candidates, attrsFor } from './db.mjs';
import { setAttr } from './tree.mjs';
import { mediaRule, scopedCssPuts, snapThreshold, snapEntry, ownBreakpoint, collapseAttributes } from './fill-width-gate.mjs';
import { notInForce } from './fill-device-mode.mjs';
import { WIDTHS, TIER_OF, rowTarget, rowValues, reresolve, commit, perNode, regroup, answer } from './fill-regap.mjs';
import { layoutHome } from './fill-same-box.mjs';
import { defaultPaint } from './fill-prop.mjs';
import { sizeOf } from './fill-dimensions.mjs';
import { initialOf } from './css-families.mjs';
import { sameCanonical } from './css-equivalence/values.mjs';
import { copyClassSlot, paintsPart } from './fill-loop-copy.mjs';
import { tracksSetting } from './normalise.mjs';
import { autoTrackList } from './fill-auto-tracks.mjs';
import { blockNamed, onRootClass, scopedSelector } from './fill-scoped-selector.mjs';
import { needsArgument } from './needs-argument.mjs';

// The gap rows this pass reads: the one-value-every-width shape gap, a value the setting's enum does not hold, a keyword a
// tier-shaped setting's object shape cannot take ("shape: row cannot be held" on a per-device setting), and a property no
// setting paints at this element though the block has settings for it (`paints ""`: the block's setting paints another
// element that may be the same box). The size family is lib/fill-dimensions.mjs's own.
const CANNOT_HOLD = /^shape: .+ cannot be held/;
const PAINTS_OTHER = /^no-setting: no .+ setting on .+ paints "/;
// A row of one mode's widths (`modeWidths`, lib/fill-device-mode.mjs) is not the ladder's: the resolver already asked every
// setting in force in that mode, and a rule over the ladder's ranges would reach the widths the other mode draws.
// A grid's own tracks describe the read element, so no other box's setting can take them: a part setting measured painting
// tracks elsewhere (`unpaired-part`) leaves them with no setting here, the same as `paints ""`.
const GRID_TRACKS = [ 'grid-template-columns', 'grid-template-rows', 'grid-auto-flow' ];
const OWN_TRACKS = ( row ) => GRID_TRACKS.includes( row.property ) && /^unpaired-part:/.test( row.reason ?? '' );
export const isLadderRow = ( row ) => ! Array.isArray( row.modeWidths ) && ( ONE_VALUE_EVERY_WIDTH === row.code || / is not one of /.test( row.reason ?? '' ) ||
	( ! sizeOf( row.property ?? '' ) && ( CANNOT_HOLD.test( row.reason ?? '' ) || PAINTS_OTHER.test( row.reason ?? '' ) || OWN_TRACKS( row ) ) ) );

// The CSS a state row's rule ends its selector with. `current+hover` is the hovered current item (lib/fill-current-hover.mjs).
export const STATE_PSEUDO = { hover: ':hover', focus: ':focus-visible', 'focus-visible': ':focus-visible', active: ':active', 'focus-within': ':focus-within', 'current+hover': '[aria-current]:hover' };
const BOX = /(flex|grid)$/;
const norm = ( v ) => String( v ).trim().toLowerCase().replace( /\s+/g, ' ' );

// What a value does, as one canonical word, in the element's context { display, children } (children: the visible in-flow
// children, or null when unknown). Two values with the same effect are one value.
export function effectOf( prop, value, { display = '', children = null } = {} ) {
	const v = norm( value );
	const laid = BOX.test( display );
	if ( 'justify-content' === prop ) {
		if ( laid && [ 'normal', 'start', 'flex-start' ].includes( v ) ) {
			return 'start';
		}
		if ( laid && [ 'end', 'flex-end' ].includes( v ) ) {
			return 'end';
		}
		if ( 'space-between' === v && null !== children && children <= 1 ) {
			return 'start';
		}
		if ( [ 'space-around', 'space-evenly' ].includes( v ) && null !== children && children <= 1 ) {
			return 0 === children ? 'start' : 'center';
		}
		return v;
	}
	if ( [ 'align-items', 'align-self', 'align-content', 'justify-items', 'justify-self' ].includes( prop ) && laid ) {
		return { normal: 'stretch', 'flex-start': 'start', 'flex-end': 'end' }[ v ] ?? v;
	}
	return v;
}

// The CSS keyword an effect is written as.
const KEYWORD = { start: 'flex-start', end: 'flex-end' };
const keywordOf = ( effect ) => KEYWORD[ effect ] ?? effect;
// Values that can stand for an effect, tried in this order.
const STANDS_FOR = { start: [ 'flex-start', 'start', '' ], end: [ 'flex-end', 'end' ], stretch: [ 'stretch', '' ] };

// The visible in-flow children of a skeleton node at a width, from the children's own reads; null when it has none, and null for a
// part of the block (`slot`): the node's child blocks are not that element's children.
export function visibleChildren( { nodes, reads }, rec, w, slot = '' ) {
	if ( slot || ! rec.children.length ) {
		return null;
	}
	return rec.children.filter( ( i ) => {
		const t = nodes[ i ].targets.find( ( x ) => '' === x.slot );
		const r = t ? reads.widths?.[ w ]?.[ t.id ] : null;
		return r && ! r.missing && r.rect && r.rect.w > 0 && r.rect.h > 0 && false !== r.inFlow;
	} ).length;
}

// Whether a calibrated setting paints (or is reached at) an element path.
// Whether a per-device setting can hold the value rung 2 would write raw (not through the resolver). A setting whose DB default
// holds a number (a degrees or count control: `{ "desktop": 0 }`, or `0` on a flat sibling) takes only a number at every device;
// a CSS value such as a turned layer's `matrix(...)` is no number, so the row is left for the pass that converts it
// (lib/fill-layer-rotation.mjs). A setting whose default holds no number takes the value as before.
export function holdsValue( db, block, attr, value ) {
	const row = attrsFor( db, block ).find( ( r ) => r.attr_name === attr );
	let def = null;
	try {
		def = JSON.parse( row?.default_value ?? 'null' );
	} catch {
		def = row?.default_value ?? null;
	}
	const numeric = 'number' === typeof def || ( def && 'object' === typeof def && Object.values( def ).some( ( v ) => 'number' === typeof v ) );
	// A device the value leaves unset (undefined or null) holds nothing to refuse.
	const values = value && 'object' === typeof value ? Object.values( value ).filter( ( v ) => null != v ) : [ value ];
	// A border object holds an object at every device: a bare width, style or colour would replace it whole.
	if ( isBorderObject( row ) ) {
		return values.every( ( v ) => v && 'object' === typeof v );
	}
	return ! numeric || values.every( ( v ) => '' !== String( v ).trim() && Number.isFinite( Number( v ) ) );
}

export const paints = ( cal, attr, slot ) => {
	const c = cal?.settings?.[ attr ];
	return !! c && [ ...( c.slots || ( undefined !== c.slot ? [ c.slot ] : [] ) ), ...( c.reaches || [] ) ].some( ( p ) => LOOSE( p ) === LOOSE( slot ) );
};

// The width a change between two read widths happens at: the first sweep step (every 16px) after the lower width that
// differs from the value there, else the tier boundary the pair sits across. A fluid value (a width of 100%, a 1fr column: its
// computed length differs at each of three steps running from its first change) has no one step it changes at while it runs, so
// where its run ends is the cut: a run that starts at the first step after the lower width was already fluid there, and the
// layout's own change is the step where the run stops changing (a fluid width that becomes fixed at 640 is cut at 640, a fluid
// width that jumps to a new value at 768 is cut at 768); a run that follows a flat stretch is cut at its first change (a real
// breakpoint at 608 followed by fluid growth is cut at 608). A run that never ends before the upper width has no step to cut at,
// so it takes the tier boundary.
function thresholdBetween( series, a, b ) {
	if ( series?.length ) {
		const base = [ ...series ].reverse().find( ( s ) => s.width <= a )?.value;
		const run = series.filter( ( s ) => s.width > a && s.width <= b );
		const changed = ( i ) => norm( run[ i ].value ) !== norm( i ? run[ i - 1 ].value : base );
		const first = run.findIndex( ( s, i ) => changed( i ) );
		const step = run[ first ];
		if ( step ) {
			if ( ! [ 0, 1, 2 ].every( ( k ) => first + k < run.length && changed( first + k ) ) || first > 0 ) {
				return step.width;
			}
			let end = first;
			while ( end + 1 < run.length && changed( end + 1 ) ) {
				end++;
			}
			if ( end + 1 < run.length ) {
				return run[ end ].width;
			}
		}
	}
	return a < 768 ? 768 : 1024;
}

export const SAFE_VALUE = /^[\w\s#%.,()+/"'-]*$/;
const SAFE_SLOT = /^(:root:has\(&\))?[\w\s.$^#>:()+~,[\]="'*-]*$/;
// Whether an element path can be written as a safe selector. A comma stands only in the list of `:is()`, `:not()`, `:where()` or `:has()`: one
// outside it would start a second selector.
export const safeSlot = ( slot ) => {
	const open = [];
	return SAFE_SLOT.test( slot ) && [ ...slot.matchAll( /(:(?:is|not|where|has))?\(|\)|,/g ) ].every( ( [ mark, list ] ) => {
		if ( ',' === mark ) {
			return open.at( -1 ) === true;
		}
		')' === mark ? open.pop() : open.push( undefined !== list );
		return true;
	} );
};
// Whether a property, an element path and its values can be written as safe CSS.
export const safeCss = ( prop, slot, values ) => /^[a-z-]+$/.test( prop ) && safeSlot( slot ) && values.every( ( v ) => ! /url\(|expression|javascript|@import/i.test( v ) && SAFE_VALUE.test( v ) );

// Rung 4: the scoped @media rules. Returns { ranges, css, snaps } or null when the value cannot be written as safe CSS. `companion`:
// declarations written in every rule beside the property (a grid's tracks beside its flow direction).
function cssRules( { prop, slot, naming, state, widths, read = widths, values, series, skip = null, companion = '' } ) {
	const pseudo = state ? STATE_PSEUDO[ state ] : '';
	if ( undefined === pseudo || ! safeCss( prop, slot, widths.map( ( w ) => values[ w ] ) ) ) {
		return null;
	}
	const { ranges: all, snaps } = widthSpans( { widths: read, values, series } );
	// The range whose value a setting already holds is not repeated as a rule (`skip`, lib/fill-width-ladder.mjs::restingHeld).
	const merged = null === skip ? all : all.filter( ( s ) => s.value !== skip );
	const sel = scopedSelector( slot, pseudo || '', naming );
	return { ranges: merged, css: merged.map( ( s ) => mediaRule( s.range, `${ sel } { ${ prop }: ${ s.value };${ companion ? ` ${ companion }` : '' } }` ) ).join( ' ' ), snaps };
}

// The width ranges a per-width value holds over: each read width's value runs from the change below it (the sweep's first
// step after the lower read width, else the tier boundary between them, snapped to a tier within 5%) to the change above
// it; neighbouring ranges with one value merge, and a width in `widths` with no value has no range. Returns { ranges: [ { range: [ lo, hi ), value } ], snaps }.
export function widthSpans( { widths, values, series } ) {
	const snaps = [];
	const cuts = widths.slice( 1 ).map( ( w, i ) => {
		const raw = thresholdBetween( series, widths[ i ], w );
		const s = snapThreshold( raw );
		s && snaps.push( { draft: raw, tier: s.tier, distance: s.distance } );
		return s ? s.tier : raw;
	} );
	const edges = [ 0, ...cuts, Infinity ];
	const spans = widths.map( ( w, i ) => ( { range: [ edges[ i ], edges[ i + 1 ] ], value: values[ w ] } ) ).filter( ( s ) => s.range[ 0 ] < s.range[ 1 ] );
	const ranges = spans.reduce( ( out, s ) => ( out.length && out.at( -1 ).value === s.value && out.at( -1 ).range[ 1 ] === s.range[ 0 ] ? ( out.at( -1 ).range[ 1 ] = s.range[ 1 ], out ) : [ ...out, { range: [ ...s.range ], value: s.value } ] ), [] );
	return { ranges: ranges.filter( ( r ) => undefined !== r.value ), snaps };
}

const rangeText = ( [ lo, hi ] ) => ( 0 === lo && Infinity === hi ? 'every width' : Infinity === hi ? `${ lo }px and up` : `${ lo }-${ hi - 1 }px` );

// The skeleton target of the element the ladder writes (`slot`): the row's own target, or the node's target at that slot when
// the row's element is another one (the block paints the property on a part that is the same box as the row's element).
// When no target of the node sits at that slot, the row's own target is used and a note says so (`notes`, when given).
export function writtenTarget( rec, target, slot, notes = null ) {
	if ( slot === ( target.slot ?? '' ) ) {
		return target;
	}
	const at = rec.targets.find( ( t ) => ( t.slot ?? '' ) === slot );
	at || notes?.push( `node ${ rec.index } ${ rec.name }: the setting paints ${ slot || 'the root' }, where the skeleton pairs no draft element; the values are read on ${ target.slot || 'the root' }` );
	return at || target;
}

// A value the draft's code declares in a form the computed read loses (a custom property, a percentage, a font-relative
// length, a function of the viewport): kept over the written element's computed value.
const DECLARED_FORM = /var\(|calc\(|clamp\(|min\(|max\(|%|\d(?:r?em|v[wh]|vmin|vmax|ch|ex)\b/;

// The draft's per-width values for the element being written: the row's values (lib/fill-regap.mjs::rowValues) when the
// row is on that element or is a state row (a hover, focus or active row carries its own state value, never the rest
// read). Otherwise, where the draft draws the written element as an element of its own and it is read at some width, that
// element's rendered value at each width it is read at, never mixed with the row's element's at the others (a width it has
// no read at is left out); a row value declared in a form the computed read loses (DECLARED_FORM) is kept at its width.
export function valuesAt( row, reads, target, home ) {
	const own = rowValues( row, reads, target );
	// Two targets whose finders name one draft element (the node's own element is also its part's slot: a bag button that is
	// the cart's trigger) are one element: its values are read once, never summed with themselves.
	const sameDraft = !! target?.finder && !! home?.finder && JSON.stringify( target.finder ) === JSON.stringify( home.finder );
	if ( home === target || row.state || sameDraft ) {
		return own;
	}
	const homeAt = ( w ) => {
		const read = reads.widths?.[ w ]?.[ home.id ];
		const v = read && ! read.missing ? read.styles?.[ row.property ] : undefined;
		return undefined === v || '' === v ? undefined : v;
	};
	if ( ! WIDTHS.some( ( w ) => undefined !== homeAt( w ) ) ) {
		return own;
	}
	const out = {};
	for ( const w of WIDTHS.filter( ( x ) => undefined !== homeAt( x ) ) ) {
		out[ w ] = undefined !== own[ w ] && DECLARED_FORM.test( String( own[ w ] ) ) ? own[ w ] : homeAt( w );
		// A padding side read on the row's element, where the block pads its inner part and the draft draws that part as an
		// element of its own inside it (a painted band around a width wrapper): the space from the outer edge to the content is
		// both paddings, so the part's padding is their sum (px only; any other form keeps the part's own value).
		const a = PX.exec( String( own[ w ] ?? '' ).trim() );
		const b = PX.exec( String( homeAt( w ) ).trim() );
		if ( PADDING_SIDE.test( row.property ) && a && b ) {
			out[ w ] = `${ Math.round( ( parseFloat( a[ 1 ] ) + parseFloat( b[ 1 ] ) ) * 100 ) / 100 }px`;
		}
	}
	return out;
}
const PX = /^(-?\d*\.?\d+)px$/;
const PADDING_SIDE = /^padding-(top|right|bottom|left)$/;

// Whether a setting should hold the widest width's value of a property whose per-width values need @media rules: the property
// is no state's, a setting of the block paints it, the block's calibrated paint of it is known at every width and is the
// property's initial value there (it paints nothing of its own), and the draft's value at the widest width is not that
// initial value. `base( w )`: the block's calibrated paint at a width.
export function restingHeld( { widths, prop, state, base, hasSetting, raw = null } ) {
	if ( state || ! hasSetting ) {
		return false;
	}
	const initial = initialOf( prop );
	if ( null === initial || undefined === initial ) {
		return false;
	}
	const paints = widths.map( ( w ) => base( w ) );
	return paints.every( ( b ) => undefined !== b && sameCanonical( prop, b, initial ) ) && ( null === raw || ! sameCanonical( prop, raw, initial ) );
}

// earlier: the writes of Fill's steps before this one, so a value the row's own element was given there is known as its own ([] where there are none).
export function widthLadderWrites( { nodes, flat, refOf, reads, db, unmapped, calFor = () => null, snapshot = null, scope = '', entries = [], date = new Date().toISOString().slice( 0, 10 ), collapse = collapseAttributes(), facts = null, rootComponent = null, earlier = needsArgument( 'widthLadderWrites', 'earlier' ), resolver } ) {
	const out = { writes: [], unmapped: [], answered: [], notes: [], ledger: [] };
	const ctx = { reads, db, calFor, snapshot };
	for ( const row of perNode( unmapped ) ) {
		const hit = isLadderRow( row ) ? rowTarget( { nodes, flat, refOf }, row ) : null;
		const done = hit ? ladder( { row, hit, nodes, flat, ctx, out, scope, entries, date, collapse, facts, rootComponent, earlier, resolver } ) : false;
		done ? out.answered.push( answer( row, done ) ) : out.unmapped.push( row );
	}
	out.unmapped = regroup( out.unmapped );
	return out;
}

// The read widths a row is settled at when it is written or its effect is the block's own (truthy), or false.

function ladder( { row, hit, nodes, flat, ctx, out, scope, entries, date, collapse, facts, rootComponent, earlier, resolver } ) {
	const { rec, target } = hit;
	const { reads, db } = ctx;
	const node = flat[ rec.index ];
	const prop = row.property;
	const state = row.state ?? null;
	const cal = ctx.calFor( rec.name, rec );
	// The element a setting of the block paints for this property: the row's own element, or the block's content band when
	// calibration measured it as the same box (the draft's one element is both), or, for a text property of an element whose words sit
	// directly in it, the part that prints them (lib/fill-text-home.mjs::textPartHome).
	const slot = textPartHome( { db, rec, schema: blockSchema( rec.name ), target, reads, cal, prop, state, slot: layoutHome( { db, block: rec.name, cal, prop, state, slot: row.slot ?? '' } ) } );
	const home = writtenTarget( rec, target, slot, out.notes );
	const raw = valuesAt( row, reads, target, home );
	// A width the draft does not draw the element at (a pinned row's card on a phone) says nothing: it never replaces the value another
	// element of the part already gave that device. A value this same element was given in this Fill (another side of its box, by this pass
	// or an `earlier` step) is its own, so every side goes to the same devices; a value no write accounts for is another element's.
	const writtenBy = ( attr, w ) => [ ...earlier, ...out.writes ].filter( ( x ) => x.index === rec.index && x.attr === attr && ( ! x.widths?.length || x.widths.includes( w ) ) ).map( ( x ) => x.readSlot ?? x.slot ?? '' );
	const ownAt = ( attr, w ) => {
		const by = writtenBy( attr, w );
		return by.length > 0 && by.every( ( s ) => s === ( row.slot ?? '' ) );
	};
	const givenAt = ( w ) => candidates( db, rec.name, prop, state ).some( ( r ) => {
		const attr = 'flat_sibling' === r.tier_shape ? siblings( db, rec.name, r.attr_name ).find( ( x ) => x.css_tier === TIER_OF[ w ] )?.attr_name : r.attr_name;
		const tier = 'flat_sibling' === r.tier_shape ? node.attributes?.[ attr ] : node.attributes?.[ attr ]?.[ TIER_OF[ w ] ];
		return [ 'tier_object', 'flat_sibling' ].includes( r.tier_shape ) && undefined !== tier && '' !== tier && ! ownAt( attr, w );
	} );
	const widths = WIDTHS.filter( ( w ) => undefined !== raw[ w ] && ! ( reads.widths?.[ w ]?.[ home.id ]?.missing && givenAt( w ) ) );
	if ( ! widths.length ) {
		return false;
	}
	const env = ( w ) => ( { display: reads.widths?.[ w ]?.[ home.id ]?.layoutDisplay || reads.widths?.[ w ]?.[ home.id ]?.styles?.display || '', children: visibleChildren( { nodes, reads }, rec, w, slot ) } );
	const effs = Object.fromEntries( widths.map( ( w ) => [ w, effectOf( prop, raw[ w ], env( w ) ) ] ) );
	const varies = new Set( Object.values( effs ) ).size > 1;
	const ask = ( draft, p = prop ) => reresolve( { rec, node, target: home, fallback: target, slot, prop: p, draft, ctx, state, resolver } );
	// The widths of a mode no setting answers (lib/fill-prop.mjs::byMode: the node draws another mode there) are a row of their
	// own, as the main pass raises them (lib/fill-resolve-element.mjs::fillElement), so the residual pass writes those widths'
	// look in the mode drawn there; a value held for the other mode's settings never answers them.
	const took = ( res, how, note ) => {
		commit( out, { rec, node, row, prop, res, how, note } );
		out.notes.push( `${ row.node } ${ rec.name }${ slot ? ` (${ slot })` : '' } ${ prop }${ state ? ` ${ state }` : '' }: ${ note }` );
		const apart = ( res.modeGaps || [] ).flatMap( ( g ) => g.widths );
		( res.modeGaps || [] ).forEach( ( g ) => out.unmapped.push( { ...row, value: JSON.stringify( g.draft ), reason: `${ g.gap }: ${ g.detail }`, ...( g.code ? { code: g.code } : {} ), modeWidths: g.widths, notInForce: notInForce( cal, g.widths ) } ) );
		return widths.filter( ( w ) => ! apart.includes( w ) );
	};
	// Rung 1: one value that does at every width what the draft does.
	const pool = [ ...new Set( [ ...[ ...widths ].reverse().map( ( w ) => raw[ w ] ), ...widths.flatMap( ( w ) => STANDS_FOR[ effs[ w ] ] ?? [] ), ...Object.values( effs ) ] ) ];
	for ( const cand of pool ) {
		if ( ! widths.every( ( w ) => effectOf( prop, cand, env( w ) ) === effs[ w ] ) ) {
			continue;
		}
		const res = ask( Object.fromEntries( widths.map( ( w ) => [ w, cand ] ) ) );
		if ( 'written' === res.status ) {
			return took( res, 'width-ladder', `the draft's ${ [ ...new Set( widths.map( ( w ) => raw[ w ] ) ) ].join( ' / ' ) } does the same as "${ cand }" at every width; written as that one value` );
		}
	}
	const values = Object.fromEntries( widths.map( ( w ) => [ w, keywordOf( effs[ w ] ) ] ) );
	// What the block paints on this element by default at each width, as an effect (null where calibration measured none).
	const base = Object.fromEntries( widths.map( ( w ) => {
		const b = defaultPaint( cal, slot, w, prop );
		return [ w, undefined === b ? null : effectOf( prop, b, env( w ) ) ];
	} ) );
	const differs = ( w ) => null !== base[ w ] && base[ w ] !== effs[ w ];
	const hasOwn = candidates( db, rec.name, prop, state ).some( ( r ) => undefined !== node.attributes?.[ r.attr_name ] );
	// The block's own default already does at every width what the draft does: nothing to write, and the row is settled.
	if ( ! varies && ! hasOwn && widths.every( ( w ) => null !== base[ w ] && ! differs( w ) ) ) {
		out.notes.push( `${ row.node } ${ rec.name }${ slot ? ` (${ slot })` : '' } ${ prop }: the block's own default paint (${ widths.map( ( w ) => `${ base[ w ] } at ${ w }` ).join( ', ' ) }) does what the draft's ${ [ ...new Set( widths.map( ( w ) => raw[ w ] ) ) ].join( ' / ' ) } does; nothing to write` );
		return widths;
	}
	// Rung 2: a tier-shaped setting painting the same element. A tie breaks as the resolver breaks it
	// (lib/resolve.mjs::ownElementSetting): a setting the DB ties to a named part of the block never competes for the
	// element's own paint with the one setting the DB ties to the element.
	const tiered = ownElementSetting( db, rec.name, candidates( db, rec.name, prop, state )
		.filter( ( r ) => [ 'tier_object', 'flat_sibling' ].includes( r.tier_shape ) && paints( cal, r.attr_name.replace( /(Tablet|Mobile)$/, '' ), slot ) ) );
	if ( ! varies && ! ( tiered.length && widths.some( differs ) ) ) {
		return false;
	}
	if ( tiered.length ) {
		const r = tiered[ 0 ];
		// A pin setting holds the edge a sticky element sticks to, never the keyword: the edge its offset names at each width, and no
		// write (the row stays) where the draft's sticky element names none.
		const sibs = Object.fromEntries( [ 'top', 'bottom' ].map( ( p ) => [ p, Object.fromEntries( widths.map( ( w ) => [ w, reads.widths?.[ w ]?.[ home.id ]?.styles?.[ p ] ] ) ) ] ) );
		const pin = pinEdges( r, blockSchema( rec.name )?.[ r.attr_name ], prop, Object.fromEntries( widths.map( ( w ) => [ TIER_OF[ w ], values[ w ] ] ) ), sibs );
		if ( pin?.error ) {
			return false;
		}
		pin && widths.forEach( ( w ) => ( values[ w ] = pin.tiers[ TIER_OF[ w ] ] ) );
		const tiers = {};
		let carried = null;
		for ( const w of [ ...widths ].reverse() ) {
			// A tier is written where the value changes, and where the block's own default for that device differs from the
			// draft's (a per-device default such as a column stack on mobile is an explicit value of its own).
			if ( values[ w ] !== carried || differs( w ) ) {
				tiers[ TIER_OF[ w ] ] = values[ w ];
				carried = values[ w ];
			}
		}
		// A box setting (padding, margin: one object of sides per device) is written through the resolver, which puts the
		// side's value into each device's box; a bare value per device would replace the box, so it is never written here.
		// A border object (one object of width, style and colour per device) is the same: the resolver puts the value into its
		// member of each device's object.
		const box = isBoxRow( r, cal.settings?.[ r.attr_name ] ) || !! borderMember( r, prop );
		if ( box ) {
			const draft = Object.fromEntries( widths.filter( ( w ) => undefined !== tiers[ TIER_OF[ w ] ] ).map( ( w ) => [ w, values[ w ] ] ) );
			const res = ask( draft );
			if ( 'written' === res.status ) {
				const held = borderMember( r, prop ) ? "a border object per device, so the draft's" : "a box per device, so the draft's";
				return took( res, 'width-ladder', `${ r.attr_name } holds ${ held } ${ widths.map( ( w ) => `${ values[ w ] } at ${ w }` ).join( ', ' ) } is written into each device's ${ borderMember( r, prop ) ? 'object' : 'box' }` );
			}
		}
		const writes = 'flat_sibling' === r.tier_shape
			? Object.entries( tiers ).map( ( [ t, value ] ) => ( { attr: siblings( db, rec.name, r.attr_name ).find( ( s ) => s.css_tier === t )?.attr_name, value, merge: 'replace' } ) )
			: [ { attr: r.attr_name, value: tiers, merge: 'deep' } ];
		if ( ! box && writes.every( ( w ) => w.attr ) && writes.every( ( w ) => holdsValue( db, rec.name, w.attr, w.value ) ) ) {
			return took( { writes, included: Object.fromEntries( widths.map( ( w ) => [ w, true ] ) ) }, 'width-ladder', `${ r.attr_name } holds a value per device, so the draft's ${ widths.map( ( w ) => `${ values[ w ] } at ${ w }` ).join( ', ' ) } is written there` );
		}
	}
	if ( ! varies ) {
		return false;
	}
	// Rung 3: the block's own breakpoint draws the narrow alternative.
	const own = ownBreakpoint( db, rec.name, collapse );
	const point = own ? node.attributes?.[ own ] : null;
	const distinct = [ ...new Set( widths.map( ( w ) => values[ w ] ) ) ];
	if ( own && Number.isFinite( point ) && 2 === distinct.length ) {
		const wide = values[ widths.at( -1 ) ];
		const split = widths.findIndex( ( w ) => values[ w ] === wide && widths.slice( widths.indexOf( w ) ).every( ( x ) => values[ x ] === wide ) );
		if ( split > 0 && widths[ split - 1 ] < point && point <= widths[ split ] ) {
			const res = ask( Object.fromEntries( widths.map( ( w ) => [ w, wide ] ) ) );
			if ( 'written' === res.status ) {
				return took( res, 'width-ladder', `the block draws its own narrow alternative under ${ own } = ${ point }px, so the setting holds the wide value ${ wide }` );
			}
		}
	}
	// Rung 4: a scoped @media rule. A block that paints nothing of this property by default may not render at all without a
	// resting value, so the setting takes the widest read width's value and the rules cover the other ranges only.
	const series = reads.sweep?.[ home.id ]?.[ prop ];
	const widest = widths.at( -1 );
	const resting = restingHeld( { widths, prop, state, raw: raw[ widest ], base: ( w ) => defaultPaint( cal, slot, w, prop ), hasSetting: hasOwn || candidates( db, rec.name, prop, state ).length > 0 } );
	const held = resting ? ask( Object.fromEntries( widths.map( ( w ) => [ w, raw[ widest ] ] ) ) ) : null;
	const holds = held && 'written' === held.status;
	// A text property of a root whose words its parts print is held by the part's setting (lib/fill-text-home.mjs).
	const words = textHome( { db, rec, node, reads, target, cal, prop, state } );
	if ( words ) {
		out.notes.push( `${ row.node } ${ rec.name } ${ prop }: the block's words sit in its parts, where ${ words } holds it; no rule on the root` );
		return widths;
	}
	// A part of a loop the draft draws alike in every copy is styled on every copy's class, not on the first copy's position
	// (lib/fill-loop-copy.mjs::copyClassSlot).
	const paint = paintsPart( cal, db, rec.name, prop, state, slot ) ? 'setting' : 'part';
	const cssSlot = copyClassSlot( { slot, target: home, prop, state, rec, cal, db, facts, rootComponent, paint } );
	// A computed track list is the pixel tracks the grid laid out at that width (`157.719px 157.719px`), which differ at every width the
	// grid is read at and at every step of the sweep. The rule states the tracks as proportions (`repeat(4, minmax(0, 1fr))`, lib/
	// normalise.mjs::tracksSetting, as the resolver holds them), so the steps are the draft's own (the column count changing).
	const tracks = 'grid-template-columns' === prop && ! state ? Object.fromEntries( widths.map( ( w ) => [ w, tracksSetting( raw[ w ] ) ] ) ) : null;
	const proportional = !! tracks && widths.every( ( w ) => tracks[ w ].value );
	const ruleValues = proportional ? Object.fromEntries( widths.map( ( w ) => [ w, tracks[ w ].value ] ) ) : values;
	const ruleSeries = proportional && series ? series.map( ( x ) => ( { ...x, value: tracksSetting( x.value ).value ?? x.value } ) ) : series;
	// Tracks stated as proportions are the rows' columns of a grid the draft flows by row (Fill reads no `grid-auto-flow`, and the
	// block's default instance flows by row too), so each rule also states `grid-auto-flow: row`: a block whose stylesheet flows its
	// grid by column from a width (a horizontal timeline from 768px) would otherwise lay every item in one row beside the tracks. A
	// draft that declares another flow at a width keeps the block's own.
	// A grid the draft declares as an auto-fill or auto-fit track list is followed at every width by that list itself, one rule over
	// every width (lib/fill-auto-tracks.mjs): the sampled windows put each flip of its column count within a sweep step of the draft's.
	const auto = 'grid-template-columns' === prop && ! state ? autoTrackList( { reads, target: home, widths } ) : null;
	const flowed = ( proportional || !! auto ) && widths.every( ( w ) => [ undefined, '', 'row' ].includes( reads.declared?.[ w ]?.[ home.id ]?.[ 'grid-auto-flow' ] ) );
	const companion = flowed ? 'grid-auto-flow: row;' : '';
	const css = auto && safeCss( prop, cssSlot, [ auto ] )
		? { ranges: [ { range: [ 0, Infinity ], value: auto } ], css: `&${ cssSlot ? ` ${ blockNamed( cssSlot, { block: rec.name, cal } ) }` : '' } { ${ prop }: ${ auto };${ companion ? ` ${ companion }` : '' } }`, snaps: [] }
		// The ranges are cut among every width the element is read at: a width the value is blank at has no rule, unless the
		// sweep states the property (it then knows the value between the read widths).
		: cssRules( { prop, slot: cssSlot, naming: { block: rec.name, cal }, state, widths, read: ruleSeries?.length ? widths : WIDTHS.filter( ( w ) => widths.includes( w ) || ( reads.widths?.[ w ]?.[ home.id ] && ! reads.widths[ w ][ home.id ].missing ) ), values: ruleValues, series: ruleSeries, skip: holds ? ruleValues[ widest ] : null, companion } );
	if ( ! css ) {
		return false;
	}
	if ( holds ) {
		commit( out, { rec, node, row, prop, res: held, how: 'width-ladder', note: `the block paints no ${ prop } by default, so the setting holds the widest width's ${ raw[ widest ] } and the @media rules cover the other widths` } );
	}
	for ( const s of css.snaps ) {
		const e = snapEntry( { scope, ref: row.node, snap: s, entries: [ ...entries, ...out.ledger ], date } );
		e && out.ledger.push( e );
	}
	const label = `Width ladder ${ prop }${ state ? ` (${ state })` : '' }: ${ css.ranges.map( ( s ) => `${ rangeText( s.range ) } ${ s.value }` ).join( ', ' ) }`;
	const puts = scopedCssPuts( node, { css: onRootClass( css.css, rec.name ), index: rec.index, why: `width ladder (${ prop })`, label } );
	for ( const x of puts ) {
		const { before, after } = setAttr( node, { attr: x.attr, value: x.value } );
		// `covers` and `readSlot` name the property and the element it was read on that the rule answers (`prop` is its label),
		// `state` the look it holds and `widths` the read widths it holds.
		out.writes.push( { node: row.node, index: rec.index, block: rec.name, slot: '', ...( row.slot ? { readSlot: row.slot } : {} ), prop: x.prop, covers: prop, ...( state ? { state } : {} ), attr: x.attr, before, after, widths: [ ...widths ], how: 'width-gate' } );
	}
	out.notes.push( `${ row.node } ${ rec.name }${ slot ? ` (${ slot })` : '' } ${ prop }: no setting holds ${ widths.map( ( w ) => `${ raw[ w ] } at ${ w }` ).join( ', ' ) }; written as ${ cssSlot !== slot ? `a rule on every copy (${ cssSlot }), ` : '' }${ holds ? `the setting at ${ widest }px and ` : '' }a scoped @media rule in Additional CSS (${ css.ranges.map( ( s ) => `${ rangeText( s.range ) } ${ s.value }` ).join( ', ' ) })` );
	return widths;
}
