// The box a pinned timeline takes from the stage it unwrapped (Spec 48 FR-48-8; lib/skeleton-propose.mjs, `rules.pinnedPanelRow.unwrapStage`).
// The draft holds its pinned track in a sticky stage that is as wide as the viewport whatever column it stands in (`width: 100vw`,
// `margin-left: calc(50% - 50vw)`). The timeline is built where the stage stood and paired with the track, which is wider than the
// screen and sits at its left edge, so no element of the pairing carried the stage's side margins and the block drew its stage
// inside the column (1240px at a 1440px screen), 100px in from each side. The skeleton names the stage (`draftStage`) and Fill reads it as
// a target of its own (PIN_STAGE_SLOT). This pass, made on the draft reads before Fill resolves anything (fill.mjs, beside
// foldRowSpacing), copies the stage's left and right margins onto the timeline's root reads, at each width the stage is drawn at, and
// removes the stage's target and reads. The generic resolver then writes the root's margin, in the form the draft declares it. Solve and
// the walker compare the root with the track, whose margins are 0, so the values Fill writes are named in the divergence ledger.
// The draft also states the scroll the track moves over (the tall wrapper's height less the stage's), the content column as the
// track's side padding (`max(G, (100vw - W) / 2 + G)`) and the space under the header row as the track's own top margin and padding.
// The block holds the first as its pin length per card, draws the header row above its cards and takes the second and third as
// settings, so this pass reads them too: the header row's own side padding that the column now holds is read as 0, the space under
// the row is read as the row's bottom margin, `pinStageWrites` writes the column as the draft states it and `pinLengthWrites`
// writes the pin length once the block's cards are written.
// A draft stage that is screen-high and centres what it holds (a flex column, `justify-content: center`) is the block's own
// screen-high stage: `pinLengthWrites` turns on the setting `rule.settings.screenStage` names.
// Mutates `reads` and the node's targets; returns { lines, ledger }.
import { BESIDE_SLOT, PIN_STAGE_SLOT } from './fill-skeleton.mjs';
import { straightBefore } from './fill-row-spacing.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { nextId } from './ledger.mjs';

export const HOW = 'pin-stage';
const SIDES = [ 'margin-left', 'margin-right' ];
const TIERS = [ 'desktop', 'tablet', 'mobile' ];
const px = ( v ) => {
	const n = parseFloat( v );
	return Number.isFinite( n ) ? n : 0;
};
// The walk widths each read width stands for where the width is not read of its own (the walker also reads 1920, which no tier sets
// apart from 1440).
const WALKED = { 1440: [ 1440, 1920 ] };

function ledgerRows( { node, path = '', property, value, widths, read, scope, entries, date, reason = null } ) {
	const stated = [ ...new Set( widths.flatMap( ( w ) => [ w, ...( WALKED[ w ] ?? [] ).filter( ( x ) => ! read.includes( x ) ) ] ) ) ].sort( ( a, b ) => a - b );
	const same = ( e ) => e.scope === scope && e.node === node && path === ( e.path ?? '' ) && e.property === property && e.expected?.value === value && JSON.stringify( e.widths ) === JSON.stringify( stated );
	return entries.some( same ) ? [] : [ { id: nextId( entries ), scope, node, path, state: '*', property, widths: stated, expected: { value }, reason: reason ?? `the draft's held stage is as wide as the screen, with side margins that centre it in its column; the timeline is paired with the track inside it, so the root takes the stage's ${ property } of ${ value } at ${ stated.join( ', ' ) }`, decided: `${ date } FR-48-8` } ];
}

// The side margins the stage lives by. A block that is wider than its column keeps its computed right margin (0) while layout gives it
// the margin that the column's right edge and its own leave, so that margin is measured: the parent's content box less the stage's box.
function usedMargins( s ) {
	const left = s.styles[ 'margin-left' ] ?? '0px';
	const box = s.layoutRect || s.rect;
	if ( ! s.parentBox || ! box ) {
		return { 'margin-left': left, 'margin-right': s.styles[ 'margin-right' ] ?? '0px' };
	}
	const right = Math.round( ( s.parentBox.x + s.parentBox.w - ( box.x + box.w ) ) * 100 ) / 100;
	return { 'margin-left': left, 'margin-right': Math.abs( right ) > PX_TOL ? `${ right }px` : s.styles[ 'margin-right' ] ?? '0px' };
}

// The margin as the draft writes it, when one formula of the column's width and the screen's gives the margin used at every width the stage
// is drawn at: `calc(a% - bvw)` is a% of the parent's content box less b% of the screen. Null where the stage declares no such formula or a
// width disagrees with it.
const CALC = /^calc\(\s*(-?\d*\.?\d+)%\s*-\s*(-?\d*\.?\d+)vw\s*\)$/;
export function viewportFormula( declared, stages ) {
	const m = CALC.exec( String( declared ?? '' ).trim() );
	if ( ! m || ! stages.length ) {
		return null;
	}
	const [ a, b ] = [ Number( m[ 1 ] ), Number( m[ 2 ] ) ];
	return stages.every( ( s ) => s.parentBox && Math.abs( ( a / 100 ) * s.parentBox.w - ( b / 100 ) * s.w - s.left ) <= PX_TOL && Math.abs( ( a / 100 ) * s.parentBox.w - ( b / 100 ) * s.w - s.right ) <= PX_TOL ) ? `calc(${ a }% - ${ b }vw)` : null;
}

const round2 = ( n ) => Math.round( n * 100 ) / 100;
const boxOf = ( s ) => s?.layoutRect || s?.rect;
const shown = ( s ) => !! s && ! s.missing && false !== s.inFlow && !! s.styles && !! boxOf( s );

// The content column a held box states as its two side paddings, `max(Gpx, (100vw - W) / 2 + Gpx)` as the browser states it:
// { gutter: G, shift: (W / 2 - G), css } where `css` is the value written; null when the two sides differ or are not of that form, or
// the padding used at this screen width is not the formula's.
const COLUMN = /^max\(\s*(\d*\.?\d+)px\s*,\s*(?:calc\()?\s*-(\d*\.?\d+)px\s*\+\s*50vw\s*\)?\s*\)$/;
export function columnOf( declared, used, screen ) {
	const left = String( declared?.[ 'padding-left' ] ?? '' ).trim();
	const m = COLUMN.exec( left );
	if ( ! m || left !== String( declared?.[ 'padding-right' ] ?? '' ).trim() ) {
		return null;
	}
	const [ gutter, shift ] = [ Number( m[ 1 ] ), Number( m[ 2 ] ) ];
	return Math.abs( Math.max( gutter, screen / 2 - shift ) - used ) <= 1 ? { gutter, shift, css: `max(${ gutter }px, calc(50vw - ${ shift }px))` } : null;
}

// The height of the screen the draft was read on, from a stage declared as the screen less a fixed amount; null otherwise.
const LESS = /^calc\(\s*(?:-(\d*\.?\d+)px\s*\+\s*100vh|100vh\s*-\s*(\d*\.?\d+)px)\s*\)$/;
function screenHeight( declared, stageHeight ) {
	const value = String( declared ?? '' ).trim();
	const m = LESS.exec( value );
	return m ? stageHeight + Number( m[ 1 ] ?? m[ 2 ] ) : ( '100vh' === value ? stageHeight : null );
}

// Whether a held stage centres what it holds down the screen: a flex column with its content in the middle. Asked only of a
// stage pinTravel accepted, so its height is the screen's.
export const centresDown = ( styles ) => 'column' === styles?.[ 'flex-direction' ] && 'center' === styles?.[ 'justify-content' ];

// The scroll a sticky stage is held for, in vh: its tall wrapper's height less its own, of the screen's height.
export function pinTravel( stage, declared ) {
	const box = boxOf( stage );
	const height = 'sticky' === declared?.position && box ? screenHeight( declared.height, box.h ) : null;
	const travel = height && stage.parentBox?.h ? stage.parentBox.h - box.h : 0;
	return travel > PX_TOL ? ( travel / height ) * 100 : null;
}

// One width of a held track at its screen: the column, the header row's own side padding that the column already holds, and the
// space between the header row and the cards. Changes the reads it takes over and returns what it took:
// { column, gap, zeroed: [ { id, slot, property, was } ] }.
function takeTrack( { reads, rec, root, w } ) {
	const at = reads.widths[ w ];
	const declared = reads.declared?.[ w ];
	const r = at[ root.id ];
	const zeroed = [];
	const zero = ( t, property ) => {
		const s = at[ t.id ];
		const was = s.styles[ property ] ?? '0px';
		s.styles[ property ] = '0px';
		declared?.[ t.id ] && ( declared[ t.id ][ property ] = '0px' );
		reads.sweep?.[ t.id ] && delete reads.sweep[ t.id ][ property ];
		Math.abs( px( was ) ) > PX_TOL && zeroed.push( { slot: t.slot ?? '', property, was } );
	};
	const parts = rec.targets.filter( ( t ) => t !== root && ! t.state && ! [ '', PIN_STAGE_SLOT ].includes( t.slot ?? '' ) && shown( at[ t.id ] ) );
	const used = px( r.styles?.[ 'padding-left' ] );
	const column = columnOf( declared?.[ root.id ], used, Number( w ) );
	if ( column ) {
		for ( const t of parts ) {
			const s = at[ t.id ];
			const own = px( s.styles[ 'padding-left' ] );
			// A part whose own padding brings its words to the column's edge: the root's padding holds that now.
			if ( Math.abs( own - column.gutter ) <= PX_TOL && Math.abs( px( s.styles[ 'padding-right' ] ) - own ) <= PX_TOL && Math.abs( boxOf( s ).x + own - ( boxOf( r ).x + used ) ) <= 1 ) {
				zero( t, 'padding-left' );
				zero( t, 'padding-right' );
			}
		}
	}
	let gap = null;
	const row = parts.find( ( t ) => straightBefore( at[ t.id ].el, r.el ) );
	// The track's own top padding stands between the header row and the cards, so it is part of the row's space (the track's top
	// margin is folded there already, lib/fill-row-spacing.mjs).
	if ( row && px( r.styles?.[ 'padding-top' ] ) > PX_TOL ) {
		const a = boxOf( at[ row.id ] );
		gap = round2( boxOf( r ).y - ( a.y + a.h ) + px( r.styles[ 'padding-top' ] ) );
		at[ row.id ].styles[ 'margin-bottom' ] = `${ gap }px`;
		declared?.[ row.id ] && ( declared[ row.id ][ 'margin-bottom' ] = `${ gap }px` );
		reads.sweep?.[ row.id ] && delete reads.sweep[ row.id ][ 'margin-bottom' ];
		zero( root, 'margin-top' );
		zero( root, 'padding-top' );
	}
	return { column, gap: null === gap ? null : { value: gap, slot: row.slot }, zeroed };
}

// flat, refOf: the tree's nodes and their refs; scope: the surface; entries: the divergence ledger's; date.
// An element read only for its box (`widthAlternatives[].beside`) is inside the block, as the stage is: its box goes onto the
// root's reads and its target and reads go, so no setting is read from it.
function foldBeside( reads, rec ) {
	const root = rec.targets.find( ( t ) => '' === ( t.slot ?? '' ) );
	const beside = rec.targets.filter( ( t ) => String( t.slot ?? '' ).startsWith( BESIDE_SLOT ) );
	for ( const t of beside ) {
		for ( const w of Object.keys( reads?.widths || {} ) ) {
			const s = reads.widths[ w ]?.[ t.id ];
			const r = reads.widths[ w ]?.[ root?.id ];
			s && ! s.missing && false !== s.inFlow && r && ! r.missing && ( r.insideBoxes ??= [] ).push( s.layoutRect || s.rect );
			reads.widths[ w ] && delete reads.widths[ w ][ t.id ];
			reads.declared?.[ w ] && delete reads.declared[ w ][ t.id ];
		}
		reads.sweep && delete reads.sweep[ t.id ];
	}
	beside.length && ( rec.targets = rec.targets.filter( ( t ) => ! beside.includes( t ) ) );
}

export function foldPinStage( { reads, nodes, flat = null, refOf = null, scope = '', entries = [], date = new Date().toISOString().slice( 0, 10 ) } ) {
	const out = { lines: [], ledger: [] };
	for ( const rec of nodes ) {
		foldBeside( reads, rec );
		const stage = rec.targets.find( ( t ) => PIN_STAGE_SLOT === t.slot );
		const root = rec.targets.find( ( t ) => '' === ( t.slot ?? '' ) );
		if ( ! stage || ! root ) {
			continue;
		}
		const copied = [];
		const taken = { column: null, gap: null, travel: null, centred: false, zeroed: [] };
		// The widest read that draws the stage, the desktop one first.
		for ( const w of Object.keys( reads?.widths || {} ) ) {
			const s = reads.widths[ w ]?.[ stage.id ];
			const r = reads.widths[ w ]?.[ root.id ];
			if ( ! s || s.missing || false === s.inFlow || ! s.styles || ! r || r.missing ) {
				continue;
			}
			// The stage is inside the block: the space to a neighbour is measured to it (lib/fill-gap-items.mjs::drawnReach).
			( r.insideBoxes ??= [] ).push( s.layoutRect || s.rect );
			const travel = pinTravel( s, reads.declared?.[ w ]?.[ stage.id ] );
			if ( null !== travel ) {
				taken.travel = travel;
				taken.centred ||= centresDown( s.styles );
				const track = takeTrack( { reads, rec, root, w } );
				taken.column = track.column ? { ...track.column, width: Number( w ) } : taken.column;
				taken.gap = null !== track.gap ? { ...track.gap, width: Number( w ) } : taken.gap;
				taken.zeroed.push( ...track.zeroed.map( ( z ) => ( { ...z, width: Number( w ) } ) ) );
			}
			// A stage with no side margin leaves the root as it is.
			if ( ! SIDES.some( ( p ) => Math.abs( px( s.styles[ p ] ) ) > PX_TOL ) ) {
				continue;
			}
			r.styles ??= {};
			const used = usedMargins( s );
			for ( const p of SIDES ) {
				r.styles[ p ] = used[ p ];
				const held = reads.declared?.[ w ]?.[ stage.id ]?.[ p ];
				const mine = reads.declared?.[ w ]?.[ root.id ];
				mine && ( undefined !== held ? ( mine[ p ] = held ) : delete mine[ p ] );
				reads.sweep?.[ root.id ] && delete reads.sweep[ root.id ][ p ];
			}
			copied.push( { w, left: used[ 'margin-left' ], right: used[ 'margin-right' ], form: reads.declared?.[ w ]?.[ stage.id ]?.[ 'margin-left' ], box: s.parentBox, screen: Number( w ) } );
		}
		for ( const w of Object.keys( reads?.widths || {} ) ) {
			reads.widths[ w ] && delete reads.widths[ w ][ stage.id ];
			reads.declared?.[ w ] && delete reads.declared[ w ][ stage.id ];
		}
		reads.sweep && delete reads.sweep[ stage.id ];
		rec.targets = rec.targets.filter( ( t ) => PIN_STAGE_SLOT !== t.slot );
		if ( null !== taken.travel ) {
			rec.pinTrack = { travel: taken.travel, column: taken.column, gap: taken.gap, centred: taken.centred };
			if ( refOf && flat?.[ rec.index ] ) {
				const node = refOf( flat[ rec.index ] );
				taken.gap && out.ledger.push( ...ledgerRows( { node, path: taken.gap.slot, property: 'margin-bottom', value: `${ taken.gap.value }px`, widths: [ taken.gap.width ], read: [ taken.gap.width ], scope, entries: [ ...entries, ...out.ledger ], date, reason: 'the draft track\'s top margin and padding are both the space under the pinned timeline\'s header row' } ) );
				for ( const z of taken.zeroed ) {
					out.ledger.push( ...ledgerRows( { node, path: z.slot, property: z.property, value: '0px', widths: [ z.width ], read: [ z.width ], scope, entries: [ ...entries, ...out.ledger ], date, reason: `the pinned timeline holds the draft track's ${ z.was } as its content column or its header row's space` } ) );
				}
			}
			out.lines.push( `node ${ rec.index } ${ rec.name }: the held track scrolls ${ round2( taken.travel ) }vh${ taken.column ? `, column ${ taken.column.css }` : '' }${ taken.gap ? `, ${ taken.gap.value }px under its header row` : '' }` );
		}
		if ( ! copied.length ) {
			continue;
		}
		if ( refOf && flat?.[ rec.index ] ) {
			const node = refOf( flat[ rec.index ] );
			for ( const [ property, key ] of [ [ 'margin-left', 'left' ], [ 'margin-right', 'right' ] ] ) {
				for ( const value of [ ...new Set( copied.map( ( c ) => c[ key ] ) ) ] ) {
					out.ledger.push( ...ledgerRows( { node, property, value, widths: copied.filter( ( c ) => c[ key ] === value ).map( ( c ) => Number( c.w ) ), read: copied.map( ( c ) => Number( c.w ) ), scope, entries: [ ...entries, ...out.ledger ], date } ) );
				}
			}
		}
		// A width the draft's code states no margin at is judged by the formula alone (the used margins must agree with it).
		const forms = [ ...new Set( copied.map( ( c ) => c.form ).filter( ( f ) => undefined !== f ) ) ];
		const formula = 1 === forms.length ? viewportFormula( forms[ 0 ], copied.map( ( c ) => ( { parentBox: c.box, w: c.screen, left: px( c.left ), right: px( c.right ) } ) ) ) : null;
		formula && ( rec.pinStage = { formula, widths: copied.map( ( c ) => Number( c.w ) ) } );
		out.lines.push( `node ${ rec.index } ${ rec.name }: the held stage's side margins (${ copied.map( ( c ) => `${ c.w }: ${ c.left } ${ c.right }` ).join( ', ' ) }) are read as the root's` );
	}
	return out;
}

// After the generic pass has written the root's margin in px (the margin at the widths read), a margin the draft states as one formula of the
// column and the screen is written as that formula, so the root bleeds at every screen width, not the ones read: the settings take a CSS
// expression. `rec.pinStage` is set by foldPinStage. Returns the writes.
const TIER_AT = ( w ) => ( w >= 1024 ? 'desktop' : w >= 768 ? 'tablet' : 'mobile' );
// The pin length of each block whose held stage was read (`rec.pinTrack`): the draft's scroll over the block's cards, one length
// per card, in the setting `rule.settings.pinLength` names; and the screen-high stage (`rule.settings.screenStage`) where the
// draft's stage centres what it holds. Made after the list content writes, which give the block its cards.
export function pinLengthWrites( { nodes, flat, refOf, rule = null } ) {
	const writes = [];
	const attr = rule?.settings?.pinLength;
	const stage = rule?.settings?.screenStage;
	for ( const rec of nodes ) {
		const node = rec.pinTrack && flat[ rec.index ];
		if ( node && stage && rec.pinTrack.centred && true !== node.attributes?.[ stage ] ) {
			writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: 'height', attr: stage, before: node.attributes?.[ stage ] ?? null, after: true, widths: [ 1440 ], how: HOW } );
			( node.attributes ??= {} )[ stage ] = true;
		}
		const cards = node ? node.attributes?.entries?.length || node.innerBlocks?.length || 0 : 0;
		if ( ! attr || ! cards ) {
			continue;
		}
		const before = node.attributes?.[ attr ];
		const after = { ...( before ?? {} ), desktop: round2( rec.pinTrack.travel / cards ) };
		( node.attributes ??= {} )[ attr ] = after;
		JSON.stringify( after ) !== JSON.stringify( before ) && writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: 'height', attr, before: before ?? null, after, widths: [ 1440 ], how: HOW } );
	}
	return writes;
}

// The column a held track states, written on the root's side padding in the draft's own terms so it holds at every screen width.
function columnWrite( { rec, node, ref, setting } ) {
	const { column } = rec.pinTrack;
	const tier = TIER_AT( column.width );
	const before = node.attributes?.[ setting ];
	const after = { ...( before ?? {} ), [ tier ]: { ...( before?.[ tier ] || {} ), left: column.css, right: column.css } };
	( node.attributes ??= {} )[ setting ] = after;
	return JSON.stringify( after ) === JSON.stringify( before ) ? [] : [ { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'padding', attr: setting, before: before ?? null, after, widths: [ column.width ], how: HOW } ];
}

export function pinStageWrites( { nodes, flat, refOf, setting = 'margin', paddingSetting = 'padding' } ) {
	const writes = [];
	for ( const rec of nodes ) {
		rec.pinTrack?.column && writes.push( ...columnWrite( { rec, node: flat[ rec.index ], ref: refOf( flat[ rec.index ] ), setting: paddingSetting } ) );
		if ( ! rec.pinStage ) {
			continue;
		}
		const node = flat[ rec.index ];
		const before = JSON.stringify( node.attributes?.[ setting ] );
		const next = { ...( node.attributes?.[ setting ] && TIERS.some( ( t ) => t in node.attributes[ setting ] ) ? node.attributes[ setting ] : {} ) };
		for ( const w of rec.pinStage.widths ) {
			const tier = TIER_AT( w );
			next[ tier ] = { ...( next[ tier ] || {} ), left: rec.pinStage.formula, right: rec.pinStage.formula };
		}
		( node.attributes ??= {} )[ setting ] = next;
		JSON.stringify( next ) !== before && writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: 'margin', attr: setting, before: undefined === before ? null : JSON.parse( before ), after: next, widths: rec.pinStage.widths, how: HOW } );
	}
	return writes;
}
