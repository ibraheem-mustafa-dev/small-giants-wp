/**
 * Shrink a button's words to fit (sgs/button "Shrink to fit, smallest size"), for the front end and the editor preview.
 *
 * The button carries `data-sgs-text-fit="<smallest size>"` and keeps its words on one line (style.css). Where a label's
 * words are wider than the label at its chosen size, the label is marked and given `--sgs-btn-fit-size`, the largest size
 * at which they fit, never below the smallest one; past that the label's own ellipsis cuts them. Nothing else about the
 * button (padding, icon, circle) changes. The size is measured from the rendered words, so it holds for any wording, font,
 * unit, breakpoint and zoom.
 *
 * One ResizeObserver serves every button: it watches each button and its parent, so words shrink as room is lost and grow
 * back as it returns, and a button inside a closed drawer (width 0) is fitted when the drawer opens. A refit also follows
 * the fonts loading, a change of the words, and hover or focus (the weight may change).
 *
 * @package
 */

export const FIT_ATTR = 'data-sgs-text-fit';
export const FIT_PROP = '--sgs-btn-fit-size';
export const FITTED_ATTR = 'data-sgs-fitted';

/** The size step a fitted label lands on, and the sub-pixel overhang that still counts as fitting. */
const STEP = 0.25;
const SLACK = 0.5;
const PASSES = 5;

/** One watcher per window (the editor canvas is its own window). */
const watchers = new WeakMap();

function unfit( label ) {
	label.removeAttribute( FITTED_ATTR );
	label.style.removeProperty( FIT_PROP );
}

function setSize( label, size ) {
	label.style.setProperty( FIT_PROP, size );
	label.setAttribute( FITTED_ATTR, '' );
}

/** The label's own width and the width its words take, both from the same layout, so a scaled button reads alike. */
function measure( label ) {
	const range = label.ownerDocument.createRange();
	range.selectNodeContents( label );
	return {
		box: label.getBoundingClientRect().width,
		text: range.getBoundingClientRect().width,
	};
}

/**
 * Fit one label: the chosen size where the words fit, else the largest size that does, down to `min`.
 *
 * @param {HTMLElement} label The `.sgs-button__label` element.
 * @param {string}      min   The smallest size, any CSS length.
 */
export function fitLabel( label, min ) {
	unfit( label );
	const view = label.ownerDocument.defaultView;
	const style = view.getComputedStyle( label );
	// A visually hidden label (collapsed to the icon) shows no words to fit.
	if ( 'absolute' === style.position ) {
		return;
	}
	const chosen = parseFloat( style.fontSize );
	let { box, text } = measure( label );
	// No box: not on the page yet (a closed drawer). The observer fits it when it gets one.
	if ( ! ( box >= 1 ) || text <= box + SLACK ) {
		return;
	}
	setSize( label, min );
	const floor = parseFloat( view.getComputedStyle( label ).fontSize );
	if ( ! ( floor < chosen ) ) {
		unfit( label );
		return;
	}
	let size = chosen;
	for ( let pass = 0; pass < PASSES && size > floor; pass++ ) {
		const scaled = Math.floor( ( size * box ) / text / STEP ) * STEP;
		size = Math.max( floor, Math.min( size - STEP, scaled ) );
		setSize( label, `${ size }px` );
		( { box, text } = measure( label ) );
		if ( text <= box + SLACK ) {
			return;
		}
	}
	setSize( label, `${ floor }px` );
}

/**
 * Fit every label of one button.
 *
 * @param {HTMLElement} button An element carrying `data-sgs-text-fit`.
 */
export function fitButton( button ) {
	const min = button.getAttribute( FIT_ATTR );
	button.querySelectorAll( '.sgs-button__label' ).forEach( ( label ) => {
		if ( min ) {
			fitLabel( label, min );
		} else {
			unfit( label );
		}
	} );
}

function createWatcher( view ) {
	const buttons = new Set();
	const watched = new Map(); // observed element -> { width, buttons }
	const queue = new Set();
	let frame = 0;

	const flush = () => {
		frame = 0;
		queue.forEach( ( button ) => buttons.has( button ) && fitButton( button ) );
		queue.clear();
	};
	// Fitting inside the observer's own callback would resize what it watches; the next frame does it instead.
	const schedule = ( button ) => {
		queue.add( button );
		if ( ! frame ) {
			frame = view.requestAnimationFrame( flush );
		}
	};
	const all = () => buttons.forEach( schedule );

	const observer = view.ResizeObserver
		? new view.ResizeObserver( ( entries ) => {
				entries.forEach( ( entry ) => {
					const record = watched.get( entry.target );
					const width = entry.contentRect.width;
					if ( record && Math.abs( width - record.width ) > SLACK / 2 ) {
						record.width = width;
						record.buttons.forEach( schedule );
					}
				} );
		  } )
		: null;

	const observe = ( element, button ) => {
		if ( ! element || ! observer ) {
			return;
		}
		if ( ! watched.has( element ) ) {
			watched.set( element, {
				width: element.getBoundingClientRect().width,
				buttons: new Set(),
			} );
			observer.observe( element );
		}
		watched.get( element ).buttons.add( button );
	};
	const unobserve = ( button ) => {
		watched.forEach( ( record, element ) => {
			record.buttons.delete( button );
			if ( ! record.buttons.size ) {
				observer.unobserve( element );
				watched.delete( element );
			}
		} );
	};

	const fonts = view.document.fonts;
	fonts?.ready?.then( all );
	fonts?.addEventListener?.( 'loadingdone', all );

	return {
		watch( button ) {
			buttons.add( button );
			fitButton( button );
			observe( button, button );
			observe( button.parentElement, button );

			const refit = () => schedule( button );
			const events = [
				'pointerenter',
				'pointerleave',
				'focusin',
				'focusout',
				'transitionend',
			];
			events.forEach( ( name ) => button.addEventListener( name, refit ) );
			const words = view.MutationObserver
				? new view.MutationObserver( refit )
				: null;
			words?.observe( button, {
				childList: true,
				characterData: true,
				subtree: true,
			} );

			return () => {
				buttons.delete( button );
				events.forEach( ( name ) =>
					button.removeEventListener( name, refit )
				);
				words?.disconnect();
				unobserve( button );
				button
					.querySelectorAll( '.sgs-button__label' )
					.forEach( unfit );
			};
		},
	};
}

/**
 * Fit a button now and keep it fitted.
 *
 * @param {HTMLElement} button An element carrying `data-sgs-text-fit`.
 * @return {Function} Stops watching and returns the words to their chosen size.
 */
export function watchTextFit( button ) {
	const view = button.ownerDocument.defaultView;
	if ( ! watchers.has( view ) ) {
		watchers.set( view, createWatcher( view ) );
	}
	return watchers.get( view ).watch( button );
}
