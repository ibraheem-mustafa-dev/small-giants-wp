/**
 * SGS Form — the sent view (`successDisplay: replace`), the typed values its words quote, and the fresh form its
 * reset button gives back. The server side is includes/forms/sent-view.php.
 *
 * @package SGS\Blocks
 */
import { fieldValueText } from './review-cards.js';

/**
 * What the visitor entered under a field name, as they saw it: a tile's or option's label rather than its value.
 *
 * @param {HTMLFormElement} formEl The form.
 * @param {string}          name   Submission name of the field.
 * @return {string} The text, or '' when unanswered.
 */
function typedValue( formEl, name ) {
	const control = Array.from( formEl.elements ).find(
		( el ) =>
			! el.disabled && ( el.name === name || el.name === `${ name }[]` )
	);
	if ( ! control ) {
		return '';
	}
	const chosen =
		'SELECT' === control.tagName ||
		'radio' === control.type ||
		'checkbox' === control.type;
	const field = chosen ? control.closest( '.sgs-form-field' ) : null;
	return ( field ? fieldValueText( field ) : control.value ).trim();
}

/**
 * Fill the typed-value holders of the sent words and, when the form has a sent view, put it in the form's place and
 * move focus to it.
 *
 * @param {HTMLElement}     formRoot The form wrapper element.
 * @param {HTMLFormElement} formEl   The form, still holding what was sent.
 * @param {number}          [id]     The sent message's id; 0 when the form keeps no messages.
 */
export function showSentView( formRoot, formEl, id = 0 ) {
	formRoot.querySelectorAll( '.sgs-form__sent-reference' ).forEach( ( holder ) => {
		holder.textContent = id ? `${ holder.dataset.sgsPrefix || '' }${ id }` : '';
	} );
	formRoot
		.querySelectorAll( '.sgs-form__sent-value' )
		.forEach( ( holder ) => {
			const value = typedValue( formEl, holder.dataset.sgsField );
			const shown =
				'lower' === holder.dataset.sgsCase
					? value.toLocaleLowerCase()
					: value;
			holder.textContent = shown || holder.dataset.sgsFallback || '';
		} );

	const view = formRoot.querySelector( '.sgs-form__sent' );
	if ( view ) {
		formRoot.classList.add( 'sgs-form--sent' );
		view.hidden = false;
		view.focus();
	}
}

/**
 * Empty the form for another message and take the sent view away.
 *
 * @param {HTMLElement} formRoot The form wrapper element.
 */
export function restoreForm( formRoot ) {
	const formEl = formRoot.querySelector( 'form' );
	if ( ! formEl ) {
		return;
	}
	formEl.reset();
	formEl.querySelectorAll( 'input[data-file-id]' ).forEach( ( input ) => {
		input.setAttribute( 'data-file-id', '' );
	} );
	formEl.querySelectorAll( '.sgs-form-file__preview' ).forEach( ( preview ) => {
		preview.replaceChildren();
		preview.hidden = true;
	} );
	// Tiles and conditional fields follow the restored values through the listeners a visitor's change reaches.
	formEl
		.querySelectorAll(
			'input:not([type="file"]):not([type="hidden"]), select, textarea'
		)
		.forEach( ( field ) => {
			field.dispatchEvent( new Event( 'change', { bubbles: true } ) );
		} );
	formRoot.classList.remove( 'sgs-form--sent' );
}
