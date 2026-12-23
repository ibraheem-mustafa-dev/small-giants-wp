// Chrome rules, hover looks the draft's records state: the drawer's row shift and caret glow (sgs/nav-drawer-menu), the drawer
// panel's text shift, card lift and tilt (sgs/mega-panel), and the footer list's text shift (sgs/icon-list). Every value is the
// record's own `to`; a record that is absent leaves the setting alone.
import { reachOf } from './apply-skeleton.mjs';
import { INDENT_PROPS } from './fill-state-motion.mjs';
import { paddingBox, staticStyle, templateOfRecord } from './motion-behaviour-settings.mjs';
import { hoverTo, recordsOf, rotation, scaleOf, settle, translate } from './apply-chrome-records.mjs';
import { rowIndentOff } from './apply-chrome-rows.mjs';
import { singleShadow } from './apply-chrome-cards.mjs';
import { asideCard, ownPanel } from './apply-chrome-aside.mjs';
import { separateDrawerCopy } from './mega-drawer-version.mjs';
import { parseColour, toHex } from './normalise.mjs';
import { hoverShadowWrites } from './shadow-setting.mjs';

const GLOW = /^(.*?)\s+((?:rgba?|hsla?)\([^)]*\)|#[0-9a-f]{3,8})$/i;

// The start padding a hover rule changes on a draft row, as the label's shift: the rule's `padding-left` (or `padding-inline-start`)
// less the row's resting start padding, both read from the draft's template element (the record's own `padding` look carries no
// value). The draft's row keeps its end content (the arrow, the badge) where it is, as the label shift does. Returns
// { px, record, records } (`records`: every hover record that states the same change), { gap } when a length is not px, or null.
function startPaddingShift( ctx, records ) {
	const found = [];
	for ( const record of records.filter( ( r ) => 'hover' === r.trigger?.type ) ) {
		const element = templateOfRecord( record, ctx )?.element;
		const hover = ( element?.pseudo?.hover?.static || [] ).find( ( [ name ] ) => INDENT_PROPS.includes( name ) );
		if ( ! hover ) {
			continue;
		}
		const to = paddingBox( hover[ 1 ] )?.top;
		const rest = INDENT_PROPS.map( ( name ) => staticStyle( element, name ) ).find( Boolean ) ?? paddingBox( staticStyle( element, 'padding' ) ?? '0' )?.left ?? '0px';
		const from = paddingBox( rest )?.top;
		if ( undefined === to || undefined === from ) {
			return { gap: `${ record.id } changes the start padding to ${ hover[ 1 ] } from ${ rest }: the row shift takes px lengths`, record };
		}
		found.push( { px: parseFloat( to ) - parseFloat( from ), record } );
	}
	const first = found.find( ( f ) => 0 !== f.px );
	return first ? { px: first.px, record: first.record, records: found.filter( ( f ) => f.px === first.px ).map( ( f ) => f.record ) } : null;
}

// What the draft's hover records say of a drawer row: the label's slide (`px`: a translateX, else a change of the start padding;
// `shift.records`: the records that state it, the first one named in the write) and the caret circle's single glow. `gap` names a
// start-padding change the shift cannot take.
function drawerReads( ctx ) {
	const records = recordsOf( ctx );
	const slide = hoverTo( records, 'transform' );
	const glow = hoverTo( records, 'box-shadow' );
	const slidePx = slide ? translate( slide.value ) : null;
	const padded = null === slidePx ? startPaddingShift( ctx, records ) : null;
	const px = slidePx ?? padded?.px ?? null;
	const shift = null !== slidePx ? { records: [ slide.record ] } : null !== px ? { records: padded.records } : null;
	return { shift, px, gap: padded?.gap, glow, parts: glow && singleShadow( glow.value ) && GLOW.exec( glow.value ) };
}

function drawerMenu( ctx ) {
	const out = [];
	const { shift, px, gap, glow, parts } = drawerReads( ctx );
	gap && out.push( { status: 'no-setting', prop: 'itemPaddingShiftHover', why: `${ ctx.target.tpl } ${ gap }` } );
	if ( null !== px && null !== shift ) {
		out.push( settle( { prop: 'itemPaddingShiftHover', why: `${ ctx.target.tpl } row text shifts ${ px }px on hover (${ shift.records[ 0 ].id })`, saved: ctx.saved, writes: [ { attr: 'itemPaddingShiftHover', value: `${ px }px` } ], record: shift.records[ 0 ].id, state: 'hover' } ) );
	}
	if ( parts ) {
		out.push( settle( { prop: 'caretBoxShadowHover', why: `the caret circle takes a ${ parts[ 1 ] } glow on hover (${ glow.record.id })`, saved: ctx.saved, writes: [ { attr: 'caretBoxShadowHover', value: parts[ 1 ] }, { attr: 'caretBoxShadowColourHover', value: parts[ 2 ] } ], record: glow.record.id, state: 'hover' } ) );
	}
	return out;
}

// The drawer reuses the mega posts: a panel's rows, aside card, sector cards and arrows hover in the drawer as the drawer's skeleton
// surface records them. Its mega-aside and mega-group nodes name which records belong to the aside and which to the rows or cards;
// the panel's own content (an aside block, or none) says which of them it draws.
// The skeleton surface that holds the nav drawer: the one whose mega-panel renders inside it.
const drawerNodes = ( skeleton ) => skeleton?.find( ( s ) => s.nodes.some( ( n ) => 'sgs/nav-drawer' === n.b ) )?.nodes;
const hovers = ( records ) => records.filter( ( r ) => 'hover' === r.trigger?.type );
const describes = ( r, re ) => re.test( r.element?.description ?? '' );

function megaPanel( ctx ) {
	const nodes = drawerNodes( ctx.skeleton );
	// A drawer copy the draft draws as code of its own is a drawer-only version in the panel (lib/mega-drawer-version.mjs): its hover
	// looks are that version's own settings, and the panel's `drawer*` hover settings are not written for it.
	if ( ! nodes || separateDrawerCopy( ctx ) ) {
		return [];
	}
	const within = ( block ) => nodes.filter( ( n ) => block === n.b ).flatMap( ( n ) => reachOf( nodes, n ) );
	const named = ( ids ) => hovers( recordsOf( { target: { owns: ids, tpl: ctx.target.tpl }, recordsIndex: ctx.recordsIndex } ) );
	const aside = named( within( 'sgs/mega-aside' ) );
	const group = named( within( 'sgs/mega-group' ) );
	// The draft draws link rows (and so the row arrow) only in a panel whose own drawer node holds a mega-group; a cards or brands panel has none.
	const own = ownPanel( nodes, ctx.surface );
	const ownRows = ! own || nodes.slice( own.index + 1, own.last + 1 ).some( ( n ) => 'sgs/mega-group' === n.b );
	const hasAside = Object.values( ctx.all?.blocks ?? {} ).some( ( b ) => 'sgs/mega-aside' === b.block );
	const out = hasAside ? asideCard( ctx, nodes ) : [];
	const add = ( prop, value, record ) => out.push( settle( { prop, why: `${ ctx.target.tpl } ${ prop } ${ value } from the drawer's ${ record.id }`, saved: ctx.saved, writes: [ { attr: prop, value } ], record: record.id, state: 'hover' } ) );
	const pick = ( list, re, axis ) => {
		for ( const r of list.filter( ( x ) => ! re || describes( x, re ) ) ) {
			const t = hoverTo( [ r ], 'transform' );
			if ( t && null !== ( 'rot' === axis ? rotation( t.value ) : translate( t.value, axis ) ) ) {
				return { r, t };
			}
		}
		return null;
	};
	const text = pick( group, /\.label/, 'X' );
	text && add( 'drawerLinkTextShiftHover', translate( text.t.value ), text.r );
	text && out.push( ...rowIndentOff( { all: ctx.all, shift: translate( text.t.value ), record: text.r.id } ) );
	const lift = hasAside ? pick( aside, null, 'Y' ) : pick( group.filter( ( r ) => /^a\b/.test( r.element?.description ?? '' ) ), null, 'Y' );
	lift && add( 'drawerCardHoverLift', Math.abs( translate( lift.t.value, 'Y' ) ), lift.r );
	const tilt = hasAside ? null : pick( group.filter( ( r ) => /^a\b/.test( r.element?.description ?? '' ) ), null, 'rot' );
	tilt && add( 'drawerCardHoverRotate', rotation( tilt.t.value ), tilt.r );
	const arrow = pick( hasAside ? aside : group, /^span \{\{ arrowIcon \}\}$/, 'X' );
	arrow && add( 'drawerCardLinkShiftHover', translate( arrow.t.value ), arrow.r );
	const fade = ownRows && group.find( ( r ) => describes( r, /arrowIcon/ ) && hoverTo( [ r ], 'opacity' ) );
	if ( fade && ! hoverTo( [ fade ], 'color' ) ) {
		// The record gives opacity only: the arrow keeps its own colour (the row's text colour, or the colour set for it) and reaches full opacity,
		// so a resting colour that carries the arrow's fade (`#2C3E5066`) is kept without it.
		const rest = ctx.saved.drawerLinkTrailingColour || ctx.saved.drawerLinkLabelColour;
		const faded = rest && parseColour( rest );
		const keep = faded && faded.a < 1 ? toHex( { ...faded, a: 1 } ) : rest;
		if ( keep ) {
			const writes = [ ...( 'arrow' === ctx.saved.drawerLinkTrailingIcon ? [] : [ { attr: 'drawerLinkTrailingIcon', value: 'arrow' } ] ), { attr: 'drawerLinkTrailingColourHover', value: keep } ];
			out.push( settle( { prop: 'drawerLinkTrailingColourHover', why: `${ ctx.target.tpl } the row arrow goes from 40% to full opacity on hover (${ fade.id }) in its own colour ${ keep }`, saved: ctx.saved, writes, record: fade.id, state: 'hover' } ) );
		} else {
			// The draft's row has an arrow: it is drawn even where its hover colour has no value to keep it at.
			out.push( settle( { prop: 'drawerLinkTrailingIcon', why: `${ ctx.target.tpl } the draft's link rows end in an arrow (${ fade.id })`, saved: ctx.saved, writes: [ { attr: 'drawerLinkTrailingIcon', value: 'arrow' } ], record: fade.id, state: 'hover' } ) );
			out.push( { status: 'no-setting', prop: 'drawerLinkTrailingColourHover', why: `${ fade.id } gives the row arrow's opacity only and the saved panel holds no row text colour to keep it at` } );
		}
	}
	out.push( ...tileBorder( ctx, nodes, own ) );
	return out;
}

// A gallery's tile in the panel's drawer copy turns its border to the colour the draft's drawer tile hover names (the tile record
// holds a scale and a border-colour), through the panel's drawer-only setting; the gallery's own hover colour stays the desktop's.
function tileBorder( ctx, nodes, own ) {
	if ( ! Object.values( ctx.all?.blocks ?? {} ).some( ( b ) => 'sgs/gallery' === b.block ) ) {
		return [];
	}
	const panels = own ? [ own ] : nodes.filter( ( n ) => 'sgs/mega-panel' === n.b );
	// Only a gallery drawn inside the panel has tiles the panel's setting governs; its tile is a record on that gallery's own draft ids.
	const owns = panels.flatMap( ( p ) => nodes.slice( p.index + 1, p.last + 1 ).filter( ( n ) => 'sgs/gallery' === n.b ).flatMap( ( g ) => reachOf( nodes, g ) ) );
	const tile = owns.length && hovers( recordsOf( { target: { owns, tpl: ctx.target.tpl }, recordsIndex: ctx.recordsIndex } ) ).find( ( r ) => hoverTo( [ r ], 'border-color' ) && scaleOf( hoverTo( [ r ], 'transform' )?.value ) );
	const colour = tile && hoverTo( [ tile ], 'border-color' ).value;
	return colour ? [ settle( { prop: 'drawerTileBorderColourHover', why: `${ ctx.target.tpl } the gallery tile border turns ${ colour } on hover in the drawer (${ tile.id })`, saved: ctx.saved, writes: [ { attr: 'drawerTileBorderColourHover', value: colour } ], record: tile.id, state: 'hover' } ) ] : [];
}

// A brand tile's hover in the drawer: scale and shadow have gallery settings; the lift and border go through sgsMotion hover on
// the gallery's item part (the motion family), not a gallery attribute.
function gallery( ctx ) {
	const nodes = drawerNodes( ctx.skeleton );
	if ( ! nodes ) {
		return [];
	}
	const panel = nodes.find( ( n ) => 'sgs/mega-panel' === n.b );
	const tile = hovers( recordsOf( { target: { owns: reachOf( nodes, panel ), tpl: ctx.target.tpl }, recordsIndex: ctx.recordsIndex } ) ).find( ( r ) => hoverTo( [ r ], 'border-color' ) && scaleOf( hoverTo( [ r ], 'transform' )?.value ) );
	if ( ! tile ) {
		return [];
	}
	const scale = scaleOf( hoverTo( [ tile ], 'transform' ).value );
	const tileShadow = hoverTo( [ tile ], 'box-shadow' )?.value ?? '';
	const names = new Set( ctx.db.prepare( 'SELECT attr_name FROM block_attributes WHERE block_slug = ?' ).all( ctx.block ).map( ( r ) => r.attr_name ) );
	const shadow = singleShadow( tileShadow ) ? hoverShadowWrites( { saved: ctx.saved, attr: 'shadowHover', names, value: tileShadow } ) : { writes: [] };
	const writes = [ { attr: 'scaleHover', value: String( scale ) }, ...shadow.writes ];
	const item = settle( { prop: 'scaleHover', why: `${ ctx.target.tpl } tile scales ${ scale }${ shadow.writes.length ? ' with a shadow' : '' } on hover (${ tile.id })`, saved: ctx.saved, writes, record: tile.id, state: 'hover' } );
	return shadow.noColour ? [ item, { status: 'no-setting', prop: 'tile hover shadow', state: 'hover', why: `${ tile.id } casts "${ tileShadow }": ${ shadow.noColour }` } ] : [ item ];
}

// The parts of a list whose sgsMotion hover layer moves the row's text (the link's text sits inside every one of them).
const TEXT_PARTS = [ 'root', 'item', 'item-link', 'item-text' ];
const movesText = ( saved ) => TEXT_PARTS.some( ( part ) => Object.keys( saved.sgsMotion?.elements?.[ part ]?.hover?.state?.values ?? {} ).some( ( k ) => /^translate/.test( k ) ) );

// A list item whose gap widens on hover, or whose link slides sideways on hover (translateX, no gap record): the text moves away from
// its bullet by the difference. A list whose own motion already holds that slide on its text parts (Fill's sgsMotion hover on the link,
// lib/fill-motion.mjs) is left to it: a second write would move the text twice.
function iconList( ctx ) {
	const gap = hoverTo( recordsOf( ctx ), 'gap' );
	const grow = gap && parseFloat( gap.value ) - parseFloat( gap.from );
	if ( Number.isFinite( grow ) && grow > 0 ) {
		return [ settle( { prop: 'itemTextShiftHover', why: `${ ctx.target.tpl } list text moves ${ grow }px from its bullet on hover (${ gap.record.id })`, saved: ctx.saved, writes: [ { attr: 'itemTextShiftHover', value: grow } ], record: gap.record.id, state: 'hover' } ) ];
	}
	const slide = hoverTo( recordsOf( ctx ), 'transform' );
	const px = slide && translate( slide.value );
	return null !== px && null !== slide && px > 0 && ! movesText( ctx.saved )
		? [ settle( { prop: 'itemTextShiftHover', why: `${ ctx.target.tpl } list text slides ${ px }px from its bullet on hover (${ slide.record.id })`, saved: ctx.saved, writes: [ { attr: 'itemTextShiftHover', value: px } ], record: slide.record.id, state: 'hover' } ) ]
		: [];
}

// The ids of the draft records a block's own hover rule above turns into its settings, whether or not those settings are saved
// yet. The item card rule (lib/apply-chrome-cards.mjs::itemCardHover) leaves them out: the drawer row's label slide is
// `itemPaddingShiftHover` (the label alone moves, the number stays in its column), and reading the same record again as the
// whole row's hover motion moved the number too.
export function claimedRecords( ctx ) {
	if ( ctx.target.slot || 'sgs/nav-drawer-menu' !== ctx.block ) {
		return [];
	}
	const { shift, px, glow, parts } = drawerReads( ctx );
	return [ ...( null !== px && null !== shift ? shift.records.map( ( r ) => r.id ) : [] ), parts ? glow.record.id : null ].filter( Boolean );
}

export function hoverRule( ctx ) {
	if ( ctx.target.slot ) {
		return [];
	}
	return { 'sgs/nav-drawer-menu': drawerMenu, 'sgs/mega-panel': megaPanel, 'sgs/gallery': gallery, 'sgs/icon-list': iconList }[ ctx.block ]?.( ctx ) ?? [];
}
