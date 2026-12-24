// The hover look of a list's current item (Spec 48 FR-48-81). A block that has a current-state and a hover-state setting for a
// property ranks them one way or the other in the CSS it prints: its current look holds under the pointer (a hover rule that
// excludes the current item, a current rule of its own for hover, or a more specific current rule), or its hover paints over the
// current look. currentOutranksHover reads which from the selectors of the two settings' rows (setting_placements.selector). No
// setting holds "current and hovered", so what the block cannot show is a residual rule on the part:
// `<part>[aria-current]:hover { prop: value }` (lib/fill-residual-css.mjs, state `current+hover`).
//
// Where the current look holds on the clone, a rule is written only where the draft DOES change the current item on hover: the
// look a rule of the draft declares for current and hovered together (state `current+hover`, lib/fill-state-read.mjs) that differs
// from its current look. Where the draft keeps it, nothing is written.
//
// Where hover paints over the current look on the clone, the draft's hovered current item is, per property and width:
//   - its `current+hover` look;
//   - else, where no rule of the draft changes the property on hover at all (no `hover` look of the part declares it), the current
//     look's own value: nothing in the draft repaints the hovered current item;
//   - else nothing: a hover rule that declares the property may or may not win over the current rule in the draft's cascade, and
//     a rule is never written from a guess.
// The clone paints the draft's hover look there (else the part's resting value, which holdDefaults holds the hover colour at), and
// a rule is written only where the two differ.
// Either way the block must paint the property in the current state and in the hover state on the part, with a setting of this node
// for each.
import { READ_WIDTHS } from './fill-read.mjs';
import { paintedProps } from './css-families.mjs';
import { longhands } from './calibrate-props.mjs';
import { LOOSE } from './slot-key.mjs';
import { sameValue } from '../../parity/lib/compare.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { specificity } from './fill-state-code.mjs';

// The state word of a look the draft shows on the current item while it is hovered (look.states sorted and joined by `+`).
export const CURRENT_HOVER = 'current+hover';

// The settings of the block for `state` that this node holds (taken: attr -> value of the node's state settings written so far)
// and that paint `prop` on the part at `slot` itself. A setting on a part above or below it does not count: `[aria-current]` is on
// the element the block's current settings sit on, so the rule goes there, and a part that only inherits the property from it is
// not its own host.
const paintsOn = ( cal, taken, slot, prop, state ) => Object.entries( cal?.settings || {} ).filter( ( [ attr, s ] ) => taken.has( attr ) && state === s.state
	&& paintedProps( s ).flatMap( longhands ).includes( prop ) && ( s.slots?.length ? s.slots : [ s.slot ?? '' ] ).some( ( p ) => LOOSE( p ) === LOOSE( slot ) ) ).map( ( [ attr ] ) => attr );

const compareSpec = ( a, b ) => a[ 0 ] - b[ 0 ] || a[ 1 ] - b[ 1 ] || a[ 2 ] - b[ 2 ];
// A selector's specificity, a list inside `:is()`, `:not()` or `:has()` counting as its most specific alternative.
const weight = ( selector ) => {
	const list = /:(?:is|not|has)\(((?:[^()]|\([^()]*\))*)\)/.exec( selector );
	if ( ! list ) {
		return specificity( selector );
	}
	return list[ 1 ].split( /,(?![^()]*\))/ ).map( ( alt ) => weight( `${ selector.slice( 0, list.index ) } ${ alt.trim() }${ selector.slice( list.index + list[ 0 ].length ) }` ) ).sort( compareSpec ).at( -1 );
};
const quoteless = ( s ) => s.replace( /["']/g, '' );

// The elements a selector paints: the classes of its last compound, a BEM modifier counting as the element it modifies.
const subjects = ( selector ) => {
	const flat = selector.replace( /:(?:not|has)\((?:[^()]|\([^()]*\))*\)/g, '' );
	const last = flat.split( /[\s>+~]+(?![^()]*\))/ ).filter( Boolean ).at( -1 ) || '';
	const pseudo = /::[\w-]+/.exec( last )?.[ 0 ] || '';
	return [ ...last.matchAll( /\.([\w-]+)/g ) ].map( ( m ) => `${ m[ 1 ].split( '--' )[ 0 ] }${ pseudo }` );
};

// Whether a block's current look holds under the pointer, from the selectors its current rows and hover rows print. Only selectors
// that paint the same element are compared (a block prints one pair per element: its box, its summary button, its link), and per
// element the hover rule judged is the least specific one (a variant's rule, a featured item's say, is more specific). Current
// holds when that rule excludes what a current rule matches (`:not([aria-selected='true'])`), when a current rule names hover
// itself, or when a current rule is more specific; equal weight reads as hover winning, the hover rule being printed later. One
// element where hover wins, or no element to compare, reads as hover winning: a rule written where the current look already holds
// only repeats it, a rule left out loses it.
export function currentOutranks( currentSelectors, hoverSelectors ) {
	const hovers = hoverSelectors.filter( ( s ) => s.includes( ':hover' ) ).sort( ( a, b ) => compareSpec( weight( a ), weight( b ) ) );
	const judged = new Map();
	for ( const hover of hovers ) {
		for ( const el of subjects( hover ) ) {
			const current = currentSelectors.filter( ( c ) => subjects( c ).includes( el ) );
			if ( current.length && ! judged.has( el ) ) {
				judged.set( el, { hover, current } );
			}
		}
	}
	return judged.size > 0 && [ ...judged.values() ].every( ( { hover, current } ) => {
		const excluded = [ ...hover.matchAll( /:not\(((?:[^()]|\([^()]*\))*)\)/g ) ].map( ( m ) => quoteless( m[ 1 ] ) );
		return current.some( ( c ) => excluded.some( ( x ) => quoteless( c ).includes( x ) ) || c.includes( ':hover' ) || compareSpec( weight( c ), weight( hover ) ) > 0 );
	} );
}

// currentOutranks for a block's own settings (the printed selectors the setting record holds for each).
function blockKeepsCurrent( db, block, currentAttrs, hoverAttrs ) {
	const query = db.prepare( 'SELECT selector FROM setting_placements WHERE block_slug = ? AND setting = ? AND selector IS NOT NULL' );
	const of = ( attrs ) => attrs.flatMap( ( a ) => query.all( block, a ).map( ( r ) => r.selector ) );
	return currentOutranks( of( currentAttrs ), of( hoverAttrs ) );
}

// Rows for the hovered current item of one target. Returns { unmapped, held }: `unmapped` rows (state `current+hover`) for the
// residual writer, `held` records for what is answered without a rule. drafts: lib/fill-state-reach.mjs::stateDrafts of the target;
// rest: its resting values ({ prop: { width: value } }); taken: the node's state settings written so far (attr -> value); gap: the
// reason a combined state has no setting (lib/fill-state.mjs::stateGap), for a look the draft declares that the block cannot place.
export function currentHoverRows( { ref, rec, target, cal, db, drafts, rest, taken, gap } ) {
	const out = { unmapped: [], held: [] };
	const list = [ ...drafts.values() ].filter( ( d ) => ! d.pseudo );
	const current = list.filter( ( d ) => 'current' === d.state );
	const together = list.filter( ( d ) => CURRENT_HOVER === d.state );
	const props = [ ...new Set( [ ...current, ...together ].map( ( d ) => d.prop ) ) ];
	if ( ! props.length ) {
		return out;
	}
	for ( const prop of props ) {
		const own = ( state ) => list.find( ( d ) => state === d.state && prop === d.prop )?.perWidth;
		const both = own( CURRENT_HOVER );
		const rested = own( 'current' );
		const hovered = own( 'hover' );
		const held = ( reason ) => ( { node: ref, slot: target.slot, prop, state: CURRENT_HOVER, reason: `current-hover: ${ reason }` } );
		const mine = paintsOn( cal, taken, target.slot, prop, 'current' );
		const theirs = paintsOn( cal, taken, target.slot, prop, 'hover' );
		if ( ! mine.length || ! theirs.length ) {
			// A look the draft declares for the two states together, which the block cannot place beside its hover look, stays the named gap.
			if ( both ) {
				out.unmapped.push( { node: ref, block: rec.name, slot: target.slot, property: prop, state: CURRENT_HOVER, value: JSON.stringify( both ), reason: gap } );
				continue;
			}
			out.held.push( held( `${ rec.name } holds no current or no hover setting for ${ prop } on this very part (a part that inherits it from the one carrying aria-current is written there), so no rule is written here` ) );
			continue;
		}
		// A current setting saved empty prints no rule, so the hover paints over the current item there.
		const printed = mine.filter( ( a ) => '' !== taken.get( a ) );
		const keeps = printed.length > 0 && blockKeepsCurrent( db, rec.name, printed, theirs );
		const shows = {};
		const others = {};
		for ( const w of READ_WIDTHS ) {
			// What the draft shows on the hovered current item, and what the clone shows there without a rule.
			const v = both?.[ w ] ?? ( keeps || undefined !== hovered ? undefined : rested?.[ w ] );
			const o = ( keeps ? rested?.[ w ] : hovered?.[ w ] ) ?? rest[ prop ]?.[ w ];
			if ( undefined !== v && undefined !== o && ! sameValue( prop, v, o, PX_TOL ) ) {
				shows[ w ] = v;
				others[ w ] = o;
			}
		}
		if ( ! Object.keys( shows ).length ) {
			out.held.push( held( keeps
				? `${ rec.name } keeps its current ${ prop } under the pointer and no rule of the draft changes it there`
				: `the draft's hovered current item takes the hover ${ prop } like any other item, or its look cannot be told from the draft's rules` ) );
			continue;
		}
		out.unmapped.push( {
			node: ref, block: rec.name, slot: target.slot, property: prop, state: CURRENT_HOVER, value: JSON.stringify( shows ),
			reason: keeps
				? `no-setting: the draft changes its current item's ${ prop } to ${ Object.values( shows )[ 0 ] } while hovered, where ${ rec.name } keeps the current ${ Object.values( others )[ 0 ] } under the pointer; no setting holds a current item's hover`
				: `no-setting: the draft's current item keeps ${ prop } ${ Object.values( shows )[ 0 ] } while hovered, where ${ rec.name } paints the hover ${ prop } ${ Object.values( others )[ 0 ] } over its current look; no setting holds a current item's hover`,
		} );
	}
	return out;
}
