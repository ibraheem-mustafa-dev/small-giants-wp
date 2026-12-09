// The header menu's mega panel placement (Spec 48 FR-48-8; sgs/nav-bar-menu `megaAlign`, Spec 36 FR-36-4) from the draft. A
// draft mega panel positioned at zero on both inline sides (`position: absolute; left: 0; right: 0`, or `inset: 0`) spans its
// containing block: the viewport when the panel is fixed, else the nearest ancestor the fact record gives a position. Where that
// block is an element of the surface Fill is reading, and its read width equals the viewport's at every width it was read, the
// panel is as wide as the page, which is the menu's `full-width` placement. Without it the menu centres a panel capped at
// 1120px, whatever width the panel block itself holds.
//
// The panels are the fact record's `menu` surfaces whose parent surface is rooted on an element this Fill reads (the header's
// own panels). A panel that does not span, or a containing block narrower than the viewport at any read width, writes nothing,
// and so does a menu whose placement a pass already set.
import { setAttr } from './tree.mjs';
import { templateKeyOf } from './fact-key.mjs';

export const MEGA_ALIGN = 'megaAlign';
const ZERO = /^0(?:px|%|rem|em)?$/;
const POSITIONED = /^(?:relative|absolute|fixed|sticky)$/;

const staticOf = ( el ) => Object.fromEntries( el?.template?.style?.static || [] );

// What a draft panel spans: 'viewport', the template key of its containing block, or null when it does not span one.
export function spannedBy( facts, key ) {
	const el = facts?.elements?.[ key ];
	const css = staticOf( el );
	const position = String( css.position ?? '' ).trim();
	const sides = ( ZERO.test( String( css.left ?? '' ).trim() ) && ZERO.test( String( css.right ?? '' ).trim() ) ) || ZERO.test( String( css.inset ?? '' ).trim() );
	if ( ! sides || ! /^(?:absolute|fixed)$/.test( position ) ) {
		return null;
	}
	if ( 'fixed' === position ) {
		return 'viewport';
	}
	return ( el.template.parentChain || [] ).find( ( k ) => POSITIONED.test( String( staticOf( facts.elements[ k ] ).position ?? '' ).trim() ) ) ?? 'viewport';
}

// nodes: Fill's records ({ index, name, targets }); flat: the tree's nodes by index; refOf( node ): its ref; reads: Fill's draft
// reads ({ widths: { w: { targetId: snapshot } } }); facts: the fact record; rootComponent: the entry draft's component;
// declares( block, attr ): whether the block has that setting. Returns { writes, notes }.
export function megaAlignWrites( { nodes, flat, refOf, reads, facts, rootComponent = null, declares } ) {
	const out = { writes: [], notes: [] };
	const menus = nodes.filter( ( r ) => declares( r.name, MEGA_ALIGN ) && undefined === flat[ r.index ].attributes?.[ MEGA_ALIGN ] );
	if ( ! menus.length || ! facts?.surfaces ) {
		return out;
	}
	const read = new Map( nodes.flatMap( ( n ) => n.targets.filter( ( t ) => t.finder?.tpl ).map( ( t ) => [ templateKeyOf( t.finder.tpl, rootComponent ), t ] ) ) );
	const surfaces = facts.surfaces;
	const panels = Object.values( surfaces ).filter( ( s ) => 'menu' === s.kind && s.roots?.length && ( surfaces[ s.parent ]?.roots || [] ).some( ( k ) => read.has( k ) ) );
	if ( ! panels.length ) {
		return out;
	}
	const widths = Object.keys( reads?.widths || {} ).map( Number );
	const verdicts = panels.map( ( p ) => {
		const by = spannedBy( facts, p.roots[ 0 ] );
		if ( ! by ) {
			return { panel: p, full: false, why: `${ p.name } (${ p.roots[ 0 ] }) is not positioned at zero on both sides` };
		}
		if ( 'viewport' === by ) {
			return { panel: p, full: true, why: `${ p.name } spans the viewport` };
		}
		const target = read.get( by );
		const seen = widths.map( ( w ) => [ w, reads.widths[ w ]?.[ target?.id ] ] ).filter( ( [ , s ] ) => s && ! s.missing && s.rect );
		const narrow = seen.filter( ( [ w, s ] ) => Math.abs( s.rect.w - w ) > 1 );
		return target && seen.length && ! narrow.length
			? { panel: p, full: true, why: `${ p.name } spans ${ by }, as wide as the viewport at ${ seen.map( ( [ w ] ) => w ).join( ', ' ) }` }
			: { panel: p, full: false, why: `${ p.name } spans ${ by }, ${ target ? `narrower than the viewport at ${ narrow.map( ( [ w, s ] ) => `${ w } (${ Math.round( s.rect.w ) }px)` ).join( ', ' ) || 'no read width' }` : 'which this surface does not read' }` };
	} );
	if ( ! verdicts.every( ( v ) => v.full ) ) {
		out.notes.push( `${ MEGA_ALIGN}: not every draft mega panel is as wide as the page (${ verdicts.filter( ( v ) => ! v.full ).map( ( v ) => v.why ).join( '; ' ) }), so the menu keeps its own placement` );
		return out;
	}
	for ( const rec of menus ) {
		const node = flat[ rec.index ];
		const { before, after } = setAttr( node, { attr: MEGA_ALIGN, value: { desktop: 'full-width' }, merge: 'replace' } );
		out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: 'width', attr: MEGA_ALIGN, before, after, widths: [], how: 'mega-align', note: verdicts.map( ( v ) => v.why ).join( '; ' ) } );
	}
	return out;
}
