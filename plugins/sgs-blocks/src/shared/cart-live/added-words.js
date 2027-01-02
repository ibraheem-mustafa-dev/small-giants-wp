/**
 * The words a button shows after a good add: they stand in place of its own label and price, then give way to them again.
 *
 * A button that says something carries `data-sgs-added` (and, where the words go back by themselves, `data-sgs-added-ms`;
 * without it they stay until the shopper changes a choice). Used by the buy box, its add-to-basket bar, the product card and
 * the account page's "order again".
 */

const LABEL = '.buybox__cart-label, .product-card__cart-label';
const REPLACED = `${ LABEL }, .buybox__cart-separator, .buybox__cart-price`;
const QUANTITY_STEP = '.sgs-buybox__quantity-step';
// What a shopper's change of choice raises inside a buy box: the option picker, the picks and note, and the quantity field.
const CHOICE_EVENTS = [
	'sgs:option-selected',
	'sgs:picks-changed',
	'change',
	'input',
];

const restorers = new WeakMap();

/**
 * Shows `words` on a button.
 *
 * @param {HTMLElement} button The button or link.
 * @param {string}      words  What it says.
 * @return {Function} Puts the button's own words back.
 */
export function showWords( button, words ) {
	restorers.get( button )?.();
	const label = button.querySelector( LABEL );
	if ( ! label ) {
		const own = button.textContent;
		button.textContent = words;
		return () => {
			button.textContent = own;
		};
	}
	// The button's own nodes are hidden, never rewritten: the price in them is still bound to the choice.
	const hidden = Array.from( button.querySelectorAll( REPLACED ) ).filter(
		( el ) => ! el.hidden
	);
	const said = label.cloneNode( false );
	said.textContent = words;
	hidden.forEach( ( el ) => ( el.hidden = true ) );
	label.after( said );
	return () => {
		said.remove();
		hidden.forEach( ( el ) => ( el.hidden = false ) );
		restorers.delete( button );
	};
}

/**
 * The buttons that answer an add made by `form`: its own, and the buy box's bar.
 *
 * @param {HTMLFormElement} form The add-to-basket form.
 * @return {HTMLElement[]} Those with words to say.
 */
function saying( form ) {
	return [
		...form.querySelectorAll( '[data-sgs-added]' ),
		...( form
			.closest( '.sgs-buybox' )
			?.querySelectorAll( '.sgs-buybox__bar [data-sgs-added]' ) ?? [] ),
	];
}

/**
 * Says each button's words once its add has gone through.
 *
 * @param {HTMLFormElement} form The form that added.
 */
export function showAddedWords( form ) {
	if ( ! form?.querySelectorAll ) {
		return;
	}
	for ( const button of saying( form ) ) {
		const restore = showWords( button, button.dataset.sgsAdded );
		const root = button.closest( '.sgs-buybox' ) ?? form;
		const ms = Number( button.dataset.sgsAddedMs ) || 0;
		let timer = 0;
		const back = () => {
			CHOICE_EVENTS.forEach( ( type ) =>
				root.removeEventListener( type, back, true )
			);
			root.removeEventListener( 'click', stepped, true );
			window.clearTimeout( timer );
			restore();
			restorers.delete( button );
		};
		const stepped = ( event ) => {
			if ( event.target.closest?.( QUANTITY_STEP ) ) {
				back();
			}
		};
		if ( ms ) {
			timer = window.setTimeout( back, ms );
		} else {
			CHOICE_EVENTS.forEach( ( type ) =>
				root.addEventListener( type, back, true )
			);
			root.addEventListener( 'click', stepped, true );
		}
		restorers.set( button, back );
	}
}
