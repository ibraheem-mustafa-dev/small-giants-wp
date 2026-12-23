/**
 * Whether the basket holds a product, or a variation of it.
 *
 * A Store API line's `id` is the variation's for a variable product and carries no parent, so the framework names the
 * product in the line's extension data (`includes/cart-item-extensions.php`, `extensions.sgs.productId`).
 *
 * @package
 */

/**
 * @param {Object} cart      A cart in the Store API's shape.
 * @param {number} productId The product (or variation) asked about.
 * @return {boolean} Whether a line is it.
 */
export function basketHasProduct( cart, productId ) {
	const id = Number( productId ) || 0;
	const lines = Array.isArray( cart?.items ) ? cart.items : [];
	return (
		id > 0 &&
		lines.some(
			( line ) =>
				id === Number( line.id ) ||
				id === Number( line.parent_id ) ||
				id === Number( line.extensions?.sgs?.productId )
		)
	);
}
