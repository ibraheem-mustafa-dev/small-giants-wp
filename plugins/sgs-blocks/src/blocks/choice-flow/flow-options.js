/**
 * SGS Choice Flow — option-click, Continue-click and Back-click handlers.
 *
 * Split out of `navigation.js` (which was growing past this codebase's
 * 250-line JS guideline) — this file owns the D1 continue-model's visual
 * selection state and the three public click handlers `view.js` wires up.
 * Answer recording and next-step resolution live in `flow-routing.js`; step
 * reveal and footer chrome live in `flow-steps.js`; persistence lives in
 * `flow-persistence.js`.
 *
 * @package SGS\Blocks
 */

import { forgetAnswersFrom } from './flow-fields.js';
import { clearVariationChoicesAfter } from './variation.js';
import {
	FLOW_SELECTOR,
	STEP_SELECTOR,
	OPTIONS_GROUP_SELECTOR,
	OPTION_BUTTON_SELECTOR,
	SELECTED_CLASS,
} from './flow-constants.js';
import { openInlineStep, showStep } from './flow-inline.js';
import { refreshPricePanel } from './pricing.js';
import {
	getSteps,
	updateContinueState,
	showContinueHint,
	hideContinueHint,
	advanceModeOf,
} from './flow-steps.js';
import {
	flowState,
	ensureNavigationState,
	persistFlowState,
} from './flow-persistence.js';
import {
	recordOptionAnswer,
	commitStepRouting,
	routesToQuestionStep,
} from './flow-routing.js';
import { QUESTION_SELECTOR } from './flow-constants.js';
import { bagResultOf } from './add-to-bag.js';
import { addFrameAndClose } from './flow-skip.js';
import {
	isMultiQuestion,
	questionLimits,
	chosenButtons,
	routingButton,
	toggleMultiOption,
	meetsLeast,
} from './flow-multi.js';

/** How long after a 'pick' advance option clicks are ignored (a double tap's second half). */
const PICK_SETTLE_MS = 400;

/**
 * D1 — visually select an option and deselect its siblings in the same
 * options group (continue and pick advanceModes).
 *
 * @param {HTMLElement} buttonEl The clicked option.
 */
function selectOption( buttonEl ) {
	const scope =
		buttonEl.closest( OPTIONS_GROUP_SELECTOR ) || buttonEl.parentElement;
	if ( ! scope ) {
		return;
	}
	scope.querySelectorAll( OPTION_BUTTON_SELECTOR ).forEach( ( el ) => {
		const isThis = el === buttonEl;
		el.classList.toggle( SELECTED_CLASS, isThis );
		el.setAttribute( 'aria-pressed', isThis ? 'true' : 'false' );
	} );
}

/**
 * 'pick' advanceMode: whether picking this option adds the product at once. It
 * does for an "add to bag now" option (no extras) in a flow that can add to the
 * bag; without an add-to-bag ending there is nothing to add with, and the
 * option waits for Continue.
 *
 * @param {HTMLElement} flowRoot Flow wrapper element.
 * @param {HTMLElement} buttonEl The picked option.
 * @return {boolean} True when the pick adds the product.
 */
function addsAtOnce( flowRoot, buttonEl ) {
	return (
		'pick' === advanceModeOf( flowRoot ) &&
		buttonEl.hasAttribute( 'data-add-to-bag-now' ) &&
		!! bagResultOf( flowRoot )
	);
}

/**
 * An option that has been added to the bag is no longer the pending pick: it is
 * unmarked, its answer leaves the stage and Continue goes back to waiting, so
 * the next press (on the page, or in the pop-up opened again) does not carry the
 * same option on to a second add. A shopper who has picked another option, or
 * moved to another step, while the add ran keeps that pick or step as it is.
 *
 * @param {HTMLElement} flowRoot  Flow wrapper element.
 * @param {HTMLElement} buttonEl  The added option.
 * @param {HTMLElement} stepEl    The option's step.
 * @param {number}      stepIndex The option's step index.
 */
function releaseAddedPick( flowRoot, buttonEl, stepEl, stepIndex ) {
	if ( ! buttonEl.classList.contains( SELECTED_CLASS ) ) {
		return;
	}
	buttonEl.classList.remove( SELECTED_CLASS );
	buttonEl.setAttribute( 'aria-pressed', 'false' );
	if ( stepEl.hidden ) {
		return;
	}
	forgetAnswersFrom( flowRoot, stepIndex );
	updateContinueState( flowRoot, stepEl );
	refreshPricePanel( flowRoot );
}

/**
 * Handle a click on a choice-flow-question option button.
 *
 * @param {HTMLElement} buttonEl The clicked `.sgs-choice-flow-question__option-button`.
 */
export function handleOptionClick( buttonEl ) {
	const flowRoot = buttonEl.closest( FLOW_SELECTOR );
	if ( ! flowRoot ) {
		return;
	}
	// 'pick' advanceMode: the next step appears where the picked option was, so
	// the second half of a double tap would answer it unseen. Clicks in the
	// moment after an advance are ignored.
	if (
		Date.now() - Number( flowRoot.dataset.pickAdvancedAt || 0 ) <
		PICK_SETTLE_MS
	) {
		return;
	}

	const currentStepEl = buttonEl.closest( STEP_SELECTOR );
	if ( ! currentStepEl ) {
		return;
	}

	const steps = getSteps( flowRoot );
	const currentIndex = steps.indexOf( currentStepEl );
	if ( currentIndex === -1 ) {
		return;
	}

	ensureNavigationState( flowRoot );

	// FR-43-27: a multi-answer question toggles its options and waits for Continue in every advanceMode.
	if ( isMultiQuestion( buttonEl.closest( QUESTION_SELECTOR ) ) ) {
		if ( toggleMultiOption( buttonEl ) ) {
			recordOptionAnswer( flowRoot, buttonEl, currentIndex );
			updateContinueState( flowRoot, currentStepEl );
			hideContinueHint( flowRoot );
		}
		return;
	}

	recordOptionAnswer( flowRoot, buttonEl, currentIndex );

	if ( 'tap' === advanceModeOf( flowRoot ) ) {
		commitStepRouting( flowRoot, buttonEl, currentIndex );
		return;
	}

	// D1 continue model: select + record, don't advance.
	selectOption( buttonEl );
	updateContinueState( flowRoot, currentStepEl );
	hideContinueHint( flowRoot );
	// A plain answer's stage line follows the pick (priced answers refresh as they record).
	refreshPricePanel( flowRoot );

	if ( addsAtOnce( flowRoot, buttonEl ) ) {
		addFrameAndClose( flowRoot, buttonEl ).then( ( added ) => {
			if ( added ) {
				releaseAddedPick(
					flowRoot,
					buttonEl,
					currentStepEl,
					currentIndex
				);
			}
		} );
		return;
	}
	openInlineStep( flowRoot, currentStepEl );

	// 'pick' advanceMode: a click (which Enter and Space also deliver on a
	// button; arrow keys never do) on a single-choice question moves on at
	// once, by the same routing Continue commits. Continue stays for Back.
	if (
		'pick' === advanceModeOf( flowRoot ) &&
		routesToQuestionStep( flowRoot, buttonEl, currentIndex )
	) {
		flowRoot.dataset.pickAdvancedAt = String( Date.now() );
		commitStepRouting( flowRoot, buttonEl, currentIndex );
	}
}

/**
 * D1/D2 — handle a click on the footer's Continue button: commits the
 * current step's selected option's routing, or shows the "choose an option"
 * hint when nothing is selected yet.
 *
 * @param {HTMLElement} buttonEl The clicked `.sgs-choice-flow__continue`.
 */
export function handleContinueClick( buttonEl ) {
	const flowRoot = buttonEl.closest( FLOW_SELECTOR );
	if ( ! flowRoot ) {
		return;
	}

	const steps = getSteps( flowRoot );
	const currentStepEl = steps.find( ( stepEl ) => ! stepEl.hidden );
	if ( ! currentStepEl ) {
		return;
	}
	const currentIndex = steps.indexOf( currentStepEl );

	let selectedButtonEl = currentStepEl.querySelector(
		`.${ SELECTED_CLASS }`
	);
	if ( selectedButtonEl ) {
		// FR-43-27: a multi-answer question needs its least, then routes by its first routed pick.
		const chosen = chosenButtons( selectedButtonEl );
		const { min } = questionLimits(
			selectedButtonEl.closest( QUESTION_SELECTOR )
		);
		if ( ! meetsLeast( chosen.length, min ) ) {
			showContinueHint( flowRoot );
			return;
		}
		selectedButtonEl = routingButton( chosen );
	}
	if ( ! selectedButtonEl ) {
		showContinueHint( flowRoot );
		return;
	}

	hideContinueHint( flowRoot );
	// Re-record the chosen answer: a default recorded on load may have been
	// dropped by Back, and every answer type replaces its own step's value.
	recordOptionAnswer( flowRoot, selectedButtonEl, currentIndex );
	commitStepRouting( flowRoot, selectedButtonEl, currentIndex );
}

/**
 * Handle a click on the flow's Back button. Pops the last-visited step index
 * off the history stack and reveals it.
 *
 * @param {HTMLElement} buttonEl The clicked `.sgs-choice-flow__nav-back`.
 */
export function handleBackClick( buttonEl ) {
	const flowRoot = buttonEl.closest( FLOW_SELECTOR );
	if ( ! flowRoot ) {
		return;
	}

	const instanceState = flowState.get( flowRoot );
	if ( ! instanceState || instanceState.history.length === 0 ) {
		return;
	}

	const previousIndex = instanceState.history.pop();
	forgetAnswersFrom( flowRoot, previousIndex );
	clearVariationChoicesAfter( flowRoot, previousIndex );
	showStep( flowRoot, previousIndex );
	persistFlowState(
		flowRoot,
		previousIndex,
		instanceState.tags,
		instanceState.history
	);
}
