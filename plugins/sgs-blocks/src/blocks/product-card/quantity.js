/**
 * The buy box's quantity control (sgs/buybox showQuantity, printed by buybox/quantity.php): the rules that keep the
 * number inside what can be bought, and the total the add button shows. view.js's store calls them; a card without the
 * control has none of these context keys and always adds one.
 */

/**
 * The limits of the chosen variation (or of the one product), or null without the control.
 *
 * @param {Object} ctx The buy box's context.
 * @return {Object|null} `{ min, max, step }`.
 */
export function limitsFor( ctx ) {
	return ( ctx.qtyLimits && ctx.qtyLimits[ ctx.selectedKey ] ) || null;
}

/**
 * The number one add carries: the control's own, on the product it was printed for; otherwise 1.
 *
 * @param {Object} ctx The card's or buy box's context.
 * @return {number} The quantity.
 */
export function addQuantity( ctx ) {
	return ctx.qtyFor && ctx.qtyFor === ctx.productId && ctx.qty > 0
		? ctx.qty
		: 1;
}

/**
 * A wished-for number brought inside the limits (`max` 0 means no upper limit) and onto the step.
 *
 * @param {number|string} raw         The typed or stepped number.
 * @param {Object}        limits      The product's limits.
 * @param {number}        limits.min  The least.
 * @param {number}        limits.max  The most (0 for no limit).
 * @param {number}        limits.step The step.
 * @return {{value:number, reason:string}} `reason` is 'least', 'most' or 'step' when the number had to change, else ''.
 */
export function fitQuantity( raw, { min, max, step } ) {
	const wished = Math.round( Number( raw ) );
	if ( ! Number.isFinite( wished ) || wished < min ) {
		return { value: min, reason: 'least' };
	}
	if ( max > 0 && wished > max ) {
		return { value: max, reason: 'most' };
	}
	const value = min + Math.floor( ( wished - min ) / step ) * step;
	return { value, reason: value === wished ? '' : 'step' };
}

/**
 * A combo whose amounts are those of `qty` of it, for the price formatter.
 *
 * @param {Object} combo The chosen variation's prices.
 * @param {number} qty   How many.
 * @return {Object} A copy with multiplied amounts.
 */
export function totalCombo( combo, qty ) {
	const total = { ...combo };
	for ( const amount of [ 'priceMinor', 'exMinor', 'taxMinor' ] ) {
		if ( null !== total[ amount ] && undefined !== total[ amount ] ) {
			total[ amount ] *= qty;
		}
	}
	return total;
}

/**
 * The sentence a screen reader hears for a new number.
 *
 * @param {Object} ctx    The buy box's context.
 * @param {number} value  The number.
 * @param {string} reason Why it changed, as fitQuantity() gives it.
 * @return {string} The sentence.
 */
export function quantitySentence( ctx, value, reason ) {
	const words = ctx.qtyWords || {};
	return String( words[ reason || 'now' ] || '%d' ).replace( '%d', value );
}

/**
 * Set the number and say it.
 *
 * @param {Object}        ctx The buy box's context.
 * @param {number|string} raw The wished-for number.
 */
function choose( ctx, raw ) {
	const limits = limitsFor( ctx );
	if ( limits ) {
		const { value, reason } = fitQuantity( raw, limits );
		ctx.qty = value;
		ctx.qtySaid = quantitySentence( ctx, value, reason );
	}
}

/**
 * The minus (-1) or plus (+1) button. Nothing happens at the limit.
 *
 * @param {Object} ctx       The buy box's context.
 * @param {number} direction -1 or 1.
 */
export function stepQuantity( ctx, direction ) {
	const limits = limitsFor( ctx );
	if ( ! limits ) {
		return;
	}
	const next = fitQuantity( ctx.qty + direction * limits.step, limits ).value;
	if ( next !== ctx.qty ) {
		choose( ctx, next );
	}
}

/**
 * A typed number: the box always ends up showing what will be added.
 *
 * @param {Object}           ctx   The buy box's context.
 * @param {HTMLInputElement} input The number box.
 */
export function typeQuantity( ctx, input ) {
	choose( ctx, input.value );
	input.value = String( ctx.qty );
}

/**
 * Keep the control, the button's total and the express payment buttons' hidden number in step with the chosen
 * variation and number. Run by the control's data-wp-watch.
 *
 * @param {Object}   ctx    The buy box's context.
 * @param {Element}  ref    The control.
 * @param {Function} format `( combo, ctx )` → price string.
 */
export function syncQuantity( ctx, ref, format ) {
	const limits = limitsFor( ctx );
	const combo = ctx.combos && ctx.combos[ ctx.selectedKey ];
	const shown = ctx.priceDisplay;
	if ( ! limits || ! ref ) {
		return;
	}
	const { value, reason } = fitQuantity( ctx.qty, limits );
	if ( value !== ctx.qty ) {
		ctx.qty = value;
		ctx.qtySaid = quantitySentence( ctx, value, reason );
	}
	ctx.qtyHidden = limits.max > 0 && limits.max <= limits.min;
	ctx.qtyAtMin = value <= limits.min;
	ctx.qtyAtMax = limits.max > 0 && value + limits.step > limits.max;
	ctx.totalDisplay = combo ? format( combo, value ) : shown;

	const input = ref.querySelector( 'input' );
	if ( input ) {
		input.min = String( limits.min );
		input.step = String( limits.step );
		if ( limits.max > 0 ) {
			input.max = String( limits.max );
		} else {
			input.removeAttribute( 'max' );
		}
		input.value = String( value );
	}
	// A choice flow on the page (the same product, with options) prices the same number.
	if ( ref.dataset.count !== String( value ) ) {
		ref.dataset.count = String( value );
		window.dispatchEvent( new CustomEvent( 'sgs-quantity-change' ) );
	}
	const express = ref
		.closest( '.wp-block-sgs-buybox' )
		?.querySelector( '.sgs-buybox__express input[name="quantity"]' );
	if ( express && express.value !== String( value ) ) {
		express.value = String( value );
		express.dispatchEvent( new Event( 'change', { bubbles: true } ) );
	}
}
