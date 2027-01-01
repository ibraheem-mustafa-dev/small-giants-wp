// Fill's writer of the buy box's two-column layout (F-50, FR-48-60): a placed `sgs/buybox` read at the draft's grid holding the
// gallery and the information column (lib/template-piece-buybox.mjs::takeColumn makes the grid its draftRef) gets
// `galleryColumnRatio` and `galleryColumnGap` from the draft's boxes (lib/template-piece-buybox.mjs::columnLayout). Both paint
// CSS properties, so the skeleton never carries them (the skeleton lint, R-47-10).
// The two settings hold the layout as the block draws it: a share of the grid against the column's 1fr, and a gap per device
// (the space between the columns where they sit side by side, and between the stacked columns below that). The look pass reads the grid's own computed values at one width (a row gap of the
// stacked columns, pixel columns), so this writer owns the two settings: it runs before the width ladder, replaces a value the
// look pass put on them, and settles the grid's column and column-gap rows it holds, so the ladder never turns them into pixel
// Custom CSS. A value any other writer put there (the skeleton, a content decision) is a conflict row, never overwritten; a
// setting the block's schema lacks or a grid the reader refuses is a row or a note, never written silently.
// Two more settings, each written only where the two above would not draw the draft: `galleryColumnRatioTier` where the one ratio
// draws the tablet gallery more than RATIO_PX off (tabletRatio), and `configBeforeGap` where the blocks above the price sit in a
// wrapper of their own inside the column, spaced otherwise than the column's own children (beforeGap).
// The ratio holds a share of the grid and no floor: where the draft states a column list with one (`minmax(380px,.85fr)`), the
// list itself is written as the block's Custom CSS for the widths where the columns sit side by side, and no ratio beside it
// (flooredList).
import { judgedWidth } from './per-width.mjs';
import { columnLayout } from './template-piece-buybox.mjs';
import { inventoryIndex, refKey } from './template-piece-draft.mjs';
import { answer } from './fill-regap.mjs';
import { setAttr } from './tree.mjs';
import { mediaRule, scopedCssPuts } from './fill-width-gate.mjs';

const BLOCK = 'sgs/buybox';
const ATTRS = [ 'galleryColumnRatio', 'galleryColumnGap' ];
// The grid's rows the two settings hold once written: the columns (the ratio, stacked below stackBelow) and the gap between them.
const HELD = { 'grid-template-columns': 'galleryColumnRatio', 'column-gap': 'galleryColumnGap' };
// How far a width's gallery share may stray from the one ratio the setting holds and still be that ratio.
const RATIO_TOL = 0.05;
// How far the one ratio may draw the tablet gallery from the draft's width before tablets take their own.
const RATIO_PX = 2;
const json = ( v ) => JSON.stringify( v ?? null );
// A write the look pass made from a draft value (its prop a CSS property), not a decision of the skeleton or a content writer.
const lookWrite = ( w ) => !! w && ! String( w.prop ?? '' ).startsWith( '(' ) && 'buybox-columns' !== w.how;

// The least width the columns sit side by side at, by the block's `stackBelow` setting (render.php's own two breakpoints).
const SIDE_BY_SIDE_FROM = { mobile: 768, tablet: 1024 };
// The column list the draft states at desktop, where one of its tracks has a floor above nothing: { list, from } (the CSS and the
// width its rule starts at, 768 only where the tablet states the same list), else null.
function flooredList( reads, id, layout ) {
	const stated = ( w ) => String( reads?.declared?.[ w ]?.[ id ]?.[ 'grid-template-columns' ] ?? '' ).trim();
	const list = stated( 1440 );
	if ( ! /minmax\(\s*(?!0(?:px|%)?\s*,)\d*\.?\d+[a-z%]*\s*,/.test( list ) || ! /^[a-z0-9().,%\s-]+$/i.test( list ) ) {
		return null;
	}
	const start = SIDE_BY_SIDE_FROM[ layout.attrs.stackBelow ?? 'mobile' ] ?? 1024;
	return { list, from: 768 === start && stated( 768 ) !== list ? 1024 : start };
}

const px = ( e, prop ) => parseFloat( e?.resolved?.[ judgedWidth( e ) ]?.[ prop ] ) || 0;

// { tablet: ratio } where the columns sit side by side at 768 and the desktop ratio draws that gallery off the draft's, else null.
function tabletRatio( index, layout ) {
	const a = index.byKey.get( layout.side )?.box?.[ 768 ];
	const b = index.byKey.get( layout.column )?.box?.[ 768 ];
	const ratio = layout.attrs.galleryColumnRatio;
	if ( ! layout.sideBySide.includes( 768 ) || ! a || ! b || ! b.w ) {
		return null;
	}
	return Math.abs( ( ( a.w + b.w ) * ratio ) / ( 1 + ratio ) - a.w ) > RATIO_PX ? { tablet: Math.round( ( a.w / b.w ) * 100 ) / 100 } : null;
}

// The one space the draft leaves between stacked siblings at 1440, their own margins taken out; null where they are not stacked
// or no one space fits them all within a pixel.
function stackGap( index, keys, w = judgedWidth( index.byKey.get( keys[ 0 ] ) ) ) {
	const gaps = [];
	for ( let i = 1; i < keys.length; i++ ) {
		const [ prev, next ] = [ index.byKey.get( keys[ i - 1 ] ), index.byKey.get( keys[ i ] ) ];
		const [ A, B ] = [ prev?.box?.[ w ], next?.box?.[ w ] ];
		if ( ! A || ! B || B.y < A.y + A.h - 1 ) {
			return null;
		}
		gaps.push( Math.max( 0, B.y - ( A.y + A.h ) - px( prev, 'margin-bottom' ) - px( next, 'margin-top' ) ) );
	}
	return gaps.length && Math.max( ...gaps ) - Math.min( ...gaps ) <= 1 ? Math.round( gaps[ 0 ] ) : null;
}

// The space between the blocks above the price, where the draft holds them in one wrapper of their own inside the column and
// spaces them otherwise than the column's own children; else null (they keep the column's gap).
function beforeGap( index, node, column, keyOf ) {
	const keys = ( node.innerBlocks || [] ).slice( 0, Number( node.attributes?.extrasBeforeCount ) || 0 ).map( keyOf );
	const parents = new Set( keys.map( ( k ) => index.byKey.get( k )?.parentKey ) );
	const [ wrapper ] = parents;
	if ( keys.length < 2 || 1 !== parents.size || ! wrapper || wrapper === column || ! index.within( wrapper, column ) ) {
		return null;
	}
	const gap = stackGap( index, keys );
	const shown = index.children( column ).filter( ( k ) => index.byKey.get( k )?.visible?.[ judgedWidth( index.byKey.get( column ) ?? index.byKey.get( keys[ 0 ] ) ) ] );
	const own = stackGap( index, shown );
	return null === gap || ( null !== own && Math.abs( own - gap ) <= 1 ) ? null : `${ gap }px`;
}

// nodes: Fill's records ({ index, name, targets }); flat: the tree's nodes by index; refOf( node ): its ref; inventory: the
// surface's skeleton inventory; attrExists( block, attr ); writes: the writes Fill made so far; unmapped: the rows still open.
// Returns { writes, unmapped (conflict and missing-setting rows), notes, dropped (earlier writes this one replaces), remaining
// (the open rows it leaves), answered (the rows it holds, lib/fill-report.mjs::passSettled) }.
export function buyboxColumnWrites( { nodes, flat, refOf, inventory, attrExists, writes = [], unmapped = [], reads = null } ) {
	const out = { writes: [], unmapped: [], notes: [], dropped: [], remaining: [ ...unmapped ], answered: [] };
	const index = inventoryIndex( inventory );
	for ( const rec of nodes.filter( ( r ) => BLOCK === r.name ) ) {
		const grid = rec.targets?.find( ( t ) => '' === t.slot )?.finder?.tpl;
		const node = flat[ rec.index ];
		const ref = refOf( node );
		if ( ! grid || ! index.byKey.has( grid ) ) {
			out.notes.push( `${ ref }: ${ BLOCK } is read at no draft element the inventory holds, so its column ratio and gap are not written` );
			continue;
		}
		const layout = columnLayout( index, grid );
		if ( layout.why ) {
			out.notes.push( `${ ref }: ${ BLOCK }'s column ratio and gap are not written: ${ layout.why }` );
			continue;
		}
		const holds = {};
		const floored = flooredList( reads, rec.targets.find( ( t ) => '' === t.slot ).id, layout );
		const tablet = floored && floored.from < 1024 ? null : tabletRatio( index, layout );
		// An inner block is read at its record's element; a node with no record at its draftRef.
		const keyOf = ( child ) => nodes.find( ( r ) => r.index === flat.indexOf( child ) )?.targets?.find( ( t ) => '' === t.slot )?.finder?.tpl ?? refKey( child );
		const above = beforeGap( index, node, layout.column, keyOf );
		const extra = { ...( tablet ? { galleryColumnRatioTier: tablet } : {} ), ...( above ? { configBeforeGap: above } : {} ) };
		const values = { ...layout.attrs, ...extra };
		if ( floored ) {
			// The list in Custom CSS overrides the ratio, so a ratio a look read put on the block goes with its write.
			const looked = writes.filter( ( w ) => w.index === rec.index && 'galleryColumnRatio' === w.attr && lookWrite( w ) );
			if ( looked.length ) {
				out.dropped.push( ...looked );
				delete node.attributes.galleryColumnRatio;
			}
			const css = mediaRule( [ floored.from, Infinity ], `&.sgs-buybox { grid-template-columns: ${ floored.list }; }` );
			for ( const x of scopedCssPuts( node, { css, index: rec.index, why: 'buybox columns', label: 'Buy box columns: the stated list, whose floor the column ratio cannot hold' } ) ) {
				const { before, after } = setAttr( node, { attr: x.attr, value: x.value } );
				out.writes.push( { node: ref, index: rec.index, block: BLOCK, slot: '', prop: `(buybox columns css) ${ x.prop }`, covers: 'grid-template-columns', attr: x.attr, before, after, widths: [ 1440 ], how: 'buybox-columns' } );
			}
			holds.galleryColumnRatio = true;
		}
		for ( const attr of [ ...ATTRS, ...Object.keys( extra ) ].filter( ( a ) => ! floored || 'galleryColumnRatio' !== a ) ) {
			const value = values[ attr ];
			const row = { node: ref, block: BLOCK, slot: '', property: attr.startsWith( 'galleryColumnRatio' ) ? 'grid-template-columns' : 'gap', value: json( value ), state: null };
			if ( ! attrExists( BLOCK, attr ) ) {
				out.unmapped.push( { ...row, reason: `${ BLOCK } has no ${ attr } setting` } );
				continue;
			}
			const held = node.attributes?.[ attr ];
			const earlier = writes.filter( ( w ) => w.index === rec.index && w.attr === attr );
			const replaces = undefined !== held && json( held ) !== json( value ) && earlier.length > 0 && earlier.every( lookWrite );
			if ( undefined !== held && json( held ) !== json( value ) && ! replaces ) {
				out.unmapped.push( { ...row, reason: `conflict: ${ attr } already holds ${ json( held ) }; the draft's grid ${ grid } gives ${ json( value ) }` } );
				continue;
			}
			holds[ attr ] = true;
			if ( undefined !== held && ! replaces ) {
				continue;
			}
			if ( replaces ) {
				out.dropped.push( ...earlier );
				out.notes.push( `${ ref } ${ BLOCK }: ${ attr } ${ json( held ) } read from the grid's ${ [ ...new Set( earlier.map( ( w ) => w.prop ) ) ].join( ', ' ) } at one width is replaced by the draft's two columns (${ json( value ) })` );
			}
			const { before, after } = setAttr( node, { attr, value, merge: 'replace' } );
			out.writes.push( { node: ref, index: rec.index, block: BLOCK, slot: '', prop: row.property, attr, before, after, widths: [], how: 'buybox-columns', note: `the draft's gallery ${ layout.side } beside the information column ${ layout.column } in the grid ${ grid }` } );
		}
		// The grid's column and gap rows the written settings hold. The columns only when the block stacks them where the draft does
		// (no side-by-side phone) and every width's gallery share is the one ratio within RATIO_TOL; otherwise the row stays open.
		const ratio = layout.attrs.galleryColumnRatio;
		const oneRatio = Object.entries( layout.ratios || {} ).every( ( [ w, r ] ) => ( holds.galleryColumnRatioTier && '768' === w ) || Math.abs( r - ratio ) <= RATIO_TOL * ratio );
		const stacksAsDrawn = ! ( layout.sideBySide || [] ).includes( 375 );
		const settles = ( prop ) => holds[ HELD[ prop ] ] && ( 'column-gap' === prop || ( ( !! floored || oneRatio ) && stacksAsDrawn ) );
		out.remaining = out.remaining.filter( ( u ) => {
			const mine = ( u.node === ref || ( u.nodes || [] ).includes( ref ) ) && '' === ( u.slot ?? '' ) && ! u.state && HELD[ u.property ] && settles( u.property );
			mine && out.answered.push( { ...answer( u, u.widths || layout.sideBySide || [] ), settledDetail: `lib/fill-buybox-columns.mjs: ${ floored && 'grid-template-columns' === u.property ? 'the Custom CSS' : HELD[ u.property ] } holds the draft's two columns of the grid ${ grid }` } );
			return ! mine;
		} );
	}
	return out;
}
