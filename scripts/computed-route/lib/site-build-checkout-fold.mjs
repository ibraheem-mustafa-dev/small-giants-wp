// What the draft leaves out of its order summary, planned on WooCommerce's checkout (lib/site-build-checkout-content.mjs reads the
// draft and applies the plan):
//   - the delivery line at 768 and wider: a draft whose line holds its label and its price only hides the delivery method's name
//     WooCommerce prints under them.
// Pure.
import { below } from './template-piece-account-read.mjs';
import { AMOUNT_IN, WC } from './site-build-checkout-content.mjs';

const NAMES = { delivery: /^(delivery|shipping|postage)\b/i };
const FREE = /^free$/i;
const DELIVERY_NAME = '.wc-block-components-totals-shipping .wc-block-components-totals-item__description';

// What the draft's summary draws: { deliveryNameless: the delivery line holds its label and its price only }. `summary` is the wide
// summary's inventory node, `rendered( n )` a node's shown words.
export function summaryRead( { summary, rendered } ) {
	const price = ( n ) => AMOUNT_IN.test( rendered( n ) ) || FREE.test( rendered( n ) );
	const line = summary ? below( summary ).find( ( n ) => n.children.length > 1 && NAMES.delivery.test( rendered( n.children[ 0 ] ) ) && n.children.slice( 1 ).some( ( c ) => below( c ).some( price ) ) ) : null;
	const worded = line ? below( line ).filter( ( n ) => rendered( n ) ) : [];
	const deliveryNameless = !! line && worded.every( ( n ) => price( n ) || n === worded[ 0 ] );
	return { deliveryNameless };
}

// The settings that leave that out: planCheckoutContent's `sets` ([ { block, attrs, why } ]).
export function summarySets( read ) {
	const sets = [];
	if ( read?.deliveryNameless ) {
		sets.push( { block: WC.checkout, attrs: { sgsCustomCss: `@media (min-width: 768px) { & ${ DELIVERY_NAME } { display: none; } }`, sgsCustomCssNote: 'The delivery line shows its label and price only' }, why: 'summary rows the draft does not draw' } );
	}
	return sets;
}
