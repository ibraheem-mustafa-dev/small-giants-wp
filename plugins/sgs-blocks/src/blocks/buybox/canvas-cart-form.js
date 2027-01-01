/**
 * The editor canvas's add-to-basket form, as render.php prints it: the Add to Cart button, and with
 * keepAddToCartWithFlow on (and the button not set to open a popup that names one, and not the guided layout) the linked
 * flow's opener beside it in the side-by-side wrapper, after it or, with openerBeforeAddToCart, before it (Spec 43 FR-43-25). The canvas cannot know whether the product links a
 * flow (product meta), so the opener shows whenever those conditions hold, labelled as the flow's button.
 */
import { __ } from '@wordpress/i18n';
import AuthoredText from '../../components/AuthoredText';
import { presetNames } from '../button/preset-names';

/**
 * Whether the flow's opener shows beside Add to Cart: the same conditions render.php applies through
 * includes/buybox-linked-flow.php::sgs_buybox_apply_linked_flow(). The setting is on, the layout is not guided, and the
 * button does not open a named popup (a popup action with no popup named falls back to cart mode, so the opener shows).
 *
 * @param {Object} attributes Block attributes.
 * @return {boolean} True when the opener shows.
 */
export function keepsFlowOpener( attributes ) {
	if (
		! attributes.keepAddToCartWithFlow ||
		'guided' === ( attributes.buyboxLayout || 'standard' )
	) {
		return false;
	}
	// As sanitize_key() and sanitize_text_field() read the two settings.
	const action = String( attributes.addToCartAction || 'cart' )
		.toLowerCase()
		.replace( /[^a-z0-9_-]/g, '' );
	const popup = String( attributes.addToCartModalId || '' )
		.replace( /<[^>]*>/g, '' )
		.trim();
	return ! ( 'modal' === action && '' !== popup );
}

/**
 * @param {Object} props
 * @param {Object} props.attributes    Block attributes.
 * @param {string} props.cartVariant   The Add to Cart preset modifier (' buybox__add-to-cart--<slug>' or '').
 * @param {Object} props.cartStyle     The Add to Cart button's own canvas style.
 * @param {Object} [props.openerStyle] The flow opener's own canvas style (`buttonKitStyle( attributes, 'flowOpener', ... )`): the
 *                                     kit's look settings, as the page prints them.
 * @param {string} [props.noteColour]  The resolved `openerNoteColour`: with it set the opener previews a placeholder note in that
 *                                     colour (the note's words live on the linked flow, which the canvas cannot read).
 * @param {Object} [props.quantity]    The quantity control's canvas styles `{ gap, pill, number, step }` (canvas-mock.js),
 *                                     previewed with showQuantity on.
 * @return {Element} The form, or the form and the flow opener in their wrapper.
 */
export function cartFormMock( {
	attributes,
	cartVariant,
	cartStyle,
	openerStyle,
	noteColour,
	quantity = {},
} ) {
	const button = (
		<span
			className={ `wp-element-button buybox__add-to-cart${ cartVariant }` }
			style={ cartStyle }
		>
			<AuthoredText
				value={
					attributes.addToCartLabel ||
					__( 'Add to Cart', 'sgs-blocks' )
				}
			/>
		</span>
	);
	const form = attributes.showQuantity ? (
		<div
			className="buybox__cart-form buybox__cart-form--with-quantity"
			style={ { gap: quantity.gap } }
		>
			<div className="sgs-buybox__quantity" style={ quantity.pill }>
				{ /* Buttons, as the page prints them: a button centres its sign in the stretched step. */ }
				<button type="button" className="sgs-buybox__quantity-step sgs-buybox__quantity-step--less" style={ quantity.step } tabIndex={ -1 } aria-hidden="true" aria-disabled="true">
					&minus;
				</button>
				<span className="sgs-buybox__quantity-number" style={ quantity.number }>
					1
				</span>
				<button type="button" className="sgs-buybox__quantity-step sgs-buybox__quantity-step--more" style={ quantity.step } tabIndex={ -1 } aria-hidden="true">
					+
				</button>
			</div>
			{ button }
		</div>
	) : (
		<div className="buybox__cart-form">{ button }</div>
	);
	if ( ! keepsFlowOpener( attributes ) ) {
		return form;
	}
	// As sgs_buybox_flow_opener_html(): the preset the opener's own style names, else the secondary look, or the plain base
	// look when Add to Cart is already secondary.
	const openerLook = presetNames().includes( attributes.flowOpenerStyle )
		? ` buybox__add-to-cart--${ attributes.flowOpenerStyle }`
		: 'secondary' === attributes.addToCartStyle
		? ''
		: ' buybox__add-to-cart--secondary';
	const opener = (
		<div className="buybox__cart-form buybox__cart-form--modal">
			<span
				className={ `wp-element-button buybox__add-to-cart${ openerLook } buybox__add-to-cart--flow-opener` }
				style={ openerStyle }
			>
				<span className="buybox__cart-label">
					{ __( 'Flow button (from the linked flow)', 'sgs-blocks' ) }
				</span>
				{ attributes.openerNoteColour && (
					<span
						className="buybox__add-to-cart-note"
						style={ { color: noteColour } }
					>
						{ __( 'Note (from the linked flow)', 'sgs-blocks' ) }
					</span>
				) }
			</span>
		</div>
	);
	// openerBeforeAddToCart: the opener first, as render.php prints it.
	return (
		<div
			className={ `sgs-buybox__cart-actions sgs-buybox__cart-actions--with-flow${
				'stacked' === attributes.cartActionsLayout
					? ' sgs-buybox__cart-actions--stacked'
					: ''
			}` }
		>
			{ attributes.openerBeforeAddToCart ? opener : form }
			{ attributes.openerBeforeAddToCart ? form : opener }
		</div>
	);
}

/**
 * The instalments note under the button (instalmentsNote), as render.php prints it: the typed note with a sample amount in
 * place of its first %s (the canvas has no product price), so the note's look settings show where the client edits them.
 *
 * @param {Object} attributes Block attributes.
 * @return {Element|null} The note, or null while no note is set.
 */
export function instalmentsNoteMock( attributes ) {
	const note = String( attributes.instalmentsNote || '' ).trim();
	if ( ! note ) {
		return null;
	}
	// The amount is a real element between the note's two halves, as sgs_instalments_note_fill() places it (no %s: after
	// the note and a space).
	// A note marked in pieces prints each piece in its own element, as the front end does.
	const pieces = [
		...note.matchAll(
			/<span class="sgs-buybox__instalments-piece">([\s\S]*?)<\/span>/g
		),
	].map( ( m ) => m[ 1 ] );
	const amountAt = ( text, last ) => {
		const at = text.indexOf( '%s' );
		if ( at < 0 && ! last ) {
			return <AuthoredText value={ text } />;
		}
		const before = at < 0 ? `${ text } ` : text.slice( 0, at );
		const after = at < 0 ? '' : text.slice( at + 2 );
		return (
			<>
				<AuthoredText value={ before } />
				<span className="sgs-buybox__instalments-amount">£10.00</span>
				{ after && <AuthoredText value={ after } /> }
			</>
		);
	};
	return (
		<p className="sgs-buybox__instalments">
			{ pieces.length
				? pieces.map( ( piece, i ) => (
						<span
							key={ i }
							className="sgs-buybox__instalments-piece"
						>
							{ amountAt(
								piece,
								i === pieces.length - 1 &&
									! note.includes( '%s' )
							) }
						</span>
				  ) )
				: amountAt( note, true ) }
		</p>
	);
}
