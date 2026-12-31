// Same look, different setting (FR-48-8 step 5, Bean 2026-10-19): a draft property no setting holds on its own element,
// painted the same by a setting for another property on the element itself or on its parent. The rows live in the
// framework DB (property_equivalents, seeded from plugins/sgs-blocks/scripts/data/property-equivalents.json); Fill tries
// them only after the direct and discovered matches fail, and only under each row's condition; a row whose condition
// this module does not know is skipped and named, never applied. The check confirms every write on the built page
// (FR-48-76): each carries how 'equivalent:<hop>'.
import { resolveProperty } from './fill-prop.mjs';
import { refOf } from './tree.mjs';
import { READ_WIDTHS } from './fill-read.mjs';
import { equivalentRows } from './db.mjs';
import { paintedProps } from './css-families.mjs';
import { contentExtent } from './fill-dimensions.mjs';
import { elementContext } from './fill-held.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

export { equivalentRows };

// The conditions fillEquivalent evaluates.
export const CONDITIONS = [ 'every-child-same', 'render-matches', 'sole-child' ];

// The paths a block's calibration shows a resting setting for `prop` painting.
const layoutSlots = ( cal, prop ) => Object.values( cal?.settings || {} ).filter( ( s ) => paintedProps( s ).includes( prop ) && ! s.state ).flatMap( ( s ) => s.slots || [ s.slot ] );

// every-child-same: every child of the parent was measured and asks the same value as the draft at each of its widths.
// styleOf( childIndex, width ): that child's root styles, or null when it has no reading there.
export function everyChildSame( kids, prop, draft, styleOf ) {
	return kids.length > 0 && Object.entries( draft ).every( ( [ w, v ] ) => kids.every( ( c ) => styleOf( c, Number( w ) )?.[ prop ] === v ) );
}

// sole-child: the block holds exactly one child, so its own setting aligns that child and nothing else: one child node, or
// no child node and a single entry in the block's `items` list (a trust bar's one badge), or entries that are the wordings of
// one label (`shown`, the skeleton's `draftItems.shown`: every entry has its widths and no two share one). A bar of several
// entries aligns by its own row, so one item's self-alignment says nothing about it.
const oneAtATime = ( count, shown ) => {
	const widths = Array.from( { length: count }, ( _, i ) => shown?.[ i + 1 ] );
	return widths.every( Array.isArray ) && new Set( widths.flat() ).size === widths.flat().length;
};
export const soleChild = ( childCount, attributes, shown ) => 1 === childCount || ( 0 === childCount && Array.isArray( attributes?.items ) && ( 1 === attributes.items.length || ( attributes.items.length > 1 && oneAtATime( attributes.items.length, shown ) ) ) );

// render-matches: the element renders at the declared length at every width and its content fits inside it, so a minimum
// of that length paints the same box. A fixed height renders at its length even when the content overflows it, where a
// minimum would grow the box to the content: so a content extent taller than the box refuses the match. rectOf( width ):
// the element's measured box, or null; contentOf( width ): the content's height in the box (lib/fill-dimensions.mjs::
// contentExtent), or null where the read does not say, which leaves the box's own height to decide.
export function rendersAt( draft, rectOf, contentOf = () => null ) {
	return Object.keys( draft ).length > 0 && Object.entries( draft ).every( ( [ w, v ] ) => {
		const r = rectOf( Number( w ) );
		const content = contentOf( Number( w ) );
		return /^-?[\d.]+px$/.test( String( v ) ) && !! r && Math.abs( r.h - parseFloat( v ) ) <= PX_TOL && ! ( Number.isFinite( content ) && content > r.h + PX_TOL );
	} );
}

// Tries each row for one gap. h: { baselineFn( st, rec, cal, prop ), apply( st, rec, ref, target, prop, res, slot ),
// resolve? } from lib/fill-resolve.mjs. Returns the resolver's result ('written' or 'equal') with the row's condition,
// { status: 'held' } when a sibling already wrote the parent's setting, { status: 'gap', gap: 'unknown-condition' } when
// only rows with a condition this module does not know matched, or null when no row applies.
export function fillEquivalent( st, rec, target, prop, draft, h ) {
	const resolve = h.resolve || resolveProperty;
	st.equivalentsDone ??= new Set();
	const unknown = [];
	for ( const row of equivalentRows( st.db, prop ) ) {
		const onParent = 'parent' === row.hop;
		// The parent lays out the child's root element; an inner element of the block is laid out by the block itself.
		if ( onParent && ( null === rec.parent || '' !== target.slot ) ) {
			continue;
		}
		const at = onParent ? st.nodes[ rec.parent ] : rec;
		const cal = st.calFor( at.name, at );
		if ( ! cal ) {
			continue;
		}
		const key = `${ at.index }|${ row.setting_property }`;
		if ( 'every-child-same' === row.condition ) {
			const styleOf = ( c, w ) => {
				const s = st.reads.widths[ w ]?.[ `${ c }:` ];
				return s && ! s.missing ? s.styles : null;
			};
			// The child's draft must cover every width a sibling was read at: the parent's setting paints them all.
			const readAt = READ_WIDTHS.filter( ( w ) => at.children.some( ( c ) => styleOf( c, w ) ) );
			if ( readAt.some( ( w ) => undefined === draft[ w ] ) || ! everyChildSame( at.children, prop, draft, styleOf ) ) {
				continue;
			}
			if ( st.equivalentsDone.has( key ) ) {
				return { status: 'held' };
			}
		} else if ( 'sole-child' === row.condition ) {
			if ( ! soleChild( at.children.length, st.flat[ at.index ]?.attributes, at.node?.draftItems?.shown ) ) {
				continue;
			}
		} else if ( 'render-matches' === row.condition ) {
			if ( ! rendersAt( draft, ( w ) => st.reads.widths[ w ]?.[ target.id ]?.rect, ( w ) => contentExtent( { nodes: st.nodes, reads: st.reads }, rec, target, 'h', w ) ) ) {
				continue;
			}
		} else {
			unknown.push( `${ row.draft_property } to ${ row.setting_property } (${ row.condition })` );
			continue;
		}
		// The parent's setting paints the element that lays out its children (sgs/container's alignItems: its inner).
		const slots = onParent ? [ ...new Set( [ ...layoutSlots( cal, row.setting_property ), '' ] ) ] : [ target.slot ];
		// Compared in the context of the element the setting paints: the element itself, or the parent's root.
		const ctxTarget = onParent ? at.targets?.find( ( t ) => '' === t.slot ) : target;
		const contextAt = ( w ) => ( ctxTarget ? elementContext( st, at, ctxTarget, w ) : {} );
		const res = resolve( { node: st.flat[ at.index ], block: at.name, prop: row.setting_property, draft, baseline: h.baselineFn( st, at, cal, row.setting_property ), slots, calibration: cal, db: st.db, snapshot: st.snapshot, log: st.snaps, fontPx: {}, siblings: {}, contextAt } );
		if ( 'gap' === res.status ) {
			continue;
		}
		// The parent's own draft already set this setting: its own value stands, and the child's row stays unmapped.
		if ( onParent && 'written' === res.status && res.writes.some( ( w ) => st.out.writes.some( ( x ) => x.index === at.index && x.attr === w.attr ) ) ) {
			continue;
		}
		st.equivalentsDone.add( key );
		if ( 'written' === res.status ) {
			const before = st.out.writes.length;
			h.apply( st, at, refOf( st.flat[ at.index ] ), { slot: res.slot }, prop, { ...res, how: `equivalent:${ row.hop }` }, res.slot );
			// Confirmed on the element that asked for the property (lib/fill-confirm.mjs::confirmRecords).
			st.out.writes.slice( before ).forEach( ( w ) => Object.assign( w, { from: { index: rec.index, node: refOf( st.flat[ rec.index ] ), slot: target.slot } } ) );
		}
		return { ...res, condition: row.condition };
	}
	return unknown.length ? { status: 'gap', gap: 'unknown-condition', detail: `property_equivalents row ${ unknown.join( ', ' ) } names a condition Fill does not evaluate; not applied` } : null;
}
