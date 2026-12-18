// What a block paints on every block placed inside it as a flex item (Spec 48 FR-48-8, the block's own look judged where it
// stands). A row block's stylesheet can size each child (`sgs/site-footer-row` gives every child `flex: 1 1 min(100%, 16rem)`),
// so a child the draft keeps at its content size (flex-grow 0, nothing declared) grows in the clone, though the child block
// alone paints flex-grow 0. The parent's site look renders a child block in its content (the setting record fixture's inner
// block, its root marked by WordPress's `wp-block-<namespace>-<name>` class): where that child's flex-item value differs from
// the same block's root painted alone, the parent paints it, on any block placed there.
//
// Fill uses it three ways: an undeclared initial flex-item value is judged against it, not the child's own look
// (lib/fill-resolve-element.mjs::fillElement); it is the baseline a root's flex-item value is compared with
// (lib/fill-resolve-state.mjs::baselineSourceFn, source `parent-item`); and a draft that keeps an item from growing where the
// parent grows it is written as the child sizing setting's content size (`itemGrowth`, from lib/fill-dimensions.mjs).
import { propertiesApplyingTo } from './css-families.mjs';
import { sameCanonical } from './css-equivalence/values.mjs';
import { defaultPaint } from './fill-prop.mjs';
import { WIDTHS, TIER_OF, rowTarget, rowValues, commit } from './fill-regap.mjs';
import { attrRow } from './db.mjs';

// The longhands that apply to a flex item only (mdn-data's `flexItemsAndInFlowPseudos`): flex-grow, flex-shrink, flex-basis.
export const ITEM_PROPS = propertiesApplyingTo( [ 'flexItemsAndInFlowPseudos' ] ).filter( ( p ) => 'flex' !== p );

const BLOCK_CLASS = /^wp-block-([a-z0-9]+)-([a-z0-9-]+)$/;
const SIZING = 'sgsChildSizing';
// The child sizing value that sizes the item to its content and lets it shrink (includes/child-sizing.php::
// child_sizing_flex_declarations: `flex: 0 1 auto; width: fit-content`), the draft's unstated flex-grow 0 and flex-shrink 1.
export const CONTENT_SIZE = 'fit';

// The child blocks a parent's look renders: [ { path, block } ], the outermost element carrying a block's root class other
// than the parent's own (a child block's own parts are inside it and skipped).
export function childBlocks( parentCal, parentBlock ) {
	const classes = parentCal?.pathClasses || {};
	const own = `wp-block-${ String( parentBlock ).replace( '/', '-' ) }`;
	const found = Object.keys( parentCal?.elements || {} ).filter( ( p ) => '' !== p && ! p.includes( '::' ) ).flatMap( ( path ) => {
		const m = ( classes[ path ] || [] ).filter( ( c ) => c !== own ).map( ( c ) => BLOCK_CLASS.exec( c ) ).find( Boolean );
		return m ? [ { path, block: `${ m[ 1 ] }/${ m[ 2 ] }` } ] : [];
	} );
	return found.filter( ( f ) => ! found.some( ( o ) => o !== f && f.path.startsWith( `${ o.path } > ` ) ) );
}

// The value the parent block paints for a flex-item property on a child block's root at a width, or undefined where it
// paints none, the evidence is missing, or its child blocks disagree. calFor( block ): a block's look.
export function parentItemPaint( calFor, parentBlock, prop, w ) {
	if ( ! ITEM_PROPS.includes( prop ) || ! parentBlock ) {
		return undefined;
	}
	const parentCal = calFor( parentBlock );
	const painted = childBlocks( parentCal, parentBlock ).map( ( { path, block } ) => {
		const inside = parentCal.elements[ path ]?.[ String( 1920 === w ? 1440 : w ) ]?.[ prop ];
		const alone = defaultPaint( calFor( block ), '', w, prop );
		return undefined === inside || undefined === alone ? null : ( sameCanonical( prop, inside, alone ) ? undefined : inside );
	} );
	if ( ! painted.length || painted.includes( null ) ) {
		return undefined;
	}
	const values = painted.filter( ( v ) => undefined !== v );
	return values.length === painted.length && values.every( ( v ) => sameCanonical( prop, v, values[ 0 ] ) ) ? values[ 0 ] : undefined;
}

// parentItemPaint for a skeleton node's root (its parent node's block), or undefined for a root node.
export const nodeItemPaint = ( nodes, calFor, rec, prop, w ) => ( null === rec?.parent || undefined === rec?.parent || ! calFor ? undefined : parentItemPaint( ( b ) => calFor( b ), nodes?.[ rec.parent ]?.name, prop, w ) );

// The widths below a written tier that would take `value` from it: a tier left blank takes the tier above
// (includes/helpers-responsive.php::sgs_resolve_tier, desktop then tablet then mobile), so a lower width that holds nothing
// of its own inherits the written value. modes: { desktop, tablet, mobile }.
export function inheritsBelow( modes, value ) {
	let above;
	return [ 1440, 768, 375 ].filter( ( w ) => {
		const mine = modes[ TIER_OF[ w ] ];
		if ( ! [ undefined, '', null, 'inherit' ].includes( mine ) ) {
			above = mine;
			return false;
		}
		return value === above;
	} );
}

// A flex item the draft keeps from growing (flex-grow 0 on the block's root, a no-setting row) where the parent block grows
// every child: the child sizing setting sizes it to its content at those widths (CONTENT_SIZE). A width where the draft also
// keeps it from shrinking (flex-shrink 0) is left to the fixed sizing rule (lib/fill-dimensions.mjs::fixedSizing), whose
// `flex: 0 0 auto` stops the growth too. Returns { answered }, { raise }, or null (not this rule's row).
export function itemGrowth( { row, nodes, flat, refOf, reads, db, calFor, out } ) {
	const hit = rowTarget( { nodes, flat, refOf }, row );
	if ( ! hit || '' !== hit.target.slot ) {
		return null;
	}
	const { rec, target } = hit;
	const node = flat[ rec.index ];
	const given = rowValues( row, reads, target );
	const shrinkAt = ( w ) => reads.widths?.[ w ]?.[ target.id ]?.styles?.[ 'flex-shrink' ];
	// The content size is a width: only a flex row's growth is a width (in a column it is the item's height, and the content
	// size would narrow an item the column stretches). The row is the parent node's layout element as the draft read it.
	const up = ( nodes[ rec.parent ]?.targets || [] ).find( ( t ) => '' === t.slot );
	const inRow = ( w ) => {
		const s = up ? reads.widths?.[ w ]?.[ up.id ] : null;
		return !! s && ! s.missing && /(^|-)flex$/.test( s.layoutDisplay || s.styles?.display || '' ) && /^row/.test( s.styles?.[ 'flex-direction' ] ?? 'row' );
	};
	const kept = Object.keys( given ).map( Number ).filter( ( w ) => TIER_OF[ w ] && 0 === parseFloat( given[ w ] ) && 0 !== parseFloat( shrinkAt( w ) ?? '1' ) && inRow( w ) );
	const grown = kept.filter( ( w ) => parseFloat( nodeItemPaint( nodes, calFor, rec, 'flex-grow', w ) ) > 0 );
	if ( ! grown.length ) {
		return null;
	}
	const sizing = attrRow( db, rec.name, SIZING );
	if ( ! sizing || ! String( sizing.enum_values ?? '' ).includes( `"${ CONTENT_SIZE }"` ) ) {
		return { raise: `${ rec.name } has no content-size child sizing (${ SIZING } '${ CONTENT_SIZE }') to keep it from growing in ${ nodes[ rec.parent ].name }; a framework setting is needed` };
	}
	const held = node.attributes?.[ SIZING ] && 'object' === typeof node.attributes[ SIZING ] ? node.attributes[ SIZING ] : {};
	const clash = grown.filter( ( w ) => ! [ undefined, '', null, CONTENT_SIZE ].includes( held[ TIER_OF[ w ] ] ) );
	if ( clash.length ) {
		return { raise: `${ SIZING } already holds ${ JSON.stringify( held ) }, so the content size at ${ clash.join( ', ' ) } is not written over it` };
	}
	const modes = { ...held, ...Object.fromEntries( grown.map( ( w ) => [ TIER_OF[ w ], CONTENT_SIZE ] ) ) };
	// A lower width that inherits the content size must be one the draft also keeps at its content size in a row: in a column
	// the content size stops the item stretching across it, and where the draft grows the item it would not.
	const leaks = inheritsBelow( modes, CONTENT_SIZE ).filter( ( w ) => ! ( inRow( w ) && 0 === parseFloat( given[ w ] ) ) );
	if ( leaks.length ) {
		return { raise: `the content size written at ${ grown.join( ', ' ) } would reach ${ leaks.join( ', ' ) } (a blank tier takes the tier above), where the draft does not keep the item at its content size in a row; ${ SIZING } has no value that leaves the item as its parent sizes it` };
	}
	const included = Object.fromEntries( grown.map( ( w ) => [ w, given[ w ] ] ) );
	commit( out, { rec, node, row, prop: 'flex-grow', res: { writes: [ { attr: SIZING, value: modes } ], included }, how: 'dimension', note: `the draft keeps the flex item at its content size (flex-grow 0 at ${ grown.join( ', ' ) }) where ${ nodes[ rec.parent ].name } grows every child (flex-grow ${ grown.map( ( w ) => nodeItemPaint( nodes, calFor, rec, 'flex-grow', w ) ).join( ' / ' ) }), so the child sizing holds it at its content size` } );
	out.notes.push( `${ row.node } ${ rec.name } flex-grow: content-size child sizing at ${ grown.map( ( w ) => TIER_OF[ w ] ).join( ', ' ) }` );
	return { answered: grown };
}

// The child sizing value that takes the space left over in a flex row (includes/child-sizing.php::
// child_sizing_flex_declarations: `flex: 1 1 0%; min-width: 0`).
export const FILL_SIZE = 'fill';

// The look's measured paint of the element holding each child block of the parent, at a width (one per child block), or null where
// the parent's look holds no child block.
function childHolders( calFor, parentNode, w ) {
	const cal = parentNode ? calFor( parentNode.name ) : null;
	const kids = cal ? childBlocks( cal, parentNode.name ) : [];
	if ( ! kids.length ) {
		return null;
	}
	const at = String( 1920 === w ? 1440 : w );
	return kids.map( ( { path } ) => cal.elements[ path.split( ' > ' ).slice( 0, -1 ).join( ' > ' ) ]?.[ at ] );
}

// Whether the parent node writes a flex direction at a width other than the one named by `want` (a regex on the value).
function writesOther( parentNode, w, want ) {
	const own = parentNode.attributes?.flexDirection;
	const written = own && 'object' === typeof own ? ( own[ TIER_OF[ w ] ] ?? own.desktop ) : own;
	return ! ( undefined === written || '' === written || want.test( String( written ) ) );
}

// Whether the parent block lays a child block out in a flex row at a width, from its own look: the element holding the
// look's child blocks is a flex box whose direction is a row, and the parent node writes no other direction. null where
// the look holds no child block or the child blocks' holders disagree.
export function parentRowsChildren( calFor, parentNode, w ) {
	const holders = childHolders( calFor, parentNode, w );
	if ( ! holders ) {
		return null;
	}
	const rows = [ ...new Set( holders.map( ( s ) => ( s ? /(^|-)flex$/.test( s.display || '' ) && /^row/.test( s[ 'flex-direction' ] ?? 'row' ) : null ) ) ) ];
	if ( 1 !== rows.length || null === rows[ 0 ] ) {
		return null;
	}
	return rows[ 0 ] && ! writesOther( parentNode, w, /^row/ );
}

// Whether the clone's parent block lays a child block out in a flex column at a width: the parent node's own layout setting
// says so (the block's `stack`, or `flex` with a column direction), or, with no layout written, its look's holder of the
// child blocks is a flex box whose direction is a column and the node writes no other direction. null where nothing says.
export function parentStacksChildren( calFor, parentNode, w ) {
	const own = parentNode?.attributes?.layout;
	const layout = own && 'object' === typeof own ? ( own[ TIER_OF[ w ] ] ?? own.desktop ) : own;
	if ( layout ) {
		const dir = parentNode.attributes?.flexDirection;
		const written = dir && 'object' === typeof dir ? ( dir[ TIER_OF[ w ] ] ?? dir.desktop ) : dir;
		return 'stack' === layout || ( 'flex' === layout && /^column/.test( String( written ?? '' ) ) );
	}
	const holders = childHolders( calFor, parentNode, w );
	if ( ! holders ) {
		return null;
	}
	const cols = [ ...new Set( holders.map( ( s ) => ( s ? /(^|-)flex$/.test( s.display || '' ) && /^column/.test( s[ 'flex-direction' ] ?? '' ) : null ) ) ) ];
	return 1 !== cols.length || null === cols[ 0 ] ? null : cols[ 0 ] && ! writesOther( parentNode, w, /^column/ );
}

// Whether the clone's parent block lays a child block out in block flow at a width: the parent node writes no layout of its own and
// the element holding its child blocks paints `display: block` or `flow-root` (a plain container's inner holder; with no child block
// in its look, its own root), so a child that does not shrink fills the parent's line. null where nothing says (no look, no paint
// of the holder, or the parent writes a layout).
export function parentFlowsChildren( calFor, parentNode, w ) {
	const cal = parentNode ? calFor( parentNode.name ) : null;
	const layout = parentNode?.attributes?.layout;
	const written = layout && 'object' === typeof layout ? ( layout[ TIER_OF[ w ] ] ?? layout.desktop ) : layout;
	if ( ! cal || written ) {
		return null;
	}
	const holders = childHolders( calFor, parentNode, w );
	const displays = holders ? holders.map( ( h ) => h?.display ) : [ defaultPaint( cal, '', w, 'display' ) ];
	return displays.some( ( d ) => undefined === d ) ? null : displays.every( ( d ) => /^(?:block|flow-root)$/.test( String( d ).trim() ) );
}

// A block root the draft declares `width: 100%` (it spans its parent's content box) where the clone's parent block lays its
// children out in a flex row: a flex item sizes to its content there, so the bar shrinks and centres. The child sizing
// setting fills the row at those widths (FILL_SIZE). A width row Fill refused as the box's used size (`used-value`), on the
// root, in no state. Returns { answered }, { raise }, or null (not this rule's row).
export function fullWidthItem( { row, nodes, flat, refOf, reads, db, calFor, out } ) {
	const hit = rowTarget( { nodes, flat, refOf }, row );
	if ( ! hit || '' !== hit.target.slot || null === hit.rec.parent || undefined === hit.rec.parent ) {
		return null;
	}
	const { rec, target } = hit;
	const node = flat[ rec.index ];
	const parent = flat[ nodes[ rec.parent ]?.index ];
	const full = WIDTHS.filter( ( w ) => '100%' === String( reads.declared?.[ w ]?.[ target.id ]?.width ?? '' ).trim() && parentRowsChildren( calFor, parent && { name: nodes[ rec.parent ].name, attributes: parent.attributes }, w ) );
	if ( ! full.length ) {
		return null;
	}
	const sizing = attrRow( db, rec.name, SIZING );
	if ( ! sizing || ! String( sizing.enum_values ?? '' ).includes( `"${ FILL_SIZE }"` ) ) {
		return { raise: `${ rec.name } has no filling child sizing (${ SIZING } '${ FILL_SIZE }') to span the row of ${ nodes[ rec.parent ].name }; a framework setting is needed` };
	}
	const held = node.attributes?.[ SIZING ] && 'object' === typeof node.attributes[ SIZING ] ? node.attributes[ SIZING ] : {};
	const clash = full.filter( ( w ) => ! [ undefined, '', null, FILL_SIZE ].includes( held[ TIER_OF[ w ] ] ) );
	if ( clash.length ) {
		return { raise: `${ SIZING } already holds ${ JSON.stringify( held ) }, so the full width at ${ clash.join( ', ' ) } is not written over it` };
	}
	// A lower width the draft does not declare 100% would inherit the fill (a blank tier takes the tier above). Where the parent
	// rows its children there, the draft's item sizes to its content (no width, auto, max-content or fit-content), which the
	// content size holds; outside a row the fill has no row to fill, so it is left to inherit.
	const fills = { ...held, ...Object.fromEntries( full.map( ( w ) => [ TIER_OF[ w ], FILL_SIZE ] ) ) };
	const rowed = inheritsBelow( fills, FILL_SIZE ).filter( ( w ) => parentRowsChildren( calFor, parent && { name: nodes[ rec.parent ].name, attributes: parent.attributes }, w ) );
	const sized = rowed.filter( ( w ) => ! /^(?:|auto|max-content|fit-content)$/.test( String( reads.declared?.[ w ]?.[ target.id ]?.width ?? '' ).trim() ) );
	if ( sized.length ) {
		return { raise: `the fill written at ${ full.join( ', ' ) } would reach ${ sized.join( ', ' ) } (a blank tier takes the tier above), where the draft declares width ${ sized.map( ( w ) => reads.declared[ w ][ target.id ].width ).join( ' / ' ) } in a row; ${ SIZING } holds no such width` };
	}
	const filled = { ...fills, ...Object.fromEntries( rowed.map( ( w ) => [ TIER_OF[ w ], CONTENT_SIZE ] ) ) };
	commit( out, { rec, node, row, prop: 'width', res: { writes: [ { attr: SIZING, value: filled } ], included: Object.fromEntries( full.map( ( w ) => [ w, '100%' ] ) ) }, how: 'dimension', note: `the draft declares width 100% at ${ full.join( ', ' ) } and ${ nodes[ rec.parent ].name } lays its children out in a flex row, where an item sizes to its content, so the child sizing fills the row` } );
	out.notes.push( `${ row.node } ${ rec.name } width: filling child sizing at ${ full.map( ( w ) => TIER_OF[ w ] ).join( ', ' ) }${ rowed.length ? `, content size at ${ rowed.map( ( w ) => TIER_OF[ w ] ).join( ', ' ) }` : '' }` );
	return { answered: full };
}
