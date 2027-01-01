/**
 * SGS Testimonial Slider — transform-based infinite carousel.
 *
 * A translateX track that wraps infinitely regardless of slidesVisible vs
 * slide count (a native-scroll model would clamp at the ends and could not
 * rotate at all when every card is already visible).
 *
 * Mechanism:
 * - Real slides are moved into a JS-built `.sgs-testimonial-slider__list`
 *   flex row. The track becomes the fixed-width, `overflow:hidden` viewport.
 * - `slidesVisible` clones of the first slides are appended and `slidesVisible`
 *   clones of the last slides are prepended (aria-hidden + tabindex -1 on focusables + no id; never inert, which would block hover), so
 *   the list can always move one step further in either direction.
 * - `currentIndex` tracks the REAL slide [0, total); `visualIndex` tracks the
 *   position inside the padded (clone + real + clone) list. Moving lands in a
 *   clone zone at the ends; once the transition finishes we silently snap the
 *   transform back to the equivalent real position with no animation, so the
 *   loop reads as continuous.
 * - Touch/pointer drag implements swipe (native scroll does not provide it here).
 *
 * prefers-reduced-motion: arrows, dots and drag still move the track, with no
 * transition (the scroll-behavior:auto equivalent, per WCAG 2.3.3), and autoplay
 * never starts, so nothing moves on its own.
 *
 * Autoplay pausing (WCAG 2.2.2) goes through the shared runtime
 * (src/shared/motion-pause): the server-rendered pause / play button holds a pause
 * until pressed again, and hover, a finger press and keyboard focus pause it while they
 * last. An arrow, dot, drag or key press does not pause it: it restarts the interval, so
 * the next automatic advance comes one full interval after the last interaction.
 *
 * No-inline contract: the track position is driven entirely by a
 * CSS custom PROPERTY VALUE (--sgs-slider-offset, allowed — a var value is not
 * a property declaration) + a transition kill-switch class (.no-transition).
 * Never write .style.transform/.style.transition — style.css owns the
 * `transform: translateX(var(--sgs-slider-offset, 0))` + `transition` property
 * declarations, keyed off the var + class.
 *
 * Loaded as a viewScriptModule (ES module, frontend only).
 *
 * DRAG MOMENTUM — BLOCK-PRIVATE, NOT THE SHARED Tier G ROSTER (Spec 38
 * FR-38-13):
 * this block does NOT declare `supports.sgs.fx.draggable` or emit
 * `data-sgs-fx="draggable"` on `.sgs-testimonial-slider__track`, because the
 * declaration would be INERT and not free: the shared runtime
 * (`shared/effects/gsap/fx-draggable.js`) only attaches to a genuine native
 * `overflow-x: auto|scroll` element, and this track is not one (it is
 * `overflow: hidden` with the transform-based clone-loop above), so
 * `initDraggable()` would return `undefined` every time — while the marker
 * would still make `SGS_Motion_Registry` enqueue GSAP core + InertiaPlugin +
 * the effect module (~35KB gzip) to run it.
 *
 * Re-deriving this file's clone-zone wrap-around maths inside a block-agnostic
 * module would be exactly the per-block hyperfocus FP-9 forbids, so the
 * momentum upgrade lives HERE, additively, on top of the pointer-drag:
 * `InertiaPlugin.track()`/`getVelocity()` (dynamically
 * imported, ONLY when an instance opts in — a page with the toggle off never
 * fetches GSAP) measures how fast the pointer was moving at release, so a
 * genuine flick, even over a short distance, registers as a deliberate slide
 * change, same as any native momentum scroll.
 *
 * The opt-in marker is block-private grammar —
 * `data-sgs-slider-momentum="true"`, read only by this file. Deliberately NOT
 * a `data-sgs-fx*` name: the registry sniffs rendered markup for `data-sgs-fx`
 * to decide what to enqueue, so any name in that family would trigger the
 * dead-weight enqueue this design avoids. See the "Drag momentum"
 * block below `endDrag()` for the implementation and its reduced-motion note.
 */

import { initMotionPause } from '../../shared/motion-pause/index.js';
import { layoutBox } from '../../shared/layout-box.js';

/**
 * An easing the Web Animations API can read: it cannot resolve `var()`, so a site token is read from the element.
 *
 * @param {string}  value CSS easing, possibly `var(--token, fallback)`.
 * @param {Element} el    Element the token resolves on.
 * @return {string} A literal easing.
 */
function waapiEasing( value, el ) {
	const token = /^var\(\s*(--[\w-]+)\s*,\s*(.+)\)$/.exec( value );
	if ( ! token ) {
		return value;
	}
	return (
		getComputedStyle( el ).getPropertyValue( token[ 1 ] ).trim() ||
		token[ 2 ]
	);
}

/**
 * Are we running inside wp-admin (the block editor) rather than the frontend?
 *
 * WordPress loads a block's `viewScriptModule` in the EDITOR as well as on the
 * frontend, but `SGS_Motion_Registry` deliberately registers/enqueues the Tier G
 * modules on the frontend only (`is_admin()` gate) — so in the editor the
 * import map contains no `@sgs/gsap-*` entries and any dynamic import of one
 * throws.
 *
 * Rather than register frontend motion modules into wp-admin (which would ship
 * animation machinery into an editing surface that must never animate — Spec 38
 * §9 "never active in editor or wp-admin"), the view module simply declines to
 * boot its motion layer there.
 *
 * @return {boolean} True when running in wp-admin.
 */
function isEditorSurface() {
	return (
		document.body?.classList.contains( 'wp-admin' ) ||
		!! document.getElementById( 'wpwrap' ) ||
		// The editor CANVAS is a same-origin iframe whose body carries neither
		// `wp-admin` nor `#wpwrap`, so those two checks alone miss it. These are
		// the canvas's own markers: the editor loads block view modules INTO
		// that iframe, which is exactly where an unguarded motion boot would run.
		!! document.querySelector(
			'.block-editor-iframe__body, .editor-styles-wrapper'
		) ||
		document.body?.classList.contains( 'block-editor-iframe__body' )
	);
}

const sliders = document.querySelectorAll( '.sgs-testimonial-slider' );

sliders.forEach( ( slider ) => {
	const track = slider.querySelector( '.sgs-testimonial-slider__track' );
	const originalSlides = Array.from(
		slider.querySelectorAll( '.sgs-testimonial-slider__slide' )
	);
	const prevBtn = slider.querySelector(
		'.sgs-testimonial-slider__arrow--prev'
	);
	const nextBtn = slider.querySelector(
		'.sgs-testimonial-slider__arrow--next'
	);
	const dots = slider.querySelectorAll( '.sgs-testimonial-slider__dot' );
	const controls = slider.querySelector(
		'.sgs-testimonial-slider__controls'
	);

	if ( ! track || originalSlides.length === 0 ) {
		return;
	}

	const shouldAutoplay = slider.dataset.autoplay === 'true';
	const speed = Number.parseInt( slider.dataset.speed || '5000', 10 );
	const visibleRaw = Number.parseInt( slider.dataset.slides || '1', 10 ) || 1;
	const prefersReducedMotion = globalThis.matchMedia(
		'(prefers-reduced-motion: reduce)'
	).matches;
	// The fade-up change animation: the track jumps and the new cards fade in while moving in from the side.
	const fadeUp = slider.dataset.change === 'fade-up';
	const changeDistance =
		Number.parseFloat( slider.dataset.changeDistance || '26' ) || 0;
	const changeDuration =
		Number.parseInt( slider.dataset.changeDuration || '520', 10 ) || 0;
	const changeEasing = waapiEasing(
		slider.dataset.changeEasing || 'ease',
		slider
	);

	const total = originalSlides.length;
	// Off, the row stops at the last slide: no clones, one dot per resting position, Next returns to the first.
	const loops = slider.dataset.loop !== 'false';
	// Loop padding covers the largest visible count of any device, so it holds at every width.
	const visibleMax = Math.max(
		visibleRaw,
		Number.parseInt( slider.dataset.slidesTablet || '0', 10 ) || 0,
		Number.parseInt( slider.dataset.slidesMobile || '0', 10 ) || 0
	);
	const cloneCount = loops && total > 1 ? Math.min( visibleMax, total ) : 0;

	let currentIndex = 0;
	let visualIndex = cloneCount; // position inside the padded list
	let slideStep = 0; // px — one slide's width + gap
	let lastIndex = total - 1; // the furthest position the row can rest at
	let maxOffset = 0; // px — how far a row that does not loop can travel
	let autoplayTimer = null;
	// Autoplay runs only when the block asks for it, there is more than one slide to move
	// to, and the visitor has not asked for reduced motion.
	const autoplayOn = shouldAutoplay && total > 1 && ! prefersReducedMotion;
	const pauser = initMotionPause( slider, {
		onChange: ( paused ) => ( paused ? stopAutoplay() : startAutoplay() ),
	} );

	/**
	 * Wrap an index to [0, total) — enables infinite looping.
	 *
	 * @param {number} index Raw index (may be negative or ≥ total).
	 * @return {number} Wrapped index.
	 */
	function wrapIndex( index ) {
		return ( ( index % total ) + total ) % total;
	}

	const CLONE_FOCUSABLE =
		'a[href], area[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [contenteditable], [tabindex]';

	/**
	 * Clone a slide for the loop padding — hidden from assistive technology
	 * (aria-hidden), out of the Tab order (tabindex -1 on every focusable
	 * descendant), no duplicate id. Deliberately NOT `inert`: inert blocks
	 * pointer events, so a clone at the end of the loop showed no hover effect.
	 *
	 * @param {HTMLElement} original Real slide to clone.
	 * @return {HTMLElement} Cloned slide.
	 */
	function cloneSlide( original ) {
		const clone = original.cloneNode( true );
		clone.removeAttribute( 'id' );
		clone.setAttribute( 'aria-hidden', 'true' );
		clone.dataset.clone = 'true';
		if ( clone.hasAttribute( 'tabindex' ) ) {
			clone.setAttribute( 'tabindex', '-1' );
		}
		clone
			.querySelectorAll( '[id]' )
			.forEach( ( el ) => el.removeAttribute( 'id' ) );
		clone
			.querySelectorAll( CLONE_FOCUSABLE )
			.forEach( ( el ) => el.setAttribute( 'tabindex', '-1' ) );
		return clone;
	}

	/* Build the transform track: move real slides into a new list wrapper,
	 * pad it with clones at both ends so the loop can wrap seamlessly. */
	const list = document.createElement( 'div' );
	list.className = 'sgs-testimonial-slider__list';
	originalSlides.forEach( ( slide ) => list.appendChild( slide ) );

	if ( cloneCount > 0 ) {
		originalSlides
			.slice( -cloneCount )
			.forEach( ( slide ) =>
				list.insertBefore( cloneSlide( slide ), list.firstChild )
			);
		originalSlides
			.slice( 0, cloneCount )
			.forEach( ( slide ) => list.appendChild( cloneSlide( slide ) ) );
	}

	track.appendChild( list );

	/**
	 * Measure one real slide's layout width (transform-independent, so an entrance scale never shortens the step) + the list's gap, in px.
	 * Re-run on resize since flex-basis is a percentage of the viewport width.
	 */
	function measure() {
		const sample = list.querySelector(
			'.sgs-testimonial-slider__slide:not([data-clone])'
		);
		if ( ! sample ) {
			return;
		}
		const gapPx = Number.parseFloat( getComputedStyle( list ).gap ) || 0;
		slideStep = layoutBox( sample ).width + gapPx;
		if ( ! loops && slideStep > 0 ) {
			measureEnd( gapPx );
		}
	}

	/**
	 * Where a row that does not loop ends at this width: the last resting position, its offset, and the dots it needs.
	 *
	 * @param {number} gapPx The gap between slides.
	 */
	function measureEnd( gapPx ) {
		const style = getComputedStyle( track );
		const view =
			track.clientWidth -
			( Number.parseFloat( style.paddingLeft ) || 0 ) -
			( Number.parseFloat( style.paddingRight ) || 0 );
		const shown = Math.max(
			1,
			Math.floor( ( view + gapPx ) / slideStep + 0.05 )
		);
		lastIndex = Math.max( 0, total - shown );
		maxOffset = Math.max( 0, total * slideStep - gapPx - view );
		currentIndex = Math.min( currentIndex, lastIndex );
		visualIndex = currentIndex;
		dots.forEach( ( dot, i ) => {
			dot.hidden = i > lastIndex;
		} );
	}

	/** The track's translation at the current position, in px. */
	function offset() {
		const distance = visualIndex * slideStep;
		return loops ? distance : Math.min( distance, maxOffset );
	}

	/**
	 * True when a visual position sits inside the clone padding, not the
	 * real slide range.
	 *
	 * @param {number} index Visual (padded-list) index.
	 * @return {boolean} Whether index is in a clone zone.
	 */
	function isInCloneZone( index ) {
		return index < cloneCount || index >= cloneCount + total;
	}

	/**
	 * If the current visual position landed in a clone, snap (no transition)
	 * back to the equivalent real position so the loop reads as continuous.
	 */
	function resetIfInCloneZone() {
		if ( ! loops || ! isInCloneZone( visualIndex ) ) {
			return;
		}
		visualIndex = cloneCount + wrapIndex( visualIndex - cloneCount );
		list.classList.add( 'no-transition' );
		list.style.setProperty( '--sgs-slider-offset', `${ -offset() }px` );
		void list.offsetWidth; // force reflow before re-enabling the transition
		list.classList.remove( 'no-transition' );
	}

	/**
	 * Paint the track at the current visualIndex.
	 *
	 * @param {boolean} animate Whether to transition (false = instant snap).
	 */
	function render( animate ) {
		const useTransition = animate && ! prefersReducedMotion;
		list.classList.toggle( 'no-transition', ! useTransition );
		list.style.setProperty( '--sgs-slider-offset', `${ -offset() }px` );
		updateDots();
		if ( ! useTransition ) {
			resetIfInCloneZone();
		}
	}

	list.addEventListener( 'transitionend', ( e ) => {
		if ( e.target === list && e.propertyName === 'transform' ) {
			resetIfInCloneZone();
		}
	} );

	/**
	 * Move to a target real slide index, picking whichever equivalent
	 * padded-list position is nearest the current one (shortest visual hop).
	 * A row that does not loop returns to the first slide past its end and
	 * stays on it before the start.
	 *
	 * @param {number} targetIndex Target slide index (may be out of range).
	 */
	function goToSlide( targetIndex ) {
		if ( loops ) {
			currentIndex = wrapIndex( targetIndex );
		} else {
			currentIndex =
				targetIndex > lastIndex ? 0 : Math.max( 0, targetIndex );
		}

		if ( cloneCount > 0 ) {
			const base = cloneCount + currentIndex;
			let best = base;
			let bestDist = Math.abs( base - visualIndex );
			[ base - total, base + total ].forEach( ( candidate ) => {
				const dist = Math.abs( candidate - visualIndex );
				if ( dist < bestDist ) {
					bestDist = dist;
					best = candidate;
				}
			} );
			visualIndex = best;
		} else {
			visualIndex = currentIndex;
		}

		if ( fadeUp ) {
			renderFadeUp();
			return;
		}
		render( true );
	}

	/**
	 * Fade-up change: snap the track to the new position with no slide, then fade the cards now in view in from the
	 * side. Under reduced motion the cards simply swap.
	 */
	function renderFadeUp() {
		render( false );
		if ( prefersReducedMotion || changeDuration <= 0 ) {
			return;
		}
		const trackBox = track.getBoundingClientRect();
		list.querySelectorAll( '.sgs-testimonial-slider__slide' ).forEach(
			( card ) => {
				const box = card.getBoundingClientRect();
				if (
					box.right - trackBox.left > 1 &&
					trackBox.right - box.left > 1
				) {
					card.animate(
						[
							{
								opacity: 0,
								translate: `${ changeDistance }px 0`,
							},
							{ opacity: 1, translate: '0 0' },
						],
						{ duration: changeDuration, easing: changeEasing }
					);
				}
			}
		);
	}

	/**
	 * Update active dot and aria-current based on current index.
	 */
	function updateDots() {
		dots.forEach( ( dot, i ) => {
			const isActive = i === currentIndex;
			dot.classList.toggle(
				'sgs-testimonial-slider__dot--active',
				isActive
			);
			dot.setAttribute( 'aria-current', isActive ? 'true' : 'false' );
		} );
	}

	/* Arrow navigation — wraps at both ends */
	if ( prevBtn ) {
		prevBtn.addEventListener( 'click', () => {
			goToSlide( currentIndex - 1 );
			restartCountdown();
		} );
	}

	if ( nextBtn ) {
		nextBtn.addEventListener( 'click', () => {
			goToSlide( currentIndex + 1 );
			restartCountdown();
		} );
	}

	/* Dot navigation */
	dots.forEach( ( dot, i ) => {
		dot.addEventListener( 'click', () => {
			goToSlide( i );
			restartCountdown();
		} );
	} );

	/*
	 * Keyboard navigation for the dot group (ARIA tab pattern).
	 * Left/Right arrow keys move between dots and navigate slides.
	 */
	dots.forEach( ( dot, i ) => {
		dot.addEventListener( 'keydown', ( e ) => {
			if ( e.key === 'ArrowLeft' || e.key === 'ArrowRight' ) {
				e.preventDefault();
				const positions = lastIndex + 1;
				const next =
					( i + ( e.key === 'ArrowRight' ? 1 : -1 ) + positions ) %
					positions;
				dots[ next ].focus();
				goToSlide( next );
				restartCountdown();
			}
		} );
	} );

	/* Keyboard focus on a link in a slide outside the track brings that slide on show: the track clips it, ring and
	 * all, and nothing scrolls a translated list. A click leaves the track where the visitor pointed. */
	list.addEventListener( 'focusin', ( e ) => {
		const index = originalSlides.findIndex( ( slide ) =>
			slide.contains( e.target )
		);
		if ( index < 0 || ! e.target.matches( ':focus-visible' ) ) {
			return;
		}
		const shown = slideStep
			? Math.max( 1, Math.round( layoutBox( track ).width / slideStep ) )
			: 1;
		const position = cloneCount + index;
		if ( position >= visualIndex && position < visualIndex + shown ) {
			return;
		}
		currentIndex = Math.min( index, lastIndex );
		visualIndex = loops ? position : currentIndex;
		if ( fadeUp ) {
			renderFadeUp();
			return;
		}
		render( true );
	} );

	/* Touch/pointer swipe — native scroll does not provide this. */
	let isDragging = false;
	let dragStartX = 0;
	let dragDelta = 0;

	/*
	 * Drag momentum (Spec 38 FR-38-13) — see the file docblock for why this
	 * lives here rather than in the shared fx-draggable.js runtime, and why
	 * the marker is block-private `data-sgs-slider-momentum` rather than a
	 * `data-sgs-fx*` name. Nothing below fires for an instance that left the
	 * inspector toggle off, so a page with no opted-in slider never even
	 * attempts the dynamic import (fail-open + zero-byte-when-unused,
	 * Spec 38 §4.4).
	 */
	const wantsDragMomentum = 'true' === track.dataset.sgsSliderMomentum;
	// A plain tracked object, not a DOM property — InertiaPlugin.track() can
	// observe any numeric property on any object; there is nothing here that
	// needs to be an actual CSS value or element attribute.
	const velocityTracker = { x: 0 };
	let inertiaPlugin = null;

	if ( wantsDragMomentum && ! isEditorSurface() ) {
		Promise.all( [
			// `webpackIgnore` is load-bearing, not decorative — see the file
			// docblock note below on why. With `externalsType: 'module'` +
			// real ESM output, webpack's ExternalModule always builds an
			// externalised module with `buildMeta.async = false`
			// (webpack/lib/ExternalModule.js `build()`, case 'module',
			// `javascriptModule` branch), REGARDLESS of whether the request
			// came from a static `import` or this dynamic `import()`. That
			// collapses this call into a static top-level import at compile
			// time (wrapped in a `Promise.resolve().then()` that fakes async
			// shape but resolves before any code runs) — the resolution
			// already happened at module-link time, so this `.catch()` below
			// can never fire on a missing module. Confirmed against the
			// installed webpack 5.105.2; there is no `externals` config
			// (dependencyType, per-item type override, or otherwise) that
			// changes this, because the decision is keyed on
			// `buildInfo.javascriptModule`, not on the referencing
			// dependency's category (both static and dynamic imports report
			// category 'esm' — indistinguishable to the externals callback).
			// `webpackIgnore: true` is the one documented escape hatch: it
			// tells webpack to leave this exact `import()` expression
			// completely untouched, so the specifier survives verbatim to
			// the browser, which resolves it natively (and asynchronously,
			// catchably) via the import map WordPress prints for registered
			// script modules. The specifier here MUST already be the
			// external module ID (`@sgs/gsap-inertia`), not the bare `gsap/*`
			// path — with webpackIgnore, webpack's externals rewrite never
			// runs, so there is no translation step.
			import( /* webpackIgnore: true */ '@sgs/gsap-inertia' ),
			import( /* webpackIgnore: true */ '@sgs/motion-provider' ),
		] )
			.then( ( [ { InertiaPlugin }, { tierG } ] ) => {
				// tierG() is idempotent (provider.js tracks registration in a
				// Set) — safe to call here even if fx-draggable.js has already
				// registered the same plugin elsewhere on the page, in either
				// order.
				tierG( InertiaPlugin );
				InertiaPlugin.track( velocityTracker, 'x' );
				inertiaPlugin = InertiaPlugin;
			} )
			.catch( () => {
				// Momentum is an ENHANCEMENT: the pointer-drag above already
				// works without it, so a failed module load must degrade
				// silently rather than reject unhandled (the editor throws an
				// uncaught `Failed to resolve module specifier
				// "@sgs/gsap-inertia"` if the chain has no catch).
			} );
	}

	function endDrag() {
		if ( ! isDragging ) {
			return;
		}
		isDragging = false;
		track.classList.remove( 'is-dragging' );
		// No .no-transition removal needed here — the subsequent render( true )
		// call below (via goToSlide or directly) always sets the class to match
		// its own `animate` argument, overriding whatever drag left behind.

		let threshold = slideStep / 4;

		/*
		 * REDUCED MOTION (§10) — checked LIVE here, not cached, per the
		 * house contract (provider.js): momentum is autonomous-feeling
		 * follow-through, so §10 classifies it as the part that switches
		 * off under reduced motion. The drag itself (this whole function)
		 * is unaffected either way — dragging is user-driven input, never
		 * gated. Only the flick-sensitivity upgrade below is skipped, which
		 * is exactly the fixed slideStep/4 threshold, honoured for a
		 * reduced-motion visitor.
		 */
		const reducedMotion = window.matchMedia(
			'(prefers-reduced-motion: reduce)'
		).matches;

		if ( inertiaPlugin && ! reducedMotion ) {
			const velocity = Math.abs(
				inertiaPlugin.getVelocity( velocityTracker, 'x' )
			);
			// A deliberate flick registers even over a short drag distance —
			// real momentum feel, not just "did they drag far enough".
			if ( velocity > 800 ) {
				threshold = Math.min( threshold, slideStep / 10 );
			}
		}

		if ( dragDelta > threshold ) {
			goToSlide( currentIndex - 1 );
		} else if ( dragDelta < -threshold ) {
			// A swipe past the end of a row that does not loop rests there.
			goToSlide(
				loops
					? currentIndex + 1
					: Math.min( currentIndex + 1, lastIndex )
			);
		} else {
			render( true );
		}
		dragDelta = 0;
		restartCountdown();
	}

	if ( total > 1 ) {
		track.addEventListener( 'pointerdown', ( e ) => {
			// A row that does not loop and shows every slide has nowhere to travel.
			if ( ! loops && lastIndex === 0 ) {
				return;
			}
			isDragging = true;
			dragStartX = e.clientX;
			dragDelta = 0;
			list.classList.add( 'no-transition' );
			track.classList.add( 'is-dragging' );
			track.setPointerCapture?.( e.pointerId );
		} );

		track.addEventListener( 'pointermove', ( e ) => {
			if ( ! isDragging ) {
				return;
			}
			dragDelta = e.clientX - dragStartX;
			list.style.setProperty(
				'--sgs-slider-offset',
				`${ dragDelta - offset() }px`
			);
			// Feeds InertiaPlugin.track() above — a no-op object write when
			// the draggable opt-in is off (inertiaPlugin stays null, nothing
			// ever reads this value).
			velocityTracker.x = dragDelta;
		} );

		track.addEventListener( 'pointerup', endDrag );
		track.addEventListener( 'pointercancel', endDrag );
		track.addEventListener( 'pointerleave', endDrag );
	}

	/* Recompute on resize (debounced) — flex-basis is % of viewport width */
	let resizeTimer;
	globalThis.addEventListener( 'resize', () => {
		clearTimeout( resizeTimer );
		resizeTimer = setTimeout( () => {
			measure();
			render( false );
		}, 150 );
	} );

	/*
	 * Autoplay — loops infinitely; restarts from the current slide after a pause. It runs only while some of the
	 * slider is on screen: an advance nobody can see still costs the page work in the middle of a scroll.
	 */
	let onScreen = true;
	function startAutoplay() {
		if ( ! autoplayOn || ! onScreen || pauser.isPaused() ) {
			return;
		}
		stopAutoplay();
		autoplayTimer = setInterval( () => {
			goToSlide( currentIndex + 1 );
		}, speed );
	}

	function stopAutoplay() {
		if ( autoplayTimer ) {
			clearInterval( autoplayTimer );
			autoplayTimer = null;
		}
	}

	/**
	 * A manual switch (arrow, dot, drag, key) restarts the countdown, so the next automatic advance comes one full
	 * interval after it. It is not a pause: hover and keyboard focus still hold the timer while they last (the
	 * restart then happens when they end), and only the pause button holds it until pressed again.
	 */
	function restartCountdown() {
		startAutoplay();
	}

	/* Initialise */
	measure();
	render( false );
	pauser.setRunning( autoplayOn );
	startAutoplay();

	if ( autoplayOn && 'IntersectionObserver' in globalThis ) {
		new globalThis.IntersectionObserver( ( entries ) => {
			onScreen = entries[ entries.length - 1 ].isIntersecting;
			if ( onScreen ) {
				startAutoplay();
			} else {
				stopAutoplay();
			}
		} ).observe( slider );
	}
} );
