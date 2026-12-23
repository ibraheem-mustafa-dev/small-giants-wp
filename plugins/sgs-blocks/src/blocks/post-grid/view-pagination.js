/* Post grid: standard, load-more and infinite-scroll pagination. */

import {
	REDUCED_MOTION,
	showSkeletons,
	announce,
	setTrustedServerHtml,
	showLoadFailure,
	fetchPosts,
	scanMotion,
} from './view-fetch.js';

// ==========================================================================
// Standard (numbered) pagination
// ==========================================================================

/**
 * Initialise standard numbered pagination.
 *
 * @param {Element} gridEl    The .sgs-post-grid root element.
 * @param {Object}  queryData Block query parameters.
 * @return {Function|undefined} Puts the buttons back on page 1 of a new page count (after a filter).
 */
export function initStandardPagination( gridEl, queryData ) {
	const nav = gridEl.querySelector( '.sgs-post-grid__pagination' );
	if ( ! nav ) {
		return;
	}

	const markPage = ( btn, isActive ) => {
		btn.classList.toggle( 'sgs-post-grid__page-btn--current', isActive );
		if ( isActive ) {
			btn.setAttribute( 'aria-current', 'page' );
		} else {
			btn.removeAttribute( 'aria-current' );
		}
		btn.disabled = false;
	};

	// ?pg= makes a page shareable. A reload is unfiltered, so a filtered page leaves it out.
	const rememberPage = ( page ) => {
		const url = new URL( window.location.href );
		if ( page > 1 && ! queryData.filter ) {
			url.searchParams.set( 'pg', page );
		} else {
			url.searchParams.delete( 'pg' );
		}
		history.replaceState( null, '', url.pathname + url.search + url.hash );
	};

	nav.addEventListener( 'click', async ( evt ) => {
		const btn = evt.target.closest( '.sgs-post-grid__page-btn' );
		if ( ! btn || btn.getAttribute( 'aria-current' ) === 'page' ) {
			return;
		}

		const page = parseInt( btn.dataset.page, 10 );
		const innerEl = gridEl.querySelector( '.sgs-post-grid__inner' );
		const allBtns = nav.querySelectorAll( '.sgs-post-grid__page-btn' );

		allBtns.forEach( ( b ) => {
			b.disabled = true;
		} );

		const previousPosts = [ ...innerEl.childNodes ];
		const asked = queryData.filter;
		showSkeletons( innerEl, queryData.postsPerPage );

		try {
			const data = await fetchPosts( queryData, page );
			// A filter pressed meanwhile owns the grid.
			if ( asked !== queryData.filter ) {
				return;
			}
			setTrustedServerHtml( innerEl, data.html );
			scanMotion( innerEl );

			allBtns.forEach( ( b ) =>
				markPage(
					b,
					parseInt( b.dataset.page, 10 ) === data.currentPage
				)
			);
			rememberPage( page );

			announce(
				gridEl,
				'Page ' +
					data.currentPage +
					' of ' +
					data.totalPages +
					' loaded.'
			);

			gridEl.scrollIntoView( {
				// `behavior` — the DOM API's own spelling. UK English is the
				// house rule for prose and identifiers, but NOT for API keys:
				// an unrecognised key is silently discarded, so `behaviour`
				// meant this scroll ignored reduced motion in BOTH directions.
				behavior: REDUCED_MOTION ? 'auto' : 'smooth',
				block: 'start',
			} );
		} catch ( err ) {
			showLoadFailure( gridEl, innerEl, previousPosts );
			nav.querySelectorAll( '.sgs-post-grid__page-btn' ).forEach(
				( b ) => {
					b.disabled = false;
				}
			);
		}
	} );

	return ( totalPages ) => {
		const model = nav.querySelector( '.sgs-post-grid__page-btn' );
		if ( ! model ) {
			return;
		}
		nav.replaceChildren(
			...Array.from(
				{ length: Math.max( totalPages, 1 ) },
				( unused, i ) => {
					const btn = model.cloneNode( false );
					btn.textContent = i + 1;
					btn.dataset.page = i + 1;
					markPage( btn, 0 === i );
					return btn;
				}
			)
		);
		nav.hidden = totalPages <= 1;
		rememberPage( 1 );
	};
}

// ==========================================================================
// Load More pagination
// ==========================================================================

/**
 * Initialise "Load More" button pagination.
 *
 * @param {Element} gridEl    The .sgs-post-grid root element.
 * @param {Object}  queryData Block query parameters.
 * @return {Function|undefined} Starts again from page 1 of a new page count (after a filter).
 */
export function initLoadMore( gridEl, queryData ) {
	const btn = gridEl.querySelector( '.sgs-post-grid__load-more' );
	if ( ! btn ) {
		return;
	}

	// Hidden, never removed: a later filter with more pages brings it back.
	const wrap = btn.closest( '.sgs-post-grid__load-more-wrap' ) || btn;
	const label = btn.textContent;
	let currentPage = 1;

	btn.addEventListener( 'click', async () => {
		const nextPage = currentPage + 1;
		const totalPages = parseInt( btn.dataset.totalPages, 10 );
		const innerEl = gridEl.querySelector( '.sgs-post-grid__inner' );
		const asked = queryData.filter;

		btn.disabled = true;
		btn.textContent = 'Loading\u2026';

		try {
			const data = await fetchPosts( queryData, nextPage );
			// A filter pressed meanwhile has already reset the button.
			if ( asked !== queryData.filter ) {
				return;
			}

			// Append new cards — trusted server HTML.
			const tempDiv = document.createElement( 'div' );
			setTrustedServerHtml( tempDiv, data.html );
			while ( tempDiv.firstChild ) {
				innerEl.appendChild( tempDiv.firstChild );
			}
			scanMotion( innerEl );

			currentPage = nextPage;
			btn.dataset.currentPage = currentPage;

			wrap.hidden = currentPage >= data.totalPages;
			btn.disabled = false;
			btn.textContent = label;

			announce(
				gridEl,
				'Loaded page ' + nextPage + ' of ' + totalPages + '.'
			);
		} catch ( err ) {
			btn.disabled = false;
			btn.textContent = label;
		}
	} );

	return ( totalPages ) => {
		currentPage = 1;
		btn.dataset.currentPage = 1;
		btn.dataset.totalPages = totalPages;
		btn.disabled = false;
		btn.textContent = label;
		wrap.hidden = totalPages <= 1;
	};
}

// ==========================================================================
// Infinite scroll
// ==========================================================================

/**
 * Initialise infinite scroll via IntersectionObserver.
 *
 * @param {Element} gridEl    The .sgs-post-grid root element.
 * @param {Object}  queryData Block query parameters.
 * @return {Function|undefined} Starts again from page 1 of a new page count (after a filter).
 */
export function initInfiniteScroll( gridEl, queryData ) {
	const sentinel = gridEl.querySelector( '.sgs-post-grid__sentinel' );
	if ( ! sentinel || typeof IntersectionObserver === 'undefined' ) {
		return;
	}

	let currentPage = 1;
	let isLoading = false;

	const observer = new IntersectionObserver(
		async ( entries ) => {
			if ( ! entries[ 0 ].isIntersecting || isLoading ) {
				return;
			}

			const totalPages = parseInt( sentinel.dataset.totalPages, 10 );
			if ( currentPage >= totalPages ) {
				sentinel.hidden = true;
				return;
			}

			isLoading = true;
			const nextPage = currentPage + 1;
			const innerEl = gridEl.querySelector( '.sgs-post-grid__inner' );
			const asked = queryData.filter;

			try {
				const data = await fetchPosts( queryData, nextPage );
				// A filter pressed meanwhile: drop these cards.
				if ( asked !== queryData.filter ) {
					return;
				}

				// Append cards safely.
				const tempDiv = document.createElement( 'div' );
				setTrustedServerHtml( tempDiv, data.html );
				while ( tempDiv.firstChild ) {
					innerEl.appendChild( tempDiv.firstChild );
				}
				scanMotion( innerEl );

				currentPage = nextPage;
				sentinel.dataset.currentPage = currentPage;

				announce( gridEl, 'More posts loaded.' );

				sentinel.hidden = currentPage >= data.totalPages;
			} catch ( err ) {
				// Silent failure — sentinel remains so user can trigger again on next scroll.
			} finally {
				isLoading = false;
				if ( asked !== queryData.filter ) {
					watch();
				}
			}
		},
		{ rootMargin: '200px' }
	);

	// Observing again reports where the sentinel is now, so a sentinel already in view loads at once.
	const watch = () => {
		observer.unobserve( sentinel );
		observer.observe( sentinel );
	};
	observer.observe( sentinel );

	return ( totalPages ) => {
		currentPage = 1;
		sentinel.dataset.currentPage = 1;
		sentinel.dataset.totalPages = totalPages;
		sentinel.hidden = totalPages <= 1;
		watch();
	};
}
