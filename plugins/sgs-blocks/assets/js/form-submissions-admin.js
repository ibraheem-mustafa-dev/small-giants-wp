/**
 * SGS > Form submissions: ask before deleting, from a link or as a bulk action.
 */
( function () {
	const message = window.sgsFormSubmissions?.confirm || '';

	document.addEventListener( 'click', function ( event ) {
		if (
			event.target.closest( '[data-sgs-confirm]' ) &&
			// eslint-disable-next-line no-alert -- the admin's own pattern for a permanent delete.
			! window.confirm( message )
		) {
			event.preventDefault();
		}
	} );

	const form = document.getElementById( 'sgs-submissions-form' );
	form?.addEventListener( 'submit', function ( event ) {
		// Only the two Apply buttons run a bulk action; Filter and Search ignore the menu beside them.
		const select = { doaction: 'action', doaction2: 'action2' }[
			event.submitter?.id
		];
		if (
			select &&
			form.elements[ select ]?.value === 'delete' &&
			form.querySelector( 'input[name="submission[]"]:checked' ) &&
			// eslint-disable-next-line no-alert -- as above.
			! window.confirm( message )
		) {
			event.preventDefault();
		}
	} );
} )();
