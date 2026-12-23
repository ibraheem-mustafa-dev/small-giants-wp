// What the basket draft draws in its summary column and above its order lines that WooCommerce's Cart block words or places itself
// (Spec 48 FR-48-55, FR-48-87), read from the cart surface's skeleton inventory (the shown elements, never the draft's words):
//   - the summary: the common parent of the draft's summary rows (a row is a label and an amount, both leaves, the label first). Its
//     first words before the first row are the summary heading (`sgsCheckoutStrings.cartTotalsTitle`: a `content` set on the heading block does not reach the saved template on the run copy, so the heading's words travel the way the total line's do), the last row's label is the
//     total line (`totalLabel`), the one row between naming the delivery charge gives that row's label (`shippingLabel`), the first link after the rows is the checkout button (its words are the Proceed block's `buttonLabel`),
//     and the lines of words and links after that button (a button is no note) are notes placed under the totals.
//   - the free-delivery card: a box holding one line of words with an amount and a progress bar (a wordless track holding a wordless
//     fill), outside the summary and holding no control, drawn above or below the order lines (the first control of the basket is a
//     line's). Its words, with the amount as `%s`, are the block's `freeDeliveryMessage`; the card, its line, its track and its fill are the
//     draft elements the block and its parts are read from; the line said once the amount is met, which no read shows, is the other side
//     of the choice in the draft's own code (lib/draft-wordings.mjs), the surface's draft file before any other.
// Pure. A draft with no such part returns null for it.
import { below, inventoryTree } from './template-piece-account-read.mjs';
import { shownRootElement } from './inventory-root.mjs';
import { safeLink } from './site-build-checkout-content.mjs';
import { HOLE, siblingWordings } from './draft-wordings.mjs';

const ws = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();
const AMOUNT = /[£$€]\s?\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?\s?[£$€]/;
const LETTER = /\p{L}/u;
// The words a shop labels its delivery charge with.
const DELIVERY = /\b(delivery|shipping|postage|carriage|p\s?&\s?p)\b/i;
const live = ( s ) => /\{\{/.test( String( s ?? '' ) );
const isControl = ( n ) => [ 'a', 'button' ].includes( n.tag ) || ( 'input' === n.tag && [ 'submit', 'button' ].includes( String( n.attrs?.type ?? '' ).toLowerCase() ) );
const leaf = ( n ) => ! n.children.length;
const ancestorsOf = ( n ) => {
	const out = [];
	for ( let p = n.parent; p; p = p.parent ) {
		out.push( p );
	}
	return out;
};

// The free-delivery block's parts, by the draft element each is read from.
const BAR_TEXT = '.sgs-free-delivery-bar__text';
const BAR_TRACK = '.sgs-free-delivery-bar__track';
const BAR_FILL = `${ BAR_TRACK } > .sgs-free-delivery-bar__fill`;

// The line the draft says once the amount is met: the one other side, with no amount, of the choice whose side `shown` is, in the
// surface's own draft file `file` first. None, or more than one, is null with a gap (the block keeps its own line).
function metLine( wordings, shown, file, gaps ) {
	const from = ( list ) => [ ...new Set( siblingWordings( list, shown ) ) ].filter( ( t ) => ! t.includes( HOLE ) && ! AMOUNT.test( t ) );
	const own = from( ( wordings || [] ).filter( ( c ) => c.file === file ) );
	const lines = own.length ? own : from( wordings );
	1 !== lines.length && gaps.push( `the free-delivery card's line once the amount is met is not written: the draft's code holds ${ lines.length } other lines${ lines.length ? ` (${ lines.join( ' | ' ) })` : '' }` );
	return 1 === lines.length ? lines[ 0 ] : null;
}

// { strings, checkoutLabel, notes, freeDelivery, gaps } of the basket draft's inventory (see the file header); `link( href, el )` resolves a
// draft link to a site address (null when it goes to none).
export function cartSummaryDraft( { inventory, link = () => null, wordings = null, file = '' } ) {
	const out = { strings: {}, checkoutLabel: null, notes: [], freeDelivery: null, gaps: [] };
	const rootEl = shownRootElement( inventory );
	const tree = rootEl ? inventoryTree( inventory, rootEl.key ) : null;
	if ( ! tree ) {
		return out;
	}
	const byKey = new Map( ( inventory.elements || [] ).map( ( e ) => [ e.key, e ] ) );
	const all = below( tree );
	const rank = new Map( all.map( ( n, i ) => [ n, i ] ) );
	const words = ( n ) => ws( n.text && ! live( n.text ) ? n.text : byKey.get( n.key )?.words );
	const wordsAll = ( n ) => ws( byKey.get( n.key )?.allText ?? words( n ) );

	// The summary rows, and the box that holds them.
	const isRow = ( n ) => n.children.length >= 2 && n.children.every( leaf )
		&& LETTER.test( words( n.children[ 0 ] ) ) && ! AMOUNT.test( words( n.children[ 0 ] ) ) && AMOUNT.test( words( n.children[ n.children.length - 1 ] ) );
	const rows = all.filter( isRow );
	const summary = rows.length >= 2 ? ancestorsOf( rows[ 0 ] ).find( ( a ) => rows.every( ( r ) => ancestorsOf( r ).includes( a ) ) ) ?? null : null;
	if ( summary ) {
		const lastRow = rows[ rows.length - 1 ];
		const title = below( summary ).find( ( n ) => n !== summary && leaf( n ) && LETTER.test( words( n ) ) && rank.get( n ) < rank.get( rows[ 0 ] ) );
		title && ( out.strings.cartTotalsTitle = words( title ) );
		out.strings.totalLabel = words( lastRow.children[ 0 ] );
		// The delivery row: the one row between the first and the total whose label names the delivery charge; its value may be words.
		const delivery = below( summary ).filter( ( n ) => rank.get( n ) > rank.get( rows[ 0 ] ) && rank.get( n ) < rank.get( lastRow ) && ! ancestorsOf( n ).includes( rows[ 0 ] )
			&& n.children.length >= 2 && n.children.every( leaf ) && DELIVERY.test( words( n.children[ 0 ] ) ) && ! AMOUNT.test( words( n.children[ 0 ] ) ) );
		1 === delivery.length && ( out.strings.shippingLabel = words( delivery[ 0 ].children[ 0 ] ) );
		delivery.length > 1 && out.gaps.push( `${ delivery.length } rows of the basket summary name a delivery charge, so the delivery row's label is not written` );
		const after = below( summary ).filter( ( n ) => rank.get( n ) > rank.get( lastRow ) && ! ancestorsOf( n ).includes( lastRow ) );
		const links = after.filter( ( n ) => 'a' === n.tag && LETTER.test( words( n ) ) );
		const checkout = links[ 0 ] ?? null;
		checkout && ( out.checkoutLabel = words( checkout ) );
		for ( const n of after ) {
			if ( n === checkout || ancestorsOf( n ).some( ( a ) => after.includes( a ) && isControl( a ) ) || ! leaf( n ) || ! LETTER.test( words( n ) ) ) {
				continue;
			}
			if ( 'a' === n.tag ) {
				const href = n.attrs?.href ?? '';
				const url = safeLink( link( href, byKey.get( n.key ) ) );
				null === url && out.gaps.push( `the basket's link "${ words( n ) }" goes to "${ href }", which goes to no page of the site, so it is not placed` );
				url && out.notes.push( { key: n.key, linkLabel: words( n ), linkUrl: url, linkLook: { box: byKey.get( n.key )?.box, resolved: byKey.get( n.key )?.resolved, visible: byKey.get( n.key )?.visible } } );
			} else if ( ! isControl( n ) && ! live( n.text ) ) {
				const { resolved, visible, tag } = byKey.get( n.key ) ?? {};
				out.notes.push( { key: n.key, text: words( n ), look: { key: n.key, tag, words: words( n ), resolved, visible } } );
			}
		}
	}

	// The free-delivery card: a box of one line of words with an amount beside a progress bar, outside the summary, holding no control.
	const isBar = ( n ) => ! words( n ) && 1 === n.children.length && leaf( n.children[ 0 ] ) && ! words( n.children[ 0 ] );
	const firstControl = all.find( ( n ) => 'button' === n.tag && ! ( summary && below( summary ).includes( n ) ) );
	const cards = all.filter( ( n ) => ! ( summary && ( below( summary ).includes( n ) || ancestorsOf( n ).includes( summary ) ) )
		&& n.children.some( isBar ) && n.children.filter( ( c ) => leaf( c ) && AMOUNT.test( words( c ) ) ).length === 1
		&& ! below( n ).some( isControl ) );
	if ( cards.length > 1 ) {
		out.gaps.push( `${ cards.length } boxes of the basket draft hold an amount beside a progress bar, so none is placed as the free-delivery card` );
	}
	if ( 1 === cards.length ) {
		const card = cards[ 0 ];
		const line = card.children.find( ( c ) => leaf( c ) && AMOUNT.test( words( c ) ) );
		const bar = card.children.find( isBar );
		out.freeDelivery = {
			key: card.key,
			message: words( line ).replace( AMOUNT, '%s' ),
			// A read with no draft code (`wordings` null) says nothing about the line once the amount is met.
			met: wordings ? metLine( wordings, words( line ), file, out.gaps ) : null,
			slots: { [ BAR_TEXT ]: { tpl: line.key }, [ BAR_TRACK ]: { tpl: bar.key }, [ BAR_FILL ]: { tpl: bar.children[ 0 ].key } },
			side: firstControl && rank.get( card ) > rank.get( firstControl ) ? 'after' : 'before',
		};
	}
	return out;
}
