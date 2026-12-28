// Where a pair's properties are painted, for draft-live-walk.mjs's in-page collectors: collect.mjs::collectPair and
// hoverStyles rebuild these from PAINT_SRC, so each function is self-contained.

import { tplKeyOf } from './collect.mjs';

// Properties read from the element that lays out the pair's children (layoutElement), not the pair's element.
export const LAYOUT_PROPS = [ 'gap', 'row-gap', 'column-gap', 'flex-wrap', 'flex-direction', 'grid-template-columns', 'grid-template-rows', 'justify-content', 'align-items' ];

// Whether a layout or display row means anything. A pair's snapshot carries its layout element's display and its count
// of in-flow rendered items (collect.mjs::collectPair, layoutDisplay and layoutChildren). A gap compares where at least
// one side lays out two or more items with flex or grid (a side not doing so reads its gap as the 0 it paints, so a
// block stack against a flex column with a gap is a real row); a gap of a flex row holding one item paints nothing on
// either side. A snapshot without layoutChildren compares its gaps as before. The other layout
// properties compare only where both sides lay out their children with flex or grid, and a property of one model
// (grid tracks, flex wrap and direction) only where both use that model: a block stack and a gapless flex column paint
// the same, and the children's flow rows judge where the children sit. A display row between two block-level values
// is the same judgement (the box sits in the flow the same way).
const GAPS = [ 'gap', 'row-gap', 'column-gap' ];
const MODEL = { 'grid-template-columns': /grid$/, 'grid-template-rows': /grid$/, 'flex-wrap': /flex$/, 'flex-direction': /flex$/ };
const BLOCK_LEVEL = new Set( [ 'block', 'flow-root', 'flex', 'grid', 'list-item' ] );
export function layoutComparable( prop, d, l ) {
	if ( 'display' === prop ) {
		return ! ( BLOCK_LEVEL.has( d.styles?.display ) && BLOCK_LEVEL.has( l.styles?.display ) );
	}
	if ( GAPS.includes( prop ) ) {
		return ! Number.isInteger( d.layoutChildren ) || ! Number.isInteger( l.layoutChildren )
			|| [ d, l ].some( ( s ) => s.layoutChildren >= 2 && /(^|-)(flex|grid)$/.test( s.layoutDisplay || '' ) );
	}
	if ( ! LAYOUT_PROPS.includes( prop ) || undefined === d.layoutDisplay || undefined === l.layoutDisplay ) {
		return true;
	}
	const model = MODEL[ prop ] || /(^|-)(flex|grid)$/;
	return model.test( d.layoutDisplay ) && model.test( l.layoutDisplay );
}

// Self-contained (passed to page.evaluate as source). The element whose layout a pair's layout properties describe:
// the first flex or grid container with two or more rendered items, found from the element down a chain of single
// rendered children (a block wrapper, flex or not, holding one inner band that lays out the items), else the element.
// A display: contents child has no box: its children stand in its place. A painting ::before or ::after in flow (an icon
// layer beside a label) is an item too, so an element holding one child and such a layer lays out two items.
// A gap or alignment between fewer than two items paints nothing. The same rule on both sides, so a draft row element
// and a live wrapper-plus-inner band compare the same layout. A closed <details> that renders its <summary> plus
// collapsed content counts only its <summary>: a visitor sees one child, and a draft that drops the answer when closed
// presents the same single child. An open <details>, or one with no rendered <summary>, counts every rendered child.
// A read that stamps the elements its targets own (Fill: data-fill-owner holds the owning node's index) never descends into
// an element another node owns: that element is not this one's inner band, so its layout is not this element's.
export function layoutElement( el, styleOf = ( e, ps ) => getComputedStyle( e, ps ) ) {
	const lays = ( e ) => /(^|-)(flex|grid)$/.test( styleOf( e ).display );
	// An element that states a gap of its own is the box that lays its children out, even while it shows one child. A box inside it
	// that shows one child is stepped into as before.
	const gapped = ( e ) => lays( e ) && [ styleOf( e ).columnGap, styleOf( e ).rowGap ].some( ( g ) => g && 'normal' !== g );
	const ownerOf = ( e ) => ( e.getAttribute ? e.getAttribute( 'data-fill-owner' ) : null );
	const owner = ownerOf( el );
	const contents = ( k ) => 'contents' === styleOf( k ).display;
	const flat = ( a ) => [ ...a.children ].flatMap( ( k ) => ( contents( k ) ? [ k, ...flat( k ) ] : [ k ] ) );
	// A real element's ::before or ::after that generates an in-flow box; a style without `content` (a test stub) has none.
	const layer = ( e, ps ) => {
		const s = styleOf( e, ps );
		const c = String( s.content ?? 'none' ).trim();
		return ! [ 'none', 'normal', '' ].includes( c ) && 'none' !== s.display && ! /absolute|fixed/.test( s.position || '' );
	};
	for ( let a = el; ; ) {
		const all = flat( a );
		const layers = [ a, ...all.filter( contents ) ].reduce( ( n, e ) => n + [ '::before', '::after' ].filter( ( ps ) => layer( e, ps ) ).length, 0 );
		let kids = all.filter( ( k ) => ! contents( k ) && k.getClientRects().length && 'none' !== styleOf( k ).display );
		if ( 'DETAILS' === a.tagName && ! a.open && kids.length >= 2 && kids.some( ( k ) => 'SUMMARY' === k.tagName ) ) {
			kids = kids.filter( ( k ) => 'SUMMARY' === k.tagName );
		}
		if ( kids.length + layers >= 2 || ( a === el && gapped( a ) ) ) {
			return lays( a ) ? a : el;
		}
		if ( 1 !== kids.length ) {
			return el;
		}
		if ( null !== ownerOf( kids[ 0 ] ) && ownerOf( kids[ 0 ] ) !== owner ) {
			return el;
		}
		a = kids[ 0 ];
	}
}

// The paint properties: read from the element that paints the pair's ground, shape and border (paintElement), not the
// pair's element.
export const PAINT_PROPS = [ 'background-color', 'background-image', 'border-radius', 'box-shadow', 'border-top-width', 'border-top-style', 'border-top-color', 'border-bottom-width', 'border-bottom-color', 'border-left-width', 'border-right-width', 'border-left-color', 'border-right-color' ];

// Self-contained. The element whose ground, shape and border a visitor sees as the pair's: the element itself when it
// paints (a visible background colour or image, a shadow, or a drawn border), else the first that paints down its chain of
// single rendered in-flow children (visually hidden text and svg internals not counted; an icon block's 34px shape inside
// its 44px link; a positioned layer such as an underline span ends the walk), else the first that paints up its chain of ancestors drawing the same box and holding only it; else the
// element. `owned` (a Set) holds elements other pairs measure: neither walk enters one.
export function paintElement( el, owned = null ) {
	const clear = ( c ) => ! c || 'transparent' === c || /rgba\([^)]*,\s*0\)$/.test( c );
	const paints = ( e ) => {
		const s = getComputedStyle( e );
		if ( 'none' === s.display || 'hidden' === s.visibility ) {
			return false;
		}
		return ! clear( s.backgroundColor ) || 'none' !== s.backgroundImage || 'none' !== s.boxShadow
			|| [ 'top', 'right', 'bottom', 'left' ].some( ( k ) => parseFloat( s.getPropertyValue( `border-${ k }-width` ) ) > 0 && 'none' !== s.getPropertyValue( `border-${ k }-style` ) && ! clear( s.getPropertyValue( `border-${ k }-color` ) ) );
	};
	if ( paints( el ) ) {
		return el;
	}
	const srOnly = ( a ) => {
		const r = a.getBoundingClientRect();
		const cs = getComputedStyle( a );
		return ( 'absolute' === cs.position && r.width <= 2 && r.height <= 2 && 'visible' !== cs.overflow ) || /rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test( cs.clip ) || /inset\(50%\)/.test( cs.clipPath );
	};
	const free = ( e ) => ! owned || ! owned.has( e );
	// An element with words of its own is what the reader sees: its only child (a badge, an arrow's circle, a count pill) is a part of it,
	// never its painter.
	const worded = ( e ) => [ ...e.childNodes ].some( ( n ) => 3 === n.nodeType && n.textContent.trim() );
	for ( let a = el; ! worded( a ); ) {
		const kids = [ ...a.children ].filter( ( k ) => k.getClientRects().length && 'none' !== getComputedStyle( k ).display && ! srOnly( k ) );
		// An absolutely or fixed positioned child is a layer over the element (an underline span), never its ground.
		if ( 1 !== kids.length || 'svg' === kids[ 0 ].tagName.toLowerCase() || ! free( kids[ 0 ] ) || /absolute|fixed/.test( getComputedStyle( kids[ 0 ] ).position ) ) {
			break;
		}
		a = kids[ 0 ];
		if ( paints( a ) ) {
			return a;
		}
	}
	const r = el.getBoundingClientRect();
	for ( let a = el.parentElement; a && a !== document.body && free( a ); a = a.parentElement ) {
		const b = a.getBoundingClientRect();
		const kids = [ ...a.children ].filter( ( k ) => k.getClientRects().length && 'none' !== getComputedStyle( k ).display && ! srOnly( k ) );
		if ( Math.abs( b.width - r.width ) > 2 || Math.abs( b.height - r.height ) > 2 || 1 !== kids.length ) {
			break;
		}
		if ( paints( a ) ) {
			return a;
		}
	}
	return el;
}

// Self-contained. The element painting most of the visible text of the box laying out el's first visible text (a
// button's label span, not the button; a paragraph, not the bold words it opens with), or null. Text properties at rest and on hover are read from it. Text inside an element of `owned` (a Set of the elements
// other pairs measure) is that pair's, never this one's: an outer pair whose first text sits in an inner pair's block (the
// header's phone label) reads its own text or none. Text in a nested block no pair measures belongs to the nearest
// enclosing pair, so an outer pair reads it (a wordmark in the logo link beside an inner pair's span is the header root's).
// With `detail`, returns { el, nested } (or null): `nested` when el holds another pair's element and the text is not laid
// out by el itself (reached through a box other than an inline or display: contents one), the case
// compare.mjs::comparePair reports as one `text presence` row where the other side paints no text.
export function textCarrier( el, owned = null, detail = false ) {
	const inner = owned ? [ ...owned ].filter( ( o ) => o !== el && el.contains( o ) ) : [];
	// Visually hidden text (a screen-reader link name clipped to nothing) paints nothing; the same test as
	// auto-collect.mjs::collectAuto's srOnly, walked up to `el`.
	const srOnly = ( from ) => {
		for ( let a = from; a && a !== el.parentElement; a = a.parentElement ) {
			const r = a.getBoundingClientRect();
			const cs = getComputedStyle( a );
			if ( ( 'absolute' === cs.position && r.width <= 2 && r.height <= 2 && 'visible' !== cs.overflow ) || /rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test( cs.clip ) || /inset\(50%\)/.test( cs.clipPath ) ) {
				return true;
			}
		}
		return false;
	};
	const laidOutHere = ( from ) => {
		for ( let a = from; a && a !== el; a = a.parentElement ) {
			if ( ! [ 'inline', 'contents' ].includes( getComputedStyle( a ).display ) ) {
				return false;
			}
		}
		return true;
	};
	// A text node that paints: not blank, not visually hidden, not inside another pair's element, with a rect of its own (its
	// parent can be display:contents, no box of its own, and still paint it).
	const paintsText = ( n ) => {
		if ( ! n.textContent.trim() || srOnly( n.parentElement ) || inner.some( ( o ) => o.contains( n ) ) ) {
			return false;
		}
		const range = document.createRange();
		range.selectNodeContents( n );
		return range.getClientRects().length > 0;
	};
	const first = ( () => {
		const tw = document.createTreeWalker( el, NodeFilter.SHOW_TEXT, { acceptNode: ( n ) => ( paintsText( n ) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP ) } );
		return tw.nextNode();
	} )();
	// The paint carrying most of the text, by characters across the runs of the box that lays out the first text (the
	// element's own text and its inline parts): `<p><b>Vegan base:</b> no eggs…</p>` is the paragraph's paint, never the
	// bold label's, while a <b> holding every word is the bold's. A tie goes to the paint met first. Only that box's inline
	// chain is walked (a nested block, or an element of `owned`, is passed over whole), so a page-root pair costs the first
	// text's box, never every text node of the page.
	const INLINE = [ 'inline', 'contents' ];
	const boxOf = ( n ) => {
		let a = n.parentElement;
		while ( a !== el && INLINE.includes( getComputedStyle( a ).display ) ) {
			a = a.parentElement;
		}
		return a;
	};
	const PAINT = [ 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'color', 'text-shadow' ];
	let carrier = first?.parentElement || null;
	if ( first ) {
		const box = boxOf( first );
		const weights = new Map();
		const vote = document.createTreeWalker( box, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
			acceptNode: ( n ) => {
				if ( 3 === n.nodeType ) {
					return paintsText( n ) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
				}
				return inner.includes( n ) || ! INLINE.includes( getComputedStyle( n ).display ) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
			},
		} );
		vote.currentNode = first;
		for ( let n = first; n; n = vote.nextNode() ) {
			const cs = getComputedStyle( n.parentElement );
			const paint = PAINT.map( ( p ) => cs.getPropertyValue( p ) ).join( '|' );
			const w = weights.get( paint ) || { el: n.parentElement, chars: 0 };
			w.chars += n.textContent.replace( /\s+/g, '' ).length;
			weights.set( paint, w );
		}
		carrier = [ ...weights.values() ].reduce( ( a, b ) => ( b.chars > a.chars ? b : a ) ).el;
	}
	if ( ! detail ) {
		return carrier;
	}
	return carrier ? { el: carrier, nested: inner.length > 0 && ! laidOutHere( carrier ) } : null;
}

// Self-contained. The underline a visitor sees on the text starting at `from`: text-decoration is not inherited but
// paints through every in-flow descendant, so it comes from the nearest decorated element at or above the text. An
// inline-block, a float or an out-of-flow box stops it reaching further up. Returns that element's computed style, or null.
export function paintedDecoration( from ) {
	const e = decoratedElement( from );
	return e ? getComputedStyle( e ) : null;
}

// Self-contained. The element whose decoration paintedDecoration reads (ref-trace.mjs stamps underline rows with its path),
// or null.
export function decoratedElement( from ) {
	for ( let a = from; a && a !== document.documentElement; a = a.parentElement ) {
		const s = getComputedStyle( a );
		if ( 'none' !== s.textDecorationLine ) {
			return a;
		}
		if ( /^inline-/.test( s.display ) || 'none' !== s.cssFloat || /absolute|fixed/.test( s.position ) ) {
			return null;
		}
	}
	return null;
}

// Self-contained. A text run: the rendered text of `el` (only its own text nodes when `direct`, every text node inside it
// otherwise; with `match`, a regex source, only the nodes it matches), for a block whose draft text has no element of its
// own (a value sharing its element with a label). Returns { box: the union of the text's rects (page coordinates),
// carrier: the element painting most of its characters, rows: { count, space } } or null. Rows are the text's boxes grouped by
// their top (a day and its hours on one line are one row); space is the median distance from one row's bottom to the
// next row's top less the line's leading (a text box is the font's height, the line box the line-height's), so it
// reads as the gap between the rows' line boxes; 0 for one row.
export function textRun( el, direct, match = null ) {
	const re = match ? new RegExp( match, 'iu' ) : null;
	const nodes = direct ? [ ...el.childNodes ].filter( ( n ) => 3 === n.nodeType ) : ( () => {
		const out = [];
		const tw = document.createTreeWalker( el, NodeFilter.SHOW_TEXT );
		for ( let n = tw.nextNode(); n; n = tw.nextNode() ) {
			out.push( n );
		}
		return out;
	} )();
	// Visually hidden text paints nothing (textCarrier's test).
	const srOnly = ( from ) => {
		for ( let a = from; a && a !== el.parentElement; a = a.parentElement ) {
			const r = a.getBoundingClientRect();
			const cs = getComputedStyle( a );
			if ( ( 'absolute' === cs.position && r.width <= 2 && r.height <= 2 && 'visible' !== cs.overflow ) || /rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test( cs.clip ) || /inset\(50%\)/.test( cs.clipPath ) ) {
				return true;
			}
		}
		return false;
	};
	let box = null;
	let carrier = null;
	const weights = new Map();
	const tops = [];
	for ( const n of nodes.filter( ( x ) => x.textContent.trim() && ( ! re || re.test( x.textContent ) ) && ! srOnly( x.parentElement ) ) ) {
		const rg = document.createRange();
		rg.selectNodeContents( n );
		const b = rg.getBoundingClientRect();
		if ( ! b.width || ! b.height ) {
			continue;
		}
		// The paint carrying most of the run's characters, a tie to the paint met first (textCarrier's rule).
		const cs = getComputedStyle( n.parentElement );
		const paint = [ 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'color', 'text-shadow' ].map( ( p ) => cs.getPropertyValue( p ) ).join( '|' );
		const w = weights.get( paint ) || { el: n.parentElement, chars: 0 };
		w.chars += n.textContent.replace( /\s+/g, '' ).length;
		weights.set( paint, w );
		const row = tops.find( ( r ) => Math.abs( r.t - b.top ) <= 2 );
		if ( row ) {
			row.b = Math.max( row.b, b.bottom );
		} else {
			tops.push( { t: b.top, b: b.bottom } );
		}
		box = box ? { l: Math.min( box.l, b.left ), t: Math.min( box.t, b.top ), r: Math.max( box.r, b.right ), b: Math.max( box.b, b.bottom ) } : { l: b.left, t: b.top, r: b.right, b: b.bottom };
	}
	carrier = weights.size ? [ ...weights.values() ].reduce( ( x, y ) => ( y.chars > x.chars ? y : x ) ).el : null;
	tops.sort( ( a, c ) => a.t - c.t );
	const lh = carrier ? parseFloat( getComputedStyle( carrier ).lineHeight ) : NaN;
	const textH = Math.min( ...tops.map( ( r ) => r.b - r.t ) );
	const leading = lh > textH ? lh - textH : 0;
	const spaces = tops.slice( 1 ).map( ( r, i ) => r.t - tops[ i ].b - leading ).sort( ( a, c ) => a - c );
	const rows = { count: tops.length, space: spaces.length ? Math.round( spaces[ Math.floor( spaces.length / 2 ) ] * 10 ) / 10 : 0 };
	return box ? { box: { x: Math.round( box.l ), y: Math.round( box.t + window.scrollY ), w: Math.round( box.r - box.l ), h: Math.round( box.b - box.t ) }, carrier, rows } : null;
}

// Self-contained. A group: the union of the boxes of the elements at `paths` (CSS selectors), for a block whose draft has
// no element of its own (a form whose fields sit beside a heading in one card). Returns { box, carrier: null } or null.
export function groupBox( paths ) {
	const rects = paths.map( ( p ) => document.querySelector( p ) ).filter( Boolean ).map( ( e ) => e.getBoundingClientRect() ).filter( ( r ) => r.width && r.height );
	if ( ! rects.length ) {
		return null;
	}
	const l = Math.min( ...rects.map( ( r ) => r.left ) );
	const t = Math.min( ...rects.map( ( r ) => r.top ) );
	const w = Math.max( ...rects.map( ( r ) => r.right ) ) - l;
	const h = Math.max( ...rects.map( ( r ) => r.bottom ) ) - t;
	return { box: { x: Math.round( l ), y: Math.round( t + window.scrollY ), w: Math.round( w ), h: Math.round( h ) }, carrier: null };
}

// Self-contained. The number of line boxes the text inside `el` is laid out on: every text node's per-line client rects,
// grouped by their top the way textRun groups its text boxes (rects within 2px of one top are one line). A title that
// wraps is 2, a one-line label 1; 0 when no text paints. (GAP-CHECKLIST.md section 25.)
export function lineRows( el ) {
	const tops = [];
	const tw = document.createTreeWalker( el, NodeFilter.SHOW_TEXT );
	for ( let n = tw.nextNode(); n; n = tw.nextNode() ) {
		if ( ! n.textContent.trim() ) {
			continue;
		}
		const rg = document.createRange();
		rg.selectNodeContents( n );
		for ( const b of rg.getClientRects() ) {
			if ( b.width && b.height && ! tops.some( ( t ) => Math.abs( t - b.top ) <= 2 ) ) {
				tops.push( b.top );
			}
		}
	}
	return tops.length;
}

// Self-contained. A pair's icon: the svg `el` is, or the one painted svg it holds (a container holding several reads no
// icon: the first in document order would be a different icon on each side), and that svg's first painted shape, whose
// fill and stroke are the icon's colour. Returns { svg, shape } (shape null when the svg paints no shape) or null.
export function iconShape( el ) {
	const paintedSvg = ( s ) => s.getClientRects().length > 0 && s.getBoundingClientRect().width > 0 && s.getBoundingClientRect().height > 0
		&& 'none' !== getComputedStyle( s ).display && 'visible' === getComputedStyle( s ).visibility;
	const inner = [ ...el.querySelectorAll( 'svg' ) ].filter( ( s ) => paintedSvg( s ) && ! s.parentElement.closest( 'svg' ) );
	const svg = 'svg' === el.tagName.toLowerCase() ? el : ( 1 === inner.length ? inner[ 0 ] : null );
	if ( ! svg ) {
		return null;
	}
	const shape = [ ...svg.querySelectorAll( 'path, circle, rect, ellipse, line, polyline, polygon, use, text' ) ]
		.find( ( s ) => s.getClientRects().length && 'none' !== getComputedStyle( s ).display ) || null;
	return { svg, shape };
}

// Self-contained. The element of a block (`el`, its root) a setting paints on: the first match of `slot` (a selector inside
// the block, computed-route's recorded slot) that no nested block holds and the page draws. `prefix` starts every block's ref
// class, so a container's inner band is never the band of a container inside it. Null when the block prints no such element,
// or prints only undrawn ones (no box: display none on it or above it, as a drawer's panel is while shut): the draft has no
// counterpart of a part the page does not draw, so a read of it would set the clone's declared value beside another draft
// element's, and the caller keeps the root's read. A display:contents element is drawn where its nearest boxed ancestor is.
export function partElement( el, slot, prefix ) {
	const nested = ( e ) => {
		for ( let a = e; a && a !== el; a = a.parentElement ) {
			if ( prefix && [ ...a.classList ].some( ( c ) => c.startsWith( prefix ) ) ) {
				return true;
			}
		}
		return false;
	};
	const drawn = ( e ) => {
		let a = e;
		while ( a && 'contents' === getComputedStyle( a ).display ) {
			a = a.parentElement;
		}
		return !! a && a.getClientRects().length > 0;
	};
	return [ ...el.querySelectorAll( `:scope ${ slot }` ) ].find( ( e ) => ! nested( e ) && drawn( e ) ) || null;
}

// Whether a centred alignment on `el` paints nothing: moving the box that aligns its words to the start edge moves none of its lines or
// boxes (words that fill their box, such as a button's own, which hugs them). Proved on the page, then put back exactly. A box with no
// words of its own to measure (a field's value or prompt) proves nothing. Self-contained: it is passed into pages as source.
export function idleCentring( el ) {
	let box = el;
	while ( box.parentElement && /^(inline|contents)$/.test( getComputedStyle( box ).display ) ) {
		box = box.parentElement;
	}
	let words = 0;
	const places = () => {
		const texts = document.createTreeWalker( box, NodeFilter.SHOW_TEXT );
		const range = document.createRange();
		const rects = [ ...box.querySelectorAll( '*' ) ].flatMap( ( e ) => [ ...e.getClientRects() ] );
		words = 0;
		for ( let t = texts.nextNode(); t; t = texts.nextNode() ) {
			range.selectNodeContents( t );
			const lines = t.textContent.trim() ? [ ...range.getClientRects() ] : [];
			words += lines.length;
			rects.push( ...lines );
		}
		return rects.flatMap( ( b ) => [ b.x, b.y, b.width, b.height ] );
	};
	if ( box.matches( 'input, select, textarea' ) || box.querySelector( 'input, select, textarea' ) ) {
		return false;
	}
	const attr = box.getAttribute( 'style' );
	const was = getComputedStyle( box ).textAlign;
	const before = places();
	if ( ! words ) {
		return false;
	}
	box.style.setProperty( 'transition', 'none', 'important' );
	box.style.setProperty( 'text-align', 'left', 'important' );
	const moved = places().some( ( v, i ) => Math.abs( v - before[ i ] ) > 0.5 );
	box.style.setProperty( 'text-align', was, 'important' );
	box.getBoundingClientRect();
	null === attr ? box.removeAttribute( 'style' ) : box.setAttribute( 'style', attr );
	return ! moved;
}

// The source collectPair and hoverStyles rebuild their paint helpers from.
export const PAINT_SRC = [ paintElement, textCarrier, paintedDecoration, decoratedElement, layoutElement, textRun, groupBox, lineRows, iconShape, partElement, idleCentring, tplKeyOf ].map( ( f ) => f.toString() ).join( ';\n' );
