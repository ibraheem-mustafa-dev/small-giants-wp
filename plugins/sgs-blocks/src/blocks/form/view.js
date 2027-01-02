/**
 * SGS Form — Interactivity API Store
 *
 * Handles multi-step form navigation, validation, and submission.
 * Uses WordPress Interactivity API for reactive state management.
 *
 * @package SGS\Blocks
 */

import {
	store,
	getContext,
	getElement,
	withSyncEvent,
} from '@wordpress/interactivity';
import {
	pulseState,
	setState,
	hasStateMotion,
	publishStepChange,
	preloadMotionState,
} from '../../shared/motion-state-publish.js';
import { validateField } from '../../shared/field-errors.js';
import { showSentView, restoreForm } from './sent-view.js';

/**
 * Whether the form shows only the browser's own popup for a failed submit or Continue. The form's Validation display setting
 * "browser" (render.php adds the sgs-form--validation-browser class, and the inline class that leaves the :user-invalid look off):
 * the popup is the whole display, so nothing is marked (no aria-invalid, no error line text).
 *
 * @param {Element} formRoot The form block's root element.
 * @return {boolean} True when the form shows the browser's popup alone.
 */
function showsBrowserOnly( formRoot ) {
	return formRoot.classList.contains( 'sgs-form--validation-browser' );
}

/**
 * Whether a failed submit or Continue also asks the browser for its own popup. The form's Validation display setting
 * "inline" (render.php adds the sgs-form--validation-inline class to the form) keeps only the inline errors: aria-invalid, the
 * error line and the field messages. "browser" asks for the popup alone. Any other value is the default, both.
 *
 * @param {Element} formRoot The form block's root element.
 * @return {boolean} True unless the form shows its errors inline only.
 */
function showsBrowserPopup( formRoot ) {
	return (
		showsBrowserOnly( formRoot ) ||
		! formRoot.classList.contains( 'sgs-form--validation-inline' )
	);
}

/**
 * With the browser's popup off nothing else moves focus to the problem, so the form does: the first wrong field takes focus.
 *
 * @param {Element}      formRoot   The form block's root element.
 * @param {Element|null} firstWrong The first field that failed validation.
 */
function focusFirstWrong( formRoot, firstWrong ) {
	if ( ! showsBrowserPopup( formRoot ) && firstWrong ) {
		firstWrong.focus();
	}
}
import { applyLinkValues, linkLandsOn } from './field-from-link.js';
import { populateReview } from './review-cards.js';
import {
	initSavedProgress,
	saveStep,
	clearProgress,
} from './saved-progress.js';
import { initStickyActions } from './sticky-actions.js';
import { fetchWithNonce } from '../../shared/rest-nonce';

/**
 * The progress fill as a 0 to 1 fraction. "current" counts the step being shown (step 1 of 5 is 0.2);
 * "completed" counts only finished steps (0 on step 1, 1 on the last step).
 *
 * @param {Object} ctx Form context.
 * @return {number} Fraction.
 */
function progressFraction( ctx ) {
	if ( 'completed' === ctx.progressFill ) {
		return ctx.totalSteps > 1
			? ctx.currentStep / ( ctx.totalSteps - 1 )
			: 0;
	}
	return ( ctx.currentStep + 1 ) / ctx.totalSteps;
}

const { state } = store( 'sgs/form', {
	state: {
		/**
		 * Calculate progress bar width based on current step.
		 *
		 * @return {string} Width percentage (e.g., "33%").
		 */
		get progressWidth() {
			const ctx = getContext();
			if ( ! ctx.isMultiStep || ctx.totalSteps === 0 ) {
				return '0%';
			}
			const percent = progressFraction( ctx ) * 100;
			return `${ Math.round( percent ) }%`;
		},

		/**
		 * Return progress as a plain integer (0–100) for aria-valuenow.
		 *
		 * @return {number} Integer percentage.
		 */
		get progressPercent() {
			const ctx = getContext();
			if ( ! ctx.isMultiStep || ctx.totalSteps === 0 ) {
				return 0;
			}
			return Math.round( progressFraction( ctx ) * 100 );
		},

		/**
		 * The step counter's wording with the current and total step filled in.
		 *
		 * @return {string} For example "Step 2 of 4".
		 */
		get stepCounterText() {
			const ctx = getContext();
			return String( ctx.stepCounterLabel || '' )
				.replace( '%1$d', String( ctx.currentStep + 1 ) )
				.replace( '%2$d', String( ctx.totalSteps ) );
		},

		/**
		 * The current step's name in the counter's suffix wording.
		 *
		 * @return {string} For example " · Business".
		 */
		get stepCounterNameText() {
			const ctx = getContext();
			const name = Array.isArray( ctx.stepNames )
				? ctx.stepNames[ ctx.currentStep ]
				: '';
			return String( ctx.stepCounterNameLabel || '' ).replace(
				'%3$s',
				String( name || '' )
			);
		},

		/**
		 * Check if currently on first step.
		 *
		 * @return {boolean} True if on first step.
		 */
		get isFirstStep() {
			const ctx = getContext();
			return ctx.currentStep === 0;
		},

		/**
		 * Check if currently on last step.
		 *
		 * @return {boolean} True if on last step.
		 */
		get isLastStep() {
			const ctx = getContext();
			return ctx.currentStep >= ctx.totalSteps - 1;
		},

		/**
		 * Check if a specific step is active (used by progress step buttons).
		 *
		 * @return {boolean} True if this step button represents the current step.
		 */
		get isStepActive() {
			const ctx = getContext();
			return ctx.stepIndex === ctx.currentStep;
		},

		/**
		 * Check if a specific step is completed (used by progress step buttons).
		 *
		 * @return {boolean} True if this step is before the current step.
		 */
		get isStepCompleted() {
			const ctx = getContext();
			return ctx.stepIndex < ctx.currentStep;
		},

		/**
		 * Whether the step marker is later than the current step, so it cannot be opened (see `goToStep`).
		 */
		get isStepLocked() {
			const ctx = getContext();
			return ctx.stepIndex > ctx.currentStep;
		},
	},

	actions: {
		/**
		 * Navigate to the next step.
		 * Validates current step fields before proceeding.
		 */
		nextStep() {
			const ctx = getContext();
			const { ref } = getElement();
			const formRoot = ref.closest( '[data-wp-interactive="sgs/form"]' );

			if ( ! formRoot ) {
				return;
			}

			// Get current step element.
			const currentStepEl =
				formRoot.querySelectorAll( '.sgs-form-step' )[
					ctx.currentStep
				];

			if ( ! currentStepEl ) {
				return;
			}

			// Validate all fields in current step (WCAG 3.3.1: aria-invalid + error line; a field's own
			// data-sgs-msg-* copy replaces the browser text).
			let isValid = true;
			let firstWrong = null;
			currentStepEl
				.querySelectorAll( 'input, select, textarea' )
				.forEach( ( field ) => {
					if ( ! validateField( field, ! showsBrowserOnly( formRoot ) ) ) {
						// The browser's own popup is the form's choice (validationDisplay); when it is the whole display, one popup
						// names the first wrong field.
						( showsBrowserPopup( formRoot ) && ( ! showsBrowserOnly( formRoot ) || ! firstWrong ) ) &&
							field.reportValidity();
						firstWrong = firstWrong ?? field;
						isValid = false;
					}
				} );

			if ( ! isValid ) {
				focusFirstWrong( formRoot, firstWrong );
				// Every rejected attempt replays the block's `invalid` motion (Spec 38A FR-38A-53).
				pulseState( formRoot, 'invalid' );
				return;
			}

			// Move to next step.
			if ( ctx.currentStep < ctx.totalSteps - 1 ) {
				ctx.currentStep++;
				updateStepVisibility( formRoot, ctx.currentStep );
				saveStep( formRoot, ctx.currentStep );
				publishStepChange( formRoot, 'forward' );
				formRoot.scrollIntoView( {
					behavior: 'smooth',
					block: 'start',
				} );
			}
		},

		/**
		 * Navigate to the previous step.
		 */
		prevStep() {
			const ctx = getContext();
			const { ref } = getElement();
			const formRoot = ref.closest( '[data-wp-interactive="sgs/form"]' );

			if ( ! formRoot ) {
				return;
			}

			if ( ctx.currentStep > 0 ) {
				ctx.currentStep--;
				updateStepVisibility( formRoot, ctx.currentStep );
				saveStep( formRoot, ctx.currentStep );
				publishStepChange( formRoot, 'back' );
				formRoot.scrollIntoView( {
					behavior: 'smooth',
					block: 'start',
				} );
			}
		},

		/**
		 * Navigate to a specific step (from progress bar button).
		 * Only allows navigating to current step or earlier.
		 */
		goToStep() {
			const ctx = getContext();
			const { ref } = getElement();
			const formRoot = ref.closest( '[data-wp-interactive="sgs/form"]' );

			if ( ! formRoot ) {
				return;
			}

			// Only allow navigating backwards or to current step.
			if ( ctx.stepIndex <= ctx.currentStep ) {
				const moved = ctx.stepIndex < ctx.currentStep;
				ctx.currentStep = ctx.stepIndex;
				updateStepVisibility( formRoot, ctx.currentStep );
				saveStep( formRoot, ctx.currentStep );
				if ( moved ) {
					publishStepChange( formRoot, 'back' );
				}
				formRoot.scrollIntoView( {
					behavior: 'smooth',
					block: 'start',
				} );
			}
		},

		/**
		 * Submit the form.
		 * Validates all fields, collects data, and sends to REST endpoint.
		 *
		 * Bound with the synchronous `data-wp-on--submit` directive and wrapped in
		 * withSyncEvent: preventDefault() must run inside the submit event itself,
		 * otherwise the browser also posts the form natively and the page reload
		 * wipes the success message.
		 *
		 * @param {Event} event Submit event.
		 */
		submitForm: withSyncEvent( function* ( event ) {
			event.preventDefault();

			const ctx = getContext();
			const { ref } = getElement();
			const formRoot = ref.closest( '[data-wp-interactive="sgs/form"]' );
			const formEl = formRoot.querySelector( 'form' );

			if ( ! formEl ) {
				return;
			}

			// Validate entire form: aria-invalid + error line per field.
			let formValid = true;
			let firstWrong = null;
			formEl
				.querySelectorAll( 'input, select, textarea' )
				.forEach( ( field ) => {
					if ( ! validateField( field, ! showsBrowserOnly( formRoot ) ) ) {
						firstWrong = firstWrong ?? field;
						formValid = false;
					}
				} );

			if ( ! formValid ) {
				showsBrowserPopup( formRoot ) && formEl.reportValidity();
				focusFirstWrong( formRoot, firstWrong );
				// Every failed submit replays the block's `invalid` motion, even an identical second one.
				pulseState( formRoot, 'invalid' );
				return;
			}

			// A file still on its way would be left behind without a word.
			if ( formEl.querySelector( 'input[data-file-uploading]' ) ) {
				ctx.errorMessage =
					'Your file is still uploading. Please send the form again in a moment.';
				return;
			}

			ctx.submitting = true;
			ctx.errorMessage = '';

			try {
				// Collect form data.
				const formData = new FormData( formEl );
				const fields = {};
				let honeypotValue = '';

				// Convert FormData to object, handling arrays for checkboxes/tiles.
				for ( const [ key, value ] of formData.entries() ) {
					// Capture honeypot value separately.
					if ( key.startsWith( 'sgs_hp_' ) ) {
						honeypotValue = value;
						continue;
					}

					// Skip internal fields.
					if ( key.startsWith( '_sgs_' ) ) {
						continue;
					}

					// A file travels through the upload endpoint and fileIds; JSON cannot carry it.
					if (
						'undefined' !== typeof File &&
						value instanceof File
					) {
						continue;
					}

					// A list control (checkboxes, multi-select tiles) is named "<name>[]": it submits as a list
					// under "<name>", the key pattern the submit endpoint accepts.
					const isList = key.endsWith( '[]' );
					const name = isList ? key.slice( 0, -2 ) : key;

					if (
						Object.prototype.hasOwnProperty.call( fields, name )
					) {
						if ( ! Array.isArray( fields[ name ] ) ) {
							fields[ name ] = [ fields[ name ] ];
						}
						fields[ name ].push( value );
					} else {
						fields[ name ] = isList ? [ value ] : value;
					}
				}

				// Collect file attachment IDs.
				const fileInputs = formEl.querySelectorAll(
					'input[data-file-id]'
				);
				const fileIds = [];
				const fileTokens = [];
				fileInputs.forEach( ( input ) => {
					const fileId = parseInt(
						input.getAttribute( 'data-file-id' ),
						10
					);
					if ( fileId ) {
						fileIds.push( fileId );
						fileTokens.push(
							input.getAttribute( 'data-file-token' ) || ''
						);
					}
				} );

				// Submit to REST endpoint.
				const response = yield fetchWithNonce(
					state.restUrl + 'submit',
					{
						method: 'POST',
						headers: {
							'Content-Type': 'application/json',
						},
						body: JSON.stringify( {
							formId: ctx.formId,
							fields,
							fileIds,
							fileTokens,
							honeypot: honeypotValue,
						} ),
					},
					state.nonce
				);

				if ( ! response.ok ) {
					const errorData = yield response.json();
					throw new Error(
						errorData.message ||
							'Submission failed. Please try again.'
					);
				}

				// Success — clear all aria-invalid + error messages.
				formEl
					.querySelectorAll( '[aria-invalid]' )
					.forEach( ( field ) => {
						field.removeAttribute( 'aria-invalid' );
					} );
				formEl
					.querySelectorAll( '.sgs-form-field__error' )
					.forEach( ( el ) => {
						el.textContent = '';
					} );

				// The sent words quote what was entered, read while the form still holds it, and the message's own id.
				const sent = yield response.json().catch( () => ( {} ) );
				showSentView( formRoot, formEl, sent?.submissionId );

				ctx.submitted = true;
				ctx.submitting = false;
				setState( formRoot, 'invalid', false );
				setState( formRoot, 'success' );

				// Submission is complete: forget the saved progress.
				clearProgress( formRoot );

				// Redirect if configured.
				if ( ctx.successRedirect ) {
					window.location.href = ctx.successRedirect;
				}
			} catch ( error ) {
				ctx.errorMessage =
					error.message ||
					'An error occurred. Please try again later.';
				ctx.submitting = false;
			}
		} ),

		/**
		 * The sent view's button: a fresh form, back at its first step.
		 */
		resetForm() {
			const ctx = getContext();
			const { ref } = getElement();
			const formRoot = ref.closest( '[data-wp-interactive="sgs/form"]' );

			restoreForm( formRoot );
			ctx.submitted = false;
			ctx.errorMessage = '';
			ctx.currentStep = 0;
			updateStepVisibility( formRoot, 0 );
			setState( formRoot, 'success', false );
			clearProgress( formRoot );
			formRoot
				.querySelector(
					'.sgs-form-field input:not([type="hidden"]), .sgs-form-field select, .sgs-form-field textarea'
				)
				?.focus();
		},

		/**
		 * Toggle a tile checkbox/radio (for tile-based selection fields).
		 */
		syncTiles() {
			// The tile is a <label for> its input, so the browser checks the input itself on a click of the tile, a
			// click of the input or Space on the focused input, and fires `change` (which this handler runs on). The
			// tile only mirrors the result: every tile of the group, because choosing a radio tile unchecks the others.
			const { ref } = getElement();
			const group =
				ref.closest( '.sgs-form-field__group' ) || ref.parentElement;
			if ( ! group ) {
				return;
			}
			group.querySelectorAll( '.sgs-form-tile' ).forEach( ( tile ) => {
				const input = tile.querySelector( 'input' );
				tile.classList.toggle(
					'sgs-form-tile--selected',
					!! input?.checked
				);
			} );
		},

		/**
		 * Upload a file to WordPress media library.
		 *
		 * @param {Event} event Change event from file input.
		 */
		*uploadFile( event ) {
			const input = event.target;
			const file = input.files[ 0 ];

			if ( ! file ) {
				// The choice was cleared: nothing is left to send.
				const emptied = input
					.closest( '.sgs-form-field' )
					?.querySelector( 'input[data-file-id]' );
				emptied?.setAttribute( 'data-file-id', '' );
				emptied?.removeAttribute( 'data-file-token' );
				return;
			}

			const fieldWrapper = input.closest( '.sgs-form-field' );
			if ( ! fieldWrapper ) {
				return;
			}

			const progressEl = fieldWrapper.querySelector(
				'.sgs-form-file__progress'
			);
			const previewEl = fieldWrapper.querySelector(
				'.sgs-form-file__preview'
			);
			const hiddenInput = fieldWrapper.querySelector(
				'input[data-file-id]'
			);

			// The file chosen before is no longer the one to send, whatever happens to this one.
			hiddenInput?.setAttribute( 'data-file-id', '' );
			hiddenInput?.removeAttribute( 'data-file-token' );
			hiddenInput?.setAttribute( 'data-file-uploading', '' );

			// Show progress indicator.
			if ( progressEl ) {
				progressEl.hidden = false;
			}

			try {
				// Upload file.
				const formData = new FormData();
				formData.append( 'file', file );

				const response = yield fetchWithNonce(
					state.restUrl + 'upload',
					{
						method: 'POST',
						body: formData,
					},
					state.nonce
				);

				if ( ! response.ok ) {
					const refusal = yield response.json().catch( () => ( {} ) );
					throw new Error( refusal?.message || '' );
				}

				const result = yield response.json();

				// Store attachment ID in hidden input.
				if ( hiddenInput && result.id ) {
					hiddenInput.setAttribute( 'data-file-id', result.id );
					hiddenInput.setAttribute(
						'data-file-token',
						result.token || ''
					);
				}

				// Show file name preview.
				if ( previewEl ) {
					// Clear existing content safely.
					while ( previewEl.firstChild ) {
						previewEl.removeChild( previewEl.firstChild );
					}

					const nameEl = document.createElement( 'span' );
					nameEl.className = 'sgs-form-file__name';
					nameEl.textContent = file.name;

					previewEl.appendChild( nameEl );
					previewEl.hidden = false;
				}

				// Hide progress indicator.
				if ( progressEl ) {
					progressEl.hidden = true;
				}
			} catch ( error ) {
				// Show error.
				if ( previewEl ) {
					// Clear existing content safely.
					while ( previewEl.firstChild ) {
						previewEl.removeChild( previewEl.firstChild );
					}

					const errorEl = document.createElement( 'span' );
					errorEl.className = 'sgs-form-file__error';
					errorEl.textContent =
						error.message || 'Upload failed. Please try again.';

					previewEl.appendChild( errorEl );
					previewEl.hidden = false;
				}

				// Hide progress indicator.
				if ( progressEl ) {
					progressEl.hidden = true;
				}
			} finally {
				hiddenInput?.removeAttribute( 'data-file-uploading' );
			}
		},
	},
} );

/**
 * Update step visibility based on current step index.
 *
 * @param {HTMLElement} formRoot    Form wrapper element.
 * @param {number}      currentStep Current step index.
 */
/**
 * Show/hide form steps and trigger entrance animation on the active step.
 *
 * Uses a CSS class (sgs-form-step--hidden) rather than the hidden attribute
 * so that the entering step can animate in via CSS keyframe. A form with a
 * `state` entrance skips that class: its step change is the block's
 * `step-changed` state, published by the caller (Spec 38A FR-38A-53).
 *
 * @param {HTMLElement} formRoot    The form wrapper element.
 * @param {number}      currentStep Zero-based index of the step to show.
 */
function updateStepVisibility( formRoot, currentStep ) {
	const steps = formRoot.querySelectorAll( '.sgs-form-step' );
	// A form on the state-motion model plays `step-changed`; every other form keeps the original fade-up.
	const onModel = hasStateMotion( formRoot );

	steps.forEach( ( step, index ) => {
		if ( index === currentStep ) {
			step.classList.remove( 'sgs-form-step--hidden' );
			if ( ! onModel ) {
				// Re-trigger the entrance animation by removing and re-adding the class.
				step.classList.remove( 'sgs-form-step--entering' );
				// Force reflow so the animation restarts.
				void step.offsetWidth; // eslint-disable-line no-void
				step.classList.add( 'sgs-form-step--entering' );
			}
		} else {
			step.classList.add( 'sgs-form-step--hidden' );
			step.classList.remove( 'sgs-form-step--entering' );
		}
	} );

	// If current step contains a review block, populate it.
	const currentStepEl = steps[ currentStep ];
	if ( currentStepEl ) {
		const review = currentStepEl.querySelector( '.sgs-form-review' );
		if ( review ) {
			populateReview( formRoot, review );
		}
	}
}

/**
 * Initialise forms on page load.
 * Sets up initial step visibility for multi-step forms.
 * Restores saved progress (fields and step) and applies link parameters.
 */
function initForms() {
	const forms = document.querySelectorAll(
		'[data-wp-interactive="sgs/form"]'
	);

	forms.forEach( ( formRoot ) => {
		preloadMotionState( formRoot );
		// A link that lands on this form, on load or on a press later, plays its `arrived` state.
		const arrive = () =>
			linkLandsOn( formRoot, window.location.hash ) &&
			pulseState( formRoot, 'arrived', { always: true } );
		arrive();
		window.addEventListener( 'hashchange', arrive );
		document.addEventListener( 'click', ( event ) => {
			// A second press of the same link changes no address, so no hashchange follows.
			const link = event.target.closest?.( 'a[href]' );
			link && link.href === window.location.href && arrive();
		} );
		const steps = formRoot.querySelectorAll( '.sgs-form-step' );

		const startStep = initSavedProgress( formRoot, steps.length );
		applyLinkValues( formRoot, window.location.search );

		if ( steps.length > 1 ) {
			// Multi-step form: hide all steps except the restored one.
			steps.forEach( ( step, index ) => {
				if ( index !== startStep ) {
					step.classList.add( 'sgs-form-step--hidden' );
				}
			} );

			// Update Interactivity API context to match the restored step.
			if ( startStep > 0 ) {
				try {
					const ctxAttr = formRoot.getAttribute( 'data-wp-context' );
					if ( ctxAttr ) {
						const ctx = JSON.parse( ctxAttr );
						ctx.currentStep = startStep;
						formRoot.setAttribute(
							'data-wp-context',
							JSON.stringify( ctx )
						);
					}
				} catch ( _e ) {
					// Context parse failure — leave at step 0.
				}
			}
			const startReview =
				steps[ startStep ].querySelector( '.sgs-form-review' );
			if ( startReview ) {
				populateReview( formRoot, startReview );
			}
		}
	} );
}

/**
 * Evaluate a single conditional logic rule against current form values.
 *
 * @param {HTMLElement} formRoot  The form wrapper element.
 * @param {string}      watchName Field name to watch (conditionalField).
 * @param {string}      operator  Comparison operator (conditionalOperator).
 * @param {string}      expected  Value to compare against (conditionalValue).
 * @return {boolean} True if the condition is met (field should be visible).
 */
function evaluateCondition( formRoot, watchName, operator, expected ) {
	// Collect the current value(s) of the watched field.
	const watchedInputs = Array.from(
		formRoot.querySelectorAll(
			`[name="${ CSS.escape( watchName ) }"], [name="${ CSS.escape(
				watchName
			) }[]"]`
		)
	);

	let current = '';

	if ( watchedInputs.length === 0 ) {
		return false;
	}

	const firstInput = watchedInputs[ 0 ];

	if ( firstInput.type === 'checkbox' || firstInput.type === 'radio' ) {
		const checked = watchedInputs.filter( ( i ) => i.checked );
		current = checked.map( ( i ) => i.value ).join( ',' );
	} else {
		current = firstInput.value;
	}

	switch ( operator ) {
		case 'equals':
			return current === expected;
		case 'not_equals':
			return current !== expected;
		case 'contains':
			return current.includes( expected );
		case 'greater_than':
			return parseFloat( current ) > parseFloat( expected );
		case 'is_empty':
			return current === '' || current === undefined;
		default:
			return true;
	}
}

/**
 * Apply conditional logic to every element with data-conditional-field set (a field, or any other block inside the form).
 *
 * Called on init and on every change event within the form.
 *
 * @param {HTMLElement} formRoot The form wrapper element.
 */
function applyConditionalLogic( formRoot ) {
	const conditionalFields = formRoot.querySelectorAll(
		'[data-conditional-field]'
	);

	conditionalFields.forEach( ( fieldEl ) => {
		const watchName = fieldEl.getAttribute( 'data-conditional-field' );
		const operator =
			fieldEl.getAttribute( 'data-conditional-operator' ) || 'equals';
		const expected = fieldEl.getAttribute( 'data-conditional-value' ) || '';

		if ( ! watchName ) {
			return;
		}

		const shouldShow = evaluateCondition(
			formRoot,
			watchName,
			operator,
			expected
		);

		if ( shouldShow ) {
			fieldEl.classList.remove( 'sgs-form-field--hidden' );
			// Re-enable inputs so they are submitted and validated.
			fieldEl
				.querySelectorAll( 'input, select, textarea' )
				.forEach( ( i ) => {
					i.removeAttribute( 'disabled' );
				} );
		} else {
			fieldEl.classList.add( 'sgs-form-field--hidden' );
			// Disable inputs so they don't participate in validation or submission.
			fieldEl
				.querySelectorAll( 'input, select, textarea' )
				.forEach( ( i ) => {
					i.setAttribute( 'disabled', 'disabled' );
				} );
		}
	} );
}

// Run initialisation when DOM is ready.
if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', () => {
		initForms();
		initConditionalLogic();
		initStickyActionsAll();
	} );
} else {
	initForms();
	initConditionalLogic();
	initStickyActionsAll();
}

/**
 * Let each form's sticky buttons row publish its height for floating widgets.
 */
function initStickyActionsAll() {
	document
		.querySelectorAll( '[data-wp-interactive="sgs/form"]' )
		.forEach( initStickyActions );
}

/**
 * Wire up conditional logic listeners for all forms on the page.
 */
function initConditionalLogic() {
	const forms = document.querySelectorAll(
		'[data-wp-interactive="sgs/form"]'
	);

	forms.forEach( ( formRoot ) => {
		// Apply on load.
		applyConditionalLogic( formRoot );

		// Re-apply whenever any form value changes.
		formRoot.addEventListener( 'change', () => {
			applyConditionalLogic( formRoot );
		} );

		// Also handle text input (for text/number/email fields triggering greater_than etc.).
		formRoot.addEventListener( 'input', () => {
			applyConditionalLogic( formRoot );
		} );
	} );
}
