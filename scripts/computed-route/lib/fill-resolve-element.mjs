// Fill resolution of one element (FR-47-4 step 2): every property that differs from what the element already shows,
// written through the resolver, with the not-plain, conflict and fluid records.
import { PSEUDO_PROPS, CONTEXT_PROPS } from '../../parity/lib/collect.mjs';
import { blockSchema, fluidForm, LOOSE } from './resolve.mjs';
import { isFormFieldBlock } from './db.mjs';
import { setAttr } from './tree.mjs';
import { usedValueTarget } from './solve-rows.mjs';
import { PROPS, READ_WIDTHS, TIE_PROPS } from './fill-read.mjs';
import { belowBreakpointReads } from './fill-width-gate.mjs';
import { sameAlignment } from './css-equivalence/keywords.mjs';
import { extraProps, usedValueDrafts, USED_VALUE } from './fill-declared.mjs';
import { FLUID_WIDTHS, SWEEP_WIDTHS } from './fill-values.mjs';
import { SGS_TIERS } from './sgs-breakpoints.mjs';
import { evaluateLength } from './length-expression.mjs';
import { INHERITED, resolveProperty, notPainted, undeclaredInitial, defaultPaint, gapPaintsNothing, cloneGapPaints, cloneGapBaseline, flexOnlyPaintsNothing, calibratedContext } from './fill-prop.mjs';
import { childHoldersFirst, draftParents, rootPartFor, unpairedPart, reaskWithoutRefused, statesInitialOnly, statesSize } from './fill-part-pairing.mjs';
import { gateFor, carriedFor, partSwitchFor } from './fill-fixture.mjs';
import { switchHeldBy } from './fill-switch-held.mjs';
import { fillEquivalent } from './fill-equivalents.mjs';
import { centredCell } from './fill-centred-line.mjs';
import { gapAsChildMargin, gapUnheld, heldByGapMargin } from './fill-gap-margin.mjs';
import { inlineTextarea } from './fill-own-part-looks.mjs';
import { packedGapDraft } from './fill-packed-gap.mjs';
import { compareDR } from './fill-confirm.mjs';
import { declaredTracks, genericFamily } from './normalise.mjs';
import { oneTrackWrite } from './fill-one-track.mjs';
import { autoBasisRead } from './fill-auto-basis.mjs';
import { elementContext } from './fill-held.mjs';
import { exactPaint, PX_TOL } from './css-equivalence/tolerance.mjs';
import { fillLayerBox } from './fill-layer-box.mjs';
import { competingWrite, rivalRow } from './fill-competing-write.mjs';
import { isInherited } from './css-families.mjs';
import { tokenWrites } from './fill-token-ref.mjs';
import { inheritsHome, wordsAllOwn, wordsReach } from './fill-text-home.mjs';
import { lineHeld } from './fill-item-lines.mjs';
import { normalKeywords, inlineBoxLineHeight } from './fill-normal-keywords.mjs';
import { gutterBaseline, sectionPadBaseline } from './fill-gutter.mjs';
import { linkLineResult, sweepResult } from './fill-underline-sweep.mjs';
import { BOX_LOOK, parentDrawsBox, ancestorPartHolds, capInsideHeld, rootTwinProps, rootDefersTo } from './fill-shared-element.mjs';
import { restoresDefault } from './fill-font-relative.mjs';
import { joinAxes } from './fill-gap-axes.mjs';
import { notInForce } from './fill-device-mode.mjs';
import { nodeItemPaint } from './fill-parent-item.mjs';
import { autoMargins, placedBy, pushedWidths, SELF_PROPS } from './fill-auto-centre.mjs';
import { GAP_PROPS, gapAgreement, pairedGap, textPartFirst, RADIUS_CORNERS, mergedRadius, valueText, json, alternateSlots, baselineFn, baselineSourceFn, equalBaseline, ledgerView, gapTarget, draftOf, recordDisplay } from './fill-resolve-state.mjs';
import { reachesChildren } from './fill-parent-preset.mjs';
import { recordPartPaint } from './fill-part-inherit.mjs';
import { echoFollowers, colourEcho, holdEchoedColour, echoRecord } from './fill-colour-echo.mjs';
import { sizeByInk, insetByInk, tileIsOwnPart, drawnAttributes } from './fill-glyph-ink.mjs';
import { INLINE_LEVEL } from './fill-inline-box.mjs';
import { keepsThroughHost } from './fill-state-reach.mjs';

// Whether a resolver result writes only settings calibration measured painting `slot` itself (not ones that only reach it).
const writesOwnSlot = ( res, cal, slot ) => 'written' === res?.status && res.writes.length > 0 && res.writes.every( ( w ) => {
	const c = cal?.settings?.[ w.attr ];
	return !! c && ( c.slots || [ c.slot ] ).some( ( p ) => 'string' === typeof p && LOOSE( p ) === LOOSE( slot ) );
} );

// The Automatic line height is held in the setting's unit companion (`<setting>Unit` 'normal', lib/resolve.mjs). Every rule that
// judges a write (which part a setting paints, what it reaches, which of two elements it belongs to) knows the setting, never the
// companion, so a lone Automatic write is judged as `normal` on the setting itself and `heldAs` puts it on the companion when it is saved.
export const automaticLine = ( res ) => ( 1 === res?.writes?.length && res.writes[ 0 ].unit && 'normal' === res.writes[ 0 ].value
	? { ...res, writes: [ { ...res.writes[ 0 ], attr: res.writes[ 0 ].attr.replace( /Unit$/, '' ), unit: undefined, automatic: true } ] }
	: res );
export const heldAs = ( w, attributes = {}, writes = [] ) => {
	if ( w.automatic ) {
		return [ { attr: `${ w.attr }Unit`, value: 'normal', merge: 'replace', unit: true, of: w.attr } ];
	}
	// A stated line height replaces an Automatic one, which a block draws before any number.
	return /lineheight$/i.test( w.attr ) && 'normal' === attributes[ `${ w.attr }Unit` ] && ! writes.some( ( x ) => x.attr === `${ w.attr }Unit` ) ? [ w, { attr: `${ w.attr }Unit`, value: '', merge: 'replace', unit: true, of: w.attr } ] : [ w ];
};

// Writes one resolver result into the node, recording each change. Returns the number of settings changed. `slot` is the
// element the setting sits on; `res.readSlot`, when it differs, the element the value was read on (a property read on the
// root carried to a setting on an inner element), kept on the row as `readSlot` so the read stays answered. A row's
// `widths` are the tiers it changes; `res.answers`, every read width the result leaves showing the draft's value (a
// A unit companion with no value to qualify: the pass writes no value setting and the node holds none, so the unit alone
// prints nothing and is not written; `normal` (the Automatic line height) is a value by itself.
export const loneUnit = ( w, writes, attributes ) => !! w.unit && 'normal' !== w.value && ! writes.some( ( v ) => ! v.unit ) && undefined === attributes?.[ w.attr.replace( /Unit$/, '' ) ];

// width the resolver left out already shows it, or takes it from a wider tier), kept on the row as `answers`.
export function apply( st, rec, ref, target, prop, res, slot ) {
	const node = st.flat[ rec.index ];
	const widths = Object.keys( res.included || {} ).map( Number );
	const from = { ...( undefined !== res.readSlot && res.readSlot !== slot ? { readSlot: res.readSlot } : {} ), ...( res.answers ? { answers: res.answers } : {} ) };
	let changed = 0;
	for ( const w of res.writes.flatMap( ( x ) => heldAs( x, node.attributes, res.writes ) ) ) {
		if ( ! w.of && loneUnit( w, res.writes, node.attributes ) ) {
			continue;
		}
		if ( json( w.value ) === json( node.attributes?.[ w.attr ] ) ) {
			settled( st, rec, ref, { slot, ...from, property: prop, value: json( w.value ), widths: res.answers || widths, reason: 'already-set', attr: w.attr, detail: `${ w.attr } already holds this value in the tree` } );
			continue;
		}
		// One setting reaching several parts holds one value: the value read at its own part stands, and a different value read at
		// another part it reaches is reported, never written over it (lib/fill-competing-write.mjs).
		const own = st.calFor( rec.name, rec )?.settings?.[ w.of ?? w.attr ]?.slot;
		const rival = competingWrite( { writes: st.out.writes, node: ref, attr: w.attr, value: w.value, slot, own, inherited: isInherited( prop ) } );
		const row = rival.write && ! rival.lost ? null : rivalRow( { rival, node: ref, block: rec.name, attr: w.attr, prop, value: w.value, slot } );
		row && st.out.unmapped.push( row );
		if ( ! rival.write ) {
			continue;
		}
		const { before, after } = setAttr( node, w );
		changed++;
		st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot, ...from, prop, attr: w.attr, before, after, widths, how: res.how, ...( w.unit ? { unit: true } : {} ), ...( res.restores ? { restores: true } : {} ) } );
		// The switch the fixture turned on for this setting (childIconShowBackground for childIconBackground).
		const gate = gateFor( st, rec.name, st.calFor( rec.name, rec ), blockSchema( rec.name ), w.attr, node.attributes );
		if ( gate ) {
			const g = setAttr( node, { attr: gate, value: true } );
			changed++;
			st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot, prop: '(switch)', attr: gate, before: g.before, after: g.after, widths: [], how: 'fixture-switch' } );
		}
		// The companion values the fixture lists for this setting (widthType custom for customWidth).
		for ( const [ name, value ] of Object.entries( carriedFor( st, rec.name, w.attr, node.attributes ) || {} ) ) {
			const c = setAttr( node, { attr: name, value } );
			changed++;
			st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot, prop: '(switch)', attr: name, before: c.before, after: c.after, widths: [], how: 'fixture-carry' } );
		}
		// The switch that draws the part this setting paints (itemOrnament index for a row number's colour and font).
		for ( const [ name, value ] of Object.entries( partSwitchFor( st, rec.name, blockSchema( rec.name ), w.attr, node.attributes ) || {} ) ) {
			const c = setAttr( node, { attr: name, value } );
			changed++;
			st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot, prop: '(switch)', attr: name, before: c.before, after: c.after, widths: [], how: 'fixture-part-switch' } );
		}
	}
	return changed;
}

const TIER_KEYS = [ 'desktop', 'tablet', 'mobile' ];
const TIER_WIDTH = { mobile: 375, tablet: 768, desktop: 1440 };
// The tiers a width shows, nearest first: a tier left empty shows the next wider one.
const chainAt = ( w ) => ( w < 768 ? [ 'mobile', 'tablet', 'desktop' ] : w < 1024 ? [ 'tablet', 'desktop' ] : [ 'desktop' ] );

// The read widths a written result leaves showing the draft's value (`answers`): a width answers when the tier it shows is
// one the result writes and the draft value that tier holds (its own width's) paints the same as the draft there, or when
// no written tier reaches it (the resolver judged that it already shows the value). A Tablet or Mobile sibling holds its
// tier; any other plain value holds every width. A fluid value answers every width it was fitted to.
export function answeredWidths( prop, draft, res ) {
	const widths = Object.keys( draft ).map( Number );
	if ( [ 'clamp', 'declared-fluid', 'declared-device' ].includes( res.how ) ) {
		return widths;
	}
	const held = new Set();
	for ( const w of ( res.writes || [] ).filter( ( x ) => ! x.unit ) ) {
		if ( isObj( w.value ) && TIER_KEYS.some( ( k ) => k in w.value ) ) {
			TIER_KEYS.filter( ( k ) => undefined !== w.value[ k ] && '' !== w.value[ k ] ).forEach( ( k ) => held.add( k ) );
		} else {
			held.add( /Tablet$/.test( w.attr ) ? 'tablet' : /Mobile$/.test( w.attr ) ? 'mobile' : 'desktop' );
		}
	}
	return widths.filter( ( w ) => {
		const tier = chainAt( w ).find( ( t ) => held.has( t ) );
		const from = tier ? TIER_WIDTH[ tier ] : null;
		const source = null === from ? undefined : res.included?.[ from ] ?? draft[ from ];
		return undefined === source || from === w || exactPaint( prop, draft[ w ], source );
	} );
}

export function unmapped( st, rec, ref, row ) {
	st.out.unmapped.push( { node: ref, block: rec.name, slot: '', ...row } );
}

// A value read that ends with nothing to write and nothing unwritten (lib/fill-report.mjs::SETTLED names the reasons), with
// the read widths it answers (`widths`). A throwaway state (lib/fill-row-lift.mjs::readCopy) starts its own list, which
// the row lift carries onto the icon it read.
export function settled( st, rec, ref, row ) {
	( st.out.settled ??= [] ).push( { node: ref, block: rec.name, slot: '', ...row } );
}

// Which element of a node wrote each of its settings this run: node -> Map( attr -> { from: the target's slot, prop,
// direct: the setting sits on that element, words, unstyled: the read stated only the property's initial value, value } ). Keyed by the node object, so a throwaway copy
// (lib/fill-row-lift.mjs::readCopy) keeps its own.
const OWNERS = new WeakMap();
const owners = ( st, rec ) => {
	const node = st.flat[ rec.index ];
	OWNERS.has( node ) || OWNERS.set( node, new Map() );
	return OWNERS.get( node );
};

// The element that wrote a setting of the node this run: { from, prop, direct, value }, or undefined.
export const ownerOf = ( node, attr ) => OWNERS.get( node )?.get( attr );

// Records the element that wrote a setting; a write that left the value as it was keeps the earlier writer.
export function recordOwner( st, rec, target, prop, attr, direct, words = false, unstyled = false ) {
	const value = st.flat[ rec.index ].attributes?.[ attr ];
	const prior = owners( st, rec ).get( attr );
	if ( ! prior || json( prior.value ) !== json( value ) ) {
		owners( st, rec ).set( attr, { from: target.slot, prop, direct, words, unstyled, value } );
	}
}

const isObj = ( v ) => v && 'object' === typeof v && ! Array.isArray( v );

// The places (`mobile`, `tablet.top`) where two values of one setting both say something and differ.
export function clashes( a, b, at = '' ) {
	if ( isObj( a ) && isObj( b ) ) {
		return Object.keys( b ).filter( ( k ) => k in a ).flatMap( ( k ) => clashes( a[ k ], b[ k ], at ? `${ at }.${ k }` : k ) );
	}
	return json( a ) === json( b ) ? [] : [ at || 'every tier' ];
}

// Whether a write goes ahead over what another element of the node already wrote to the same setting (a property read
// on the root carried to the setting on an inner element, lib/fill-resolve-state.mjs::alternateSlots, beside that
// element's own reading). Where the two values differ, the element the setting sits on wins over one carried from
// another element, and the part holding the words a text setting shows (words: lib/fill-text-home.mjs::wordsReach) wins over
// both; between two of the same kind the first stays. A read that states only the property's initial value (`unstyled`:
// a picture box's `aspect-ratio: auto` around the picture that states `3 / 2`) is no evidence beside another element's stated
// value, so the stated value stays whichever element it came from, never the initial one. The value not kept is a conflict
// row naming both: one setting is never overwritten silently.
export function ownerKeeps( st, rec, ref, target, prop, w, settingSlot, words = false, unstyled = false ) {
	const prior = owners( st, rec ).get( w.attr );
	const at = prior && prior.from !== target.slot ? clashes( prior.value, w.value ) : [];
	if ( ! at.length ) {
		return true;
	}
	const here = { from: target.slot, prop, direct: target.slot === settingSlot, words, unstyled, value: w.value };
	const rank = ( o ) => ( o.words ? 2 : o.direct ? 1 : 0 );
	const bare = !! here.unstyled !== !! prior.unstyled;
	const [ keep, drop ] = bare ? ( here.unstyled ? [ prior, here ] : [ here, prior ] ) : rank( here ) > rank( prior ) ? [ here, prior ] : [ prior, here ];
	const where = ( o ) => `${ o.prop } ${ json( o.value ) } read on ${ '' === o.from ? 'the root' : o.from }`;
	const why = bare ? 'the value an element states over one that shows only the property\'s initial value' : rank( keep ) === rank( drop ) ? 'the first value' : keep.words ? 'the value of the words it shows' : 'the value of the element it sits on';
	unmapped( st, rec, ref, { slot: drop.from, property: drop.prop, value: json( drop.value ), reason: `conflict: ${ w.attr } (one setting, two elements): ${ where( drop ) } differs from ${ where( keep ) } at ${ at.join( ', ' ) }; the setting keeps ${ why }` } );
	return keep === here;
}

// One element's properties at one slot, every one that differs. layer: '::before' | '::after' for a painted pseudo layer. pass: null
// for every property, 'inherited' for the inherited text properties alone (lib/calibrate-props.mjs::INHERITED), which a part
// judged ahead of its turn gives the parts below it (lib/fill-resolve.mjs::fillTree), or 'rest' for the others, which that
// part's turn then judges, so a pass answers each property once.
export function fillElement( st, rec, ref, cal, target, snaps, layer = null, pass = null ) {
	const inPass = ( p ) => ! pass || ( 'inherited' === pass ) === INHERITED.includes( p );
	// A part drawn only below the block's own breakpoint takes its read at every tier up to the one holding that breakpoint.
	const drawn = snaps;
	snaps = belowBreakpointReads( { db: st.db, block: rec.name, attributes: st.flat[ rec.index ]?.attributes, snaps, readWidths: READ_WIDTHS } );
	// A width the read is carried to also carries what the draft's code declares there (a declared height is the draft's value, a
	// used size is none): the declared read of the width the snap was copied from. A local value: `st` stays the run's one state
	// object, so what is recorded on it here (st.shownColour, st.hopRows, st.sweeps, st.autoMargins) reaches the passes after.
	const declaredAll = { ...st.reads.declared };
	for ( const w of Object.keys( snaps ).filter( ( k ) => ! ( k in drawn ) ) ) {
		const from = Object.keys( drawn ).find( ( k ) => drawn[ k ] === snaps[ w ] );
		declaredAll[ w ] = { ...declaredAll[ w ], [ target.id ]: st.reads.declared?.[ from ]?.[ target.id ] };
	}
	// A flex item's `auto` basis beside a declared width is that width, where a setting paints the basis (lib/fill-auto-basis.mjs).
	const basis = layer ? null : autoBasisRead( { reads: st.reads, cal, rec, target, snaps, declared: declaredAll } );
	if ( basis ) {
		snaps = basis.snaps;
		Object.assign( declaredAll, basis.declared );
	}
	const slot = `${ target.slot }${ layer || '' }`;
	// Fill's list without the context reads (direction, column-count, column-width: read so canon() and the equivalence
	// rules can judge a value) and the tie reads (TIE_PROPS: read so the resolver can break a tie), never written from the
	// computed read, so they stay only in the element's other properties the resolver judges with, `allDrafts`); beyond
	// it, every property the code declares on the element at a read width (FR-48-8), a declared column-count among them.
	const own = PROPS.filter( ( p ) => ! CONTEXT_PROPS.has( p ) && ! TIE_PROPS.includes( p ) );
	const extra = layer ? [] : [ ...new Set( READ_WIDTHS.flatMap( ( w ) => Object.keys( extraProps( declaredAll?.[ w ]?.[ target.id ], own ) ) ) ) ].sort();
	const ids = layer ? PSEUDO_PROPS.filter( ( p ) => 'content' !== p ) : [ ...own, ...extra ];
	// The element's context per width for canon() (lib/fill-held.mjs::elementContext); a painted layer is judged without one.
	const contextAt = ( w ) => ( layer ? {} : elementContext( st, rec, target, w ) );
	// A block's layout setting describes the element laying out its children: a draft wrapper around a grid reads as the grid.
	// A flex container's `justify-content: normal` lays its items out from the main-start edge (CSS Box Alignment 3 §5.1, the
	// equivalence css-equivalence/keywords.mjs::alignmentCanon holds): the `flex-start` a block setting holds (its settings hold no `normal`,
	// and a narrower tier returning to the start edge after a centred desktop tier would otherwise write nothing and keep the centring).
	// Where the block's own default already paints that edge, the read is the default's own text, so the draft equals the default and
	// writes nothing.
	const widthOf = ( s ) => Object.keys( snaps ).find( ( k ) => snaps[ k ] === s );
	const startEdge = ( s, p, v ) => {
		const dflt = defaultPaint( cal, target.slot, Number( widthOf( s ) ), p );
		const ctx = { display: s.layoutDisplay, 'flex-direction': s.styles?.[ 'flex-direction' ], 'flex-wrap': s.styles?.[ 'flex-wrap' ] };
		return undefined !== dflt && sameAlignment( p, v, dflt, ctx ) ? dflt : 'flex-start';
	};
	// The layout model is the inner element's, the box level the element's own: a block-level frame round an `inline-flex` lane is
	// `flex`, so the frame is never read as shrinking to its content.
	const boxDisplay = ( s ) => ( INLINE_LEVEL.test( String( s.styles?.display ?? '' ).trim() ) ? s.layoutDisplay : s.layoutDisplay.replace( /^inline-/, '' ) );
	const valueAt = ( s, p ) => ( layer ? s.pseudo?.[ layer ]?.[ p ] : ( 'display' === p && '' === target.slot && /(flex|grid)$/.test( s.layoutDisplay || '' ) ? boxDisplay( s ) : ( 'justify-content' === p && 'normal' === s.styles?.[ p ] && /(^|-)flex$/.test( s.layoutDisplay || '' ) ? startEdge( s, p, 'normal' ) : s.styles?.[ p ] ) ) );
	const fontPx = Object.fromEntries( Object.entries( snaps ).map( ( [ w, s ] ) => [ w, parseFloat( s.styles?.[ 'font-size' ] ) ] ).filter( ( [ , v ] ) => v ) );
	// A value that paints nothing at a width (lib/fill-prop.mjs::notPainted: a gap on a box laying out no flex or grid items,
	// an outline or border side with no width, a decoration with no line, a 0s transition) is left out there and recorded
	// as a settled row with its reason (notPaintedWhy), never dropped silently. A value left to the block's own layout because it
	// is the initial value nothing declares is kept in `initials`: it writes nothing, but it still tells two layout settings' values
	// apart when nothing else does (lib/resolve.mjs::resolveDiscovered).
	const initials = {};
	const allDrafts = Object.fromEntries( ( layer ? ids : [ ...new Set( [ ...ids, ...CONTEXT_PROPS, ...TIE_PROPS ] ) ] ).map( ( p ) => [ p, Object.fromEntries( Object.entries( draftOf( snaps, ( s ) => valueAt( s, p ) ) ).filter( ( [ w ] ) => {
		if ( layer ) {
			return true;
		}
		// A root's flex-item value is judged against what its parent block paints on every child (lib/fill-parent-item.mjs).
		const item = '' === target.slot ? nodeItemPaint( st.nodes, st.calFor, rec, p, Number( w ) ) : undefined;
		if ( undeclaredInitial( p, valueAt( snaps[ w ], p ), declaredAll?.[ w ]?.[ target.id ] ?? null, item ?? defaultPaint( cal, target.slot, Number( w ), p ) ) ) {
			inPass( p ) && settled( st, rec, ref, { slot, property: p, value: String( valueAt( snaps[ w ], p ) ), widths: [ Number( w ) ], reason: 'not-painted', detail: `at ${ w }: ${ p } is its initial value, nothing in the draft's code declares it and the block's own default look paints the same, so the block's own layout stands` } );
			( initials[ p ] ??= {} )[ w ] = valueAt( snaps[ w ], p );
			return false;
		}
		if ( ! notPainted( p, snaps[ w ].styles || {}, snaps[ w ] ) ) {
			return true;
		}
		// A gap the draft's box paints nothing on is still the 0 the clone block must be told where its own layout paints a gap, but only
		// where the draft's box lays out two or more children that sit with no gap between them: a box with fewer says nothing about
		// the spacing of the clone's children (a breadcrumb's link, read as the item, holds one child where the clone's item holds the
		// link and its separator, spaced by the very gap the draft's own row paints).
		if ( cloneGapPaints( cal, target.slot, Number( w ), p ) && ! ( Number.isInteger( snaps[ w ].layoutChildren ) && snaps[ w ].layoutChildren < 2 ) ) {
			return true;
		}
		inPass( p ) && settled( st, rec, ref, { slot, property: p, value: String( valueAt( snaps[ w ], p ) ), widths: [ Number( w ) ], reason: 'not-painted', detail: `at ${ w }: ${ notPaintedWhy( p, snaps[ w ].styles || {}, snaps[ w ] ) }` } );
		return false;
	} ) ) ] ) );
	const gapProp = {};
	// The gap axes settled as equal to the default, for the other axis's write of a setting both share (lib/fill-gap-axes.mjs).
	const gapEqual = {};
	// The side margins the draft's box leaves room for (lib/fill-auto-centre.mjs): written as `auto` on the root, never settled as the used size.
	const autoM = layer || 'inherited' === pass ? null : autoMargins( { st, rec, target, snaps, cal } );
	autoM && '' === target.slot && ( ( st.autoMargins ??= new Map() ).set( target.id, autoM ), ( st.autoHeld ??= new Map() ).set( target.id, { 'margin-left': new Set(), 'margin-right': new Set(), 'margin-top': new Set(), 'margin-bottom': new Set() } ) );
	// Four equal corner radii are read as the one `border-radius` they make, unless the ledger decides one of the corners.
	const radius = layer ? null : mergedRadius( allDrafts );
	const merged = radius && ! RADIUS_CORNERS.some( ( c ) => {
		const v = ledgerView( st, rec, ref, c, allDrafts[ c ], layer );
		return v.held.length || v.rules.length;
	} );
	if ( merged ) {
		allDrafts[ 'border-radius' ] = radius;
		RADIUS_CORNERS.forEach( ( c ) => delete allDrafts[ c ] );
	}
	// A decorative layer's stacking, anchor and sides-drawn size are written from the code the applier shares (lib/layer-box.mjs).
	const boxed = layer || 'inherited' === pass ? new Set() : fillLayerBox( { st, rec, ref, target, snaps, apply } );
	// A block reading the element its parent reads leaves the box look to the parent (lib/fill-shared-element.mjs).
	const parentBox = ! layer && parentDrawsBox( st, rec, target );
	// The padding a block above already wrote on its part round this element (lib/fill-shared-element.mjs::ancestorPartHolds).
	const aboveHolds = layer ? new Map() : ancestorPartHolds( st, rec, target );
	// A part read at the node's own draft element reads only what the part's settings paint (lib/fill-shared-element.mjs::rootTwinProps).
	const twin = layer ? null : rootTwinProps( cal, rec, target );
	// A part that reads only the properties it names (`only`) judges its settings against those alone: the element's other sizes are its shape's.
	const only = target.only?.length ? new Set( target.only ) : null;
	const defers = layer ? null : rootDefersTo( cal, rec, target );
	// A holder part read at the element another part of the node is read at (the burger's bar stack, drawn as the button itself) reads only
	// the layout of the parts it holds (lib/part-derive.mjs::deriveSlotTargets); the part keeps the rest of the box.
	const heldOut = layer || ! target.sharedWith || ! only ? null : only;
	// A link drawn with no line whose underline grows on hover is the block's `sweep` underline (lib/fill-underline-sweep.mjs): the
	// one write answers its text-decoration-line, and the gradient it grows from is the setting's own, so it is left out below.
	const found = layer || 'inherited' === pass ? null : sweepResult( { db: st.db, cal, block: rec.name, slot, snaps, reads: { ...st.reads, declared: declaredAll }, id: target.id } );
	// The write goes through the same owner check as every other write: a setting another element of the block already wrote
	// with another value is a conflict row, not replaced. Only a sweep whose write is kept holds the looks below: a setting never
	// written holds nothing.
	const kept = found ? found.writes.filter( ( w ) => ownerKeeps( st, rec, ref, target, 'text-decoration-line', w, found.slot ) ) : [];
	const sweep = kept.length ? { ...found, writes: kept } : null;
	if ( sweep ) {
		( st.sweeps ??= new Map() ).set( target.id, sweep );
		apply( st, rec, ref, target, 'text-decoration-line', { ...sweep, readSlot: slot, answers: Object.keys( sweep.included ).map( Number ) }, sweep.slot );
		kept.forEach( ( w ) => recordOwner( st, rec, target, 'text-decoration-line', w.attr, target.slot === sweep.slot ) );
	}
	// A block whose draft underlines its links and not itself: the line is the link underline setting's, never the block's own.
	const linked = sweep || layer || 'inherited' === pass ? null : linkLineResult( { db: st.db, cal, block: rec.name, slot, snaps } );
	const links = linked && ownerKeeps( st, rec, ref, target, 'text-decoration-line', linked.writes[ 0 ], linked.slot ) ? linked : null;
	if ( links ) {
		apply( st, rec, ref, target, 'text-decoration-line', { ...links, readSlot: slot, answers: Object.keys( links.included ).map( Number ) }, links.slot );
		recordOwner( st, rec, target, 'text-decoration-line', links.writes[ 0 ].attr, target.slot === links.slot );
	}
	// The line a sweep grows on a painted ::before or ::after is the setting's own: its looks are settled, not written by another setting.
	const swept = layer ? st.sweeps?.get( target.id ) : null;
	if ( swept?.kinds?.includes( 'layer' ) ) {
		for ( const p of PSEUDO_PROPS.filter( ( x ) => 'content' !== x ) ) {
			const perWidth = draftOf( snaps, ( s ) => s.pseudo?.[ layer ]?.[ p ] );
			Object.keys( perWidth ).length && settled( st, rec, ref, { slot, property: p, value: valueText( perWidth ), widths: Object.keys( perWidth ).map( Number ), reason: 'held-by-setting', detail: `${ swept.writes[ 0 ].attr } sweep draws this line (its ${ layer } grows on hover)` } );
		}
		return;
	}
	for ( const prop of merged ? [ ...ids.filter( ( p ) => ! RADIUS_CORNERS.includes( p ) ), 'border-radius' ] : ids ) {
		if ( ! inPass( prop ) || boxed.has( prop ) ) {
			continue;
		}
		if ( links && 'text-decoration-line' === prop ) {
			settled( st, rec, ref, { slot, property: prop, value: valueText( allDrafts[ prop ] || {} ), widths: Object.keys( allDrafts[ prop ] || {} ).map( Number ), reason: 'held-by-setting', detail: `the draft underlines the links and not the block: ${ links.writes[ 0 ].attr } holds the line` } );
			continue;
		}
		if ( sweep && ( 'text-decoration-line' === prop || 'background-image' === prop ) ) {
			settled( st, rec, ref, { slot, property: prop, value: valueText( allDrafts[ prop ] || {} ), widths: Object.keys( allDrafts[ prop ] || {} ).map( Number ), reason: 'held-by-setting', detail: `${ sweep.writes[ 0 ].attr } sweep draws this underline (its line and the gradient it grows from)` } );
			continue;
		}
		if ( defers?.props.has( prop ) && allDrafts[ prop ] && Object.keys( allDrafts[ prop ] ).length ) {
			settled( st, rec, ref, { slot, property: prop, value: valueText( allDrafts[ prop ] ), widths: Object.keys( allDrafts[ prop ] ).map( Number ), reason: 'part-held', detail: `this draft element is the block's ${ defers.slot } too, whose settings paint ${ prop } and no root setting does: read there once` } );
			continue;
		}
		if ( heldOut && ! heldOut.has( prop ) && allDrafts[ prop ] && Object.keys( allDrafts[ prop ] ).length ) {
			settled( st, rec, ref, { slot, property: prop, value: valueText( allDrafts[ prop ] ), widths: Object.keys( allDrafts[ prop ] ).map( Number ), reason: 'part-held', detail: `this draft element is the block's ${ target.sharedWith } too, which holds ${ prop }; "${ target.slot }" holds only the layout of the parts inside it` } );
			continue;
		}
		if ( twin && ! twin.has( prop ) && allDrafts[ prop ] && Object.keys( allDrafts[ prop ] ).length ) {
			settled( st, rec, ref, { slot, property: prop, value: valueText( allDrafts[ prop ] ), widths: Object.keys( allDrafts[ prop ] ).map( Number ), reason: 'root-held', detail: `this draft element is the block's root too, and no setting of ${ target.slot } paints ${ prop }: the root target reads it once` } );
			continue;
		}
		if ( aboveHolds.has( prop ) && allDrafts[ prop ] && Object.keys( allDrafts[ prop ] ).length ) {
			const by = aboveHolds.get( prop );
			settled( st, rec, ref, { slot, property: prop, value: valueText( allDrafts[ prop ] ), widths: Object.keys( allDrafts[ prop ] ).map( Number ), reason: 'parent-held', detail: `${ by.block } ${ by.ref } wrote this draft element's ${ prop } on its part "${ by.slot }" (${ by.attr }), a box round this block, so writing it here too would double it` } );
			continue;
		}
		if ( parentBox && BOX_LOOK.test( prop ) && allDrafts[ prop ] && Object.keys( allDrafts[ prop ] ).length ) {
			settled( st, rec, ref, { slot, property: prop, value: valueText( allDrafts[ prop ] ), widths: Object.keys( allDrafts[ prop ] ).map( Number ), reason: 'parent-held', detail: `the parent block reads this draft element too, and draws its box look once` } );
			continue;
		}
		let draft = allDrafts[ prop ];
		const capped = 'max-width' === prop && ! layer ? capInsideHeld( st, rec, target, snaps, draft ) : null;
		if ( capped ) {
			draft = capped.draft;
			settled( st, rec, ref, { slot, property: prop, value: valueText( allDrafts[ prop ] ), widths: Object.keys( capped.cut ).map( Number ), reason: 'parent-held', cut: capped.cut, detail: `the draft's one box holds this cap and its side padding, and a block above holds that padding round this block: the cap here is ${ valueText( draft ) }` } );
		}
		// The widths the element was read at: a row naming a value at fewer of them says which (lib/fill-resolve-state.mjs::valueText).
		// A property the draft's code declares at some widths only (a touch strip's photo height) has a value at those widths alone,
		// and a plain value would claim every width the element was read at.
		const elementReadAt = READ_WIDTHS.filter( ( w ) => { const at = st.reads.widths?.[ w ]?.[ target.id ]; return at && ! at.missing; } );
		const readAt = elementReadAt.length ? elementReadAt : Object.keys( draft );
		const rowText = ( d ) => valueText( d, readAt );
		let rendered = null;
		let notPlain = [];
		let notPlainDeclared = {};
		// A 0s transition duration the draft never declares is the CSS initial value, not a design value (lib/fill-prop.mjs::
		// notPainted). It stays among the element's other draft properties (`allDrafts`, the context the resolver breaks ties
		// with) and is left out of what is resolved here, as a settled row.
		if ( ! layer && 'transition-duration' === prop ) {
			draft = { ...draft };
			for ( const w of Object.keys( draft ) ) {
				const declaredHere = declaredAll?.[ w ]?.[ target.id ] ?? null;
				if ( notPainted( prop, snaps[ w ].styles || {}, snaps[ w ], declaredHere ) ) {
					settled( st, rec, ref, { slot, property: prop, value: String( draft[ w ] ), widths: [ Number( w ) ], reason: 'not-painted', detail: `at ${ w }: ${ notPaintedWhy( prop, snaps[ w ].styles || {}, snaps[ w ], declaredHere ) }` } );
					delete draft[ w ];
				}
			}
		}
		if ( ! Object.keys( draft ).length ) {
			continue;
		}
		// A border on a repeated item's edge that the node's Separators setting draws as the draft's line is settled as written there
		// (lib/fill-item-lines.mjs), so the item's own border setting never draws a second one.
		const lineDrawn = ! layer ? lineHeld( { node: st.flat[ rec.index ], slot: target.slot, draft: target.finder?.tpl, property: prop, stated: draft } ) : null;
		if ( lineDrawn ) {
			settled( st, rec, ref, { slot, property: prop, value: valueText( draft ), widths: Object.keys( draft ).map( Number ), reason: 'held-by-setting', detail: `${ lineDrawn.attr } draws the draft's item line (the Separators setting)` } );
			continue;
		}
		// A look a part switch draws onto this part (the circle round a trailing icon) is held by the look part's settings.
		const switched = ! layer ? switchHeldBy( { cal, block: rec.name, attributes: st.flat[ rec.index ]?.attributes, slot: target.slot, prop } ) : null;
		if ( switched ) {
			settled( st, rec, ref, { slot, property: prop, value: valueText( draft ), widths: Object.keys( draft ).map( Number ), reason: 'held-by-setting', detail: `${ switched.attr } draws the draft's look here, since ${ switched.switch } is on` } );
			continue;
		}
		// Spacing ownership (step 3): the parent's gap and the children's margins follow the rendered gaps.
		if ( ! layer && target.id === gapTarget( st, rec )?.id && GAP_PROPS.includes( prop ) && st.gapSet.has( `${ rec.index }|${ prop }` ) ) {
			draft = { ...draft, ...Object.fromEntries( Object.entries( st.gapSet.get( `${ rec.index }|${ prop }` ) ).filter( ( [ w ] ) => undefined !== draft[ w ] ) ) };
		}
		// A row of the block whose items the draft groups differently takes the gap its items show packed together (lib/fill-packed-gap.mjs).
		if ( ! layer && GAP_PROPS.includes( prop ) && target.id !== gapTarget( st, rec )?.id ) {
			const packed = packedGapDraft( { st, rec, target, prop, draft, drafts: allDrafts } );
			packed.changed.forEach( ( c ) => st.out.notes?.push( `${ ref } ${ rec.name } ${ slot } ${ prop }: ${ c.width }px writes ${ c.to }, the gap between ${ c.between.join( ' and ' ) } as the draft draws them, not the row's declared ${ c.from }` ) );
			packed.kept.forEach( ( k ) => st.out.notes?.push( `${ ref } ${ rec.name } ${ slot } ${ prop }: ${ k.width }px keeps the declared ${ k.declared }: ${ k.reason }` ) );
			draft = packed.draft;
		}
		const owned = ! layer && '' === target.slot ? st.margins.get( rec.index ) : null;
		if ( owned && /^margin-(top|right|bottom|left)$/.test( prop ) ) {
			draft = { ...draft, ...Object.fromEntries( Object.entries( owned ).filter( ( [ w, sides ] ) => sides.includes( prop ) && undefined !== draft[ w ] ).map( ( [ w ] ) => [ w, '0px' ] ) ) };
		}
		// A block placed inside a wrapper nothing writes takes the draft's gap below it as its margin (lib/fill-gap-margin.mjs::gapUnheld).
		// A textarea the draft leaves inline-block makes the room under itself (lib/fill-own-part-looks.mjs::inlineTextarea): no margin.
		const roomless = ! layer ? inlineTextarea( { reads: st.reads, targets: rec.targets } ) : [];
		const roomed = roomless.length ? { ...st, margins: new Map( [ ...st.margins, [ rec.index, { ...st.margins.get( rec.index ), ...Object.fromEntries( roomless.map( ( w ) => [ w, [ ...( st.margins.get( rec.index )?.[ w ] ?? [] ), 'margin-bottom' ] ] ) ) } ] ] ) } : st;
		draft = ! layer ? gapUnheld( roomed, rec, target, prop, draft ) : draft;
		// A gap between stacked children that no child's own margin explains lands on the child above (lib/fill-spacing.mjs::carriedGaps).
		const carried = ! layer && '' === target.slot && 'margin-bottom' === prop ? st.carried.get( rec.index ) : null;
		if ( carried ) {
			draft = { ...draft, ...Object.fromEntries( Object.entries( carried ).filter( ( [ w ] ) => undefined !== draft[ w ] ).map( ( [ w, v ] ) => [ w, `${ v }px` ] ) ) };
		}
		const led = ledgerView( st, rec, ref, prop, draft, layer );
		led.held.forEach( ( h ) => st.out.held.push( { ...h, node: ref, prop, slot } ) );
		led.rules.forEach( ( r ) => st.out.held.push( { ...r, node: ref, prop, slot } ) );
		draft = led.draft;
		if ( ! Object.keys( draft ).length ) {
			continue;
		}
		// A colour setting that also paints the parts it reaches (a burger's colour: its bars draw their ground from currentColor)
		// takes the colour the draft declares on those parts over one the element only has from the browser's default
		// (lib/fill-colour-echo.mjs); two declared colours that differ keep the element's read and name the conflict.
		if ( ! layer && 'color' === prop ) {
			const own = baselineFn( st, rec, cal, prop, ( w ) => fontPx[ w ] );
			const followers = echoFollowers( { st, rec, target, cal, ownAt: ( w ) => own( target.slot, w ), widths: Object.keys( draft ).map( Number ) } );
			const echo = colourEcho( { draft, ownDeclared: ( w ) => declaredAll?.[ w ]?.[ target.id ]?.color ?? null, followers } );
			draft = echo.draft;
			holdEchoedColour( { reads: st.reads, id: target.id, taken: echo.taken } );
			echo.taken.length && st.out.echoes.push( echoRecord( { node: ref, slot: target.slot, prop, taken: echo.taken } ) );
			echo.taken.forEach( ( t ) => st.out.notes?.push( `${ ref } ${ rec.name } ${ slot } ${ prop }: ${ t.width }px takes ${ t.value } from ${ t.from.join( ', ' ) }, which the draft declares and this setting also paints; the element's own ${ t.was } is only the browser's default` ) );
			echo.conflicts.forEach( ( c ) => unmapped( st, rec, ref, { slot, property: prop, value: rowText( Object.fromEntries( c.widths.map( ( w ) => [ w, draft[ w ] ] ) ) ), reason: `conflict: one colour setting paints this element and parts it reaches, and ${ c.reason } at ${ c.widths.join( ', ' ) }px; the element's read is kept` } ) );
		}
		// A self-alignment (justify-self, align-self) the root's side margins now place is settled once those margins were held: the
		// part reading the node's own draft element answers through the root's (lib/fill-auto-centre.mjs).
		if ( ! layer && SELF_PROPS.includes( prop ) ) {
			const root = '' === target.slot ? target : rec.targets.find( ( t ) => '' === t.slot && target.finder && json( t.finder ) === json( target.finder ) );
			const auto = root ? st.autoMargins?.get( root.id ) : null;
			const placed = auto ? placedBy( { prop, auto, held: st.autoHeld.get( root.id ) } ).filter( ( w ) => undefined !== draft[ w ] ) : [];
			if ( placed.length ) {
				settled( st, rec, ref, { slot, property: prop, value: valueText( Object.fromEntries( placed.map( ( w ) => [ w, draft[ w ] ] ) ) ), widths: placed, reason: 'held-by-setting', detail: `the root's margin setting holds auto on the sides that take the free space at ${ placed.join( ', ' ) }px, which places the box as ${ prop } does` } );
				placed.forEach( ( w ) => delete draft[ w ] );
				if ( ! Object.keys( draft ).length ) {
					continue;
				}
			}
		}
		// An auto side margin computes to the px that centres the box: the used size, not a margin the draft sets, except where the
		// box leaves room beside it on that side (or a self-alignment centres or ends it): there the margin is written as `auto`.
		let autoWritten = [];
		if ( ! layer && /^margin-(left|right|top|bottom)$/.test( prop ) ) {
			const room = autoM?.[ prop ] ?? new Set();
			const declaredAuto = Object.keys( draft ).filter( ( w ) => 'auto' === declaredAll?.[ w ]?.[ target.id ]?.[ prop ] );
			autoWritten = Object.keys( draft ).filter( ( w ) => room.has( Number( w ) ) );
			const used = declaredAuto.filter( ( w ) => ! autoWritten.includes( w ) );
			if ( used.length ) {
				// A part's own automatic space on one side of its column is a push, not a centring: lib/fill-auto-centre.mjs::columnPushes writes it.
				const pushed = pushedWidths( { slot, prop, used, declared: ( w, p ) => declaredAll?.[ w ]?.[ target.id ]?.[ p ] } );
				settled( st, rec, ref, { ...( pushed.length ? { pushed } : {} ), slot, property: prop, value: valueText( Object.fromEntries( used.map( ( w ) => [ w, draft[ w ] ] ) ) ), widths: used.map( Number ), reason: 'used-size', detail: `the code declares ${ prop }: auto at ${ used.join( ', ' ) }px, the used size that centres the box` } );
			}
			used.forEach( ( w ) => delete draft[ w ] );
			autoWritten.forEach( ( w ) => ( draft[ w ] = 'auto' ) );
			if ( ! Object.keys( draft ).length ) {
				continue;
			}
		}
		if ( 'width' === prop ) {
			// A computed width is the used size: only a width the draft declares as a plain length or percentage is written.
			const declared = Object.fromEntries( Object.keys( draft ).map( ( w ) => [ w, declaredAll?.[ w ]?.[ target.id ]?.width ] ).filter( ( [ , v ] ) => v ) );
			const t = usedValueTarget( 'width', { perWidth: draft, declared, held: led.held.map( ( h ) => String( h.width ) ) } );
			if ( t.gap ) {
				// A declared width the setting cannot take at every width is a row; a width the code never declares is the used size.
				const u = usedValueDrafts( draft, ( w ) => declaredAll?.[ w ]?.[ target.id ]?.width );
				const row = { slot, property: prop, value: rowText( draft ), widths: Object.keys( draft ).map( Number ) };
				u.notPlain.length || Object.keys( u.draft ).length ? unmapped( st, rec, ref, { ...row, reason: `${ t.gap }: ${ t.detail }` } ) : settled( st, rec, ref, { ...row, reason: 'used-size', detail: t.detail } );
				continue;
			}
			if ( t.left?.length ) {
				settled( st, rec, ref, { slot, property: prop, value: valueText( Object.fromEntries( t.left.map( ( w ) => [ w, draft[ w ] ] ) ) ), widths: t.left.map( Number ), reason: 'used-size', detail: `the code declares width: auto at ${ t.left.join( ', ' ) }, where no wider width declares a length: the block's own paint shows it` } );
			}
			draft = t.perWidth;
		} else if ( ! layer && USED_VALUE.includes( prop ) ) {
			// A used-value property: the declared value, never the laid-out pixels; another declared form is named.
			const u = usedValueDrafts( draft, ( w ) => declaredAll?.[ w ]?.[ target.id ]?.[ prop ] );
			rendered = { ...draft };
			notPlain = u.notPlain.map( ( n ) => ( { slot, property: prop, value: n.declared, reason: `not-plain: the code declares ${ n.declared } at ${ n.width }px, which no setting holds as a length (the rendered pixels are a layout result)` } ) );
			notPlainDeclared = Object.fromEntries( u.notPlain.map( ( n ) => [ String( n.width ), String( n.declared ).trim() ] ) );
			draft = u.draft;
			// A width the code declares no length at (nothing, auto or a CSS-wide keyword) renders a layout result.
			const undeclared = Object.keys( rendered ).filter( ( w ) => ! ( w in draft ) && ! u.notPlain.some( ( n ) => String( n.width ) === w ) );
			if ( undeclared.length ) {
				settled( st, rec, ref, { slot, property: prop, value: valueText( Object.fromEntries( undeclared.map( ( w ) => [ w, rendered[ w ] ] ) ) ), widths: undeclared.map( Number ), reason: 'used-size', detail: `the code declares no ${ prop } length at ${ undeclared.join( ', ' ) }px: the rendered value is a layout result` } );
			}
			if ( ! Object.keys( draft ).length ) {
				// Nothing plain to write: the not-plain values are rows.
				notPlain.forEach( ( row ) => unmapped( st, rec, ref, row ) );
				continue;
			}
		}
		// A glyph part the data names (data/glyph-parts.json) is sized by the ink the draft's glyph draws, not by its box
		// (lib/fill-glyph-ink.mjs::sizeByInk): a 21px img of a mark spanning 2 to 22 of 24 units draws 17.5px, and the block's own glyph fills
		// its box, so the size is 17.5px.
		if ( ! layer && [ 'width', 'height' ].includes( prop ) ) {
			const inked = sizeByInk( { block: rec.name, slot: target.slot, attributes: drawnAttributes( st.nodes, st.flat, rec.index ), glyph: !! target.glyph, tiled: tileIsOwnPart( { targets: rec.targets, target, cal } ), prop, draft, snaps } );
			Object.keys( inked.draft ).some( ( w ) => inked.draft[ w ] !== draft[ w ] ) && ( st.inkSized ??= new Set() ).add( rec.index );
			draft = inked.draft;
			st.out.notes?.push( ...inked.notes.map( ( n ) => `${ ref } ${ rec.name } ${ slot } ${ prop }: ${ n }` ) );
		}
		// The space that sizing took from the glyph's box goes back to the padding and the gap around it (lib/fill-glyph-ink.mjs::insetByInk).
		if ( ! layer ) {
			const inset = insetByInk( { block: rec.name, attributes: drawnAttributes( st.nodes, st.flat, rec.index ), targets: rec.targets, target, prop, draft, reads: st.reads } );
			draft = inset.draft;
			st.out.notes?.push( ...inset.notes.map( ( n ) => `${ ref } ${ rec.name } ${ slot } ${ prop }: ${ n }` ) );
		}
		// A column template the code declares `none` leaves the columns to grid-auto-columns: the computed list at that width is
		// the implicit tracks the items made (a swipe row's six cards), a layout result and no template to write.
		if ( ! layer && 'grid-template-columns' === prop ) {
			const implicit = Object.keys( draft ).filter( ( w ) => 'none' === String( declaredAll?.[ w ]?.[ target.id ]?.[ prop ] ?? '' ).trim() );
			if ( implicit.length ) {
				settled( st, rec, ref, { slot, property: prop, value: valueText( Object.fromEntries( implicit.map( ( w ) => [ w, draft[ w ] ] ) ) ), widths: implicit.map( Number ), reason: 'used-size', detail: `the code declares grid-template-columns: none at ${ implicit.join( ', ' ) }px: the tracks are the implicit ones grid-auto-columns sizes` } );
				draft = Object.fromEntries( Object.entries( draft ).filter( ( [ w ] ) => ! implicit.includes( w ) ) );
				if ( ! Object.keys( draft ).length ) {
					continue;
				}
			}
		}
		// A setting that holds one track of the block's template takes that track's share, never the list (lib/fill-one-track.mjs).
		const oneTrack = ! layer && 'grid-template-columns' === prop ? oneTrackWrite( { st, cal, rec, target, draft, declared: declaredAll } ) : null;
		if ( oneTrack ) {
			const { attr, value, widths, unheld } = oneTrack;
			value && apply( st, rec, ref, target, prop, { writes: [ { attr, value } ], included: Object.fromEntries( widths.map( ( w ) => [ w, true ] ) ), how: 'one-track', readSlot: slot, answers: widths }, slot );
			unheld.length && unmapped( st, rec, ref, { slot, property: prop, value: valueText( Object.fromEntries( unheld.map( ( w ) => [ w, draft[ w ] ] ) ) ), widths: unheld, reason: `${ attr } holds one track of the block's template, and no single track of this list is told as its own` } );
			continue;
		}
		// A `normal` letter-spacing or line-height is written as the value it renders (lib/fill-normal-keywords.mjs), a line
		// height with its unitless declared form.
		let normalDeclared = {};
		let natural = false;
		if ( ! layer ) {
			const base = baselineFn( st, rec, cal, prop, ( w ) => fontPx[ w ] );
			// A line the draft leaves to its font at every read width: written as Automatic where the setting has a unit beside it.
			natural = 'line-height' === prop && Object.values( draft ).every( ( v ) => 'normal' === String( v ).trim() );
			const nk = normalKeywords( prop, draft, { snaps, base: ( w ) => base( slot, w ) } );
			draft = nk.draft;
			normalDeclared = nk.declared;
			// An inline box with a frame of its own paints its content area plus the frame (lib/fill-normal-keywords.mjs::inlineBoxLineHeight).
			const box = '' === target.slot ? inlineBoxLineHeight( prop, draft, { snaps } ) : null;
			if ( box?.changed.length ) {
				draft = box.draft;
				normalDeclared = { ...normalDeclared, ...box.declared };
				natural = false;
			}
		}
		const fluid = fluidSamples( st, target, layer, prop );
		// The draft elements this one's parts are judged by (lib/fill-part-pairing.mjs): the node's targets, their reads and the draft's parents.
		const readOf = ( id, x ) => st.reads.widths?.[ x ]?.[ id ];
		// A root read whose element draws words differing on the property is one part's value, never every part's (rootIsPart).
		const mixed = '' === target.slot && Object.keys( draft ).some( ( w ) => snaps[ w ]?.mixedText?.includes( prop ) );
		const pairing = { targets: rec.targets, sizers: statesSize( rec.targets, prop, declaredAll, readOf ), readAt: readOf, parentOf: st.inventory ? ( st.parentOf ??= draftParents( st.inventory ) ) : null, mixed };
		// An undrawn band (`cal.undrawnBand`) is drawn by the read of the element holding the block's items alone: no other
		// part's read is offered its settings.
		const asked = layer ? [] : textPartFirst( cal, prop, alternateSlots( cal, prop, draft, rec.targets.map( ( t ) => t.slot ), target.slot, pairing.sizers ), target.slot, st.flat[ rec.index ].attributes, rec.targets.map( ( t ) => t.slot ) ).filter( ( s ) => ! cal?.undrawnBand || s !== cal.undrawnBand );
		const alternates = childHoldersFirst( asked, { ...pairing, readSlot: target.slot, prop } );
		// The draft's value of a property on another of the node's elements, read at its calibrated slot (a per-device mode is
		// checked against all of them, lib/resolve.mjs::resolveDiscovered `drawnAt`); a painted layer is judged alone.
		const drawnAt = layer ? null : ( at, p, w ) => {
			const t = rec.targets.find( ( x ) => x.slot === at );
			const s = t ? st.reads.widths?.[ w ]?.[ t.id ] : null;
			return s && ! s.missing ? s.styles?.[ p ] : undefined;
		};
		// A root read that is a part of the block at once is compared with that part's default (lib/fill-part-pairing.mjs::rootPartFor).
		const rootPart = ! layer && '' === target.slot ? ( home ) => rootPartFor( { db: st.db, block: rec.name, cal, prop, value: valueText( draft ), home, targets: rec.targets, mixed } ) : null;
		const input = { node: st.flat[ rec.index ], block: rec.name, prop, draft, baseline: cloneGapBaseline( cal, prop, draft, layer || '' !== target.slot ? baselineFn( st, rec, cal, prop, ( w ) => fontPx[ w ] ) : sectionPadBaseline( st, rec, prop, draft, allDrafts, gutterBaseline( st, rec, prop, draft, allDrafts, baselineFn( st, rec, cal, prop, ( w ) => fontPx[ w ] ), cal ), cal ) ), slots: [ slot, ...alternates.filter( ( s ) => s !== slot ) ], calibration: cal, db: st.db, snapshot: st.snapshot, log: st.snaps, fontPx, siblings: only && ! target.sharedWith ? Object.fromEntries( Object.entries( allDrafts ).filter( ( [ q ] ) => only.has( q ) ) ) : allDrafts, initials, fluid, declaredFluid: layer ? null : declaredFluid( st, target, prop, draft, declaredAll ), declaredTiers: layer ? null : declaredFluidTiers( st, target, prop, draft, declaredAll ), declared: layer ? null : { ...agreedDeclared( st, target, prop, draft, fontPx, declaredAll ), ...normalDeclared }, stated: layer ? null : Object.fromEntries( Object.keys( draft ).map( ( w ) => [ w, declaredAll[ w ]?.[ target.id ]?.[ prop ] ] ) ), natural, contextAt, drawnAt, layoutChildren: Object.fromEntries( Object.entries( snaps ).map( ( [ w, s ] ) => [ w, s.layoutChildren ] ) ), ...( rootPart ? { rootPart } : {} ) };
		// A path the block's fixture renders in a state at rest (target.state: the open unit's, lib/skeleton-child-slots.mjs::
		// unitSlots) is resolved in that state first, so a setting of the state painting that path itself takes the read (an
		// accordion's open shadow); otherwise (no setting of the state, or one that only reaches the path, such as the open
		// header colour at a category line inside the header) the resting settings do (its open fill, the line's colour).
		const ask = ( extra ) => automaticLine( resolveProperty( { ...input, ...extra } ) );
		const inState = target.state && ! layer ? ask( { state: target.state } ) : null;
		let refused = false;
		let res = writesOwnSlot( inState, cal, target.slot ) ? inState : ask();
		// An inherited value equal on this element is asked of the next slot that differs (lib/fill-prop.mjs::resolveOne), and that slot can be
		// a part of another setting that the draft element is no part of (a menu link's weight, asked of the burger's label; the link's colour,
		// asked of a burger whose colour equals what it inherits): the setting is refused below as unpaired, which left the row unmapped and the
		// element's own part never judged. Each refused setting's part is left out of the slots, and the read asked again of the rest until a
		// paired setting holds it or it is equal (lib/fill-part-pairing.mjs::reaskWithoutRefused).
		if ( ! layer && ! target.paired && ! inState && 'written' === res.status && INHERITED.includes( prop ) && LOOSE( target.slot ) === LOOSE( input.slots[ 0 ] ) ) {
			res = reaskWithoutRefused( { res, slots: input.slots, cal, ask: ( left ) => ask( { slots: left } ), refuses: ( w ) => unpairedPart( { db: st.db, block: rec.name, cal, attr: w.attr, readSlot: target.slot, prop, value: valueText( draft ), ...pairing } ) } );
		}
		// Equal to what the block round it shows, and the draft keeps it through that block's pointer look: written for the look to stop at.
		if ( ! layer && ! target.state && 'equal' === res.status && keepsThroughHost( { reads: st.reads, nodes: st.nodes, rec, target, prop } ) ) {
			const own = ask( { baseline: () => undefined } );
			res = 'written' === own.status ? own : res;
		}
		autoWritten.length && [ 'written', 'equal' ].includes( res.status ) && autoWritten.forEach( ( w ) => st.autoHeld.get( target.id )?.[ prop ].add( Number( w ) ) );
		// A width where the property applies to no box the element is paints nothing there (lib/fill-prop.mjs::inapplicableAt): each
		// is a settled row naming why, and the equal row below covers only the widths the property applies at.
		const inapplicable = res.inapplicable ?? [];
		inapplicable.forEach( ( g ) => settled( st, rec, ref, { slot, property: prop, value: String( draft[ g.width ] ), widths: [ g.width ], reason: 'not-painted', detail: g.detail } ) );
		const eq0 = 'gap' === res.status && 'no-setting' === res.gap && ! layer ? fillEquivalent( st, rec, target, prop, draft, { baselineFn, apply } ) : null;
		// A row gap between an element's stacked children is the margin under the child above where a setting paints it (lib/fill-gap-margin.mjs).
		const eq = eq0 && 'gap' !== eq0.status ? eq0 : ( 'gap' === res.status && 'no-setting' === res.gap && ! layer ? gapAsChildMargin( st, rec, target, prop, draft, { baselineFn, apply } ) ?? centredCell( st, rec, target, prop, draft, { baselineFn, apply } ) : null ) ?? eq0;
		// A property no setting of the block holds (no-setting), stated plain at some widths and in another form at the rest
		// (a hero's `82vh` on a phone, `min(84vh, 820px)` above), is one row stating every width's declared value, so the
		// residual pass writes each width's own expression; a row carrying the plain width alone would read as every width.
		const stated = 'gap' === res.status && 'no-setting' === res.gap && ( ! eq || 'gap' === eq.status ) && Object.keys( notPlainDeclared ).length ? { ...draft, ...notPlainDeclared } : null;
		( stated ? [] : notPlain ).forEach( ( row ) => unmapped( st, rec, ref, row ) );
		// The display the clone shows on this element, for the context its later properties and its children are judged in.
		if ( ! layer && 'display' === prop ) {
			recordDisplay( st, rec, cal, target.slot, draft, 'written' === res.status ? ( w ) => draft[ w ] : 'equal' === res.status ? ( w ) => input.baseline( res.slot ?? slot, w ) : null );
		}
		const applies = Object.keys( draft ).map( Number ).filter( ( w ) => ! inapplicable.some( ( g ) => g.width === w ) );
		if ( applies.length && ( 'equal' === res.status || 'equal' === eq?.status ) ) {
			// Which baseline made it equal (lib/fill-resolve-state.mjs::equalBaseline), and for a calibrated default the context
			// calibration measured it in (lib/fill-prop.mjs::calibratedContext). An equivalent setting's verdict names itself.
			const widths = applies;
			const at = res.slot ?? slot;
			const baseline = 'equal' === res.status ? equalBaseline( baselineSourceFn( st, rec, cal, prop, ( w ) => fontPx[ w ] ), input.baseline, at, widths ) : 'equivalent';
			const calibrated = 'calibrated-default' === baseline ? widths[ 0 ] : 'object' === typeof baseline && null !== baseline ? widths.find( ( w ) => 'calibrated-default' === baseline[ w ] ) : undefined;
			const measured = undefined !== calibrated ? calibratedContext( cal, at, calibrated ) : null;
			settled( st, rec, ref, { slot, property: prop, value: valueText( Object.fromEntries( widths.map( ( w ) => [ w, draft[ w ] ] ) ) ), widths, reason: 'equal', baseline, ...( measured ? { measured } : {} ), detail: 'the element already shows this value at every width (its parent, the theme or its calibrated default paint)' } );
			if ( ! layer && 'equal' === res.status && GAP_PROPS.includes( prop ) ) {
				const mine = { prop, draft: Object.fromEntries( widths.map( ( w ) => [ w, draft[ w ] ] ) ), input };
				const [ other, held ] = Object.entries( gapProp )[ 0 ] ?? [];
				const joined = held ? joinAxes( { written: { prop: other, draft: held.draft, input: held.input }, equal: mine, attrs: held.attrs, gapBaseline: baselineFn( st, rec, cal, 'gap', ( w ) => fontPx[ w ] ) } ) : null;
				joined ? apply( st, rec, ref, target, prop, { ...joined.res, readSlot: slot, answers: answeredWidths( prop, joined.draft, joined.res ) }, joined.res.slot ) : ( gapEqual[ prop ] = mine );
			}
		}
		if ( 'gap' === res.status && ( ! eq || 'gap' === eq.status ) ) {
			const ran = 'no-setting' === res.gap ? checksRan( { layer, alternates, res, eq } ) : {};
			const why = Object.entries( ran.skipped || {} ).map( ( [ check, reason ] ) => `${ check }: not asked: ${ reason }` );
			// The widths settled above as not painted are no part of the gap: the row and the part-wide pass state only the widths it applies at.
			const live = ( o ) => Object.fromEntries( Object.entries( o ).filter( ( [ w ] ) => ! inapplicable.some( ( g ) => g.width === Number( w ) ) ) );
			unmapped( st, rec, ref, { slot, property: prop, value: rowText( live( stated ?? draft ) ), reason: `${ res.gap }: ${ res.detail }${ eq ? `; ${ eq.detail }` : '' }${ why.map( ( w ) => `; ${ w }` ).join( '' ) }`, ...( res.code ? { code: res.code } : {} ), ...ran } );
			// A no-setting row on an element's own box goes to the part-wide pass (lib/fill-ancestor.mjs::partWideWrites), which asks the enclosing blocks.
			'no-setting' === res.gap && ! layer && ( st.hopRows ??= [] ).push( { row: st.out.unmapped.at( -1 ), rec, target, prop, draft: live( draft ), siblings: allDrafts, natural } );
		} else if ( 'written' === res.status ) {
			// The widths of a mode no setting answers (lib/fill-prop.mjs::byMode) are a row of their own, naming those widths only
			// (`modeWidths`) and the settings not in force there (`notInForce`), so the passes after the walk write those widths'
			// look in the mode drawn there and never answer them from a setting of the other mode.
			for ( const g of res.modeGaps || [] ) {
				unmapped( st, rec, ref, { slot, property: prop, value: json( g.draft ), reason: `${ g.gap }: ${ g.detail }`, ...( g.code ? { code: g.code } : {} ), modeWidths: g.widths, notInForce: notInForce( cal, g.widths ) } );
				draft = Object.fromEntries( Object.entries( draft ).filter( ( [ w ] ) => ! g.widths.includes( Number( w ) ) ) );
			}
			// A setting of a part is written only from the element paired to that part (lib/fill-part-pairing.mjs).
			const unpaired = target.paired ? [] : res.writes.map( ( w ) => ( { w, why: unpairedPart( { db: st.db, block: rec.name, cal, attr: w.attr, readSlot: target.slot, prop, value: valueText( draft ), ...pairing } ) } ) ).filter( ( x ) => x.why );
			if ( unpaired.length ) {
				// A row gap no setting of this element's own part may hold is the margin under each stacked child where one paints it.
				const margins = unpaired.length === res.writes.length && ! layer ? gapAsChildMargin( st, rec, target, prop, draft, { baselineFn, apply } ) : null;
				res.writes = res.writes.filter( ( w ) => ! unpaired.some( ( x ) => x.w === w ) );
				refused = ! res.writes.length;
				for ( const x of margins ? [] : unpaired ) {
					unmapped( st, rec, ref, { slot, property: prop, value: rowText( draft ), reason: x.why, refusedAttrs: [ x.w.attr ] } );
					// A form field's line left to its font, which only another part's setting (its label's) would take, has no setting of
					// its own: its enclosing blocks are asked.
					refused && ! layer && natural && isFormFieldBlock( rec.name ) && ( st.hopRows ??= [] ).push( { row: st.out.unmapped.at( -1 ), rec, target, prop, draft, siblings: allDrafts, natural } );
				}
			}
			// An inherited value read on one of the block's parts (a draftSlots element) is never written on a setting calibration
			// shows only reaching that part from another element (the block's root typography): the setting would carry the
			// part's value to every text of the block the draft styles otherwise (an accordion header's button font size onto
			// its answers). The row names the setting. The exception is the part holding the words the setting shows, when no
			// other text it reaches is styled otherwise (lib/fill-text-home.mjs::wordsReach: a menu row's label inside its link,
			// and a button's label under its root setting, where the block's words are all its own).
			const reached = ! layer && target.scoped && INHERITED.includes( prop ) ? res.writes.filter( ( w ) => {
				const c = cal?.settings?.[ w.attr ];
				return c && ! ( c.slots || [ c.slot ] ).some( ( p ) => LOOSE( p ) === LOOSE( target.slot ) );
			} ) : [];
			const reach = ( w ) => ( { cal, attr: w.attr, prop, target, targets: rec.targets, readAt: readOf, widths: READ_WIDTHS, leaf: wordsAllOwn( { db: st.db, block: rec.name, node: st.flat[ rec.index ] } ) } );
			// The row gap above this element's box was written as its margin-bottom (lib/fill-gap-margin.mjs): that write is the whole space under it.
			const gapHeld = ! layer && 'margin-bottom' === prop ? heldByGapMargin( st, rec, target, res.writes ) : null;
			if ( gapHeld ) {
				settled( st, rec, ref, { slot, property: prop, value: valueText( draft ), widths: Object.keys( draft ).map( Number ), reason: 'held-by-setting', detail: `${ gapHeld.join( ', ' ) } holds the gap the draft puts under this element (lib/fill-gap-margin.mjs), margin included` } );
				continue;
			}
			// The part inherits the value of the element the setting sits on (lib/fill-text-home.mjs::inheritsHome): that element's own read holds it.
			if ( reached.length && reached.length === res.writes.length && reached.every( ( w ) => inheritsHome( reach( w ) ) ) ) {
				settled( st, rec, ref, { slot, property: prop, value: valueText( draft ), widths: Object.keys( draft ).map( Number ), reason: 'held-by-setting', detail: `${ reached.map( ( w ) => w.attr ).join( ', ' ) } sits on the element this part inherits the value from` } );
				continue;
			}
			const words = new Set( reached.filter( ( w ) => wordsReach( reach( w ) ) ).map( ( w ) => w.attr ) );
			const reachOnly = reached.filter( ( w ) => ! words.has( w.attr ) );
			if ( reachOnly.length ) {
				unmapped( st, rec, ref, { slot, property: prop, value: rowText( draft ), reason: `reach-only: ${ reachOnly.map( ( w ) => w.attr ).join( ', ' ) } is calibrated on another element of ${ rec.name } and only reaches "${ target.slot }"; a part's inherited value is never written on the whole block`, refusedAttrs: reachOnly.map( ( w ) => w.attr ) } );
				res.writes = [];
			}
			if ( ! res.writes.length ) {
				continue;
			}
			// One gap setting holds both a row and a column gap (lib/fill-resolve-state.mjs::gapAgreement): a second prop writing it
			// is a conflict only where both paint a width with different values (a column gap paints nothing where the grid has one
			// track); otherwise the setting holds every width either reads, re-resolved from the union when each states a width the other does not.
			const attrs = res.writes.map( ( w ) => w.attr );
			const prior = GAP_PROPS.includes( prop ) ? Object.entries( gapProp ).find( ( [ , a ] ) => a.attrs.some( ( x ) => attrs.includes( x ) ) ) : null;
			const agree = prior ? gapAgreement( prior[ 1 ].draft, draft ) : null;
			if ( 'union' === agree?.verdict ) {
				const both = resolveProperty( { ...input, draft: agree.draft } );
				'written' === both.status && json( both.writes.map( ( w ) => w.attr ) ) === json( attrs ) ? ( res = both, draft = agree.draft ) : ( agree.verdict = 'conflict' );
			}
			// A row and a column gap that differ at a width are the one setting's two-value form, "<row> <column>" (sgs_container_gap_value
			// passes it through): the setting is re-resolved from both axes, so the second axis is no leftover for the Custom CSS pass. What the code
			// declares for this one axis is no form of the pair, so it is left out.
			const pair = 'conflict' === agree?.verdict ? pairedGap( prior[ 0 ], prior[ 1 ].draft, prop, draft ) : null;
			const paired = pair ? resolveProperty( { ...input, prop: 'gap', draft: pair, declared: {}, declaredFluid: null, fluid: null, baseline: baselineFn( st, rec, cal, 'gap', ( w ) => fontPx[ w ] ) } ) : null;
			'written' === paired?.status && json( paired.writes.map( ( w ) => w.attr ) ) === json( attrs ) && ( res = paired, draft = pair, agree.verdict = 'paired' );
			const kept = ! layer && ! prior && GAP_PROPS.includes( prop ) ? Object.values( gapEqual )[ 0 ] : null;
			const joined = kept ? joinAxes( { written: { prop, draft, input }, equal: kept, attrs, gapBaseline: baselineFn( st, rec, cal, 'gap', ( w ) => fontPx[ w ] ) } ) : null;
			joined && ( { res, draft } = joined );
			if ( 'conflict' === agree?.verdict ) {
				unmapped( st, rec, ref, { slot, property: prop, value: rowText( draft ), reason: `conflict: ${ attrs.join( ', ' ) } already holds ${ prior[ 0 ] } ${ valueText( prior[ 1 ].draft ) } (one setting, two gaps)` } );
			} else if ( 'held' === agree?.verdict ) {
				// Named like the write it stands for: on the element the setting paints, with the element it was read on.
				settled( st, rec, ref, { slot: res.slot ?? slot, readSlot: slot, property: prop, value: valueText( draft ), widths: Object.keys( draft ).map( Number ), reason: 'already-set', attr: attrs.join( ', ' ), detail: `${ attrs.join( ', ' ) } already holds ${ prior[ 0 ] }'s value at every width ${ prop } paints (one setting, two gaps)` } );
			} else {
				if ( GAP_PROPS.includes( prop ) ) {
					gapProp[ prop ] = { attrs, draft, input };
				}
				// A read that states only the property's initial value (text-decoration-line: none, which an underlined ancestor still shows) is no evidence beside another element's stated value of the setting.
				const bare = ! layer && ! /^text-decoration/.test( prop ) && statesInitialOnly( prop, draft );
				// A draft value written with a token the site's snapshot carries is written as that token's reference (Spec 32 FR-32-29).
				res.writes = ( res.writes[ 0 ]?.automatic ? res.writes : tokenWrites( st, target, prop, draft, res.writes, fontPx ) ).filter( ( w ) => ownerKeeps( st, rec, ref, target, prop, w, res.slot, words.has( w.attr ), bare ) );
				const restoredAt = baselineFn( st, rec, cal, prop, ( w ) => fontPx[ w ] ).restoredAt;
				const restores = restoresDefault( draft, Object.keys( res.included || {} ), ( w ) => restoredAt( res.slot, Number( w ) ) );
				apply( st, rec, ref, target, prop, { ...res, readSlot: slot, answers: answeredWidths( prop, draft, res ), restores }, res.slot );
				res.writes.forEach( ( w ) => recordOwner( st, rec, target, prop, w.attr, target.slot === res.slot, words.has( w.attr ), bare ) );
				// The parts below the ones this setting paints inherit what it wrote (lib/fill-part-inherit.mjs).
				! layer && INHERITED.includes( prop ) && recordPartPaint( { st, rec, cal, prop, draft, widths: answeredWidths( prop, draft, res ), res } );
			}
			if ( res.fluid ) {
				st.out.fluid.push( { node: ref, slot, prop, clamp: res.fluid.clamp, written: res.fluid.accepted ? 'clamp' : 'per-tier', reason: res.fluid.declared ? 'the code declares it as one value and calibration lists its form among the forms the setting takes: held as that one value' : res.fluid.accepted ? 'every sample lies on one line and calibration lists clamp among the setting\'s forms' : `${ attrs.join( ', ' ) } accepts no clamp() (calibration forms): per-tier values from 375, 768 and 1440` } );
			}
		}
		// The text colour the element shows, for the properties that follow it (currentColor) and are resolved after it here.
		if ( ! layer && 'color' === prop ) {
			const own = baselineFn( st, rec, cal, prop, ( w ) => fontPx[ w ] );
			( st.shownColour ??= new Map() ).set( `${ rec.index }|${ target.slot }`, Object.fromEntries( Object.keys( draft ).map( ( w ) => [ Number( w ), 'gap' === res.status ? own( target.slot, Number( w ) ) : draft[ w ] ] ) ) );
		}
		// What the element shows from here on, for the descendants that inherit it.
		if ( ! layer && '' === target.slot && INHERITED.includes( prop ) ) {
			const base = baselineFn( st, rec, cal, prop, ( w ) => fontPx[ w ] );
			// A value written only on a part beside the node's children, or refused for the part it would have painted, is not what they inherit.
			const passed = 'written' !== res.status || ( ! refused && ( ! res.writes.length || reachesChildren( { cal, block: rec.name, slots: res.writes.flatMap( ( w ) => cal?.settings?.[ w.attr ]?.slots ?? [ cal?.settings?.[ w.attr ]?.slot ?? res.slot ] ) } ) ) );
			st.shown.set( `${ rec.index }|${ prop }`, Object.fromEntries( Object.keys( draft ).map( ( w ) => [ Number( w ), 'gap' === res.status || ! passed ? base( '', Number( w ) ) : draft[ w ] ] ) ) );
		}
	}
}

// The checks a `no-setting` row went through before it was raised, for the census to class a row as a framework gap only
// when every check that can run did (lib/gap-classes.mjs): `own-slot` (a setting painting the element's own slot),
// `calibrated-slots` (the other slots the block's settings for the property paint, alternateSlots), `equivalence` (the
// css-equivalence engine, lib/css-equivalence), and `ancestor` (a setting on an enclosing block, lib/resolve.mjs::
// resolveViaAncestor), which the part-wide pass runs after the walk (lib/fill-ancestor.mjs::partWideWrites): it is listed
// under `unchecked` until that pass has looked at the row and moved it to `checks`. A painted layer tries its own slot alone:
// the two checks it skips are named under `skipped` with the reason, and stay out of `checks`.
export function checksRan( { layer, alternates, res, eq } ) {
	return {
		checks: [ 'own-slot', ...( layer ? [] : [ 'calibrated-slots' ] ), ...( res.equivalence || eq ? [ 'equivalence' ] : [] ) ],
		unchecked: [ 'ancestor' ],
		alternates: alternates.length,
		...( layer ? { skipped: { 'calibrated-slots': 'a painted layer is resolved on its own slot alone', ancestor: 'the part-wide pass asks for the box of an element in the tree, not a painted layer' } } : {} ),
	};
}

// Why a property lib/fill-prop.mjs::notPainted judges inert paints nothing on this element at this width: the zero width,
// the missing line or the instant transition that leaves it unseen (a gap's reason is gapPaintsNothing's).
export function notPaintedWhy( prop, styles, snap = null, declared = null ) {
	if ( 'transition-duration' === prop && null !== declared && undefined === declared[ prop ] ) {
		return `${ prop } ${ styles[ prop ] } is the initial value: the draft declares no transition on this element`;
	}
	if ( /gap$/.test( prop ) ) {
		return gapPaintsNothing( prop, styles, snap );
	}
	if ( /^flex-(direction|wrap)$/.test( prop ) ) {
		return flexOnlyPaintsNothing( prop, snap );
	}
	if ( /^outline-/.test( prop ) ) {
		return `${ prop } with outline-style ${ styles[ 'outline-style' ] ?? 'unread' } and outline-width ${ styles[ 'outline-width' ] ?? 'unread' }: no outline is drawn`;
	}
	const side = /^border-(top|right|bottom|left)-/.exec( prop );
	if ( side ) {
		return `${ prop } on a ${ side[ 1 ] } border of width ${ styles[ `border-${ side[ 1 ] }-width` ] }: no border is drawn on that side`;
	}
	if ( /^transition-/.test( prop ) ) {
		return `${ prop } with transition-duration ${ styles[ 'transition-duration' ] }: the change is instant, so nothing is timed`;
	}
	return `${ prop } with text-decoration-line ${ styles[ 'text-decoration-line' ] ?? 'none' }: no line is drawn`;
}

// The code's value at each width where it agrees with the value being written (FR-48-36 D–R `agree`): a confirmed row
// writes it in place of the rendered value. A run-time value (var(), calc(), a percentage) and a disagreement are left out.
// A column track list agrees where it lays out the rendered tracks (lib/normalise.mjs::declaredTracks): its `fr` and
// `auto` tracks never equal the rendered px, which is what the browser resolves them to.
export function agreedDeclared( st, target, prop, draft, fontPx, declared = st.reads.declared ) {
	return Object.fromEntries( Object.keys( draft ).map( ( w ) => [ w, declared?.[ w ]?.[ target.id ]?.[ prop ] ] )
		// A font stack also has to end on the read's generic family: the read adds `serif` to a typed symbol the declared stack lacks
		// (lib/fill-read-collect.mjs), and the declared stack written through a preset would draw it in the preset's fallback.
		.filter( ( [ w, d ] ) => null != d && ( ( 'agree' === compareDR( prop, d, draft[ w ], fontPx[ w ] || 16 ).dr && ( 'font-family' !== prop || genericFamily( d ) === genericFamily( draft[ w ] ) ) ) || ( 'grid-template-columns' === prop && !! declaredTracks( d, draft[ w ] ) ) ) ) );
}

// The fluid value the code declares for a property when it declares the same clamp(), min() or max() at every read width
// ({ width: value }), else null: a value that changes with the width is a per-tier one.
export function declaredFluid( st, target, prop, draft, declared = st.reads.declared ) {
	const by = Object.keys( draft ).map( ( w ) => String( declared?.[ w ]?.[ target.id ]?.[ prop ] ?? '' ).trim() );
	const form = fluidForm( by[ 0 ] );
	return form && by.every( ( v ) => v === by[ 0 ] ) ? Object.fromEntries( Object.keys( draft ).map( ( w ) => [ w, by[ 0 ] ] ) ) : null;
}

// Each device's read width and the sweep widths it is judged at (the first and last inside it).
const DEVICES = [ [ 'mobile', 375 ], [ 'tablet', 768 ], [ 'desktop', 1440 ] ].map( ( [ tier, read ], i ) => {
	const inside = SWEEP_WIDTHS.filter( ( w ) => w >= ( SGS_TIERS[ i - 1 ] ?? 0 ) && w < ( SGS_TIERS[ i ] ?? Infinity ) );
	return { tier, read, widths: [ inside[ 0 ], inside.at( -1 ) ] };
} );
const WIDTH_PROPS = [ 'width', 'max-width', 'min-width' ];
const TEXT_UNIT = /^-?(\d+(\.\d+)?|\.\d+)(ch|em)$/;

// The devices whose own statement is kept, where the widths do not all state one expression ({ desktop: statement, ... }), else
// null. A fluid statement is a device's own when it draws the rendered size at that device's widths. A width in the text's own
// units (ch, em) is kept on each device where the part's font size is kept fluid.
export function declaredFluidTiers( st, target, prop, draft, declared = st.reads.declared ) {
	const whole = declaredFluid( st, target, prop, draft, declared );
	if ( whole ) {
		return null;
	}
	const stated = ( read, p = prop ) => String( declared?.[ read ]?.[ target.id ]?.[ p ] ?? '' ).trim();
	const held = {};
	if ( WIDTH_PROPS.includes( prop ) ) {
		const fluidSize = declaredFluid( st, target, 'font-size', draft, declared ) ? DEVICES.map( ( d ) => d.tier ) : Object.keys( declaredFluidTiers( st, target, 'font-size', draft, declared ) || {} );
		for ( const { tier, read } of DEVICES ) {
			fluidSize.includes( tier ) && TEXT_UNIT.test( stated( read ) ) && ( held[ tier ] = stated( read ) );
		}
	}
	const series = st.reads.sweep?.[ target.id ]?.[ prop ] || [];
	for ( const { tier, read, widths } of DEVICES ) {
		const text = stated( read );
		const draws = ( [ width, value ] ) => /px$/.test( value ?? '' ) && Math.abs( ( evaluateLength( text, width ).px ?? NaN ) - parseFloat( value ) ) <= PX_TOL;
		const rendered = [ [ read, st.reads.widths?.[ read ]?.[ target.id ]?.styles?.[ prop ] ], ...widths.map( ( w ) => [ w, series.find( ( s ) => s.width === w )?.value ] ) ];
		fluidForm( text ) && rendered.every( draws ) && ( held[ tier ] = text );
	}
	return Object.keys( held ).length ? held : null;
}

// The samples of a fluid candidate at the five widths ({ width: value }), or null when any is missing.
function fluidSamples( st, target, layer, prop ) {
	if ( layer ) {
		return null;
	}
	const s = Object.fromEntries( FLUID_WIDTHS.map( ( w ) => [ w, st.reads.widths[ w ]?.[ target.id ]?.styles?.[ prop ] ] ) );
	return Object.values( s ).every( ( v ) => undefined !== v ) ? s : null;
}
