// Where a state look of a target comes from (Spec 48 FR-48-81): the draft's state looks per target (stateDrafts), the
// ancestor whose pointer-state look an element's inherited property follows (ancestorLook), the look a part takes from the draft's own parent of it (withNestedLooks), and the motion part whose
// sgsMotion hover layer holds a target's hover transform (motionHolds). Used by lib/fill-state.mjs.
import { READ_WIDTHS } from './fill-read.mjs';
import { TIMING_PROPS } from './fill-timing.mjs';
import { INHERITED } from './fill-prop.mjs';
import { LOOSE } from './resolve.mjs';
import { longhands } from './calibrate-props.mjs';
import { paintedProps } from './css-families.mjs';

// What an ancestor's hover can leave in an element's own settings.
const PAINT = /^(color|background-color|background-image|border-[a-z-]*color|box-shadow|text-shadow|opacity)$/;

// One target's state looks grouped by state, pseudo-element and property across the read widths: Map
// `${state}|${pseudo-element or ''}|${prop}` →
// { state, prop, pseudo, perWidth, read ('code' when any width's value was read from the stylesheet), draftDefect (the draft ID of a
// declaration the draft never paints, built from the code: lib/fill-state-defect.mjs) }. A combination of states (hover on the current item) keeps every word, joined by `+`.
// reads: readDraft's result; id: the target id.
export function stateDrafts( reads, id ) {
	const out = new Map();
	for ( const w of READ_WIDTHS ) {
		// An ancestor-driven look first, so the element's own look of the same property overwrites it.
		for ( const look of [ ...( reads.states?.[ w ]?.looks?.[ id ] || [] ) ].sort( ( x, y ) => Boolean( y.ancestorDriven ) - Boolean( x.ancestorDriven ) ) ) {
			const state = [ ...look.states ].sort().join( '+' );
			// The rendered value is what Fill writes (code first, the render confirms): a property with no render read
			// (an unresolved var() or currentcolor in its declared text) is not written from its declaration.
			for ( const prop of Object.keys( look.declared ).filter( ( p ) => ! TIMING_PROPS.includes( p ) ) ) {
				// A look read from the stylesheet (read 'code': a state no browser can enter) has no rendered value; its declared
				// value is the value. An entered look's rendered value wins over a code look of the same state and property.
				const code = 'code' === look.read;
				const value = look.rendered?.[ prop ] ?? ( code ? look.declared[ prop ] : undefined );
				if ( ! value ) {
					continue;
				}
				// Of an ancestor's hover, the element's own settings hold only what it paints (the motion layer holds movement).
				if ( look.ancestorDriven && ! PAINT.test( prop ) ) {
					continue;
				}
				// A look on a pseudo-element (`::after` under :hover) is that layer's own look, kept apart from the element's.
				const pseudo = look.pseudo || '';
				const key = `${ state }|${ pseudo }|${ prop }`;
				const e = out.get( key ) || { state, prop, pseudo, perWidth: {}, byCode: {}, read: 'entered' };
				look.draftDefect && ( e.draftDefect = look.draftDefect );
				look.script && ( e.script = look.script );
				if ( code && undefined !== e.perWidth[ w ] ) {
					continue;
				}
				// The ancestor whose hover gives the value (its data-dc-tpl), where the element's own look does not.
				look.ancestorDriven ? ( e.driver = look.ancestorDriven.id ) : delete e.driver;
				e.perWidth[ w ] = value;
				e.byCode[ w ] = code;
				e.read = Object.values( e.byCode ).some( Boolean ) ? 'code' : 'entered';
				out.set( key, e );
			}
		}
	}
	return out;
}

// A part's state looks, with the hovered parent taken from the draft's own nesting where the block prints the part outside it (an
// icon the draft draws inside its link, which the block prints beside the link): the pointer on the draft's parent changes the
// part's inherited colour, and CSS inheritance cannot carry that in the clone, so the part's own state setting takes it. A part
// takes it that draws text or a glyph, declares no colour of its own, rests in the parent's colour and has no look of that state
// itself. The parent is the nearest target round it that declares a colour, at rest or in the state.
// drafts: stateDrafts( reads, target.id ), added to and returned.
export function withNestedLooks( reads, rec, target, drafts ) {
	const snap = ( t, w ) => reads.widths?.[ w ]?.[ t.id ];
	const inked = READ_WIDTHS.some( ( w ) => snap( target, w )?.iconKind || snap( target, w )?.text || snap( target, w )?.svg?.followsColour );
	const declared = ( t ) => READ_WIDTHS.some( ( w ) => undefined !== reads.declared?.[ w ]?.[ t.id ]?.color );
	if ( ! inked || declared( target ) ) {
		return drafts;
	}
	const holds = ( a ) => a !== target && READ_WIDTHS.some( ( w ) => snap( target, w )?.el?.startsWith( `${ snap( a, w )?.el }.` ) );
	const depth = ( a ) => Math.max( ...READ_WIDTHS.map( ( w ) => snap( a, w )?.el?.length ?? 0 ) );
	const slotAbove = ( a ) => ( '' === a.slot ? '' !== target.slot : target.slot.startsWith( `${ a.slot } ` ) );
	const around = ( rec.targets || [] ).filter( holds ).map( ( a ) => ( { a, looks: stateDrafts( reads, a.id ) } ) ).sort( ( x, y ) => depth( y.a ) - depth( x.a ) );
	for ( const state of [ 'hover', 'active' ] ) {
		const key = `${ state }||color`;
		const near = drafts.has( key ) ? null : around.find( ( x ) => declared( x.a ) || x.looks.has( key ) );
		const look = near?.looks.get( key );
		if ( ! look ) {
			continue;
		}
		// Every target of the parent's element is that one parent: the block nests the part in it if any of them is a slot above.
		const parent = around.filter( ( x ) => depth( x.a ) === depth( near.a ) );
		const rests = READ_WIDTHS.every( ( w ) => snap( target, w )?.styles?.color === undefined || snap( near.a, w )?.styles?.color === undefined || snap( target, w ).styles.color === snap( near.a, w ).styles.color );
		if ( rests && ! parent.some( ( x ) => slotAbove( x.a ) ) ) {
			drafts.set( key, { state, prop: 'color', pseudo: '', perWidth: look.perWidth, byCode: look.byCode, read: look.read } );
		}
	}
	return drafts;
}

// The write by which a block round this element recolours the words it inherits on `state`: this pass put the draft's
// colour for that state on an element of another block that the draft draws round this one, that colour differs from the
// element's resting one, and this element states no colour of its own. A hover hold on the element's own setting would keep its words still under the pointer while the
// draft's change with the box. writes: the pass's state writes so far (parents come before what they hold). Returns the
// write or null.
//
// With no such write the box can still take its colour from the theme (a card that is a link). Where the block changes no colour
// on the element itself (byItself false: a change it records on a part is no change of these words), the draft alone decides:
// the nearest box round it that declares a colour, at rest or in the state, changes it, and the element rests in that box's
// colour, so with no hold the words inherit what the box does. That case returns { block }, the box's.
export function recolouredRound( { reads, nodes, writes, rec, target, state, byItself = true } ) {
	const stated = ( v ) => undefined !== v && ! /^(inherit|currentcolor|unset)$/i.test( String( v ).trim() );
	if ( READ_WIDTHS.some( ( w ) => stated( reads.declared?.[ w ]?.[ target.id ]?.color ) ) ) {
		return null;
	}
	const at = ( t, w ) => reads.widths?.[ w ]?.[ t.id ]?.el;
	const round = ( a ) => READ_WIDTHS.some( ( w ) => at( target, w )?.startsWith( `${ at( a, w ) }.` ) );
	const changes = ( a ) => ( ( look ) => !! look && READ_WIDTHS.some( ( w ) => ( ( rest, v ) => undefined !== rest && undefined !== v && rest !== v )( reads.widths?.[ w ]?.[ a.id ]?.styles?.color, look[ w ] ) ) )( stateDrafts( reads, a.id ).get( `${ state }||color` )?.perWidth );
	const painted = ( x ) => ( nodes.find( ( r ) => r.index === x.index )?.targets || [] ).some( ( a ) => a.slot === x.slot && round( a ) && changes( a ) );
	const written = writes.find( ( x ) => 'fill-state' === x.how && x.state === state && 'color' === x.prop && x.index !== rec.index && painted( x ) );
	if ( written || byItself ) {
		return written || null;
	}
	const inked = ( a ) => READ_WIDTHS.some( ( w ) => undefined !== reads.declared?.[ w ]?.[ a.id ]?.color ) || stateDrafts( reads, a.id ).has( `${ state }||color` );
	const depth = ( a ) => Math.max( ...READ_WIDTHS.map( ( w ) => at( a, w )?.length ?? 0 ) );
	const boxes = nodes.filter( ( r ) => r.index !== rec.index ).flatMap( ( r ) => ( r.targets || [] ).filter( ( a ) => round( a ) && inked( a ) ).map( ( a ) => ( { a, block: r.name } ) ) );
	const nearest = Math.max( ...boxes.map( ( x ) => depth( x.a ) ) );
	const rests = ( a ) => READ_WIDTHS.every( ( w ) => ( ( mine, theirs ) => undefined === mine || undefined === theirs || mine === theirs )( reads.widths?.[ w ]?.[ target.id ]?.styles?.color, reads.widths?.[ w ]?.[ a.id ]?.styles?.color ) );
	return boxes.find( ( x ) => depth( x.a ) === nearest && changes( x.a ) && rests( x.a ) ) || null;
}

// The ancestor target whose `state` look the element's inherited `prop` follows: a pointer state (hover, active) holds on
// every ancestor of the element under the pointer, so an element that declares no `prop` of its own at any read width
// takes the nearest ancestor target's (rec.targets, by slot path) that declares `prop` at rest or in that state, and it
// changes on that state when that ancestor's state look declares it. Returns the ancestor target or null.
export function ancestorLook( reads, rec, target, state, prop ) {
	if ( ! [ 'hover', 'active' ].includes( state ) || ! INHERITED.includes( prop ) || READ_WIDTHS.some( ( w ) => undefined !== reads.declared?.[ w ]?.[ target.id ]?.[ prop ] ) ) {
		return null;
	}
	const above = ( a ) => ( '' === a.slot ? '' !== target.slot : target.slot.startsWith( `${ a.slot } ` ) );
	const states = ( a ) => [ ...stateDrafts( reads, a.id ).values() ].some( ( d ) => d.state === state && ! d.pseudo && d.prop === prop );
	const declares = ( a ) => states( a ) || READ_WIDTHS.some( ( w ) => undefined !== reads.declared?.[ w ]?.[ a.id ]?.[ prop ] );
	const nearest = ( rec.targets || [] ).filter( ( a ) => above( a ) && declares( a ) ).sort( ( a, b ) => b.slot.length - a.slot.length )[ 0 ];
	if ( nearest && states( nearest ) ) {
		return nearest;
	}
	// A setting is one value for every instance of a repeated part (the icon of each accordion item). The instance read here sits under an
	// ancestor whose look does not change, while the same part of another instance sits under an ancestor whose look does: the setting
	// then follows that ancestor, as it does on the instance that changes (the hand-built site leaves the icon's hover colour unset).
	const norm = ( p ) => p.replace( /:nth-of-type\(\d+\)/g, ':nth-of-type(n)' );
	const sibling = ( rec.targets || [] ).filter( ( a ) => '' !== a.slot && ! above( a ) && a !== target && norm( target.slot ).startsWith( `${ norm( a.slot ) } ` ) && states( a ) ).sort( ( a, b ) => b.slot.length - a.slot.length )[ 0 ];
	// The same part of another instance that paints a colour of its own (a declared value or its own state look) does not inherit from its ancestor, so the setting does not follow it.
	const matching = ( rec.targets || [] ).filter( ( m ) => m !== target && norm( m.slot ) === norm( target.slot ) );
	return sibling && ! matching.some( declares ) ? sibling : null;
}

// Whether the ancestor's written state look holds the block's own `state` change of the element's `prop` (holdDefaults'
// follow): no state setting of the block changes `prop` on the element (its own property at one of its slots, or a side
// effect recorded there) from below the ancestor (a setting painting the ancestor's slot, or an element above it, reaches
// the element through the ancestor, whose own value stops a further one), so the element paints no state rule of its own, and a
// state setting painting the ancestor's `aprop` at its slot was written (taken: the node's state settings written so far,
// attr → value). cal: the block's calibration.
export function ancestorHolds( { cal, state, slot, prop, ancestor, aprop, taken } ) {
	const settings = Object.entries( cal?.settings || {} ).filter( ( [ , s ] ) => state === s.state );
	const paints = ( s, path ) => ( s.slots || [ s.slot ] ).some( ( x ) => LOOSE( x ) === LOOSE( path ) );
	const sideEffect = ( s ) => ( s.effects || [] ).some( ( e ) => e.slice( e.lastIndexOf( '|' ) + 1 ) === prop && LOOSE( e.slice( 0, e.lastIndexOf( '|' ) ) ) === LOOSE( slot ) );
	const anc = LOOSE( ancestor.slot );
	const through = ( s ) => ( s.slots || [ s.slot ] ).some( ( x ) => LOOSE( x ) === anc || ( '' === LOOSE( x ) ? '' !== anc : anc.startsWith( `${ LOOSE( x ) } ` ) ) );
	const own = settings.filter( ( [ , s ] ) => ( ( longhands( paintedProps( s ).join( ',' ) ).includes( prop ) && paints( s, slot ) ) || sideEffect( s ) ) && ! through( s ) );
	return ! own.length && settings.some( ( [ attr, s ] ) => longhands( paintedProps( s ).join( ',' ) ).includes( aprop ) && paints( s, ancestor.slot ) && taken.has( attr ) );
}

// Whether the block's motion support holds this target's hover transform: lib/fill-motion.mjs::motionHolds, the one decision
// the motion writer and the state pass share.
export { motionHolds } from './fill-motion.mjs';
