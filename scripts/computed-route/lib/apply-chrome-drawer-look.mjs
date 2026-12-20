// Chrome rule: the drawer copy of a mega panel. The drawer reuses each mega panel's post inside its accordion row, and the draft
// draws that row's panel in its own look (a rounded shell with its own ground, padding and shadow; its link rows, feature card and
// logo tiles in their own colours and sizes). The panel's drawer-only settings (sgs/mega-panel `drawer*`) carry that look; this
// rule reads them from the draft's drawer panel as the drawer surface's inventory rendered it, and writes the ones the draft
// paints. The panel is found as apply-chrome-aside finds its feature card: the n-th mega-panel node of the drawer skeleton is the
// n-th copy of its draft element, and its own nodes (a link group, a feature card, a gallery) name their elements inside that copy.
// For the drawer menu itself the rule writes the ground and space between an accordion row and its panel (drawerBody).
import { colourValue } from './apply-probe-items.mjs';
import { settle } from './apply-chrome-records.mjs';
import { ownPanel, shadowParts } from './apply-chrome-aside.mjs';
import { HIDE_ATTR } from './fill-width-gate.mjs';
import { recordsFor, stateLook } from './apply-records.mjs';
import { hoverDeclarations } from './apply-hover-span.mjs';

const AT = '375';
const copyOf = ( key ) => Number( /#(\d+)$/.exec( key )?.[ 1 ] ?? -1 );
export const declared = ( style, prop ) => new RegExp( `(?:^|;)\\s*${ prop }:\\s*([^;]+)`, 'i' ).exec( style ?? '' )?.[ 1 ]?.trim() ?? null;
const COLOUR = /((?:rgba?|hsla?)\([^)]*\)|#[0-9a-f]{3,8})/i;

// The draft inventory as one tree: each element once (the first inventory that holds its key), with its children.
export function treeOf( inventory ) {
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
export function inkOf( e, byKey ) {
	for ( let x = e; x; x = byKey.get( x.parentKey ) ) {
		const c = declared( x.attrs?.style, 'color' );
		if ( c ) {
			return c;
		}
	}
	return null;
}
export const ground = ( e ) => {
	const r = e.resolved?.[ AT ] ?? {};
	const image = r[ 'background-image' ] && 'none' !== r[ 'background-image' ] ? r[ 'background-image' ] : null;
	const colour = r[ 'background-color' ] && ! /^(?:transparent|rgba\(0, 0, 0, 0\))$/.test( r[ 'background-color' ] ) ? r[ 'background-color' ] : null;
	return image || colour ? { image, colour } : null;
};
export const px = ( v ) => ( /^-?\d*\.?\d+px$/.test( String( v ?? '' ) ) ? parseFloat( v ) : null );
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const MEDIA = /^(?:img|picture|video|image-slot)$/;
const wordless = ( e, below ) => ! [ e, ...below( e ) ].some( ( x ) => String( x.words ?? '' ).trim() );

// Whether a feature card is drawn stacked with its tag over its picture: a box as wide as the card holds the picture and a
// worded element positioned over it, and a round box with no words (width equal to height, corners at least half of it)
// sits in the card outside the picture.
export function stackedOverlay( card, below ) {
	const wide = ( e ) => px( e.resolved?.[ AT ]?.width );
	const inner = below( card );
	const media = inner.find( ( e ) => below( e ).some( ( c ) => MEDIA.test( c.tag ) ) && null != wide( e ) && Math.abs( wide( e ) - wide( card ) ) <= 1 );
	if ( ! media ) {
		return false;
	}
	const over = below( media ).some( ( e ) => ! wordless( e, below ) && /^(?:absolute|fixed)$/.test( declared( e.attrs?.style, 'position' ) ?? '' ) );
	const pictured = new Set( [ media, ...below( media ) ] );
	const round = inner.some( ( e ) => {
		const r = e.resolved?.[ AT ] ?? {};
		const [ w, h ] = [ px( r.width ), px( r.height ) ];
		const corner = String( r[ 'border-top-left-radius' ] ?? '' );
		const radius = /%$/.test( corner ) ? ( parseFloat( corner ) / 100 ) * w : px( corner );
		return ! pictured.has( e ) && wordless( e, below ) && w > 0 && w === h && null != radius && radius >= w / 2;
	} );
	return over && round;
}
const worded = ( list ) => list.filter( ( e ) => String( e.words ?? '' ).trim() && ! list.some( ( c ) => c.parentKey === e.key && String( c.words ?? '' ).trim() ) );
const size = ( e ) => e?.resolved?.[ AT ]?.[ 'font-size' ] ?? null;
// A drawer part's size is its type group's number and unit (`<group>FontSize` 14, `<group>FontSizeUnit` 'px'), the shape
// TypographyControls stores; a draft size that is not a number with a unit writes nothing.
function sizeRows( group, e, what ) {
	const m = /^(-?\d+(?:\.\d+)?)([a-z%]+)$/i.exec( String( size( e ) ?? '' ).trim() );
	return m ? [ [ `${ group }FontSize`, Number( m[ 1 ] ), what ], [ `${ group }FontSizeUnit`, m[ 2 ].toLowerCase(), what ] ] : [];
}

// The settings the draft's drawer panel copy paints: [ [ setting, value, what ] ].
export function drawerLook( { panelCopy, tree, nodes, panel, snapshot, records = null } ) {
	const { byKey, below } = tree;
	const inside = below( panelCopy );
	const out = [];
	const add = ( attr, value, what, merge ) => null != value && '' !== value && out.push( [ attr, value, what, ...( merge ? [ merge ] : [] ) ] );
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
		// The row's height: its own min-height where it holds one, else the height it draws.
		const high = ( prop ) => ( px( row.resolved?.[ AT ]?.[ prop ] ) > 0 ? row.resolved[ AT ][ prop ] : null );
		add( 'drawerLinkMinHeight', high( 'min-height' ) ?? high( 'height' ), `${ row.key } row height` );
		const leaves = worded( below( row ) );
		const num = leaves.find( ( e ) => /^\d+$/.test( String( e.words ).trim() ) );
		const [ label, desc ] = leaves.filter( ( e ) => e !== num );
		num && add( 'drawerLinkNumColour', hex( inkOf( num, byKey ) ), `${ num.key } number` );
		num && sizeRows( 'drawerLinkNum', num, `${ num.key } number` ).forEach( ( row ) => add( ...row ) );
		num && add( 'drawerLinkNumFontFamily', num.resolved?.[ AT ]?.[ 'font-family' ], `${ num.key } number` );
		num && add( 'drawerLinkNumFontWeight', num.resolved?.[ AT ]?.[ 'font-weight' ], `${ num.key } number` );
		label && add( 'drawerLinkLabelColour', hex( inkOf( label, byKey ) ), `${ label.key } label` );
		label && sizeRows( 'drawerLinkLabel', label, `${ label.key } label` ).forEach( ( row ) => add( ...row ) );
		desc && add( 'drawerLinkDescColour', hex( inkOf( desc, byKey ) ), `${ desc.key } line` );
		desc && sizeRows( 'drawerLinkDesc', desc, `${ desc.key } line` ).forEach( ( row ) => add( ...row ) );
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
	// The card's link drawn as a filled button (its own ground, the words on it): the drawer paints that link's ground and words in its
	// own colours; the button's shape (padding, corners) is the button's own tiers (lib/apply-chrome-drawer-grid.mjs::drawerButtonRule).
	const link = card && below( card ).find( ( e ) => 'a' === e.tag && String( e.words ?? '' ).trim() && ground( e )?.colour );
	link && add( 'drawerCardLinkBg', hex( ground( link ).colour ), `${ link.key } ground` );
	link && add( 'drawerCardLinkColour', hex( inkOf( link, byKey ) ), `${ link.key } words` );
	// The link's hover look (on a touch screen the pressed look): the ground its hover record moves to and the colour its `style-hover`
	// sets, each written only where it differs from the resting one.
	const hovers = link && records ? recordsFor( records, link.key ).filter( ( rec ) => 'hover' === rec.trigger?.type ) : [];
	const hoverGround = hovers.map( ( rec ) => stateLook( rec )?.looks.find( ( l ) => /^background(?:-color)?$/.test( l.property ) )?.to ).find( Boolean );
	const hoverInk = hovers.map( ( rec ) => stateLook( rec )?.looks.find( ( l ) => 'color' === l.property )?.to ?? hoverDeclarations( rec ).color ).find( Boolean );
	const restInk = hex( link && inkOf( link, byKey ) );
	hoverGround && hex( hoverGround ) !== hex( ground( link ).colour ) && add( 'drawerCardLinkBgHover', hex( hoverGround ), `${ link.key } hover ground` );
	hoverInk && hex( hoverInk ) !== restInk && add( 'drawerCardLinkColourHover', hex( hoverInk ), `${ link.key } hover words` );
	// The card's picture box where the draft fixes its height (a frame `height: 170px` holding the picture): the drawer copy's fill photo
	// has no definite height to fill unless told, so it draws blank.
	const frame = card && below( card ).find( ( e ) => null != px( declared( e.attrs?.style, 'height' ) ) && below( e ).some( ( c ) => MEDIA.test( c.tag ) ) );
	const held = frame && [ [ 'tablet', '768' ], [ 'mobile', AT ] ].map( ( [ tier, w ] ) => [ tier, frame.box?.[ w ]?.h ?? frame.resolved?.[ w ]?.height ] );
	held && held.every( ( [ , h ] ) => null != px( typeof h === 'number' ? `${ h }px` : h ) ) && add( 'drawerCardMediaHeight', Object.fromEntries( held.map( ( [ tier, h ] ) => [ tier, typeof h === 'number' ? `${ Math.round( h * 100 ) / 100 }px` : h ] ) ), `${ frame.key } picture frame height`, 'deep' );
	// The feature card's place: the draft drawing it before the panel's first link group lifts it above the groups (the drawer
	// copy keeps the panel post's own order unless told).
	const firstAt = ( block ) => inside.indexOf( at( own( block ) )?.[ 0 ] );
	firstAt( 'sgs/mega-aside' ) >= 0 && firstAt( 'sgs/mega-group' ) > firstAt( 'sgs/mega-aside' ) && add( 'drawerAsideOrder', 'first', 'the feature card before the link groups' );
	// The feature card's layout: a picture box as wide as the card with the card's tag laid over it, and its link drawn as a
	// round box holding no words (an icon in a circle), is the stacked card with its tag over the photo.
	const aside = at( own( 'sgs/mega-aside' ) )?.[ 0 ];
	aside && stackedOverlay( aside, below ) && add( 'drawerCardLayout', 'stacked-overlay', `${ aside.key } picture with its tag over it, round link` );
	// The card's tag: the worded element laid over its picture. Its corners, when all four are alike (a pill is 999px).
	const tag = aside && below( aside ).find( ( e ) => ! wordless( e, below ) && /^(?:absolute|fixed)$/.test( declared( e.attrs?.style, 'position' ) ?? '' ) );
	const corners = tag && [ 'top-left', 'top-right', 'bottom-right', 'bottom-left' ].map( ( c ) => tag.resolved?.[ AT ]?.[ `border-${ c }-radius` ] );
	corners?.every( ( c ) => c && c === corners[ 0 ] && px( c ) > 0 ) && add( 'drawerCardTagRadius', corners[ 0 ], `${ tag.key } corners` );
	// The link group's own padding in the drawer (the tablet and mobile tiers, the widths the drawer shows), kept beside the
	// floating panel's desktop tier.
	const group = at( own( 'sgs/mega-group' ) )?.[ 0 ];
	const boxAt = ( e, w ) => {
		const r = e.resolved?.[ w ] ?? {};
		const pad = SIDES.map( ( side ) => r[ `padding-${ side }` ] );
		return pad.every( ( v ) => null != px( v ) ) ? Object.fromEntries( SIDES.map( ( side, i ) => [ side, pad[ i ] ] ) ) : null;
	};
	const [ tablet, mobile ] = group ? [ boxAt( group, '768' ) ?? boxAt( group, AT ), boxAt( group, AT ) ] : [];
	tablet && mobile && add( 'groupPadding', { tablet, mobile }, `${ group.key } padding`, 'deep' );
	// A tile of the panel's repeated grid (a gallery's or a card grid's item): its ground and its border colour.
	const gallery = own( 'sgs/gallery' ) ?? own( 'sgs/card-grid' );
	const tileNode = gallery && nodes.slice( gallery.index + 1, gallery.last + 1 ).find( ( n ) => null != n.lo );
	const tile = at( tileNode )?.[ 0 ];
	const border = tile && ( declared( tile.attrs?.style, 'border-color' ) ?? COLOUR.exec( declared( tile.attrs?.style, 'border' ) ?? '' )?.[ 1 ] );
	// The border setting paints a gallery's tiles only (includes/mega-panel-drawer-extras-css.php).
	border && 'sgs/gallery' === gallery.b && add( 'drawerTileBorderColour', hex( border ), `${ tile.key } border` );
	const tileGround = tile && ( ground( tile )?.colour ?? COLOUR.exec( declared( tile.attrs?.style, 'background' ) ?? '' )?.[ 1 ] );
	tileGround && add( 'drawerTileBg', hex( tileGround ), `${ tile.key } ground` );
	return out;
}

// The ground and space between a drawer row and its panel's shell. The draft's accordion row (the nearest ancestor of the panel
// copy repeated by the menu's loop) holds the panel through boxes of its own (an opening grid, a clip, a padded body) before the
// shell paints; the drawer menu draws that stretch as its sub-list (`__submenu`) and the mega item's body (`__mega-body`), which
// paint the menu's sub-list ground and default padding unless told. The sub-list takes the chain's ground (none paints one:
// transparent) and no padding, and the body the chain's padding summed side by side, so the shell sits where the draft's does.
export function drawerBody( { panelCopy, tree } ) {
	const { byKey, below } = tree;
	const shell = below( panelCopy ).find( ground );
	const looped = ( e ) => 'sc-for' === ( e.membership ?? [] ).at( -1 )?.kind;
	const chain = [];
	let x = shell && byKey.get( shell.parentKey );
	for ( ; x && ! looped( x ); x = byKey.get( x.parentKey ) ) {
		chain.push( x );
	}
	if ( ! x || ! chain.length ) {
		return [];
	}
	const paint = chain.map( ground ).find( Boolean );
	// A side summed in px; a side some box pads in another unit has no sum.
	const sums = SIDES.map( ( s ) => chain.map( ( e ) => px( e.resolved?.[ AT ]?.[ `padding-${ s }` ] ?? '0px' ) ).reduce( ( t, n ) => ( null == t || null == n ? null : t + n ), 0 ) );
	const what = `${ chain.at( -1 ).key } to ${ chain[ 0 ].key }, between the row ${ x.key } and the shell ${ shell.key }`;
	const out = [];
	if ( ! paint?.image ) {
		out.push( [ 'submenuBg', paint ? paint.colour : 'transparent', `${ what }: ${ paint ? 'ground' : 'no ground' }` ] );
	}
	if ( sums.every( ( n ) => null != n ) ) {
		out.push( [ 'submenuPadding', { desktop: Object.fromEntries( SIDES.map( ( s ) => [ s, '0px' ] ) ) }, `${ what }: the body carries the padding` ] );
		out.push( [ 'megaBodyPadding', { desktop: Object.fromEntries( SIDES.map( ( s, i ) => [ s, `${ sums[ i ] }px` ] ) ) }, `${ what }: padding` ] );
	}
	return out;
}

// The drawer menu's sub-list and mega body, read from the drawer skeleton's first panel copy (every row's panel is one template).
function drawerBodyRule( ctx ) {
	const nodes = ctx.skeleton?.find( ( s ) => s.nodes.some( ( n ) => 'sgs/nav-drawer' === n.b ) )?.nodes;
	const panel = nodes?.find( ( n ) => 'sgs/mega-panel' === n.b );
	const tree = panel && treeOf( ctx.clientData?.inventory ?? [] );
	const panelCopy = tree?.byKey.get( `Root/${ panel.lo }#0` );
	if ( ! panelCopy ) {
		return [];
	}
	return drawerBody( { panelCopy, tree } ).map( ( [ attr, value, what ] ) => settle( { prop: attr, why: `${ ctx.target.tpl } the draft's drawer row paints ${ attr } ${ JSON.stringify( value ) } (${ what })`, saved: ctx.saved, writes: [ { attr, value: 'submenuBg' === attr ? ( colourValue( value, ctx.snapshot ) ?? value ) : value } ] } ) );
}

// The drawer skeleton's node for the panel a mega surface owns, and the draft's drawer copy of it: { nodes, panel, tree, order,
// panelCopy (null when the draft's drawer holds none) }, or null when the surface owns no drawer panel.
export function ownCopy( ctx ) {
	const nodes = ctx.skeleton?.find( ( s ) => s.nodes.some( ( n ) => 'sgs/nav-drawer' === n.b ) )?.nodes;
	const panel = nodes && ownPanel( nodes, ctx.surface );
	if ( ! panel ) {
		return null;
	}
	const tree = treeOf( ctx.clientData?.inventory ?? [] );
	const order = nodes.filter( ( n ) => 'sgs/mega-panel' === n.b && n.lo === panel.lo ).indexOf( panel );
	return { nodes, panel, tree, order, panelCopy: tree.byKey.get( `Root/${ panel.lo }#${ order }` ) ?? null };
}

export function drawerLookRule( ctx ) {
	if ( ! ctx.target.slot && 'sgs/nav-drawer-menu' === ctx.block ) {
		return drawerBodyRule( ctx );
	}
	if ( ctx.target.slot || 'sgs/mega-panel' !== ctx.block ) {
		return [];
	}
	const found = ownCopy( ctx );
	if ( ! found ) {
		return [];
	}
	const { nodes, panel, tree, panelCopy, order } = found;
	if ( ! panelCopy ) {
		return [ { status: 'no-setting', prop: 'drawer look', why: `${ ctx.target.tpl } the draft's drawer holds no panel copy ${ order } of Root/${ panel.lo }` } ];
	}
	return drawerLook( { panelCopy, tree, nodes, panel, snapshot: ctx.snapshot, records: ctx.recordsIndex } ).map( ( [ attr, value, what, merge ] ) => settle( { prop: attr, why: `${ ctx.target.tpl } the draft's drawer panel ${ panelCopy.key } paints ${ attr } ${ JSON.stringify( value ) } (${ what })`, saved: ctx.saved, writes: [ { attr, value, ...( merge ? { merge } : {} ) } ] } ) );
}

// A desktop text block of a mega panel the draft's drawer copy of that panel draws no counterpart for: the clone's drawer shows the
// panel post's blocks at every width, so such a block would show there too. The counterpart is an element of the copy with the same
// words: the node's own element when it sits in the copy (same template key), or the element the draft's drawer draws for the same
// text. Only a worded text block is judged: a container or a button is carried by the drawer's own nodes, never hidden for lacking a match.
const TEXT_BLOCKS = new Set( [ 'sgs/label', 'sgs/text', 'sgs/heading' ] );
const wordsOf = ( e ) => String( e?.words ?? '' ).trim().replace( /\s+/g, ' ' ).toLowerCase();
export function drawerHideRule( ctx ) {
	const found = ! ctx.target.slot && TEXT_BLOCKS.has( ctx.block ) && ownCopy( ctx );
	const own = found?.panelCopy && ( ctx.clientData?.inventory ?? [] ).find( ( e ) => e.key === ctx.target.tpl );
	if ( ! own || ! wordsOf( own ) ) {
		return [];
	}
	const copy = [ found.panelCopy, ...found.tree.below( found.panelCopy ) ];
	if ( copy.some( ( e ) => wordsOf( e ) && wordsOf( e ) === wordsOf( own ) ) ) {
		return [];
	}
	return [ settle( { prop: 'drawer hide', why: `${ ctx.target.tpl } "${ own.words }" has no counterpart in the draft's drawer copy ${ found.panelCopy.key } (no element of its template key or with its words): hidden at the drawer's widths`, saved: ctx.saved, writes: [ HIDE_ATTR.tablet, HIDE_ATTR.mobile ].map( ( attr ) => ( { attr, value: true } ) ) } ) ];
}
