// A row of items that scrolls sideways and snaps into place (Spec 48 FR-48-1 declared forms, R-47-3 one engine): a draft
// slider is a box whose items sit in one row wider than the box (`overflow-x: auto`, `scroll-snap-type: x ...`), laid out as a
// grid that flows by column (`grid-auto-flow: column`, `grid-auto-columns: 76%`) or as a flex row that does not wrap, its
// items each a share of the row (`flex: 0 0 76%`). A block whose settings switch that row on per device (the framework DB
// ties one object setting to `overflow-x`, "Scroll sideways", and another to `flex`, the width of each item: sgs/container's
// `scrollSideways` and `scrollItemWidth`) draws it from those two settings alone, so the draft's grid-auto-flow,
// grid-auto-columns, overflow-x and snap rows are held by them and need no setting of their own or Custom CSS.
//
// scrollRow( st, rec, ref, cal )   Fill's pass for one node, after its looks are written. At each of the three widths the
//   draft's root is read as a scroll row when ALL hold: its overflow-x is auto or scroll; it snaps along x; and it lays its
//   items out as a column-flowing grid with a declared track width, or as a non-wrapping flex row whose items all declare the
//   same flex-basis. The setting that switches the row on takes `on` at the tiers where the draft is one (desktop first: a
//   tier left out takes the wider tier's value, the framework's tier cascade), and the item-width setting the row's width at
//   those tiers. A width the setting cannot hold (a calc() track) is a named `shape` gap and nothing is written. Once written,
//   the rows the two settings paint (grid-auto-flow, grid-auto-columns, overflow-x, and the `x mandatory` snap) are settled,
//   each at a tier where the draft is not a row only when its value is the block's default paint there (the snap type also when the box does not scroll there). Returns the settings written.
import { defaultPaint } from './fill-prop.mjs';
import { rowControls } from './fill-row-controls.mjs';
import { blockSchema } from './resolve.mjs';
import { setAttr } from './tree.mjs';
import { settled } from './fill-resolve-element.mjs';
import { rootDefersTo } from './fill-shared-element.mjs';
import { mediaRule, scopedCssPuts, tierRanges } from './fill-width-gate.mjs';

// The device tiers, widest first (the cascade order), with the width each is read at.
export const TIERS = [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ];
const SCROLLS = /^(?:auto|scroll)$/;
const LENGTH = /^-?\d*\.?\d+(?:%|px|rem|em|vw)$/;
const FLEX = /^(?:inline-)?flex$/;
const GRID = /^(?:inline-)?grid$/;

// The row's settings of a block, or null. The width is the setting the framework DB ties to flex as a per-device object. The
// switch is the one it ties to overflow-x as a per-device object ({ on, width }); a block with none may choose the row as one
// option of its per-device layout choice instead ({ on, width, onValue: 'scroll', offValue: 'grid' }), with the row's edge
// padding in the setting named beside the width (`<prefix>Inset`, `inset`) where it has one.
export function scrollSettings( db, block ) {
	const rows = db.prepare( "SELECT attr_name, css_property, enum_values FROM block_attributes WHERE block_slug = ? AND css_state IS NULL AND tier_shape = 'tier_object'" ).all( block );
	const width = rows.find( ( r ) => 'flex' === r.css_property )?.attr_name;
	if ( ! width ) {
		return null;
	}
	const on = rows.find( ( r ) => 'overflow-x' === r.css_property )?.attr_name;
	if ( on ) {
		return { on, width };
	}
	const layout = rows.find( ( r ) => ( JSON.parse( r.enum_values || '[]' ) ).includes( 'scroll' ) )?.attr_name;
	if ( ! layout ) {
		return null;
	}
	const inset = width.replace( /ItemWidth$/, 'Inset' );
	return { on: layout, width, onValue: 'scroll', offValue: 'grid', ...( rows.some( ( r ) => r.attr_name === inset ) ? { inset } : {} ) };
}

// The share of the row each item takes, as the draft declares it, or null when the draft's root is not a scroll row at this
// width: `kids` are the draft's reads of the root's item elements (their first box each).
export function rowWidth( styles, kids ) {
	if ( ! SCROLLS.test( styles?.[ 'overflow-x' ] ?? '' ) || ! /^x\b/.test( styles?.[ 'scroll-snap-type' ] ?? '' ) ) {
		return null;
	}
	const display = styles.display ?? '';
	if ( GRID.test( display ) && /^column\b/.test( styles[ 'grid-auto-flow' ] ?? '' ) ) {
		return styles[ 'grid-auto-columns' ] ?? null;
	}
	if ( FLEX.test( display ) && /^row/.test( styles[ 'flex-direction' ] ?? 'row' ) && 'nowrap' === ( styles[ 'flex-wrap' ] ?? 'nowrap' ) ) {
		const bases = [ ...new Set( kids.map( ( k ) => k?.styles?.[ 'flex-basis' ] ).filter( ( b ) => undefined !== b ) ) ];
		return 1 === bases.length && ! [ 'auto', 'content', '0px', '0%' ].includes( bases[ 0 ] ) ? bases[ 0 ] : null;
	}
	return null;
}

// Per-device tiers of `by` ({ width: value } over the tiers that have one), minimal under the cascade: a tier is written only
// where its value differs from the wider tier's, and `fill` is the value a tier takes where the draft has none.
export const cascade = ( by, fill ) => {
	const out = {};
	let prev = fill;
	for ( const [ tier ] of TIERS ) {
		const v = tier in by ? by[ tier ] : prev;
		v !== prev && ( out[ tier ] = v );
		prev = v;
	}
	return out;
};

// The block's own left and right padding comes off at the tiers where the row's edge setting holds it: both together would
// inset the row twice.
function dropSidePadding( st, rec, ref, node, tiers, widths ) {
	const padding = node.attributes?.padding;
	if ( ! padding || ! tiers.some( ( t ) => padding[ t ]?.left || padding[ t ]?.right ) ) {
		return;
	}
	const value = Object.fromEntries( Object.entries( padding ).map( ( [ t, box ] ) => [ t, tiers.includes( t ) ? Object.fromEntries( Object.entries( box ).filter( ( [ side ] ) => 'left' !== side && 'right' !== side ) ) : box ] ).filter( ( [ , box ] ) => 'object' !== typeof box || Object.keys( box ).length ) );
	const { before, after } = setAttr( node, { attr: 'padding', value, merge: 'replace' } );
	st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'padding-left', attr: 'padding', before, after, widths, how: 'scroll-row', note: `the row's edge setting holds the side padding at ${ tiers.join( ', ' ) } (lib/fill-scroll-row.mjs)` } );
}

// The row the draft's pointer handler drags takes the block's own drag switch (`scrollDrag` on a container, `dragToScroll` on the
// blocks that have one). Returns the settings written.
function rowDrag( st, rec, ref ) {
	const widths = TIERS.map( ( [ , w ] ) => w ).filter( ( w ) => rec.targets.some( ( t ) => st.reads.widths?.[ w ]?.[ t.id ]?.dragScrolls ) );
	const attr = widths.length ? st.db?.prepare( "SELECT attr_name FROM block_attributes WHERE block_slug = ? AND attr_name IN ('scrollDrag', 'dragToScroll') AND attr_type = 'boolean'" ).get( rec.name )?.attr_name : null;
	const node = st.flat[ rec.index ];
	if ( ! attr || true === node.attributes?.[ attr ] ) {
		return [];
	}
	const { before, after } = setAttr( node, { attr, value: true } );
	st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'overflow-x', attr, before, after, widths: widths.sort( ( a, b ) => a - b ), how: 'scroll-row', note: "the draft's pointer handler drags this row (lib/fill-scroll-row.mjs)" } );
	return [ attr ];
}

export function scrollRow( st, rec, ref, cal ) {
	const dragged = rowDrag( st, rec, ref );
	// The bar's rule comes last: it is read against the row switch the settings pass saved.
	return [ ...dragged, ...rowSettings( st, rec, ref, cal ), ...hiddenBar( st, rec, ref ), ...rowControls( st, rec, ref ) ];
}

// A box of items in one line that slides sideways: it scrolls on x, and snaps along x, is a flex row that does not wrap, or
// is a grid that flows by column.
const slides = ( styles ) => {
	const display = styles?.display ?? '';
	return SCROLLS.test( styles?.[ 'overflow-x' ] ?? '' ) && ( /^x\b/.test( styles[ 'scroll-snap-type' ] ?? '' )
		|| ( FLEX.test( display ) && /^row/.test( styles[ 'flex-direction' ] ?? 'row' ) && 'nowrap' === styles[ 'flex-wrap' ] )
		|| ( GRID.test( display ) && /^column\b/.test( styles[ 'grid-auto-flow' ] ?? '' ) ) );
};

// The rules that hide the scroll bar of `selector` in both engines, at `widths` of the `readAt` widths the row was read at.
export function hiddenBarCss( selector, widths, readAt ) {
	const body = `${ selector } { scrollbar-width: none; } ${ selector }::-webkit-scrollbar { display: none; }`;
	return widths.length === readAt.length ? body : tierRanges( widths ).map( ( range ) => mediaRule( range, body ) ).join( ' ' );
}

// Where the draft hides the scrollbar of a row that slides, the rule goes in the block's own Custom CSS on the element that
// slides (Spec 48 FR-48-109): the one part the framework DB places the block's sideways overflow on, which is not the block's
// outer box. A block with a scrollbar setting keeps using it.
function hiddenBar( st, rec, ref ) {
	const read = ( t, w ) => st.reads.widths?.[ w ]?.[ t.id ];
	const readAt = TIERS.map( ( [ , w ] ) => w ).filter( ( w ) => rec.targets.some( ( t ) => read( t, w )?.styles ) );
	const hidden = ( r ) => r?.styles && slides( r.styles ) && ( 'none' === r.styles[ 'scrollbar-width' ] || true === r.barHidden );
	if ( ! st.db || ! readAt.some( ( w ) => rec.targets.some( ( t ) => hidden( read( t, w ) ) ) ) || blockSchema( rec.name )?.scrollbarStyle ) {
		return [];
	}
	const rows = st.db.prepare( "SELECT part, selector FROM setting_placements WHERE block_slug = ? AND state = '' AND part <> 'ROOT' AND props LIKE '%\"overflow-x\"%'" ).all( rec.name );
	const parts = [ ...new Set( rows.map( ( r ) => r.part ) ) ];
	if ( 1 !== parts.length ) {
		return [];
	}
	const part = parts[ 0 ];
	// The draft element that slides is read for the block's outer box or for that part.
	const own = rec.targets.filter( ( t ) => '' === t.slot || t.slot.replace( /^\./, '' ) === part );
	const node = st.flat[ rec.index ];
	// A block whose row is switched on by a setting slides on that part only where the setting is on.
	const switched = scrollSettings( st.db, rec.name );
	if ( switched && ! Object.values( node.attributes?.[ switched.on ] ?? {} ).includes( switched.onValue ?? 'on' ) ) {
		return [];
	}
	const widths = readAt.filter( ( w ) => own.some( ( t ) => hidden( read( t, w ) ) ) ).sort( ( a, b ) => a - b );
	if ( ! widths.length ) {
		return [];
	}
	// Directly under the block's root where its own stylesheet says so, which leaves a nested block of the same kind alone.
	const child = rows.some( ( r ) => new RegExp( `>\\s*\\.${ part }$` ).test( r.selector ?? '' ) );
	const selector = `& ${ child ? '> ' : '' }.${ part }`;
	const css = hiddenBarCss( selector, widths, readAt );
	const written = [];
	for ( const { attr, value, prop } of scopedCssPuts( node, { css, label: "Scrollbar: hidden on the row that slides, as the draft's is", index: rec.index, why: 'hidden scrollbar' } ) ) {
		const { before, after } = setAttr( node, { attr, value, merge: 'replace' } );
		st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop, covers: 'scrollbar-width', attr, before, after, widths, how: 'scroll-row' } );
		written.push( attr );
	}
	// The bar is answered: no rule for it goes on a box that does not slide.
	const slots = own.map( ( t ) => t.slot );
	for ( let k = st.out.unmapped.length - 1; k >= 0; k-- ) {
		const u = st.out.unmapped[ k ];
		if ( u.node === ref && slots.includes( u.slot ?? '' ) && 'scrollbar-width' === u.property && ! u.state ) {
			st.out.unmapped.splice( k, 1 );
			settled( st, rec, ref, { slot: u.slot ?? '', property: u.property, value: u.value, widths, reason: 'residual-css', detail: `hidden by a rule on .${ part }, the element that slides (lib/fill-scroll-row.mjs)` } );
		}
	}
	return written;
}

function rowSettings( st, rec, ref, cal ) {
	const root = rec.targets.find( ( t ) => '' === t.slot );
	const attrs = root && st.db ? scrollSettings( st.db, rec.name ) : null;
	if ( ! attrs ) {
		return [];
	}
	const kids = ( w ) => ( rec.children || [] ).map( ( i ) => st.nodes[ i ]?.targets.find( ( t ) => '' === t.slot ) ).filter( Boolean ).map( ( t ) => st.reads.widths?.[ w ]?.[ t.id ] ).filter( ( r ) => r && ! r.missing );
	const read = ( w ) => st.reads.widths?.[ w ]?.[ root.id ];
	const at = TIERS.filter( ( [ , w ] ) => read( w ) && ! read( w ).missing && read( w ).styles );
	const rows = Object.fromEntries( at.map( ( [ tier, w ] ) => [ tier, rowWidth( read( w ).styles, kids( w ) ) ] ) );
	const scrolling = at.filter( ( [ tier ] ) => null !== rows[ tier ] );
	if ( ! scrolling.length || at.length < TIERS.length ) {
		return [];
	}
	const widths = at.map( ( [ , w ] ) => w ).sort( ( a, b ) => a - b );
	const bad = scrolling.filter( ( [ tier ] ) => ! LENGTH.test( rows[ tier ] ) );
	if ( bad.length ) {
		const shown = bad.map( ( [ tier, w ] ) => `${ w }: ${ rows[ tier ] }` ).join( ', ' );
		st.out.unmapped.push( { node: ref, block: rec.name, slot: '', property: 'flex', value: shown, reason: `shape: ${ attrs.width } holds a plain length or percentage; the draft's scroll row has items of ${ shown }` } );
		return [];
	}
	const node = st.flat[ rec.index ];
	const { onValue: yes = 'on', offValue: no = 'off' } = attrs;
	const onBy = Object.fromEntries( at.map( ( [ tier ] ) => [ tier, null !== rows[ tier ] ? yes : no ] ) );
	const widthBy = Object.fromEntries( scrolling.map( ( [ tier ] ) => [ tier, rows[ tier ] ] ) );
	// A layout choice already saved keeps its own value at the tiers that are no row; an on/off switch is written whole.
	const saved = attrs.inset || 'on' !== yes ? node.attributes?.[ attrs.on ] : undefined;
	const onValue = 'on' === yes ? cascade( onBy, no ) : { ...saved, ...cascade( onBy, saved?.desktop || no ) };
	const widthValue = cascade( widthBy, undefined );
	// The draft's row carries its own edge padding, so its items run to the edge as they scroll: the row's edge setting holds it,
	// and the block's own side padding gives it up at those tiers.
	const insetBy = attrs.inset ? Object.fromEntries( scrolling.map( ( [ tier, w ] ) => [ tier, read( w ).styles[ 'padding-left' ] ] ).filter( ( [ , v ] ) => LENGTH.test( v ?? '' ) && parseFloat( v ) > 0 ) ) : {};
	const writes = [ [ attrs.on, onValue, 'overflow-x', 'scroll row on' ], [ attrs.width, widthValue, 'flex', 'item width' ] ];
	Object.keys( insetBy ).length && writes.push( [ attrs.inset, cascade( insetBy, undefined ), 'padding-left', 'edge padding' ] );
	// A draft row with edge padding and no scroll padding snaps its first item past that padding, to the screen edge: the
	// block's flush switch, where it has one (`<inset>Flush`), holds that rest position.
	const flush = attrs.inset ? `${ attrs.inset }Flush` : null;
	const inset = scrolling.filter( ( [ tier ] ) => tier in insetBy );
	blockSchema( rec.name )?.[ flush ] && inset.length && inset.every( ( [ , w ] ) => 'auto' === read( w ).styles[ 'scroll-padding-left' ] ) && writes.push( [ flush, true, 'scroll-padding-left', 'cards rest at the screen edge' ] );
	const written = [];
	for ( const [ attr, value, prop, note ] of writes ) {
		const { before, after } = setAttr( node, { attr, value, merge: 'replace' } );
		st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop, attr, before, after, widths, how: 'scroll-row', note: `${ note }: ${ scrolling.map( ( [ tier, w ] ) => `${ w } ${ rows[ tier ] }` ).join( ', ' ) } (lib/fill-scroll-row.mjs)` } );
		written.push( attr );
	}
	Object.keys( insetBy ).length && dropSidePadding( st, rec, ref, node, Object.keys( insetBy ), widths );
	// The rows the two settings paint are held by them: at a width where the draft scrolls, the value the setting prints; at a
	// width where it does not, the block's own default paint.
	const detail = `the draft's row of items scrolling sideways at ${ scrolling.map( ( [ , w ] ) => w ).join( ', ' ) } is ${ attrs.on } and ${ attrs.width } (lib/fill-scroll-row.mjs)`;
	// The snap type of a box that does not scroll at a width does nothing there, whatever it holds.
	const inert = ( prop, w ) => 'scroll-snap-type' === prop && ! SCROLLS.test( read( w ).styles[ 'overflow-x' ] ?? '' );
	const heldAt = ( prop, ok ) => at.every( ( [ tier, w ] ) => ( null !== rows[ tier ] ? ok( read( w ).styles[ prop ] ) : inert( prop, w ) || String( read( w ).styles[ prop ] ) === String( defaultPaint( cal, '', w, prop ) ) ) );
	// A part that is the same draft element as the root (the block's row inside its wrapper) is read for these too.
	const slots = [ '', rootDefersTo( cal, rec, root )?.slot ].filter( ( slot ) => undefined !== slot );
	for ( const [ prop, ok ] of [ [ 'grid-auto-flow', ( v ) => /^column\b/.test( v ?? '' ) ], [ 'grid-auto-columns', () => true ], [ 'overflow-x', ( v ) => SCROLLS.test( v ?? '' ) ], [ 'scroll-snap-type', ( v ) => 'x mandatory' === v ] ] ) {
		for ( const slot of slots ) {
			const k = st.out.unmapped.findIndex( ( u ) => u.node === ref && slot === ( u.slot ?? '' ) && prop === u.property && ! u.state );
			if ( k >= 0 && heldAt( prop, ok ) ) {
				const [ row ] = st.out.unmapped.splice( k, 1 );
				settled( st, rec, ref, { slot, property: prop, value: row.value, widths, reason: 'held-by-setting', detail } );
			}
		}
	}
	return written;
}
