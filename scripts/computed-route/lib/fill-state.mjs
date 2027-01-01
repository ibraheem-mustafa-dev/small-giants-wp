// Fill's state pass (Spec 48 FR-48-81): writes each target's state looks (lib/fill-state-read.mjs::readStates, read
// into readDraft's `states`) into the block settings that hold them, a first pass from the draft's code beside Fill's
// resting pass. Solve keeps correcting the residue the walker measures, through the same resolver with the same state.
// A look is written only through a setting state the framework DB holds (block_attributes.css_state). Keyboard focus
// that paints like hover is already written by the hover setting (SGS paints hover on :hover and :focus-visible
// together); any other look no setting holds is reported as a gap, never dropped. A look the draft's script sets on pointer
// or focus (lib/fill-state-script.mjs) goes the same way; its gap row is named `script-look`.
//
// Three looks go to the client's theme snapshot instead (lib/fill-state-tokens.mjs): a focus look unlike hover, a press look
// on a button, and a :link, :any-link or :visited look on a plain content link; Fill returns them as `patch` and never
// edits the snapshot itself.
//
// A surface's open look: a modal, nav drawer or mega panel that is not shown at rest (every read width finds nothing
// visible) has no resting look to keep, so the look its :modal, :popover-open, :target or open state paints is the
// surface's own look. Fill writes it through the resolver as the resting state (state null), into the settings the
// surface paints at rest. A surface shown at rest, and a surface block whose settings hold an open state, keep the
// state-setting path below.
//
// A block's own interaction look (hover, focus, press) shows whatever the draft does, so writing only what the draft's state
// declares leaves it live. Calibration records it (defaultStateLook): where the block changes a property in that state and
// the draft does not, the setting that holds the state is written with the draft's resting value (holdDefaults), and a
// change no setting holds is a named `default-state` gap. A held value is written only together with the resting value it holds against:
// where the main pass left the element's resting value of that property open (an unmapped row: a per-width shape the width ladder
// takes later), the hold is a `default-state` gap row instead, never a lone state colour beside a resting colour that was not written.
//
// The states the draft alone decides (the current item of a list, an open panel or item: the `current` and `open` state families) are
// never held at the resting value. A block default there is always answered (answerStateDefaults): where the draft shows no look of
// that state the setting is saved empty, so the block prints no rule for it and the element keeps its resting look, hovered too.
//
// A block that paints a state layer by default on a part the draft does not draw (a gallery's hover tint over each tile's image) is
// held off by holdAbsentLayers: the layer's setting is written at its property's initial value.

import { setAttr, refOf, walk } from './tree.mjs';
import { blockSchema } from './resolve.mjs';
import { resolveProperty, knownPaths, notPainted, canon, PX_TOL, INHERITED, OWNED } from './fill-prop.mjs';
import { initialOf, paintedProps } from './css-families.mjs';
import { sameValue } from '../../parity/lib/compare.mjs';
import { LOOSE } from './resolve.mjs';
import { settingStates, statesVocabulary, candidates, paintsCss } from './db.mjs';
import { longhands } from './calibrate-props.mjs';
import { alternateSlots } from './fill-resolve-state.mjs';
import { READ_WIDTHS } from './fill-read.mjs';
import { timingWrites, defaultTiming } from './fill-timing.mjs';
import { motionDb } from './motion-db.mjs';
import { loadMotionSchema } from './motion-schema.mjs';
import { tokenTypes, clientTokens } from './motion-tokens.mjs';
import { paintOnlyLayer } from './fill-motion-element.mjs';
import { painterPart, splitTimingLayer } from './fill-motion-painters.mjs';
import { exactHome } from './fill-part-pairing.mjs';
import { restHoldWrites, inheritedHolds, answersAbove, boxRecolours, followingLines } from './fill-state-rest-hold.mjs';
import { stateDrafts, ancestorLook, ancestorHolds, motionHolds, withNestedLooks, recolouredRound } from './fill-state-reach.mjs';
import { presetHoverLook, hoverCover, linkHoverLook } from './fill-hover-cover.mjs';
import { hostStateLooks, inheritingSlots } from './fill-state-host.mjs';
import { currentIndicatorWrites } from './fill-current-indicator.mjs';
import { currentHoverRows, CURRENT_HOVER } from './fill-current-hover.mjs';

export { stateDrafts, ancestorLook, motionHolds };
import { MOTION_STATE_PROPS, stateHover } from './fill-state-motion.mjs';
import { scriptGapReason, openSlots, openAsHover } from './fill-state-script.mjs';
import { partStateSlots } from './fill-state-parts.mjs';
import { partPresent } from './fill-part-present.mjs';
import { calSameBox } from './fill-same-box.mjs';
import { unruledTokenLooks } from './fill-rulings.mjs';
import { createPatch, tokenRoute, pickValue, pressVariant, ownedBySetting, applyTokenLooks, conflictRow, ringLook, restShadow } from './fill-state-tokens.mjs';
import { focusInside, focusSharesHover, settleFocusRests } from './fill-state-focus.mjs';
import { stateChoice, choiceConflict } from './fill-choice-state.mjs';
import { linkHoverResult, linkPlainResult, sweepResult } from './fill-underline-sweep.mjs';
import { ownerOf } from './fill-resolve-element.mjs';
import { lineDetailAtRest, lineOf, restLineOf, lineConflict, LINE_DETAILS, LINE_STATE_ORDER } from './fill-state-line-detail.mjs';

export { focusSharesHover };

export const COVERAGE_WRITES = [
	'aria-attr:aria-checked',
	'aria-attr:aria-current',
	'aria-attr:aria-expanded',
	'aria-attr:aria-pressed',
	'aria-attr:aria-selected',
	'construct:style-hover',
	'css-pseudo-class:checked',
	'css-pseudo-class:disabled',
	'css-pseudo-class:hover',
	'css-pseudo-class:modal',
	'css-pseudo-class:open',
	'css-pseudo-class:popover-open',
	'css-pseudo-class:target',
];

// The blocks whose panel is hidden until a trigger opens it (their open look is their own look).
export const SURFACE_BLOCKS = [ 'sgs/modal', 'sgs/nav-drawer', 'sgs/mega-panel' ];

// Whether a target was read at every width and found nothing visible there (a closed dialog, drawer or panel).
export const hiddenAtRest = ( reads, id ) => READ_WIDTHS.every( ( w ) => true === reads.widths?.[ w ]?.[ id ]?.missing );

const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );

const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const isBox = ( v ) => !! v && 'object' === typeof v && ! Array.isArray( v );
// Two writes of one attribute as one value, or null when they set one thing two ways. Each side of a box is read from its own
// property row, so writes that name different sides (flat, or inside one device) are one value.
export function joinSides( a, b ) {
	if ( same( a, b ) ) {
		return a;
	}
	if ( ! isBox( a ) || ! isBox( b ) ) {
		return null;
	}
	const out = { ...a };
	for ( const [ key, value ] of Object.entries( b ) ) {
		const joined = key in a ? joinSides( a[ key ], value ) : SIDES.includes( key ) ? value : null;
		if ( null === joined ) {
			return null;
		}
		out[ key ] = joined;
	}
	return out;
}

// The target's resting snapshot (tag, link, role, class): the narrowest read width whose snapshot identifies the element
// (has a tag), since a target hidden at a narrow width has no tag there; with none identified, the narrowest one.
export function targetSnap( reads, target ) {
	const snaps = READ_WIDTHS.map( ( w ) => reads.widths?.[ w ]?.[ target.id ] ).filter( Boolean );
	return snaps.find( ( x ) => x.tag ) || snaps[ 0 ] || {};
}

// Why a look has no setting state to go to, or null when `state` is one the DB holds.
export function stateGap( state, held ) {
	if ( held.has( state ) ) {
		return null;
	}
	if ( state.includes( '+' ) ) {
		return `combined-state: the draft styles ${ state } together, and a setting holds one state`;
	}
	if ( 'focus' === state ) {
		return 'focus-differs: keyboard focus paints with the hover look and the theme focus ring (settings.custom.focus); a different per-element focus look has no setting';
	}
	if ( 'active' === state ) {
		return "press: a pressed look is sgs/button's buttonPresets active token (the theme snapshot), not a per-element setting";
	}
	return `no-state-setting: no block setting holds the ${ state } look`;
}

// The state families a visitor enters on any element at any moment (the `states` table's family column): pointer or
// keyboard (hover, focus) and press (active).
const INTERACTION_FAMILIES = [ 'pointer-keyboard', 'press' ];

// The interaction state words of the DB's state vocabulary.
export function interactionStates( db ) {
	return new Set( statesVocabulary( db ).rows.filter( ( r ) => INTERACTION_FAMILIES.includes( r.family ) ).map( ( r ) => r.state ) );
}

// The ground a text colour is read against, held with it (holdDefaults): the element's background colour, or its background
// image where the draft rests on a gradient at every width it is drawn (the gradient paints over the colour, so a block that
// changes its ground colour on a state changes the ground the gradient paints). A gradient clipped to the letters is the
// text's own paint, never its ground.
export function groundOf( rest ) {
	const images = Object.values( rest[ 'background-image' ] || {} );
	const clipped = Object.values( rest[ 'background-clip' ] || {} ).some( ( v ) => 'text' === String( v ).trim() );
	return images.length && ! clipped && images.every( ( v ) => /gradient\(/.test( v ) ) ? 'background-image' : 'background-color';
}

const pathOf = ( effect ) => effect.slice( 0, effect.lastIndexOf( '|' ) );
const propOf = ( effect ) => effect.slice( effect.lastIndexOf( '|' ) + 1 );

// The block's own look in one state, per element: { [LOOSE path]: Set of longhands }. Calibration reads each state setting's
// marker in that state against the block's default read at rest (lib/calibrate.mjs::slotFor), so a change the block makes in the
// state by itself shows in every such reading of the element, as a side effect (`effects`) or under the setting's own
// property, which the marker overrides. A property is the block's own when at least one reading lists it as an effect and
// every reading of that element lists it or owns it; a marker's own side effect (a border following its colour) is in
// that one reading only. An element the default read never saw (a gradient's <defs>, absent from the default paint), and a
// reading that shows or hides the element (its `display` changed), is a marker building structure, never a look.
// A change against the fixture's resting look misses a state value equal to it (a nav link turning primary on hover over
// a fixture whose link already rests primary), so calibration also records each state reading's look as values (`look`,
// lib/calibrate-instances.mjs::stateLook). Given the draft's resting look on the target (rest: { prop: { width: value } }),
// a property is the block's own where a state setting of that property governs the element (the block has a rule for it
// there) and the recorded state value differs from the draft's resting value at a width both state.
// ctxAt( width ): the element's context there for canon() ({ position, direction }: lib/fill-prop.mjs::canon), so a
// keyword canon decides only from the context (min-height auto, text-align start) compares as it paints.
export function defaultStateLook( cal, state, rest = {}, ctxAt = () => ( {} ) ) {
	const known = new Set( Object.keys( cal?.elements || {} ).map( LOOSE ) );
	const readings = {};
	for ( const s of Object.values( cal?.settings || {} ).filter( ( x ) => state === x.state ) ) {
		for ( const path of ( s.slots || [ s.slot ] ).filter( ( p ) => ! known.size || known.has( LOOSE( p ) ) ) ) {
			const effects = ( s.effects || [] ).filter( ( e ) => LOOSE( pathOf( e ) ) === LOOSE( path ) ).map( propOf );
			if ( effects.includes( 'display' ) ) {
				continue;
			}
			( readings[ LOOSE( path ) ] ??= [] ).push( { own: longhands( paintedProps( s ).join( ',' ) ), effects } );
		}
	}
	const out = {};
	for ( const [ path, list ] of Object.entries( readings ) ) {
		const props = [ ...new Set( list.flatMap( ( r ) => r.effects ) ) ].filter( ( p ) => list.every( ( r ) => r.effects.includes( p ) || r.own.includes( p ) ) );
		props.length && ( out[ path ] = new Set( props ) );
	}
	const settings = Object.values( cal?.settings || {} ).filter( ( x ) => state === x.state );
	const governs = ( path, prop ) => settings.some( ( x ) => longhands( paintedProps( x ).join( ',' ) ).includes( prop ) && ( x.slots || [ x.slot ] ).some( ( p ) => LOOSE( p ) === path ) );
	for ( const x of settings ) {
		for ( const [ raw, props ] of Object.entries( x.look || {} ) ) {
			const path = LOOSE( raw );
			if ( known.size && ! known.has( path ) ) {
				continue;
			}
			// A value the same reading lists as changed by its marker (a text gradient turning the letters transparent) is that
			// setting's side effect, not the block's look: a change the block makes by itself is judged across every reading above.
			const marked = new Set( ( x.effects || [] ).filter( ( e ) => LOOSE( pathOf( e ) ) === path ).flatMap( ( e ) => longhands( propOf( e ) ) ) );
			for ( const [ prop, values ] of Object.entries( props ).filter( ( [ p ] ) => ! marked.has( p ) ) ) {
				const differs = Object.entries( values ).some( ( [ w, v ] ) => undefined !== rest[ prop ]?.[ w ] && ! sameValue( prop, canon( prop, v, ctxAt( w ) ), canon( prop, rest[ prop ][ w ], ctxAt( w ) ), PX_TOL ) );
				differs && governs( path, prop ) && ( out[ path ] ??= new Set() ).add( prop );
			}
		}
	}
	return out;
}

// The draft's resting value of each property on a target: { prop: { width: value } }, leaving out a width where the
// property paints nothing (lib/fill-prop.mjs::notPainted: a border side with no width, a decoration with no line).
function restingOf( reads, id ) {
	const out = {};
	for ( const w of READ_WIDTHS ) {
		const snap = reads.widths?.[ w ]?.[ id ];
		const styles = snap?.styles || {};
		for ( const [ prop, v ] of Object.entries( styles ) ) {
			v && ! notPainted( prop, styles, snap ) && ( ( out[ prop ] ??= {} )[ w ] = v );
		}
		// The colour held is the element's own, not the nested carrier's (lib/fill-read-collect.mjs, snap.ownColour).
		snap?.ownColour && ( ( out.color ??= {} )[ w ] = snap.ownColour );
	}
	return out;
}

// The resting value of a property in `rest`, a shorthand read by its longhands (a border colour, by its sides) as the value the painted
// ones share: { width: value }, undefined where they differ or none is painted.
export function wholeOf( rest, prop ) {
	const parts = longhands( prop );
	if ( rest[ prop ] || parts.length < 2 ) {
		return rest[ prop ];
	}
	const out = {};
	for ( const w of READ_WIDTHS ) {
		const values = [ ...new Set( parts.map( ( p ) => rest[ p ]?.[ w ] ).filter( ( v ) => undefined !== v ) ) ];
		if ( values.length > 1 ) {
			return undefined;
		}
		values.length && ( out[ w ] = values[ 0 ] );
	}
	return Object.keys( out ).length ? out : undefined;
}

// Whether the element's own colour differs from the colour read off its nested carrier at some width it is read at.
function ownColourApart( reads, id ) {
	return READ_WIDTHS.some( ( w ) => {
		const snap = reads.widths?.[ w ]?.[ id ];
		return !! snap?.ownColour && !! snap.styles?.color && snap.ownColour !== snap.styles.color;
	} );
}

// The draft's own resting value of `prop` on a target, per width the element is drawn at: { width: value }. Its rendered read,
// else the value a resting rule declares, else (a property that is not inherited, so no rule means its initial value) the
// initial value; an inherited property no rule or read states is left out (lib/css-equivalence/index.mjs::consult holds a
// state value equal to the initial value only where the draft itself rests at it).
function restValue( reads, id, prop ) {
	const out = {};
	for ( const w of READ_WIDTHS ) {
		const snap = reads.widths?.[ w ]?.[ id ];
		if ( ! snap || snap.missing ) {
			continue;
		}
		const v = snap.styles?.[ prop ] ?? reads.declared?.[ w ]?.[ id ]?.[ prop ] ?? ( INHERITED.includes( prop ) ? undefined : initialOf( prop ) ?? undefined );
		undefined !== v && ( out[ w ] = String( v ) );
	}
	return out;
}

// The target's own context per read width, as the state read has it: its position (the snapshot's, else its styles') and
// its direction. Returns { at( width ) (canon's ctx), siblings (resolveProperty's { position, direction } per width) }.
// The parent's display is not part of a target's read, so a value canon decides from it stays undecided.
export function stateContext( reads, id ) {
	const siblings = { position: {}, direction: {} };
	for ( const w of READ_WIDTHS ) {
		const snap = reads.widths?.[ w ]?.[ id ];
		const position = snap?.position ?? snap?.styles?.position;
		position && ( siblings.position[ w ] = position );
		snap?.styles?.direction && ( siblings.direction[ w ] = snap.styles.direction );
	}
	return { at: ( w ) => ( { position: siblings.position[ w ], direction: siblings.direction[ w ] } ), siblings };
}

// The elements a held property is resolved on: the target's slot, the slots its resting writer reaches for a carried
// property (lib/fill-resolve-state.mjs::alternateSlots), and the slots of each resting setting of that property the node
// carries (an icon's ground colour sits on its shape). This is the one place that says whose a slot is:
// - A slot on a separate element (neither holds the other: a form's step counter and its Next button, a testimonial's date and its
//   organisation) paints nothing on the held one, so it is that element's whether or not the draft shows it. A part the block
//   draws in two places, or once per copy, is one part, and a resting setting this element itself wrote is its own wherever its record
//   was measured (a badge's icon, which the block draws in a plain or a circled frame).
// - A carried slot another target of the node reads on its own element is that element's to hold, from its own resting value: the
//   root's hold of its opacity never reaches the caret's hover setting through the caret's resting setting (`apart`: the slots of
//   the node's other targets).
// - The same part inside another target drawn on a separate element is that target's: a label span in another button is that button's.
// An alternate slot that holds the element or sits inside it shares the setting with it.
// Whether one slot path holds the other (the root holds every element, an element holds what sits under it).
const nested = ( a, b ) => {
	const [ x, y ] = [ LOOSE( String( a ?? '' ) ), LOOSE( String( b ?? '' ) ) ];
	return '' === x || '' === y || x === y || x.startsWith( `${ y } > ` ) || y.startsWith( `${ x } > ` );
};
// A setting written from another element (a reviewer's initials on their own ground, or a form's field look written from a block inside it,
// lib/fill-ancestor.mjs) is that element's in every slot it paints, one no target reads included: the target's value is never carried to it.
function holdSlots( cal, node, slot, prop, rest, apart = new Set() ) {
	const owned = ownedParts( cal, node, slot, prop );
	const ofOther = ( attr ) => ( ( o ) => !! o && LOOSE( o.from ) !== LOOSE( slot ) )( ownerOf( node, attr ) );
	const separate = [ ...apart ].filter( ( other ) => ! nested( other, slot ) );
	const inSeparate = ( p ) => separate.some( ( other ) => LOOSE( p ) === other || LOOSE( p ).startsWith( `${ other } > ` ) );
	const mine = ( p ) => nested( p, slot ) || ( partOf( p ) === partOf( slot ) && ! inSeparate( p ) );
	const wrote = ( attr ) => ( ( o ) => !! o && LOOSE( o.from ) === LOOSE( slot ) )( ownerOf( node, attr ) );
	const carried = Object.entries( cal?.settings || {} ).filter( ( [ attr, s ] ) => ! s.state && ! ofOther( attr ) && longhands( paintedProps( s ).join( ',' ) ).includes( prop ) && ! [ undefined, null, '' ].includes( node.attributes?.[ attr ] ) ).flatMap( ( [ attr, s ] ) => ( s.slots || [ s.slot ] ).filter( ( p ) => wrote( attr ) || mine( p ) ) ).filter( ( p ) => ! apart.has( LOOSE( p ) ) );
	return [ ...new Set( [ slot, ...[ ...alternateSlots( cal, prop, rest ).filter( mine ), ...carried ].filter( ( p ) => ! drawnInOwned( p, slot, owned ) ) ] ) ];
}

// The part a slot path names: the class of its last step that has one, so a part drawn in two places (a card's subtitle in
// its body or on its picture) is one part, and a bare tag step belongs to the classed element around it.
const partsOf = ( path ) => String( path ?? '' ).replace( /:nth-of-type\(\d+\)/g, '' ).split( ' > ' ).map( ( step ) => /\..*$/.exec( step )?.[ 0 ] ).filter( Boolean );
const partOf = ( path ) => partsOf( path ).at( -1 ) ?? '';
// Whether a path is, or is drawn inside, one of the `owned` parts (a read more's icon carries its own class inside the read
// more's), the held element itself sitting outside that part.
const drawnInOwned = ( path, slot, owned ) => partsOf( path ).some( ( part ) => owned.has( part ) && ! partsOf( slot ).includes( part ) );

// The other parts whose colour a resting setting of the node wrote this run from the part itself: a hold of that colour
// on the target is not carried to them, each holding its own.
function ownedParts( cal, node, slot, prop ) {
	const colours = longhands( prop ).filter( ( p ) => p.endsWith( 'color' ) );
	const owners = Object.entries( cal?.settings || {} ).filter( ( [ , s ] ) => ! s.state ).map( ( [ attr ] ) => ownerOf( node, attr ) ).filter( ( o ) => o && longhands( o.prop ).some( ( p ) => colours.includes( p ) ) );
	return new Set( owners.map( ( o ) => partOf( o.from ) ).filter( ( part ) => part && part !== partOf( slot ) ) );
}

// Whether the resolver's only answer for a property is a setting the node's content writer decided (lib/fill-prop.mjs::OWNED):
// the same question with nothing owned writes only owned settings.
function decidedByOwner( args ) {
	const owned = OWNED.get( args.node );
	if ( ! owned ) {
		return false;
	}
	const free = resolveProperty( { ...args, owned: {} } );
	return 'written' === free.status && free.writes.length > 0 && free.writes.every( ( w ) => Object.hasOwn( owned, w.attr ) );
}

// Holds the block's own interaction looks the draft does not have on one target (see the header). Returns { writes,
// unmapped, held }; a property the draft's state declares is the state pass's, and a property whose resting value is the
// element's colour follows the colour (currentcolor), so it is held with it when no setting of its own resolves.
// taken: Map attr → value of the node's state settings already written (by a declared look, or a hold from another
// target): a declared look is never overwritten, and two targets holding one setting at different values is a gap.
// A text colour and its ground (groundOf) are held together or not at all: holding one alone would put the draft's colour
// beside the block's own hover colour, a pairing neither paints (a brand ground held under a glyph that still swaps to
// the brand colour vanishes).
// open: the main pass's unmapped rows. A held value is the draft's resting value written into the state setting, so it is written only
// with the resting value it holds against: while a row of the same element's resting property is open (the main pass refused it, its
// per-width shape goes to the width ladder later), the hold is a gap row, never a lone state value beside a resting value no setting holds.
export function holdDefaults( { node, ref, rec, target, cal, db, snapshot, rawSnapshot = null, reads, drafts, held, interaction, taken = new Map(), open = [], round = () => null } ) {
	const out = { writes: [], unmapped: [], held: [] };
	// A target read in a state at rest (target.state: a slider's current dot, draftSlotStates) shows that state's look, not the
	// resting look the block's own hover starts from; where the node has a resting copy of the same part, that copy holds the
	// part's hover settings.
	const pointerLooks = ! ( target.state && ( rec.targets || [] ).some( ( t ) => ! t.state && LOOSE( t.slot ) === LOOSE( target.slot ) ) );
	// A target read in a state no pointer causes (a chosen pill, target.state): a setting written for that state repaints other
	// properties of the element (its border and words following the chosen ground), which are held at that read (below).
	const chosen = target.state && ! interaction.has( target.state ) ? target.state : null;
	if ( ! pointerLooks && ! chosen ) {
		return out;
	}
	const written = Object.keys( node.attributes || {} ).filter( ( a ) => ! [ undefined, null, '' ].includes( node.attributes[ a ] ) );
	const rest = restingOf( reads, target.id );
	// The ancestor whose declared look the element follows on `state` (its own `prop`, else its colour for a property
	// resting at its colour), only where that ancestor's written state look holds the element's change, and its colour's
	// for a property that follows the colour (ancestorHolds).
	const landed = ( from, state, prop, aprop ) => from && ancestorHolds( { cal, state, slot: target.slot, prop, ancestor: from, aprop, taken } ) ? from : null;
	const follows = ( state, prop ) => landed( ancestorLook( reads, rec, target, state, prop ), state, prop, prop ) || ( 'color' !== prop && rest[ prop ] && READ_WIDTHS.every( ( w ) => undefined === rest[ prop ][ w ] || rest[ prop ][ w ] === rest.color?.[ w ] ) && ( ( from ) => landed( from, state, prop, 'color' ) && landed( from, state, 'color', 'color' ) )( ancestorLook( reads, rec, target, state, 'color' ) ) );
	const ctx = stateContext( reads, target.id );
	const read = ( prop ) => READ_WIDTHS.some( ( w ) => reads.widths?.[ w ]?.[ target.id ]?.styles?.[ prop ] );
	const declared = ( state, prop ) => [ ...drafts.values() ].some( ( d ) => d.state === state && ! d.pseudo && ( d.prop === prop || longhands( d.prop ).includes( prop ) ) );
	const isControl = ( t ) => READ_WIDTHS.some( ( w ) => [ 'a', 'button' ].includes( String( reads.widths?.[ w ]?.[ t.id ]?.tag ?? '' ).toLowerCase() ) );
	const ground = groundOf( rest );
	const apart = new Set( ( rec.targets || [] ).filter( ( t ) => t !== target ).map( ( t ) => LOOSE( t.slot ) ) );
	const pair = [ 'color', ground ];
	// An open resting row of `prop` on one of the slots a hold of it is written for.
	const restOpen = ( prop, slots ) => open.find( ( r ) => r.node === ref && ! r.state && ( r.property === prop || longhands( r.property ).includes( prop ) ) && slots.some( ( p ) => LOOSE( p ) === LOOSE( r.slot ) ) && ! heldByOwner( r ) );
	// A reach-only row (lib/fill-resolve-element.mjs: an inherited value read on a part, refused because the setting that would hold it sits on
	// another element) is open only while no element holds it: where every setting the row names was written from the element it sits on,
	// and the part reads that element's own value at each width, the part inherits the written value and its resting value is held. A row
	// whose named setting was never written is held the same way by a written setting that reaches the part (the button's text colour, which
	// the icon's svg inherits, when the icon colour setting is left unset).
	const heldByOwner = ( row ) => {
		// Only a row the main pass refused for where the setting sits (reach-only, unpaired-part) can be held by the setting that owns the value; any other open row is a value nothing wrote.
		if ( ! /^(?:reach-only|unpaired-part):/.test( String( row.reason ?? '' ) ) ) {
			return false;
		}
		const part = ( rec.targets || [] ).find( ( t ) => LOOSE( t.slot ) === LOOSE( row.slot ) );
		// A setting that sits on the element that read it is that element's own, though the resolver placed the write on another of its
		// slots (a button's text colour read on the root and written through its label): the part inherits it from there.
		const onOwn = ( attr, from ) => ( cal?.settings?.[ attr ]?.slots || [ cal?.settings?.[ attr ]?.slot ] ).some( ( p ) => 'string' === typeof p && LOOSE( p ) === LOOSE( from ) );
		const ownedBy = ( attr ) => ( ( o ) => ( o && o.prop === row.property && ( o.direct || onOwn( attr, o.from ) ) ? o : null ) )( ownerOf( node, attr ) );
		// The settings the row names when all of them were written from their own element; when none was, the written settings that reach the part.
		const names = row.refusedAttrs || [];
		const named = names.filter( ownedBy );
		const attrs = named.length === names.length && names.length ? named : named.length ? [] : Object.entries( cal?.settings || {} ).filter( ( [ attr, s ] ) => ( s.reaches || [] ).some( ( p ) => LOOSE( p ) === LOOSE( row.slot ) ) && ownedBy( attr ) ).map( ( [ attr ] ) => attr );
		const compared = attrs.map( ( attr ) => {
			const owner = ownedBy( attr );
			const home = ( rec.targets || [] ).find( ( t ) => LOOSE( t.slot ) === LOOSE( owner.from ) );
			const widths = home && part ? READ_WIDTHS.filter( ( w ) => reads.widths?.[ w ]?.[ part.id ]?.styles?.[ row.property ] && reads.widths?.[ w ]?.[ home.id ]?.styles?.[ row.property ] ) : [];
			return widths.length > 0 && widths.every( ( w ) => reads.widths[ w ][ part.id ].styles[ row.property ] === reads.widths[ w ][ home.id ].styles[ row.property ] );
		} );
		return compared.length > 0 && compared.every( Boolean );
	};
	// An element's own colour apart from its nested carrier's is held on its own: the open resting row was read from the carrier, another
	// element's colour (the element's own is the one it inherits and hands down).
	const ownHeld = ownColourApart( reads, target.id );
	// The open row is the root's and the element is a part of it: the element's own resting value is written by a setting on its own part, and no setting
	// the hold writes paints the part the row was read from (an icon's colour beside an open colour row on the button).
	const restsOnOwnSetting = ( prop, row, writes ) => {
		const on = ( attr, slot ) => ( cal.settings?.[ attr ]?.slots || [ cal.settings?.[ attr ]?.slot ] ).some( ( p ) => 'string' === typeof p && LOOSE( p ) === LOOSE( slot ) );
		return '' === row.slot && '' !== target.slot
			&& Object.entries( cal.settings || {} ).some( ( [ attr, s ] ) => ! s.state && ! [ undefined, null, '' ].includes( node.attributes?.[ attr ] ) && on( attr, target.slot ) && longhands( paintedProps( s ).join( ',' ) ).includes( prop ) )
			&& ! writes.some( ( w ) => on( w.attr, row.slot ) );
	};
	const loneHold = ( prop, slots, res ) => {
		const row = 'written' === res.status && ! ( ownHeld && 'color' === prop ) ? restOpen( prop, slots ) : null;
		return row && ! restsOnOwnSetting( prop, row, res.writes ) ? { status: 'gap', gap: 'rest-open', detail: `its resting ${ prop } on ${ '' === row.slot ? 'the root' : row.slot } is not written (${ String( row.reason ?? 'an open row' ).slice( 0, 120 ) }), and a held value is written only with the resting value it holds against` } : res;
	};
	const gapRow = ( prop, state, why ) => ( { node: ref, block: rec.name, slot: target.slot, property: prop, state, warnsOnly: /^(transform|translate|scale|rotate)$/.test( prop ), value: JSON.stringify( rest[ prop ] || {} ), reason: `default-state: ${ rec.name } changes ${ prop } on ${ state } by itself and the draft does not, and nothing holds it (${ why })` } );
	// The hover colours the site's button preset paints on the block by default (lib/fill-hover-cover.mjs::presetHoverLook) are the block's own look too.
	const presetLook = presetHoverLook( { db, block: rec.name, node, target, rawSnapshot, snapshot, reads, rest } );
	// The theme's link hover colour, on a link whose colour no resting setting of the block paints (lib/fill-hover-cover.mjs::linkHoverLook).
	const ownColour = ( slot ) => Object.entries( cal.settings || {} ).some( ( [ attr, s ] ) => ! s.state && ! [ undefined, null, '' ].includes( node.attributes?.[ attr ] ) && longhands( paintedProps( s ).join( ',' ) ).includes( 'color' ) && ( s.slots || [ s.slot ] ).some( ( p ) => nested( slot, p ) ) );
	const themeLook = linkHoverLook( { db, block: rec.name, node, target, rawSnapshot, snapshot, reads, rest, ownColour } );
	for ( const state of [ ...( pointerLooks ? interaction : [] ), ...( chosen ? [ chosen ] : [] ) ] ) {
		// The chosen state's own default paint is what the resting pass read and judged; only the written settings' effects are held.
		const look = state === chosen ? {} : defaultStateLook( cal, state, rest, ctx.at );
		'hover' === state && [ presetLook, themeLook ].flatMap( ( l ) => Object.entries( l ) ).forEach( ( [ path, props ] ) => ( look[ LOOSE( path ) ] = new Set( [ ...( look[ LOOSE( path ) ] || [] ), ...props ] ) ) );
		const plan = [];
		// A part that keeps `mine` while a box round it is recoloured takes only a state setting that holds under the pointer on that
		// box; otherwise its resting setting holds it (lib/fill-state-rest-hold.mjs).
		const boxed = ( mine ) => boxRecolours( { targets: rec.targets || [], target, state, mine, cal, taken, stateOf: ( t ) => [ ...stateDrafts( reads, t.id ).values() ].find( ( d ) => d.state === state && ! d.pseudo && 'color' === d.prop )?.perWidth } );
		const answers = ( attr ) => answersAbove( db, rec.name, attr, state );
		// Words a block round this one recolours in the state take no colour hold here (lib/fill-state-reach.mjs::recolouredRound).
		const outer = round( state );
		for ( const changed of [ ...new Set( Object.values( look ).flatMap( ( s ) => [ ...s ] ) ) ] ) {
			// A change of the ground colour is a change of the ground the draft paints, a gradient's included.
			const prop = 'background-color' === changed ? ground : changed;
			if ( plan.some( ( x ) => x.prop === prop ) ) {
				continue;
			}
			const shared = wholeOf( rest, prop );
			const composed = ! rest[ prop ] && !! shared;
			composed && ( rest[ prop ] = shared );
			// A link or button inside an element that is neither, drawn in another resting value, holds its own: the wrapper's value never
			// reaches that control's hover setting.
			const controls = new Set( isControl( target ) ? [] : ( rec.targets || [] ).filter( ( t ) => t !== target && isControl( t ) && ( ( theirs ) => READ_WIDTHS.some( ( w ) => undefined !== theirs?.[ w ] && undefined !== rest[ prop ]?.[ w ] && theirs[ w ] !== rest[ prop ][ w ] ) )( restingOf( reads, t.id )[ prop ] ) ).map( ( t ) => LOOSE( t.slot ) ) );
			const slots = holdSlots( cal, node, target.slot, prop, rest[ prop ] || {}, apart ).filter( ( p ) => ( LOOSE( p ) === LOOSE( target.slot ) || ! controls.has( LOOSE( p ) ) ) && partPresent( { path: p, block: rec.name, node, db, cal } ) );
			if ( declared( state, prop ) || ( composed && longhands( prop ).some( ( p ) => declared( state, p ) ) ) || ! slots.some( ( p ) => look[ LOOSE( p ) ]?.has( changed ) ) || ( ! rest[ prop ] && read( prop ) ) ) {
				continue;
			}
			const from = follows( state, prop );
			if ( from ) {
				out.held.push( { node: ref, slot: target.slot, prop, state, reason: `default-state: ${ prop } follows ${ from.slot || 'the root' }, whose ${ state } look the draft declares, so the element changes with it` } );
				continue;
			}
			if ( 'color' === prop && outer ) {
				out.held.push( { node: ref, slot: target.slot, prop, state, reason: `default-state: color follows ${ outer.block } round this block, whose own ${ state } look changes it, and the element states no colour of its own` } );
				continue;
			}
			const gap = ! rest[ prop ] ? `the draft's resting ${ prop } was not read on this element` : stateGap( state, held );
			// An element that takes the property from an ancestor changes with it, so it is held at the ancestor's value in the state (a
			// button's words turn light with the button), not at its own resting value, which the draft never shows there.
			const above = ancestorLook( reads, rec, target, state, prop );
			const inherited = above && [ ...stateDrafts( reads, above.id ).values() ].find( ( d ) => d.state === state && ! d.pseudo && d.prop === prop )?.perWidth;
			const args = { node, block: rec.name, prop, draft: inherited ?? rest[ prop ], baseline: () => undefined, slots, calibration: cal, db, snapshot, log: [], state, siblings: ctx.siblings, rest: composed ? rest[ prop ] : restValue( reads, target.id, prop ) };
			let res = gap ? { status: 'gap', gap } : resolveProperty( args );
			if ( 'color' === prop && 'written' === res.status && ! res.writes.every( ( w ) => answers( w.attr ) ) && boxed( rest[ prop ] ) ) {
				res = { status: 'gap', gap: 'no-setting', detail: `its ${ state } setting holds only under the pointer on the part itself, and the box round it is what changes its colour` };
			}
			// A value only the settings a content writer decided could paint (a brand glyph's hover colour, lib/fill-brand-glyph.mjs)
			// is held by that decision: it is no gap, and it does not drop the ground held with it.
			if ( 'gap' === res.status && ! gap && decidedByOwner( args ) ) {
				out.held.push( { node: ref, slot: target.slot, prop, state, reason: `default-state: ${ prop } on ${ state } is held by the setting a content writer decided from the draft` } );
				continue;
			}
			plan.push( { prop, res: loneHold( prop, slots, res ) } );
		}
		// A state setting the node holds also paints other properties of its element (the record's `effects`: an icon's hover ground,
		// which its border takes on hover while no border colour of its own is set). Those follow the written value, which no default
		// look measured (calibration reads the block with none written), so each is held at the draft's resting value like a change the
		// block makes by itself, unless the draft's state declares it, a written state setting paints it, or it already shows what the
		// written setting gives it in the draft.
		const writtenNow = new Set( [ ...taken.keys(), ...( state === chosen ? written : [] ), ...plan.flatMap( ( x ) => ( 'written' === x.res.status ? x.res.writes.map( ( w ) => w.attr ) : [] ) ) ] );
		const stateLook = ( prop, w ) => ( [ ...drafts.values() ].find( ( d ) => d.state === state && ! d.pseudo && d.prop === prop )?.perWidth ?? rest[ prop ] ?? {} )[ w ];
		for ( const [ attr, setting ] of Object.entries( cal.settings || {} ) ) {
			if ( state !== setting.state || ! writtenNow.has( attr ) ) {
				continue;
			}
			for ( const [ effect, prop ] of ( setting.effects || [] ).flatMap( ( e ) => longhands( propOf( e ) ).map( ( p ) => [ e, p ] ) ) ) {
				const paintedByWritten = Object.entries( cal.settings ).some( ( [ a, o ] ) => o.state === state && writtenNow.has( a ) && longhands( paintedProps( o ).join( ',' ) ).includes( prop ) && ( o.slots || [ o.slot ] ).some( ( x ) => LOOSE( x ) === LOOSE( pathOf( effect ) ) ) );
				if ( ( 'color' === prop && outer ) || plan.some( ( x ) => x.prop === prop ) || declared( state, prop ) || ! rest[ prop ] || paintedByWritten || READ_WIDTHS.every( ( w ) => undefined === rest[ prop ][ w ] || paintedProps( setting ).some( ( p ) => rest[ prop ][ w ] === stateLook( p, w ) ) ) ) {
					continue;
				}
				// The effect lands on the element or on a part of it the same box (a bordered root whose border the icon's shape paints).
				const at = pathOf( effect );
				if ( ! calSameBox( cal, target.slot, at ) || ! partPresent( { path: at, block: rec.name, node, db, cal } ) ) {
					continue;
				}
				const slots = [ ...new Set( [ ...holdSlots( cal, node, target.slot, prop, rest[ prop ], apart ).filter( ( p ) => partPresent( { path: p, block: rec.name, node, db, cal } ) ), at ] ) ];
				plan.push( { prop, res: loneHold( prop, slots, resolveProperty( { node, block: rec.name, prop, draft: rest[ prop ], baseline: () => undefined, slots, calibration: cal, db, snapshot, log: [], state, siblings: ctx.siblings, rest: restValue( reads, target.id, prop ) } ) ) } );
			}
		}
		// The theme's link colour is held only where a setting can hold it: an element with no colour setting keeps the ground hold it
		// would otherwise have, so a colour row for it never drops the ground.
		const themeOnly = 'hover' === state && themeLook[ target.slot ] && ! presetLook[ target.slot ]?.has( 'color' ) && ! defaultStateLook( cal, state, rest, ctx.at )[ LOOSE( target.slot ) ]?.has( 'color' );
		for ( let i = plan.length - 1; themeOnly && i >= 0; i-- ) {
			'color' === plan[ i ].prop && 'written' !== plan[ i ].res.status && plan.splice( i, 1 );
		}
		const pairBroken = pair.every( ( p ) => plan.some( ( x ) => x.prop === p ) ) && plan.some( ( x ) => pair.includes( x.prop ) && 'written' !== x.res.status );
		// A part that keeps its resting value through the row's state, with no state setting of its own that can hold it (the one that reaches it
		// carries the row's look, or none reaches it): the part's own resting setting paints it at its resting value (lib/fill-state-rest-hold.mjs).
		// A part whose resting value is not read, or whose hold waits on a resting row left open, keeps its gap row.
		// A chosen read is never a resting value, so it has no hold on a resting setting, in any state.
		const restHold = ( prop, res ) => ! chosen && ( 'written' === res.status || [ 'no-setting', 'unmapped-element', 'uncalibrated' ].includes( res.gap ) ) && rest[ prop ]
			? restHoldWrites( { node, block: rec.name, target, prop, state, perWidth: rest[ prop ], restValue: restValue( reads, target.id, prop ), siblings: ctx.siblings, cal, db, snapshot, taken, answers: boxed( rest[ prop ] ) ? answers : null } )
			: null;
		const writeRest = ( prop, writes ) => {
			for ( const w of writes ) {
				taken.set( w.attr, w.value );
				const { before, after } = setAttr( node, w );
				out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: target.slot, prop, state, attr: w.attr, before, after, widths: READ_WIDTHS.filter( ( x ) => undefined !== rest[ prop ][ x ] ), how: 'fill-state-hold-rest', hold: `${ rec.name } changes ${ prop } on ${ state }, by itself or through the box round this part, and the draft does not: with no ${ state } setting that can hold it, its own resting setting holds it at the draft's resting value` } );
			}
		};
		// A line with a colour of its own stays while the words it rests in the colour of follow the box.
		for ( const side of chosen === state ? [] : followingLines( { reads, target, rest, widths: READ_WIDTHS } ) ) {
			const byRest = ! declared( state, side ) && ! plan.some( ( x ) => x.prop === side ) && boxed( rest[ side ] ) ? restHold( side, { status: 'gap', gap: 'no-setting' } ) : null;
			byRest && writeRest( side, byRest );
		}
		for ( const { prop, res } of plan ) {
			if ( pairBroken && pair.includes( prop ) && 'written' === res.status ) {
				out.unmapped.push( gapRow( prop, state, `it is held with ${ pair.find( ( p ) => p !== prop ) }, which cannot be` ) );
			} else if ( 'written' === res.status ) {
				for ( const w of res.writes ) {
					const joined = taken.has( w.attr ) ? joinSides( taken.get( w.attr ), w.value ) : w.value;
					if ( taken.has( w.attr ) && ( null === joined || same( joined, taken.get( w.attr ) ) ) ) {
						const byRest = null === joined ? restHold( prop, res ) : null;
						byRest && writeRest( prop, byRest );
						null !== joined || byRest || out.unmapped.push( { node: ref, block: rec.name, slot: target.slot, property: prop, state, value: JSON.stringify( rest[ prop ] ), reason: `default-state: ${ w.attr } already holds ${ JSON.stringify( taken.get( w.attr ) ) } on this block, and this element's resting ${ prop } is ${ JSON.stringify( w.value ) }` } );
						continue;
					}
					taken.set( w.attr, joined );
					const { before, after } = setAttr( node, w );
					out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: target.slot, prop, state, attr: w.attr, before, after, widths: Object.keys( res.included || {} ).map( Number ), how: 'fill-state-hold', hold: `${ rec.name } changes ${ prop } on ${ state } by itself and the draft does not: held at the draft's resting value` } );
				}
			} else if ( 'gap' === res.status ) {
				const follows = rest[ prop ] && READ_WIDTHS.every( ( w ) => undefined === rest[ prop ][ w ] || rest[ prop ][ w ] === rest.color?.[ w ] );
				const byRest = follows && 'color' !== prop ? null : restHold( prop, res );
				byRest ? writeRest( prop, byRest ) : follows && 'color' !== prop
					? out.held.push( { node: ref, slot: target.slot, prop, state, reason: `default-state: ${ prop } follows the element's colour, so the colour's hold holds it` } )
					: out.unmapped.push( gapRow( prop, state, res.detail ? `${ res.gap }: ${ res.detail }` : res.gap ) );
			}
		}
	}
	return out;
}

// The pseudo-element layers a block paints a state look on by default (an `::after` tint over a hovered image), where the draft draws no
// such part: a state setting of the block that paints only `background-color` on layers of one part, whose block default is a colour
// (not the property's initial value), when no target of the node is read at the layer or its part, no look the draft states on any of the
// node's elements is on a pseudo layer, and the node holds no value for it. The setting is written at the property's initial value (a
// transparent tint), which is how the hand-finished sites hold the same layer off. Returns { writes }. taken: Map attr → value of the
// node's state settings written so far. A draft that draws such a layer reads it as a target (its draftSlots), which this never touches.
export function holdAbsentLayers( { node, ref, rec, cal, interaction, reads, taken = new Map() } ) {
	const out = { writes: [] };
	const schema = blockSchema( rec.name ) || {};
	const layerOf = ( slot ) => /^(.*?)(::(?:before|after))$/.exec( String( slot ?? '' ) );
	const read = new Set( ( rec.targets || [] ).map( ( t ) => LOOSE( t.slot ) ) );
	if ( ( rec.targets || [] ).some( ( t ) => [ ...stateDrafts( reads, t.id ).values() ].some( ( d ) => d.pseudo ) ) ) {
		return out;
	}
	for ( const [ attr, setting ] of Object.entries( cal?.settings || {} ) ) {
		const slots = ( setting.slots || [ setting.slot ] ).filter( ( p ) => 'string' === typeof p );
		const props = paintedProps( setting );
		const dflt = schema[ attr ]?.default;
		const off = 1 === props.length ? initialOf( props[ 0 ] ) : undefined;
		if ( ! interaction.has( setting.state ) || 'background-color' !== props[ 0 ] || 1 !== props.length || ! slots.length || ! slots.every( ( p ) => layerOf( p ) ) || 'string' !== typeof off || 'string' !== typeof dflt || '' === dflt || dflt === off ) {
			continue;
		}
		const hostRead = slots.some( ( p ) => read.has( LOOSE( p ) ) || read.has( LOOSE( layerOf( p )[ 1 ] ) ) );
		if ( hostRead || ! [ undefined, null, '' ].includes( node.attributes?.[ attr ] ) || taken.has( attr ) ) {
			continue;
		}
		taken.set( attr, off );
		const { before, after } = setAttr( node, { attr, value: off, merge: 'replace' } );
		out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: slots[ 0 ], prop: props[ 0 ], state: setting.state, attr, before, after, widths: [], how: 'fill-state-absent-layer', hold: `${ rec.name } paints ${ attr } (${ JSON.stringify( dflt ) }) on a ${ setting.state } layer by default and the draft draws no such part: held off at ${ off }` } );
	}
	return out;
}

// The state families whose block defaults answerStateDefaults answers: looks the draft's own page state decides.
const DRAFT_STATE_FAMILIES = [ 'current', 'open' ];

// Whether a block's default paints anything: unset, an empty string and an empty object or list print nothing.
const paintsByDefault = ( v ) => undefined !== v && null !== v && '' !== v && ! ( 'object' === typeof v && ! Object.keys( v ).length );

// Whether a `current` or `open` look only repeats the resting value while the draft changes that property under the pointer (its
// current-and-hover rule, else its hover rule). Saved, the copy would outrank the hover; left unsaved, the block's default for it
// is answered by answerStateDefaults.
function copyHidesHover( { drafts, prop, state, ctx, at } ) {
	if ( ! DRAFT_STATE_FAMILIES.includes( state ) ) {
		return false;
	}
	const differs = ( d ) => Object.entries( d?.perWidth || {} ).some( ( [ w, v ] ) => undefined !== at[ w ] && ! sameValue( prop, canon( prop, v, ctx.at( w ) ), canon( prop, at[ w ], ctx.at( w ) ), PX_TOL ) );
	const under = drafts.get( `${ CURRENT_HOVER }||${ prop }` ) ?? drafts.get( `hover||${ prop }` );
	return ! differs( drafts.get( `${ state }||${ prop }` ) ) && differs( under );
}

// Whether the draft shows a `state` look of one of `props` that differs from the resting value, on a target of this node (at
// one of the setting's slots) or on any target of a block inside it (a list's items, an accordion's headers).
function draftShowsState( { rec, nodes, reads, state, props, slots } ) {
	const clean = ( slot ) => LOOSE( String( slot ?? '' ).replace( /::?(?:before|after)$/, '' ) );
	const same1 = ( a, b ) => clean( a ) === clean( b ) || ( '' !== clean( a ) && '' !== clean( b ) && nested( clean( a ), clean( b ) ) );
	const inside = ( r ) => ( r.children || [] ).flatMap( ( i ) => ( nodes[ i ] ? [ nodes[ i ], ...inside( nodes[ i ] ) ] : [] ) );
	const targets = [ ...rec.targets.filter( ( t ) => ! slots.length || slots.some( ( s ) => same1( s, t.slot ) ) ), ...inside( rec ).flatMap( ( r ) => r.targets ) ];
	return targets.some( ( t ) => {
		const ctx = stateContext( reads, t.id );
		return [ ...stateDrafts( reads, t.id ).values() ].some( ( d ) => {
			if ( d.state !== state || ! props.includes( d.prop ) ) {
				return false;
			}
			const rest = restValue( reads, t.id, d.prop );
			return Object.entries( d.perWidth ).some( ( [ w, v ] ) => undefined === rest[ w ] || ! sameValue( d.prop, canon( d.prop, v, ctx.at( w ) ), canon( d.prop, rest[ w ], ctx.at( w ) ), PX_TOL ) );
		} );
	} );
}

// Every block default of a state no hold answers (any state outside `interaction`) ends here, whether or not the draft shows that
// state. For a `current` or `open` setting the draft shows no look for, the setting is saved empty: the block then prints no rule
// for the state, so the element keeps its resting look and its hover (a saved copy of the resting look would outrank the hover).
// Left as they are: a setting already written; a setting that is the only paint of its element (no resting setting of the same
// property there: the resting writer's); a look the draft does show (written, or its own gap row). A default that cannot be
// saved empty (a number) and a default of any other state (disabled, a page or progress state) is a `kept` row.
// Returns { writes, held }.
export function answerStateDefaults( { node, ref, rec, nodes, cal, db, reads, taken = new Map() } ) {
	const out = { writes: [], held: [] };
	const schema = blockSchema( rec.name ) || {};
	const interaction = interactionStates( db );
	const family = new Map( statesVocabulary( db ).rows.map( ( r ) => [ r.state, r.family ] ) );
	const read = rec.targets.some( ( t ) => READ_WIDTHS.some( ( w ) => Object.keys( reads.widths?.[ w ]?.[ t.id ]?.styles || {} ).length ) );
	const rows = db.prepare( 'SELECT DISTINCT attr_name, attr_type, css_state, css_property, css_element FROM block_attributes WHERE block_slug = ? AND css_state IS NOT NULL ORDER BY attr_name, css_element' ).all( rec.name );
	const atRest = db.prepare( "SELECT 1 FROM block_attributes WHERE block_slug = ? AND css_state IS NULL AND css_property = ? AND IFNULL(css_element, '') = IFNULL(?, '')" );
	const done = new Set();
	for ( const row of rows ) {
		const { attr_name: attr, attr_type: type, css_state: state, css_property: property } = row;
		const dflt = schema[ attr ]?.default;
		if ( done.has( attr ) || ! paintsCss( row ) || interaction.has( state ) || ! paintsByDefault( dflt ) || undefined !== node.attributes?.[ attr ] || taken.has( attr ) ) {
			continue;
		}
		done.add( attr );
		const setting = cal?.settings?.[ attr ];
		const slots = ( setting?.slots || [ setting?.slot ] ).filter( ( p ) => 'string' === typeof p );
		const kept = ( why ) => out.held.push( { node: ref, slot: slots[ 0 ] ?? '', prop: property, state, reason: `kept: ${ rec.name } paints ${ attr } (${ JSON.stringify( dflt ) }) by default ${ why }` } );
		if ( ! DRAFT_STATE_FAMILIES.includes( family.get( state ) ) ) {
			kept( `on ${ state }, a state no draft look decides` );
		} else if ( 'string' !== type ) {
			kept( `and a ${ type } setting cannot be saved empty` );
		} else if ( read && atRest.get( rec.name, property, row.css_element ) && ! draftShowsState( { rec, nodes, reads, state, props: longhands( property ), slots } ) ) {
			taken.set( attr, '' );
			const { before, after } = setAttr( node, { attr, value: '', merge: 'replace' } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: slots[ 0 ] ?? '', prop: property, state, attr, before, after, widths: [], how: 'fill-state-default-off', hold: `${ rec.name } paints ${ attr } (${ JSON.stringify( dflt ) }) on ${ state } by default and the draft shows no ${ state } look of its own there: saved empty, so the block prints no ${ state } rule` } );
		}
	}
	return out;
}

// Writes every state look of every node into the tree in place. opts: { tree, nodes (skeletonNodes), reads, calFor,
// db, snapshot, rawSnapshot (the client's theme-snapshot.json as read, for its motion tokens), rulings (the agreed differences, qa/divergences.json) }. Returns { writes, unmapped, held, patch, patchEntries }: held lists the looks another setting already
// gives (focus as hover); focusSettled lists the refs whose focus-shares-hover rows were settled here and focusPainted maps each ref to the focus looks painted as hover; patch is the theme-snapshot.json patch (settings.custom.focus, settings.custom.buttonPresets,
// styles.elements.link) with patchEntries listing each key it set.
export function fillStates( { tree, nodes, reads, calFor, db, snapshot, rawSnapshot = null, open = [], rulings = [] } ) {
	const flat = [];
	walk( tree, ( n, i ) => {
		flat[ i ] = n;
	} );
	const sink = createPatch();
	const snapOf = ( target ) => targetSnap( reads, target );
	// `ledger`: the state looks this pass ends with no write, unmapped or held row (lib/run-ledger-fill.mjs writes them to the
	// run ledger): { node, block, slot, property, state, value, kind: 'dropped' | 'judged-equal', reason }.
	const out = { writes: [], unmapped: [], held: [], ledger: [] };
	// The focus-shares-hover rows and the focus looks painted as hover, per node (lib/fill-state-focus.mjs::settleFocusRests).
	const shares = [];
	const painted = new Map();
	const interaction = interactionStates( db );
	let ctxOf = null;
	// The motion context (token types, the client's tokens), built on first use; null where the motion schema cannot be read.
	const motionCtx = () => {
		try {
			return ( ctxOf ??= { types: tokenTypes( loadMotionSchema() ), tokens: clientTokens( rawSnapshot ) } );
		} catch {
			return null;
		}
	};
	let mdb = null;
	try {
		mdb = motionDb( db );
	} catch {
		mdb = null;
	}
	// Every look of a target this pass leaves without a record, as a ledger row with its reason.
	const silent = ( rec, target, reason ) => stateDrafts( reads, target.id ).forEach( ( d ) => out.ledger.push( { node: refOf( flat[ rec.index ] ), block: rec.name, slot: `${ target.slot }${ d.pseudo }`, property: d.prop, state: d.state, value: JSON.stringify( d.perWidth ), kind: 'dropped', reason } ) );
	for ( const rec of nodes ) {
		const cal = rec.targets.length ? calFor( rec.name ) : null;
		if ( ! cal ) {
			rec.targets.forEach( ( t ) => silent( rec, t, `${ rec.name } has no calibration, so no state setting is resolved` ) );
			continue;
		}
		// The setting states this block holds: a state another block holds is still a gap here.
		const held = settingStates( db, rec.name );
		const node = flat[ rec.index ];
		const ref = refOf( node );
		// The node's state settings written so far, which a hold never overwrites (holdDefaults).
		const taken = new Map();
		// The node's resting line settings a line detail wrote so far: { attr: { value, state } } (lineConflict).
		const lineTaken = new Map();
		for ( const target of rec.targets ) {
			if ( ! knownPaths( cal ).map( LOOSE ).includes( LOOSE( target.slot ) ) ) {
				silent( rec, target, `"${ target.slot }" is no calibrated path of ${ rec.name }, so its state looks are not resolved` );
				continue;
			}
			// Transition timings follow CSS direction semantics (lib/fill-timing.mjs), not the one-look-one-state rule below.
			// The paint-only hover layer the motion writer gives the element, decided as it decides it.
			const paintOnly = Boolean( mdb && paintOnlyLayer( { reads, id: target.id, holds: () => motionHolds( mdb, rec, target, ( el ) => exactHome( db, rec.name, cal, el ) ), mdb, ctx: motionCtx, cal, slot: target.slot, db, block: rec.name } ) || ( painterPart( rec.name, target.slot, mdb.targetsOf( rec.name ) ) && splitTimingLayer( { reads, id: target.id, ctx: motionCtx, bare: defaultTiming( cal, target.slot ) } ) ) );
			const timing = timingWrites( { node, ref, rec, target, cal, db, snapshot, reads, held, paintOnly, earlier: out.writes } );
			out.writes.push( ...timing.writes );
			out.unmapped.push( ...timing.unmapped );
			// The underline the draft shows under the current item of a list (lib/fill-current-indicator.mjs).
			const indicator = currentIndicatorWrites( { node, ref, rec, target, cal, db, snapshot, reads, taken } );
			out.writes.push( ...indicator.writes );
			out.unmapped.push( ...indicator.unmapped );
			const drafts = withNestedLooks( reads, rec, target, stateDrafts( reads, target.id ) );
			const ctx = stateContext( reads, target.id );
			const hidden = SURFACE_BLOCKS.includes( rec.name ) && hiddenAtRest( reads, target.id );
			const tokenLooks = {};
			// Asks of a hover look the finished block shows on this target whether the draft makes it on keyboard focus too, and keeps the
			// row where it does not. attrs: the settings written for it, or what already gives it.
			const askFocus = ( { prop, pseudo, perWidth, slot, attrs, inside = false } ) => {
				const reason = focusSharesHover( { drafts, pseudo, prop, snap: snapOf( target ), attrs, inside } );
				reason && shares.push( { node, ref, rec, row: { node: ref, block: rec.name, slot, property: prop, state: 'focus', value: JSON.stringify( perWidth ), reason } } );
			};
			// Whether a state look differs from the element's resting look at any width.
			const changes = ( prop, perWidth ) => ( ( rest ) => Object.entries( perWidth ).some( ( [ w, v ] ) => undefined !== rest[ w ] && ! sameValue( prop, canon( prop, v, ctx.at( w ) ), canon( prop, rest[ w ], ctx.at( w ) ), PX_TOL ) ) )( restValue( reads, target.id, prop ) );
			// A link whose underline is the block's `sweep` (lib/fill-underline-sweep.mjs): the looks its hover grows are the setting's own,
			// so they are settled as held by it, never written to another setting or raised as a gap.
			const snaps = Object.fromEntries( READ_WIDTHS.map( ( w ) => [ w, reads.widths?.[ w ]?.[ target.id ] ] ).filter( ( [ , s ] ) => s && ! s.missing ) );
			const found = Object.keys( snaps ).length && ! hidden ? sweepResult( { db, cal, block: rec.name, slot: target.slot, snaps, reads, id: target.id } ) : null;
			// Only where the node holds the sweep: a write the owner check refused leaves nothing for the setting to hold.
			const sweep = found && found.writes.every( ( w ) => same( node.attributes?.[ w.attr ], w.value ) ) ? found : null;
			// A line detail's looks go last, in LINE_STATE_ORDER, so the state that keeps a shared resting line setting is fixed
			// (lib/fill-state-line-detail.mjs::lineConflict); every other look keeps the read's order.
			const rank = ( d ) => ( LINE_DETAILS.includes( d.prop ) ? 1 + ( LINE_STATE_ORDER.includes( d.state ) ? LINE_STATE_ORDER.indexOf( d.state ) : LINE_STATE_ORDER.length ) : 0 );
			for ( const { state, prop, pseudo, perWidth, read, draftDefect, script } of [ ...drafts.values() ].map( ( d, i ) => [ d, i ] ).sort( ( a, b ) => rank( a[ 0 ] ) - rank( b[ 0 ] ) || a[ 1 ] - b[ 1 ] ).map( ( [ d ] ) => d ) ) {
				if ( sweep && 'hover' === state && ( pseudo ? sweep.kinds.includes( 'layer' ) : sweep.kinds.includes( 'background' ) && [ 'background-size', 'background-image', 'background-position' ].includes( prop ) ) ) {
					out.ledger.push( { node: ref, block: rec.name, slot: `${ target.slot }${ pseudo }`, property: prop, state, value: JSON.stringify( perWidth ), kind: 'judged-equal', reason: `held-by-setting: ${ sweep.writes[ 0 ].attr } sweep draws this look (its line grows on hover)` } );
					askFocus( { prop, pseudo, perWidth, slot: `${ target.slot }${ pseudo }`, attrs: [ sweep.writes[ 0 ].attr ] } );
					continue;
				}
				// A look of the current item while hovered is written once the node's settings are known (lib/fill-current-hover.mjs), below.
				if ( CURRENT_HOVER === state && ! pseudo ) {
					continue;
				}
				if ( ! pseudo && copyHidesHover( { drafts, prop, state, ctx: stateContext( reads, target.id ), at: restValue( reads, target.id, prop ) } ) ) {
					out.ledger.push( { node: ref, block: rec.name, slot: target.slot, property: prop, state, value: JSON.stringify( perWidth ), kind: 'judged-equal', reason: `current-copy: the draft's ${ state } ${ prop } repeats its resting one and its hovered look differs, so a saved copy would hide the hover` } );
					continue;
				}
				// A pseudo-element look goes to that layer's calibrated path, as the resting writer sends it
				// (lib/fill-resolve.mjs), and never to a theme token: the site ring and press tokens paint the element.
				const slot = `${ target.slot }${ pseudo }`;
				if ( pseudo && ! knownPaths( cal ).map( LOOSE ).includes( LOOSE( slot ) ) ) {
					out.unmapped.push( { node: ref, block: rec.name, slot, property: prop, state, value: JSON.stringify( perWidth ), reason: `unmapped-element: the draft paints ${ pseudo } under ${ state } on "${ target.slot }" and ${ rec.name } has no calibrated ${ pseudo } there` } );
					continue;
				}
				if ( mdb && 'hover' === state && ! pseudo && MOTION_STATE_PROPS.includes( prop ) && motionHolds( mdb, rec, target, ( el ) => exactHome( db, rec.name, cal, el ) ) ) {
					// Only what the motion writer writes (lib/fill-motion.mjs reads the same lib/fill-state-motion.mjs::stateHover) is left to it;
					// a hover transform it cannot hold (a var() or calc(), a width with none) is raised below with its reason.
					const held = stateHover( reads, target );
					if ( held.base ) {
						held.gaps.forEach( ( reason ) => out.unmapped.push( { node: ref, block: rec.name, slot: target.slot, property: prop, state, value: JSON.stringify( perWidth ), reason: `hover-motion: ${ reason }` } ) );
						// The motion layer or the button preset gives this look, and plays it on keyboard focus too.
						changes( prop, perWidth ) && askFocus( { prop, pseudo, perWidth, slot, attrs: [ 'the hover movement' ] } );
						continue;
					}
				}
				if ( 'focus' === state && same( drafts.get( `hover|${ pseudo }|${ prop }` )?.perWidth, perWidth ) ) {
					out.held.push( { node: ref, slot: target.slot, prop, state, reason: 'focus paints with hover: the hover setting writes it' } );
					( painted.get( ref ) || painted.set( ref, [] ).get( ref ) ).push( prop );
					continue;
				}
				if ( ! pseudo && tokenRoute( { state, prop, held, block: rec.name, node, slot: target.slot, tag: snapOf( target ).tag, role: snapOf( target ).role } ) ) {
					( tokenLooks[ state ] ??= {} )[ prop ] = pickValue( perWidth );
					continue;
				}
				const atRest = 'open' === state && hidden && ! held.has( state );
				// An opener's open-panel look the block holds no open setting for is the look its hover setting holds
				// (lib/fill-state-script.mjs::openAsHover); the write is then a hover write.
				const asHover = ! atRest && ! pseudo && openAsHover( { script, state, held, hasHover: candidates( db, rec.name, prop, 'hover' ).length > 0, hasOpen: candidates( db, rec.name, prop, 'open' ).length > 0, hoverLook: drafts.has( `hover|${ pseudo }|${ prop }` ) } );
				const writeState = asHover ? 'hover' : state;
				// A line detail set only in the state that draws the line is the resting setting's (lib/fill-state-line-detail.mjs).
				const stateLine = ( ( d ) => d && Object.fromEntries( Object.entries( d.perWidth ).map( ( [ w, v ] ) => [ w, lineOf( d.prop, v ) ] ).filter( ( [ , v ] ) => null !== v ) ) )( drafts.get( `${ state }|${ pseudo }|text-decoration-line` ) ?? drafts.get( `${ state }|${ pseudo }|text-decoration` ) );
				const lineDetail = ! atRest && ! asHover && ! pseudo && lineDetailAtRest( { db, block: rec.name, prop, state, rest: restValue( reads, target.id, prop ), restLine: restLineOf( reads, target.id ), stateLine: stateLine ?? {} } );
				const gap = atRest || lineDetail ? null : stateGap( writeState, held );
				// A resting setting whose value paints this look in this state (linkUnderline: hover) answers before the state settings do,
				// in any state the site look read its values in (hover, focus, active, or a condition such as current or open: enumStateReads).
				const chosen = pseudo || atRest || asHover || lineDetail ? null : stateChoice( { cal, slot, prop, rest: restValue( reads, target.id, prop ), draft: perWidth, state } );
								const choice = chosen && chosen.writes.map( ( w ) => choiceConflict( { setting: cal.settings?.[ w.attr ], attr: w.attr, prop, rest: restValue( reads, target.id, prop ), value: w.value, current: node.attributes?.[ w.attr ], owner: ownerOf( node, w.attr ), taken: taken.get( w.attr ), slot: target.slot } ) ).find( Boolean );
				const resolved = choice ? { status: 'gap', gap: 'conflict', detail: choice } : chosen ?? ( gap ? { status: 'gap', gap } : resolveProperty( { node, block: rec.name, prop, draft: perWidth, baseline: () => undefined, slots: [ slot, ...( atRest || asHover ? [] : openSlots( cal, prop, slot, state ) ) ].concat( atRest ? [] : partStateSlots( { db, cal, block: rec.name, prop, slot, state: writeState } ) ), calibration: cal, db, snapshot, log: [], state: atRest || lineDetail ? null : writeState, siblings: ctx.siblings, rest: pseudo ? undefined : restValue( reads, target.id, prop ) } ) );
				// A line detail's resting setting holds one value for every state: a second state asking another value, or a value
				// another writer gave the setting, is a conflict row, never an overwrite (lib/fill-state-line-detail.mjs::lineConflict).
				const lineClash = lineDetail && 'written' === resolved.status ? resolved.writes.map( ( w ) => lineConflict( { attr: w.attr, value: w.value, current: node.attributes?.[ w.attr ], earlier: lineTaken.get( w.attr ), prop } ) ).find( Boolean ) : null;
				let res = lineClash ? { status: 'gap', gap: lineClash } : resolved;
				// A link's own hover line that no setting of the part paints is the block's link underline setting's.
				if ( 'gap' === res.status && String( res.gap ).startsWith( 'no-' ) && 'hover' === state && ! pseudo && 'text-decoration-line' === prop ) {
					res = linkHoverResult( { db, cal, block: rec.name, slot: target.slot, draft: perWidth, snaps, attributes: node.attributes } ) ?? res;
				}
				// A colour no setting of the element itself holds, drawn by a part inside it through inheritance: the part's own state
				// setting holds it (lib/fill-state-host.mjs::inheritingSlots).
				const heirs = 'gap' === res.status && 'color' === prop && ! pseudo && ! atRest && ! lineDetail && [ 'no-setting', 'no-state-setting' ].includes( String( res.gap ).split( ':' )[ 0 ] ) ? inheritingSlots( { rec, target, reads, stated: ( t ) => [ ...stateDrafts( reads, t.id ).values() ].some( ( d ) => d.state === state && ! d.pseudo && 'color' === d.prop ) } ) : [];
				if ( heirs.length && ! stateGap( writeState, held ) ) {
					const through = resolveProperty( { node, block: rec.name, prop, draft: perWidth, baseline: () => undefined, slots: heirs, calibration: cal, db, snapshot, log: [], state: writeState, siblings: ctx.siblings, rest: restValue( reads, target.id, prop ) } );
					res = 'written' === through.status && through.writes.every( ( w ) => ! taken.has( w.attr ) || null !== joinSides( taken.get( w.attr ), w.value ) ) ? through : res;
				}
				if ( 'written' === res.status ) {
					for ( const w of res.writes ) {
						const { before, after } = setAttr( node, w );
						atRest || lineDetail || taken.set( w.attr, joinSides( taken.get( w.attr ), w.value ) ?? w.value );
						lineDetail && lineTaken.set( w.attr, { value: w.value, state } );
						out.writes.push( { node: ref, index: rec.index, block: rec.name, slot, prop, state: writeState, attr: w.attr, before, after, widths: Object.keys( res.included || {} ).map( Number ), how: 'fill-state', ...( 'code' === read ? { read } : {} ), ...( draftDefect ? { draftDefect } : {} ), ...( script ? { script: script.kind } : {} ), ...( atRest ? { surface: 'open look written as the resting look' } : {} ), ...( asHover ? { via: 'the draft shows this while the panel is open; the block holds no open setting for it, so its hover setting takes it' } : {} ), ...( lineDetail ? { via: `line-detail: the draft draws no line at rest and sets ${ prop } only on ${ state }, where the line is drawn; the resting setting paints the line in every mode that draws one` } : {} ) } );
					}
					const attrs = res.writes.map( ( w ) => w.attr );
					'hover' === state && askFocus( { prop, pseudo, perWidth, slot, attrs, inside: ! pseudo && focusInside( { db, rec, target, nodes, snapOf, cal, attrs } ) } );
				} else if ( 'equal' === res.status ) {
					out.ledger.push( { node: ref, block: rec.name, slot, property: prop, state, value: JSON.stringify( perWidth ), kind: 'judged-equal', reason: `lib/fill-prop.mjs::resolveProperty returned equal: no tier of the draft's ${ state } value differs from what the node shows (lib/fill-prop.mjs::tiersDiffering), so nothing is written` } );
				} else if ( 'gap' === res.status ) {
					out.unmapped.push( { node: ref, block: rec.name, slot: target.slot, property: prop, state, value: JSON.stringify( perWidth ), reason: scriptGapReason( script, state, `${ asHover ? 'tried as the hover setting: ' : '' }${ res.detail ? `${ res.gap }: ${ res.detail }` : res.gap }` ) } );
				}
			}
			// A link the theme underlines on hover and keyboard focus where the block stands, and the draft never does.
			const unlined = hidden ? null : linkPlainResult( { db, cal, rec, slot: target.slot, snaps, looks: drafts, nodes, flat, reads, attributes: node.attributes } );
			for ( const w of unlined?.writes ?? [] ) {
				const { before, after } = setAttr( node, w );
				out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: unlined.slot, prop: 'text-decoration-line', state: null, attr: w.attr, before, after, widths: Object.keys( unlined.included ).map( Number ), how: unlined.how } );
			}
			if ( ! hidden ) {
				const hold = holdDefaults( { node, ref, rec, target, cal, db, snapshot, rawSnapshot, reads, drafts, held, interaction, taken, open, round: ( state ) => recolouredRound( { reads, nodes, writes: out.writes, rec, target, state } ) } );
				out.writes.push( ...hold.writes );
				out.unmapped.push( ...hold.unmapped );
				out.held.push( ...hold.held );
				const cover = hoverCover( { node, ref, rec, target, cal, db, reads, taken, rawSnapshot } );
				out.writes.push( ...cover.writes );
				out.unmapped.push( ...cover.unmapped );
			}
			const ring = ringLook( { drafts, reads, id: target.id, snap: snapOf( target ), focus: tokenLooks.focus } );
			ring?.looks && Object.assign( tokenLooks, ring.looks );
			tokenLooks.focus && ( tokenLooks.focusRest = restShadow( reads, target.id ) );
			ring?.gap && out.unmapped.push( { node: ref, block: rec.name, slot: target.slot, ...ring.gap } );
			if ( Object.keys( tokenLooks ).length ) {
				const snap = snapOf( target );
				const from = { node: ref, block: rec.name, slot: target.slot, index: rec.index };
				const unruled = unruledTokenLooks( { looks: tokenLooks, from, entries: rulings } );
				out.held.push( ...unruled.held );
				out.unmapped.push( ...applyTokenLooks( { looks: unruled.looks, sink, from, target: { tag: snap.tag, href: snap.href, role: snap.role, className: snap.className, pressRoot: '' === target.slot && null !== pressVariant( rec.name, node ) }, variant: pressVariant( rec.name, node ), owned: ownedBySetting( cal, target.slot ) } ) );
			}
		}
		// The current item the draft keeps in its look while hovered, where the block's hover look would paint over it: judged once every
		// target of the node has written its settings (lib/fill-current-hover.mjs), whichever target's look wrote the current setting.
		// Answered first, so the hovered current item is judged knowing which current settings are saved empty.
		const defaults = answerStateDefaults( { node, ref, rec, nodes, cal, db, reads, taken } );
		for ( const target of rec.targets ) {
			if ( ! knownPaths( cal ).map( LOOSE ).includes( LOOSE( target.slot ) ) || ( SURFACE_BLOCKS.includes( rec.name ) && hiddenAtRest( reads, target.id ) ) ) {
				continue;
			}
			const hovered = currentHoverRows( { ref, rec, target, cal, db, drafts: stateDrafts( reads, target.id ), rest: restingOf( reads, target.id ), taken, gap: stateGap( CURRENT_HOVER, held ) ?? '' } );
			out.unmapped.push( ...hovered.unmapped );
			out.held.push( ...hovered.held );
		}
		// A part showing a painted part's colour by inheritance, which the draft draws in a resting colour of its own, keeps it through
		// that part's state (lib/fill-state-rest-hold.mjs::inheritedHolds).
		for ( const held of inheritedHolds( { writes: out.writes.filter( ( w ) => ref === w.node ), targets: rec.targets.filter( ( t ) => ! t.state ), restOf: ( t ) => restingOf( reads, t.id ).color, stateOf: ( t, state ) => [ ...stateDrafts( reads, t.id ).values() ].find( ( d ) => d.state === state && ! d.pseudo && 'color' === d.prop )?.perWidth, draftsState: ( t, state ) => [ ...stateDrafts( reads, t.id ).values() ].some( ( d ) => d.state === state && ! d.pseudo && 'color' === d.prop ), args: { node, block: rec.name, restValueOf: ( t ) => restValue( reads, t.id, 'color' ), siblings: stateContext( reads, rec.targets[ 0 ].id ).siblings, cal, db, snapshot, taken } } ) ) {
			for ( const w of held.writes ) {
				const { before, after } = setAttr( node, w );
				out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: held.target.slot, prop: 'color', state: held.state, attr: w.attr, before, after, widths: READ_WIDTHS.filter( ( x ) => undefined !== held.perWidth[ x ] ), how: 'fill-state-hold-rest', hold: `${ rec.name } passes a ${ held.state } colour down to this part and the draft draws it in its own resting colour: its own resting setting holds it` } );
			}
		}
		out.writes.push( ...holdAbsentLayers( { node, ref, rec, cal, interaction, reads, taken } ).writes );
		out.writes.push( ...defaults.writes );
		out.held.push( ...defaults.held );
	}
	// A look no setting of the element holds, which an enclosing block paints on every such child (lib/fill-state-host.mjs::hostStateLooks).
	const hosted = hostStateLooks( { unmapped: out.unmapped, nodes, flat, calFor, db, snapshot, states: interaction, holdsState: ( block ) => settingStates( db, block ), restOf: ( rec, row ) => restValue( reads, rec.targets.find( ( t ) => '' === t.slot )?.id, row.property ) } );
	out.writes.push( ...hosted.writes );
	out.unmapped = hosted.unmapped;
	const rests = settleFocusRests( { rows: shares, painted, db } );
	out.writes.push( ...rests.writes );
	out.unmapped.push( ...rests.unmapped, ...sink.conflicts.map( conflictRow ) );
	// focusSettled and focusPainted go on to lib/fill-state-focus.mjs::lateFocusRests, for the hover looks a later pass writes.
	return { ...out, patch: sink.patch, patchEntries: sink.entries, focusSettled: [ ...new Set( shares.map( ( r ) => r.ref ) ) ], focusPainted: painted };
}
