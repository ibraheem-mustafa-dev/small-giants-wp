// Chrome rule: the drawer copy of a mega panel. The drawer reuses each mega panel's post inside its accordion row, and the draft
// draws that row's panel in its own look (a rounded shell with its own ground, padding and shadow; its link rows, feature card and
// logo tiles in their own colours and sizes). The panel's drawer-only settings (sgs/mega-panel `drawer*`) carry that look; this
// rule reads them from the draft's drawer panel as the drawer surface's inventory rendered it, and writes the ones the draft
// paints. The panel is found as apply-chrome-aside finds its feature card: the n-th mega-panel node of the drawer skeleton is the
// n-th copy of its draft element, and its own nodes (a link group, a feature card, a gallery) name their elements inside that copy.
// For the drawer menu itself the rule writes the ground and space between an accordion row and its panel (drawerBody).
// Beside the reads it names, every other drawer setting the framework database places on a part it located (the part's text style,
// corners, padding, gap, shadow) is read through the shared part reader where the copy states that property (placedLook).
import { colourValue } from './apply-probe-items.mjs';
import { primitive, toSetting } from './fill-part-look.mjs';
import { blockRows } from './db.mjs';
import { parseColour, toHex } from './normalise.mjs';
import { settle } from './apply-chrome-records.mjs';
import { ownPanel, shadowParts } from './apply-chrome-aside.mjs';
import { HIDE_ATTR } from './fill-width-gate.mjs';
import { recordsFor, stateLook } from './apply-records.mjs';
import { hoverDeclarations } from './apply-hover-span.mjs';
import { drawerCopyVersion } from './mega-drawer-version.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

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

// The tree of an inventory, built once per inventory list (the rules of one run ask for the same list for every block).
const trees = new WeakMap();
export function treeCached( inventory ) {
	trees.has( inventory ) || trees.set( inventory, treeOf( inventory ) );
	return trees.get( inventory );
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
export const MEDIA = /^(?:img|picture|video|image-slot)$/;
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
export const worded = ( list ) => list.filter( ( e ) => String( e.words ?? '' ).trim() && ! list.some( ( c ) => c.parentKey === e.key && String( c.words ?? '' ).trim() ) );
const size = ( e ) => e?.resolved?.[ AT ]?.[ 'font-size' ] ?? null;
// A drawer part's size is its type group's number and unit (`<group>FontSize` 14, `<group>FontSizeUnit` 'px'), the shape
// TypographyControls stores; a draft size that is not a number with a unit writes nothing.
function sizeRows( group, e, what ) {
	const m = /^(-?\d+(?:\.\d+)?)([a-z%]+)$/i.exec( String( size( e ) ?? '' ).trim() );
	return m ? [ [ `${ group }FontSize`, Number( m[ 1 ] ), what ], [ `${ group }FontSizeUnit`, m[ 2 ].toLowerCase(), what ] ] : [];
}

// The text properties a box hands down to the words inside it.
export const INHERITED = new Set( [ 'color', 'font-family', 'font-size', 'font-style', 'font-weight', 'letter-spacing', 'line-height', 'text-transform' ] );
// The inline declarations that state a setting's property: the property itself, and the shorthands and longhands that set it.
const STATED_BY = {
	padding: /^padding(?:-(?:top|right|bottom|left))?$/,
	'padding-block': /^padding(?:-(?:top|bottom|block))?$/,
	margin: /^margin(?:-(?:top|right|bottom|left))?$/,
	'margin-block': /^margin(?:-(?:top|bottom|block))?$/,
	'border-radius': /^border(?:-(?:top|bottom)-(?:left|right))?-radius$/,
	'background-color': /^background(?:-color)?$/,
	'border-color': /^border(?:-(?:top|right|bottom|left))?(?:-color)?$/,
	gap: /^(?:column-|row-)?gap$/,
	'min-height': /^(?:min-)?height$/,
	'border-width': /^border(?:-(?:top|right|bottom|left))?(?:-width)?$/,
	'font-family': /^font(?:-family)?$/,
};
const statedBy = ( prop ) => STATED_BY[ prop ] ?? new RegExp( `^${ prop }$` );
const declarations = ( e ) => String( e?.attrs?.style ?? '' ).split( ';' ).map( ( d ) => /^\s*([a-z-]+)\s*:\s*(.+?)\s*$/i.exec( d ) ).filter( Boolean ).map( ( m ) => [ m[ 1 ].toLowerCase(), m[ 2 ] ] );
// A box shorthand's four sides (`13px 10px` is 13px top and bottom, 10px left and right).
const sidesOf = ( v ) => {
	const [ top, right = top, bottom = top, left = right ] = String( v ).trim().split( /\s+/ );
	return { top, right, bottom, left };
};

// A declared value in the form the browser computes it, which the shared part reader reads: a unitless line height and an em length
// (a letter spacing, a padding) in px at the part's font size. Any other value is kept as written.
function computed( p, v, styles ) {
	const size = px( styles[ 'font-size' ] );
	if ( 'line-height' === p && /^[\d.]+$/.test( v ) && size ) {
		return `${ Number( v ) * size }px`;
	}
	const em = /^(-?[\d.]+)em$/.exec( v );
	return em && size ? `${ Number( em[ 1 ] ) * size }px` : v;
}

// A located part's style in the shape the shared part reader takes (fill-part-look.mjs::primitive), and whether the drawer copy states
// a property: the computed values the inventory records at the drawer's width (lib/skeleton-inventory.mjs::RESOLVED); a property it does
// not record (a font family, a gap, a margin) from the element's own inline declaration, or for a text property from the nearest inline
// declaration on an ancestor inside the copy (`top`). Only a stated property is the copy's look: one the layout or the page above the
// copy gives is the drawer's own, and a setting written from it would replace the block's default with the layout's accident.
// `at` is the width the computed values are read at (the drawer's phone width unless told: the drawer menu's tablet tier reads 768).
export function partStyle( e, byKey, top, at = AT ) {
	const styles = { ...( e.resolved?.[ at ] ?? {} ) };
	const own = declarations( e );
	const stated = new Set( own.map( ( [ p ] ) => p ) );
	const fill = ( p, v ) => p in styles || ( styles[ p ] = computed( p, v, styles ) );
	for ( const [ p, v ] of own ) {
		styles[ `decl:${ p }` ] = v;
		fill( p, v );
		if ( 'padding' === p || 'margin' === p ) {
			Object.entries( sidesOf( v ) ).forEach( ( [ side, len ] ) => fill( `${ p }-${ side }`, len ) );
		}
		if ( 'border-radius' === p ) {
			const { top: tl, right: tr, bottom: br, left: bl } = sidesOf( v.split( '/' )[ 0 ] );
			Object.entries( { 'top-left': tl, 'top-right': tr, 'bottom-right': br, 'bottom-left': bl } ).forEach( ( [ c, len ] ) => fill( `border-${ c }-radius`, len ) );
		}
		if ( 'gap' === p ) {
			const [ row, column = row ] = v.trim().split( /\s+/ );
			fill( 'row-gap', row );
			fill( 'column-gap', column );
		}
	}
	for ( let x = e !== top ? byKey.get( e.parentKey ) : null; x; x = x === top ? null : byKey.get( x.parentKey ) ) {
		for ( const [ p, v ] of declarations( x ) ) {
			if ( INHERITED.has( p ) && ! stated.has( p ) ) {
				stated.add( p );
				fill( p, v );
			}
		}
	}
	return { styles, states: ( prop ) => [ ...stated ].some( ( p ) => statedBy( prop ).test( p ) ) };
}

// The properties placedLook reads. A block-axis pair (padding-block, margin-block) is one length: its top side, where the bottom agrees.
const READ = new Set( [ 'color', 'background-color', 'border-color', 'font-family', 'font-size', 'font-style', 'font-weight', 'letter-spacing', 'line-height', 'text-transform', 'padding', 'margin', 'border-radius', 'gap', 'min-height', 'box-shadow', 'padding-block', 'margin-block' ] );
function partValue( prop, row, styles ) {
	const axis = /^(padding|margin)-block$/.exec( prop );
	if ( axis ) {
		const [ t, b ] = [ px( styles[ `${ axis[ 1 ] }-top` ] ), px( styles[ `${ axis[ 1 ] }-bottom` ] ) ];
		return null != t && t === b ? { prop: `${ axis[ 1 ] }-top`, value: t } : null;
	}
	return { prop, value: primitive( prop, styles, row ) };
}

// The block's settings from the framework database, once per database handle.
const rowsByDb = new WeakMap();
export function panelRows( db, block = 'sgs/mega-panel' ) {
	if ( ! db ) {
		return { rows: [], names: new Set() };
	}
	rowsByDb.has( db ) || rowsByDb.set( db, blockRows( block, db ) );
	return rowsByDb.get( db );
}

// Every drawer setting the framework database places on a located part (block_attributes css_element, no state; `parts` maps a part to
// its draft elements, tried in order) that no read above wrote, read where the copy states its property and written in the setting's own
// form (fill-part-look.mjs::toSetting: a palette slug, a font preset, a number with its unit). { writes: [ [ setting, value, what ] ],
// refused: [ why ] }: a value the setting cannot hold (four different sides in a one-length setting) is refused with the reason.
export function placedLook( { parts, rows, names, snapshot, byKey, top, written, claimed = [] } ) {
	const writes = [];
	const refused = [];
	for ( const row of rows ) {
		const prop = String( row.css_property ?? '' ).split( ',' ).map( ( p ) => p.trim() ).find( ( p ) => READ.has( p ) );
		if ( ! prop || row.css_state || ! parts[ row.css_element ] || written.has( row.attr_name ) || ! /^drawer/.test( row.attr_name ) ) {
			continue;
		}
		const el = parts[ row.css_element ].filter( Boolean ).find( ( e ) => partStyle( e, byKey, top ).states( prop ) );
		if ( ! el ) {
			continue;
		}
		const read = partValue( prop, row, partStyle( el, byKey, top ).styles );
		if ( null == read?.value ) {
			continue;
		}
		const set = toSetting( { ...row, css_property: read.prop }, read.value, { names, snapshot, log: [] } );
		if ( set.why ) {
			refused.push( `${ row.attr_name }: ${ set.why } (${ el.key })` );
			continue;
		}
		if ( null == set.value || '' === set.value ) {
			continue;
		}
		const what = `${ el.key } ${ prop }`;
		claimed.push( { key: el.key, prop } );
		writes.push( [ row.attr_name, set.value, what ] );
		written.add( row.attr_name );
		Object.entries( set.extra ?? {} ).forEach( ( [ attr, value ] ) => written.has( attr ) || ( writes.push( [ attr, value, what ] ), written.add( attr ) ) );
	}
	return { writes, refused };
}

// The widths the drawer copy is drawn at (the tablet and mobile tiers).
const DRAWER_WIDTHS = [ '768', AT ];

// The free space between two boxes of the draft's drawer copy, one above the other: the lower box's top less the upper box's bottom
// at one width, whichever of the lower box's margin, the upper box's margin or the parent's gap makes it. Null where the boxes are not
// read at that width or the lower one is not below the upper one (the two sit side by side).
export function spaceBetween( upper, lower, width ) {
	const a = upper?.box?.[ width ];
	const b = lower?.box?.[ width ];
	if ( ! a || ! b || b.x >= a.x + a.w || a.x >= b.x + b.w ) {
		return null;
	}
	const space = b.y - ( a.y + a.h );
	return space < -0.5 ? null : Math.round( space * 100 ) / 100;
}

// The drawer copy's `drawerCardSpacing`: the space between the feature card and the link group beside it in the column (below the
// card when the draft draws it first, above it when last), read from the boxes at both drawer widths. One value serves both widths:
// where they differ, `refuse` says why and nothing is written. `value` is absent for no space (under half a pixel), and for a card and group that are not
// stacked at both widths (side by side, or a box the inventory did not read), which have no space between them to hold.
export function cardSpacing( { card, group, cardFirst } ) {
	const [ upper, lower ] = cardFirst ? [ card, group ] : [ group, card ];
	const spaces = DRAWER_WIDTHS.map( ( w ) => spaceBetween( upper, lower, w ) );
	if ( spaces.some( ( v ) => null == v ) ) {
		return {};
	}
	if ( Math.abs( spaces[ 0 ] - spaces[ 1 ] ) > PX_TOL ) {
		return { refuse: `the space between the card and the link group is ${ spaces[ 0 ] }px at ${ DRAWER_WIDTHS[ 0 ] } and ${ spaces[ 1 ] }px at ${ DRAWER_WIDTHS[ 1 ] }, and the setting holds one value` };
	}
	return spaces[ 1 ] >= PX_TOL ? { value: `${ spaces[ 1 ] }px` } : {};
}

// The settings the draft's drawer panel copy paints: [ [ setting, value, what ] ]. `rows`/`names`: the panel block's settings from the
// framework database (panelRows); without them only the named reads run. `refused` collects placedLook's refusals; `claimed` collects
// { key, prop } for each CSS property of an element of the copy that a setting paints (the setting's row in the framework database
// names the part and the property): every setting written here, and every drawer setting the panel already holds (`panelAttrs`, its saved
// attributes), so a block's own tier never paints the same property again.
export function drawerLook( { panelCopy, tree, nodes, panel, snapshot, records = null, rows = [], names = new Set(), refused = [], claimed = [], panelAttrs = {} } ) {
	const { byKey, below } = tree;
	const inside = below( panelCopy );
	const out = [];
	const unclaimed = new Set();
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
	const leaves = row ? worded( below( row ) ) : [];
	const num = leaves.find( ( e ) => /^\d+$/.test( String( e.words ).trim() ) );
	const [ label, desc ] = leaves.filter( ( e ) => e !== num );
	if ( row ) {
		// The row's height: its own min-height where it holds one, else the height it draws.
		const high = ( prop ) => ( px( row.resolved?.[ AT ]?.[ prop ] ) > 0 ? row.resolved[ AT ][ prop ] : null );
		add( 'drawerLinkMinHeight', high( 'min-height' ) ?? high( 'height' ), `${ row.key } row height` );
		num && add( 'drawerLinkNumColour', hex( inkOf( num, byKey ) ), `${ num.key } number` );
		num && sizeRows( 'drawerLinkNum', num, `${ num.key } number` ).forEach( ( row ) => add( ...row ) );
		num && add( 'drawerLinkNumFontWeight', num.resolved?.[ AT ]?.[ 'font-weight' ], `${ num.key } number` );
		label && add( 'drawerLinkLabelColour', hex( inkOf( label, byKey ) ), `${ label.key } label` );
		label && sizeRows( 'drawerLinkLabel', label, `${ label.key } label` ).forEach( ( row ) => add( ...row ) );
		desc && add( 'drawerLinkDescColour', hex( inkOf( desc, byKey ) ), `${ desc.key } line` );
		desc && sizeRows( 'drawerLinkDesc', desc, `${ desc.key } line` ).forEach( ( row ) => add( ...row ) );
	}
	// The feature card: its ground, and the colour of its last line of words outside a link inside it (the description under
	// the title, not a call-to-action's words).
	const card = at( own( 'sgs/mega-aside' ) )?.find( ground );
	const linked = ( e ) => {
		for ( let x = byKey.get( e.parentKey ); x && x !== card; x = byKey.get( x.parentKey ) ) {
			if ( 'a' === x.tag ) {
				return true;
			}
		}
		return 'a' === e.tag && e !== card;
	};
	const last = card ? worded( below( card ) ).filter( ( e ) => ! linked( e ) ).at( -1 ) : undefined;
	if ( card ) {
		add( 'drawerCardBg', hex( ground( card ).colour ), `${ card.key } ground` );
		last && add( 'drawerCardDescColour', hex( inkOf( last, byKey ) ), `${ last.key } description` );
	}
	// The card's link drawn as a filled button (its own ground, the words on it), or, on a card that is one link, as a filled box with no
	// words outside the picture (an arrow in a gold circle): the drawer paints that link's ground and words or arrow in its own colours; the
	// button's shape (padding, corners) is the button's own tiers (lib/apply-chrome-drawer-grid.mjs::drawerButtonRule).
	// A box in the picture's frame (the picture itself, an overlay or badge beside it) is part of the picture, not the link.
	const pictured = ( e ) => {
		for ( let x = e; x && x !== card; x = byKey.get( x.parentKey ) ) {
			if ( [ x, ...below( x ) ].some( ( c ) => MEDIA.test( c.tag ) ) ) {
				return true;
			}
		}
		return false;
	};
	const link = card && ( below( card ).find( ( e ) => 'a' === e.tag && String( e.words ?? '' ).trim() && ground( e )?.colour )
		?? ( 'a' === card.tag ? below( card ).find( ( e ) => wordless( e, below ) && ground( e )?.colour && ! pictured( e ) ) : undefined ) );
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
	// The setting's database row names the card, but it sizes the photo inside the frame (the fill media box), not the frame, which keeps
	// its own height: the photo takes the claim.
	const photo = held && below( frame ).find( ( c ) => MEDIA.test( c.tag ) );
	photo && ( claimed.push( { key: photo.key, prop: 'height' }, { key: photo.key, prop: 'min-height' } ), unclaimed.add( 'drawerCardMediaHeight' ) );
	// The feature card's place: the draft drawing it before the panel's first link group lifts it above the groups (the drawer
	// copy keeps the panel post's own order unless told).
	const firstAt = ( block ) => inside.indexOf( at( own( block ) )?.[ 0 ] );
	firstAt( 'sgs/mega-aside' ) >= 0 && firstAt( 'sgs/mega-group' ) > firstAt( 'sgs/mega-aside' ) && add( 'drawerAsideOrder', 'first', 'the feature card before the link groups' );
	// The space between the card and the group beside it, which the draft makes with the group's margin (a link list a few pixels under the
	// card), the card's or the panel's gap: the mega group has no margin setting, so the card's spacing holds it.
	const cardEl = at( own( 'sgs/mega-aside' ) )?.[ 0 ];
	const groupEl = at( own( 'sgs/mega-group' ) )?.[ 0 ];
	if ( cardEl && groupEl ) {
		const spacing = cardSpacing( { card: cardEl, group: groupEl, cardFirst: firstAt( 'sgs/mega-aside' ) < firstAt( 'sgs/mega-group' ) } );
		spacing.value && add( 'drawerCardSpacing', spacing.value, `${ groupEl.key } sits ${ spacing.value } from ${ cardEl.key }` );
		spacing.refuse && refused.push( `drawerCardSpacing: ${ spacing.refuse }` );
	}
	// The feature card's layout: a picture box as wide as the card with the card's tag laid over it, and its link drawn as a
	// round box holding no words (an icon in a circle), is the stacked card with its tag over the photo.
	const aside = at( own( 'sgs/mega-aside' ) )?.[ 0 ];
	aside && stackedOverlay( aside, below ) && add( 'drawerCardLayout', 'stacked-overlay', `${ aside.key } picture with its tag over it, round link` );
	// The card's tag: the worded element laid over its picture. Its corners, when all four are alike (a pill is 999px).
	// The card's pieces as the skeleton names them (a node's `slot`: `media + tag`, `title, desc, arrow`, `tag`, `cta`): the words of the
	// node holding a named piece.
	const asideNode = own( 'sgs/mega-aside' );
	const slotWords = ( piece ) => ( asideNode ? nodes.slice( asideNode.index + 1, asideNode.last + 1 ) : [] )
		.filter( ( n ) => String( n.slot ?? '' ).split( /\s*[,+]\s*/ ).includes( piece ) )
		.flatMap( ( n ) => at( n ) ?? [] ).flatMap( ( e ) => worded( [ e, ...below( e ) ] ) );
	const tag = aside && ( below( aside ).find( ( e ) => ! wordless( e, below ) && /^(?:absolute|fixed)$/.test( declared( e.attrs?.style, 'position' ) ?? '' ) ) ?? slotWords( 'tag' )[ 0 ] );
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
	// A link row that ends in a drawing and no words (an arrow) draws the block's row arrow, in the colour of the drawing's words faded by
	// the opacity the drawing's box states (`opacity: var(--la, .4)` is 0.4 at rest).
	const end = row && inside.filter( ( e ) => e.parentKey === row.key ).at( -1 );
	if ( end && wordless( end, below ) && [ end, ...below( end ) ].some( ( e ) => e.drawnLead || 'svg' === e.tag ) ) {
		add( 'drawerLinkTrailingIcon', 'arrow', `${ end.key } a drawing at the row's end` );
		const ink = parseColour( inkOf( end, byKey ) ?? '' );
		const fade = Number( /^(?:var\([^,]+,\s*)?([\d.]+)\)?$/.exec( declared( end.attrs?.style, 'opacity' ) ?? '' )?.[ 1 ] ?? 1 );
		ink && add( 'drawerLinkTrailingColour', hex( toHex( { ...ink, a: ink.a * fade } ) ), `${ end.key } arrow colour` );
	}
	// The card's title: the first words of the piece the skeleton names its title, outside the tag.
	const title = slotWords( 'title' ).find( ( e ) => e !== tag );
	// The rest of each part's look the framework database places on it, where the copy states it: the card's padding and gap sit on
	// the box that holds its words, so the card is read, then that box.
	const body = title && ( () => {
		for ( let x = byKey.get( title.parentKey ); x && x !== card; x = byKey.get( x.parentKey ) ) {
			if ( declarations( x ).some( ( [ p ] ) => /^(?:padding|gap)/.test( p ) ) ) {
				return x;
			}
		}
		return null;
	} )();
	const parts = {
		group: [ group ], drawer: [ shell ], drawerLinks: [ row ], drawerLinkNumber: [ num ], drawerLinkLabel: [ label ], drawerLinkDesc: [ desc ],
		drawerCard: [ card, body ], drawerCardTag: [ tag ], drawerCardTitle: [ title ], drawerCardDesc: [ last ], drawerCardLink: [ link ], drawerTiles: [ tile ],
	};
	// The properties the reads above paint: each written setting's database row names the part it paints and the CSS property.
	const rowOf = new Map( rows.map( ( r ) => [ r.attr_name, r ] ) );
	for ( const attr of [ ...out.map( ( [ a ] ) => a ), ...Object.keys( panelAttrs ).filter( ( a ) => /^drawer/.test( a ) ) ].filter( ( a ) => ! unclaimed.has( a ) ) ) {
		const row = rowOf.get( attr );
		const el = row && parts[ row.css_element ]?.find( Boolean );
		el && String( row.css_property ?? '' ).split( ',' ).map( ( p ) => p.trim() ).filter( Boolean ).forEach( ( prop ) => claimed.push( { key: el.key, prop } ) );
	}
	const placed = placedLook( { parts, rows, names, snapshot, byKey, top: panelCopy, written: new Set( out.map( ( [ attr ] ) => attr ) ), claimed } );
	placed.writes.forEach( ( w ) => add( ...w ) );
	refused.push( ...placed.refused );
	return out;
}

// The ground and space between a drawer row and its panel's shell. The draft's accordion row (the nearest ancestor of the panel
// copy repeated by the menu's loop) holds the panel through boxes of its own (an opening grid, a clip, a padded body) before the
// shell paints; the drawer menu draws that stretch as its sub-list (`__submenu`) and the mega item's body (`__mega-body`), which
// paint the menu's sub-list ground and default padding unless told. The sub-list takes the chain's ground (none paints one:
// transparent) and no padding, and the body the chain's padding summed side by side, so the shell sits where the draft's does.
// `carried`: the draft template numbers a drawer-only version of a panel draws itself (lib/mega-drawer-version.mjs): a box of the chain
// that version holds is printed inside the body, so the body adds neither its ground nor its padding again.
export function drawerBody( { panelCopy, tree, carried = new Set() } ) {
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
	const own = chain.filter( ( e ) => ! carried.has( templateOf( e.key ) ) );
	const paint = own.map( ground ).find( Boolean );
	// A side summed in px; a side some box pads in another unit has no sum.
	const sums = SIDES.map( ( s ) => own.map( ( e ) => px( e.resolved?.[ AT ]?.[ `padding-${ s }` ] ?? '0px' ) ).reduce( ( t, n ) => ( null == t || null == n ? null : t + n ), 0 ) );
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

// The template number of a draft element key (`Root/135#2` -> "135").
const templateOf = ( key ) => /\/(\d+)#\d+$/.exec( String( key ) )?.[ 1 ] ?? null;

// The drawer menu's sub-list and mega body, read from the drawer skeleton's first panel copy (every row's panel is one template).
function drawerBodyRule( ctx ) {
	const nodes = ctx.skeleton?.find( ( s ) => s.nodes.some( ( n ) => 'sgs/nav-drawer' === n.b ) )?.nodes;
	const panel = nodes?.find( ( n ) => 'sgs/mega-panel' === n.b );
	const tree = panel && treeOf( ctx.clientData?.inventory ?? [] );
	const panelCopy = tree?.byKey.get( `Root/${ panel.lo }#0` );
	if ( ! panelCopy ) {
		return [];
	}
	return drawerBody( { panelCopy, tree, carried: ctx.clientData?.drawerCarried } ).map( ( [ attr, value, what ] ) => settle( { prop: attr, why: `${ ctx.target.tpl } the draft's drawer row paints ${ attr } ${ JSON.stringify( value ) } (${ what })`, saved: ctx.saved, writes: [ { attr, value: 'submenuBg' === attr ? ( colourValue( value, ctx.snapshot ) ?? value ) : value } ] } ) );
}

// The drawer skeleton's node for the panel a mega surface owns, and the draft's drawer copy of it: { nodes, panel, tree, order,
// panelCopy (null when the draft's drawer holds none) }, or null when the surface owns no drawer panel, or the draft draws its drawer
// copy as code of its own (lib/mega-drawer-version.mjs): the clone then carries that copy as a drawer-only version in the panel and
// writes no `drawer*` setting for it, so every rule that reads the copy through here (look, hide, grid, tiers) stands down.
export function ownCopy( ctx ) {
	const nodes = ctx.skeleton?.find( ( s ) => s.nodes.some( ( n ) => 'sgs/nav-drawer' === n.b ) )?.nodes;
	const panel = nodes && ownPanel( nodes, ctx.surface );
	if ( ! panel || 'separate' === drawerCopyVersion( { skeleton: ctx.skeleton, surface: ctx.surface, nodes, panel } ).version ) {
		return null;
	}
	const tree = treeCached( ctx.clientData?.inventory ?? [] );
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
	const refused = [];
	const looks = drawerLook( { panelCopy, tree, nodes, panel, snapshot: ctx.snapshot, records: ctx.recordsIndex, ...panelRows( ctx.db ), refused } ).map( ( [ attr, value, what, merge ] ) => settle( { prop: attr, why: `${ ctx.target.tpl } the draft's drawer panel ${ panelCopy.key } paints ${ attr } ${ JSON.stringify( value ) } (${ what })`, saved: ctx.saved, writes: [ { attr, value, ...( merge ? { merge } : {} ) } ] } ) );
	return [ ...looks, ...refused.map( ( why ) => ( { status: 'no-setting', prop: why.split( ':' )[ 0 ], why: `${ ctx.target.tpl } the draft's drawer panel ${ panelCopy.key }: ${ why }` } ) ) ];
}

// A desktop text block of a mega panel the draft's drawer copy of that panel draws no counterpart for: the clone's drawer shows the
// panel post's blocks at every width, so such a block would show there too. The counterpart is an element of the copy with the same
// words: the node's own element when it sits in the copy (same template key), or the element the draft's drawer draws for the same
// text. Only a worded text block is judged: a container or a button is carried by the drawer's own nodes, never hidden for lacking a match.
const TEXT_BLOCKS = new Set( [ 'sgs/label', 'sgs/text', 'sgs/heading' ] );
export const wordsOf = ( e ) => String( e?.words ?? '' ).trim().replace( /\s+/g, ' ' ).toLowerCase();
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
