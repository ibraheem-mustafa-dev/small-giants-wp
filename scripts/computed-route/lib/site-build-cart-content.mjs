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
// Found from the structure, never from the words. The look is part-look's (data/part-locators.json surface `cart-gift`). A block
// the page already holds is not placed twice, and a page with no Cart block (a classic shortcode basket) gets nothing.
// `site-build.mjs --cart-content [--apply]` runs it alone (`--content <file>` plans against a saved page instead of the site); a
// whole build runs it after the checkout content. Pure apart from cartPlanFor and runCartContent.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTemplate } from './shop-parts-read.mjs';
import { logicOf } from './shop-parts-logic.mjs';
import { ancestors, below, switchWords } from './template-piece-gift.mjs';
import { GIFT, applyCheckoutPlan, outlineContent, readWooArtefacts, readWooPage, writeWooPage } from './site-build-checkout-content.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );

export const CART = {
	cart: 'woocommerce/cart',
	items: 'woocommerce/cart-items-block',
	lines: 'woocommerce/cart-line-items-block',
};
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

// What the basket draft draws that WooCommerce's Cart blocks do not: { gift: { key, attrs, side } | null, gaps }. `inventory` is the
// cart surface's skeleton inventory (which elements are shown), `source` the draft file, `settings` giftSettings().
export function cartDraft( { inventory, source = null, settings = giftSettings() } ) {
	const gaps = [];
	if ( ! inventory || ! source ) {
		return { gift: null, gaps };
	}
	const template = parseTemplate( source );
	const all = [ ...below( template ) ];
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
		return { gift: null, gaps };
	}
	const { tick, area, box } = switches[ 0 ];
	const words = switchWords( { tick: tick.el, area, L: logicOf( source ), settings } );
	words.notes.forEach( ( n ) => gaps.push( `the gift switch ${ tick.key }: ${ n }` ) );
	const side = sideOfLines( box );
	side || gaps.push( `the gift switch ${ tick.key } sits beside no loop of order lines, so it goes after WooCommerce's line items` );
	return { gift: { key: tick.key, attrs: words.attributes, side: side || 'after' }, gaps };
}

// The plan from what the basket draft draws, in the checkout step's shape (lib/site-build-checkout-content.mjs::applyCheckoutPlan).
export function planCartContent( draft ) {
	const inserts = [];
	draft.gift && inserts.push( { block: GIFT, attrs: draft.gift.attrs, parent: CART.items, anchor: CART.lines, before: 'before' === draft.gift.side, why: `the gift switch ${ draft.gift.key }` } );
	return { sets: [], removes: [], moves: [], inserts, options: [] };
}

// The plan applied to the basket page's markup: { content, changes, notes, missing? }.
export const applyCartPlan = ( text, plan ) => applyCheckoutPlan( text, plan, { root: CART.cart } );

// The draft read and the plan for a client: { draft, plan } or { why } when there is nothing to read.
export function cartPlanFor( { repo, client } ) {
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
	const draft = cartDraft( { inventory: a.inventory, source: a.source } );
	return { draft, plan: planCartContent( draft ) };
}

// Runs the step: prints the plan, and with `apply` writes the basket page and reads it back. `content` (a saved page's markup) plans
// against it instead of the site and never writes. Returns the exit code (0 done or nothing to do, 1 the read-back disagrees).
export function runCartContent( { repo, client, runPhp = null, apply = false, content = null, log = console.log, error = console.error } ) {
	const got = cartPlanFor( { repo, client } );
	if ( got.why ) {
		log( `cart content: nothing to do (${ got.why })` );
		return 0;
	}
	const { draft, plan } = got;
	draft.gaps.forEach( ( g ) => log( `note: ${ g }` ) );
	if ( ! plan.inserts.length ) {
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
