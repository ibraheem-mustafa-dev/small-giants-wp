// What the draft leaves out of its order summary, planned on WooCommerce's checkout (lib/site-build-checkout-content.mjs reads the
// draft and applies the plan):
//   - the summary a phone folds behind a bar: a row the draft's opened panel does not draw is hidden inside the clone's opened panel
//     at the widths the draft folds at. A row that is a block of its own takes the device visibility setting (`sgsHideOnMobile`,
//     `sgsHideOnTablet`; includes/device-visibility.php), any other row goes to the Checkout block's Custom CSS. The bar itself
//     shows the total, so the shopper always sees it;
//   - the delivery line at 768 and wider: a draft whose line holds its label and its price only hides the delivery method's name
//     WooCommerce prints under them;
//   - a product's own description under its name, which WooCommerce prints on every basket line, on the Cart and the Checkout block: hidden
//     unless a repeated line of the draft draws prose (`plainLines`).
// A draft that folds nothing, or whose panel is not found, hides nothing in the panel. Pure.
import { below } from './template-piece-account-read.mjs';
import { AMOUNT_IN, WC, elementKids, ownText, templateBelow } from './site-build-checkout-content.mjs';

const NAMES = { subtotal: /^sub-?\s?total\b/i, delivery: /^(delivery|shipping|postage)\b/i, total: /^(order |grand )?total\b/i };
const FREE = /^free$/i;
// A gift card box or line, by the words the draft gives it.
const GIFT_CARD = /\bgift[\s-]?(card|voucher|certificate)/i;
const live = ( s ) => /\{\{/.test( s );
const COUPON = 'woocommerce/checkout-order-summary-coupon-form-block';
const rowBlock = ( name ) => `woocommerce/checkout-order-summary-${ name }-block`;
const OPENED = '& .wc-block-components-checkout-order-summary__content.is-open';
const DELIVERY_NAME = '.wc-block-components-totals-shipping .wc-block-components-totals-item__description';
// A product's description on a basket line, hidden for a draft whose lines draw none (the rule stands in the Custom CSS of the Cart or the
// Checkout block).
export const NO_LINE_TEXT = '& .wc-block-components-product-metadata__description { display: none; }';
export const NO_LINE_TEXT_NOTE = 'The basket lines show no product description';
const PROSE_WORDS = 12;
// The visibility setting and the last width of each folded range, as the setting's own classes hide them.
const FOLDS = { mobile: { settings: [ 'sgsHideOnMobile' ], to: 767.98 }, tablet: { settings: [ 'sgsHideOnMobile', 'sgsHideOnTablet' ], to: 1023.98 } };

// The opened panel of the bar `onClick` names in the draft's template (`tpl`, every template element): the conditional part right
// after the bar that repeats the item lines; null when the bar or such a part is not found once.
function panelOf( tpl, onClick ) {
	const bars = onClick ? tpl.filter( ( t ) => 'button' === t.tag && Object.values( t.attrs || {} ).includes( onClick ) ) : [];
	let at = 1 === bars.length ? bars[ 0 ] : null;
	while ( at && /^sc-/.test( at.parent?.tag || '' ) ) {
		at = at.parent;
	}
	const beside = at?.parent ? elementKids( at.parent ) : [];
	const next = beside[ beside.indexOf( at ) + 1 ];
	return at && 'sc-if' === next?.tag && [ ...templateBelow( next ) ].some( ( t ) => 'sc-for' === t.tag ) ? next : null;
}

// False where a repeated line of the draft draws prose (a text of twelve words or more), so WooCommerce's description is kept; else true.
// A draft read with an empty basket shows no line, and the description is left out too: a basket line is a name, its choices and a price.
export function plainLines( inventory ) {
	const lines = [ ...( inventory?.elements || [] ), ...( inventory?.revealed || [] ) ].filter( ( e ) => ( e.membership || [] ).some( ( m ) => 'sc-for' === m.kind ) );
	return lines.every( ( e ) => String( e.words || '' ).split( /\s+/ ).filter( ( w ) => /\p{L}/u.test( w ) ).length < PROSE_WORDS );
}

// What the draft's summary draws: { deliveryNameless: the delivery line holds its label and its price only, fold: null or { at:
// 'mobile' | 'tablet', draws: [ 'discount' | 'subtotal' | 'delivery' | 'total' | 'giftCard' ] }, gaps }. `summary` is the wide summary's inventory
// node, `rendered( n )` a node's shown words, `bar` the folding bar (null: the draft folds nothing) as { onClick, tablet }, `tpl` the
// draft's template elements.
export function summaryRead( { summary, rendered, bar, tpl } ) {
	const gaps = [];
	const price = ( n ) => AMOUNT_IN.test( rendered( n ) ) || FREE.test( rendered( n ) );
	const line = summary ? below( summary ).find( ( n ) => n.children.length > 1 && NAMES.delivery.test( rendered( n.children[ 0 ] ) ) && n.children.slice( 1 ).some( ( c ) => below( c ).some( price ) ) ) : null;
	const worded = line ? below( line ).filter( ( n ) => rendered( n ) ) : [];
	const deliveryNameless = !! line && worded.every( ( n ) => price( n ) || n === worded[ 0 ] );
	if ( ! bar ) {
		return { deliveryNameless, fold: null, gaps };
	}
	const panel = panelOf( tpl, bar.onClick );
	if ( ! panel ) {
		gaps.push( 'the draft folds its order summary, but the part its bar opens is not found, so every row of the opened summary is kept' );
		return { deliveryNameless, fold: null, gaps };
	}
	const parts = [ ...templateBelow( panel ) ];
	const texts = parts.map( ( t ) => ownText( t ).trim() );
	// A line whose name the draft's script words is not read, so nothing is hidden on its account.
	const loops = parts.filter( ( t ) => 'sc-for' === t.tag ).flatMap( ( t ) => [ ...templateBelow( t ) ] );
	if ( parts.some( ( t ) => live( ownText( t ) ) && ! loops.includes( t ) && elementKids( t.parent ).length > 1 && t === elementKids( t.parent )[ 0 ] ) ) {
		gaps.push( 'the draft\'s opened order summary has a line named by its script, so every row of the opened summary is kept' );
		return { deliveryNameless, fold: null, gaps };
	}
	const draws = Object.keys( NAMES ).filter( ( k ) => texts.some( ( s ) => NAMES[ k ].test( s ) ) );
	// A field worded as a gift card (on itself or on the label round it) is the gift card box, not the discount box.
	const giftCard = ( t ) => [ ownText( t ), t.attrs?.placeholder, t.attrs?.[ 'aria-label' ], 'input' === t.tag ? ownText( t.parent ) : '' ].some( ( s ) => GIFT_CARD.test( String( s || '' ) ) );
	parts.some( ( t ) => 'input' === t.tag && ! /^(checkbox|radio|hidden)$/i.test( String( t.attrs?.type || '' ) ) && ! giftCard( t ) ) && draws.unshift( 'discount' );
	parts.some( giftCard ) && draws.push( 'giftCard' );
	return { deliveryNameless, fold: { at: bar.tablet ? 'tablet' : 'mobile', draws }, gaps };
}

// The settings that leave those rows out: planCheckoutContent's `sets` ([ { block, attrs, why } ]).
export function summarySets( read ) {
	const sets = [];
	const css = [];
	const labels = [];
	if ( read?.fold ) {
		const { settings, to } = FOLDS[ read.fold.at ];
		const drawn = ( k ) => read.fold.draws.includes( k );
		const hidden = Object.fromEntries( settings.map( ( s ) => [ s, true ] ) );
		const hide = ( block, what ) => sets.push( { block, attrs: { ...hidden }, why: `the draft's folded summary draws no ${ what }` } );
		const rows = [];
		drawn( 'discount' ) || hide( COUPON, 'discount box' );
		// The totals block also holds the gift card row (WooCommerce's discounts slot), so a panel that draws one keeps the block.
		if ( ! drawn( 'subtotal' ) && ! drawn( 'delivery' ) && ! drawn( 'giftCard' ) ) {
			hide( WC.summaryTotals, 'subtotal or delivery line' );
		} else {
			drawn( 'subtotal' ) || hide( rowBlock( 'subtotal' ), 'subtotal' );
			drawn( 'delivery' ) || hide( rowBlock( 'shipping' ), 'delivery line' );
			drawn( 'giftCard' ) || rows.push( `${ OPENED } .wc-block-components-totals-wrapper:has(.sgs-gift-card-panel)` );
			read.deliveryNameless && rows.push( `${ OPENED } ${ DELIVERY_NAME }` );
		}
		drawn( 'total' ) || rows.push( `${ OPENED } .wc-block-components-totals-wrapper:has(> .wc-block-components-totals-footer-item)` );
		if ( rows.length ) {
			css.push( `@media (max-width: ${ to }px) { ${ rows.join( ', ' ) } { display: none; } }` );
			labels.push( 'Rows the draft\'s folded order summary does not draw' );
		}
	}
	if ( read?.deliveryNameless ) {
		css.push( `@media (min-width: 768px) { & ${ DELIVERY_NAME } { display: none; } }` );
		labels.push( 'The delivery line shows its label and price only' );
	}
	if ( read?.plainLines ) {
		css.push( NO_LINE_TEXT );
		labels.push( NO_LINE_TEXT_NOTE );
	}
	css.length && sets.push( { block: WC.checkout, attrs: { sgsCustomCss: css.join( ' ' ), sgsCustomCssNote: labels.join( '; ' ) }, why: 'summary rows the draft does not draw' } );
	return sets;
}
