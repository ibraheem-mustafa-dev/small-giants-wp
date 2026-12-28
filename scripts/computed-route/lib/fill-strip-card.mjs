// A pinned timeline's swipe cards and swipe row (Spec 48 FR-48-8; `rules.pinnedPanelRow.strip` in data/skeleton-decisions.json).
// The draft draws its narrow strip as cards of a picture over a padded text block (the year, title and words), and the strip's own
// track pads the cards from the screen's edge. The timeline paired with that track gave the cards no way to stack: its entry laid the
// year above the picture, the year and words sat against the card's edge, and the list added a gutter of its own beside the padding
// the root already took from the track, so each card came out narrower than the draft's.
// For each narrow read width (375, 768) where the card's picture stands above its year and words, in one column (the pinned track's
// cards sit their picture beside their words, so they never qualify), this pass writes, from the draft's boxes:
//   the card layout   stacked, at that tier;
//   the year's inset  the year's own padding: its left and right inset from the picture's edges, and the space above it under the picture;
//   the text inset    the text area's padding: left and right as the title's and the bottom as the words' to the card's inner edge;
//   the year's margin 0 on every side the draft's year has none, so the rows are spaced by what the draft draws;
//   the strip gutter  0 where the root and the list are read at one draft element: the root already takes that element's padding.
// A card's inner bottom edge is read as the mirror of the inner top edge (the picture's offset from the card): the card draws one
// border, and a card read at a narrow width carries no border or padding of its own in the reads.
// Solve and the walker compare the card with the draft's, which is a block, the year with the draft's unpadded year and the list
// with the draft's track, so the values Fill writes (the live ones) are named in the divergence ledger at the strip's widths.
// `stripListWrites` reads the swipe row itself: where the draft's track scrolls sideways at a narrow width, its top and bottom
// padding are the list's (stripPadding) and not the root's, which also holds the hint above the row, and the space the draft
// leaves between the hint and the track is the hint's (panelHintSpacing). A side padding the track and the root are both read at is
// held once: on the root, the list taking none (`stripSidesHeld` tells the step ladder to leave those sides of the list alone), except
// where the draft's row pulls itself out and pads itself back in (a negative side margin equal to its padding): there the root keeps the
// pull and no side padding, and the padding is the row's (the gutter; a tablet padding of its own, and the inset of the boxes
// above the row, go to the block's Custom CSS).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setAttr } from './tree.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { nextId } from './ledger.mjs';
import { mediaRule, scopedCssPuts, TIER_RANGES } from './fill-width-gate.mjs';

export const HOW = 'strip-card';
const DECISIONS_FILE = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '../data/skeleton-decisions.json' );
// The skeleton rule for a pinned timeline's strip (data/skeleton-decisions.json `rules.pinnedPanelRow`).
export const stripRule = () => JSON.parse( fs.readFileSync( DECISIONS_FILE, 'utf8' ) ).rules?.pinnedPanelRow ?? null;
const WIDTHS = [ 375, 768 ];
const TIER = { 375: 'mobile', 768: 'tablet' };
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const px = ( v ) => {
	const n = parseFloat( v );
	return Number.isFinite( n ) ? n : 0;
};
const round = ( n ) => Math.round( n * 100 ) / 100;
const isObj = ( v ) => !! v && 'object' === typeof v && ! Array.isArray( v );
const TIERS = [ 'desktop', 'tablet', 'mobile' ];

// A setting's value as tiers: a tier object as it is, a bare box as the desktop box (the block reads it so).
export const tiersOf = ( v ) => ( isObj( v ) && TIERS.some( ( t ) => t in v ) ? v : isObj( v ) && Object.keys( v ).length ? { desktop: v } : {} );

const SIDE_PAIR = [ 'left', 'right' ];

// Whether a box setting holds a side space on a device: the tier's own side, else the wider tier's.
function holdsSide( saved, tier ) {
	const t = tiersOf( saved );
	return SIDE_PAIR.some( ( side ) => {
		let v;
		for ( const k of TIERS.slice( 0, TIERS.indexOf( tier ) + 1 ) ) {
			v = t[ k ]?.[ side ] ?? v;
		}
		return undefined !== v && '' !== v && ! /^0(px)?$/.test( String( v ) );
	} );
}

// The strip of a node the rule names: its root and list targets, and whether both are read at one draft element; null without a list.
function stripOf( rec, rule ) {
	const root = rec.name === rule.block ? rec.targets.find( ( t ) => '' === ( t.slot ?? '' ) ) : null;
	const list = root && rec.targets.find( ( t ) => ( t.slot ?? '' ).endsWith( rule.strip.parts.list ) );
	return list ? { root, list, shared: JSON.stringify( root.finder ) === JSON.stringify( list.finder ) } : null;
}

// The list side paddings a strip's root already holds, per device: Map of `ref|slot|property` to the devices, for the step ladder.
export function stripSidesHeld( { nodes, flat, refOf, rule } ) {
	const out = new Map();
	for ( const rec of rule?.strip?.padding ? nodes : [] ) {
		const node = flat[ rec.index ];
		const strip = stripOf( rec, rule );
		const held = strip?.shared ? TIERS.filter( ( tier ) => holdsSide( node.attributes?.[ rule.strip.rootPadding ], tier ) ) : [];
		held.length && SIDE_PAIR.forEach( ( side ) => out.set( `${ refOf( node ) }|${ strip.list.slot }|padding-${ side }`, new Set( held ) ) );
	}
	return out;
}

// The space a row pads back after pulling itself out, in px: its side padding where each side margin is that padding's negative.
function pulledBy( styles ) {
	const [ l, r ] = SIDE_PAIR.map( ( s ) => px( styles[ `padding-${ s }` ] ) );
	const back = SIDE_PAIR.every( ( s ) => Math.abs( px( styles[ `margin-${ s }` ] ) + px( styles[ `padding-${ s }` ] ) ) <= PX_TOL );
	return l > 0 && back && Math.abs( l - r ) <= PX_TOL ? l : 0;
}

// The part of a node a rule names by the end of its slot: { list, entry, media, date, title, description } as targets, or null.
function partsOf( rec, parts ) {
	const find = ( end ) => rec.targets.find( ( t ) => ( t.slot ?? '' ).endsWith( end ) && ! /:nth-of-type\(([2-9]|\d\d)\)/.test( t.slot ?? '' ) );
	const found = Object.fromEntries( Object.entries( parts ).map( ( [ k, end ] ) => [ k, find( end ) ] ) );
	const root = rec.targets.find( ( t ) => '' === ( t.slot ?? '' ) );
	return Object.values( found ).every( Boolean ) && root ? { root, ...found } : null;
}

// One strip width's boxes, or null where a part is not drawn there.
function boxesAt( reads, w, p ) {
	const at = ( t ) => {
		const s = reads.widths?.[ w ]?.[ t.id ];
		return s && ! s.missing && false !== s.inFlow ? { ...( s.layoutRect || s.rect ), styles: s.styles || {} } : null;
	};
	const out = Object.fromEntries( [ 'entry', 'media', 'date', 'title', 'description' ].map( ( k ) => [ k, at( p[ k ] ) ] ) );
	return Object.values( out ).every( ( b ) => b && b.w > 0 ) ? out : null;
}

// Whether the picture stands above the year, and the year above the title, in one column.
const stacked = ( b ) => b.media.y + b.media.h <= b.date.y + PX_TOL && b.date.y + b.date.h <= b.title.y + PX_TOL
	&& Math.abs( b.date.x - b.title.x ) <= PX_TOL && b.date.x >= b.media.x - PX_TOL && b.title.y < b.description.y + PX_TOL;

// The insets of a stacked card, in px, from its boxes.
function insets( b ) {
	const inner = { left: b.media.x, right: b.media.x + b.media.w, top: b.media.y - b.entry.y };
	const innerBottom = b.entry.y + b.entry.h - inner.top;
	return {
		date: { top: round( b.date.y - ( b.media.y + b.media.h ) ), right: round( inner.right - ( b.date.x + b.date.w ) ), bottom: 0, left: round( b.date.x - inner.left ) },
		content: { top: 0, right: round( inner.right - ( b.title.x + b.title.w ) ), bottom: round( innerBottom - ( b.description.y + b.description.h ) ), left: round( b.title.x - inner.left ) },
		margin: Object.fromEntries( SIDES.map( ( s ) => [ s, 0 === px( b.date.styles[ `margin-${ s }` ] ) ? 0 : null ] ) ),
	};
}

const WALKED = { 375: [ 375 ], 768: [ 768 ], 1440: [ 1440 ] };
const CARD_WHY = "the draft's swipe card is a block holding the picture over a padded text block, and its track pads the strip; the timeline's card is a one-column grid whose year and text areas take the padding, and its root takes the track's";
const ROW_WHY = "the draft's swipe track pads its own cards; the timeline's list takes its top and bottom padding (stripPadding) and the root, which also holds the hint above the list, its side padding, so neither pads a side twice";
const PULL_WHY = "the draft's swipe track pulls itself out and pads itself back in; the timeline's root keeps the pull and its list takes the padding, so the cards slide off the screen's edge";

function ledgerRows( { node, rows, scope, entries, date, why = CARD_WHY } ) {
	const out = [];
	for ( const { path, property, byWidth } of rows ) {
		for ( const value of [ ...new Set( Object.values( byWidth ) ) ] ) {
			const widths = Object.keys( byWidth ).filter( ( w ) => byWidth[ w ] === value ).flatMap( ( w ) => WALKED[ w ] ).sort( ( a, b ) => a - b );
			const same = ( e ) => e.scope === scope && e.node === node && ( e.path ?? '' ) === path && e.property === property && e.expected?.value === value && JSON.stringify( e.widths ) === JSON.stringify( widths );
			[ ...entries, ...out ].some( same ) || out.push( { id: nextId( [ ...entries, ...out ] ), scope, node, path, state: '*', property, widths, expected: { value }, reason: `${ why }: ${ path || 'the root' } ${ property } is ${ value } at ${ widths.join( ', ' ) }`, decided: `${ date } FR-48-8` } );
		}
	}
	return out;
}

// rule: rules.pinnedPanelRow (block, strip: { parts, cardLayout, datePadding, contentPadding, dateMargin, gutter }). scope: the surface;
// entries: the divergence ledger's; date. Returns { writes, notes, ledger }.
export function stripCardWrites( { nodes, flat, refOf, reads, rule, scope = '', entries = [], date = new Date().toISOString().slice( 0, 10 ) } ) {
	const out = { writes: [], notes: [], ledger: [] };
	const strip = rule?.strip;
	if ( ! strip ) {
		return out;
	}
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		const parts = rec.name === rule.block ? partsOf( rec, strip.parts ) : null;
		if ( ! parts ) {
			continue;
		}
		const ref = refOf( node );
		const got = {};
		for ( const w of WIDTHS ) {
			const b = boxesAt( reads, w, parts );
			b && stacked( b ) && ( got[ w ] = insets( b ) );
		}
		const at = Object.keys( got ).map( Number );
		if ( ! at.length ) {
			continue;
		}
		const set = ( attr, prop, slot, value ) => {
			const before = JSON.stringify( node.attributes?.[ attr ] );
			const res = setAttr( node, { attr, value } );
			JSON.stringify( res.after ) !== before && out.writes.push( { node: ref, index: rec.index, block: rec.name, slot, prop, attr, before: res.before, after: res.after, widths: at, how: HOW } );
		};
		const tiers = ( attr, make ) => {
			const next = { ...tiersOf( node.attributes?.[ attr ] ) };
			for ( const w of at ) {
				const v = make( got[ w ] );
				next[ TIER[ w ] ] = isObj( v ) ? { ...( next[ TIER[ w ] ] || {} ), ...v } : v;
			}
			return next;
		};
		const px2 = ( o ) => Object.fromEntries( Object.entries( o ).filter( ( [ , v ] ) => null !== v ).map( ( [ k, v ] ) => [ k, `${ v }px` ] ) );
		set( strip.cardLayout, 'display', parts.entry.slot, tiers( strip.cardLayout, () => 'stacked' ) );
		set( strip.datePadding, 'padding', parts.date.slot, tiers( strip.datePadding, ( g ) => px2( g.date ) ) );
		set( strip.contentPadding, 'padding', '', tiers( strip.contentPadding, ( g ) => px2( g.content ) ) );
		set( strip.dateMargin, 'margin', parts.date.slot, tiers( strip.dateMargin, ( g ) => px2( g.margin ) ) );
		const shared = JSON.stringify( parts.root.finder ) === JSON.stringify( parts.list.finder );
		shared && set( strip.gutter, 'padding-inline', parts.list.slot, { ...tiersOf( node.attributes?.[ strip.gutter ] ), mobile: 0 } );
		const value = ( pick ) => Object.fromEntries( at.map( ( w ) => [ w, pick( got[ w ] ) ] ) );
		const rows = [
			{ path: parts.entry.slot, property: 'display', byWidth: value( () => 'grid' ) },
			...[ 'top', 'right', 'left' ].map( ( s ) => ( { path: parts.date.slot, property: `padding-${ s }`, byWidth: value( ( g ) => `${ g.date[ s ] }px` ) } ) ),
			...( shared ? [ 'left', 'right' ].map( ( s ) => ( { path: parts.list.slot, property: `padding-${ s }`, byWidth: value( () => '0px' ) } ) ) : [] ),
		];
		out.ledger.push( ...ledgerRows( { node: ref, rows, scope, entries: [ ...entries, ...out.ledger ], date } ) );
		out.notes.push( `${ ref } ${ rec.name }: at ${ at.join( ', ' ) } the draft's card stacks its picture over a padded text block, so the card is stacked, the year and the text area take that padding${ shared ? ' and the strip takes no gutter of its own' : '' }` );
	}
	return out;
}

// A target's box and styles where it is drawn at a width, else null.
const drawnAt = ( reads, w, t ) => {
	const s = reads.widths?.[ w ]?.[ t.id ];
	return s && ! s.missing && false !== s.inFlow ? { ...( s.layoutRect || s.rect ), content: s.content, styles: s.styles || {} } : null;
};

// rule and the rest as `stripCardWrites`; the block's swipe row (`mobileLayout` carousel). Returns { writes, notes, ledger }.
export function stripListWrites( { nodes, flat, refOf, reads, rule, scope = '', entries = [], date = new Date().toISOString().slice( 0, 10 ) } ) {
	const out = { writes: [], notes: [], ledger: [] };
	const strip = rule?.strip;
	if ( ! strip?.padding ) {
		return out;
	}
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		const found = stripOf( rec, rule );
		if ( ! found ) {
			continue;
		}
		const { root, list, shared } = found;
		const ref = refOf( node );
		const save = ( attr, prop, slot, next, widths ) => {
			const before = JSON.stringify( node.attributes?.[ attr ] );
			const res = setAttr( node, { attr, value: next } );
			JSON.stringify( res.after ) !== before && out.writes.push( { node: ref, index: rec.index, block: rec.name, slot, prop, attr, before: res.before, after: res.after, widths, how: HOW } );
		};
		const ledger = ( rows, why ) => out.ledger.push( ...ledgerRows( { node: ref, rows, scope, entries: [ ...entries, ...out.ledger ], date, why } ) );
		// The list's saved paddings without their sides on the devices named.
		const unsided = ( tiers, widths ) => {
			const next = { ...tiersOf( node.attributes?.[ strip.padding ] ) };
			const held = tiers.filter( ( t ) => SIDE_PAIR.some( ( s ) => undefined !== next[ t ]?.[ s ] ) );
			for ( const t of held ) {
				const { left, right, ...rest } = next[ t ];
				next[ t ] = rest;
			}
			held.length && save( strip.padding, 'padding', list.slot, next, widths );
			return held.length > 0;
		};
		// Above the strip widths the list draws no side padding of its own where the root holds the space.
		if ( shared && holdsSide( node.attributes?.[ strip.rootPadding ], 'desktop' ) && unsided( [ 'desktop' ], [ 1440 ] ) ) {
			ledger( SIDE_PAIR.map( ( s ) => ( { path: list.slot, property: `padding-${ s }`, byWidth: { 1440: '0px' } } ) ), ROW_WHY );
		}
		if ( 'carousel' !== node.attributes?.mobileLayout ) {
			continue;
		}
		const narrowBelow = Number( node.attributes.collapsePoint ) > 0 ? Number( node.attributes.collapsePoint ) : TIER_RANGES.tablet[ 0 ];
		const pad = {};
		const gap = {};
		const pulled = {};
		const inset = {};
		for ( const w of WIDTHS ) {
			const l = drawnAt( reads, w, list );
			if ( ! l || ! ( l.content?.w > l.w + PX_TOL ) ) {
				continue;
			}
			const pull = shared && w < narrowBelow ? pulledBy( l.styles ) : 0;
			pull && ( pulled[ w ] = pull );
			// Read at the root's own draft element, the track's side padding is the root's, which insets the hint and the row alike; the
			// generic reading put it on the list as well, and a side the list pads again narrows every card.
			pad[ w ] = { top: `${ px( l.styles[ 'padding-top' ] ) }px`, bottom: `${ px( l.styles[ 'padding-bottom' ] ) }px`, ...( shared && ! pull ? { right: '0px', left: '0px' } : {} ) };
			// The boxes drawn in the block beside its track (the swipe hint), as `foldPinStage` puts them on the root's reading.
			const above = ( reads.widths?.[ w ]?.[ root.id ]?.insideBoxes || [] ).filter( ( b ) => b.h > 0 && b.y + b.h <= l.y + PX_TOL );
			above.length && ( gap[ w ] = round( l.y - Math.max( ...above.map( ( b ) => b.y + b.h ) ) ) );
			const from = pull && above.length ? round( Math.min( ...above.map( ( b ) => b.x ) ) - l.x ) : 0;
			from > PX_TOL && ( inset[ w ] = from );
		}
		const at = Object.keys( pad ).map( Number );
		if ( ! at.length ) {
			continue;
		}
		const set = ( attr, prop, slot, values ) => {
			const widths = Object.keys( values ).map( Number );
			if ( ! widths.length ) {
				return;
			}
			const next = { ...tiersOf( node.attributes?.[ attr ] ) };
			for ( const w of widths ) {
				const v = values[ w ];
				next[ TIER[ w ] ] = isObj( v ) ? { ...( next[ TIER[ w ] ] || {} ), ...v } : v;
			}
			save( attr, prop, slot, next, widths );
		};
		const pulls = Object.keys( pulled ).map( Number );
		pulls.length && unsided( pulls.map( ( w ) => TIER[ w ] ), pulls );
		// A side the list still takes on desktop would reach a narrower tier with none of its own, so that tier states the row's.
		const desktop = tiersOf( node.attributes?.[ strip.padding ] ).desktop;
		if ( SIDE_PAIR.some( ( s ) => undefined !== desktop?.[ s ] ) ) {
			pulls.forEach( ( w ) => Object.assign( pad[ w ], { left: `${ pulled[ w ] }px`, right: `${ pulled[ w ] }px` } ) );
		}
		set( strip.padding, 'padding', list.slot, pad );
		set( strip.hintSpacing, 'margin-bottom', '', gap );
		if ( shared ) {
			set( strip.rootPadding, 'padding', '', Object.fromEntries( at.map( ( w ) => [ w, { top: '0px', bottom: '0px', ...( pulled[ w ] ? { left: '0px', right: '0px' } : {} ) } ] ) ) );
			const zeros = ( widths ) => Object.fromEntries( widths.map( ( w ) => [ w, '0px' ] ) );
			const unpulled = at.filter( ( w ) => ! pulled[ w ] );
			const rows = [ 'top', 'bottom' ].map( ( s ) => ( { path: root.slot ?? '', property: `padding-${ s }`, byWidth: zeros( at ) } ) );
			ledger( [ ...rows, ...( unpulled.length ? SIDE_PAIR.map( ( s ) => ( { path: list.slot, property: `padding-${ s }`, byWidth: zeros( unpulled ) } ) ) : [] ) ], ROW_WHY );
			pulls.length && ledger( SIDE_PAIR.map( ( s ) => ( { path: root.slot ?? '', property: `padding-${ s }`, byWidth: zeros( pulls ) } ) ), PULL_WHY );
		}
		// The gutter holds one narrow value, the phone's, for every width the row swipes at.
		pulled[ 375 ] && set( strip.gutter, 'padding', list.slot, { 375: pulled[ 375 ] } );
		const sides = ( v ) => `padding-left: ${ v }px; padding-right: ${ v }px;`;
		const tabletFrom = TIER_RANGES.tablet[ 0 ];
		const rules = [];
		// The boxes beside the track (the hint) keep the inset the draft draws them at, which the root no longer holds.
		const headRule = ( range, v ) => rules.push( { range, body: `& ${ rule.headSlot } { ${ sides( v ) } }`, label: `Above the swipe row: ${ v }px at each side` } );
		if ( rule.headSlot ) {
			inset[ 375 ] && headRule( [ 0, inset[ 768 ] === inset[ 375 ] ? narrowBelow : Math.min( tabletFrom, narrowBelow ) ], inset[ 375 ] );
			inset[ 768 ] && inset[ 768 ] !== inset[ 375 ] && headRule( [ tabletFrom, narrowBelow ], inset[ 768 ] );
		}
		if ( pulled[ 768 ] && pulled[ 768 ] !== pulled[ 375 ] ) {
			rules.push( { range: [ tabletFrom, narrowBelow ], body: `& ${ list.slot } { ${ sides( pulled[ 768 ] ) } scroll-padding-inline: ${ pulled[ 768 ] }px; }`, label: `Swipe row: ${ pulled[ 768 ] }px at each side` } );
		}
		for ( const { range, body, label } of rules.filter( ( r ) => r.range[ 1 ] > r.range[ 0 ] ) ) {
			const to = `${ label }, ${ range[ 0 ] }-${ range[ 1 ] - 1 }px`;
			for ( const x of scopedCssPuts( node, { css: mediaRule( range, body ), index: rec.index, why: 'strip row', label: to } ) ) {
				save( x.attr, x.prop, '', x.value, [ 375, 768 ] );
			}
		}
		out.notes.push( `${ ref } ${ rec.name }: at ${ at.join( ', ' ) } the draft's track scrolls sideways, so the list takes its top and bottom padding${ pulls.length ? ` and, at ${ pulls.join( ', ' ) }, the side padding the track pulls out to hold` : '' }` );
	}
	return out;
}
