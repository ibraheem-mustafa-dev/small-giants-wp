/**
 * SGS Choice Flow — how many the flow adds (Spec 27 FR-30-34).
 *
 * The product block on the page may hold a quantity control (sgs/buybox showQuantity). A flow for the same product adds and
 * prices that many, each with the same choices; a flow replacing a basket line, or on a page with no control, adds one.
 */

import { replaceFields } from './flow-replace.js';

/**
 * @param {number} productId The product the flow is buying.
 * @return {number} The count the page's control shows for it, at least 1.
 */
export function flowQuantity( productId ) {
	if ( replaceFields( true ).replaces ) {
		return 1;
	}
	const input = document.querySelector(
		`.sgs-buybox__quantity[data-product="${ Number(
			productId
		) }"] input[name="quantity"]`
	);
	return Math.max( 1, parseInt( input?.value, 10 ) || 1 );
}
