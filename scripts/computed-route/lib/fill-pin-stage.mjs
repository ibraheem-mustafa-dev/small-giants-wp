// The box a pinned timeline takes from the stage it unwrapped (Spec 48 FR-48-8; lib/skeleton-propose.mjs, `rules.pinnedPanelRow.unwrapStage`).
// The draft holds its pinned track in a sticky stage that is as wide as the viewport whatever column it stands in (`width: 100vw`,
// `margin-left: calc(50% - 50vw)`). The timeline is built where the stage stood and paired with the track, which is wider than the
// screen and sits at its left edge, so no element of the pairing carried the stage's side margins and the block drew its stage
// inside the column (1240px at a 1440px screen), 100px in from each side. The skeleton names the stage (`draftStage`) and Fill reads it as
// a target of its own (PIN_STAGE_SLOT). This pass, made on the draft reads before Fill resolves anything (fill.mjs, beside
// foldRowSpacing), copies the stage's left and right margins onto the timeline's root reads, at each width the stage is drawn at, and
// removes the stage's target and reads. The generic resolver then writes the root's margin, in the form the draft declares it. Solve and
// the walker compare the root with the track, whose margins are 0, so the values Fill writes are named in the divergence ledger.
// Mutates `reads` and the node's targets; returns { lines, ledger }.
import { BESIDE_SLOT, PIN_STAGE_SLOT } from './fill-skeleton.mjs';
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

function ledgerRows( { node, property, value, widths, read, scope, entries, date } ) {
	const stated = [ ...new Set( widths.flatMap( ( w ) => [ w, ...( WALKED[ w ] ?? [] ).filter( ( x ) => ! read.includes( x ) ) ] ) ) ].sort( ( a, b ) => a - b );
	const same = ( e ) => e.scope === scope && e.node === node && '' === ( e.path ?? '' ) && e.property === property && e.expected?.value === value && JSON.stringify( e.widths ) === JSON.stringify( stated );
	return entries.some( same ) ? [] : [ { id: nextId( entries ), scope, node, path: '', state: '*', property, widths: stated, expected: { value }, reason: `the draft's held stage is as wide as the screen, with side margins that centre it in its column; the timeline is paired with the track inside it, so the root takes the stage's ${ property } of ${ value } at ${ stated.join( ', ' ) }`, decided: `${ date } FR-48-8` } ];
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
		for ( const w of Object.keys( reads?.widths || {} ) ) {
			const s = reads.widths[ w ]?.[ stage.id ];
			const r = reads.widths[ w ]?.[ root.id ];
			if ( ! s || s.missing || false === s.inFlow || ! s.styles || ! r || r.missing ) {
				continue;
			}
			// The stage is inside the block: the space to a neighbour is measured to it (lib/fill-gap-items.mjs::drawnReach).
			( r.insideBoxes ??= [] ).push( s.layoutRect || s.rect );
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
export function pinStageWrites( { nodes, flat, refOf, setting = 'margin' } ) {
	const writes = [];
	for ( const rec of nodes ) {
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
