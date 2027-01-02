/**
 * The scan on Settings, Cookie consent, run in the owner's browser. Each of the site's own pages is read as a visitor is
 * sent it (with no sign-in), then opened in a hidden frame to see what its scripts go on to ask for and which cookies
 * turn up. Only this site's pages are ever opened; what they name elsewhere is listed, not fetched.
 */
( function () {
	'use strict';

	const config = window.sgsConsentScan;
	const button = document.getElementById( 'sgs-consent-scan' );
	const status = document.getElementById( 'sgs-consent-scan-status' );
	if ( ! config || ! button ) {
		return;
	}

	const pages = config.urls.filter(
		( url ) => new URL( url ).origin === window.location.origin
	);
	const say = ( text, one, all ) => {
		status.textContent = text.replace( '%1$s', one ).replace( '%2$s', all );
	};
	const outside = ( address, page ) => {
		try {
			const url = new URL( address, page );
			return /^https?:$/.test( url.protocol ) && url.host !== window.location.host
				? url.href
				: '';
		} catch ( e ) {
			return '';
		}
	};

	/* What one page's HTML names. A held thing keeps its address in a data-sgs- attribute. */
	function read( html, page, found ) {
		const path = new URL( page ).pathname;
		const doc = new window.DOMParser().parseFromString( html, 'text/html' );
		const add = ( address, type ) => {
			const url = address && outside( address, page );
			if ( url ) {
				found.resources.push( { url, type, page: path, direct: true } );
			}
		};
		const addresses = ( element, names ) =>
			names.map( ( name ) => element.getAttribute( name ) ).filter( Boolean );
		const fromCss = ( css ) => {
			const pattern = /(?:url\(\s*["']?|@import\s+["'])([^"')\s]+)/g;
			let match;
			while ( ( match = pattern.exec( css ) ) ) {
				add( match[ 1 ], 'style' );
			}
		};
		const lazy = [ 'src', 'data-src', 'data-lazy-src', 'data-litespeed-src', 'data-sgs-src' ];

		doc.querySelectorAll( 'script' ).forEach( ( script ) => {
			const src = addresses( script, [ 'src', 'data-sgs-src' ] );
			if ( src.length ) {
				src.forEach( ( one ) => add( one, 'script' ) );
				return;
			}
			const held = script.getAttribute( 'data-sgs-hold' );
			if ( held ) {
				found.code.push( { service: held, page: path } );
				return;
			}
			const type = ( script.type || '' ).toLowerCase();
			if ( script.id.indexOf( 'sgs-consent' ) === 0 || ! /^$|javascript|module/.test( type ) ) {
				return;
			}
			Object.keys( config.marks ).forEach( ( service ) => {
				if ( config.marks[ service ].some( ( mark ) => script.textContent.includes( mark ) ) ) {
					found.code.push( { service, page: path } );
				}
			} );
		} );
		doc.querySelectorAll( 'iframe, embed' ).forEach( ( frame ) =>
			addresses( frame, lazy ).forEach( ( one ) => add( one, 'frame' ) )
		);
		doc.querySelectorAll( 'object' ).forEach( ( one ) =>
			addresses( one, [ 'data', 'data-sgs-data' ] ).forEach( ( url ) => add( url, 'frame' ) )
		);
		doc.querySelectorAll( 'link[rel]' ).forEach( ( link ) => {
			const rel = ( link.getAttribute( 'data-sgs-rel' ) || link.rel ).toLowerCase();
			// An early-connection hint names a host without asking it for anything the page then uses.
			if ( /stylesheet|preload|icon/.test( rel ) ) {
				addresses( link, [ 'href', 'data-sgs-href' ] ).forEach( ( one ) => add( one, 'style' ) );
			}
		} );
		doc.querySelectorAll( 'img, source' ).forEach( ( picture ) => {
			addresses( picture, lazy ).forEach( ( one ) => add( one, 'picture' ) );
			addresses( picture, [ 'srcset', 'data-srcset', 'data-sgs-srcset' ] ).forEach( ( set ) =>
				set.split( ',' ).forEach( ( one ) => add( one.trim().split( /\s+/ )[ 0 ], 'picture' ) )
			);
		} );
		doc.querySelectorAll( 'video, audio' ).forEach( ( media ) =>
			addresses( media, [ 'src', 'poster', 'data-sgs-src', 'data-sgs-poster' ] ).forEach( ( one ) => add( one, 'media' ) )
		);
		doc.querySelectorAll( 'style' ).forEach( ( style ) => fromCss( style.textContent ) );
		doc.querySelectorAll( '[style]' ).forEach( ( element ) => fromCss( element.getAttribute( 'style' ) ) );
	}

	/* What the running page asked for, which its HTML does not always name. */
	function watch( page, found ) {
		const path = new URL( page ).pathname;
		const types = { script: 'script', iframe: 'frame', link: 'style', css: 'style', img: 'picture', video: 'media', audio: 'media' };
		return new Promise( ( done ) => {
			const frame = document.createElement( 'iframe' );
			// On screen but unseen, so that content which waits to be scrolled to still loads.
			frame.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:900px;opacity:0;pointer-events:none;z-index:-1';
			frame.setAttribute( 'aria-hidden', 'true' );
			frame.tabIndex = -1;
			let finished = false;
			const finish = ( opened ) => {
				if ( finished ) {
					return;
				}
				finished = true;
				try {
					const view = frame.contentWindow;
					view.performance.getEntriesByType( 'resource' ).forEach( ( entry ) => {
						const url = outside( entry.name, page );
						if ( url ) {
							found.resources.push( { url, type: types[ entry.initiatorType ] || 'other', page: path, direct: false } );
						}
					} );
					view.document.cookie.split( ';' ).forEach( ( cookie ) => {
						const name = cookie.split( '=' )[ 0 ].trim();
						if ( name ) {
							found.cookies.push( { name, page: path } );
						}
					} );
				} catch ( e ) {
					opened = false; // The site refused to be framed, or the page left for another site.
				}
				if ( ! opened ) {
					found.missed++;
				}
				frame.remove();
				done();
			};
			const limit = window.setTimeout( () => finish( false ), 30000 );
			frame.addEventListener( 'load', () => {
				window.clearTimeout( limit );
				try {
					frame.contentWindow.scrollTo( 0, frame.contentDocument.body.scrollHeight );
				} catch ( e ) {}
				window.setTimeout( () => finish( true ), 2500 );
			} );
			const address = new URL( page );
			address.searchParams.set( config.flag, '1' );
			frame.src = address.href;
			document.body.appendChild( frame );
		} );
	}

	async function scan() {
		button.disabled = true;
		const found = { pages: 0, missed: 0, resources: [], code: [], cookies: [] };
		for ( let i = 0; i < pages.length; i++ ) {
			say( config.text.reading, i + 1, pages.length );
			try {
				const reply = await window.fetch( pages[ i ], { credentials: 'omit', cache: 'no-store' } );
				if ( reply.ok && new URL( reply.url ).origin === window.location.origin ) {
					read( await reply.text(), pages[ i ], found );
					found.pages++;
				}
			} catch ( e ) {} // A page that cannot be read is left out of the count.
		}
		if ( ! found.pages ) {
			status.textContent = config.text.none;
			button.disabled = false;
			return;
		}
		// Three at a time: most of each page's turn is waiting.
		let next = 0;
		const worker = async () => {
			while ( next < pages.length ) {
				const i = next++;
				say( config.text.opening, i + 1, pages.length );
				await watch( pages[ i ], found );
			}
		};
		await Promise.all( [ worker(), worker(), worker() ] );
		status.textContent = config.text.saving;

		// One entry for each address, type and page is enough.
		const once = new Map();
		found.resources.forEach( ( one ) => {
			const key = [ one.url, one.type, one.direct ].join( ' ' );
			if ( ! once.has( key ) ) {
				once.set( key, one );
			}
		} );
		found.resources = Array.from( once.values() );
		found.cookies = Array.from( new Map( found.cookies.map( ( one ) => [ one.name, one ] ) ).values() );

		const body = new window.FormData();
		body.append( 'action', config.action );
		body.append( '_ajax_nonce', config.nonce );
		body.append( 'findings', JSON.stringify( found ) );
		try {
			const reply = await window.fetch( config.ajax, { method: 'POST', body, credentials: 'same-origin' } );
			if ( reply.ok && ( await reply.json() ).success ) {
				window.location.reload();
				return;
			}
		} catch ( e ) {}
		status.textContent = config.text.failed;
		button.disabled = false;
	}

	button.addEventListener( 'click', scan );
} )();
