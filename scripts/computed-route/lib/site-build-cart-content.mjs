// The basket page's own extra blocks (Spec 48 FR-48-55, the site build's basket content step). WooCommerce's Cart block keeps its
// inner blocks in the basket PAGE's content, which the route never builds: the basket page ends after its inventory
// (lib/site-build-plan.mjs::keepsWooContent, site-run.mjs::endWooPage), and the cart template's commerce region stands for the
// whole Cart block as `core/post-content` (lib/skeleton-commerce-region.mjs). So a part the draft draws inside its basket that
// WooCommerce's own Cart blocks do not draw had no block anywhere: Mama's basket lost its "This is a gift" box (MM-129). This
// step reads the basket draft (the surfaces.json entry building the `cart` template: its skeleton inventory and draft file) and
// writes such parts into the page's Cart block, as the hand-built shop has them:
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
//     button the draft answers with a script has no address, so it is placed without one and noted). The block's content is
//     replaced only while it is still WooCommerce's stock; a client's own content there is kept and noted. The box's picture
//     and look are not carried here.
// Found from the structure, never from the words. The look is part-look's (data/part-locators.json surface `cart-gift`). A block
// the page already holds is not placed twice, and a page with no Cart block (a classic shortcode basket) gets nothing.
// `site-build.mjs --cart-content [--apply]` runs it alone (`--content <file>` plans against a saved page instead of the site); a
// whole build runs it after the checkout content. Pure apart from cartPlanFor and runCartContent.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTemplate } from './shop-parts-read.mjs';
import { logicOf, valuesOf } from './shop-parts-logic.mjs';
import { keyName } from './intake-ast.mjs';
import { ancestors, below, switchWords } from './template-piece-gift.mjs';
import { GIFT, applyPlanTree, outlineContent, readWooArtefacts, readWooPage, safeLink, writeWooPage } from './site-build-checkout-content.mjs';
import { blocksOf, newBlock, parseContent, serializeContent, settleDecided } from './checkout-content-markup.mjs';
import { draftLinksFor, resolveDraftLink } from './draft-link.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );

export const CART = {
	cart: 'woocommerce/cart',
	items: 'woocommerce/cart-items-block',
	lines: 'woocommerce/cart-line-items-block',
	empty: 'woocommerce/empty-cart-block',
};
export const EMPTY_PARTS = { container: 'sgs/container', heading: 'sgs/heading', text: 'sgs/text', button: 'sgs/button' };
// The basket page as the step reads and writes it: no marker (the step only adds blocks, and never adds one twice) and no option.
export const CART_PAGE = { option: 'woocommerce_cart_page_id', marker: null, options: [] };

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
// two of either are no match. products: [ { id, title, type, purchasable, path } ]. { link } where one product matches (a simple
// purchasable product: the add-to-basket address the draft's button does; any other: its page) and its `id`, else { link: null, why }.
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
	return { id: p.id, link: 'simple' === p.type && p.purchasable ? `?add-to-cart=${ p.id }` : p.path || null, why: `the product ${ p.id } has no page address` };
}

// The box the basket draft shows when the basket is empty: { key, heading: { text, level } | null, lines: [ text ], buttons: [ { label,
// url | null } ] } or null. It is an `<sc-if>` beside another `<sc-if>` that holds the order lines loop, holding no loop and no
// field itself, with words and at least one link or button. Two such boxes name none (a gap). `link( href )` resolves a draft link to
// a site address (null when it goes to none). `products`: the site's products (productFor), or a function that reads them, called once
// and only when a button adds a product; null when the site was not read, which leaves such a button unlinked with the script gap.
export function emptyBasket( { all, link = () => null, gaps = [], L = null, products = null } ) {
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
	let known;
	const buttons = controls.filter( ( c ) => wordsOf( c ) && ! live( wordsOf( c ) ) ).map( ( c ) => {
		const href = 'a' === c.tag ? c.attrs?.href ?? '' : '';
		const label = wordsOf( c );
		const added = href ? null : productAdded( L, c, label );
		const list = added ? ( 'function' === typeof products ? ( known ??= products() ) : products ) : null;
		if ( added && Array.isArray( list ) ) {
			const found = productFor( list, added );
			found.link || gaps.push( `the empty basket's button "${ label }" adds the product "${ added }" through the draft's script, and ${ found.why }, so it is placed without a link: point it in the editor` );
			return { label, url: found.link };
		}
		const url = href ? safeLink( link( href, null ) ) : null;
		null === url && gaps.push( href ? `the empty basket's button "${ label }" links to "${ href }", which goes to no page of the site, so it is placed without a link` : `the empty basket's button "${ label }" runs a script in the draft (no link), so it is placed without one: point it in the editor` );
		return { label, url };
	} );
	return {
		key: `Root/${ box.tpl }`,
		heading: title ? { text: ownWords( title ), level: HEADING_TAG.test( title.tag ) ? title.tag : 'h2' } : null,
		lines: shown.filter( ( l ) => l !== title ).map( ownWords ),
		buttons,
	};
}

// What the basket draft draws that WooCommerce's Cart blocks do not: { gift: { key, attrs, side } | null, empty: emptyBasket() | null, gaps }. `inventory` is the
// cart surface's skeleton inventory (which elements are shown), `source` the draft file, `settings` giftSettings().
export function cartDraft( { inventory, source = null, settings = giftSettings(), link = () => null, products = null } ) {
	const gaps = [];
	if ( ! inventory || ! source ) {
		return { gift: null, empty: null, gaps };
	}
	const template = parseTemplate( source );
	const all = [ ...below( template ) ];
	const empty = emptyBasket( { all, link, gaps, L: logicOf( source ), products } );
	const byTpl = new Map( all.filter( ( el ) => null !== el.tpl ).map( ( el ) => [ el.tpl, el ] ) );
	const ticks = ( inventory.elements || [] )
		.filter( ( e ) => 'Root' === e.template && 'input' === e.tag && shownAnywhere( e ) )
		.map( ( e ) => ( { key: e.key, el: byTpl.get( Number( e.tpl ) ) } ) )
		.filter( ( t ) => t.el && 'checkbox' === String( t.el.attrs?.type || '' ).toLowerCase() );
	const switches = [];
	for ( const tick of ticks ) {
		const value = bare( tick.el.attrs.checked );
		if ( ! value ) {
			continue;
		}
		const areas = all.filter( ( el ) => 'textarea' === el.tag && ancestors( el ).some( ( a ) => 'sc-if' === a.tag && bare( a.attrs?.value ) === value ) );
		for ( const area of areas ) {
			const box = ancestors( tick.el ).find( ( a ) => ancestors( area ).includes( a ) );
			if ( box && box.parent && ! [ ...below( box ) ].some( ( c ) => 'sc-for' === c.tag ) ) {
				switches.push( { tick, area, box } );
			}
		}
	}
	if ( switches.length > 1 ) {
		gaps.push( `${ switches.length } tick boxes each show a note box (${ switches.map( ( s ) => s.tick.key ).join( ', ' ) }), so none is placed as the gift switch` );
	}
	if ( 1 !== switches.length ) {
		return { gift: null, empty, gaps };
	}
	const { tick, area, box } = switches[ 0 ];
	const words = switchWords( { tick: tick.el, area, L: logicOf( source ), settings } );
	words.notes.forEach( ( n ) => gaps.push( `the gift switch ${ tick.key }: ${ n }` ) );
	const side = sideOfLines( box );
	side || gaps.push( `the gift switch ${ tick.key } sits beside no loop of order lines, so it goes after WooCommerce's line items` );
	return { gift: { key: tick.key, attrs: words.attributes, side: side || 'after' }, empty, gaps };
}

// The plan from what the basket draft draws, in the checkout step's shape (lib/site-build-checkout-content.mjs::applyCheckoutPlan).
export function planCartContent( draft ) {
	const inserts = [];
	draft.gift && inserts.push( { block: GIFT, attrs: draft.gift.attrs, parent: CART.items, anchor: CART.lines, before: 'before' === draft.gift.side, why: `the gift switch ${ draft.gift.key }` } );
	const replaces = [];
	if ( draft.empty ) {
		const { heading, lines, buttons } = draft.empty;
		// The empty state's words are the blocks' attributes; the centring is the builder's own decision (the draft's empty box is drawn
		// in another state and read by no node), so it travels as `decided`, which Fill writes as it is.
		const centred = { textAlign: { desktop: 'center' } };
		const parts = [
			...( heading ? [ { name: EMPTY_PARTS.heading, attrs: { content: heading.text, level: heading.level }, decided: centred } ] : [] ),
			...lines.map( ( text ) => ( { name: EMPTY_PARTS.text, attrs: { text }, decided: centred } ) ),
			...buttons.map( ( b ) => ( { name: EMPTY_PARTS.button, attrs: { label: b.label, ...( b.url ? { url: b.url } : {} ) } } ) ),
		];
		replaces.push( { block: CART.empty, blocks: [ { name: EMPTY_PARTS.container, attrs: { layout: 'stack' }, children: parts } ], why: `the empty state ${ draft.empty.key }` } );
	}
	return { sets: [], removes: [], moves: [], inserts, options: [], replaces };
}

// What WooCommerce's default empty-cart block holds: its message and New in store patterns, its spacer and its New in store product row.
const STOCK_EMPTY = ( b ) => ( 'core/pattern' === b.name && /^woocommerce\/cart-(?:empty-message|new-in-store-message)$/.test( b.attrs?.slug ?? '' ) ) || 'core/spacer' === b.name || 'woocommerce/product-new' === b.name;
const blockTree = ( { name, attrs, decided = null, children = [] } ) => {
	const b = Object.assign( newBlock( name, attrs ), decided ? { decided } : {} );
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

// The plan applied to saved markup: { content, changes, notes, missing? } (applyCartPlanTree over the parsed text).
export function applyCartPlan( text, plan ) {
	const tree = parseContent( text );
	const result = applyCartPlanTree( tree, plan );
	settleDecided( tree );
	return result.missing ? { content: text, changes: result.changes, notes: result.notes, missing: true } : { content: result.changes.length ? serializeContent( tree ) : text, changes: result.changes, notes: result.notes };
}

// The site's published products as { id, title, type, purchasable, path }: `title` decoded plain text, `path` the product page's
// site-relative address.
const PRODUCTS_PHP = `$out = array(); foreach ( get_posts( array( 'post_type' => 'product', 'post_status' => 'publish', 'numberposts' => -1, 'orderby' => 'ID', 'order' => 'ASC' ) ) as $p ) { $w = function_exists( 'wc_get_product' ) ? wc_get_product( $p->ID ) : null; if ( ! $w ) { continue; } $out[] = array( 'id' => (int) $p->ID, 'title' => html_entity_decode( wp_strip_all_tags( $p->post_title ), ENT_QUOTES, 'UTF-8' ), 'type' => $w->get_type(), 'purchasable' => (bool) ( $w->is_purchasable() && $w->is_in_stock() ), 'path' => wp_make_link_relative( get_permalink( $p->ID ) ) ); } echo wp_json_encode( array( 'products' => $out ) );`;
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

// The draft read and the plan for a client: { draft, plan } or { why } when there is nothing to read.
export function cartPlanFor( { repo, client, products = null } ) {
	const a = readWooArtefacts( { repo, client, template: 'cart' } );
	if ( ! a ) {
		return { why: 'surfaces.json has no surface building the cart template' };
	}
	if ( ! a.source ) {
		return { why: `the ${ a.key } surface names no draft file` };
	}
	if ( ! a.inventory ) {
		return { why: `no inventory at sites/${ client }/build/skeleton/${ a.key }.inventory.json` };
	}
	const ctx = draftLinksFor( { repo, client } );
	const link = ( href ) => {
		const r = resolveDraftLink( href, ctx, { file: a.file } );
		return 'address' === r.kind || 'external' === r.kind ? r.value : null;
	};
	const draft = cartDraft( { inventory: a.inventory, source: a.source, link, products } );
	return { draft, plan: planCartContent( draft ) };
}

// Runs the step: prints the plan, and with `apply` writes the basket page and reads it back. `content` (a saved page's markup) plans
// against it instead of the site and never writes. Returns the exit code (0 done or nothing to do, 1 the read-back disagrees).
export function runCartContent( { repo, client, runPhp = null, apply = false, content = null, products = null, log = console.log, error = console.error } ) {
	const got = cartPlanFor( { repo, client, products: products ?? ( null === content && runPhp ? () => readProducts( runPhp ) : null ) } );
	if ( got.why ) {
		log( `cart content: nothing to do (${ got.why })` );
		return 0;
	}
	const { draft, plan } = got;
	draft.gaps.forEach( ( g ) => log( `note: ${ g }` ) );
	if ( ! plan.inserts.length && ! plan.replaces.length ) {
		log( 'cart content: nothing to do (the basket draft draws no part WooCommerce\'s Cart blocks lack)' );
		return 0;
	}
	const site = null === content ? readWooPage( runPhp, CART_PAGE, 'basket page' ) : { id: 0, content };
	if ( null === site.content ) {
		log( 'cart content: the site has no basket page (woocommerce_cart_page_id), so nothing is written' );
		return 0;
	}
	const result = applyCartPlan( site.content, plan );
	result.notes.forEach( ( n ) => log( `note: ${ n }` ) );
	result.changes.forEach( ( c ) => log( `cart content: ${ c }` ) );
	if ( null !== content ) {
		log( 'cart content: the planned page tree' );
		outlineContent( result.content ).forEach( ( l ) => log( `  ${ l }` ) );
		return 0;
	}
	if ( ! result.changes.length ) {
		log( 'cart content: nothing to do' );
		return 0;
	}
	if ( ! apply ) {
		log( `cart content: ${ result.changes.length } page change(s) on page ${ site.id } (dry run: re-run with --apply)` );
		return 0;
	}
	const w = writeWooPage( runPhp, { id: site.id, content: result.content }, 'basket page' );
	if ( ! w.ok ) {
		error( `FAILED: the basket page ${ site.id } was not saved: ${ w.error }` );
		return 1;
	}
	const back = readWooPage( runPhp, CART_PAGE, 'basket page' );
	if ( back.content !== result.content ) {
		error( `FAILED: after the write the basket page ${ site.id } holds other markup than was written` );
		return 1;
	}
	log( `cart content: page ${ site.id } written and read back (${ result.changes.length } change(s))` );
	return 0;
}
