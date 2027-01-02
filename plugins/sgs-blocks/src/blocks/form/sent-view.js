/**
 * SGS Form — the sent view (`successDisplay: replace`), the typed values its words quote, and the fresh form its
 * reset button gives back. The server side is includes/forms/sent-view.php.
 *
 * @package SGS\Blocks
 */
import { fieldValueText } from './review-cards.js';

// Several answers inside the sent words read as a sentence lists them, in the page's language; an English page
// lists the British way (a, b and c).
const asSentence = ( values ) => {
	const lang = document.documentElement.lang;
	const locale = ! lang || /^en\b/i.test( lang ) ? 'en-GB' : lang;
	return new Intl.ListFormat( locale ).format( values );
};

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
	return (
		field ? fieldValueText( field, asSentence ) : control.value
	).trim();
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
	if ( 'true' === formRoot.dataset.sgsHidesBeside ) {
		hideBeside( formRoot );
	}
}

// What each form hid beside itself, so a reset puts back only its own.
const hiddenBeside = new WeakMap();

/**
 * Hide what shares the form's row: the other children of the nearest grid or row it sits in, never past the page's
 * main content. The form's own column then takes the row.
 *
 * @param {HTMLElement} formRoot The form wrapper element.
 */
function hideBeside( formRoot ) {
	for (
		let at = formRoot;
		at.parentElement && ! at.matches( 'main, .entry-content, body' );
		at = at.parentElement
	) {
		const style = formRoot.ownerDocument.defaultView.getComputedStyle(
			at.parentElement
		);
		const row =
			style.display.endsWith( 'grid' ) ||
			( style.display.endsWith( 'flex' ) &&
				! style.flexDirection.startsWith( 'column' ) );
		const others = [ ...at.parentElement.children ].filter(
			( el ) => el !== at && ! el.matches( 'style, script, template' )
		);
		if ( row && others.length ) {
			others.forEach( ( el ) =>
				el.classList.add( 'sgs-form-beside-hidden' )
			);
			at.classList.add( 'sgs-form-alone' );
			hiddenBeside.set( formRoot, { others, at } );
			return;
		}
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
	const hidden = hiddenBeside.get( formRoot );
	if ( hidden ) {
		hidden.others.forEach( ( el ) =>
			el.classList.remove( 'sgs-form-beside-hidden' )
		);
		hidden.at.classList.remove( 'sgs-form-alone' );
		hiddenBeside.delete( formRoot );
	}
}
