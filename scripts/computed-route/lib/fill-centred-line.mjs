// One line of text a draft centres in a fixed box with flex or grid (Spec 48 FR-48-8, Fill's dimension pass). A text block
// (sgs/text, sgs/label, sgs/heading) paints its root as a block box and has no layout setting, so a draft box laid out
// `display:flex; justify-content:center; align-items:center` around one line (a step number in a disc) left its layout rows
// no-setting and the clone drew the line at the box's top left. A single line sits in the middle of its box the same way
// when the box centres it with the block's own settings: `text-align: center` across, and a line height equal to the box's
// content height (its height less its vertical padding and border) down, with the box's width held. The rule writes those
// three through the generic resolver (each as the setting's own shape), so it holds for any block whose setting record
// offers them, and it writes none when any of them cannot be held.
//
// The box qualifies at a width when its display is flex or grid (inline or not), it centres on both axes (flex:
// justify-content and align-items centre, whatever the direction; grid: justify-items, or justify-content over a track list
// the draft declares with no fill track (`fr`, a percentage), and the same down with align-items and align-content and the
// rows; `place-items: center` reads as both longhands), and the draft read counts one line of text in it (`textLines`,
// lib/fill-read-collect.mjs::collectMany). It must qualify at every width the element is read at. A box that does not centre
// is not this rule's (its rows keep their reason); a centred box holding several lines, one whose line count was not read,
// or one whose size the draft leaves fluid (its width, or its height and min-height, not a fixed length: a full-width banner
// centring a line would otherwise be pinned to its rendered pixels) keeps its rows, named for the rule. An inline-level box
// the draft centres in its parent also takes the automatic side margins that centre it (lib/fill-inline-box.mjs::centreSides),
// all or none with the rest. Once a box is answered, every layout row of it is, whatever the row's reason.
import { WIDTHS, rectAt, reresolve, commit } from './fill-regap.mjs';
import { centreSides, INLINE_LEVEL } from './fill-inline-box.mjs';
import { resolveProperty } from './fill-prop.mjs';
import { refOf } from './tree.mjs';

// The rows this rule answers: the box's display and the alignment that centres its line.
export const CENTRED_ROWS = [ 'display', 'justify-content', 'align-items', 'justify-items', 'align-content', 'place-items', 'place-content' ];

const LAYOUT = /^(?:inline-)?(?:flex|grid)$/;
const centre = ( v ) => /^(?:(?:safe|unsafe)\s+)?center$/.test( String( v ?? '' ).trim() );

// A property's value on the target at width `w`: the rendered read, else the longhand the draft's rules declare.
const valueAt = ( reads, target, w, prop ) => reads.widths?.[ w ]?.[ target.id ]?.styles?.[ prop ] ?? reads.declared?.[ w ]?.[ target.id ]?.[ prop ];
const declaredAt = ( reads, target, w, prop ) => String( reads.declared?.[ w ]?.[ target.id ]?.[ prop ] ?? '' ).trim();
// A track list holding a track that fills the grid (`1fr`, `minmax(0, 1fr)`, `100%`): a content alignment moves no such track.
const FILL_TRACK = /\d*\.?\d+fr\b|%/;
// A length that does not follow the page's width: px, rem or em, or zero.
const FIXED_LENGTH = /^(?:0|\d*\.?\d+(?:px|rem|em))$/;

// Whether the box centres its content on both axes at width `w`.
export function centresAt( { reads, target, w } ) {
	const at = ( p ) => valueAt( reads, target, w, p );
	const display = String( at( 'display' ) ?? '' ).trim();
	if ( ! LAYOUT.test( display ) ) {
		return false;
	}
	if ( /grid$/.test( display ) ) {
		const tracksCentred = ( content, tracks ) => centre( at( content ) ) && ! FILL_TRACK.test( declaredAt( reads, target, w, tracks ) );
		return ( centre( at( 'justify-items' ) ) || tracksCentred( 'justify-content', 'grid-template-columns' ) ) && ( centre( at( 'align-items' ) ) || tracksCentred( 'align-content', 'grid-template-rows' ) );
	}
	return centre( at( 'justify-content' ) ) && centre( at( 'align-items' ) );
}

// The box at width `w`: { lines (the read's line count, or null), content (its height less vertical padding and border, px),
// width (its border-box width, px) }, or null with no box read.
export function centredLineBox( { reads, target, w } ) {
	const r = rectAt( reads, target, w );
	if ( ! r || ! Number.isFinite( r.h ) || ! Number.isFinite( r.w ) ) {
		return null;
	}
	const px = ( p ) => parseFloat( valueAt( reads, target, w, p ) ) || 0;
	const lines = reads.widths?.[ w ]?.[ target.id ]?.textLines;
	const content = Math.round( ( r.h - px( 'padding-top' ) - px( 'padding-bottom' ) - px( 'border-top-width' ) - px( 'border-bottom-width' ) ) * 100 ) / 100;
	return { lines: Number.isInteger( lines ) ? lines : null, content, width: Math.round( r.w * 100 ) / 100 };
}

// The draft's declared size of the box at width `w` when it is not a fixed length (its width, or its height where it has
// no fixed min-height), else null.
function fluidSize( reads, target, w ) {
	const width = declaredAt( reads, target, w, 'width' );
	if ( ! FIXED_LENGTH.test( width ) ) {
		return `width ${ width || 'auto' }`;
	}
	const height = declaredAt( reads, target, w, 'height' );
	return FIXED_LENGTH.test( height ) || ( ! height && FIXED_LENGTH.test( declaredAt( reads, target, w, 'min-height' ) ) ) ? null : `height ${ height || 'auto' }`;
}

// The memo key of a box: its node and target.
export const boxKey = ( hit ) => `${ hit.rec.index }|${ hit.target.id }`;

// Returns { answered: widths }, { raise: reason } or null (not this rule's row). Each box is judged and written once; every
// row of the box reads the same answer (`memo`, keyed by boxKey). hit: lib/fill-regap.mjs::rowTarget's { rec, target }.
export function centredLine( { row, hit, nodes, flat, ctx, out, resolver, memo } ) {
	const { rec, target } = hit || {};
	if ( ! rec || ! target || row.state || '' !== ( row.slot ?? '' ) || ! CENTRED_ROWS.includes( row.property ) ) {
		return null;
	}
	const key = boxKey( hit );
	if ( memo.has( key ) ) {
		return memo.get( key );
	}
	const done = ( result ) => ( memo.set( key, result ), result );
	const { reads } = ctx;
	const widths = WIDTHS.filter( ( w ) => rectAt( reads, target, w ) );
	if ( ! widths.length || ! widths.every( ( w ) => centresAt( { reads, target, w } ) ) ) {
		return done( null );
	}
	const box = Object.fromEntries( widths.map( ( w ) => [ w, centredLineBox( { reads, target, w } ) ] ) );
	const unread = widths.filter( ( w ) => null === box[ w ]?.lines );
	if ( unread.length ) {
		return done( { raise: `centred-line: the draft read counts no line in the box at ${ unread.join( ', ' ) }, so one line is not known` } );
	}
	const several = widths.filter( ( w ) => box[ w ].lines > 1 );
	if ( several.length ) {
		return done( { raise: `centred-line: the box holds ${ [ ...new Set( several.map( ( w ) => box[ w ].lines ) ) ].join( ' / ' ) } lines at ${ several.join( ', ' ) }; a line height centres one line only, so the box keeps its rows` } );
	}
	const flat0 = widths.filter( ( w ) => ! ( box[ w ].content > 0 ) );
	if ( flat0.length ) {
		return done( { raise: `centred-line: the box has no content height at ${ flat0.join( ', ' ) }` } );
	}
	const fluid = widths.map( ( w ) => [ w, fluidSize( reads, target, w ) ] ).filter( ( [ , f ] ) => f );
	if ( fluid.length ) {
		return done( { raise: `centred-line: the draft sizes the box ${ fluid.map( ( [ w, f ] ) => `${ f } at ${ w }` ).join( ', ' ) }, not a fixed length, so its rendered size is no setting to pin` } );
	}
	const node = flat[ rec.index ];
	const asks = [
		[ 'text-align', Object.fromEntries( widths.map( ( w ) => [ w, 'center' ] ) ) ],
		[ 'line-height', Object.fromEntries( widths.map( ( w ) => [ w, `${ box[ w ].content }px` ] ) ) ],
		[ 'width', Object.fromEntries( widths.map( ( w ) => [ w, `${ box[ w ].width }px` ] ) ) ],
	];
	const results = asks.map( ( [ prop, draft ] ) => [ prop, reresolve( { rec, node, target, slot: '', prop, draft, ctx, resolver } ) ] );
	// An inline-level box the draft centres in its parent keeps that centring: the automatic side margins.
	const inline = widths.filter( ( w ) => INLINE_LEVEL.test( String( valueAt( reads, target, w, 'display' ) ?? '' ).trim() ) );
	const { sides } = inline.length ? centreSides( { nodes, rec, node, target, widths: inline, ctx, resolver } ) : { sides: [] };
	results.push( ...sides.map( ( s ) => [ s.prop, s.res ] ) );
	const failed = results.find( ( [ , res ] ) => 'written' !== res.status && 'equal' !== res.status );
	if ( failed ) {
		const [ prop, res ] = failed;
		return done( { raise: `centred-line: ${ prop }: ${ res.gap ?? res.status }${ res.detail ? ` (${ res.detail })` : '' }, so none of the box's settings is written` } );
	}
	for ( const [ prop, res ] of results.filter( ( [ , r ] ) => 'written' === r.status ) ) {
		commit( out, { rec, node, row, prop, res, how: 'centred-line' } );
	}
	out.notes.push( `centred-line: ${ row.node } ${ rec.name }: one line centred in its box by ${ widths.map( ( w ) => valueAt( reads, target, w, 'display' ) ).filter( ( v, i, a ) => a.indexOf( v ) === i ).join( ' / ' ) }, written textAlign centre, line height ${ widths.map( ( w ) => `${ box[ w ].content }px` ).join( ' / ' ) } and width ${ widths.map( ( w ) => `${ box[ w ].width }px` ).join( ' / ' ) } at ${ widths.join( ', ' ) }` );
	return done( { answered: widths } );
}

// Where a repeated item's centring is the grid's own `justify-items`: the block's grid (its root, or the shared wrapper's inner
// box) is a grid in the draft, and every copy of the item centres its content there and paints no box of its own (shrinking a
// painted item to its content would show). Returns { slot: the grid's, widths } or null: it must hold at the widest read, and at
// every width that box is a grid.
export function centredCellWidths( { reads, rec, target, draft } ) {
	if ( '' === target.slot || target.slot.includes( ' > ' ) || target.slot.includes( '::' ) ) {
		return null;
	}
	const loose = ( slot ) => slot.replace( /:nth-of-type\(\d+\)/g, '' );
	const copies = rec.targets.filter( ( t ) => loose( t.slot ) === loose( target.slot ) );
	const widths = Object.keys( draft ).map( Number ).sort( ( a, b ) => a - b );
	const gridAt = ( t, w ) => /grid$/.test( String( valueAt( reads, t, w, 'display' ) ?? '' ) );
	const box = rec.targets.find( ( t ) => ( '' === t.slot || '.sgs-container__inner' === t.slot ) && gridAt( t, widths.at( -1 ) ) );
	const grids = box ? widths.filter( ( w ) => gridAt( box, w ) ) : [];
	const bare = ( t, w ) => {
		const at = ( p ) => valueAt( reads, t, w, p );
		return /^(?:|transparent|rgba\(0, 0, 0, 0\))$/.test( String( at( 'background-color' ) ?? '' ) ) && /^(?:|none)$/.test( String( at( 'background-image' ) ?? '' ) ) &&
			/^(?:|none)$/.test( String( at( 'box-shadow' ) ?? '' ) ) && [ 'top', 'right', 'bottom', 'left' ].every( ( side ) => ! parseFloat( at( `border-${ side }-width` ) ) );
	};
	const holds = grids.includes( widths.at( -1 ) ) && grids.every( ( w ) => copies.every( ( t ) => centre( valueAt( reads, t, w, 'justify-content' ) ) && bare( t, w ) ) );
	return holds ? { slot: box.slot, widths: grids } : null;
}

// Such an item's `justify-content: center`, where the block has no setting for it, written as the grid's `justify-items` on the
// block's grid. Returns the resolver's 'written' result, or null where the rule does not apply. h: { baselineFn, apply }.
export function centredCell( st, rec, target, prop, draft, h ) {
	const grids = 'justify-content' === prop ? centredCellWidths( { reads: st.reads, rec, target, draft } ) : null;
	const cal = grids && st.calFor( rec.name, rec );
	if ( ! cal ) {
		return null;
	}
	const res = resolveProperty( { node: st.flat[ rec.index ], block: rec.name, prop: 'justify-items', draft: Object.fromEntries( grids.widths.map( ( w ) => [ w, 'center' ] ) ), baseline: h.baselineFn( st, rec, cal, 'justify-items' ), slots: [ grids.slot ], calibration: cal, db: st.db, snapshot: st.snapshot, log: st.snaps, fontPx: {} } );
	if ( 'written' !== res.status ) {
		return null;
	}
	h.apply( st, rec, refOf( st.flat[ rec.index ] ), { slot: grids.slot }, 'justify-items', { ...res, how: 'equivalent:centred-cell' }, grids.slot );
	return { ...res, condition: 'grid-cell-centred' };
}
