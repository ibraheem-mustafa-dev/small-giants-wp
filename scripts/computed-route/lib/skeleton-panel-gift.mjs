// The gift switch inside the basket panel (Spec 27 FR-30-17): where the draft's drawer or flyout draws a tick box that shows a note
// box, each basket block of the tree takes one working `sgs/gift-order` as an inner block, in place of the basket block's own gift box
// (data/part-look-modes.json `innerReplaces`). The switch is found and its words read as the basket page's and the buy box's are
// (lib/template-piece-gift.mjs::noteSwitches and switchWords, its settings the gift piece's `find.settings`); its look is part-look's
// surface `header-gift`, read in the draft's own open drawer, ticked and unticked.
//
// The panel is read in the component that draws the basket's trigger and in the component of each drawer, panel or modal the
// handoff's surfaces.json draws on every page. It is an element that stands over the page (a dialog, an aside, a fixed or absolute
// box), draws a loop beside the tick (the order's lines) and leads to the checkout, so a form's tick with a note box elsewhere is
// not the basket's. A tick inside a loop is one line's, not the order's. Exactly one switch places the block.
import fs from 'node:fs';
import path from 'node:path';
import { parseTemplate } from './shop-parts-read.mjs';
import { logicOf } from './shop-parts-logic.mjs';
import { ancestors, below, noteSwitches, switchWords } from './template-piece-gift.mjs';
import { giftSettings, offerBox, offerDraft, sideOfLines } from './site-build-cart-content.mjs';
import { GIFT } from './site-build-checkout-content.mjs';
import { treeNodes } from './template-piece-draft.mjs';
import { readDraftText } from '../../parity/lib/text-colour-ruling.mjs';

export const CART = 'sgs/cart';
const PANEL_MODES = [ 'drawer', 'flyout' ];
const OVERLAYS = [ 'drawer', 'panel', 'modal' ];

const attrOf = ( el, name ) => Object.entries( el.attrs || {} ).find( ( [ k ] ) => name === k.toLowerCase() )?.[ 1 ] ?? '';
const standsOver = ( el ) => [ 'aside', 'dialog' ].includes( el.tag ) || /^(dialog|alertdialog)$/.test( attrOf( el, 'role' ) ) || 'true' === attrOf( el, 'aria-modal' ) || /(^|;)\s*position:\s*(fixed|absolute)/i.test( attrOf( el, 'style' ) );
const checkoutControl = ( el ) => ( 'a' === el.tag || 'button' === el.tag ) && ( /check-?out/i.test( `${ attrOf( el, 'href' ) } ${ attrOf( el, 'onclick' ) }` ) || ( el.children || [] ).some( ( c ) => ! c.tag && /check\s?-?out/i.test( c.text ) ) );
const inLoop = ( el ) => ancestors( el ).some( ( a ) => 'sc-for' === a.tag );

// A basket panel: an element over the page that draws the order's lines in a loop and leads to the checkout. `apart`: an element
// whose own loop does not count.
const basketPanel = ( el, apart = null ) => {
	const inside = [ ...below( el ) ];
	return inside.some( ( c ) => 'sc-for' === c.tag && ! ( apart && ancestors( c ).includes( apart ) ) ) && inside.some( checkoutControl );
};

// The basket panel's gift switches in one component's source: [ { tick, area, box, panel, L } ].
export function panelSwitches( source ) {
	const all = [ ...below( parseTemplate( source ) ) ];
	const ticks = all.filter( ( el ) => 'input' === el.tag && 'checkbox' === String( el.attrs?.type || '' ).toLowerCase() && ! inLoop( el ) ).map( ( el ) => ( { key: el.tpl, el } ) );
	const found = noteSwitches( ticks, all );
	const L = found.length ? logicOf( source ) : null;
	return found.flatMap( ( s ) => {
		const panel = ancestors( s.box ).find( ( a ) => a.tag && standsOver( a ) );
		return panel && basketPanel( panel, s.box ) ? [ { ...s, panel, L } ] : [];
	} );
}

// The one-product offers the basket panels of one component's source draw, each read as the basket page's is
// (lib/site-build-cart-content.mjs::offerBox): [ { offer, gaps } ].
export function panelOffers( source ) {
	const panels = [ ...below( parseTemplate( source ) ) ].filter( ( el ) => el.tag && standsOver( el ) && basketPanel( el ) );
	if ( ! panels.length ) {
		return [];
	}
	const L = logicOf( source );
	const gaps = [];
	const offer = offerBox( { all: [ ...new Set( panels.flatMap( ( el ) => [ ...below( el ) ] ) ) ], L, gaps } );
	return offer || gaps.length ? [ { offer, gaps } ] : [];
}

// Where the block's inner blocks sit for a switch the draft draws at `box`: with the order's lines where it shares their container,
// else above or below the totals by its side of the checkout control. { placement, note }.
export function placementOf( { box, panel } ) {
	const inside = [ ...below( panel ) ];
	const loop = inside.find( ( el ) => 'sc-for' === el.tag );
	let lines = loop.parent;
	while ( lines.parent && lines !== panel && /^sc-/.test( lines.tag ) ) {
		lines = lines.parent;
	}
	if ( ancestors( box ).includes( lines ) ) {
		return { placement: 'after-items', note: 'before' === sideOfLines( box ) ? 'the draft draws the switch above the order lines, where the block places no inner block, so it goes under them' : null };
	}
	const control = inside.findIndex( checkoutControl );
	return { placement: inside.indexOf( box ) > control ? 'below-totals' : 'above-totals', note: null };
}

// The component a draftRef names: `Root>SiteHeader@7#0/28#0` is SiteHeader, `Root/28#0` is Root.
const componentOf = ( ref ) => {
	const trail = String( ref?.tpl ?? '' ).split( '/' )[ 0 ];
	return trail.split( '>' ).pop().split( '@' )[ 0 ] || null;
};

const panelCarts = ( tree ) => treeNodes( tree ).map( ( r ) => r.node ).filter( ( n ) => CART === n.name && PANEL_MODES.includes( n.attributes?.displayMode ?? 'drawer' ) );

// The draft files a basket panel may be drawn in: the trigger's component and each drawer, panel or modal drawn on every page.
function panelFiles( { carts, records, draftDir, mainFile } ) {
	const components = new Set( [
		...carts.map( ( n ) => componentOf( n.draftRef ) ),
		...records.filter( ( r ) => OVERLAYS.includes( r.kind ) && '*' === r.route ).map( ( r ) => r.dc ),
	].filter( Boolean ) );
	const files = new Set( [ ...components ].map( ( c ) => ( 'Root' === c ? mainFile : `${ c }.dc.html` ) ) );
	return [ ...files ].map( ( f ) => path.join( draftDir, f ) ).filter( ( f ) => fs.existsSync( f ) );
}

// Writes the draft panel's one-product offer as the upsell settings of every panel basket. Same result shape as panelGiftPass.
// `products`: the site's products (lib/site-build-cart-content.mjs::productFor's list, or a function giving it).
export function panelUpsellPass( { tree, records = [], draftDir, mainFile, products = null } ) {
	const out = { tree, placed: [], notes: [] };
	const carts = panelCarts( tree ).filter( ( n ) => ! n.attributes?.upsellProductId );
	if ( ! carts.length || ! draftDir || ! mainFile ) {
		return out;
	}
	const found = panelFiles( { carts, records, draftDir, mainFile } ).flatMap( ( f ) => panelOffers( readDraftText( f ) ).map( ( x ) => ( { ...x, file: path.basename( f ) } ) ) );
	out.notes.push( ...found.flatMap( ( x ) => x.gaps ) );
	const offers = found.filter( ( x ) => x.offer );
	if ( 1 !== offers.length ) {
		offers.length && out.notes.push( `${ offers.length } basket panels offer a product (${ offers.map( ( x ) => x.file ).join( ', ' ) }), so none is placed as the panel's offer` );
		return out;
	}
	const offer = offerDraft( { offer: offers[ 0 ].offer, products, component: '', gaps: out.notes } );
	if ( offer ) {
		for ( const cart of carts ) {
			cart.attributes = { ...( cart.attributes || {} ), ...offer.attrs };
		}
		out.placed.push( { block: CART, at: `the offer of ${ CART } (${ carts.length }), read in ${ offers[ 0 ].file }`, settings: Object.keys( offer.attrs ) } );
	}
	return out;
}

// Adds the gift block to every panel basket of the tree. { tree, placed: [ { block, at, settings } ], notes }. `records`: the
// handoff's surface records; `draftDir`, `mainFile`: the draft's folder and the served page's file.
export function panelGiftPass( { tree, records = [], draftDir, mainFile, settings = giftSettings() } ) {
	const out = { tree, placed: [], notes: [] };
	const carts = panelCarts( tree ).filter( ( n ) => ! ( n.innerBlocks || [] ).some( ( c ) => GIFT === c.name ) );
	if ( ! carts.length || ! draftDir || ! mainFile ) {
		return out;
	}
	const found = panelFiles( { carts, records, draftDir, mainFile } ).flatMap( ( f ) => panelSwitches( readDraftText( f ) ).map( ( s ) => ( { ...s, file: path.basename( f ) } ) ) );
	if ( 1 !== found.length ) {
		found.length && out.notes.push( `${ found.length } tick boxes in the basket panel each show a note box (${ found.map( ( s ) => s.file ).join( ', ' ) }), so none is placed as the gift switch` );
		return out;
	}
	const [ one ] = found;
	const words = switchWords( { tick: one.tick.el, area: one.area, L: one.L, settings } );
	const at = placementOf( one );
	out.notes.push( ...words.notes, ...( at.note ? [ at.note ] : [] ) );
	for ( const cart of carts ) {
		// Under the lines the switch keeps its own distance from the last one (its margin), so the area holding it adds none above it.
		// The padding is a look, so it travels in the node's `decided`, which Fill writes (lint.mjs::lintSkeleton refuses it as an attribute).
		const flush = 'after-items' === at.placement && ! ( cart.innerBlocks || [] ).length && ! cart.decided?.panelExtrasPadding;
		cart.attributes = { ...( cart.attributes || {} ), panelExtrasPlacement: at.placement };
		flush && ( cart.decided = { ...cart.decided, panelExtrasPadding: { desktop: { top: '0px' } } } );
		cart.innerBlocks = [ ...( cart.innerBlocks || [] ), { name: GIFT, attributes: { ...words.attributes }, innerBlocks: [] } ];
	}
	out.placed.push( { block: GIFT, at: `inside ${ CART } (${ carts.length }), ${ at.placement }, read in ${ one.file }`, settings: Object.keys( words.attributes ) } );
	return out;
}
