/**
 * SGS Choice Flow — the footer's skip link (Spec 43 FR-43-24), e.g. "Frame
 * only? Skip the lenses".
 *
 * It takes exactly the route of the flow's own "no add-ons" option (an
 * option flagged `addToBagNow`, e.g. "No prescription"): records that
 * answer, clears any add-ons and goes to that option's ending. It shows on
 * the first question only, and only when such an option exists.
 *
 * With the flow's `skipAddsToBag` setting on (N38) it instead adds the bare
 * frame to the bag straight away and closes the pop-up it sits in; if the
 * add fails the pop-up stays open with the error toast showing.
 *
 * @package SGS\Blocks
 */

import {
	FLOW_SELECTOR,
	NO_ADDONS_OPTION_SELECTOR,
	SKIP_SELECTOR,
	STEP_SELECTOR,
} from './flow-constants.js';
import { getSteps } from './flow-steps.js';
import { recordOptionAnswer, commitStepRouting } from './flow-routing.js';
import { addFrameToBag } from './add-to-bag.js';
import { closeEnclosingModal } from './flow-modal.js';

/**
 * Show the skip link on the first question when the flow can honour it.
 *
 * @param {HTMLElement} flowRoot    Flow wrapper element.
 * @param {number}      targetIndex The step now shown.
 */
export function updateSkipVisibility( flowRoot, targetIndex ) {
	const skipEl = flowRoot.querySelector( SKIP_SELECTOR );
	if ( skipEl ) {
		skipEl.hidden =
			targetIndex !== 0 ||
			! flowRoot.querySelector( NO_ADDONS_OPTION_SELECTOR );
	}
}

/**
 * Add the product with no extras and close the pop-up the flow sits in: the
 * skip link's press, and the pick of an "add to bag now" option. A failed add
 * shows its error and leaves the pop-up open.
 *
 * @param {HTMLElement} flowRoot Flow wrapper element.
 * @param {HTMLElement} buttonEl The pressed control.
 * @return {Promise<boolean>} True when the product was added.
 */
export async function addFrameAndClose( flowRoot, buttonEl ) {
	const added = await addFrameToBag( buttonEl );
	if ( added ) {
		closeEnclosingModal( flowRoot );
	}
	return added;
}

/**
 * @param {HTMLElement} buttonEl The clicked `.sgs-choice-flow__skip-button`.
 */
export async function handleSkipClick( buttonEl ) {
	const flowRoot = buttonEl.closest( FLOW_SELECTOR );
	if (
		flowRoot &&
		'1' === flowRoot.getAttribute( 'data-skip-adds-to-bag' )
	) {
		await addFrameAndClose( flowRoot, buttonEl );
		return;
	}
	const optionEl = flowRoot
		? flowRoot.querySelector( NO_ADDONS_OPTION_SELECTOR )
		: null;
	const stepEl = optionEl ? optionEl.closest( STEP_SELECTOR ) : null;
	if ( ! stepEl ) {
		return;
	}
	const stepIndex = getSteps( flowRoot ).indexOf( stepEl );
	recordOptionAnswer( flowRoot, optionEl, stepIndex );
	commitStepRouting( flowRoot, optionEl, stepIndex );
}
