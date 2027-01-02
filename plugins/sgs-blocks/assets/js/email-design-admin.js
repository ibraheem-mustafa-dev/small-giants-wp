/**
 * SGS > Emails: the colour and logo pickers, the live preview and the test send.
 *
 * The preview is drawn by the server from the form as it stands on screen, so it is the same email the site sends.
 */
( function ( $ ) {
	const config = window.sgsEmailDesign || {};
	const form = document.getElementById( 'sgs-email-design' );
	const frame = document.querySelector( '[data-sgs-email-frame]' );
	if ( ! form || ! frame ) {
		return;
	}
	const find = ( selector ) => document.querySelector( selector );
	const note = find( '[data-sgs-email-note]' );
	const result = find( '[data-sgs-email-result]' );

	/** What the preview switches say, as a request body with the design on screen. */
	function body( action ) {
		const data = new FormData( form );
		// The settings form's own hidden fields name the save, not this request.
		[ 'action', 'option_page', '_wpnonce', '_wp_http_referer' ].forEach(
			( key ) => data.delete( key )
		);
		document
			.querySelectorAll( '[data-sgs-email-view]' )
			.forEach( ( field ) => {
				if ( field.type !== 'radio' || field.checked ) {
					data.set( field.dataset.sgsEmailView, field.value );
				}
			} );
		data.set( 'action', action );
		data.set( '_ajax_nonce', config.nonce );
		return data;
	}

	async function ask( action ) {
		const response = await window.fetch( config.url, {
			method: 'POST',
			credentials: 'same-origin',
			body: body( action ),
		} );
		return response.json();
	}

	function showNote( words ) {
		note.textContent = words;
		note.hidden = ! words;
	}

	let latest = 0;
	async function draw() {
		const turn = ++latest;
		try {
			const answer = await ask( config.preview );
			// A slower, older answer must not replace a newer one.
			if ( turn !== latest ) {
				return;
			}
			if ( ! answer?.success ) {
				throw new Error( answer?.data?.message );
			}
			find( '[data-sgs-email-subject]' ).textContent =
				answer.data.subject;
			frame.srcdoc = answer.data.html;
			showNote( answer.data.note );
		} catch ( error ) {
			if ( turn === latest ) {
				showNote( config.failed );
			}
		}
	}

	let timer;
	function drawSoon() {
		window.clearTimeout( timer );
		timer = window.setTimeout( draw, 350 );
	}

	form.addEventListener( 'input', drawSoon );
	form.addEventListener( 'change', drawSoon );
	document
		.querySelectorAll( '[data-sgs-email-view]' )
		.forEach( ( field ) =>
			field.addEventListener( 'change', () => {
				if ( field.dataset.sgsEmailView === 'width' ) {
					frame.classList.toggle(
						'is-phone',
						field.value === 'phone'
					);
				} else {
					draw();
				}
			} )
		);

	const colours = $( '.sgs-email-colour' );
	colours.wpColorPicker( { change: drawSoon, clear: drawSoon } );

	// The logo.
	const logo = find( '[data-sgs-email-logo]' );
	const image = find( '[data-sgs-email-logo-image]' );
	const remove = find( '[data-sgs-email-logo-remove]' );
	function setLogo( id, url ) {
		logo.value = id || '';
		image.hidden = ! url;
		if ( url ) {
			image.src = url;
		} else {
			image.removeAttribute( 'src' );
		}
		remove.hidden = ! id;
		drawSoon();
	}
	let library;
	find( '[data-sgs-email-logo-choose]' )?.addEventListener( 'click', () => {
		if ( ! library ) {
			library = window.wp.media( {
				title: config.choose,
				button: { text: config.use },
				library: {
					type: [
						'image/png',
						'image/jpeg',
						'image/gif',
						'image/webp',
						'image/avif',
					],
				},
				multiple: false,
			} );
			library.on( 'select', () => {
				const item = library
					.state()
					.get( 'selection' )
					.first()
					.toJSON();
				setLogo( item.id, item.sizes?.medium?.url || item.url );
			} );
		}
		library.open();
	} );
	remove?.addEventListener( 'click', () => {
		setLogo( 0, '' );
		find( '[data-sgs-email-logo-choose]' ).focus();
	} );

	// Back to the site's own look: nothing is saved until Save is pressed.
	find( '[data-sgs-email-reset]' )?.addEventListener( 'click', () => {
		colours.each( function () {
			$( this )
				.val( '' )
				.closest( '.wp-picker-container' )
				.find( '.wp-color-result' )
				.css( 'background-color', '' );
		} );
		form.querySelector( '#sgs-email-logoWidth' ).value = 180;
		form.querySelector( '#sgs-email-radius' ).value = '';
		form.querySelector( '#sgs-email-font' ).value = 'site';
		form.querySelector( '#sgs-email-headingAlign' ).value = 'left';
		setLogo( 0, '' );
	} );

	const test = find( '[data-sgs-email-test]' );
	test?.addEventListener( 'click', async () => {
		test.disabled = true;
		result.textContent = config.sending;
		try {
			const answer = await ask( config.test );
			result.textContent = answer?.data?.message || config.unsent;
		} catch ( error ) {
			result.textContent = config.unsent;
		}
		test.disabled = false;
	} );

	draw();
} )( window.jQuery );
