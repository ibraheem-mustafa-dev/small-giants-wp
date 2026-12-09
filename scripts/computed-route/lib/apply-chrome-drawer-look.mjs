// Chrome rule: the drawer copy of a mega panel. The drawer reuses each mega panel's post inside its accordion row, and the draft
// draws that row's panel in its own look (a rounded shell with its own ground, padding and shadow; its link rows, feature card and
// logo tiles in their own colours and sizes). The panel's drawer-only settings (sgs/mega-panel `drawer*`) carry that look; this
// rule reads them from the draft's drawer panel as the drawer surface's inventory rendered it, and writes the ones the draft
// paints. The panel is found as apply-chrome-aside finds its feature card: the n-th mega-panel node of the drawer skeleton is the
// n-th copy of its draft element, and its own nodes (a link group, a feature card, a gallery) name their elements inside that copy.
import { colourValue } from './apply-probe-items.mjs';
import { settle } from './apply-chrome-records.mjs';
import { ownPanel, shadowParts } from './apply-chrome-aside.mjs';

const AT = '375';
const copyOf = ( key ) => Number( /#(\d+)$/.exec( key )?.[ 1 ] ?? -1 );
const declared = ( style, prop ) => new RegExp( `(?:^|;)\\s*${ prop }:\\s*([^;]+)`, 'i' ).exec( style ?? '' )?.[ 1 ]?.trim() ?? null;
const COLOUR = /((?:rgba?|hsla?)\([^)]*\)|#[0-9a-f]{3,8})/i;

// The draft inventory as one tree: each element once (the first inventory that holds its key), with its children.
function treeOf( inventory ) {
	const byKey = new Map();
	for ( const e of inventory ) {
		byKey.has( e.key ) || byKey.set( e.key, e );
	}
	const kids = new Map();
	for ( const e of byKey.values() ) {
		kids.set( e.parentKey, [ ...( kids.get( e.parentKey ) ?? [] ), e ] );
	}
	const below = ( e ) => ( kids.get( e.key ) ?? [] ).flatMap( ( c ) => [ c, ...below( c ) ] );
	return { byKey, below };
}

// The colour an element's words take: its own declared colour, else the nearest ancestor's (the draft styles inline).
function inkOf( e, byKey ) {
	for ( let x = e; x; x = byKey.get( x.parentKey ) ) {
		const c = declared( x.attrs?.style, 'color' );
		if ( c ) {
			return c;
		}
	}
	return null;
}
const ground = ( e ) => {
	const r = e.resolved?.[ AT ] ?? {};
	const image = r[ 'background-image' ] && 'none' !== r[ 'background-image' ] ? r[ 'background-image' ] : null;
	const colour = r[ 'background-color' ] && ! /^(?:transparent|rgba\(0, 0, 0, 0\))$/.test( r[ 'background-color' ] ) ? r[ 'background-color' ] : null;
	return image || colour ? { image, colour } : null;
};
const worded = ( list ) => list.filter( ( e ) => String( e.words ?? '' ).trim() && ! list.some( ( c ) => c.parentKey === e.key && String( c.words ?? '' ).trim() ) );
const size = ( e ) => e?.resolved?.[ AT ]?.[ 'font-size' ] ?? null;

// The settings the draft's drawer panel copy paints: [ [ setting, value, what ] ].
export function drawerLook( { panelCopy, tree, nodes, panel, snapshot } ) {
	const { byKey, below } = tree;
	const inside = below( panelCopy );
	const out = [];
	const add = ( attr, value, what ) => null != value && '' !== value && out.push( [ attr, value, what ] );
	const hex = ( raw ) => ( raw ? colourValue( raw, snapshot ) : null );
	const shell = inside.find( ground );
	if ( shell ) {
		const g = ground( shell );
		g.image ? add( 'drawerBgGradient', g.image, `${ shell.key } ground` ) : add( 'drawerBg', hex( g.colour ), `${ shell.key } ground` );
		const r = shell.resolved[ AT ];
		add( 'drawerShellRadius', r[ 'border-top-left-radius' ], `${ shell.key } corners` );
		const pad = [ 'top', 'right', 'bottom', 'left' ].map( ( s ) => r[ `padding-${ s }` ] );
		pad.every( Boolean ) && add( 'drawerShellPadding', { top: pad[ 0 ], right: pad[ 1 ], bottom: pad[ 2 ], left: pad[ 3 ] }, `${ shell.key } padding` );
		const sh = shadowParts( r[ 'box-shadow' ] );
		sh?.shape && add( 'drawerShellShadow', sh.shape, `${ shell.key } shadow` );
		sh?.colour && add( 'drawerShellShadowColour', sh.colour, `${ shell.key } shadow` );
	}
	// The panel's own nodes: each names its draft element inside this copy.
	const own = ( block ) => nodes.slice( panel.index + 1, panel.last + 1 ).find( ( n ) => block === n.b );
	const at = ( node ) => node && inside.filter( ( e ) => e.key.startsWith( `Root/${ node.lo }#` ) );
	// A link row: its leaf of digits is the number, the leaves after it the label and the line under it.
	const row = at( own( 'sgs/mega-group' ) )?.flatMap( ( g ) => below( g ) ).find( ( e ) => 'a' === e.tag );
	if ( row ) {
		const leaves = worded( below( row ) );
		const num = leaves.find( ( e ) => /^\d+$/.test( String( e.words ).trim() ) );
		const [ label, desc ] = leaves.filter( ( e ) => e !== num );
		num && add( 'drawerLinkNumColour', hex( inkOf( num, byKey ) ), `${ num.key } number` );
		num && add( 'drawerLinkNumSize', size( num ), `${ num.key } number` );
		label && add( 'drawerLinkLabelColour', hex( inkOf( label, byKey ) ), `${ label.key } label` );
		label && add( 'drawerLinkLabelSize', size( label ), `${ label.key } label` );
		desc && add( 'drawerLinkDescColour', hex( inkOf( desc, byKey ) ), `${ desc.key } line` );
		desc && add( 'drawerLinkDescSize', size( desc ), `${ desc.key } line` );
	}
	// The feature card: its ground, and the colour of its last line of words outside a link inside it (the description under
	// the title, not a call-to-action's words).
	const card = at( own( 'sgs/mega-aside' ) )?.find( ground );
	if ( card ) {
		add( 'drawerCardBg', hex( ground( card ).colour ), `${ card.key } ground` );
		const linked = ( e ) => {
			for ( let x = byKey.get( e.parentKey ); x && x !== card; x = byKey.get( x.parentKey ) ) {
				if ( 'a' === x.tag ) {
					return true;
				}
			}
			return 'a' === e.tag && e !== card;
		};
		const last = worded( below( card ) ).filter( ( e ) => ! linked( e ) ).at( -1 );
		last && add( 'drawerCardDescColour', hex( inkOf( last, byKey ) ), `${ last.key } description` );
	}
	// A logo tile of the panel's gallery: its border colour.
	const gallery = own( 'sgs/gallery' );
	const tileNode = gallery && nodes.slice( gallery.index + 1, gallery.last + 1 ).find( ( n ) => null != n.lo );
	const tile = at( tileNode )?.[ 0 ];
	const border = tile && ( declared( tile.attrs?.style, 'border-color' ) ?? COLOUR.exec( declared( tile.attrs?.style, 'border' ) ?? '' )?.[ 1 ] );
	border && add( 'drawerTileBorderColour', hex( border ), `${ tile.key } border` );
	return out;
}

export function drawerLookRule( ctx ) {
	if ( ctx.target.slot || 'sgs/mega-panel' !== ctx.block ) {
		return [];
	}
	const nodes = ctx.skeleton?.find( ( s ) => s.nodes.some( ( n ) => 'sgs/nav-drawer' === n.b ) )?.nodes;
	const panel = nodes && ownPanel( nodes, ctx.surface );
	if ( ! panel ) {
		return [];
	}
	const tree = treeOf( ctx.clientData?.inventory ?? [] );
	const order = nodes.filter( ( n ) => 'sgs/mega-panel' === n.b && n.lo === panel.lo ).indexOf( panel );
	const panelCopy = tree.byKey.get( `Root/${ panel.lo }#${ order }` );
	if ( ! panelCopy ) {
		return [ { status: 'no-setting', prop: 'drawer look', why: `${ ctx.target.tpl } the draft's drawer holds no panel copy ${ order } of Root/${ panel.lo }` } ];
	}
	return drawerLook( { panelCopy, tree, nodes, panel, snapshot: ctx.snapshot } ).map( ( [ attr, value, what ] ) => settle( { prop: attr, why: `${ ctx.target.tpl } the draft's drawer panel ${ panelCopy.key } paints ${ attr } ${ JSON.stringify( value ) } (${ what })`, saved: ctx.saved, writes: [ { attr, value } ] } ) );
}
