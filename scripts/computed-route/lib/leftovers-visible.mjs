// Whether a computed value that differs from the draft's is a difference a visitor can see (Spec 48 FR-48-122). The draft's value is put
// on the built element in the browser only, at each read width, and the page is compared pixel for pixel with itself: a display that lays
// out the same boxes, a stroke width on a shape with no stroke or a colour on a box with no text paints nothing different. A transition
// paints nothing at rest, so it is judged by the page's own rules: seen only where some state rule of the element declares a property.
// The answer is 'invisible' only where every width that draws the element was compared; an element drawn at none is 'unjudged'.
export const VISIBLE_WIDTHS = [ 1440, 768, 375 ];

// Properties a screenshot cannot show and no rule of the page decides: they stay visible.
const INTERACTION = /^(cursor|pointer-events|touch-action|user-select|caret-color|scroll-|overscroll-|animation|will-change)/;
const TIMING = /^transition(-|$)/;
const STILL = '*, *::before, *::after { animation-play-state: paused !important; transition: none !important; caret-color: transparent !important; }';
const MARK = 'data-sgs-visible';

// Whether a state of the element can change anything its transition eases: a rule of the page whose selector names a state (a pseudo
// class, an ARIA or open attribute, an `is-` or `--active` class), matches the element with the state left out, and declares a property
// the transition covers. A sheet that cannot be read counts as one that does.
const stateChanges = ( { q } ) => {
	const el = document.querySelector( q );
	const listed = getComputedStyle( el ).transitionProperty.split( ',' ).map( ( p ) => p.trim() );
	const covers = ( p ) => ! p.startsWith( 'transition' ) && ( listed.includes( 'all' ) || listed.some( ( l ) => p === l || p.startsWith( `${ l }-` ) ) );
	const STATE = /:(hover|focus-visible|focus-within|focus|active|checked|target)\b|\[(aria-[a-z]+|open|data-state)[^\]]*\]|\.is-[\w-]+|\.[\w-]+--(active|open|selected|current|pressed|expanded)/g;
	const walk = ( rules ) => [ ...rules ].some( ( r ) => {
		if ( r.selectorText && r.selectorText.match( STATE ) ) {
			const hit = r.selectorText.split( /,(?![^(]*\))/ ).filter( ( s ) => s.match( STATE ) ).some( ( s ) => {
				const bare = s.replace( STATE, '' ).replace( /::?(before|after)\b/g, '' ).replace( /:(not|is|where|has)\(\s*\)/g, '' ).replace( /(^|[\s>+~])(?=\s*($|[>+~]))/g, '$1*' ).trim();
				try {
					return el.matches( bare || '*' );
				} catch {
					return true;
				}
			} );
			if ( hit && [ ...r.style ].some( covers ) ) {
				return true;
			}
		}
		return r.cssRules ? walk( r.cssRules ) : false;
	} );
	return [ ...document.styleSheets ].some( ( sheet ) => {
		try {
			return walk( sheet.cssRules );
		} catch {
			return true;
		}
	} );
};

const drawn = ( { q } ) => {
	const el = document.querySelector( q );
	if ( ! el ) {
		return false;
	}
	const r = el.getBoundingClientRect();
	const s = getComputedStyle( el );
	return 'hidden' !== s.visibility && ( r.width > 0 || r.height > 0 || 'contents' === s.display );
};

// False for a value the browser does not take (a token name), which would paint nothing and prove nothing.
const put = ( { q, pseudo, property, value, mark } ) => {
	if ( ! CSS.supports( property, value ) ) {
		return false;
	}
	document.querySelector( q ).setAttribute( mark, '' );
	const style = document.createElement( 'style' );
	style.setAttribute( mark, '' );
	style.textContent = `[${ mark }][${ mark }]${ pseudo || '' } { ${ property }: ${ value } !important; }`;
	document.head.append( style );
	return true;
};

const take = ( mark ) => {
	document.querySelectorAll( `style[${ mark }]` ).forEach( ( s ) => s.remove() );
	document.querySelectorAll( `[${ mark }]` ).forEach( ( e ) => e.removeAttribute( mark ) );
};

// The page's own scripts stop moving it (an auto-playing slider, a ticker, a video), so two pictures differ only by what is put on it.
// The page stays stopped: it is read, never used after.
const freeze = () => {
	const last = window.setTimeout( () => {} );
	for ( let id = 0; id <= last; id++ ) {
		window.clearTimeout( id );
		window.clearInterval( id );
	}
	window.setTimeout = window.setInterval = window.requestAnimationFrame = () => 0;
	document.querySelectorAll( 'video' ).forEach( ( v ) => v.pause() );
};

// Every element's box, and the region the element and what is inside it are painted in (with room for a shadow or an outline).
const boxes = ( { q } ) => {
	const at = ( e ) => e.getBoundingClientRect();
	const all = [ ...document.querySelectorAll( 'body *' ) ].map( ( e ) => {
		const r = at( e );
		return `${ r.x },${ r.y },${ r.width },${ r.height }`;
	} ).join( ';' );
	const el = document.querySelector( q );
	const own = [ el, ...el.querySelectorAll( '*' ) ].map( at ).filter( ( r ) => r.width || r.height );
	const room = 60;
	const x = Math.max( 0, Math.floor( Math.min( ...own.map( ( r ) => r.left ) ) + window.scrollX - room ) );
	const y = Math.max( 0, Math.floor( Math.min( ...own.map( ( r ) => r.top ) ) + window.scrollY - room ) );
	const width = Math.ceil( Math.min( document.documentElement.scrollWidth, Math.max( ...own.map( ( r ) => r.right ) ) + window.scrollX + room ) - x );
	const height = Math.ceil( Math.min( document.documentElement.scrollHeight, Math.max( ...own.map( ( r ) => r.bottom ) ) + window.scrollY + room ) - y );
	return { all, clip: width > 0 && height > 0 ? { x, y, width, height } : null };
};

const shot = ( page, clip ) => page.screenshot( { fullPage: true, ...( clip ? { clip } : {} ), animations: 'disabled', caret: 'hide', timeout: 15000 } );

// A picture the page paints twice running (what a resize set off has landed), or null where it never does.
const steady = async ( page, clip = null ) => {
	let last = await shot( page, clip );
	for ( let i = 0; i < 4; i++ ) {
		const next = await shot( page, clip );
		if ( next.equals( last ) ) {
			return next;
		}
		last = next;
	}
	return null;
};

// page: a Playwright page on the built surface. row: { property, part }; q: the selector that found the element; textAt( width ): the
// draft's value at a width as CSS text, or null where the draft has none there. Leaves the page as it found it (the 1440 viewport).
export async function visibility( page, { q, pseudo = null, property, textAt, widths = VISIBLE_WIDTHS } ) {
	if ( INTERACTION.test( property ) ) {
		return 'visible';
	}
	if ( TIMING.test( property ) ) {
		return ( await page.evaluate( stateChanges, { q } ) ) ? 'visible' : 'invisible';
	}
	const size = page.viewportSize();
	await page.evaluate( freeze );
	const still = await page.addStyleTag( { content: STILL } );
	let compared = 0;
	try {
		for ( const width of widths ) {
			const value = textAt( width );
			if ( null === value ) {
				continue;
			}
			await page.setViewportSize( { width, height: size?.height ?? 900 } );
			if ( ! ( await page.evaluate( drawn, { q } ) ) ) {
				continue;
			}
			const ask = { q, pseudo, property, value, mark: MARK };
			const { all, clip } = await page.evaluate( boxes, { q } );
			if ( ! ( await page.evaluate( put, ask ) ) ) {
				return 'unjudged';
			}
			// Where no box moved, only the element's own region can paint differently; else the whole page is compared.
			const region = ( await page.evaluate( boxes, { q } ) ).all === all ? clip : null;
			await page.evaluate( take, MARK );
			const before = await steady( page, region );
			// A page that never paints the same twice cannot be compared.
			if ( ! before ) {
				return 'unjudged';
			}
			await page.evaluate( put, ask );
			const after = await steady( page, region );
			await page.evaluate( take, MARK );
			if ( ! after || ! before.equals( after ) ) {
				return 'visible';
			}
			compared++;
		}
	} finally {
		await still.evaluate( ( el ) => el.remove() );
		size && await page.setViewportSize( size );
	}
	return compared ? 'invisible' : 'unjudged';
}
