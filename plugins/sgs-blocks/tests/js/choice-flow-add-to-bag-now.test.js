/**
 * sgs/choice-flow, one-press mode (Spec 43, choice-flow/flow-options.js): picking an option marked to add the product with
 * no extras adds it and closes the pop-up, by the skip link's calls. Continue and tap modes keep their own routes.
 */

'use strict';

jest.mock( '../../src/blocks/choice-flow/add-to-bag.js', () => ( {
	addFrameToBag: jest.fn(),
	bagResultOf: ( flow ) =>
		flow.querySelector( '[data-action="add-to-bag"][data-endpoint]' ),
} ) );
jest.mock( '../../src/blocks/choice-flow/flow-modal.js', () => ( {
	closeEnclosingModal: jest.fn(),
} ) );
jest.mock( '../../src/blocks/choice-flow/flow-routing.js', () => ( {
	...jest.requireActual( '../../src/blocks/choice-flow/flow-routing.js' ),
	recordOptionAnswer: jest.fn(),
	commitStepRouting: jest.fn(),
} ) );
jest.mock( '../../src/blocks/choice-flow/pricing.js', () => ( {
	refreshPricePanel: jest.fn(),
	recordAddonAnswer: jest.fn(),
	resetAddonAnswers: jest.fn(),
} ) );
jest.mock( '../../src/blocks/choice-flow/variation.js', () => ( {
	handleProductOptionClick: jest.fn(),
	clearVariationChoicesAfter: jest.fn(),
} ) );

const {
	addFrameToBag,
} = require( '../../src/blocks/choice-flow/add-to-bag.js' );
const {
	closeEnclosingModal,
} = require( '../../src/blocks/choice-flow/flow-modal.js' );
const {
	commitStepRouting,
	recordOptionAnswer,
} = require( '../../src/blocks/choice-flow/flow-routing.js' );
const {
	handleOptionClick,
	handleContinueClick,
} = require( '../../src/blocks/choice-flow/flow-options.js' );

const {
	getPlainAnswers,
	recordPlainAnswer,
} = require( '../../src/blocks/choice-flow/flow-fields.js' );

const SELECTED = 'sgs-choice-flow-question__option-button--selected';

/**
 * A two-question flow with an ending.
 *
 * @param {string} mode   The flow's advance mode.
 * @param {string} action The ending's own action.
 * @return {{bare: HTMLElement, lens: HTMLElement}} The "no extras" option and an ordinary one.
 */
function flow( mode, action = 'add-to-bag' ) {
	const option = ( id, more = '' ) =>
		`<button id="${ id }" class="sgs-choice-flow-question__option-button" data-next-step-id="" ${ more }></button>`;
	const question = ( options ) =>
		`<div class="sgs-form-step"><div class="sgs-choice-flow-question"><div class="sgs-choice-flow-question__options">${ options }</div></div></div>`;
	document.body.innerHTML = `<dialog class="sgs-modal__dialog"><div data-wp-interactive="sgs/choice-flow" data-advance-mode="${ mode }">
		${ question( option( 'lens' ) + option( 'bare', 'data-add-to-bag-now="1"' ) ) }
		${ question( option( 'next' ) ) }
		<div class="sgs-form-step" hidden><div class="sgs-choice-flow-result" data-action="${ action }" data-endpoint="/add"></div></div>
	</div></dialog>`;
	return {
		bare: document.getElementById( 'bare' ),
		lens: document.getElementById( 'lens' ),
	};
}

/** The footer's Continue button, added to the flow the test built. */
function continueButton() {
	const button = document.createElement( 'button' );
	button.className = 'sgs-choice-flow__continue';
	document
		.querySelector( '[data-wp-interactive="sgs/choice-flow"]' )
		.appendChild( button );
	return button;
}

const settle = () => new Promise( ( done ) => setTimeout( done, 0 ) );

describe( 'an option that adds the product with no extras', () => {
	beforeEach( () => jest.clearAllMocks() );

	it( 'adds it and closes the pop-up on one press in the one-press mode', async () => {
		addFrameToBag.mockResolvedValue( true );
		const { bare } = flow( 'pick' );
		handleOptionClick( bare );
		await settle();
		expect( addFrameToBag ).toHaveBeenCalledWith( bare );
		expect( closeEnclosingModal ).toHaveBeenCalledTimes( 1 );
		expect( commitStepRouting ).not.toHaveBeenCalled();
	} );

	it( 'no longer holds the added option as the pending pick', async () => {
		addFrameToBag.mockResolvedValue( true );
		const { bare } = flow( 'pick' );
		const next = continueButton();
		handleOptionClick( bare );
		await settle();
		expect( bare.classList.contains( SELECTED ) ).toBe( false );
		expect( bare.getAttribute( 'aria-pressed' ) ).toBe( 'false' );
		expect( next.hidden ).toBe( true );
		expect( next.getAttribute( 'aria-disabled' ) ).toBe( 'true' );
		handleContinueClick( next );
		expect( commitStepRouting ).not.toHaveBeenCalled();
	} );

	it( 'leaves a step the shopper has moved on to as it is', async () => {
		let finish;
		addFrameToBag.mockReturnValue(
			new Promise( ( done ) => ( finish = done ) )
		);
		const { bare } = flow( 'pick' );
		const next = continueButton();
		handleOptionClick( bare );
		bare.closest( '.sgs-form-step' ).hidden = true;
		next.hidden = false;
		finish( true );
		await settle();
		expect( bare.classList.contains( SELECTED ) ).toBe( false );
		expect( next.hidden ).toBe( false );
	} );

	it( 'keeps the answer of another option the shopper picked while the add ran', async () => {
		let finish;
		addFrameToBag.mockReturnValue(
			new Promise( ( done ) => ( finish = done ) )
		);
		recordOptionAnswer.mockImplementation( ( root, button, index ) =>
			recordPlainAnswer(
				root,
				index,
				button.closest( '.sgs-form-step' ),
				button
			)
		);
		const { bare, lens } = flow( 'pick' );
		const root = document.querySelector( '[data-advance-mode]' );
		bare.closest( '.sgs-form-step' ).dataset.stepLabel = 'Lens';
		bare.dataset.value = 'Frame only';
		lens.dataset.value = 'Reading';
		handleOptionClick( bare );
		handleOptionClick( lens );
		finish( true );
		await settle();
		recordOptionAnswer.mockReset();
		expect( lens.classList.contains( SELECTED ) ).toBe( true );
		expect( getPlainAnswers( root ).map( ( a ) => a.value ) ).toEqual(
			[ 'Reading' ]
		);
	} );

	it( 'leaves the pop-up open with the option picked when the add fails', async () => {
		addFrameToBag.mockResolvedValue( false );
		const { bare } = flow( 'pick' );
		handleOptionClick( bare );
		await settle();
		expect( closeEnclosingModal ).not.toHaveBeenCalled();
		expect( bare.classList.contains( SELECTED ) ).toBe( true );
		expect( bare.getAttribute( 'aria-pressed' ) ).toBe( 'true' );
		expect( recordOptionAnswer ).toHaveBeenCalled();
	} );

	it( 'waits for Continue in the mode that has it', async () => {
		const { bare } = flow( 'continue' );
		handleOptionClick( bare );
		await settle();
		expect( addFrameToBag ).not.toHaveBeenCalled();
		expect( commitStepRouting ).not.toHaveBeenCalled();
		expect( bare.classList.contains( SELECTED ) ).toBe( true );
	} );

	it( 'goes to its ending in the tap mode', async () => {
		const { bare } = flow( 'tap' );
		handleOptionClick( bare );
		await settle();
		expect( addFrameToBag ).not.toHaveBeenCalled();
		expect( commitStepRouting ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'waits where the flow has no add-to-bag ending', async () => {
		const { bare } = flow( 'pick', 'recommend' );
		handleOptionClick( bare );
		await settle();
		expect( addFrameToBag ).not.toHaveBeenCalled();
		expect( bare.classList.contains( SELECTED ) ).toBe( true );
	} );

	it( 'is the only one that adds: an ordinary option goes to the next question', async () => {
		const { lens } = flow( 'pick' );
		handleOptionClick( lens );
		await settle();
		expect( addFrameToBag ).not.toHaveBeenCalled();
		expect( commitStepRouting ).toHaveBeenCalledTimes( 1 );
	} );
} );
