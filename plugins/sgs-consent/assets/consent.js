/**
 * The cookie banner. The visitor's choice is kept in this browser for six months; until there is one, or once it runs
 * out, everything is off and the banner asks. The PHP side prints `window.sgsConsentConfig` in the page head, with
 * `read()` (the stored choice, or null when it is missing, old or did not cover a category now asked about) and
 * `google()` (a choice in Google's terms).
 *
 * Anything the owner held back sits in the page inert, marked with `data-sgs-hold` (its service) and
 * `data-sgs-category`: it is put back once the category is accepted. The button in a held map or video accepts that one
 * service, kept apart from the banner's choice.
 *
 * A theme or plugin can use: any link to `#cookie-settings`, `sgsConsent.has( 'statistics' )`, `sgsConsent.open()`, and
 * the WP Consent API's own `wp_has_consent()` and `wp_listen_for_consent_change`.
 */
( function () {
	'use strict';

	const config = window.sgsConsentConfig;
	const banner = document.getElementById( 'sgs-consent' );
	if ( ! config || ! config.read || ! banner ) {
		return;
	}

	const CATEGORIES = [ 'statistics', 'marketing', 'embedded' ];
	const loadedKey = config.key + '_loaded';
	// Worked out here, not read from the page: a page cached by an earlier version carries no such setting.
	const tracking = config.ask.some( ( category ) => category !== 'embedded' );
	const choices = document.getElementById( 'sgs-consent-choices' );
	const now = banner.querySelector( '[data-sgs-consent-now]' );
	const boxes = choices
		? Array.from( choices.querySelectorAll( 'input' ) )
		: [];
	let memory = null; // The choice for this page only, in a browser that refuses storage.
	let loadedMemory = null; // The same for the services loaded by their own button.
	const released = []; // The held things put back in this page: { key, category }.
	let queue = Promise.resolve(); // Held scripts run one at a time, in page order.
	let running = {}; // The categories switched on in this page, which only a reload can stop.
	let tagLoaded = false;
	let returnTo = null;

	const focused = () => banner.ownerDocument.activeElement;
	const current = () => config.read() || memory;
	/* The last choice made here, even one that has run out or did not cover everything now asked about. */
	const lastChoice = () => {
		try {
			return JSON.parse( window.localStorage.getItem( config.key ) );
		} catch ( e ) {
			return null;
		}
	};
	const button = ( name ) =>
		banner.querySelector( '[data-sgs-consent="' + name + '"]' );

	/* The services this visitor loaded by their button, and have not since refused: { service: { at, category } }. */
	function loaded() {
		let stored = loadedMemory;
		if ( ! stored ) {
			try {
				stored = JSON.parse( window.localStorage.getItem( loadedKey ) );
			} catch ( e ) {}
		}
		const all = Object.assign( {}, stored );
		Object.keys( all ).forEach( ( key ) => {
			if ( ! all[ key ] || Date.now() - all[ key ].at > config.days * 864e5 ) {
				delete all[ key ];
			}
		} );
		return all;
	}

	function keepLoaded( all ) {
		try {
			window.localStorage.setItem( loadedKey, JSON.stringify( all ) );
			loadedMemory = null; // Storage is read each time, so another tab's withdrawal is seen.
		} catch ( e ) {
			loadedMemory = all;
		}
	}

	const allowed = ( key, category ) =>
		!! ( current() && current()[ category ] ) || !! loaded()[ key ];

	/* A script that was made inert only runs as a new element. */
	function revive( held ) {
		const script = document.createElement( 'script' );
		Array.from( held.attributes ).forEach( ( attribute ) => {
			if ( attribute.name !== 'type' && attribute.name.indexOf( 'data-sgs-' ) !== 0 ) {
				script.setAttribute( attribute.name, attribute.value );
			}
		} );
		script.nonce = held.nonce;
		if ( held.dataset.sgsType ) {
			script.type = held.dataset.sgsType;
		}
		script.setAttribute( 'data-sgs-released', '' );
		if ( ! held.dataset.sgsSrc ) {
			script.textContent = held.textContent;
			held.replaceWith( script );
			return Promise.resolve();
		}
		return new Promise( ( done ) => {
			script.onload = done;
			script.onerror = done;
			script.src = held.dataset.sgsSrc;
			held.replaceWith( script );
		} );
	}

	/* A new frame, not a change of address, so the visitor's Back button does not step back into the placeholder. */
	function openFrame( held ) {
		const frame = held.cloneNode( false );
		const inside = held === focused();
		[ 'sandbox', 'loading' ].forEach( ( name ) => {
			if ( frame.hasAttribute( 'data-sgs-' + name ) ) {
				frame.setAttribute( name, frame.getAttribute( 'data-sgs-' + name ) );
				frame.removeAttribute( 'data-sgs-' + name );
			}
		} );
		frame.removeAttribute( 'srcdoc' );
		frame.setAttribute( 'src', frame.getAttribute( 'data-sgs-src' ) );
		[ 'data-sgs-src', 'data-sgs-hold', 'data-sgs-category' ].forEach( ( name ) =>
			frame.removeAttribute( name )
		);
		frame.setAttribute( 'data-sgs-released', '' );
		held.replaceWith( frame );
		if ( inside ) {
			frame.focus();
		}
	}

	function putBack( held ) {
		[ 'srcset', 'src', 'poster', 'data' ].forEach( ( name ) => {
			const value = held.getAttribute( 'data-sgs-' + name );
			if ( value !== null ) {
				held.setAttribute( name, value );
				held.removeAttribute( 'data-sgs-' + name );
			}
		} );
		held.removeAttribute( 'data-sgs-hold' );
		const media = held.closest( 'video, audio' );
		if ( media ) {
			media.load();
		}
	}

	/* Puts back everything the visitor has agreed to. */
	function release() {
		document.querySelectorAll( '[data-sgs-hold]' ).forEach( ( held ) => {
			const key = held.getAttribute( 'data-sgs-hold' );
			const category = held.getAttribute( 'data-sgs-category' );
			if ( held.sgsQueued || ! allowed( key, category ) ) {
				return;
			}
			held.sgsQueued = true;
			released.push( { key, category } );
			if ( held.tagName === 'SCRIPT' ) {
				queue = queue.then( () => revive( held ) );
			} else if ( held.tagName === 'IFRAME' ) {
				openFrame( held );
			} else if ( held.tagName === 'LINK' ) {
				held.setAttribute( 'rel', held.dataset.sgsRel );
				held.setAttribute( 'href', held.dataset.sgsHref );
				held.removeAttribute( 'data-sgs-hold' );
			} else {
				putBack( held );
			}
		} );
	}

	const withdrawn = () =>
		released.some( ( one ) => ! allowed( one.key, one.category ) );

	/* Connects the button inside each placeholder, now and whenever the frame loads it again. */
	function connect() {
		document.querySelectorAll( 'iframe[data-sgs-hold][srcdoc]' ).forEach( ( frame ) => {
			const wire = () => {
				const page = frame.contentDocument;
				const load = page && page.querySelector( 'button' );
				if ( ! load || load.sgsWired ) {
					return;
				}
				load.sgsWired = true;
				load.addEventListener( 'click', () => {
					const all = loaded();
					all[ frame.getAttribute( 'data-sgs-hold' ) ] = {
						at: Date.now(),
						category: frame.getAttribute( 'data-sgs-category' ),
					};
					keepLoaded( all );
					// The button goes with the placeholder, so the focus moves to the frame that replaces it.
					frame.focus();
					release();
				} );
			};
			frame.addEventListener( 'load', wire );
			wire();
		} );
	}

	/* Tell the shared consent system, which is what other plugins listen to. */
	function tellPlugins( choice ) {
		if ( ! tracking || typeof window.wp_set_consent !== 'function' ) {
			return;
		}
		const set = ( category, on ) =>
			window.wp_set_consent( category, on ? 'allow' : 'deny' );
		if ( choice ) {
			set( 'functional', true );
		}
		[ 'statistics', 'marketing' ].forEach( ( category ) => {
			// With no choice nothing is stored, unless a choice that has run out left an old yes behind.
			if ( choice || window.wp_has_consent( category ) ) {
				set( category, choice && choice[ category ] );
				if ( category === 'statistics' ) {
					set( 'statistics-anonymous', choice && choice.statistics );
				}
			}
		} );
	}

	/* Switches on what was accepted. A Tag Manager container can hold tags of either kind, so either yes loads it, and
	   its tags read the choice; an Analytics tag only counts visits, so it needs the Analytics yes. */
	function run( choice ) {
		running = choice;
		const container = config.tag.indexOf( 'GTM-' ) === 0;
		const wanted = choice.statistics || ( container && choice.marketing );
		if ( tagLoaded || ! config.tag || ! wanted ) {
			return;
		}
		tagLoaded = true;
		if ( container ) {
			window.dataLayer.push( {
				'gtm.start': Date.now(),
				event: 'gtm.js',
			} );
		} else {
			window.gtag( 'js', new Date() );
			window.gtag( 'config', config.tag );
		}
		const script = document.createElement( 'script' );
		script.async = true;
		script.src =
			'https://www.googletagmanager.com/' +
			( container ? 'gtm.js' : 'gtag/js' ) +
			'?id=' +
			encodeURIComponent( config.tag );
		document.head.appendChild( script );
	}

	function clearCookies( category ) {
		const names = config.cookies[ category ] || [];
		const host = window.location.hostname.split( '.' );
		document.cookie.split( ';' ).forEach( ( cookie ) => {
			const name = cookie.split( '=' )[ 0 ].trim();
			const listed = names.some( ( entry ) =>
				entry.slice( -1 ) === '*'
					? name.indexOf( entry.slice( 0, -1 ) ) === 0
					: name === entry
			);
			if ( ! listed ) {
				return;
			}
			const gone = name + '=; Max-Age=0; path=/';
			document.cookie = gone;
			for ( let i = 0; i < host.length - 1; i++ ) {
				document.cookie =
					gone + '; domain=.' + host.slice( i ).join( '.' );
			}
		} );
	}

	function newReference() {
		if ( window.crypto.randomUUID ) {
			return window.crypto.randomUUID();
		}
		const bytes = window.crypto.getRandomValues( new Uint8Array( 16 ) );
		bytes[ 6 ] = ( bytes[ 6 ] % 16 ) + 64;
		bytes[ 8 ] = ( bytes[ 8 ] % 64 ) + 128;
		const hex = Array.from( bytes, ( n ) =>
			n.toString( 16 ).padStart( 2, '0' )
		).join( '' );
		return hex.replace(
			/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,
			'$1-$2-$3-$4-$5'
		);
	}

	/* The record that proves a yes, or the withdrawal of one. */
	function record( reference, choice ) {
		return window
			.fetch( config.log, {
				method: 'POST',
				keepalive: true,
				credentials: 'omit',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify( {
					reference,
					wording: config.wording,
					statistics: choice.statistics,
					marketing: choice.marketing,
					embedded: choice.embedded,
				} ),
			} )
			.catch( () => {} );
	}

	function save( accepted ) {
		const before = current() || lastChoice();
		const choice = { at: Date.now(), asked: config.ask };
		CATEGORIES.forEach( ( category ) => {
			choice[ category ] =
				config.ask.includes( category ) &&
				accepted.includes( category );
		} );
		const anyYes = CATEGORIES.some( ( category ) => choice[ category ] );
		const reference =
			( before && before.ref ) || ( anyYes ? newReference() : '' );
		if ( anyYes ) {
			choice.ref = reference;
		}
		memory = choice;
		try {
			window.localStorage.setItem( config.key, JSON.stringify( choice ) );
		} catch ( e ) {} // `memory` still holds it for this page.

		if ( tracking ) {
			window.gtag( 'consent', 'update', config.google( choice ) );
			tellPlugins( choice );
		}
		const recorded = reference ? record( reference, choice ) : null;
		close();

		// Every refused category is cleared, because a yes that ran out can have left its cookies behind. A site that
		// does no tracking of its own asks leaves the tracking cookies to whoever set them.
		const refused = CATEGORIES.filter(
			( category ) =>
				! choice[ category ] && ( tracking || category === 'embedded' )
		);
		refused.forEach( clearCookies );
		// An answer to the banner also covers what was loaded by its own button.
		const kept = loaded();
		Object.keys( kept ).forEach( ( key ) => {
			if ( ! choice[ kept[ key ].category ] ) {
				delete kept[ key ];
			}
		} );
		keepLoaded( kept );
		if ( refused.some( ( category ) => running[ category ] ) || withdrawn() ) {
			// Scripts already running cannot be stopped, so the page starts again without them.
			Promise.race( [
				recorded,
				new Promise( ( done ) => setTimeout( done, 1500 ) ),
			] ).then( () => {
				refused.forEach( clearCookies );
				window.location.reload();
			} );
		} else {
			run( choice );
			release();
		}
	}

	function setChoosing( on ) {
		if ( ! choices ) {
			return;
		}
		choices.hidden = ! on;
		button( 'choose' ).hidden = on;
		button( 'choose' ).setAttribute( 'aria-expanded', String( on ) );
		button( 'save' ).hidden = ! on;
	}

	function measure() {
		// Keeps a focused link clear of the banner while it is open (WCAG 2.4.11).
		document.documentElement.style.scrollPaddingBottom = banner.hidden
			? ''
			: banner.offsetHeight + 24 + 'px';
	}

	function open( focus ) {
		const choice = current();
		setChoosing( false );
		boxes.forEach( ( box ) => {
			box.checked = !! ( choice && choice[ box.value ] );
		} );
		now.hidden = ! choice;
		if ( choice ) {
			const yes = config.ask.filter(
				( category ) => choice[ category ]
			).length;
			const all = yes === config.ask.length;
			now.textContent =
				now.dataset[ yes === 0 ? 'no' : all ? 'yes' : 'some' ]; // eslint-disable-line no-nested-ternary
		}
		banner.hidden = false;
		measure();
		if ( focus ) {
			returnTo = focused();
			banner.focus();
		}
	}

	function close() {
		const inside = banner.contains( focused() );
		banner.hidden = true;
		measure();
		if ( inside && returnTo && returnTo.isConnected ) {
			returnTo.focus();
		}
		returnTo = null;
	}

	banner.addEventListener( 'click', ( event ) => {
		const pressed = event.target.closest( '[data-sgs-consent]' );
		if ( ! pressed ) {
			return;
		}
		const action = pressed.dataset.sgsConsent;
		if ( action === 'choose' ) {
			setChoosing( true );
			measure();
			boxes[ 0 ].focus();
		} else if ( action === 'save' ) {
			save(
				boxes
					.filter( ( box ) => box.checked )
					.map( ( box ) => box.value )
			);
		} else {
			save( action === 'accept' ? config.ask : [] );
		}
	} );

	banner.addEventListener( 'keydown', ( event ) => {
		if ( event.key === 'Escape' && current() ) {
			close();
		}
	} );

	document.addEventListener( 'click', ( event ) => {
		const link =
			event.target.closest &&
			event.target.closest( 'a[href$="#cookie-settings"]' );
		if ( link ) {
			event.preventDefault();
			open( true );
		}
	} );

	window.sgsConsent = {
		has: ( category ) => !! ( current() && current()[ category ] ),
		open: () => open( true ),
	};

	/* The choice was changed in another tab, or before the Back button brought this page back: follow it here. */
	function follow() {
		const choice = current();
		if (
			CATEGORIES.some(
				( category ) =>
					running[ category ] && ! ( choice && choice[ category ] )
			) ||
			withdrawn()
		) {
			window.location.reload();
			return;
		}
		release();
		if ( ! choice ) {
			return;
		}
		if (
			CATEGORIES.some(
				( category ) => choice[ category ] && ! running[ category ]
			)
		) {
			if ( tracking ) {
				window.gtag( 'consent', 'update', config.google( choice ) );
				tellPlugins( choice );
				// The tabs share cookies, so the shared consent system sees no change here: this has listeners read it again.
				document.dispatchEvent(
					new CustomEvent( 'wp_consent_type_defined' )
				);
			}
			run( choice );
		}
		if ( ! banner.hidden ) {
			close();
		}
	}

	/* The page's own footer: not one inside an article or a panel, nor one that is hidden. */
	function pageFooter() {
		return Array.from( document.querySelectorAll( 'footer' ) )
			.filter(
				( footer ) =>
					! footer.closest(
						'article, aside, blockquote, dialog, [aria-hidden="true"], [inert]'
					) &&
					footer.getClientRects().length &&
					window.getComputedStyle( footer ).visibility === 'visible'
			)
			.pop();
	}

	function start() {
		// Saying no has to stay as easy as saying yes, so a page with no link to the settings gets one.
		if ( ! document.querySelector( 'a[href$="#cookie-settings"]' ) ) {
			const link = document
				.getElementById( 'sgs-consent-settings-link' )
				.content.cloneNode( true );
			( pageFooter() || document.body ).appendChild( link );
		}
		const choice = current();
		if ( window.wc_order_attribution ) {
			// WooCommerce files its order source under marketing, which this site may not ask about.
			window.wc_order_attribution.params.consentCategory = config.order;
		}
		if ( tracking ) {
			tellPlugins( choice );
			window.wp_consent_type = 'optin';
			document.dispatchEvent( new CustomEvent( 'wp_consent_type_defined' ) );
		}
		if ( choice ) {
			run( choice );
		}
		connect();
		release();
		if ( ! choice || window.location.hash === '#cookie-settings' ) {
			open( !! choice );
		}
	}

	window.addEventListener( 'resize', measure );
	window.addEventListener( 'storage', ( event ) => {
		if ( event.key === config.key || event.key === loadedKey || event.key === null ) {
			follow();
		}
	} );
	window.addEventListener( 'pageshow', ( event ) => {
		if ( event.persisted ) {
			follow();
		}
	} );
	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', start );
	} else {
		start();
	}
} )();
