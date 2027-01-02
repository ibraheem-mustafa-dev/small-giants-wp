// A draft box that sits off its parent's start edge because of automatic side margins (`margin: 0 auto`) or a self-alignment
// (`justify-self` as a grid item, `align-self` as a flex-column item) is placed with the block root's own margin setting
// holding `auto` on the sides that take the free space (Fill, lib/fill-resolve-element.mjs). A computed `auto` margin is a
// pixel offset at read time, so the pixels are never the value: the used-size settlement stays for a box with no free space
// beside it (a box that fills its parent's content box has nothing to centre), and the rule fires only where the rendered box
// leaves room on the side the margin takes. The self-alignment's own row is settled once the margin sides that replace it
// were held, so no residual rule repeats it.
import { parentTarget } from './fill-inline-box.mjs';
import { capCentres } from './cap-centres.mjs';
import { answer, WIDTHS } from './fill-regap.mjs';
import { gapTarget } from './fill-resolve-state.mjs';
import { defaultPaint } from './fill-prop.mjs';
import { childHost } from './part-derive.mjs';
import { rowWidthValues } from './fill-row-widths.mjs';

// The free space (px) a margin must absorb before it is written: smaller offsets are sub-pixel layout.
export const MIN_OFFSET = 2;

// The self-alignment properties that place a box like an automatic margin, and the parent layout each applies in.
const SELF = {
	'justify-self': ( parent ) => /grid$/.test( String( parent[ 'display' ] ?? '' ) ),
	'align-self': ( parent ) => /flex$/.test( String( parent[ 'display' ] ?? '' ) ) && /^column/.test( String( parent[ 'flex-direction' ] ?? '' ) ),
};
export const SELF_PROPS = Object.keys( SELF );
const SIDE = { 'margin-left': 'left', 'margin-right': 'right' };
// The block-axis margins an `auto` takes the free space with, and the parent layouts that give them any: only a flex or grid container
// shares its free block space through them (in block flow an auto vertical margin is 0). A box the draft pins to the far end of its
// parent (`margin-top: auto`, the phone card at the foot of a drawer) reads a px offset that is the free space at that width, never a
// value the draft sets.
const VERTICAL = [ 'margin-top', 'margin-bottom' ];
const SHARES_BLOCK_SPACE = ( parent ) => /(flex|grid)$/.test( String( parent?.[ 'display' ] ?? '' ).trim() );

// Whether the CLONE's parent block lays its children out as flex or grid at a width. The element the children render in is the block's
// own child host (a nav drawer's `.sgs-nav-drawer__body`: lib/part-derive.mjs::childHost), else the element its gap setting paints, else
// the root; its display is what Fill recorded for it (`st.cloneDisplay`: the draft's value where Fill wrote it), else its calibrated
// default paint. In a block parent an auto block margin computes to 0, so the box would jump from the foot of its parent to the top.
function cloneParentShares( st, rec, w ) {
	if ( null === rec.parent || undefined === rec.parent ) {
		return false;
	}
	const parent = st.nodes[ rec.parent ];
	const cal = st.calFor( parent.name, parent );
	const known = st.db?.prepare( 'SELECT 1 AS found FROM blocks WHERE slug = ?' );
	const slot = childHost( cal, parent.name, ( slug ) => !! known?.get( slug ) ) ?? gapTarget( st, parent )?.slot ?? '';
	const shown = st.cloneDisplay?.get( `${ rec.parent }|${ slot }` )?.[ Number( w ) ] ?? defaultPaint( cal, slot, Number( w ), 'display' );
	return SHARES_BLOCK_SPACE( { display: shown } );
}

// Where a self-alignment keyword puts the box: 'centre' (both sides take the space), 'end' (the start side takes it), or
// null (start, stretch and the rest leave the box at the start edge, which is the block's own layout).
export function placeOf( value ) {
	const word = String( value ?? '' ).trim().toLowerCase().replace( /^(?:safe|unsafe)\s+/, '' );
	return 'center' === word ? 'centre' : [ 'end', 'flex-end', 'right', 'self-end' ].includes( word ) ? 'end' : null;
}

const px = ( v ) => {
	const n = parseFloat( v );
	return Number.isFinite( n ) ? n : 0;
};

// The free space left of and right of the box inside its parent's content box at one width ({ left, right } in px), or null
// when the box or the parent was not measured; { parent } is the parent's computed styles.
function room( st, rec, target, w ) {
	const parent = parentTarget( { nodes: st.nodes, rec } );
	const own = st.reads.widths?.[ w ]?.[ target.id ]?.rect;
	const up = parent ? st.reads.widths?.[ w ]?.[ parent.id ] : null;
	const box = up?.rect;
	if ( ! own || ! box || ! Number.isFinite( own.x ) || ! Number.isFinite( own.w ) || ! Number.isFinite( box.x ) || ! Number.isFinite( box.w ) ) {
		return null;
	}
	const s = up.styles || {};
	const from = box.x + px( s[ 'border-left-width' ] ) + px( s[ 'padding-left' ] );
	const to = box.x + box.w - px( s[ 'border-right-width' ] ) - px( s[ 'padding-right' ] );
	return { left: own.x - from, right: to - ( own.x + own.w ), parent: s };
}

// The widths at which each side margin of a root element is `auto` and the box leaves room on that side:
// { 'margin-left': Set(width), 'margin-right': Set(width), by: { width: { prop: 'justify-self'|'align-self'|null, place } } }.
// A side is in the set by the draft's declared `auto` or by a self-alignment that centres (both sides) or ends (the start
// side) the box in a grid or a flex column. `snaps`: the element's reads by width. A width where the draft caps the box and the
// block's width cap centres it (`cal`) is left to that setting's own place (lib/fill-capped-place.mjs::placeCapped), which
// answers centred, start and end from the same margins.
export function autoMargins( { st, rec, target, snaps, cal = null } ) {
	const out = { 'margin-left': new Set(), 'margin-right': new Set(), 'margin-top': new Set(), 'margin-bottom': new Set(), by: {} };
	if ( '' !== target.slot ) {
		return out;
	}
	for ( const w of Object.keys( snaps ) ) {
		const free = room( st, rec, target, w );
		if ( ! free ) {
			continue;
		}
		const declared = st.reads.declared?.[ w ]?.[ target.id ] ?? {};
		const styles = snaps[ w ]?.styles ?? {};
		// A declared `auto` block-axis margin in a flex or grid parent, in the draft and in the clone: auto at every screen height, also where the
		// read one leaves it no free space (a used 0px), which a taller screen or a shorter list gives back.
		for ( const prop of VERTICAL ) {
			'auto' === String( declared[ prop ] ?? '' ).trim() && SHARES_BLOCK_SPACE( free.parent ) && cloneParentShares( st, rec, w ) && out[ prop ].add( Number( w ) );
		}
		if ( capCentres( cal ) && ! [ '', 'none' ].includes( String( declared[ 'max-width' ] ?? '' ).trim() ) ) {
			continue;
		}
		const sides = {};
		for ( const [ prop, key ] of Object.entries( SIDE ) ) {
			'auto' === declared[ prop ] && free[ key ] > MIN_OFFSET && ( sides[ prop ] = null );
		}
		for ( const prop of SELF_PROPS ) {
			const place = placeOf( declared[ prop ] ?? styles[ prop ] );
			if ( ! place || ! SELF[ prop ]( free.parent ) ) {
				continue;
			}
			if ( 'centre' === place && free.left > MIN_OFFSET && free.right > MIN_OFFSET ) {
				sides[ 'margin-left' ] ??= prop;
				sides[ 'margin-right' ] ??= prop;
			} else if ( 'end' === place && free.left > MIN_OFFSET ) {
				sides[ 'margin-left' ] ??= prop;
			}
			out.by[ w ] = { ...out.by[ w ], [ prop ]: place };
		}
		Object.keys( sides ).forEach( ( prop ) => out[ prop ].add( Number( w ) ) );
	}
	return out;
}

// The widths of a self-alignment row that the root's margin sides now place, once those sides were held at that width
// (`held`: { 'margin-left': Set(width), 'margin-right': Set(width) } of the sides written or already painted as `auto`).
export function placedBy( { prop, auto, held } ) {
	return Object.entries( auto.by ).filter( ( [ w, by ] ) => {
		const place = by[ prop ];
		const at = Number( w );
		return place && held[ 'margin-left' ]?.has( at ) && ( 'end' === place || held[ 'margin-right' ]?.has( at ) );
	} ).map( ( [ w ] ) => Number( w ) );
}

// Whether the box at `path` of a block lays its children out along a flex column at a width, by the block's calibrated paint.
const columnBox = ( cal, path, w ) => {
	const shown = ( prop ) => String( defaultPaint( cal, path, w, prop ) ?? '' );
	return /flex$/.test( shown( 'display' ) ) && /^column/.test( shown( 'flex-direction' ) );
};

// The widths (of `widths`) at which a part's declared `auto` on `prop` pushes it along a column: a part (`slot`, never the
// block's root) with automatic space above or below it and not both, which centres. `declared( w, property )` is the
// draft's own declaration on the part's element.
export function pushedWidths( { slot, prop, used, declared } ) {
	const other = { 'margin-top': 'margin-bottom', 'margin-bottom': 'margin-top' }[ prop ];
	return other && slot ? used.filter( ( w ) => 'auto' !== declared( w, other ) ).map( Number ) : [];
}

// A flex column's child written with these takes the block's own stretch away from it.
const STRETCH_OFF = { 'flex-grow': '0', 'flex-basis': 'auto' };

// Whether the box at `sel` stands for the part: the draft maps no other element inside it (a caption over a picture does
// not speak for the picture's whole box, nor one line for the panel that holds it). `targets`: the node's, each a slot and
// the draft element it names.
function standsForPart( targets, sel, slot ) {
	const within = ( path, box ) => path === box || path.startsWith( `${ box } > ` );
	const own = targets.find( ( t ) => t.slot === slot )?.finder?.tpl;
	return targets.every( ( t ) => ! within( t.slot, sel ) || within( t.slot, slot ) || t.finder?.tpl === own );
}

// A part inside a block that the draft pushes along its column with automatic space on one side (a settled row's `pushed`
// widths, lib/fill-resolve-element.mjs) keeps that push, written as `auto` on the box of ours that sits directly in a
// column: walking out from the part, the first box whose parent the block lays out as a flex column (a price group inside a
// price row: the row takes it), as long as that box stands for the part. Where none does, the block's own stretch is left
// on: the rows that would switch it off are answered unwritten. Returns { layouts (entries for lib/fill-part-css.mjs, per
// node), unmapped, answered (for lib/fill-report.mjs::passSettled), notes }.
export function columnPushes( { nodes, flat, refOf, settled, unmapped, calFor } ) {
	const byRef = new Map( nodes.map( ( n ) => [ refOf( flat[ n.index ] ), n ] ) );
	const layouts = [];
	const notes = [];
	const unheld = new Set();
	for ( const push of settled.filter( ( s ) => s.pushed ) ) {
		const rec = byRef.get( push.node );
		const cal = calFor( rec.name, rec );
		const path = push.slot.split( ' > ' );
		const rules = new Map();
		for ( const w of push.pushed ) {
			const depth = path.map( ( step, i ) => i ).reverse().find( ( i ) => columnBox( cal, path.slice( 0, i ).join( ' > ' ), w ) );
			const sel = undefined === depth ? '' : path.slice( 0, depth + 1 ).join( ' > ' );
			if ( ! sel || ! standsForPart( rec.targets, sel, push.slot ) ) {
				continue;
			}
			rules.set( sel, { ...rules.get( sel ), [ w ]: { [ push.property ]: 'auto' } } );
		}
		if ( rules.size ) {
			layouts.push( { block: rec.name, only: [ rec.index ], rules: [ ...rules ].map( ( [ sel, css ] ) => ( { sel, css } ) ) } );
		} else {
			unheld.add( push.node );
			notes.push( `${ push.node } ${ push.block }: the draft pushes ${ push.slot } with automatic space that no box of the block takes along a column` );
		}
	}
	// A row that switches a column's stretch off: its value at each width it states, with the widths, or null.
	const stretchOff = ( u ) => {
		if ( ! unheld.has( u.node ) || u.state || ! u.slot || ! ( u.property in STRETCH_OFF ) ) {
			return null;
		}
		const rec = byRef.get( u.node );
		const cal = calFor( rec.name, rec );
		const parent = u.slot.split( ' > ' ).slice( 0, -1 ).join( ' > ' );
		const values = Object.entries( rowWidthValues( u, WIDTHS ) );
		const inColumn = values.some( ( [ w ] ) => columnBox( cal, parent, Number( w ) ) );
		return inColumn && values.every( ( [ , v ] ) => STRETCH_OFF[ u.property ] === String( v ) ) ? values.map( ( [ w ] ) => Number( w ) ) : null;
	};
	return {
		layouts,
		notes,
		unmapped: unmapped.filter( ( u ) => ! stretchOff( u ) ),
		answered: unmapped.filter( stretchOff ).map( ( u ) => ( { ...answer( u, stretchOff( u ) ), settledDetail: `the draft pushes a part of this block with automatic space that no box of the block takes; the block's own stretch is left on (was: ${ u.reason })` } ) ),
	};
}
