/**
 * The message under a box: finds a box's error line, writes it, marks the box and clears it once corrected. Used by
 * sgs/form and by the choice flow's email and upload boxes.
 *
 * A box's line is the element with the id `<box id>-error`, else the `.sgs-form-field__error` of its `.sgs-form-field`.
 * A box is checked again as it is corrected when it stands in a `.sgs-form-field` or a `[data-sgs-field]` wrapper.
 *
 * A field may carry `data-sgs-msg-<reason>` attributes (`required`, `type`, `email`, `url`, `pattern`, `minlength`,
 * `maxlength`, `min`, `max`, `step`, `badinput`, `invalid`, `toolong`). The message for the reason that failed replaces the browser's text.
 *
 * @package SGS\Blocks
 */

/**
 * The reasons a control currently fails, most specific first.
 *
 * @param {HTMLElement} field Control.
 * @return {string[]} Reason suffixes.
 */
export function reasons( field ) {
	const v = field.validity;
	const out = [];
	if ( v.valueMissing ) {
		out.push( 'required' );
	}
	if ( v.typeMismatch ) {
		out.push( field.type, 'type' );
	}
	if ( v.patternMismatch ) {
		out.push( 'pattern' );
	}
	if ( v.tooShort ) {
		out.push( 'minlength' );
	}
	if ( v.tooLong ) {
		out.push( 'maxlength' );
	}
	if ( v.rangeUnderflow ) {
		out.push( 'min' );
	}
	if ( v.rangeOverflow ) {
		out.push( 'max' );
	}
	if ( v.stepMismatch ) {
		out.push( 'step' );
	}
	if ( v.badInput ) {
		out.push( 'badinput' );
	}
	// PHP prints data-sgs-msg-invalid and data-sgs-msg-toolong: every failure other than a missing value is "invalid", and an over-long value is "toolong".
	if (
		v.typeMismatch ||
		v.patternMismatch ||
		v.tooShort ||
		v.rangeUnderflow ||
		v.rangeOverflow ||
		v.stepMismatch ||
		v.badInput
	) {
		out.push( 'invalid' );
	}
	if ( v.tooLong ) {
		out.push( 'toolong' );
	}
	return out;
}

const GROUP_SELECTOR = 'fieldset[data-sgs-group-required]';
const FIELD_SELECTOR = '.sgs-form-field, [data-sgs-field]';

/**
 * Apply a tick-several group's "at least one" rule. A group-required fieldset (checkbox and multi-select tiles
 * fields) carries no `required` attribute on its inputs: when none of its checkboxes is ticked the FIRST one is
 * given a custom validity (its own `data-sgs-msg-required` copy, else the default), and every other box is cleared.
 *
 * @param {HTMLElement} group Fieldset carrying data-sgs-group-required.
 */
export function syncGroupRequired( group ) {
	const boxes = Array.from(
		group.querySelectorAll( 'input[type="checkbox"]' )
	);
	const anyTicked = boxes.some( ( box ) => box.checked );
	boxes.forEach( ( box, index ) => {
		if ( 0 === index && ! anyTicked ) {
			box.setCustomValidity(
				box.getAttribute( 'data-sgs-msg-required' ) ||
					'Please select at least one option.'
			);
		} else {
			box.setCustomValidity( '' );
		}
	} );
}

/**
 * The error line of a field: the control's own `<id>-error`, else the one line its field holds for all its controls
 * (a tick-several group, a radio group, the parts of an address).
 *
 * @param {HTMLElement} field Control.
 * @return {HTMLElement|null} Error element.
 */
export function errorLineFor( field ) {
	const own = field.id
		? document.getElementById( field.id + '-error' )
		: null;
	return (
		own ??
		field
			.closest( '.sgs-form-field' )
			?.querySelector( '.sgs-form-field__error' ) ??
		null
	);
}

/**
 * Write an error line, only when its words change: the line is an alert, so a rewrite is read out again.
 *
 * @param {HTMLElement|null} line Error element.
 * @param {string}           text Words, empty to clear.
 */
export function writeLine( line, text ) {
	if ( line && line.textContent !== text ) {
		line.textContent = text;
	}
}

/**
 * Mark a control as wrong and say why on its line.
 *
 * @param {HTMLElement} field Control.
 * @param {string}      text  Words.
 */
export function markField( field, text ) {
	field.setAttribute( 'aria-invalid', 'true' );
	writeLine( errorLineFor( field ), text );
}

/**
 * Validate one control, mark it and fill its error line. A field's own message is also set as the control's custom
 * validity so the browser bubble shows the same words.
 *
 * @param {HTMLElement} field Control.
 * @param {boolean}     mark  Whether to mark the control (aria-invalid) and fill its error line. False for a form that shows
 *                            the browser's popup alone (validationDisplay "browser"): the verdict and the custom validity
 *                            are the same, nothing is drawn.
 * @return {boolean} True when valid.
 */
export function validateField( field, mark = true ) {
	field.setCustomValidity( '' );
	const group = field.closest( GROUP_SELECTOR );
	if ( group ) {
		syncGroupRequired( group );
	}
	const errorEl = errorLineFor( field );
	if ( field.checkValidity() ) {
		field.removeAttribute( 'aria-invalid' );
		// A shared line keeps the message of a control of the field that is still marked.
		const other = errorEl
			?.closest( '.sgs-form-field' )
			?.querySelector( '[aria-invalid="true"]' );
		writeLine( errorEl, other?.validationMessage ?? '' );
		return true;
	}
	let message = '';
	for ( const reason of reasons( field ) ) {
		const own = field.getAttribute( 'data-sgs-msg-' + reason );
		if ( own ) {
			message = own;
			break;
		}
	}
	if ( message ) {
		field.setCustomValidity( message );
	}
	if ( ! mark ) {
		return false;
	}
	markField(
		field,
		message || field.validationMessage || 'This field is required.'
	);
	return false;
}

/**
 * Re-check a field as the visitor corrects it: a tick-several group re-applies its rule, and every control of the field
 * that was found wrong is validated again, so its mark and message go as soon as it is right. A control nobody has
 * found wrong is left alone.
 *
 * @param {Event} event Input or change event.
 */
function recheck( event ) {
	const wrapper = event.target?.closest?.( FIELD_SELECTOR );
	if ( ! wrapper ) {
		return;
	}
	const group = event.target.closest( GROUP_SELECTOR );
	if ( group ) {
		syncGroupRequired( group );
	}
	wrapper.querySelectorAll( 'input, select, textarea' ).forEach( ( control ) => {
		const marked = 'true' === control.getAttribute( 'aria-invalid' );
		// A form showing the browser's popup alone marks nothing but still holds the message as custom validity.
		if ( marked || control.validity.customError ) {
			validateField( control, marked );
		}
	} );
}

if ( 'undefined' !== typeof document ) {
	document.addEventListener( 'input', recheck );
	document.addEventListener( 'change', recheck );
	document.querySelectorAll( GROUP_SELECTOR ).forEach( syncGroupRequired );
}
