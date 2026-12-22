// State transition timing for Fill (Spec 48 FR-48-81; .claude/plans/archive/2026-10-20-states-wave.md "Motion timings and states"):
// what the draft's code declares as `transition-duration` and `transition-timing-function`, written into the block's
// role-`motion` settings that hold them (block_attributes: css_property, css_element, css_state), found by the same
// resolver every other setting goes through. CSS semantics decide the direction: a timing on the resting rule times
// both directions of a state change (settings with no state), one on a state rule times entering that state only
// (settings tagged with that state). Closing reverses opening: a draft that declares only the state rule's timing has
// one timing to write, into the setting that times both ways, unless the draft declares a different resting timing,
// which the resting setting takes and the enter timing is then reported when the block has no setting for the state.

import { resolveProperty, defaultPaint } from './fill-prop.mjs';
import { samePaint } from './css-equivalence/tolerance.mjs';
import { setAttr } from './tree.mjs';
import { competingWrite, rivalRow } from './fill-competing-write.mjs';
import { timeToMs } from './resolve.mjs';
import { candidates } from './db.mjs';
import { easingOf } from './motion-tokens.mjs';
import { easingChoice } from './apply-drawer-settings.mjs';
import { READ_WIDTHS } from './fill-read.mjs';
import { stateHover } from './fill-state-motion.mjs';

export const COVERAGE_WRITES = [
	'block-setting:motion:motion',
];

export const TIMING_PROPS = [ 'transition-duration', 'transition-timing-function' ];

// The order a single both-ways timing is taken from when several states time entering: hover, focus, then the rest.
const ENTER_ORDER = [ 'hover', 'focus', 'active', 'open' ];
const order = ( state ) => ( ENTER_ORDER.includes( state ) ? ENTER_ORDER.indexOf( state ) : ENTER_ORDER.length );

// A comma list split at its top level (a `cubic-bezier( … , … )` keeps its commas).
const splitList = ( text ) => {
	const out = [];
	let depth = 0;
	let start = 0;
	const s = String( text ?? '' );
	for ( let k = 0; k < s.length; k++ ) {
		depth += '(' === s[ k ] ? 1 : ')' === s[ k ] ? -1 : 0;
		if ( ',' === s[ k ] && 0 === depth ) {
			out.push( s.slice( start, k ).trim() );
			start = k + 1;
		}
	}
	return [ ...out, s.slice( start ).trim() ].filter( Boolean );
};

// The one value a transition list states for every property it times ("0.3s, 0.3s" is 0.3s), or null when the entries
// differ (a time per property) or the value is computed in the code (`var()`, `calc()`).
export function oneTiming( text ) {
	const items = [ ...new Set( splitList( text ).map( ( v ) => v.toLowerCase() ) ) ];
	return 1 === items.length && ! COMPUTED.test( items[ 0 ] ) ? items[ 0 ] : null;
}

const COMPUTED = /var\(|calc\(|env\(/;

// The timing longhands a transition list is split into, with their initial values (CSS Transitions §2).
export const LIST_PROPS = [ ...TIMING_PROPS, 'transition-delay' ];
const INITIAL = { 'transition-duration': '0s', 'transition-timing-function': 'ease', 'transition-delay': '0s' };

// The draft's transition per property: [{ property, 'transition-duration', 'transition-timing-function',
// 'transition-delay' }] in transition-property order. Each longhand's list is matched by index and repeats when shorter
// than the property list (entries beyond it are unused); a property listed twice takes its last entry; an absent
// transition-property is `all` and `none` transitions nothing. decl: { longhand: declared text }.
export function transitionEntries( decl ) {
	const props = splitList( decl[ 'transition-property' ] ?? 'all' ).map( ( p ) => p.toLowerCase() );
	if ( ! props.length || ( 1 === props.length && 'none' === props[ 0 ] ) ) {
		return [];
	}
	const lists = Object.fromEntries( LIST_PROPS.map( ( p ) => [ p, splitList( decl[ p ] ?? INITIAL[ p ] ) ] ) );
	const out = new Map();
	props.forEach( ( property, i ) => {
		out.delete( property );
		out.set( property, { property, ...Object.fromEntries( LIST_PROPS.map( ( p ) => [ p, lists[ p ].length ? lists[ p ][ i % lists[ p ].length ] : INITIAL[ p ] ] ) ) } );
	} );
	return [ ...out.values() ];
}

// One longhand's timing per property, grouped by equal timing: { value, groups: [{ value, properties }] } where value is
// the timing the most properties share (a tie keeps the draft's order), { computed: true } for a list computed in the
// code, { none: true } when nothing transitions, or null when the longhand is not declared.
export function propertyTimings( decl, prop ) {
	const text = decl[ prop ];
	if ( undefined === text ) {
		return null;
	}
	if ( COMPUTED.test( text ) ) {
		return { computed: true };
	}
	const entries = transitionEntries( decl );
	if ( ! entries.length ) {
		return { none: true };
	}
	const groups = [];
	for ( const e of entries ) {
		const g = groups.find( ( x ) => sameTiming( prop, x.value, e[ prop ] ) ?? x.value === e[ prop ] );
		g ? g.properties.push( e.property ) : groups.push( { value: e[ prop ].toLowerCase(), properties: [ e.property ] } );
	}
	const most = groups.reduce( ( a, b ) => ( b.properties.length > a.properties.length ? b : a ) );
	return { value: most.value, groups };
}

// The colour-and-shadow properties the motion hover layer times on their own (sgsMotion hover.state.values.paintDuration
// and paintEasing; includes/motion/class-sgs-motion-emitter.php::HOVER_PAINT); a draft's `background` and per-side border
// colours are the same paint.
const PAINT = /^(?:color|background(?:-color)?|border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?-color|box-shadow)$/;
export const isPaint = ( property ) => PAINT.test( property );
// The paint property the hover layer can time on its own (hover.state.values.shadowDuration and shadowEasing).
export const SHADOW = 'box-shadow';

// The states a visitor's pointer or press enters: a paint change in one is eased by the element's transition list.
const POINTER = [ 'hover', 'active' ];
export const pointerLooks = ( reads, id, w ) => ( reads.states?.[ w ]?.looks?.[ id ] || [] ).filter( ( l ) => POINTER.includes( [ ...l.states ].sort().join( '+' ) ) && ! l.pseudo );

// Whether a transition-list entry named `listed` times `property`: the property itself, or a shorthand holding it
// (`background` times background-color, `border-color` and `border` time border-top-color).
export const listTimes = ( listed, property ) => listed === property || property.startsWith( `${ listed }-` ) || ( 'border-color' === listed && /^border-.+-color$/.test( property ) );

// A property the draft changes and does not time takes the site's normal ease, the client's `transition.fast` (Bean): its
// duration and easing are this word until a reader holds the client's tokens (siteTiming, atSite).
export const SITE = 'site';
const UNTIMED = { 'transition-duration': SITE, 'transition-timing-function': SITE, 'transition-delay': '0s' };

// The entry of a transition list that times a property: its own (or a shorthand holding it), else `all`'s, else none, the
// property being untimed (UNTIMED).
export function entryFor( entries, property ) {
	const hit = [ ...entries ].reverse().find( ( e ) => listTimes( e.property, property ) ) ?? entries.find( ( e ) => 'all' === e.property );
	return { ...( hit ?? UNTIMED ), property };
}

// The transition list a resting rule states. `transition: none` times every property at 0s, as stated; a rule with no
// duration states nothing, unless the rendered element lasts anyway (a rule the declared read did not reach).
function statedEntries( decl, rendered = {} ) {
	if ( undefined === decl[ 'transition-duration' ] ) {
		return splitList( rendered[ 'transition-duration' ] ).some( ( d ) => 0 < timeToMs( d ) ) ? transitionEntries( pick( rendered ) ) : [];
	}
	return 'none' === String( decl[ 'transition-property' ] ).trim() ? [ { ...INITIAL, property: 'all' } ] : transitionEntries( decl );
}

// The client's `transition.fast` as token references where a token holds each half: { duration, easing }. tokens: the
// client's (lib/motion-tokens.mjs::clientTokens).
export function siteTiming( tokens = {} ) {
	const m = /^\s*(-?[\d.]+m?s)\s+(.+?)\s*$/.exec( String( tokens[ 'transition.fast' ] ?? '' ) );
	const duration = m?.[ 1 ] ?? String( tokens[ 'duration.fast' ] ?? '200ms' );
	const easing = m?.[ 2 ] ?? 'ease';
	const token = ( family, first, same ) => [ `${ family }.${ first }`, ...Object.keys( tokens ).filter( ( k ) => k.startsWith( `${ family }.` ) ) ].find( ( k ) => undefined !== tokens[ k ] && same( tokens[ k ] ) );
	const d = token( 'duration', 'fast', ( v ) => true === sameTiming( 'transition-duration', 'number' === typeof v ? `${ v }ms` : v, duration ) );
	const e = token( 'easing', 'ease', ( v ) => sameEase( v, easing ) );
	return { duration, easing, durationRef: d ? `token:${ d }` : duration, easingRef: e ? `token:${ e }` : easing };
}

// paintTimings' result with every untimed property's word replaced by the site's ease (siteTiming).
export function atSite( paint, site ) {
	const real = { 'transition-duration': site.duration, 'transition-timing-function': site.easing };
	const put = ( prop, v ) => ( SITE === v ? real[ prop ] : v );
	return Object.fromEntries( Object.entries( paint ).map( ( [ w, at ] ) => [ w, Object.fromEntries( Object.entries( at ).map( ( [ prop, t ] ) => [ prop, { value: put( prop, t.value ), groups: t.groups.map( ( g ) => ( { ...g, value: put( prop, g.value ) } ) ) } ] ) ) ] ) );
}

// The resting rule's transition per property at one width (statedEntries).
export function restTimingOf( reads, id, w ) {
	return statedEntries( restDeclOf( reads, id, w ) );
}

// The paint timing one target's draft gives at each width, per longhand: { [width]: { [longhand]: { value, groups } } }
// over the paint properties its transition list names and those its hover or press look changes, value being the timing
// most of them other than the shadow share (a tie keeps the draft's order; a shadow alone is the value). A changed
// property the list does not time, and every one where the element states no transition, is untimed (SITE, the site's
// normal ease) and does not outvote a timed one; a stated 0s or `transition: none` is copied. A look that declares its
// own transition is left to the state timing (timingFacts).
// A width whose resting rule declares no transition-duration and whose looks change no paint, or that times no paint
// property, is left out.
export function paintTimings( reads, id ) {
	const out = {};
	for ( const w of READ_WIDTHS ) {
		const decl = restDeclOf( reads, id, w );
		const looks = pointerLooks( reads, id, w ).filter( ( l ) => undefined === l.declared?.[ 'transition-duration' ] );
		const changed = [ ...new Set( looks.flatMap( ( l ) => Object.keys( l.declared || {} ) ).filter( isPaint ) ) ];
		const rendered = reads.widths?.[ w ]?.[ id ]?.styles || {};
		// A width that does not draw the element says nothing about it.
		if ( undefined === decl[ 'transition-duration' ] && ( ! changed.length || undefined === rendered[ 'transition-duration' ] ) ) {
			continue;
		}
		const entries = statedEntries( decl, rendered );
		const listed = entries.filter( ( e ) => isPaint( e.property ) );
		const paint = [ ...listed, ...changed.filter( ( p ) => ! listed.some( ( e ) => listTimes( e.property, p ) ) ).map( ( p ) => entryFor( entries, p ) ) ];
		if ( ! paint.length ) {
			continue;
		}
		// The shadow has its own timing (shadowDuration, shadowEasing), so it does not vote; a shadow alone is the paint timing.
		// An untimed property follows the timed one it shares a field with; beside a timed shadow alone, the colours take
		// the site's ease.
		const colours = ( g ) => g.properties.filter( ( p ) => SHADOW !== p ).length;
		const share = ( g ) => ( SITE === g.value ? 0 : colours( g ) );
		out[ w ] = Object.fromEntries( LIST_PROPS.map( ( prop ) => {
			const groups = [];
			for ( const e of paint ) {
				const g = groups.find( ( x ) => sameTiming( prop, x.value, e[ prop ] ) ?? x.value === e[ prop ] );
				g ? g.properties.push( e.property ) : groups.push( { value: String( e[ prop ] ).toLowerCase(), properties: [ e.property ] } );
			}
			const most = groups.reduce( ( a, b ) => ( share( b ) > share( a ) ? b : a ) );
			return [ prop, { value: ( share( most ) ? most : groups.find( colours ) ?? groups[ 0 ] ).value, groups } ];
		} ) );
	}
	return out;
}

// The paint timing of an element whose hover or press look changes colour, background, border colour or shadow
// (paintTimings' result), or {} where it has no such look. Such an element needs the motion hover layer's
// `paintDuration` and `shadowDuration` whether or not its hover moves it (Bean 2026-11-24: the timing of a hover colour
// or shadow lives in the motion settings).
export function paintHoverTimings( reads, id ) {
	return READ_WIDTHS.some( ( w ) => pointerLooks( reads, id, w ).some( ( l ) => Object.keys( l.declared || {} ).some( isPaint ) ) ) ? paintTimings( reads, id ) : {};
}

// A draft list may name the shorthand where a default look names the longhand it paints.
const PAINTED_BY = { background: 'background-color', border: 'border-top-color' };

// The slot whose paint a hover or press look of an element changes: for the block's own element, the one slot where the
// block's hover settings for the changed paint properties draw them (an icon's ground on its shape); else the element's
// own.
export function paintSlot( { db, cal, block, reads, id, slot = '' } ) {
	if ( slot || ! db || ! block ) {
		return slot || '';
	}
	const changed = [ ...new Set( READ_WIDTHS.flatMap( ( w ) => pointerLooks( reads, id, w ).flatMap( ( l ) => Object.keys( l.declared || {} ) ) ).filter( isPaint ) ) ];
	const slots = new Set( changed.flatMap( ( p ) => candidates( db, block, PAINTED_BY[ p ] ?? p, 'hover' ).map( ( r ) => cal?.settings?.[ r.attr_name ]?.slot ) ).filter( ( s ) => undefined !== s && null !== s ) );
	return 1 === slots.size ? [ ...slots ][ 0 ] : '';
}

// The paint timing an element renders with nothing written: its block's default look. ( width, property ) => { duration,
// easing }, or null where the look records no transition for the slot.
export function defaultTiming( cal, slot ) {
	return ( width, property ) => {
		const decl = Object.fromEntries( [ 'transition-property', ...LIST_PROPS ].map( ( p ) => [ p, defaultPaint( cal, slot || '', width, p ) ] ).filter( ( [ , v ] ) => undefined !== v ) );
		if ( undefined === decl[ 'transition-duration' ] ) {
			return null;
		}
		// In a default look a property its list does not name changes at once.
		const e = entryFor( transitionEntries( decl ), PAINTED_BY[ property ] ?? property );
		if ( SITE === e[ 'transition-duration' ] ) {
			return { duration: '0s', easing: 'ease' };
		}
		return { duration: e[ 'transition-duration' ], easing: e[ 'transition-timing-function' ] };
	};
}

// Each paint property of one width's paint timing with its own timing: { [property]: { duration, easing } }.
export function changedTimings( at ) {
	const of = ( prop, property ) => at[ prop ].groups.find( ( g ) => g.properties.includes( property ) )?.value;
	return Object.fromEntries( at[ 'transition-duration' ].groups.flatMap( ( g ) => g.properties ).map( ( p ) => [ p, { duration: of( 'transition-duration', p ), easing: of( 'transition-timing-function', p ) } ] ) );
}

// Whether two timings run alike: the same duration, and the same curve where there is one to run.
export const sameRun = ( a, b ) => true === sameTiming( 'transition-duration', a.duration, b.duration ) && ( 0 === timeToMs( oneTiming( a.duration ) ) || sameEase( a.easing, b.easing ) );

export const sameEase = ( a, b ) => null !== curve( a ) && curve( a ) === curve( b );

// An easing as one canonical curve: a keyword is its cubic-bezier (CSS Easing 1 §2.2), so `ease` is the
// cubic-bezier(0.25, 0.1, 0.25, 1) a token may spell out. null when it cannot be read.
const KEYWORD = { ease: 'cubic-bezier(.25,.1,.25,1)', 'ease-in': 'cubic-bezier(.42,0,1,1)', 'ease-out': 'cubic-bezier(0,0,.58,1)', 'ease-in-out': 'cubic-bezier(.42,0,.58,1)' };
export const curve = ( v ) => easingOf( KEYWORD[ String( oneTiming( v ) ?? v ).trim().toLowerCase() ] ?? oneTiming( v ) ?? v );

// The resting rule's transition longhands at a width: the cascade winner of the resting read, its property list the
// rendered one where the code states none.
function restDeclOf( reads, id, w ) {
	const declared = reads.declared?.[ w ]?.[ id ] || {};
	const rendered = reads.widths?.[ w ]?.[ id ]?.styles || {};
	return { 'transition-property': declared[ 'transition-property' ] ?? rendered[ 'transition-property' ], ...pick( declared ) };
}

const perWidth = ( byWidth ) => ( Object.keys( byWidth ).length ? byWidth : null );
const pick = ( o ) => Object.fromEntries( [ 'transition-property', ...LIST_PROPS ].filter( ( p ) => undefined !== o?.[ p ] ).map( ( p ) => [ p, o[ p ] ] ) );

// The timings one target's code declares: { rest: { prop: { width: value } }, enter: { state: { prop: { width: value } } },
// skipped: [{ prop, why }], split: [{ prop, state, width, value, groups }] }. A list that times its properties
// differently gives the timing most of them share as the value, and the whole split in `split`. The resting rule's
// timing is the cascade winner of the resting read (reads.declared), its property list the rendered one where the code
// states none; a state rule's is the look's rendered value (lib/fill-state-reach.mjs::stateDrafts' rule: the render confirms
// the code), its property list the look's own, else the resting one.
export function timingFacts( reads, id ) {
	const out = { rest: {}, enter: {}, skipped: [], split: [] };
	const restDecl = ( w ) => restDeclOf( reads, id, w );
	const take = ( prop, state, w, decl, onto ) => {
		const t = propertyTimings( decl, prop );
		if ( t?.computed ) {
			out.skipped.push( { prop, why: `"${ decl[ prop ] }" at ${ w }px is computed in the code` } );
		} else if ( t?.value ) {
			onto[ w ] = t.value;
			1 < t.groups.length && out.split.push( { prop, state, width: w, value: t.value, groups: t.groups } );
		}
	};
	for ( const prop of LIST_PROPS ) {
		const rest = {};
		for ( const w of READ_WIDTHS ) {
			undefined !== reads.declared?.[ w ]?.[ id ]?.[ prop ] && take( prop, null, w, restDecl( w ), rest );
		}
		if ( perWidth( rest ) ) {
			out.rest[ prop ] = rest;
		}
		for ( const w of READ_WIDTHS ) {
			for ( const look of reads.states?.[ w ]?.looks?.[ id ] || [] ) {
				if ( undefined === look.declared?.[ prop ] ) {
					continue;
				}
				const state = [ ...look.states ].sort().join( '+' );
				const own = { ...pick( look.declared ), ...pick( look.rendered ) };
				const decl = { 'transition-property': own[ 'transition-property' ] ?? restDecl( w )[ 'transition-property' ], ...own };
				const onto = {};
				take( prop, state, w, decl, onto );
				if ( undefined !== onto[ w ] ) {
					( ( out.enter[ state ] ??= {} )[ prop ] ??= {} )[ w ] = onto[ w ];
				}
			}
		}
	}
	return out;
}

// Writes every timing of every target into the tree node in place. opts: { node, ref, rec (skeletonNodes record), target,
// cal, db, snapshot, reads, held (the setting states this block holds, lib/db.mjs::settingStates), paintOnly (whether
// the motion writer gives this element a paint-only hover layer, lib/fill-motion-element.mjs::paintOnlyLayer) }. Returns
// { writes, unmapped } in the shapes lib/fill-state.mjs::fillStates uses.
export function timingWrites( { node, ref, rec, target, cal, db, snapshot, reads, held, paintOnly = false, earlier = [] } ) {
	const out = { writes: [], unmapped: [] };
	const facts = timingFacts( reads, target.id );
	const where = { node: ref, block: rec.name, slot: target.slot };
	const resolve = ( prop, draft, state ) => resolveProperty( { node, block: rec.name, prop, draft, baseline: () => undefined, slots: [ target.slot ], calibration: cal, db, snapshot, log: [], state } );
	// Which setting took each longhand's timing per state ('prop|state'), and the gap a resting timing met.
	const homes = new Map();
	const tried = new Map();
	const apply = ( prop, state, res, how, also = [] ) => {
		for ( const w of res.writes ) {
			// A setting that times several parts holds one value: the part it is calibrated at keeps it (lib/fill-competing-write.mjs).
			const rival = competingWrite( { writes: [ ...earlier, ...out.writes ], node: ref, attr: w.attr, value: w.value, slot: target.slot, own: cal?.settings?.[ w.attr ]?.slot } );
			( ! rival.write || rival.lost ) && out.unmapped.push( rivalRow( { rival, node: ref, block: rec.name, attr: w.attr, prop, value: w.value, slot: target.slot } ) );
			if ( ! rival.write ) {
				continue;
			}
			const { before, after } = setAttr( node, w );
			out.writes.push( { ...where, index: rec.index, prop, state, attr: w.attr, before, after, widths: Object.keys( res.included || {} ).map( Number ), how } );
			[ state, ...also ].forEach( ( s ) => homes.set( `${ prop }|${ s || '' }`, w.attr ) );
		}
	};
	// `<name>Easing` beside the `<name>Duration` that took the element's resting duration: the two time one transition, so
	// the easing is that element's even where only the duration was seen painting it.
	const pairedEasing = ( rest ) => {
		const name = homes.get( 'transition-duration|' )?.replace( /Duration$/, 'Easing' );
		const row = name && name !== homes.get( 'transition-duration|' ) && candidates( db, rec.name, 'transition-timing-function' ).find( ( r ) => r.attr_name === name );
		const curves = [ ...new Set( Object.values( rest ) ) ];
		const choice = row && 1 === curves.length ? easingChoice( curves[ 0 ], row ) : null;
		if ( ! choice ) {
			return false;
		}
		for ( const w of [ { attr: name, value: choice.value }, ...( choice.custom ? [ { attr: `${ name }Custom`, value: choice.custom } ] : [] ) ] ) {
			const { before, after } = setAttr( node, w );
			out.writes.push( { ...where, index: rec.index, prop: 'transition-timing-function', state: null, attr: w.attr, before, after, widths: Object.keys( rest ).map( Number ), how: 'fill-timing-paired' } );
		}
		homes.set( 'transition-timing-function|', name );
		return true;
	};
	const gap = ( prop, state, draft, reason ) => out.unmapped.push( { ...where, property: prop, state, value: JSON.stringify( draft ), reason } );
	const part = target.slot || 'this element';
	// Whether the element's calibrated default paint shows the draft's declared resting `prop` at width `w` (a property
	// the calibration did not measure there shows nothing): such a timing needs no setting, and the element pass settles it.
	const shown = ( prop, w ) => samePaint( prop, reads.declared?.[ w ]?.[ target.id ]?.[ prop ], defaultPaint( cal, target.slot || '', Number( w ), prop ) );
	// A computed timing is a `timing-computed` gap where the block has a setting for it, and a `timing-no-home` row where none holds it.
	out.unmapped.push( ...facts.skipped.map( ( s ) => ( { ...where, property: s.prop, state: null, value: '', reason: candidates( db, rec.name, s.prop ).length ? `timing-computed: ${ s.why }` : `timing-no-home: ${ rec.name } has no setting that holds the ${ s.prop } of ${ part }, and ${ s.why }` } ) ) );
	for ( const prop of LIST_PROPS ) {
		const rest = facts.rest[ prop ] || null;
		const res = rest ? resolve( prop, rest, null ) : null;
		res && tried.set( prop, res );
		// An easing no record places on the element goes to the setting paired with the duration already written there.
		const paired = 'transition-timing-function' === prop && res && 'written' !== res.status && pairedEasing( rest );
		if ( 'written' === res?.status ) {
			apply( prop, null, res, 'fill-timing' );
		} else if ( paired ) {
			// Written above.
		} else if ( res && ! [ 'no-setting', 'unmapped-element' ].includes( res.gap ) ) {
			gap( prop, null, rest, `${ res.gap }: ${ res.detail || 'the resting timing has no single value this setting holds' }` );
		} else if ( res && ! facts.split.some( ( s ) => s.prop === prop && null === s.state ) && ! inertTiming( prop, rest, facts.rest[ 'transition-duration' ] ) && ! Object.keys( rest ).every( ( w ) => shown( prop, w ) ) ) {
			// A resting timing no setting of the block holds is a `timing-no-home` row (a split list leaves one per property,
			// splitRows), unless the element's calibrated default paint already shows it at every width it is read at.
			gap( prop, null, rest, `timing-no-home: ${ rec.name } has no setting that holds the resting ${ prop } of ${ part } (${ res.gap })` );
		}
		const pending = [];
		for ( const [ state, props ] of Object.entries( facts.enter ) ) {
			const enter = props[ prop ];
			if ( ! enter ) {
				continue;
			}
			if ( state.includes( '+' ) ) {
				gap( prop, state, enter, `combined-state: the draft times ${ state } together, and a setting holds one state` );
				continue;
			}
			const own = held.has( state ) ? resolve( prop, enter, state ) : null;
			if ( 'written' === own?.status ) {
				apply( prop, state, own, 'fill-timing' );
			} else if ( ! rest ) {
				// Close reverses open: the draft's one timing, on the setting that times both directions. The setting holds
				// one value, so the first state of ENTER_ORDER that can write takes it and each other state is named.
				pending.push( { state, enter, own } );
			} else if ( ! sameAtWidths( prop, enter, rest ) ) {
				gap( prop, state, enter, `timing-enter-differs: the draft times entering ${ state } differently from leaving it, and ${ rec.name } has no ${ state } timing setting for ${ target.slot || 'this element' }${ own?.gap ? ` (${ own.gap })` : '' }` );
			}
		}
		pending.sort( ( a, b ) => order( a.state ) - order( b.state ) );
		let taken = null;
		for ( const { state, enter } of pending ) {
			const both = taken ? null : resolve( prop, enter, null );
			if ( 'written' === both?.status ) {
				apply( prop, null, both, 'fill-timing-reverse', [ state ] );
				taken = { state, enter };
			} else if ( taken ) {
				if ( ! sameAtWidths( prop, enter, taken.enter ) ) {
					gap( prop, state, enter, `timing-enter-differs: the draft times entering ${ state } differently from ${ taken.state }, and the one setting for both directions holds ${ taken.state }'s` );
				}
			} else {
				gap( prop, state, enter, `no-state-setting: no setting times entering ${ state } or both directions of it${ both.gap ? ` (${ both.gap })` : '' }` );
			}
		}
	}
	// A hover or press paint change the element's default look eases otherwise, with no motion layer to time it and no
	// setting of the block written: a row, so a control that fades where the draft changes at once is listed.
	const motion = stateHover( reads, target ).base ?? ( paintOnly ? PAINT_ONLY_LAYER : null );
	// A setting of the block that already times the element (written by another pass) holds it; a repeated part is one part.
	const onePart = ( slot ) => slot?.replace( /:nth-of-type\(\d+\)/g, '' );
	const timed = () => candidates( db, rec.name, 'transition-duration' ).some( ( r ) => undefined !== node.attributes?.[ r.attr_name ] && onePart( cal?.settings?.[ r.attr_name ]?.slot ) === onePart( target.slot || '' ) );
	if ( ! motion && ! homes.has( 'transition-duration|' ) && ! facts.rest[ 'transition-duration' ] && ! timed() ) {
		const bare = defaultTiming( cal, paintSlot( { db, cal, block: rec.name, reads, id: target.id, slot: target.slot } ) );
		const paint = paintHoverTimings( reads, target.id );
		// An untimed change is listed only where the default look makes it at once: any ease it has stands.
		const off = ( v, held ) => ( SITE === v.duration ? 0 === timeToMs( oneTiming( held.duration ) ) : ! sameRun( v, held ) );
		const width = Object.keys( paint ).map( Number ).sort( ( a, b ) => b - a ).find( ( w ) => Object.entries( changedTimings( paint[ w ] ) ).some( ( [ p, v ] ) => bare( w, p ) && off( v, bare( w, p ) ) ) );
		const said = width && paint[ width ][ 'transition-duration' ].value;
		width && gap( 'transition-duration', null, { [ width ]: said }, `timing-no-home: ${ rec.name } has no setting or motion part that times the paint of ${ part }, which its default look ${ SITE === said ? 'changes at once and the draft does not time (the site\'s ease)' : `eases and the draft changes at ${ said }` }` );
	}
	out.unmapped.push( ...splitRows( { facts, homes, tried, where, rec, target, shown, motion, paint: paintTimings( reads, target.id ) } ) );
	return out;
}

// The resting rows of a timing longhand the generic pass raised beside the state pass's own `timing-*` rows for the same
// node, element and longhand: the state pass splits the list per property and names each group, so one row per timing
// is kept, the state pass's. rows: the surface's UNMAPPED rows. Returns { unmapped (the rows kept), dropped, of (a Map from
// each dropped row to the state pass's row it duplicates), so a caller reports the dropped row, never loses it }.
export function timingDuplicates( rows ) {
	const key = ( r ) => `${ r.node }|${ r.slot ?? '' }|${ r.property }`;
	const own = new Map( rows.filter( ( r ) => LIST_PROPS.includes( r.property ) && ! r.state && /^timing-/.test( String( r.reason ) ) ).map( ( r ) => [ key( r ), r ] ) );
	const dropped = rows.filter( ( r ) => LIST_PROPS.includes( r.property ) && ! r.state && ! /^timing-/.test( String( r.reason ) ) && own.has( key( r ) ) );
	return { unmapped: rows.filter( ( r ) => ! dropped.includes( r ) ), dropped, of: new Map( dropped.map( ( r ) => [ r, own.get( key( r ) ) ] ) ) };
}

// Whether a resting timing times nothing at every width it is read at: a 0s duration or delay (the initial value, no
// transition and no wait), or an easing whose duration is 0s there. rest: { width: value }; duration: the resting
// transition-duration by width, or null.
function inertTiming( prop, rest, duration ) {
	const zero = ( v ) => 0 === timeToMs( oneTiming( v ) );
	return Object.entries( rest ).every( ( [ w, v ] ) => ( 'transition-timing-function' === prop ? undefined !== duration?.[ w ] && zero( duration[ w ] ) : zero( v ) ) );
}

// The stand-in for a motion hover layer that moves nothing and only times paint (the layer a colour or shadow hover gets).
const PAINT_ONLY_LAYER = { paintOnly: true };

const named = ( groups ) => groups.map( ( g ) => `${ g.properties.join( ', ' ) } at ${ g.value }` ).join( '; ' );

// The rows a list that times its properties differently leaves, one per longhand, state and split, with the widths it is
// read at. Where a setting took the longhand, it holds one timing for every property the element transitions, so the
// timing most properties share is written and each other timing is a `timing-conflict` row naming its properties. Where
// the motion hover layer times the element (lib/fill-state-motion.mjs::stateHover found a hover transform), the layer
// holds two timings: transform's for the movement, and one for colour, background, border colour and shadow (paint,
// paintTimings: the timing most paint properties share, written by lib/fill-motion.mjs::motionWrites as paintDuration and
// paintEasing; the shadow's own duration and easing as shadowDuration and shadowEasing). A property these timings hold
// leaves no row; each other is a `timing-conflict` row. Where the block has
// no setting for the longhand on this element, each property is a `timing-no-home` row, and none where the element's
// calibrated default paint already shows the resting list at that width (shown); any other gap leaves a
// `timing-split` row for the properties its reported value does not cover.
function splitRows( { facts, homes, tried, where, rec, target, shown, motion, paint = {} } ) {
	const rows = new Map();
	const part = target.slot || 'this element';
	for ( const { prop, state, width, value, groups } of facts.split ) {
		const attr = homes.get( `${ prop }|${ state || '' }` );
		const gap = null === state ? tried.get( prop )?.gap : null;
		const layer = ! attr && motion && [ null, 'hover' ].includes( state );
		const ref = layer ? groups.find( ( g ) => g.properties.some( ( p ) => [ 'transform', 'all' ].includes( p ) ) ) || groups[ 0 ] : groups.find( ( g ) => sameTiming( prop, g.value, value ) ?? g.value === value );
		const others = groups.filter( ( g ) => g !== ref );
		const lines = layer ? layerLines( { prop, part, groups, ref, paint: null === state ? paint[ width ]?.[ prop ] : undefined } )
			: attr || ! [ 'no-setting', 'unmapped-element' ].includes( gap )
			? [ { draft: others, reason: attr
				? `timing-conflict: ${ attr } holds one ${ prop } for every property ${ part } transitions; ${ ref.value } is written (${ ref.properties.join( ', ' ) }), and the draft times ${ named( others ) }`
				: `timing-split: the ${ prop } reported for ${ part } is ${ ref.value } (${ ref.properties.join( ', ' ) }); the draft also times ${ named( others ) }` } ]
			: shown( prop, width ) ? [] : groups.flatMap( ( g ) => g.properties.map( ( p ) => ( { draft: [ { value: g.value, properties: [ p ] } ], reason: `timing-no-home: ${ rec.name } has no setting that holds the ${ prop } of ${ p } on ${ part } (the draft's ${ g.value })` } ) ) );
		for ( const { draft, reason } of lines ) {
			const key = `${ prop }|${ state }|${ reason }`;
			const row = rows.get( key ) || { ...where, property: prop, state, value: JSON.stringify( draft.map( ( g ) => ( { properties: g.properties, value: g.value } ) ) ), reason, widths: [] };
			row.widths.push( width );
			rows.set( key, row );
		}
	}
	return [ ...rows.values() ];
}

// The rows the motion hover layer's timings leave for one longhand at one width: a paint property timed other than the
// paint timing, and any other property timed other than transform's (ref). The shadow's duration and easing are its own
// fields (lib/fill-motion-element.mjs::paintLayer writes them and names what they cannot hold); its delay is the movement's. paint: paintTimings' entry for the resting
// rule, or undefined (a state rule's timing, which the paint timing is not read from: every property is then movement).
function layerLines( { prop, part, groups, ref, paint } ) {
	const same = ( a, b ) => sameTiming( prop, a, b ) ?? a === b;
	const off = ( keep ) => groups.map( ( g ) => ( { value: g.value, properties: g.properties.filter( ( p ) => keep( p, g ) ) } ) ).filter( ( g ) => g.properties.length );
	const movement = off( ( p, g ) => ! ( paint && isPaint( p ) ) && g !== ref );
	const painted = paint ? off( ( p, g ) => isPaint( p ) && ! ( SHADOW === p && 'transition-delay' !== prop ) && ! same( g.value, paint.value ) ) : [];
	return [
		...( movement.length ? [ { draft: movement, reason: `timing-conflict: the motion hover layer (sgsMotion) times the movement of ${ part } with transform's ${ prop } ${ ref.value }; the draft times ${ named( movement ) }` } ] : [] ),
		...( painted.length ? [ { draft: painted, reason: `timing-conflict: the motion hover layer (sgsMotion) times colour, background, border colour and shadow of ${ part } with one ${ prop }, ${ paint.value } (${ paint.groups.find( ( g ) => same( g.value, paint.value ) ).properties.join( ', ' ) }); the draft times ${ named( painted ) }` } ] : [] ),
	];
}

// Whether two per-width timings ({ width: value }) are one timing at every width, by sameTiming's canonical reading
// (`.2s` is `200ms`); a value it cannot read compares as written.
function sameAtWidths( prop, a, b ) {
	const widths = Object.keys( a );
	return widths.length === Object.keys( b ).length && widths.every( ( w ) => w in b && ( sameTiming( prop, a[ w ], b[ w ] ) ?? a[ w ] === b[ w ] ) );
}

// Whether a live timing is the draft's: times within 10ms, easings by their canonical spelling. null when either cannot
// be read as one.
export function sameTiming( prop, a, b ) {
	if ( 'transition-duration' === prop || 'transition-delay' === prop ) {
		const [ x, y ] = [ timeToMs( oneTiming( a ) ), timeToMs( oneTiming( b ) ) ];
		return null === x || null === y ? null : Math.abs( x - y ) <= 10;
	}
	const [ x, y ] = [ easingOf( oneTiming( a ) ), easingOf( oneTiming( b ) ) ];
	return null === x || null === y ? null : x === y;
}

// The timing check (FR-48-46, FR-48-81): whether the live page times each state change as the draft does. draft, live:
// { [width]: { rest: { [targetId]: { prop: value } }, states: readStates result } }; pairs: [{ draft, live }]. Rows
// { draft, live, width, prop, direction: 'both' | 'enter' | 'leave', state, draftValue, liveValue, verdict: 'match' |
// 'differs' | 'unreadable' }. The resting timing is compared with the live resting timing (it times both directions);
// a state rule's with the live state's, else the live resting timing; a draft with only a state timing has none to
// leave by, so closing reverses opening and the live resting timing must equal the enter timing.
export function timingCheck( { draft, live, pairs } ) {
	const rows = [];
	for ( const [ width, read ] of Object.entries( draft ) ) {
		for ( const pair of pairs ) {
			const liveRest = live[ width ]?.rest?.[ pair.live ] || {};
			const liveLooks = live[ width ]?.states?.looks?.[ pair.live ] || [];
			for ( const prop of TIMING_PROPS ) {
				const add = ( direction, state, draftValue, liveValue ) => {
					const same = sameTiming( prop, draftValue, liveValue );
					rows.push( { draft: pair.draft, live: pair.live, width: Number( width ), prop, direction, state, draftValue, liveValue: liveValue ?? null, verdict: null === same ? 'unreadable' : same ? 'match' : 'differs' } );
				};
				const restValue = read.rest?.[ pair.draft ]?.[ prop ];
				const looks = ( read.states?.looks?.[ pair.draft ] || [] ).filter( ( l ) => undefined !== l.declared?.[ prop ] );
				for ( const look of looks ) {
					const state = look.states.join( '+' );
					const liveLook = liveLooks.find( ( l ) => l.states.join( '+' ) === state && undefined !== l.declared?.[ prop ] );
					add( 'enter', state, look.rendered?.[ prop ] ?? look.declared[ prop ], liveLook?.rendered?.[ prop ] ?? liveRest[ prop ] );
				}
				if ( undefined !== restValue ) {
					add( 'both', null, restValue, liveRest[ prop ] );
				} else if ( looks.length ) {
					const l = looks[ 0 ];
					add( 'leave', l.states.join( '+' ), l.rendered?.[ prop ] ?? l.declared[ prop ], liveRest[ prop ] );
				}
			}
		}
	}
	return rows;
}
