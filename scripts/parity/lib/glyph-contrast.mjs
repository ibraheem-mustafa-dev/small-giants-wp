// The glyph contrast check (GAP-CHECKLIST.md section 46): an icon glyph the live page paints in a colour that does not stand
// out from what is behind it is an open fault, unless the draft draws an icon in that same colour on that same ground (a brand's own colours). An
// icon glyph is an inline svg no larger than ICON_MAX px a side with drawing elements; its painted colours are the computed
// fills and strokes of those elements (a gradient paint is not judged); the colour behind it is the first opaque ground of
// the svg's ancestors (backgrounds with alpha are laid over the ones beneath, the page is white), and a glyph above a
// background image or gradient is not judged. The glyph's best colour must reach MIN_RATIO (WCAG 2.1 1.4.11, non-text
// contrast 3:1) at rest and with the pointer on the link or button that holds it (end state, transitions off).
// readGlyphs runs in the page; glyphContrastRows judges what it read, so the rule is tested without a browser.
import { contrast } from '../../computed-route/lib/intake-palette-usage.mjs';
import { parseColour, toHex } from '../../computed-route/lib/normalise.mjs';
import { settleAfter, ACTION_MS } from './devtools.mjs';

export const MIN_RATIO = 3;
export const ICON_MAX = 64;
// The most glyph hosts hovered in one state: the rest are judged at rest only, and the pair's `capped` counts them.
export const HOVER_CAP = 60;
const MARK = 'data-glyph-contrast';

// In the page: every visible icon glyph, marked with MARK = its index, with { i, path, colours, ground, host } where host is
// the index of its link or button (marked `${MARK}-host`) or null. `iconMax` bounds a glyph's box. `only`: that marked glyph read again, alone, as
// { colours, ground }, or null when it is gone. `drawn`: icons drawn as a picture file or a character (a star) are read too, for the draft's looks.
// `words`: true reads instead the words inside the element marked `${mark}="words"` (collectWords); 'page' every text the page renders outside
// `exclude`, inside the element `only` selects when given (collectText).
export function readGlyphs( [ mark, iconMax, only = null, drawn = false, words = false, exclude = [] ] ) {
	const visible = ( el ) => {
		const r = el.getBoundingClientRect();
		const c = getComputedStyle( el );
		return r.width > 0 && r.height > 0 && 'hidden' !== c.visibility && el.checkVisibility?.( { opacityProperty: true, visibilityProperty: true } ) !== false;
	};
	const parse = ( v ) => {
		// A colour computed in another space (color-mix results) is painted on a canvas and read back.
		if ( /^(color|oklab|oklch|lab|lch)\(/.test( String( v ) ) ) {
			const ctx = Object.assign( document.createElement( 'canvas' ), { width: 1, height: 1 } ).getContext( '2d' );
			ctx.fillStyle = v;
			ctx.fillRect( 0, 0, 1, 1 );
			const d = ctx.getImageData( 0, 0, 1, 1 ).data;
			return { r: d[ 0 ], g: d[ 1 ], b: d[ 2 ], a: d[ 3 ] / 255 };
		}
		const m = /rgba?\(([^)]+)\)/.exec( String( v ) );
		if ( ! m ) {
			return null;
		}
		const p = m[ 1 ].split( /[\s,/]+/ ).filter( Boolean ).map( Number );
		return { r: p[ 0 ], g: p[ 1 ], b: p[ 2 ], a: p[ 3 ] ?? 1 };
	};
	const over = ( top, under ) => ( { r: top.r * top.a + under.r * ( 1 - top.a ), g: top.g * top.a + under.g * ( 1 - top.a ), b: top.b * top.a + under.b * ( 1 - top.a ), a: 1 } );
	const rgb = ( c ) => `rgb(${ Math.round( c.r ) }, ${ Math.round( c.g ) }, ${ Math.round( c.b ) })`;
	const name = ( el ) => {
		const parts = [];
		for ( let e = el; e && e !== document.body && parts.length < 4; e = e.parentElement ) {
			const cls = [ ...e.classList ].filter( ( c ) => /^(sgs-|cr-ref-|wp-block)/.test( c ) ).slice( 0, 2 ).join( '.' );
			const label = e.getAttribute( 'aria-label' );
			parts.unshift( `${ e.localName }${ cls ? '.' + cls : '' }${ label ? `[aria-label="${ label.slice( 0, 30 ) }"]` : '' }` );
		}
		return parts.join( ' > ' );
	};
	// A ground an element draws as its own ::before or ::after filling it (a button's hover fill): its computed style, or null.
	const fillOf = ( e, pseudo ) => {
		const c = getComputedStyle( e, pseudo );
		if ( /^(none|normal)$/.test( c.content ) || 'none' === c.display || 'absolute' !== c.position || 0 === Number( c.opacity ) || /^(circle|ellipse)\(0(px|%)? /.test( c.clipPath ) ) {
			return null;
		}
		const [ , a = 1, d = 1 ] = /^matrix\(([^,]+),[^,]+,[^,]+,([^,]+),/.exec( c.transform ) || [];
		const covers = ( size, scale, whole ) => parseFloat( size ) * Math.abs( Number( scale ) ) >= whole * 0.9;
		// An inline element has no client box: its drawn box is the whole to cover.
		const box = e.clientWidth && e.clientHeight ? null : e.getBoundingClientRect();
		return covers( c.width, a, e.clientWidth || box.width ) && covers( c.height, d, e.clientHeight || box.height ) ? c : null;
	};
	// The colour behind an element: the grounds of its ancestors (`from` and up) and the fills they draw, laid over each other, nearest on top; null
	// above an image or gradient.
	const ground = ( from ) => {
		const layers = [];
		for ( let e = from; e; e = e.parentElement ) {
			for ( const f of [ fillOf( e, '::after' ), fillOf( e, '::before' ) ].filter( Boolean ) ) {
				const paint = parse( f.backgroundColor );
				if ( 'none' !== f.backgroundImage ) {
					return null;
				}
				paint && paint.a > 0 && layers.push( { ...paint, a: paint.a * Number( f.opacity ) } );
			}
			if ( ( layers.at( -1 )?.a ?? 0 ) >= 1 ) {
				break;
			}
			const c = getComputedStyle( e );
			if ( 'none' !== c.backgroundImage ) {
				return null;
			}
			const bg = parse( c.backgroundColor );
			if ( bg && bg.a > 0 ) {
				layers.push( bg );
				if ( bg.a >= 1 ) {
					break;
				}
			}
		}
		return rgb( layers.reverse().reduce( ( under, top ) => over( top, under ), { r: 255, g: 255, b: 255, a: 1 } ) );
	};
	// A picture or film an element lays behind its words (an absolute child covering them): the colour behind them cannot be read.
	const overMedia = ( el, box ) => {
		for ( let e = el.parentElement; e && e !== document.body; e = e.parentElement ) {
			const media = [ ...e.querySelectorAll( ':scope > img, :scope > video, :scope > picture > img, :scope > * > img, :scope > * > video' ) ].find( ( m ) => {
				const r = m.getBoundingClientRect();
				return ! m.contains( el ) && /absolute|fixed/.test( getComputedStyle( m ).position + getComputedStyle( m.parentElement ).position )
					&& r.left <= box.left + 1 && r.right >= box.right - 1 && r.top <= box.top + 1 && r.bottom >= box.bottom - 1;
			} );
			if ( media ) {
				return true;
			}
		}
		return false;
	};
	// Every text node the page renders: its words, font, painted colour (opacity laid in) and ground; `off` outside the viewport's width or
	// cut away by a scroller (another slide), `parked` under aria-hidden or inert, `moving` under an endless animation, `m` inside an open dialog.
	// Screen-reader text (a 1px or clipped box) is left out.
	if ( 'page' === words ) {
		const skip = [ 'script, style, noscript, template, select', ...exclude ].join( ', ' );
		const root = only ? [ ...document.querySelectorAll( only ) ].find( visible ) : document.body;
		if ( ! root ) {
			return [];
		}
		const runs = [];
		const marked = new Set();
		const texts = document.createTreeWalker( root, NodeFilter.SHOW_TEXT );
		for ( let n = texts.nextNode(); n; n = texts.nextNode() ) {
			const el = n.parentElement;
			const text = n.textContent.replace( /\s+/g, ' ' ).trim();
			// checkVisibility: a closed disclosure's content keeps its boxes but is not rendered.
			if ( ! text || el.closest( skip ) || ! el.checkVisibility() ) {
				continue;
			}
			const range = document.createRange();
			range.selectNodeContents( n );
			const rects = [ ...range.getClientRects() ].filter( ( r ) => r.width > 0.5 && r.height > 0.5 );
			const c = getComputedStyle( el );
			if ( ! rects.length || 'hidden' === c.visibility ) {
				continue;
			}
			const box = { left: Math.min( ...rects.map( ( r ) => r.left ) ), right: Math.max( ...rects.map( ( r ) => r.right ) ), top: rects[ 0 ].top, bottom: rects.at( -1 ).bottom };
			let opacity = 1;
			let clipped = false;
			let off = box.right <= 0 || box.left >= document.documentElement.clientWidth;
			let moving = false;
			let fixed = false;
			for ( let e = el; e; e = e.parentElement ) {
				const s = getComputedStyle( e );
				opacity *= Number( s.opacity );
				moving ||= e.getAnimations?.().some( ( a ) => a.effect?.getTiming().iterations === Infinity ) ?? false;
				fixed ||= 'fixed' === s.position;
				if ( e === document.body || e === document.documentElement || 'visible' === s.overflowX + '' && 'visible' === s.overflowY + '' ) {
					clipped ||= 'absolute' === s.position && ( 'auto' !== s.clip || /inset\(50%|inset\(100%/.test( s.clipPath ) );
					continue;
				}
				const r = e.getBoundingClientRect();
				clipped ||= r.width <= 1.5 || r.height <= 1.5;
				off ||= box.left >= r.right - 1 || box.right <= r.left + 1;
			}
			if ( clipped || ( fixed && ( box.bottom <= 0 || box.top >= document.documentElement.clientHeight ) ) ) {
				continue;
			}
			// Words clipped to a background are painted by it: their own fill says nothing, so neither colour nor ground is judged.
			const textClip = /text/.test( c.backgroundClip + c.webkitBackgroundClip );
			const paint = textClip ? null : parse( c.webkitTextFillColor || c.color );
			const behind = textClip || overMedia( el, box ) ? null : ground( el );
			// A numbered list draws its numbers itself: they are words the page shows.
			const item = el.closest( 'li' );
			if ( item && ! marked.has( item ) && 'list-item' === getComputedStyle( item ).display ) {
				marked.add( item );
				const style = getComputedStyle( item ).listStyleType;
				if ( /^decimal/.test( style ) ) {
					const siblings = [ ...item.parentElement.children ].filter( ( x ) => 'LI' === x.tagName );
					const number = String( ( item.parentElement.start || 1 ) + siblings.indexOf( item ) );
					runs.push( { t: 'decimal-leading-zero' === style ? number.padStart( 2, '0' ) : number, font: c.fontFamily.split( ',' )[ 0 ].replace( /["']/g, '' ).trim().toLowerCase(), colour: null, ground: null, opacity: Math.round( opacity * 100 ) / 100, off, parked: false, moving, m: false } );
				}
			}
			runs.push( {
				t: text.slice( 0, 400 ),
				font: c.fontFamily.split( ',' )[ 0 ].replace( /["']/g, '' ).trim().toLowerCase(),
				colour: behind && paint ? rgb( over( { ...paint, a: paint.a * opacity }, parse( behind ) ) ) : null,
				ground: behind,
				opacity: Math.round( opacity * ( paint?.a ?? 1 ) * 100 ) / 100,
				off,
				parked: !! el.closest( '[aria-hidden="true"], [inert]' ),
				moving,
				m: !! el.closest( 'dialog[open], [aria-modal="true"], [role="dialog"]' ),
			} );
		}
		return runs;
	}
	// Each element holding words inside the marked one: its text colour laid over the ground behind it. A null colour or
	// ground is not judged; a 1px box is screen-reader text.
	if ( words ) {
		const el = document.querySelector( `[${ mark }="words"]` );
		if ( ! el ) {
			return [];
		}
		const holders = new Set();
		const texts = document.createTreeWalker( el, NodeFilter.SHOW_TEXT );
		for ( let n = texts.nextNode(); n; n = texts.nextNode() ) {
			const box = n.parentElement.getBoundingClientRect();
			if ( n.textContent.trim() && box.width > 1 && box.height > 1 && visible( n.parentElement ) ) {
				holders.add( n.parentElement );
			}
		}
		if ( ! holders.size && el.value ) {
			holders.add( el );
		}
		return [ ...holders ].map( ( holder ) => {
			const c = getComputedStyle( holder );
			const behind = ground( holder );
			const paint = parse( c.color );
			const size = parseFloat( c.fontSize );
			return {
				// The element's own text: a child may be a stylesheet or a part painted another colour.
				words: ( holder === el && el.value ? el.value : [ ...holder.childNodes ].filter( ( n ) => 3 === n.nodeType ).map( ( n ) => n.textContent ).join( ' ' ) ).trim().slice( 0, 40 ),
				colour: behind && paint?.a ? rgb( over( paint, parse( behind ) ) ) : null,
				ground: behind,
				large: size >= 24 || ( size >= 18.66 && Number( c.fontWeight ) >= 700 ),
			};
		} );
	}
	// The colours an svg's drawing elements paint, or null for a gradient.
	const coloursOf = ( svg ) => {
		const colours = new Set();
		for ( const s of svg.querySelectorAll( SHAPES ) ) {
			const c = getComputedStyle( s );
			for ( const p of [ 'fill', 'stroke' ] ) {
				const v = c.getPropertyValue( p ).trim();
				if ( /^url\(/.test( v ) ) {
					return null;
				}
				const col = parse( v );
				const opacity = Number( c.getPropertyValue( `${ p }-opacity` ) || 1 ) * Number( c.opacity || 1 );
				if ( col && col.a * opacity > 0 && ( 'stroke' !== p || parseFloat( c.strokeWidth ) > 0 ) ) {
					colours.add( rgb( col ) );
				}
			}
		}
		return [ ...colours ];
	};
	const SHAPES = 'path, circle, ellipse, rect, line, polyline, polygon, text';
	if ( null !== only ) {
		const svg = document.querySelector( `[${ mark }="${ only }"]` );
		return svg ? { colours: coloursOf( svg ) ?? [], ground: ground( svg.parentElement ) } : null;
	}
	document.querySelectorAll( `[${ mark }]` ).forEach( ( e ) => e.removeAttribute( mark ) );
	document.querySelectorAll( `[${ mark }-host]` ).forEach( ( e ) => e.removeAttribute( `${ mark }-host` ) );
	const hosts = [];
	const out = [];
	for ( const svg of document.querySelectorAll( 'svg' ) ) {
		if ( svg.parentElement?.closest( 'svg' ) || ! visible( svg ) ) {
			continue;
		}
		const r = svg.getBoundingClientRect();
		const colours = r.width > iconMax || r.height > iconMax || ! svg.querySelector( SHAPES ) ? null : coloursOf( svg );
		if ( ! colours?.length ) {
			continue;
		}
		const host = svg.closest( 'a, button, [role="button"]' );
		let h = null;
		if ( host ) {
			h = hosts.indexOf( host );
			if ( h < 0 ) {
				h = hosts.push( host ) - 1;
				host.setAttribute( `${ mark }-host`, String( h ) );
			}
		}
		svg.setAttribute( mark, String( out.length ) );
		out.push( { i: out.length, path: name( svg ), colours, ground: ground( svg.parentElement ), host: h } );
	}
	if ( drawn ) {
		// A picture's main colours, off its pixels (a picture from another host cannot be read and is left out).
		for ( const img of document.querySelectorAll( 'img' ) ) {
			const r = img.getBoundingClientRect();
			if ( r.width > iconMax || r.height > iconMax || ! visible( img ) || ! img.complete || ! img.naturalWidth ) {
				continue;
			}
			const size = 32;
			const ctx = Object.assign( document.createElement( 'canvas' ), { width: size, height: size } ).getContext( '2d' );
			ctx.drawImage( img, 0, 0, size, size );
			let data = [];
			try {
				data = ctx.getImageData( 0, 0, size, size ).data;
			} catch {
				continue;
			}
			const count = new Map();
			let solid = 0;
			for ( let k = 0; k < data.length; k += 4 ) {
				if ( data[ k + 3 ] > 250 ) {
					const c = `rgb(${ data[ k ] }, ${ data[ k + 1 ] }, ${ data[ k + 2 ] })`;
					count.set( c, ( count.get( c ) ?? 0 ) + 1 );
					solid++;
				}
			}
			const colours = [ ...count ].filter( ( [ , n ] ) => n >= solid * 0.1 ).map( ( [ c ] ) => c );
			colours.length && out.push( { i: out.length, path: name( img ), colours, ground: ground( img.parentElement ), host: null } );
		}
		const walk = document.createTreeWalker( document.body, NodeFilter.SHOW_TEXT );
		for ( let n = walk.nextNode(); n; n = walk.nextNode() ) {
			const el = n.parentElement;
			if ( /^\s*[^\p{L}\p{N}\s]{1,8}\s*$/u.test( n.textContent ) && ! el.closest( 'script, style' ) && visible( el ) ) {
				out.push( { i: out.length, path: name( el ), colours: [ rgb( parse( getComputedStyle( el ).color ) ) ], ground: ground( el ), host: null } );
			}
		}
	}
	return out;
}

// Reads every glyph at rest, then each host's glyphs with the pointer on the host (transitions off, so the end state is read).
// Returns [{ path, rest: { colours, ground }, hover: { colours, ground } | null }] and `capped` (hosts not hovered).
export async function collectGlyphs( page ) {
	const rest = await page.evaluate( readGlyphs, [ MARK, ICON_MAX ] );
	const hostIds = [ ...new Set( rest.map( ( g ) => g.host ).filter( ( h ) => null !== h ) ) ];
	const hover = new Map();
	const style = await page.addStyleTag( { content: '*, *::before, *::after { transition: none !important; animation-play-state: paused !important; }' } ).catch( () => null );
	for ( const h of hostIds.slice( 0, HOVER_CAP ) ) {
		const host = page.locator( `[${ MARK }-host="${ h }"]` ).first();
		const ok = await host.hover( { timeout: ACTION_MS, force: true } ).then( () => true, () => false );
		if ( ! ok ) {
			continue;
		}
		await settleAfter( page, 60 );
		for ( const g of rest.filter( ( x ) => x.host === h ) ) {
			hover.set( g.i, await page.evaluate( readGlyphs, [ MARK, ICON_MAX, g.i ] ) );
		}
	}
	await page.mouse.move( 0, 0 ).catch( () => {} );
	await style?.evaluate( ( n ) => n.remove() ).catch( () => {} );
	return { glyphs: rest.map( ( g ) => ( { path: g.path, rest: { colours: g.colours, ground: g.ground }, hover: hover.get( g.i ) ?? null } ) ), capped: Math.max( 0, hostIds.length - HOVER_CAP ) };
}

export const WORDS_SELECTOR = `[${ MARK }="words"]`;

// The words inside one element (a button) as it is painted now: [ { words, colour, ground, large } ].
export async function collectWords( page, element ) {
	await page.evaluate( ( [ sel, mark ] ) => document.querySelectorAll( sel ).forEach( ( e ) => e.removeAttribute( mark ) ), [ WORDS_SELECTOR, MARK ] );
	await element.evaluate( ( e, mark ) => e.setAttribute( mark, 'words' ), MARK );
	return page.evaluate( readGlyphs, [ MARK, ICON_MAX, null, false, true ] );
}

// Every text the page renders, for the words check (auto-compare.mjs::compareText). `exclude`: selectors whose text is another surface's.
export const collectText = ( page, exclude = [], root = null ) => page.evaluate( readGlyphs, [ MARK, ICON_MAX, root, false, 'page', exclude ] );

// What the draft draws its icons in, at rest, however each is drawn: [ { colours, ground } ].
export const collectDraftGlyphs = ( page ) => page.evaluate( readGlyphs, [ MARK, ICON_MAX, null, true ] ).then( ( all ) => all.map( ( { colours, ground } ) => ( { colours, ground } ) ) );

// The glyph's best contrast against its ground: { ratio, colour } (the colour that stands out most), or null when not judged.
export function bestContrast( { colours = [], ground = null } = {} ) {
	const g = ground ? parseColour( ground ) : null;
	if ( ! g || ! colours.length ) {
		return null;
	}
	let best = null;
	for ( const c of colours ) {
		const p = parseColour( c );
		if ( p ) {
			const ratio = Math.round( contrast( toHex( { ...p, a: 1 } ), toHex( { ...g, a: 1 } ) ) * 100 ) / 100;
			( ! best || ratio > best.ratio ) && ( best = { ratio, colour: c } );
		}
	}
	return best;
}

// Under this ratio a glyph cannot be seen at all, so no draft excuses it.
export const LOST = 1.2;
const near = ( a, b ) => {
	const [ p, q ] = [ parseColour( a ), parseColour( b ) ];
	return !! p && !! q && [ 'r', 'g', 'b' ].every( ( k ) => Math.abs( p[ k ] - q[ k ] ) <= 6 );
};

// The walker's rows for one state's live read: one `contrast` row per glyph and state (rest, hover) whose best colour is under MIN_RATIO against its
// ground. One the draft draws in the same colour on the same ground (`draft`: collectDraftGlyphs) is the design's own colours and no fault, unless it
// is lost in its ground (LOST).
export function glyphContrastRows( read, draft = [], min = MIN_RATIO ) {
	const own = ( best, look ) => best.ratio >= LOST && ( draft ?? [] ).some( ( d ) => d.ground && near( d.ground, look.ground ) && d.colours.some( ( c ) => near( c, best.colour ) ) );
	const rows = [];
	for ( const g of read?.glyphs || [] ) {
		for ( const [ state, look ] of [ [ 'rest', g.rest ], [ 'hover', g.hover ] ] ) {
			const best = look ? bestContrast( look ) : null;
			if ( best && best.ratio < min && ! own( best, look ) ) {
				rows.push( { kind: 'contrast', key: `${ state } glyph ${ g.path }`, draft: `${ min }:1 or more`, live: `${ best.ratio }:1 (${ best.colour } on ${ look.ground })`, state } );
			}
		}
	}
	return rows;
}
