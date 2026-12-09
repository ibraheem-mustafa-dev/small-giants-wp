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
import { TIER_OF, rowTarget, rowValues, commit } from './fill-regap.mjs';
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
	const included = Object.fromEntries( grown.map( ( w ) => [ w, given[ w ] ] ) );
	commit( out, { rec, node, row, prop: 'flex-grow', res: { writes: [ { attr: SIZING, value: modes } ], included }, how: 'dimension', note: `the draft keeps the flex item at its content size (flex-grow 0 at ${ grown.join( ', ' ) }) where ${ nodes[ rec.parent ].name } grows every child (flex-grow ${ grown.map( ( w ) => nodeItemPaint( nodes, calFor, rec, 'flex-grow', w ) ).join( ' / ' ) }), so the child sizing holds it at its content size` } );
	out.notes.push( `${ row.node } ${ rec.name } flex-grow: content-size child sizing at ${ grown.map( ( w ) => TIER_OF[ w ] ).join( ', ' ) }` );
	return { answered: grown };
}
