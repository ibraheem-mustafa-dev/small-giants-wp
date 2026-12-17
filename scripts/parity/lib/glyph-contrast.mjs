// The glyph contrast check (GAP-CHECKLIST.md section 46): an icon glyph the live page paints in a colour that does not stand
// out from what is behind it is invisible, whatever the draft says, so it is an open fault on every page of every client. An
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
// the index of its link or button (marked `${MARK}-host`) or null. `iconMax` bounds a glyph's box.
export function readGlyphs( [ mark, iconMax ] ) {
	const visible = ( el ) => {
		const r = el.getBoundingClientRect();
		const c = getComputedStyle( el );
		return r.width > 0 && r.height > 0 && 'hidden' !== c.visibility && el.checkVisibility?.( { opacityProperty: true, visibilityProperty: true } ) !== false;
	};
	const parse = ( v ) => {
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
	// The colour behind an element: the ancestors' grounds laid over each other, nearest on top; null above an image or gradient.
	const ground = ( el ) => {
		const layers = [];
		for ( let e = el.parentElement; e; e = e.parentElement ) {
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
	document.querySelectorAll( `[${ mark }]` ).forEach( ( e ) => e.removeAttribute( mark ) );
	document.querySelectorAll( `[${ mark }-host]` ).forEach( ( e ) => e.removeAttribute( `${ mark }-host` ) );
	const hosts = [];
	const out = [];
	for ( const svg of document.querySelectorAll( 'svg' ) ) {
		if ( svg.parentElement?.closest( 'svg' ) || ! visible( svg ) ) {
			continue;
		}
		const r = svg.getBoundingClientRect();
		const shapes = [ ...svg.querySelectorAll( 'path, circle, ellipse, rect, line, polyline, polygon, text' ) ];
		if ( r.width > iconMax || r.height > iconMax || ! shapes.length ) {
			continue;
		}
		const colours = new Set();
		let gradient = false;
		for ( const s of shapes ) {
			const c = getComputedStyle( s );
			for ( const p of [ 'fill', 'stroke' ] ) {
				const v = c.getPropertyValue( p ).trim();
				if ( /^url\(/.test( v ) ) {
					gradient = true;
				}
				const col = parse( v );
				const opacity = Number( c.getPropertyValue( `${ p }-opacity` ) || 1 ) * Number( c.opacity || 1 );
				if ( col && col.a * opacity > 0 && ( 'stroke' !== p || parseFloat( c.strokeWidth ) > 0 ) ) {
					colours.add( rgb( col ) );
				}
			}
		}
		if ( gradient || ! colours.size ) {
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
		out.push( { i: out.length, path: name( svg ), colours: [ ...colours ], ground: ground( svg ), host: h } );
	}
	return out;
}

// In the page: the glyph marked `i` read again, or null when it is gone.
export function rereadGlyph( [ mark, i ] ) {
	const svg = document.querySelector( `[${ mark }="${ i }"]` );
	if ( ! svg ) {
		return null;
	}
	const parse = ( v ) => /rgba?\(/.test( v ) ? v.replace( /rgba?\(([^,]+),\s*([^,]+),\s*([^,)]+)(?:,\s*([^)]+))?\)/, ( _, r, g, b, a ) => ( undefined !== a && 0 === Number( a ) ? '' : `rgb(${ Math.round( r ) }, ${ Math.round( g ) }, ${ Math.round( b ) })` ) ) : '';
	const colours = new Set();
	for ( const s of svg.querySelectorAll( 'path, circle, ellipse, rect, line, polyline, polygon, text' ) ) {
		const c = getComputedStyle( s );
		[ 'fill', 'stroke' ].forEach( ( p ) => {
			const v = parse( c.getPropertyValue( p ).trim() );
			v && ( 'stroke' !== p || parseFloat( c.strokeWidth ) > 0 ) && colours.add( v );
		} );
	}
	const layers = [];
	let image = false;
	for ( let e = svg.parentElement; e; e = e.parentElement ) {
		const c = getComputedStyle( e );
		if ( 'none' !== c.backgroundImage ) {
			image = true;
			break;
		}
		const m = /rgba?\(([^)]+)\)/.exec( c.backgroundColor );
		const p = m ? m[ 1 ].split( /[\s,/]+/ ).filter( Boolean ).map( Number ) : null;
		if ( p && ( p[ 3 ] ?? 1 ) > 0 ) {
			layers.push( { r: p[ 0 ], g: p[ 1 ], b: p[ 2 ], a: p[ 3 ] ?? 1 } );
			if ( ( p[ 3 ] ?? 1 ) >= 1 ) {
				break;
			}
		}
	}
	const g = layers.reverse().reduce( ( u, t ) => ( { r: t.r * t.a + u.r * ( 1 - t.a ), g: t.g * t.a + u.g * ( 1 - t.a ), b: t.b * t.a + u.b * ( 1 - t.a ) } ), { r: 255, g: 255, b: 255 } );
	return { colours: [ ...colours ], ground: image ? null : `rgb(${ Math.round( g.r ) }, ${ Math.round( g.g ) }, ${ Math.round( g.b ) })` };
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
			hover.set( g.i, await page.evaluate( rereadGlyph, [ MARK, g.i ] ) );
		}
	}
	await page.mouse.move( 0, 0 ).catch( () => {} );
	await style?.evaluate( ( n ) => n.remove() ).catch( () => {} );
	return { glyphs: rest.map( ( g ) => ( { path: g.path, rest: { colours: g.colours, ground: g.ground }, hover: hover.get( g.i ) ?? null } ) ), capped: Math.max( 0, hostIds.length - HOVER_CAP ) };
}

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

// The walker's rows for one state's live read: one `contrast` row per glyph and state (rest, hover) whose best colour is
// under MIN_RATIO against its ground. A glyph the page paints the same as the draft is still reported: an invisible glyph
// is a fault however it arose.
export function glyphContrastRows( read, min = MIN_RATIO ) {
	const rows = [];
	for ( const g of read?.glyphs || [] ) {
		for ( const [ state, look ] of [ [ 'rest', g.rest ], [ 'hover', g.hover ] ] ) {
			const best = look ? bestContrast( look ) : null;
			if ( best && best.ratio < min ) {
				rows.push( { kind: 'contrast', key: `${ state } glyph ${ g.path }`, draft: `${ min }:1 or more`, live: `${ best.ratio }:1 (${ best.colour } on ${ look.ground })`, state } );
			}
		}
	}
	return rows;
}
