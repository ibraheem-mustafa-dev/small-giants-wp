// In-page functions for the render check's capture (each runs inside the page through page.evaluate, so each is
// self-contained). recordTree: every element's key, own text, picture source, box and computed style (deduplicated
// into a style table), with ::before and ::after. settle: finish every finite animation and transition, park every
// endless one at its start, pause videos. breakpoints: every width a stylesheet's media query switches at.
// probeTargets: one visible element per distinct interactive kind, marked for the forced hover and focus probes.
// stabilise: brings a loaded page to rest before it is read (fonts, stylesheets, pictures, counters, animations, layout).
// noteFinalFigures and instantMotion: context init scripts that note each counter's printed figure and finish each Web
// Animations API animation as it is made.

export function recordTree( [ rootSel, PROPS ] ) {
	const GENERATED = /\bsgs-c-\S+|\bsgs-m-\S+|\bsgs-cl-\S+|\bsgs-[a-z-]*-[0-9a-f]{6,}\b|\bwp-container-\S+|\bwp-elements-\S+|\bis-visible\b|\bsgs-in-view\b|\bsgs-focus-source\b|\bsgs-motion\S*/g;
	const clean = ( c ) => String( c || '' ).replace( GENERATED, '' ).replace( /\s+/g, ' ' ).trim();
	const styles = [];
	const index = new Map();
	// A circle of no radius clips everything away wherever its centre is, and the cursor field publishes that centre from the
	// box's height at the moment its script ran (before or after a web font reflowed the text: 198 px on one load of an
	// unchanged page, 174 px on another, once and never refreshed), so the centre of an empty circle is not recorded.
	const EMPTY_CIRCLE = /^circle\(0(?:px)? at [^)]*\)$/;
	const vec = ( cs, pseudo ) => {
		const v = PROPS.map( ( p ) => {
			const value = cs.getPropertyValue( p );
			return p === 'clip-path' && EMPTY_CIRCLE.test( value ) ? 'circle(0px)' : value;
		} );
		if ( pseudo ) {
			v.push( cs.getPropertyValue( 'content' ), cs.getPropertyValue( 'width' ), cs.getPropertyValue( 'height' ) );
		}
		const s = v.join( '\u0001' );
		if ( ! index.has( s ) ) {
			index.set( s, styles.length );
			styles.push( v );
		}
		return index.get( s );
	};
	const ownText = ( e ) => {
		let t = '';
		for ( const n of e.childNodes ) {
			if ( n.nodeType === 3 ) {
				t += n.nodeValue;
			}
		}
		t = t.replace( /\s+/g, ' ' ).trim();
		if ( ! t && ( e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' ) ) {
			t = 'value=' + e.value + ( e.placeholder ? ' placeholder=' + e.placeholder : '' );
		}
		return t.slice( 0, 200 );
	};
	// The src attribute, not currentSrc: which srcset candidate a lazy `sizes="auto"` picture loads varies between two
	// loads of one page; a changed srcset or sizes shows in the server's HTML and in the box.
	const src = ( e ) => {
		const s = e.getAttribute( 'src' ) || '';
		return s.replace( /^https?:\/\/[^/]+/, '' ).replace( /\?.*$/, '' );
	};
	// An inline icon's shapes, as a short fingerprint of its markup (ids and url(#id) references dropped: they are
	// generated per page), since the elements inside an svg are not recorded one by one.
	const svgSig = ( e ) => {
		const s = e.innerHTML.replace( /\s(id|class)="[^"]*"/g, '' ).replace( /url\(#[^)]*\)/g, 'url()' ).replace( /\s+/g, ' ' );
		let h = 5381;
		for ( let i = 0; i < s.length; i++ ) {
			h = ( ( h * 33 ) ^ s.charCodeAt( i ) ) >>> 0;
		}
		return 'svg:' + s.length + ':' + h.toString( 16 );
	};
	const root = rootSel ? document.querySelector( rootSel ) : document.body;
	const els = root ? [ ...( rootSel ? [ root ] : [] ), ...root.querySelectorAll( '*' ) ] : [];
	// An auto margin's used value, read with getComputedStyle, can be a stale one: Chrome keeps the margin its last layout
	// of the box stored and skips storing it again when a cached layout is reused, so an element with an unchanged box
	// (same position, same size, same parent) reads 0px on one load and 60px on another (proved on a container with
	// `margin-inline: auto` and a max-width: 4 loads in 14 read 0px with identical boxes). The box is what renders, and it
	// is recorded as it is; the margin is made fresh before it is read, by giving each auto margin a different value for
	// one layout and putting the page's own back, with no frame drawn in between.
	const SIDES = [ 'margin-top', 'margin-right', 'margin-bottom', 'margin-left' ];
	const held = [];
	for ( const e of els ) {
		if ( e.computedStyleMap && e.style && ! e.closest( 'svg' ) ) {
			const map = e.computedStyleMap();
			const auto = SIDES.filter( ( p ) => String( map.get( p ) ) === 'auto' );
			if ( auto.length ) {
				held.push( [ e, auto, e.getAttribute( 'style' ) ] );
			}
		}
	}
	if ( held.length ) {
		const x = scrollX;
		const y = scrollY;
		held.forEach( ( [ e, auto ] ) => auto.forEach( ( p ) => e.style.setProperty( p, '0px', 'important' ) ) );
		void document.documentElement.offsetHeight;
		held.forEach( ( [ e, , original ] ) => ( original === null ? e.removeAttribute( 'style' ) : e.setAttribute( 'style', original ) ) );
		void document.documentElement.offsetHeight;
		if ( scrollX !== x || scrollY !== y ) {
			scrollTo( { left: x, top: y, behavior: 'instant' } );
		}
	}
	const out = [];
	for ( const e of els ) {
		const tag = e.tagName.toLowerCase();
		if ( [ 'script', 'style', 'noscript', 'link', 'meta', 'template' ].includes( tag ) ) {
			continue;
		}
		if ( ( e.closest( 'svg' ) && tag !== 'svg' ) || e.closest( '#wpadminbar' ) ) {
			continue;
		}
		const cls = clean( typeof e.className === 'string' ? e.className : e.getAttribute( 'class' ) || '' );
		const key = tag + ( cls ? '.' + cls.split( ' ' ).join( '.' ) : '' );
		const cs = getComputedStyle( e );
		if ( cs.display === 'none' ) {
			out.push( [ key, 0, 0, 0, 0, -1, -1, -1, '', '' ] );
			continue;
		}
		const r = e.getBoundingClientRect();
		const b = getComputedStyle( e, '::before' );
		const a = getComputedStyle( e, '::after' );
		const has = ( p ) => p.content && p.content !== 'none' && p.content !== 'normal';
		const round = ( n ) => Math.round( n * 10 ) / 10;
		out.push( [
			key, round( r.x + scrollX ), round( r.y + scrollY ), round( r.width ), round( r.height ),
			vec( cs ), has( b ) ? vec( b, true ) : -1, has( a ) ? vec( a, true ) : -1,
			ownText( e ), tag === 'svg' ? svgSig( e ) : tag === 'img' || tag === 'source' || tag === 'video' ? src( e ) : '',
		] );
	}
	return { els: out, styles, scrollHeight: document.documentElement.scrollHeight, scrollWidth: document.documentElement.scrollWidth };
}

export async function settle( passes = 3 ) {
	for ( let pass = 0; pass < passes; pass++ ) {
		for ( const anim of document.getAnimations() ) {
			try {
				const timing = anim.effect && anim.effect.getComputedTiming ? anim.effect.getComputedTiming() : null;
				if ( timing && timing.iterations === Infinity ) {
					anim.pause();
					anim.currentTime = 0;
				} else {
					anim.finish();
				}
			} catch ( e ) {
				// An animation with no finite end that is not marked endless: leave it.
			}
		}
		document.querySelectorAll( 'video' ).forEach( ( v ) => {
			v.pause();
			v.currentTime = 0;
		} );
		await new Promise( ( r ) => requestAnimationFrame( () => requestAnimationFrame( r ) ) );
	}
}

// Counters the page prints at their final figure, noted before any script can restart them from zero: the counter
// block counts up from 0 over its own duration once scrolled into view, so a read taken mid-count shows a number that
// depends on timing alone. Installed by capture.mjs as a context init script (self-contained: it runs in the page).
export function noteFinalFigures() {
	const NUMBER = '.sgs-counter__number';
	const known = ( window.__rcFinal = new Map() );
	const note = ( root ) => {
		const list = root.nodeType === 1 ? [ ...( root.matches( NUMBER ) ? [ root ] : [] ), ...root.querySelectorAll( NUMBER ) ] : [];
		for ( const e of list ) {
			if ( ! known.has( e ) ) {
				known.set( e, e.textContent.replace( /\s+/g, ' ' ).trim() );
			}
		}
	};
	new MutationObserver( ( muts ) => muts.forEach( ( m ) => m.addedNodes.forEach( note ) ) ).observe( document, { childList: true, subtree: true } );
	document.addEventListener( 'DOMContentLoaded', () => note( document.documentElement ) );
}

// Every animation the page starts through the Web Animations API is brought to its end the moment it is made (an endless one
// is parked at its start): the screenshot's own window resize makes the page replay an entrance (a drawer's logo draws itself
// again, from nothing), and a screenshot taken a frame into the replay shows a blank logo on one load and the finished one on
// the next. An animation made after the page was brought to rest therefore never shows its start. Installed by capture.mjs as
// a context init script (self-contained: it runs in the page); the element's own code still sees `finished` resolve.
export function instantMotion() {
	const original = Element.prototype.animate;
	Element.prototype.animate = function ( ...args ) {
		const animation = original.apply( this, args );
		try {
			const timing = animation.effect && animation.effect.getComputedTiming ? animation.effect.getComputedTiming() : null;
			if ( timing && timing.iterations === Infinity ) {
				animation.pause();
				animation.currentTime = 0;
			} else {
				animation.finish();
			}
		} catch ( e ) {
			// An animation that cannot be finished is left to run.
		}
		return animation;
	};
}

// Brings a loaded page to the one state every load reaches: fonts ready, every stylesheet loaded, every picture the page
// has started loading decoded, every counter at the figure its markup printed, then (after animations are finished by
// settle) the page's text and element boxes unchanged for three readings 100 ms apart. Bounded, so a page that never
// rests is still read; returns what it waited for, so a capture can say it did not rest.
export async function stabilise( budgetMs ) {
	const t0 = performance.now();
	const left = () => Math.max( 0, budgetMs - ( performance.now() - t0 ) );
	const within = ( p ) => Promise.race( [ p, new Promise( ( r ) => setTimeout( r, left() ) ) ] );
	await within( document.fonts.ready );
	await within( Promise.all( [ ...document.querySelectorAll( 'link[rel~="stylesheet"]' ) ].map( ( l ) => ( l.sheet ? Promise.resolve() : new Promise( ( r ) => {
		l.addEventListener( 'load', r, { once: true } );
		l.addEventListener( 'error', r, { once: true } );
	} ) ) ) ) );
	// Every picture is loaded and decoded before the page is read: a lazy one the scroll-through has not made the browser
	// fetch yet is made eager (a picture already loaded is unaffected), and the wait is on completion, not on a fixed
	// time, since a busy machine takes far longer to fetch a picture than an idle one and the screenshot is otherwise
	// taken with some pictures blank.
	document.querySelectorAll( 'img[loading="lazy"]' ).forEach( ( i ) => {
		if ( ! i.complete ) {
			i.loading = 'eager';
		}
	} );
	await new Promise( ( r ) => requestAnimationFrame( () => requestAnimationFrame( r ) ) );
	await within( Promise.all( [ ...document.images ].filter( ( i ) => i.currentSrc || i.complete ).map( ( i ) => ( i.complete ? Promise.resolve() : new Promise( ( r ) => {
		i.addEventListener( 'load', r, { once: true } );
		i.addEventListener( 'error', r, { once: true } );
	} ) ).then( () => i.decode().catch( () => {} ) ) ) ) );
	const counting = () => [ ...( window.__rcFinal || [] ) ].filter( ( [ e, text ] ) => e.isConnected && e.textContent.replace( /\s+/g, ' ' ).trim() !== text );
	while ( counting().length && left() > 0 ) {
		await new Promise( ( r ) => setTimeout( r, 100 ) );
	}
	const frames = () => new Promise( ( r ) => requestAnimationFrame( () => requestAnimationFrame( r ) ) );
	const signature = () => {
		let h = 5381;
		const mix = ( n ) => {
			h = ( ( h * 33 ) ^ n ) >>> 0;
		};
		for ( const e of document.body.querySelectorAll( '*' ) ) {
			const r = e.getBoundingClientRect();
			mix( Math.round( r.x * 10 ) );
			mix( Math.round( r.y * 10 ) );
			mix( Math.round( r.width * 10 ) );
			mix( Math.round( r.height * 10 ) );
		}
		const t = document.body.innerText;
		for ( let i = 0; i < t.length; i++ ) {
			mix( t.charCodeAt( i ) );
		}
		return h + ':' + document.documentElement.scrollHeight + ':' + document.documentElement.scrollWidth;
	};
	// Finishes every finite animation and parks every endless one at its start; returns how many finite animations it
	// finished. The page starts animations of its own after load (an entrance armed when its logo first shows), so this runs
	// on every turn of the loop below, not once.
	const finish = () => {
		let acted = 0;
		for ( const anim of document.getAnimations() ) {
			try {
				const timing = anim.effect && anim.effect.getComputedTiming ? anim.effect.getComputedTiming() : null;
				if ( timing && timing.iterations === Infinity ) {
					anim.pause();
					anim.currentTime = 0;
				} else if ( anim.playState !== 'finished' ) {
					anim.finish();
					acted++;
				}
			} catch ( e ) {
				// An animation with no finite end that is not marked endless: leave it.
			}
		}
		return acted;
	};
	// An inline logo the svg-parts script has booted but not yet armed is held hidden (sgs_svg_parts_hide_css) until its
	// entrance starts, which waits for the page to report it visible: one that is drawn inside the viewport is waited for.
	const unarmed = () => [ ...document.querySelectorAll( '[data-sgs-svg-parts-booted]:not([data-sgs-svg-armed])' ) ].filter( ( e ) => {
		const r = e.getBoundingClientRect();
		return e.getClientRects().length && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
	} ).length;
	let last = null;
	let same = 0;
	let rested = false;
	while ( left() > 0 ) {
		await frames();
		const acted = finish();
		const now = signature();
		same = now === last && ! acted && ! unarmed() ? same + 1 : 0;
		last = now;
		if ( same >= 3 ) {
			rested = true;
			break;
		}
		await new Promise( ( r ) => setTimeout( r, 100 ) );
	}
	return { rested, counting: counting().length, unarmed: unarmed(), ms: Math.round( performance.now() - t0 ) };
}

// Scrolls the whole page once so every scroll entrance and lazy picture is started, then brings into view, one by one, any
// scroll entrance the sweep did not reveal (`data-sgs-in` unset): an h2 stayed at its hidden start (opacity 0, 22 px down) on
// one of two loads of an unchanged page, 4 of 259 captures on one client mirror, with its cause not proven (a page that loaded its reveal
// script late is not it: the load event waits for it), so the leftover entrances are revealed whichever way the sweep missed
// them. Each step waits for two drawn frames, not for a timer, since the page's observers report at a frame.
export async function scrollThrough() {
	const frames = () => new Promise( ( r ) => requestAnimationFrame( () => requestAnimationFrame( r ) ) );
	const SCROLL = '[data-sgs-me~="scroll"]';
	for ( let y = 0; y < document.documentElement.scrollHeight; y += 400 ) {
		scrollTo( { top: y, behavior: 'instant' } );
		await frames();
		await new Promise( ( r ) => setTimeout( r, 30 ) );
	}
	scrollTo( { top: document.documentElement.scrollHeight, behavior: 'instant' } );
	await frames();
	// Whatever the sweep did not reveal (an observer that was not yet watching it) is brought into view by itself. Only the window
	// scrolls, never scrollIntoView, which also scrolls a carousel's own list sideways to the card (the timeline's list ended
	// at scrollLeft 960 and the two copies' screenshots differed there by a strip).
	for ( const e of document.querySelectorAll( SCROLL + ':not([data-sgs-in])' ) ) {
		if ( e.getClientRects().length ) {
			const r = e.getBoundingClientRect();
			scrollTo( { top: r.top + scrollY + r.height / 2 - innerHeight / 2, behavior: 'instant' } );
			await frames();
		}
	}
	scrollTo( { top: 0, behavior: 'instant' } );
	await frames();
	await document.fonts.ready;
}

export function breakpoints() {
	const found = new Set();
	const toPx = ( n, unit ) => ( unit === 'px' ? n : n * 16 );
	const read = ( text ) => {
		const re = /(min|max)-width\s*:\s*([\d.]+)(px|em|rem)|width\s*(>=|>|<=|<)\s*([\d.]+)(px|em|rem)/g;
		let m;
		while ( ( m = re.exec( text ) ) ) {
			if ( m[ 1 ] ) {
				const px = toPx( parseFloat( m[ 2 ] ), m[ 3 ] );
				// The first width of the band above the switch: min-width N starts at N, max-width N ends at N.
				found.add( m[ 1 ] === 'min' ? Math.ceil( px ) : Math.floor( px ) + 1 );
			} else {
				const px = toPx( parseFloat( m[ 5 ] ), m[ 6 ] );
				found.add( m[ 4 ] === '>=' || m[ 4 ] === '<' ? Math.ceil( px ) : Math.floor( px ) + 1 );
			}
		}
	};
	const walk = ( rules ) => {
		for ( const rule of rules ) {
			if ( rule.media ) {
				read( rule.media.mediaText );
			}
			if ( rule.cssRules ) {
				walk( rule.cssRules );
			}
		}
	};
	for ( const sheet of document.styleSheets ) {
		try {
			read( sheet.media ? sheet.media.mediaText : '' );
			walk( sheet.cssRules );
		} catch ( e ) {
			// A cross-origin stylesheet's rules cannot be read.
		}
	}
	return [ ...found ].sort( ( x, y ) => x - y );
}

export function probeTargets( cap ) {
	const GENERATED = /\bsgs-c-\S+|\bsgs-m-\S+|\bsgs-cl-\S+|\bsgs-[a-z-]*-[0-9a-f]{6,}\b|\bwp-container-\S+|\bwp-elements-\S+|\bis-visible\b|\bsgs-in-view\b|\bsgs-focus-source\b|\bsgs-motion\S*/g;
	const sel = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [tabindex="0"]';
	document.querySelectorAll( '[data-rc-probe]' ).forEach( ( e ) => e.removeAttribute( 'data-rc-probe' ) );
	const seen = new Set();
	const keys = [];
	for ( const e of document.querySelectorAll( sel ) ) {
		if ( e.closest( '#wpadminbar' ) ) {
			continue;
		}
		const r = e.getBoundingClientRect();
		const cs = getComputedStyle( e );
		if ( r.width <= 0 || r.height <= 0 || cs.visibility === 'hidden' ) {
			continue;
		}
		const cls = String( typeof e.className === 'string' ? e.className : '' ).replace( GENERATED, '' ).replace( /\s+/g, ' ' ).trim();
		const key = e.tagName.toLowerCase() + ( cls ? '.' + cls.split( ' ' ).join( '.' ) : '' ) + ( e.type ? '[' + e.type + ']' : '' );
		if ( seen.has( key ) ) {
			continue;
		}
		seen.add( key );
		e.setAttribute( 'data-rc-probe', String( keys.length ) );
		keys.push( key );
		if ( keys.length >= cap ) {
			break;
		}
	}
	return keys;
}
