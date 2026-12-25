/**
 * A chip reached by keyboard scrolls fully into its one-row chip list: a browser leaves a partly visible chip where it
 * is, which cuts off its focus ring.
 */
document.addEventListener( 'focusin', ( event ) => {
	const chip = event.target;
	if ( chip.closest( '.sgs-chip-gap' ) && chip.matches( ':focus-visible' ) ) {
		chip.scrollIntoView( { block: 'nearest', inline: 'nearest' } );
	}
} );
