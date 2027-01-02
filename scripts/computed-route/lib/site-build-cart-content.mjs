// The basket's own extra blocks (Spec 48 FR-48-55, FR-48-87). WooCommerce's Cart block keeps its inner blocks in the markup of the page
// that prints it; the route prints it from the cart template, whose tree holds the Cart block as a node with its inner blocks as nodes
// (lib/woo-content-tree.mjs). A part the basket draft draws that WooCommerce's own Cart blocks do not (Mama's "This is a gift" box,
// MM-129) is read here from the basket draft (the surfaces.json entry building the `cart` template: its skeleton inventory and draft
// file) and planned as nodes of that block, as the hand-built shop has them:
//   - the gift switch: a shown tick box whose checked value is the test of a condition (`<sc-if value>`) that shows a note box (a
//     textarea), the tick and the note inside one element that holds no loop (so a tick and a note far apart never pair). Exactly
//     one such switch becomes one `sgs/gift-order` (Spec 27 FR-30-21's basket switch) in the Cart block's items column
//     (`woocommerce/cart-items-block`): after WooCommerce's line items where the draft draws the switch's box after its order
//     lines loop, before them where it draws it before. Its words are the buy box gift's (lib/template-piece-gift.mjs::switchWords,
//     with the gift piece's `find.settings` of data/template-pieces.json: basketLabel, basketHelp, messagePlaceholder,
//     messageLimit). No such switch, or two, places none, and two are a gap.
//   - the empty state: the basket draft's box shown when the basket holds no line (an `<sc-if>` beside the one holding the order
//     lines loop, itself holding no loop and no field, with words and a link or button) replaces the stock content of
//     `woocommerce/empty-cart-block` (WooCommerce's "Your cart is empty" pattern, spacer and New in store row), so an empty basket
//     shows the draft's heading, line and buttons. The heading is the box's `h1`-`h6`, else its one line of words in a larger
//     font than the rest; the other lines are text, each link or button a button (a link is written only to a site address; a
//     button the draft answers with a script has no address unless `products` names the site's product it adds, so it is placed
//     without one and noted). Where the box's `<sc-if>` value is a plain name, every part is read from its own draft element (the
//     box's card, its picture, heading, lines, the buttons' row and each button) in the state that forces that value on and the
//     order lines' value off (`draftReveal`, `render`), so Fill writes their look; else the parts are centred and not read.
//   - the summary's words and the parts below the totals, and the free-delivery card above the lines (lib/site-build-cart-summary.mjs):
//     the summary heading, the total line, the checkout button's words, the lines and links under that button as `sgs/commerce-note`s
//     in the totals block, and one `sgs/free-delivery-bar` in the items column.
// Every block placed carries the draft element it was read from (`draftKey`, and `draftSlots` for its parts), so Fill reads its look.
// Found from the structure, never from the words. The look is Fill's (data/part-locators.json surface `cart-gift`). Pure apart from
// readProducts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTemplate } from './shop-parts-read.mjs';
import { logicOf, valuesOf } from './shop-parts-logic.mjs';
import { keyName } from './intake-ast.mjs';
import { ancestors, below, noteSwitches, switchWords } from './template-piece-gift.mjs';
import { GIFT, NOTE, applyPlanTree, safeLink } from './site-build-checkout-content.mjs';
import { noteLinkAttrs } from './site-build-note-look.mjs';
import { NO_LINE_TEXT, NO_LINE_TEXT_NOTE, plainLines } from './site-build-checkout-fold.mjs';
import { cartSummaryDraft } from './site-build-cart-summary.mjs';
import { blocksOf, newBlock } from './checkout-content-markup.mjs';
import { productAddress } from './catalogue-read.mjs';
import { ONE_PRESS_PHP } from './site-build-catalogue-php.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );

export const BASKET_OFFER = 'sgs/basket-offer';
export const CART = {
	cart: 'woocommerce/cart',
	items: 'woocommerce/cart-items-block',
	lines: 'woocommerce/cart-line-items-block',
	empty: 'woocommerce/empty-cart-block',
	totals: 'woocommerce/cart-totals-block',
	proceed: 'woocommerce/proceed-to-checkout-block',
};
export const FREE_DELIVERY = 'sgs/free-delivery-bar';
export const EMPTY_PARTS = { container: 'sgs/container', picture: 'sgs/media', heading: 'sgs/heading', text: 'sgs/text', button: 'sgs/button' };

const bare = ( v ) => String( v ?? '' ).replace( /^\{\{\s*|\s*\}\}$/g, '' ).trim();
const shownAnywhere = ( e ) => Object.values( e?.visible || {} ).some( Boolean );

// The setting each word of the basket switch goes to: the gift piece's own `find.settings` (data/template-pieces.json), so the buy
// box gift and the basket gift name the block's settings from one table.
export function giftSettings( pieces = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'template-pieces.json' ), 'utf8' ) ) ) {
	for ( const t of Object.values( pieces.templates || {} ) ) {
		const piece = ( t.pieces || [] ).find( ( p ) => 'gift' === p.kind && GIFT === p.block );
		if ( piece ) {
			return { ...( piece.find?.settings || {} ) };
		}
	}
	return {};
}

// Which side of the order lines loop the element `box` sits: 'after' or 'before' the nearest loop (`sc-for`) among the siblings of
// it or of an ancestor, or null when no loop sits beside it.
export function sideOfLines( box ) {
	const holdsLoop = ( n ) => 'sc-for' === n.tag || [ ...below( n ) ].some( ( c ) => 'sc-for' === c.tag );
	for ( let n = box; n?.parent; n = n.parent ) {
		const sibs = ( n.parent.children || [] ).filter( ( c ) => c.tag );
		const at = sibs.indexOf( n );
		if ( sibs.slice( 0, at ).some( holdsLoop ) ) {
			return 'after';
		}
		if ( sibs.slice( at + 1 ).some( holdsLoop ) ) {
			return 'before';
		}
	}
	return null;
}


const squash = ( t ) => String( t ?? '' ).replace( /\s+/g, ' ' ).trim();
const wordsOf = ( el ) => squash( ( el.children || [] ).map( ( c ) => ( c.tag ? wordsOf( c ) : c.text ) ).join( ' ' ) );
const ownWords = ( el ) => squash( ( el.children || [] ).filter( ( x ) => ! x.tag ).map( ( x ) => x.text ).join( ' ' ) );
const sizeOf = ( el ) => Number( /font-size:\s*([\d.]+)px/i.exec( el.attrs?.style ?? '' )?.[ 1 ] ?? 0 );
const HEADING_TAG = /^h[1-6]$/;
const holdsLoop = ( n ) => 'sc-for' === n.tag || [ ...below( n ) ].some( ( c ) => 'sc-for' === c.tag );

// The product a button adds through the draft's script, by name: the handler the button's click names, when it calls an `add...`
// function, gives the `name` string of the product it passes (`M.cart.add( { name: 'Taster Trio' } )`), else the button's words
// without the verb that opens them and the price that closes them ("Add a Taster Trio · £5" is "Taster Trio"). Null for a button with no
// handler, or one that adds nothing.
export function productAdded( L, control, words ) {
	const attr = Object.entries( control.attrs || {} ).find( ( [ k ] ) => 'onclick' === k.toLowerCase() )?.[ 1 ];
	const handlers = attr && L ? valuesOf( L, attr ) : [];
	const within = ( n, outer ) => outer.some( ( o ) => n.start >= o.start && n.end <= o.end );
	const calleeOf = ( n ) => ( 'MemberExpression' === n.callee?.type && ! n.callee.computed ? n.callee.property?.name : n.callee?.name ) ?? '';
	const adds = handlers.length ? L.all.filter( ( n ) => 'CallExpression' === n.type && within( n, handlers ) && /^add/i.test( calleeOf( n ) ) ) : [];
	if ( ! adds.length ) {
		return null;
	}
	const named = L.all.find( ( n ) => 'ObjectProperty' === n.type && 'name' === keyName( n ) && 'StringLiteral' === n.value?.type && within( n, adds ) );
	const text = named ? named.value.value : nameFromWords( words );
	return text.trim() || null;
}

// The product name a button's words stand for when no script names it: its words without the verb that opens them and the price that
// closes them ("Add a Taster Trio · £5" is "Taster Trio"). Empty for words with nothing left.
export function nameFromWords( words ) {
	return String( words || '' ).replace( /^\s*add\s+(?:an?|the|one|some)\s+/i, '' ).split( /\s+[·|–—-]\s+|\s*[£$€]/ )[ 0 ].trim();
}

// The site's product a name stands for: the one whose title is the name, else the one whose title is the name in other letter case;
// two of either are no match. products: [ { id, title, type, purchasable, path, adds } ], `adds` true where one press can put the
// product in the basket (readProducts). { id, link: its page, adds } where one product matches, else { link: null, why }.
export function productFor( products, name ) {
	const exact = products.filter( ( p ) => p.title === name );
	const loose = products.filter( ( p ) => String( p.title ).trim().toLowerCase() === name.trim().toLowerCase() );
	const hits = exact.length ? exact : loose;
	if ( hits.length > 1 ) {
		return { link: null, why: `the site has ${ hits.length } products titled "${ name }"` };
	}
	if ( ! hits.length ) {
		return { link: null, why: `the site has no product titled "${ name }"` };
	}
	const [ p ] = hits;
	return { id: p.id, link: p.path || null, adds: Boolean( p.id && p.adds ), why: `the product ${ p.id } has no page address` };
}

// Words with each amount of money put back as `{price}`, the word a block that adds a product swaps for the product's price.
const priced = ( t ) => t.replace( AMOUNT, '{price}' );

const PLAIN_NAME = /^[A-Za-z_$][\w$]*$/;
const keyOf = ( el ) => ( el && null !== el.tpl ? `Root/${ el.tpl }#0` : null );

// Where each part of the empty box `box` is read from: { reveal, card, picture, heading, lines, row, buttons } (element keys, null
// where the box draws no such part), or null where its parts cannot be read: no draft file names the component, the box's value is
// no plain name (a render value is set by name), or the inventory holds no element of its one card. `reveal` forces the box's value
// on and the value of each sibling box that holds the order lines off (lib/intake-state.mjs::setDraftState `render`).
function emptyReads( { box, controls, title, lines, known, component } ) {
	const value = bare( box.attrs.value );
	const elements = ( box.children || [] ).filter( ( c ) => c.tag );
	const card = 1 === elements.length ? elements[ 0 ] : null;
	if ( ! component || ! PLAIN_NAME.test( value ) || ! card || ! known?.has( keyOf( card ) ) ) {
		return null;
	}
	const off = ( box.parent.children || [] ).filter( ( s ) => s !== box && 'sc-if' === s.tag && holdsLoop( s ) ).map( ( s ) => bare( s.attrs.value ) ).filter( ( v ) => PLAIN_NAME.test( v ) );
	const picture = [ ...below( box ) ].find( ( c ) => 'img' === c.tag && ! ancestors( c ).some( ( a ) => controls.includes( a ) ) );
	const parents = [ ...new Set( controls.map( ( c ) => c.parent ) ) ];
	const row = controls.length > 1 && 1 === parents.length && parents[ 0 ] !== card && parents[ 0 ] !== box ? parents[ 0 ] : null;
	return {
		reveal: { component, keys: Object.fromEntries( [ [ value, true ], ...off.map( ( v ) => [ v, false ] ) ] ), render: true },
		card: keyOf( card ),
		picture: keyOf( picture ),
		heading: keyOf( title ),
		lines: lines.map( keyOf ),
		row: keyOf( row ),
		buttons: controls.map( keyOf ),
	};
}

// The box the basket draft shows when the basket is empty: { key, heading: { text, level } | null, lines: [ text ], buttons: [ { label,
// url | null, addProductId? } ], read?: emptyReads() } or null. It is an `<sc-if>` beside another `<sc-if>` that holds the order lines loop, holding no loop and no
// field itself, with words and at least one link or button. Two such boxes name none (a gap). `link( href )` resolves a draft link to
// a site address (null when it goes to none). `products`: the site's products (productFor), or a function that reads them, called once
// and only when a button adds a product; null when the site was not read, which leaves such a button unlinked with the script gap.
// `known`: the keys the inventory holds; `component`: the draft component whose logic draws the box (emptyReads).
export function emptyBasket( { all, link = () => null, gaps = [], L = null, products = null, known = null, component = '' } ) {
	const found = all.filter( ( box ) => 'sc-if' === box.tag && ! holdsLoop( box ) && box.parent
		&& ( box.parent.children || [] ).some( ( sib ) => sib !== box && 'sc-if' === sib.tag && holdsLoop( sib ) )
		&& ! [ ...below( box ) ].some( ( c ) => [ 'input', 'textarea', 'select' ].includes( c.tag ) )
		&& [ ...below( box ) ].some( ( c ) => 'a' === c.tag || 'button' === c.tag )
		&& wordsOf( box ) );
	if ( found.length > 1 ) {
		gaps.push( `${ found.length } boxes of the basket draft show beside the order lines, so none is placed as the empty state` );
	}
	if ( 1 !== found.length ) {
		return null;
	}
	const box = found[ 0 ];
	const inside = [ ...below( box ) ];
	const controls = inside.filter( ( c ) => ( 'a' === c.tag || 'button' === c.tag ) && ! ancestors( c ).some( ( a ) => a !== c && ( 'a' === a.tag || 'button' === a.tag ) ) );
	const leaves = inside.filter( ( c ) => ! [ 'a', 'button', 'img', 'svg', 'sc-if', 'sc-for' ].includes( c.tag ) && ownWords( c ) && ! ancestors( c ).some( ( a ) => controls.includes( a ) ) );
	const live = ( t ) => /\{\{/.test( t );
	leaves.filter( ( l ) => live( ownWords( l ) ) ).forEach( ( l ) => gaps.push( `the empty basket's line "${ ownWords( l ) }" is a live value, so it is not written` ) );
	const shown = leaves.filter( ( l ) => ! live( ownWords( l ) ) );
	const tagged = shown.find( ( l ) => HEADING_TAG.test( l.tag ) );
	const biggest = [ ...shown ].sort( ( a, b ) => sizeOf( b ) - sizeOf( a ) );
	const title = tagged ?? ( shown.length > 1 && sizeOf( biggest[ 0 ] ) > sizeOf( biggest[ 1 ] ) ? biggest[ 0 ] : null );
	let readList;
	const worded = controls.filter( ( c ) => wordsOf( c ) && ! live( wordsOf( c ) ) );
	const buttons = worded.map( ( c ) => {
		const href = 'a' === c.tag ? c.attrs?.href ?? '' : '';
		const label = wordsOf( c );
		const added = href ? null : productAdded( L, c, label );
		const list = added ? ( 'function' === typeof products ? ( readList ??= products() ) : products ) : null;
		if ( added && Array.isArray( list ) ) {
			const found = productFor( list, added );
			// The button's own add-to-basket setting (sgs/button linkSource) takes the product, and builds its address itself.
			if ( found.adds ) {
				return { label: priced( label ), url: null, addProductId: found.id };
			}
			gaps.push( `the empty basket's button "${ label }" adds the product "${ added }" through the draft's script, and ${ found.link ? `the site records no one-press add for the product (a choice with no default, or not for sale), so it links to the product's page (${ found.link })` : `${ found.why }, so it is placed without a link: point it in the editor` }` );
			return { label, url: found.link };
		}
		const url = href ? safeLink( link( href, null ) ) : null;
		null === url && gaps.push( href ? `the empty basket's button "${ label }" links to "${ href }", which goes to no page of the site, so it is placed without a link` : `the empty basket's button "${ label }" runs a script in the draft (no link), so it is placed without one: point it in the editor` );
		return { label, url };
	} );
	const lines = shown.filter( ( l ) => l !== title );
	const read = emptyReads( { box, controls: worded, title, lines, known, component } );
	return {
		key: `Root/${ box.tpl }`,
		heading: title ? { text: ownWords( title ), level: HEADING_TAG.test( title.tag ) ? title.tag : 'h2' } : null,
		lines: lines.map( ownWords ),
		buttons,
		...( read ? { read } : {} ),
	};
}

// A picture an element draws: an `img`, or a box whose own style paints an image and holds no words.
const isPicture = ( el ) => 'img' === el.tag || ( /background(-image)?\s*:[^;]*url\(/i.test( el.attrs?.style ?? '' ) && ! wordsOf( el ) );
const AMOUNT = /[£$€]\s?\d+(?:,\d{3})*(?:\.\d+)?|\d+(?:,\d{3})*(?:\.\d+)?\s?[£$€]/g;

// The one-product offer the basket draft draws beside its lines: { key, box, value, picture, title, body, add, texts, label, added }
// or null. It is an `<sc-if>` outside the lines loop and the empty box, holding one card with a picture, words and one button or
// link whose script adds a product. Two such boxes name none (a gap).
export function offerBox( { all, L = null, empty = null, gaps = [] } ) {
	const found = all.filter( ( box ) => 'sc-if' === box.tag && `Root/${ box.tpl }` !== empty?.key && ! holdsLoop( box )
		&& ! ancestors( box ).some( ( a ) => 'sc-for' === a.tag || `Root/${ a.tpl }` === empty?.key ) )
		.map( ( box ) => {
			const elements = ( box.children || [] ).filter( ( c ) => c.tag );
			const card = 1 === elements.length ? elements[ 0 ] : null;
			const inside = card ? [ ...below( card ) ] : [];
			const controls = inside.filter( ( c ) => ( 'a' === c.tag || 'button' === c.tag ) && ! ancestors( c ).some( ( a ) => a !== c && ( 'a' === a.tag || 'button' === a.tag ) ) );
			const control = 1 === controls.length ? controls[ 0 ] : null;
			const picture = inside.find( ( c ) => isPicture( c ) && ! ancestors( c ).includes( control ) );
			const lines = inside.filter( ( c ) => c !== control && ! ancestors( c ).includes( control ) && ownWords( c ) && ! /\{\{/.test( ownWords( c ) ) );
			const label = control ? wordsOf( control ) : '';
			const added = label && picture && lines.length ? productAdded( L, control, label ) : null;
			return added && ! inside.some( ( c ) => [ 'input', 'textarea', 'select' ].includes( c.tag ) ) ? { box, card, picture, lines, control, label, added } : null;
		} ).filter( Boolean );
	found.length > 1 && gaps.push( `${ found.length } boxes of the basket draft offer a product, so none is placed as the offer` );
	if ( 1 !== found.length ) {
		return null;
	}
	const { box, card, picture, lines, control, label, added } = found[ 0 ];
	const shownBy = bare( box.attrs.value );
	const title = lines.length > 1 ? lines[ 0 ] : null;
	const body = lines.slice( title ? 1 : 0 );
	return {
		key: keyOf( card ),
		value: PLAIN_NAME.test( shownBy ) ? shownBy : '',
		side: sideOfLines( box ) || 'after',
		slots: { '.sgs-basket-offer__image': { tpl: keyOf( picture ) }, ...( title ? { '.sgs-basket-offer__text > .sgs-basket-offer__title': { tpl: keyOf( title ) } } : {} ), '.sgs-basket-offer__text > .sgs-basket-offer__body': { tpl: keyOf( body[ 0 ] ) }, '.sgs-basket-offer__add': { tpl: keyOf( control ) } },
		added,
		attrs: { ...( title ? { upsellTitle: ownWords( title ) } : {} ), upsellText: priced( body.map( ownWords ).join( ' ' ) ), upsellButtonLabel: priced( label ), upsellShowImage: true },
	};
}

// The offer with the site's product id, or null with a gap: a product the site does not hold, or a site that was not read.
export function offerDraft( { offer, products, component, gaps } ) {
	if ( ! offer ) {
		return null;
	}
	const list = 'function' === typeof products ? products() : products;
	const found = Array.isArray( list ) ? productFor( list, offer.added ) : null;
	if ( ! found?.id ) {
		gaps.push( `the basket's offer adds the product "${ offer.added }", and ${ found ? found.why : 'the site\'s products were not read in this run' }, so the offer is not placed` );
		return null;
	}
	const { added, value, attrs, ...rest } = offer;
	return { ...rest, attrs: { upsellProductId: found.id, ...attrs }, reveal: component && value ? { component, keys: { [ value ]: true }, render: true } : null };
}

// What the basket draft draws that WooCommerce's Cart blocks do not: { gift: { key, attrs, side } | null, empty: emptyBasket() | null, gaps }. `inventory` is the
// cart surface's skeleton inventory (which elements are shown), `source` the draft file, `settings` giftSettings().
export function cartDraft( { inventory, source = null, settings = giftSettings(), link = () => null, products = null, wordings = null, file = '' } ) {
	const gaps = [];
	const summary = inventory ? cartSummaryDraft( { inventory, link, wordings, file } ) : null;
	summary && gaps.push( ...summary.gaps );
	const plain = Boolean( inventory ) && plainLines( inventory );
	if ( ! inventory || ! source ) {
		return { gift: null, offer: null, empty: null, summary, plainLines: plain, gaps };
	}
	const template = parseTemplate( source );
	const all = [ ...below( template ) ];
	const known = new Set( [ ...( inventory.elements || [] ), ...( inventory.revealed || [] ) ].map( ( e ) => e.key ) );
	const component = file ? path.basename( file, '.dc.html' ) : '';
	const L = logicOf( source );
	let read;
	// The site's products are read once, and only where a button of the draft adds one.
	const listed = 'function' === typeof products ? () => ( read ??= products() ) : products;
	const empty = emptyBasket( { all, link, gaps, L, products: listed, known, component } );
	const offer = offerDraft( { offer: offerBox( { all, L, empty, gaps } ), products: listed, component, gaps } );
	const byTpl = new Map( all.filter( ( el ) => null !== el.tpl ).map( ( el ) => [ el.tpl, el ] ) );
	const ticks = ( inventory.elements || [] )
		.filter( ( e ) => 'Root' === e.template && 'input' === e.tag && shownAnywhere( e ) )
		.map( ( e ) => ( { key: e.key, el: byTpl.get( Number( e.tpl ) ) } ) )
		.filter( ( t ) => t.el && 'checkbox' === String( t.el.attrs?.type || '' ).toLowerCase() );
	const switches = noteSwitches( ticks, all );
	if ( switches.length > 1 ) {
		gaps.push( `${ switches.length } tick boxes each show a note box (${ switches.map( ( s ) => s.tick.key ).join( ', ' ) }), so none is placed as the gift switch` );
	}
	if ( 1 !== switches.length ) {
		return { gift: null, offer, empty, summary, plainLines: plain, gaps };
	}
	const { tick, area, box } = switches[ 0 ];
	const words = switchWords( { tick: tick.el, area, L: logicOf( source ), settings } );
	words.notes.forEach( ( n ) => gaps.push( `the gift switch ${ tick.key }: ${ n }` ) );
	const side = sideOfLines( box );
	side || gaps.push( `the gift switch ${ tick.key } sits beside no loop of order lines, so it goes after WooCommerce's line items` );
	return { gift: { key: tick.key, box: `Root/${ box.tpl }#0`, attrs: words.attributes, side: side || 'after' }, offer, empty, summary, plainLines: plain, gaps };
}

// The empty state as a block tree. Its words are the blocks' attributes. Read from the draft (`read`), each block carries its own
// element and the state that shows it, and stands in the draft's order; with no read, the centring is the builder's own decision (no
// node reads the box), so it travels as `decided`, which Fill writes as it is.
function emptyTree( { heading, lines, buttons, read = null } ) {
	const from = ( key, block ) => ( read && key ? { ...block, draftKey: key, draftReveal: read.reveal } : block );
	const words = read ? {} : { decided: { textAlign: { desktop: 'center' } } };
	const at = ( key ) => Number( /\/(\d+)#/.exec( key ?? '' )?.[ 1 ] ?? 0 );
	const drawn = read ? read.buttons : [];
	const made = buttons.map( ( b, i ) => from( drawn[ i ], { name: EMPTY_PARTS.button, attrs: { label: b.label, ...( b.url ? { url: b.url } : {} ), ...( b.addProductId ? { linkSource: 'add-to-basket', addProductId: b.addProductId } : {} ) } } ) );
	const parts = [
		...( read?.picture ? [ [ read.picture, from( read.picture, { name: EMPTY_PARTS.picture, attrs: {} } ) ] ] : [] ),
		...( heading ? [ [ read?.heading, from( read?.heading, { name: EMPTY_PARTS.heading, attrs: { content: heading.text, level: heading.level }, ...words } ) ] ] : [] ),
		...lines.map( ( text, i ) => [ read?.lines[ i ], from( read?.lines[ i ], { name: EMPTY_PARTS.text, attrs: { text }, ...words } ) ] ),
		...( read?.row ? [ [ read.row, from( read.row, { name: EMPTY_PARTS.container, attrs: { tagName: 'div', layout: 'flex' }, children: made } ) ] ] : made.map( ( b, i ) => [ drawn[ i ], b ] ) ),
	];
	read && parts.sort( ( a, b ) => at( a[ 0 ] ) - at( b[ 0 ] ) );
	return from( read?.card, { name: EMPTY_PARTS.container, attrs: { layout: 'stack' }, children: parts.map( ( [ , block ] ) => block ) } );
}

// The plan from what the basket draft draws, in the checkout step's shape (lib/site-build-checkout-content.mjs::applyCheckoutPlan).
// `couponTitle` is the checkout draft's name for the discount box (checkoutCouponTitle), the basket panel's title too.
export function planCartContent( draft, { noteRows = null, snapshot = null, couponTitle = null } = {} ) {
	const inserts = [];
	const sets = [];
	const { checkoutLabel = null, notes = [], freeDelivery = null } = draft.summary || {};
	const strings = { ...( couponTitle ? { couponTitle } : {} ), ...( draft.summary?.strings || {} ) };
	Object.keys( strings ).length && sets.push( { block: CART.cart, attrs: { sgsCheckoutStrings: { ...strings } }, why: 'the basket draft\'s summary heading, delivery row and total line, and the discount box\'s words' } );
	draft.plainLines && sets.push( { block: CART.cart, attrs: { sgsCustomCss: NO_LINE_TEXT, sgsCustomCssNote: NO_LINE_TEXT_NOTE }, why: 'the basket draft\'s lines draw no product description' } );
	checkoutLabel && sets.push( { block: CART.proceed, attrs: { buttonLabel: checkoutLabel }, why: 'the basket draft\'s checkout button' } );
	freeDelivery && inserts.push( { block: FREE_DELIVERY, attrs: { freeDeliveryMessage: freeDelivery.message, ...( freeDelivery.met ? { freeDeliverySuccessMessage: freeDelivery.met } : {} ) }, anchor: CART.lines, parent: CART.items, before: 'before' === freeDelivery.side, once: true, draftKey: freeDelivery.key, draftSlots: freeDelivery.slots, why: `the free-delivery card ${ freeDelivery.key }` } );
	draft.gift && inserts.push( { block: GIFT, attrs: draft.gift.attrs, parent: CART.items, anchor: CART.lines, before: 'before' === draft.gift.side, draftKey: draft.gift.box, why: `the gift switch ${ draft.gift.key }` } );
	// The offer follows the gift switch where the draft draws it after one on the same side of the lines.
	const { offer } = draft;
	const afterGift = offer && draft.gift && offer.side === draft.gift.side && Number( /\d+/.exec( offer.key )?.[ 0 ] ) > Number( /\d+/.exec( draft.gift.box )?.[ 0 ] );
	offer && inserts.push( { block: BASKET_OFFER, attrs: offer.attrs, parent: CART.items, anchor: afterGift ? GIFT : CART.lines, before: ! afterGift && 'before' === offer.side, once: true, draftKey: offer.key, draftSlots: offer.slots, draftReveal: offer.reveal, why: `the offer ${ offer.key }` } );
	// A note's words and link are its attributes; its look is Fill's (the node carries the draft line it was read from), and the link's colour
	// and height travel as `decided` values, as the checkout's notes do.
	for ( const n of notes ) {
		const decided = noteRows && n.linkLook ? noteLinkAttrs( { rows: noteRows.rows, link: n.linkLook, snapshot, alone: ! n.text } ).attrs : {};
		inserts.push( { block: NOTE, attrs: n.linkLabel ? { linkLabel: n.linkLabel, linkUrl: n.linkUrl } : { text: n.text }, decided, draftKey: n.key, parent: CART.totals, anchor: null, before: false, why: `the line ${ n.key } under the basket's totals` } );
	}
	const replaces = [];
	if ( draft.empty ) {
		replaces.push( { block: CART.empty, blocks: [ emptyTree( draft.empty ) ], why: `the empty state ${ draft.empty.key }` } );
	}
	return { sets, removes: [], moves: [], inserts, options: [], replaces };
}

// What WooCommerce's default empty-cart block holds: its message and New in store patterns, its spacer and its New in store product row.
const STOCK_EMPTY = ( b ) => ( 'core/pattern' === b.name && /^woocommerce\/cart-(?:empty-message|new-in-store-message)$/.test( b.attrs?.slug ?? '' ) ) || 'core/spacer' === b.name || 'woocommerce/product-new' === b.name;
const blockTree = ( { name, attrs, decided = null, draftKey = null, draftReveal = null, children = [] } ) => {
	const b = Object.assign( newBlock( name, attrs ), decided ? { decided } : {}, draftKey ? { draftKey, draftReveal } : {} );
	children.forEach( ( c, i ) => b.inner.push( ...( i ? [ '\n\n' ] : [] ), blockTree( c ) ) );
	return b;
};

// The plan applied to a block tree: applyPlanTree's result. An empty-cart block still holding only WooCommerce's stock content has it
// replaced; one that holds other content is kept and noted, unless the tree is the route's own (`replaceAny`: the block's content is
// the theme's default composition, which the draft's empty state replaces whole).
export function applyCartPlanTree( tree, plan, { replaceAny = false } = {} ) {
	const result = applyPlanTree( tree, plan, { root: CART.cart } );
	if ( result.missing || ! ( plan.replaces || [] ).length ) {
		return result;
	}
	for ( const r of plan.replaces ) {
		const hit = blocksOf( tree ).find( ( x ) => x.block.name === r.block )?.block;
		if ( ! hit ) {
			result.notes.push( `${ r.block }: the content holds no such block, so ${ r.why } is not placed` );
			continue;
		}
		const kids = hit.inner.filter( ( x ) => 'string' !== typeof x );
		if ( kids.some( ( b ) => EMPTY_PARTS.container === b.name ) ) {
			continue;
		}
		if ( ! replaceAny && ( ! kids.length || ! kids.every( STOCK_EMPTY ) ) ) {
			kids.length && result.notes.push( `${ r.block }: the content holds more than WooCommerce's stock, kept (${ r.why })` );
			continue;
		}
		const strings = hit.inner.filter( ( x ) => 'string' === typeof x );
		const [ open, close ] = [ strings[ 0 ], strings.length > 1 ? strings[ strings.length - 1 ] : '' ];
		hit.inner = [ open, ...r.blocks.flatMap( ( b, i ) => [ ...( i ? [ '\n\n' ] : [] ), blockTree( b ) ] ), close ].filter( ( x ) => '' !== x );
		hit.changed = true;
		result.changes.push( `${ r.block } stock content replaced by ${ r.blocks.map( ( b ) => b.name ).join( ', ' ) } (${ r.why })` );
	}
	return result;
}

// The client's catalogue (the draft's own product records, `sites/<client>/build/catalogue.json`) as the product list `productFor` reads, for a run
// with no site to read: { id, title, type, purchasable: false, path, adds } where `path` is the address the clone gives the product's page,
// and `id` and `adds` are what the catalogue step recorded for the first of `sites` holding the product (null and false where none does,
// so a button that adds it links to the product's page). null with no catalogue or no product.
export function catalogueProducts( catalogue, sites = [] ) {
	const list = ( catalogue?.products || [] ).filter( ( p ) => p?.name && p.slug );
	const madeOf = ( p ) => sites.map( ( x ) => catalogue.sites?.[ x ]?.products?.[ p.draftId ] ).find( ( r ) => Number.isInteger( r?.id ) );
	return list.length ? list.map( ( p ) => ( { id: madeOf( p )?.id ?? null, title: p.name, type: p.type || 'simple', purchasable: false, path: productAddress( catalogue, p ), adds: Boolean( madeOf( p )?.adds ) } ) ) : null;
}

// The site's published products as { id, title, type, purchasable, path, adds }: `title` decoded plain text, `path` the product
// page's site-relative address, `adds` as ONE_PRESS_PHP answers.
const PRODUCTS_PHP = `${ ONE_PRESS_PHP } $out = array(); foreach ( get_posts( array( 'post_type' => 'product', 'post_status' => 'publish', 'numberposts' => -1, 'orderby' => 'ID', 'order' => 'ASC' ) ) as $p ) { $w = function_exists( 'wc_get_product' ) ? wc_get_product( $p->ID ) : null; if ( ! $w ) { continue; } $out[] = array( 'id' => (int) $p->ID, 'title' => html_entity_decode( wp_strip_all_tags( $p->post_title ), ENT_QUOTES, 'UTF-8' ), 'type' => $w->get_type(), 'purchasable' => (bool) ( $w->is_purchasable() && $w->is_in_stock() ), 'path' => wp_make_link_relative( get_permalink( $p->ID ) ), 'adds' => $sgs_adds( $w ) ); } echo wp_json_encode( array( 'products' => $out ) );`;
export function readProducts( runPhp ) {
	const text = String( runPhp( PRODUCTS_PHP ) );
	const start = text.indexOf( '{' );
	if ( start < 0 ) {
		return null;
	}
	try {
		return JSON.parse( text.slice( start ) ).products;
	} catch {
		return null;
	}
}
