// An inline-level draft box (display inline-block, inline-flex or inline-grid) against a block that paints block-level (Spec 48
// FR-48-8, Fill's dimension pass). The draft's box shrinks to its content and its parent's `text-align` places it; a block that
// paints block-level and has no `display` setting takes the parent's whole width, so a heading underlined by its own border
// ran across the page where the draft's underline is the text's width. The box's width is the keyword `fit-content` where the
// block's width setting prints one, and a box the draft shows centred in its parent is centred through the block's own position
// setting (sgs/heading `boxAlign`: lib/fill-capped-place.mjs::placeSetting) where it has one, else with automatic side margins:
// read from the rendered boxes (the box's centre against its parent's), never from a wrapper's `text-align`, which a block
// that dissolved the wrapper no longer has. Nothing is written when the draft declares a width, the block's own paint is
// inline-level already, or the centring cannot be held (a block with no way to centre it would sit at the left edge, which
// is no nearer the draft than the full-width box). A block with no width setting that prints `fit-content` holds the shrunk box
// with its child sizing's content size where it offers one (`sgsChildSizing` fit, which prints `width: fit-content`:
// includes/child-sizing.php::child_sizing_flex_declarations), per device: the record cannot predict that value's width
// (FR-48-76), so the resolver never offers it.
// The box is the draft's own declaration, not the display Fill measured: a draft box declared `display: inline-block` with
// `width: fit-content` or `max-content` inside a flex column is blockified (its computed display is `block`), so the display row
// carries `block` and the declared pair is the signal that the box shrinks to its content.
import { defaultPaint } from './resolve.mjs';
import { WIDTHS, TIER_OF, rowValues, rectAt, reresolve, commit } from './fill-regap.mjs';
import { CONTENT_SIZE } from './fill-parent-item.mjs';
import { attrRow } from './db.mjs';
import { placeSetting } from './fill-capped-place.mjs';
import { blockSchema } from './resolve.mjs';

export const INLINE_LEVEL = /^(?:inline-block|inline-flex|inline-grid|inline-table)$/;
const BLOCK_LEVEL = /^(?:block|flex|grid|flow-root|table)$/;
const NO_WIDTH = new Set( [ '', 'auto', 'fit-content', 'max-content', 'min-content' ] );
const CONTENT_WIDTH = /^(?:fit-content|max-content)$/;
const CENTRE_TOLERANCE = 1.5;
const MIN_OFFSET = 2;

// The widths among `widths` at which the draft declares the element an inline-level box with a content-size width keyword:
// { width: the keyword } per width. A flex or grid box declaring the keyword (a marquee track) is not an inline box.
export function declaredInlineBox( { reads, target, widths } ) {
	const found = {};
	for ( const w of widths ) {
		const d = reads.declared?.[ w ]?.[ target.id ];
		if ( d && INLINE_LEVEL.test( String( d.display ?? '' ).trim() ) && CONTENT_WIDTH.test( String( d.width ?? '' ).trim() ) ) {
			found[ w ] = String( d.width ).trim();
		}
	}
	return found;
}

// The nearest ancestor node with a measured box (a node with no draft element is read through).
export function parentTarget( { nodes, rec } ) {
	for ( let i = rec.parent; null !== i && undefined !== i; i = nodes[ i ].parent ) {
		const t = nodes[ i ].targets.find( ( x ) => '' === ( x.slot ?? '' ) );
		if ( t ) {
			return t;
		}
	}
	return null;
}

const held = ( res ) => 'written' === res.status || 'equal' === res.status;

// The child sizing extension's per-device setting (includes/child-sizing.php).
export const SIZING = 'sgsChildSizing';

// The child sizing that sizes the box to its content at `widths` (the widths the draft draws it inline-level) and leaves the
// block's own sizing at the others: { value } ({ tier: 'fit' }), or { raise } where the block offers no content size, already
// holds a child sizing, or a width above one it shrinks at is drawn full (a blank lower tier inherits the one above, so it
// cannot return to the block's own sizing). db: the framework database; held: the node's current value.
// drawn: the widths the box is drawn at (the default is every width): a width it is not drawn at needs no size.
export function contentSizing( { db, block, held, widths, drawn = WIDTHS } ) {
	const row = db ? attrRow( db, block, SIZING ) : null;
	let values = [];
	try {
		values = JSON.parse( row?.enum_values ?? '[]' );
	} catch {
		values = [];
	}
	if ( ! values.includes( CONTENT_SIZE ) ) {
		return { raise: `${ block } offers no content-size child sizing (${ SIZING } ${ CONTENT_SIZE })` };
	}
	if ( held && 'object' === typeof held && Object.values( held ).some( ( v ) => '' !== v && undefined !== v && null !== v ) ) {
		return { raise: `${ SIZING } already holds ${ JSON.stringify( held ) }` };
	}
	// A tier takes the value only where the tier above does not already hold it (a blank lower tier inherits).
	const value = {};
	for ( const w of [ ...WIDTHS ].reverse() ) {
		if ( widths.includes( w ) ) {
			Object.keys( value ).length || ( value[ TIER_OF[ w ] ] = CONTENT_SIZE );
		} else if ( Object.keys( value ).length && drawn.includes( w ) ) {
			return { raise: `the draft draws the box at its content size above ${ w } and full width at ${ w }, which a lower ${ SIZING } tier cannot return to` };
		}
	}
	return Object.keys( value ).length ? { value } : { raise: 'no width to size' };
}

// The widths among `widths` at which the draft shows an inline-level box centred in its parent (read from the rendered boxes:
// the box's centre against its parent's, and off the parent's left edge), and how the block holds the centring: its position
// setting, else the automatic side margins asked there: { centred, sides: [ { prop, res } ], lost: the side the block cannot
// hold, or undefined, by: how the box is centred }. Asks nothing where none is centred. The position setting is answered from the
// widths where the box has room beside it (`fillsParent`): a width it fills says nothing about its place.
export function centreSides( { nodes, rec, node, target, widths, ctx, resolver } ) {
	const { reads } = ctx;
	const parent = parentTarget( { nodes, rec } );
	const centred = widths.filter( ( w ) => {
		const r = rectAt( reads, target, w );
		const p = parent ? rectAt( reads, parent, w ) : null;
		return p && Number.isFinite( r.x ) && Number.isFinite( p.x ) && Math.abs( ( r.x + r.w / 2 ) - ( p.x + p.w / 2 ) ) <= CENTRE_TOLERANCE && r.x - p.x > MIN_OFFSET;
	} );
	const own = centred.length && ctx.db ? placeSetting( ctx.db, rec.name ) : null;
	if ( own ) {
		const roomy = widths.filter( ( w ) => ! fillsParent( { reads, target, parent, w } ) );
		const placed = centred.filter( ( w ) => roomy.includes( w ) );
		return { centred: placed, sides: placed.length ? [ { prop: 'margin-inline', res: positionWrite( { own, rec, widths: roomy, centred: placed } ) } ] : [], lost: undefined, by: `${ own.attr } ${ own.words.centre }` };
	}
	const sides = centred.length ? [ 'margin-left', 'margin-right' ].map( ( prop ) => ( { prop, res: reresolve( { rec, node, target, slot: '', prop, draft: Object.fromEntries( centred.map( ( w ) => [ w, 'auto' ] ) ), ctx, resolver } ) } ) ) : [];
	return { centred, sides, lost: sides.find( ( s ) => ! held( s.res ) ), by: 'automatic side margins' };
}

// True where the box reaches both edges of its parent's content box at width `w`, inside the parent's border and padding: it has no
// room beside it, so where it sits cannot be read there.
function fillsParent( { reads, target, parent, w } ) {
	const r = rectAt( reads, target, w );
	const p = rectAt( reads, parent, w );
	const inset = ( side ) => [ `border-${ side }-width`, `padding-${ side }` ].reduce( ( sum, prop ) => sum + ( parseFloat( reads.widths?.[ w ]?.[ parent.id ]?.styles?.[ prop ] ) || 0 ), 0 );
	return !! r && !! p && r.x - ( p.x + inset( 'left' ) ) <= CENTRE_TOLERANCE && p.x + p.w - inset( 'right' ) - ( r.x + r.w ) <= CENTRE_TOLERANCE;
}

// The block's position setting written to centre the box at `centred` and leave it at the start edge at the other `widths` (those
// drawn inline-level with room beside the box): a tier takes a value only where it differs from the wider one's (the widest starts at the block's own left).
function positionWrite( { own, rec, widths, centred } ) {
	const value = {};
	let shown = 'left';
	for ( const w of [ ...widths ].sort( ( a, b ) => b - a ) ) {
		const place = centred.includes( w ) ? 'centre' : 'left';
		if ( place !== shown ) {
			value[ TIER_OF[ w ] ] = own.words[ place ];
			shown = place;
		}
	}
	const perDevice = [].concat( blockSchema( rec.name )?.[ own.attr ]?.type || [] ).includes( 'object' );
	return { status: 'written', writes: [ { attr: own.attr, value: perDevice ? value : Object.values( value )[ 0 ], merge: 'replace' } ], included: Object.fromEntries( centred.map( ( w ) => [ w, true ] ) ) };
}

// Returns { answered: widths } (written, or already how the block paints), { raise: reason } or null (not this rule's row).
// ctx: { reads, db, calFor, snapshot }; hit: lib/fill-regap.mjs::rowTarget's { rec, target }.
export function inlineBox( { row, hit, nodes, flat, ctx, out, resolver } ) {
	const { rec, target } = hit;
	const { reads } = ctx;
	if ( ! rec || ! target || '' !== ( row.slot ?? '' ) || row.state ) {
		return null;
	}
	const given = rowValues( row, reads, target );
	const keyword = declaredInlineBox( { reads, target, widths: WIDTHS } );
	const widths = WIDTHS.filter( ( w ) => ( INLINE_LEVEL.test( String( given[ w ] ?? '' ).trim() ) || keyword[ w ] ) && rectAt( reads, target, w ) );
	if ( ! widths.length ) {
		return null;
	}
	const cal = ctx.calFor( rec.name, rec );
	const paint = defaultPaint( cal, '', 'display' );
	const blockLevel = widths.filter( ( w ) => BLOCK_LEVEL.test( String( paint[ w ] ?? '' ).trim() ) );
	if ( blockLevel.length !== widths.length ) {
		return { raise: `inline-box: the block's own display is ${ widths.map( ( w ) => paint[ w ] ?? 'unknown' ).join( ' / ' ) }, so whether it shrinks to its content as the draft's box does is not proven` };
	}
	const declared = widths.filter( ( w ) => ! NO_WIDTH.has( String( reads.declared?.[ w ]?.[ target.id ]?.width ?? '' ).trim() ) );
	if ( declared.length ) {
		return { raise: `inline-box: the draft declares a width (${ declared.map( ( w ) => reads.declared[ w ][ target.id ].width ).join( ' / ' ) }) on its inline box, which the width settings carry` };
	}
	const node = flat[ rec.index ];
	const ask = ( prop, widthsFor, value, siblings = {} ) => reresolve( { rec, node, target, slot: '', prop, draft: Object.fromEntries( widthsFor.map( ( w ) => [ w, value ] ) ), ctx, siblings, resolver } );
	const { centred, sides, lost, by: centredBy } = centreSides( { nodes, rec, node, target, widths, ctx, resolver } );
	if ( lost ) {
		return { raise: `inline-box: the draft centres its box at ${ centred.join( ', ' ) } and ${ rec.name } holds no ${ lost.prop } auto (${ lost.res.gap ?? 'gap' }: ${ lost.res.detail ?? '' }), so the shrunk box would sit at the left edge; a framework setting is needed` };
	}
	const words = [ ...new Set( widths.map( ( w ) => keyword[ w ] ).filter( Boolean ) ) ];
	const sized = 1 === words.length && widths.every( ( w ) => keyword[ w ] ) ? words[ 0 ] : 'fit-content';
	let size = ask( 'width', widths, sized );
	let by = `width ${ sized }`;
	if ( ! held( size ) ) {
		const fit = contentSizing( { db: ctx.db, block: rec.name, held: node.attributes?.[ SIZING ], widths, drawn: WIDTHS.filter( ( w ) => rectAt( reads, target, w ) ) } );
		if ( fit.raise ) {
			return { raise: `inline-box: ${ rec.name } has no width setting that prints fit-content (${ size.gap ?? 'gap' }: ${ size.detail ?? '' }) and ${ fit.raise }, so the box keeps the block's full width` };
		}
		size = { status: 'written', writes: [ { attr: SIZING, value: fit.value } ], included: Object.fromEntries( widths.map( ( w ) => [ w, row.value ] ) ) };
		by = `${ SIZING } ${ JSON.stringify( fit.value ) } (width ${ sized })`;
	}
	[ { prop: 'width', res: size }, ...sides ].forEach( ( { prop, res } ) => 'written' === res.status && commit( out, { rec, node, row, prop, res, how: 'dimension', note: `the draft's ${ Object.keys( keyword ).length ? 'inline-level' : row.value } box shrinks to its content` } ) );
	out.notes.push( `${ row.node } ${ rec.name } display ${ row.value }${ Object.keys( keyword ).length ? ` (declared inline-level, width ${ sized })` : '' }: ${ by }${ centred.length ? ` and ${ centredBy } at ${ centred.join( ', ' ) } (the draft centres the box in its parent)` : '' }` );
	// An `inline-flex` or `inline-grid` box is two looks: shrunk to its content, and its children laid out in a row or a grid. The
	// second is the block's layout setting, asked as the block-level display of the same name with the axis the draft lays its children
	// on (a block can offer both a row and a column that are flex); a block that holds none keeps its own layout.
	const inner = Object.fromEntries( widths.map( ( w ) => [ w, /^inline-(flex|grid)$/.exec( String( given[ w ] ?? '' ).trim() )?.[ 1 ] ] ).filter( ( [ , v ] ) => v ) );
	const [ lays, mixed ] = [ ...new Set( Object.values( inner ) ) ];
	if ( lays && ! mixed ) {
		const axis = 'flex' === lays ? 'flex-direction' : 'grid-template-columns';
		const drawn = ( w ) => reads.declared?.[ w ]?.[ target.id ]?.[ axis ] ?? reads.widths?.[ w ]?.[ target.id ]?.styles?.[ axis ] ?? ( 'flex' === lays ? 'row' : 'none' );
		const at = Object.keys( inner ).map( Number );
		const layout = ask( 'display', at, lays, { [ axis ]: Object.fromEntries( at.map( ( w ) => [ w, drawn( w ) ] ) ) } );
		'written' === layout.status && commit( out, { rec, node, row, prop: 'display', res: layout, how: 'dimension', note: `the draft's ${ row.value } box lays its children out as ${ lays }` } );
	}
	return { answered: widths };
}
