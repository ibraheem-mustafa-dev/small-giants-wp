/**
 * The "added to basket" message switch (sgs/cart `showAddedMessage`, server state `hideSuccess`): off keeps a success
 * toast off screen while its sentence is still set for screen readers; errors always show.
 */

jest.mock(
	'@wordpress/interactivity',
	() => ( {
		store: ( ns, def ) => {
			require( '@wordpress/interactivity' ).__state = def.state;
			return { state: def.state, actions: def.actions };
		},
	} ),
	{ virtual: true }
);

const { toastActions } = require( '../../src/shared/toast/store.js' );

const stateOf = () => require( '@wordpress/interactivity' ).__state;

beforeEach( () => {
	jest.useFakeTimers();
	document.body.innerHTML = '<div class="sgs-toast"></div>';
} );
afterEach( () => {
	toastActions.close();
	delete stateOf().hideSuccess;
	jest.useRealTimers();
} );

test( 'switched off: a success is announced but not shown', () => {
	stateOf().hideSuccess = true;
	toastActions.showSuccess( 'Added to bag' );
	expect( stateOf().message ).toBe( 'Added to bag' );
	expect( stateOf().isVisible ).toBe( false );
	expect( stateOf().isHidden ).toBe( true );
	expect( stateOf().isActionHidden ).toBe( true );
} );

test( 'switched off: an error still shows', () => {
	stateOf().hideSuccess = true;
	toastActions.showError( 'Out of stock' );
	expect( stateOf().isVisible ).toBe( true );
} );

test( 'unset: a success shows as before', () => {
	toastActions.showSuccess( 'Added to bag' );
	expect( stateOf().isVisible ).toBe( true );
} );
