// Chrome rule: the drawer copy of a mega panel's repeated grid and its link button. The drawer reuses each mega panel's post, so a
// grid of tiles or cards drawn four across in the floating panel is four across in the drawer too, and a link drawn as a text link
// in the panel stays one. The draft draws the drawer's own copy of both: this rule reads that copy as the drawer surface's inventory
// rendered it (boxes at 768 and 375, the widths the drawer shows) and writes what the block's own per-device settings hold, in the
// tablet and mobile tiers beside the floating panel's desktop tier:
//   - a gallery (`sgs/gallery`) or a grid container (`sgs/container` laid out as a grid) whose copy repeats the same child: its columns
//     per tier (the children sharing the first one's row) and the gap between them; a gallery also its visible count when the drawer
//     draws fewer tiles than the panel holds (`visibleItems`: the draft's drawer copy lists the first nine, the panel holds ten);
//   - the panel's aside link button (`sgs/button`), matched to the copy's link by its words: padding, corner radii, border widths,
//     font size and icon gap per tier, where the drawer's differ from the desktop values (a pill where the panel draws an underlined link).
// The panel's own drawer settings carry the link's colours (apply-chrome-drawer-look.mjs: drawerCardLinkBg, drawerCardLinkColour).
import { ownCopy, declared, ground, px } from './apply-chrome-drawer-look.mjs';
import { settle } from './apply-chrome-records.mjs';

const TIERS = [ [ 'tablet', '768' ], [ 'mobile', '375' ] ];
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const CORNERS = [ [ 'topLeft', 'top-left' ], [ 'topRight', 'top-right' ], [ 'bottomRight', 'bottom-right' ], [ 'bottomLeft', 'bottom-left' ] ];
const round = ( n ) => Math.round( n * 100 ) / 100;
const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );
const tiered = ( v ) => !! v && 'object' === typeof v && ( 'desktop' in v || 'tablet' in v || 'mobile' in v );

// The children of `grid` that repeat one template (the grid's tiles or cards): the largest group of two or more.
function repeats( grid, tree ) {
	const groups = new Map();
	for ( const e of tree.below( grid ).filter( ( c ) => c.parentKey === grid.key ) ) {
		const id = `${ e.tag }|${ e.tpl ?? e.template ?? /\/(\d+)#/.exec( e.key )?.[ 1 ] }`;
		groups.set( id, [ ...( groups.get( id ) ?? [] ), e ] );
	}
	const best = [ ...groups.values() ].sort( ( a, b ) => b.length - a.length )[ 0 ];
	return best?.length > 1 ? best : null;
}

// What a grid's copy draws at one width: { columns, gap } from the boxes of its repeated children, or null when a box is missing.
function layoutAt( kids, w ) {
	const boxes = kids.map( ( e ) => e.box?.[ w ] );
	if ( boxes.some( ( b ) => ! b || ! ( b.w > 0 ) ) ) {
		return null;
	}
	const columns = boxes.filter( ( b ) => Math.abs( b.y - boxes[ 0 ].y ) < 1 ).length;
	const gap = columns > 1 ? round( boxes[ 1 ].x - ( boxes[ 0 ].x + boxes[ 0 ].w ) ) : boxes[ 1 ] ? round( boxes[ 1 ].y - ( boxes[ 0 ].y + boxes[ 0 ].h ) ) : null;
	return { columns, gap };
}

// The setting that holds a grid's column count per tier, and the value it takes for `n` columns.
const COLUMNS = {
	'sgs/gallery': { attr: 'columns', value: ( n ) => n },
	'sgs/container': { attr: 'gridTemplateColumns', value: ( n ) => `repeat(${ n }, minmax(0, 1fr))` },
};

// The drawer copy's repeated grid as per-tier settings for the block `ctx` is deciding, or [].
export function drawerGridRule( ctx ) {
	const kind = COLUMNS[ ctx.block ];
	if ( ! kind || ctx.target.slot || ( 'sgs/container' === ctx.block && 'grid' !== ctx.saved?.layout ) ) {
		return [];
	}
	const found = ownCopy( ctx );
	if ( ! found?.panelCopy ) {
		return [];
	}
	const { nodes, panel, tree } = found;
	// The one drawer node whose element repeats a child: of this block where the drawer names one, else of any block (the drawer's
	// skeleton may name the copy of a grid container a card grid). A panel with two such grids names none.
	const repeating = nodes.slice( panel.index + 1, panel.last + 1 ).filter( ( n ) => n.b && null != n.lo )
		.map( ( n ) => ( { n, e: tree.byKey.get( `Root/${ n.lo }#${ found.order }` ) ?? tree.byKey.get( `Root/${ n.lo }#0` ) } ) )
		.map( ( c ) => ( c.e ? { ...c, kids: repeats( c.e, tree ) } : null ) ).filter( ( c ) => c?.kids );
	const named = repeating.filter( ( c ) => ctx.block === c.n.b );
	const copies = named.length ? named : repeating;
	if ( 1 !== copies.length ) {
		return [];
	}
	const { kids } = copies[ 0 ];
	const cols = {};
	const gaps = {};
	for ( const [ tier, w ] of TIERS ) {
		const at = layoutAt( kids, w );
		if ( ! at ) {
			return [];
		}
		cols[ tier ] = kind.value( at.columns );
		null != at.gap && ( gaps[ tier ] = `${ at.gap }px` );
	}
	const out = [ { attr: kind.attr, value: cols, what: `${ kids.length } copies of ${ kids[ 0 ].key } drawn ${ Object.entries( cols ).map( ( [ t, v ] ) => `${ v } at ${ t }` ).join( ', ' ) }` } ];
	Object.keys( gaps ).length === TIERS.length && out.push( { attr: 'gap', value: gaps, what: `the gap between the copies of ${ kids[ 0 ].key }` } );
	// A gallery holding more tiles than the drawer's copy draws shows only the first ones in the drawer's widths.
	const held = Array.isArray( ctx.saved?.mediaItems ) ? ctx.saved.mediaItems.length : 0;
	'sgs/gallery' === ctx.block && held > kids.length && out.push( { attr: 'visibleItems', value: Object.fromEntries( TIERS.map( ( [ tier ] ) => [ tier, kids.length ] ) ), what: `the drawer's copy lists ${ kids.length } of the ${ held } tiles` } );
	return out.map( ( { attr, value, what } ) => settle( { prop: attr, why: `${ ctx.target.tpl } the draft's drawer copy ${ copies[ 0 ].e.key } draws ${ attr } ${ JSON.stringify( value ) } (${ what })`, saved: ctx.saved, writes: [ { attr, value, merge: 'deep' } ] } ) );
}

// The aside link button's shape in the drawer, per tier, where it differs from what the button holds at desktop.
export function drawerButtonRule( ctx ) {
	if ( 'sgs/button' !== ctx.block || ctx.target.slot ) {
		return [];
	}
	const found = ownCopy( ctx );
	const own = found?.panelCopy && ( ctx.clientData?.inventory ?? [] ).find( ( e ) => e.key === ctx.target.tpl );
	const words = String( own?.words ?? '' ).trim().replace( /\s+/g, ' ' ).toLowerCase();
	if ( ! words ) {
		return [];
	}
	const copy = found.tree.below( found.panelCopy ).find( ( e ) => 'a' === e.tag && ground( e )?.colour && String( e.words ?? '' ).trim().replace( /\s+/g, ' ' ).toLowerCase() === words );
	if ( ! copy ) {
		return [];
	}
	const saved = ctx.saved ?? {};
	// A setting's desktop value: a tier object's own `desktop`, else the value itself (a flat box is the desktop one).
	const desktop = ( v ) => ( tiered( v ) ? v.desktop : v );
	const tiers = ( read ) => Object.fromEntries( TIERS.map( ( [ tier, w ] ) => [ tier, read( copy.resolved?.[ w ] ?? {} ) ] ) );
	// The four sides of a box from resolved reads; `fallback` stands for a paint the inventory records only where it differs from none.
	const sides = ( r, name, fallback ) => ( SIDES.every( ( s ) => null != px( r[ name( s ) ] ?? fallback ) ) ? Object.fromEntries( SIDES.map( ( s ) => [ s, r[ name( s ) ] ?? fallback ] ) ) : null );
	const out = [];
	// Padding and corners: boxes per tier; written where either tier differs from the button's own desktop box.
	const padding = tiers( ( r ) => sides( r, ( s ) => `padding-${ s }` ) );
	const radius = tiers( ( r ) => ( CORNERS.every( ( [ , c ] ) => null != px( r[ `border-${ c }-radius` ] ) ) ? Object.fromEntries( CORNERS.map( ( [ k, c ] ) => [ k, r[ `border-${ c }-radius` ] ] ) ) : null ) );
	const width = tiers( ( r ) => sides( r, ( s ) => `border-${ s }-width`, '0px' ) );
	const differs = ( want, have ) => TIERS.some( ( [ tier ] ) => want[ tier ] && ! same( want[ tier ], have ) );
	differs( padding, desktop( saved.padding ) ?? {} ) && TIERS.every( ( [ tier ] ) => padding[ tier ] ) && out.push( { attr: 'padding', value: padding, merge: 'deep', what: 'padding' } );
	differs( radius, desktop( saved.borderRadius ) ?? {} ) && TIERS.every( ( [ tier ] ) => radius[ tier ] ) && out.push( { attr: 'borderRadius', value: radius, merge: 'deep', what: 'corners' } );
	// Border widths: a flat box in the setting is the desktop width, so the tiers are added beside it as a tier object.
	const tieredWidth = tiered( saved.borderWidth );
	const flatWidth = desktop( saved.borderWidth );
	if ( flatWidth && Object.keys( flatWidth ).length && TIERS.every( ( [ tier ] ) => width[ tier ] ) && differs( width, flatWidth ) ) {
		out.push( tieredWidth ? { attr: 'borderWidth', value: width, merge: 'deep', what: 'border widths' } : { attr: 'borderWidth', value: { desktop: flatWidth, ...width }, what: 'border widths' } );
	}
	const size = tiers( ( r ) => px( r[ 'font-size' ] ) );
	const sizeHeld = desktop( saved.fontSize );
	TIERS.every( ( [ tier ] ) => null != size[ tier ] ) && TIERS.some( ( [ tier ] ) => size[ tier ] !== sizeHeld ) && null != sizeHeld && out.push( { attr: 'fontSize', value: size, merge: 'deep', what: 'font size' } );
	const gap = px( declared( copy.attrs?.style, 'gap' ) );
	const gapHeld = px( desktop( saved.iconGap ) );
	null != gap && null != gapHeld && gap !== gapHeld && out.push( { attr: 'iconGap', value: Object.fromEntries( TIERS.map( ( [ tier ] ) => [ tier, `${ gap }px` ] ) ), merge: 'deep', what: 'icon gap' } );
	return out.map( ( { attr, value, merge, what } ) => settle( { prop: attr, why: `${ ctx.target.tpl } the draft's drawer link ${ copy.key } is drawn with ${ what } ${ JSON.stringify( value ) } in the drawer's widths`, saved, writes: [ { attr, value, ...( merge ? { merge } : {} ) } ] } ) );
}
