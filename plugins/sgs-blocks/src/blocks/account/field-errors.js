/**
 * sgs/account — errors under the fields (fieldErrorsInline on).
 *
 * Checks an account form before it is sent and writes each message under the box it is about, in place of the
 * browser's popup and of a message bar at the top of the page. The words come from the root's data-sgs-field-errors
 * (Account_Field_Errors::words_json), which also prints the server's own answers in the same lines. Without this module
 * the form is sent and the server says the same.
 *
 * A page that comes back with an error opens on the first wrong field, whose description is its message.
 */

const ROOT = '[data-sgs-field-errors]';
const LINE = 'sgs-account__reset-error--field';
// The new-password form's own list of errors, printed by the server under the same id.
const RESET_LIST = 'sgs-reset-errors';
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const NEW_PASSWORDS = [ 'reg_password', 'password_1' ];
// Boxes that take an email address although their type is text.
const EMAIL_IDS = [ 'username', 'user_login' ];
const PASSWORD_CHANGE = [ 'password_current', 'password_1', 'password_2' ];

/**
 * @param {HTMLElement} field A form field.
 * @return {boolean} Whether the visitor can see it.
 */
function shown( field ) {
	return field.getClientRects().length > 0;
}

/**
 * The field's name inside a sentence: its own in the words, else its label without the required mark.
 *
 * @param {HTMLElement} field A form field.
 * @param {Object}      names Names by field id.
 * @return {string} The name.
 */
function nameOf( field, names ) {
	if ( names?.[ field.id ] ) {
		return names[ field.id ];
	}
	const label = field.labels?.[ 0 ]?.cloneNode( true );
	label
		?.querySelectorAll(
			'.required, .optional, .screen-reader-text, input, select'
		)
		.forEach( ( el ) => el.remove() );
	const text = ( label?.textContent || '' ).replace( /\s+/g, ' ' ).trim();
	return text.charAt( 0 ).toLowerCase() + text.slice( 1 );
}

/**
 * What is wrong with one field.
 *
 * @param {HTMLElement} field    The field.
 * @param {Object}      words    The root's words.
 * @param {boolean}     required Whether it must be filled.
 * @return {string} The message, or ''.
 */
export function messageFor( field, words, required ) {
	const value = 'password' === field.type ? field.value : field.value.trim();
	const least = parseInt( /\d+/.exec( words.short || '' )?.[ 0 ] ?? '0', 10 );
	if ( 'checkbox' === field.type || 'radio' === field.type ) {
		return field.validationMessage;
	}
	if ( '' === value ) {
		if ( ! required ) {
			return '';
		}
		if ( 'email' === field.type || EMAIL_IDS.includes( field.id ) ) {
			return words.email;
		}
		return least && NEW_PASSWORDS.includes( field.id )
			? words.short
			: words.required.replace( '{field}', nameOf( field, words.names ) );
	}
	if ( 'email' === field.type && ! EMAIL.test( value ) ) {
		return words.email;
	}
	if ( least && NEW_PASSWORDS.includes( field.id ) && value.length < least ) {
		return words.short;
	}
	if (
		'password_2' === field.id &&
		value !== field.form.querySelector( '#password_1' )?.value
	) {
		return words.mismatch;
	}
	return field.validationMessage;
}

/**
 * Every wrong field of a form, in its order.
 *
 * @param {HTMLFormElement}  form      The form.
 * @param {Object}           words     The root's words.
 * @param {HTMLElement|null} submitter The button pressed.
 * @return {Array<[HTMLElement, string]>} Each wrong field and its message.
 */
export function findErrors( form, words, submitter ) {
	// The password card's own button asks for the password boxes; any other asks for them once one is filled.
	const changing =
		!! submitter?.closest( '.sgs-account__edit-card--password' ) ||
		PASSWORD_CHANGE.some(
			( id ) => form.querySelector( `#${ id }` )?.value
		);
	return Array.from( form.querySelectorAll( 'input, select, textarea' ) )
		.filter(
			( field ) =>
				! [ 'hidden', 'submit', 'button' ].includes( field.type ) &&
				! field.disabled &&
				// WooCommerce hides a country list behind its searchable one.
				( shown( field ) ||
					field.classList.contains( 'select2-hidden-accessible' ) )
		)
		.map( ( field ) => [
			field,
			messageFor(
				field,
				words,
				field.required ||
					'true' === field.getAttribute( 'aria-required' ) ||
					!! field.closest( '.validate-required' ) ||
					( changing &&
						!! form.querySelector( '#password_current' ) &&
						PASSWORD_CHANGE.includes( field.id ) )
			),
		] )
		.filter( ( [ , message ] ) => message );
}

/**
 * Point a field at its line, or undo it.
 *
 * @param {HTMLElement} field The field.
 * @param {string}      id    The line's id.
 * @param {boolean}     on    Whether the field is wrong.
 */
function mark( field, id, on ) {
	const ids = ( field.getAttribute( 'aria-describedby' ) || '' )
		.split( /\s+/ )
		.filter( ( one ) => one && one !== id );
	if ( on ) {
		field.setAttribute( 'aria-invalid', 'true' );
		ids.push( id );
	} else {
		field.removeAttribute( 'aria-invalid' );
	}
	if ( ids.length ) {
		field.setAttribute( 'aria-describedby', ids.join( ' ' ) );
	} else {
		field.removeAttribute( 'aria-describedby' );
	}
}

/**
 * @param {string} id   The line's id.
 * @param {string} text Its words.
 * @return {HTMLElement} An error line.
 */
function lineOf( id, text ) {
	const line = document.createElement( 'span' );
	line.className = `sgs-account__reset-error ${ LINE }`;
	line.id = id;
	line.textContent = text;
	return line;
}

/**
 * Take a field's error away.
 *
 * @param {HTMLElement} field The field.
 */
function clear( field ) {
	( field.getAttribute( 'aria-describedby' ) || '' )
		.split( /\s+/ )
		.filter( Boolean )
		.forEach( ( id ) => {
			const line = document.getElementById( id );
			if ( ! line?.classList.contains( LINE ) ) {
				return;
			}
			mark( field, id, false );
			if ( ! document.querySelector( `[aria-describedby~="${ id }"]` ) ) {
				line.remove();
			}
		} );
}

/**
 * Put one field's message under it.
 *
 * @param {HTMLElement} field   The field.
 * @param {string}      message Its message.
 */
function show( field, message ) {
	const id = `${ field.id || field.name }-error`;
	const wrapper = field.closest( '.woocommerce-input-wrapper' );
	const line = lineOf( id, message );
	if ( wrapper ) {
		wrapper.append( line );
	} else {
		( field.closest( '.password-input' ) || field ).after( line );
	}
	mark( field, id, true );
}

/**
 * Say all the form's errors in one line above its button (a form whose words are set for that). The line closes the
 * fields' own list, so it takes the form's row spacing.
 *
 * @param {HTMLFormElement}              form   The form.
 * @param {Array<[HTMLElement, string]>} errors Its wrong fields.
 * @param {string}                       words  The line's words.
 * @param {string}                       id     The line's id.
 */
function showOne( form, errors, words, id ) {
	const line = lineOf( id, words );
	line.classList.add( 'sgs-account__reset-error--form' );
	const fields = form.querySelector(
		'.woocommerce-address-fields__field-wrapper'
	);
	if ( fields ) {
		fields.append( line );
	} else {
		aboveButton( form, line );
	}
	errors.forEach( ( [ field ] ) => mark( field, id, true ) );
}

/**
 * @param {HTMLFormElement} form The form.
 * @param {HTMLElement}     el   What to put above its button's row.
 */
function aboveButton( form, el ) {
	const button = form.querySelector(
		'button[type="submit"], input[type="submit"]'
	);
	const row = button?.closest( 'p, .sgs-account__addr-actions' ) || button;
	if ( row ) {
		row.before( el );
	} else {
		form.append( el );
	}
}

/**
 * The new-password form with its errors above the button (resetErrorsInline): the same list the server prints there.
 *
 * @param {HTMLFormElement}              form   The form.
 * @param {Array<[HTMLElement, string]>} errors Its wrong fields.
 */
function showList( form, errors ) {
	const list = document.createElement( 'div' );
	list.className = 'sgs-account__reset-errors';
	list.id = RESET_LIST;
	errors.forEach( ( [ field, message ] ) => {
		const line = document.createElement( 'p' );
		line.className = 'sgs-account__reset-error';
		line.textContent = message;
		list.append( line );
		mark( field, RESET_LIST, true );
	} );
	aboveButton( form, list );
}

/**
 * @param {SubmitEvent} event A form of the block being sent.
 */
function onSubmit( event ) {
	const form = event.target;
	const root = form.closest( ROOT );
	if ( ! root || event.submitter?.formNoValidate ) {
		return;
	}
	const words = JSON.parse( root.dataset.sgsFieldErrors );
	form.querySelectorAll( '[aria-describedby]' ).forEach( clear );
	document.getElementById( RESET_LIST )?.remove();
	form.querySelectorAll( `[aria-describedby~="${ RESET_LIST }"]` ).forEach(
		( field ) => mark( field, RESET_LIST, false )
	);
	const errors = findErrors( form, words, event.submitter );
	if ( ! errors.length ) {
		return;
	}
	event.preventDefault();
	event.stopImmediatePropagation();
	if ( words.resetList && form.matches( '.woocommerce-ResetPassword' ) ) {
		showList( form, errors );
		errors[ 0 ][ 0 ].focus();
		return;
	}
	const isPassword = ( [ field ] ) => PASSWORD_CHANGE.includes( field.id );
	let one = '';
	if ( form.querySelector( '[name="save_account_details"]' ) ) {
		one = words.details;
	} else if ( form.querySelector( '[name="save_address"]' ) ) {
		one = words.address;
	}
	const together = one ? errors.filter( ( e ) => ! isPassword( e ) ) : [];
	if ( together.length ) {
		showOne( form, together, one, `${ together[ 0 ][ 0 ].id }-form-error` );
	}
	errors
		.filter( ( e ) => ! together.includes( e ) )
		.forEach( ( [ field, message ] ) => show( field, message ) );
	errors[ 0 ][ 0 ].focus();
}

/** Take the visitor to the first field the server found wrong. */
export function focusFirstWrong() {
	const wrong = Array.from(
		document.querySelectorAll( '.sgs-account [aria-invalid="true"]' )
	).find( shown );
	if ( wrong ) {
		wrong.focus();
	}
}

/** Bind the checks once for the page. */
export function initFieldErrors() {
	const roots = document.querySelectorAll( ROOT );
	if ( ! roots.length || '1' === document.body.dataset.sgsErrorsBound ) {
		return;
	}
	document.body.dataset.sgsErrorsBound = '1';
	roots.forEach( ( root ) =>
		root.querySelectorAll( 'form' ).forEach( ( form ) => {
			form.noValidate = true;
		} )
	);
	document.addEventListener( 'submit', onSubmit, true );
	document.addEventListener( 'input', ( event ) => {
		if ( event.target.closest?.( ROOT ) ) {
			clear( event.target );
		}
	} );
}

initFieldErrors();
focusFirstWrong();
