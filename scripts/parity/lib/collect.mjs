// In-page collectors for draft-live-walk.mjs. Every function here is passed to
// page.evaluate(), so each one is self-contained (no closures over module scope).

// Computed properties read for every element pair unless the pair names its own list.
export const DEFAULT_PROPS = [
	'display', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing',
	'text-transform', 'text-align', 'color', 'background-color', 'background-image', 'opacity',
	'border-top-width', 'border-top-style', 'border-top-color', 'border-bottom-width', 'border-bottom-color',
	'border-left-width', 'border-right-width', 'border-radius', 'box-shadow',
	'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
	'grid-template-columns', 'column-gap', 'row-gap', 'justify-content', 'align-items', 'object-fit', 'aspect-ratio', 'min-height', 'flex-grow',
	'border-left-color', 'border-right-color', 'text-shadow', 'transform', 'rotate', 'scale', 'translate', 'backdrop-filter',
	'outline-style', 'outline-width', 'outline-color', 'outline-offset',
	// The underline a visitor sees and an icon's colour: both read by collectPair, not from the element's own style.
	'text-decoration-line', 'text-decoration-color', 'text-decoration-thickness', 'text-underline-offset', 'icon-fill', 'icon-stroke',
	// A drawn line's weight and dash pattern (a dimension line, an outline icon), read from the same painted shape.
	'icon-stroke-width', 'icon-stroke-dasharray',
	// Where an absolutely or fixed positioned element sits (a label on a drawing, a decorative image); read only for those.
	'left', 'top',
	// Motion timings as ordinary rows (a setting can hold each), beside the motion rows' shorthand comparison.
	'transition-duration', 'transition-delay', 'transition-timing-function', 'animation-duration', 'animation-delay', 'animation-timing-function',
	// Context reads (CONTEXT_PROPS): read so an equivalence rule can judge `text-align: start|end` and a block container's
	// `justify-content`, never compared themselves.
	'direction', 'column-count', 'column-width',
];

// The DEFAULT_PROPS that are read for context only: the compare loops (compare.mjs::comparePair, ledger.mjs) never raise a
// row on them, and they stay in calibration's read key (computed-route lib/calibrate-props.mjs::READ_KEY).
export const CONTEXT_PROPS = new Set( [ 'direction', 'column-count', 'column-width' ] );

// Properties read on an element's ::before and ::after layers (a painted ring, an overlay ground), only where the layer
// paints (its content is not none). Rows carry `pseudo` and the layer's path is the element's path plus the pseudo,
// the key calibration gives the same layer (the route's calibration).
export const PSEUDO_PROPS = [ 'content', 'background-color', 'background-image', 'border-image-source', 'opacity', 'color', 'border-top-color', 'border-top-width', 'box-shadow', 'transform', 'width', 'height' ];

// Properties read at rest and again at the hover end state.
export const HOVER_PROPS = [ 'color', 'background-color', 'border-top-color', 'border-top-width', 'box-shadow', 'transform', 'scale', 'translate', 'rotate', 'opacity', 'text-decoration-line', 'text-decoration-color', 'filter' ];

// Properties read on the focused control after a real Tab key reaches it (the keyboard focus ring). A border colour is read
// with its side's width and style, so a colour on a side that paints no border can be judged as painting nothing.
export const FOCUS_PROPS = [ 'outline-style', 'outline-width', 'outline-color', 'outline-offset', 'box-shadow', 'background-color', 'color', 'text-decoration-line', 'border-bottom-color', 'border-bottom-width', 'border-bottom-style' ];

// Properties read on a pressed element (:active forced through the DevTools protocol, devtools.mjs::forcedPseudo): the
// press feedback a visitor sees (a button that sinks, darkens or loses its shadow). Read at rest and while pressed; each
// border colour with its side's width and style.
export const ACTIVE_PROPS = [ 'color', 'background-color', 'border-top-color', 'border-top-width', 'border-top-style', 'border-bottom-color', 'border-bottom-width', 'border-bottom-style', 'box-shadow', 'transform', 'scale', 'translate', 'rotate', 'opacity', 'filter', 'text-decoration-line', 'text-decoration-color', 'outline-style', 'outline-width', 'outline-color' ];

// The draft runtime's own name for a stamped element (data-dc-tpl), self-contained so it can be serialised into a page:
// `<chain>/<n>#<copy>`. The chain is the import hosts (.sc-host) from the document root to the element's nearest host:
// `Root`, then `<template name>@<host stamp>#<host copy>` for each nested import (the copy is the host's position among
// same-named hosts of its own parent host). The number restarts in every template, so a number alone is ambiguous; the
// copy is the element's position among same-numbered stamps of its nearest host, in document order.
export function tplKeyOf( e ) {
	const parentHost = ( x ) => ( x.parentElement ? x.parentElement.closest( '.sc-host' ) : null );
	const chainOf = ( host ) => {
		const parts = [];
		for ( let h = host; h; h = parentHost( h ) ) {
			const up = parentHost( h );
			const same = up ? [ ...up.querySelectorAll( '.sc-host' ) ].filter( ( x ) => parentHost( x ) === up && x.dataset.scName === h.dataset.scName && x.dataset.dcTpl === h.dataset.dcTpl ) : [];
			parts.unshift( up ? `${ h.dataset.scName }${ h.dataset.dcTpl ? `@${ h.dataset.dcTpl }` : '' }#${ same.indexOf( h ) }` : h.dataset.scName );
		}
		return parts.join( '>' );
	};
	const host = parentHost( e );
	const n = e.dataset.dcTpl;
	const copies = [ ...host.querySelectorAll( `[data-dc-tpl="${ n }"]` ) ].filter( ( x ) => parentHost( x ) === host );
	return `${ chainOf( host ) }/${ n }#${ copies.indexOf( e ) }`;
}

// Resolves a finder to one element inside the page. A finder is a CSS selector string,
// { text: 'regex source', within?: selector, tag?: selector } for the smallest visible
// element whose rendered text matches, { js: '(root) => element' } run in the page, or
// { tpl: '<chain>/<n>#<copy>', within?: selector } for the exact element the draft runtime stamped (tplKeyOf's key; the
// element is returned whether or not it shows, and `within` must contain it).
export function resolveFinder( finder ) {
	const visible = ( e ) => !! e && ( e.offsetParent !== null || getComputedStyle( e ).position === 'fixed' ) && e.getClientRects().length > 0;
	const scope = ( sel ) => ( sel ? document.querySelector( sel ) : document ) || document;
	if ( typeof finder === 'string' ) {
		return [ ...document.querySelectorAll( finder ) ].find( visible ) || null;
	}
	if ( finder.textRun ) {
		return [ ...document.querySelectorAll( finder.textRun.within ) ].find( visible ) || null;
	}
	if ( finder.group ) {
		return finder.group.paths.map( ( p ) => document.querySelector( p ) ).find( visible ) || null;
	}
	if ( finder.tpl ) {
		const m = /^(.+)\/(\d+)#(\d+)$/.exec( finder.tpl );
		if ( ! m ) {
			return null;
		}
		const parentHost = ( x ) => ( x.parentElement ? x.parentElement.closest( '.sc-host' ) : null );
		const parts = m[ 1 ].split( '>' );
		let host = [ ...document.querySelectorAll( '.sc-host' ) ].find( ( h ) => ! parentHost( h ) && h.dataset.scName === parts[ 0 ] ) || null;
		for ( const part of parts.slice( 1 ) ) {
			const p = /^(.*?)(?:@(\d+))?#(\d+)$/.exec( part );
			const owner = host;
			host = ! owner || ! p ? null : [ ...owner.querySelectorAll( '.sc-host' ) ].filter( ( h ) => parentHost( h ) === owner && h.dataset.scName === p[ 1 ] && ( undefined === p[ 2 ] || h.dataset.dcTpl === p[ 2 ] ) )[ Number( p[ 3 ] ) ] || null;
		}
		const el = host ? [ ...host.querySelectorAll( `[data-dc-tpl="${ m[ 2 ] }"]` ) ].filter( ( x ) => parentHost( x ) === host )[ Number( m[ 3 ] ) ] || null : null;
		return el && ( ! finder.within || document.querySelector( finder.within )?.contains( el ) ) ? el : null;
	}
	if ( finder.js ) {
		// eslint-disable-next-line no-new-func
		return new Function( 'root', `return (${ finder.js })(root);` )( scope( finder.within ) );
	}
	if ( finder.text ) {
		const re = new RegExp( finder.text, finder.flags ?? 'i' );
		// Rendered text (innerText) or source text (textContent): a label under
		// text-transform or split across inline elements matches either way.
		const norm = ( s ) => ( s || '' ).replace( /\s+/g, ' ' ).trim();
		const pool = [ ...scope( finder.within ).querySelectorAll( finder.tag || '*' ) ]
			.filter( ( e ) => visible( e ) && ( re.test( norm( e.innerText ) ) || re.test( norm( e.textContent ) ) ) );
		pool.sort( ( a, b ) => a.textContent.length - b.textContent.length );
		return pool[ finder.nth || 0 ] || null;
	}
	return null;
}

// Everything the comparison needs about one element pair, at rest. With a ref prefix (ref tracing,
// lib/ref-trace.mjs) it also returns `trace`: the element's ref, block root class and selector paths.
// in: [ finder, props, resolveSrc, refPrefix, traceSrc, pathSrc, paintSrc, pseudoProps, opts ]; paintSrc is paint.mjs::PAINT_SRC;
// pseudoProps (PSEUDO_PROPS, or null to skip) are read on the element's painting ::before and ::after layers. opts (the
// walker's, state-passes.mjs::readOpts): `others`, the finders of every other pair in the state on this side, which the
// paint walk never enters; `textOthers`, those that read text properties, whose elements own their text (an outer pair
// never reads an inner pair's label, paint.mjs::textCarrier; every other pair where absent); `paintPart`, read the paint properties from the
// element that paints them (paint.mjs::paintElement); `liveAt` ({ property: slot }, the live side of a generated pair), the
// part of the block each property's setting paints on (paint.mjs::partElement): a container's padding is read on its inner
// band. The text, layout and paint properties keep their own element, and a part the block does not print keeps the root's read
// (named in the result's `offPart`). `draftAt` ({ property: finder }, the draft side): the draft's own element for that part; the root's own
// values of those properties are in `rootStyles`. `layoutAt` (a finder,
// the draft side of a generated pair): the draft wrapper whose layout the block draws itself, where the layout properties are read.
export function collectPair( [ finder, props, resolveSrc, refPrefix, traceSrc, pathSrc, paintSrc, pseudoProps = null, opts = null ] ) {
	// eslint-disable-next-line no-new-func
	const resolve = new Function( `return (${ resolveSrc });` )();
	// eslint-disable-next-line no-new-func
	const { textCarrier, paintedDecoration, decoratedElement, layoutElement, textRun, groupBox, paintElement, iconShape, partElement, idleCentring, tplKeyOf } = new Function( `${ paintSrc }; return { textCarrier, paintedDecoration, decoratedElement, layoutElement, textRun, groupBox, paintElement, iconShape, partElement, idleCentring, tplKeyOf };` )();
	const el = resolve( finder );
	if ( ! el ) {
		return { missing: true };
	}
	// The elements the state's other pairs measure, shown or not (a hidden one's text paints nothing either way), less this
	// element: the paint walk never enters one (an enclosing pair's ground is its own), and text inside one that reads text
	// properties (`textOthers`, else every other pair) is that pair's.
	const ownedOf = ( list ) => new Set( ( list || [] ).map( ( f ) => resolve( f ) || ( 'string' === typeof f ? document.querySelector( f ) : null ) ).filter( ( o ) => o && o !== el ) );
	const owned = ownedOf( opts?.others );
	const textOwned = opts?.textOthers ? ownedOf( opts.textOthers ) : owned;
	const cs = getComputedStyle( el );
	const r = el.getBoundingClientRect();
	// Text properties come from the paint carrying most of the visible text (paint.mjs::textCarrier: a button's label span, not the button; a paragraph, not the bold words it opens with).
	const TEXT_PROPS = [ 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'color', 'text-shadow', 'text-wrap' ];
	// A text-run finder ({ textRun: { within, direct } }) measures the block's rendered text only: its extent and its paint.
	// A group finder ({ group: { paths } }) measures the union box of its elements only (no styles).
	const run = finder.textRun ? textRun( el, !! finder.textRun.direct, finder.textRun.match || null ) : ( finder.group ? groupBox( finder.group.paths ) : null );
	const textAt = run ? null : textCarrier( el, textOwned, true );
	const carrier = run ? run.carrier : ( textAt ? textAt.el : null );
	const ccs = carrier ? getComputedStyle( carrier ) : null;
	// Layout properties come from the element laying out the children (paint.mjs::LAYOUT_PROPS, layoutElement); a flex
	// or grid gap of `normal`, and any gap of an element not laying out with flex or grid (block flow ignores it), reads
	// as the 0 it paints.
	const LAYOUT = [ 'gap', 'row-gap', 'column-gap', 'flex-wrap', 'flex-direction', 'grid-template-columns', 'grid-template-rows', 'justify-content', 'align-items' ];
	// The draft runtime's keys of the text carrier and each stamped element between it and the pair's own (tplKeyOf), innermost first:
	// Solve reads a text row only against the element the origin map names for the live part, so an outer element's look is
	// never taken for an inner part's (computed-route/lib/solve-carrier.mjs::outerTextWidths).
	const textKeys = [];
	try {
		for ( let a = carrier; a && el.contains( a ); a = a.parentElement ) {
			a.dataset?.dcTpl && a.closest( '.sc-host' ) && textKeys.push( tplKeyOf( a ) );
			if ( a === el ) {
				break;
			}
		}
	} catch ( e ) {
		textKeys.length = 0;
	}
	// A split hero's draft lays its columns out in a wrapper the block dissolves: its layout is read there (`layoutAt`), where Fill
	// reads it, while the wrapper is drawn (computed-route lib/fill-host-wrappers.mjs::foldGrid).
	const wrapper = opts?.layoutAt ? resolve( opts.layoutAt ) : null;
	let layoutEl = layoutElement( wrapper?.getClientRects().length ? wrapper : el );
	// A width alternative stands for its node's root (Fill, lib/fill-read-alternates.mjs): the layout it reads is its own element's,
	// never a part of the node's (the menu's button) the single-child chain below it leads to (a part carries `data-fill-part`). The
	// layout is the nearest element above the outermost part on that chain that is no part itself: a plain wrapper between the
	// root and the part lays the part out, so its justify-content and gap are the root's.
	if ( el.hasAttribute?.( 'data-fill-layout-self' ) && layoutEl !== el ) {
		let outer = null;
		for ( let up = layoutEl; up && up !== el; up = up.parentElement ) {
			if ( up.hasAttribute?.( 'data-fill-part' ) ) {
				outer = up;
			}
		}
		if ( outer ) {
			layoutEl = outer.parentElement;
		}
	}
	const lcs = getComputedStyle( layoutEl );
	let layoutKey = null;
	try {
		layoutKey = layoutEl.dataset?.dcTpl && layoutEl.closest( '.sc-host' ) ? tplKeyOf( layoutEl ) : null;
	} catch ( e ) {
		layoutKey = null;
	}
	// The layout element's in-flow rendered items (`layoutChildren`): each child element with a box that is not absolutely
	// or fixed positioned, each painting ::before and ::after layer in flow (content not none, display not none), and each
	// run of painted text between them (a flex or grid container wraps it in one anonymous item). A display: contents
	// child has no box of its own: its children and its painting layers are the items. paint.mjs::layoutComparable and
	// computed-route lib/fill-prop.mjs::gapPaintsNothing judge a gap by it.
	let layoutChildren = 0;
	let inText = false;
	const itemBoxes = [];
	const layerItem = ( e, ps ) => {
		const s = getComputedStyle( e, ps );
		return ! [ 'none', 'normal', '' ].includes( s.content.trim() ) && 'none' !== s.display && ! /absolute|fixed/.test( s.position );
	};
	const countItems = ( box ) => {
		if ( layerItem( box, '::before' ) ) {
			layoutChildren += 1;
			inText = false;
		}
		for ( const k of box.childNodes ) {
			if ( 3 === k.nodeType ) {
				layoutChildren += k.textContent.trim() && ! inText ? 1 : 0;
				inText = inText || !! k.textContent.trim();
			} else if ( 1 === k.nodeType && 'contents' === getComputedStyle( k ).display ) {
				countItems( k );
			} else if ( 1 === k.nodeType && k.getClientRects().length && 'none' !== getComputedStyle( k ).display && ! /absolute|fixed/.test( getComputedStyle( k ).position ) ) {
				layoutChildren += 1;
				inText = false;
				itemBoxes.push( k.getBoundingClientRect() );
			}
		}
		if ( layerItem( box, '::after' ) ) {
			layoutChildren += 1;
			inText = false;
		}
	};
	countItems( layoutEl );
	// The flex lines the layout element's items fall on (`layoutLines`, a flex container only): a nowrap container has one, and a
	// wrapping one has as many as its items' cross-axis extents (the top and bottom of a row's items, the left and right of a
	// column's) form separate bands. computed-route lib/fill-prop.mjs::gapPaintsNothing judges a cross-axis gap by it.
	let layoutLines = null;
	if ( /(^|-)flex$/.test( lcs.display ) ) {
		const across = /^column/.test( lcs.flexDirection ) ? [ 'left', 'right' ] : [ 'top', 'bottom' ];
		let end = -Infinity;
		layoutLines = 0;
		if ( 'nowrap' === lcs.flexWrap ) {
			layoutLines = Math.min( 1, itemBoxes.length );
		} else {
			itemBoxes.slice().sort( ( a, b ) => a[ across[ 0 ] ] - b[ across[ 0 ] ] ).forEach( ( b ) => {
				if ( b[ across[ 0 ] ] >= end - 0.5 ) {
					layoutLines += 1;
					end = b[ across[ 1 ] ];
				} else {
					end = Math.max( end, b[ across[ 1 ] ] );
				}
			} );
		}
	}
	// What a box shows when it paints nothing (`passThrough`, GAP-CHECKLIST 31): `paints` when it paints a ground, image,
	// border, shadow, outline, filter, mask, clip-path, legacy `clip` (other than auto) or ::before/::after layer, clips (overflow not visible, paint
	// containment), is translucent (opacity below 1) or blends (mix-blend-mode not normal), or is a media or control
	// element; `self`, the box's own [ top, bottom, left, right ] on the page; `items`, each visible interactive descendant
	// (`interactive`: a link and a button show alike, so the draft's button nav and the clone's link nav are the same items), each in-flow text run (`text`) or rendered element holding no interactive descendant
	// (`other`) outside those, and each positioned descendant placed against the box or outside it (`placed`), as
	// [ top, bottom, left, right, kind ] on the page; `line`, per axis, the extent on that axis of the single-line
	// flex container on whose cross axis the box sits, the first ancestor holding more than the box, past wrappers whose
	// only rendered child is the box (or the wrapper below) and that paint nothing (null when that ancestor is no such
	// container or a wrapper paints). On a cross axis a box's size moves no sibling, so a box that paints nothing, whose
	// items and line keep their extent, shows nothing of its own size on that axis.
	const clear = ( c ) => /^(transparent|rgba\(\d+, \d+, \d+, 0\))$/.test( c );
	const layer = ( e, ps ) => {
		const s = getComputedStyle( e, ps );
		return ! [ 'none', 'normal', '' ].includes( s.content.trim() ) && 'none' !== s.display;
	};
	const paints = ( e ) => {
		const s = getComputedStyle( e );
		return /^(img|picture|video|canvas|svg|iframe|input|select|textarea)$/i.test( e.tagName ) || ! clear( s.backgroundColor ) || 'none' !== s.backgroundImage ||
			[ 'Top', 'Right', 'Bottom', 'Left' ].some( ( side ) => parseFloat( s[ `border${ side }Width` ] ) > 0 ) || 'none' !== s.boxShadow ||
			( 'none' !== s.outlineStyle && parseFloat( s.outlineWidth ) > 0 ) || 'none' !== s.filter || ( s.backdropFilter && 'none' !== s.backdropFilter ) ||
			'visible' !== s.overflowX || 'visible' !== s.overflowY || 'none' !== s.clipPath || ( !! s.clip && 'auto' !== s.clip ) || /\b(paint|content|strict)\b/.test( s.contain ) ||
			[ s.maskImage, s.webkitMaskBoxImageSource ].some( ( m ) => m && 'none' !== m ) || parseFloat( s.opacity ) < 1 ||
			'normal' !== s.mixBlendMode || layer( e, '::before' ) || layer( e, '::after' );
	};
	const passThrough = ( () => {
		const rect = ( e ) => {
			const b = e.getBoundingClientRect();
			return [ Math.round( b.top + window.scrollY ), Math.round( b.bottom + window.scrollY ), Math.round( b.left + window.scrollX ), Math.round( b.right + window.scrollX ) ];
		};
		const shown = ( e ) => e.getClientRects().length && 'none' !== getComputedStyle( e ).display && ! /absolute|fixed/.test( getComputedStyle( e ).position );
		const big = ( e ) => e.getBoundingClientRect().width > 2 && e.getBoundingClientRect().height > 2;
		const interactive = [ ...el.querySelectorAll( 'a[href], button, input, select, textarea, summary, [role="button"], [role="link"]' ) ].filter( ( e ) => e.getClientRects().length && big( e ) && 'hidden' !== getComputedStyle( e ).visibility );
		// A positioned descendant placed against the box or something outside it (an underline at the box's foot) can sit by
		// the box's own size, so each is an item too; one placed against an element inside the box (a link's own underline)
		// moves with that element.
		const placed = [ ...el.querySelectorAll( '*' ) ].filter( ( e ) => e.getClientRects().length && /absolute|fixed/.test( getComputedStyle( e ).position ) && ( ! e.offsetParent || e.offsetParent === el || ! el.contains( e.offsetParent ) ) );
		// Outside the interactive items, each text run and each in-flow element holding none of them is an item too (a
		// line of text beside the links, a spacer), walked down only through elements that hold an interactive item.
		const held = new Set();
		for ( const e of interactive ) {
			for ( let p = e.parentElement; p && p !== el && ! held.has( p ); p = p.parentElement ) {
				held.add( p );
			}
		}
		const kinds = new Map( interactive.map( ( e ) => [ e, 'interactive' ] ) );
		const runs = [];
		const walk = ( n ) => {
			for ( const k of n.childNodes ) {
				if ( 3 === k.nodeType && k.textContent.trim() ) {
					const r = document.createRange();
					r.selectNodeContents( k );
					const b = r.getBoundingClientRect();
					if ( b.width > 0 && b.height > 0 ) {
						runs.push( [ Math.round( b.top + window.scrollY ), Math.round( b.bottom + window.scrollY ), Math.round( b.left + window.scrollX ), Math.round( b.right + window.scrollX ), 'text' ] );
					}
				} else if ( 1 === k.nodeType && ! kinds.has( k ) && shown( k ) && 'hidden' !== getComputedStyle( k ).visibility ) {
					if ( held.has( k ) ) {
						walk( k );
					} else if ( big( k ) ) {
						kinds.set( k, 'other' );
					}
				}
			}
		};
		walk( el );
		for ( const e of placed ) {
			if ( ! kinds.has( e ) ) {
				kinds.set( e, 'placed' );
			}
		}
		const items = [ ...[ ...kinds ].map( ( [ e, kind ] ) => [ ...rect( e ), kind ] ), ...runs ];
		// The box is its parent's only rendered child (a parent's ::before/::after layer is paint, `paints`).
		const only = ( e ) => {
			const p = e.parentElement;
			return [ ...p.childNodes ].every( ( k ) => k === e || ( 3 === k.nodeType ? ! k.textContent.trim() : 1 !== k.nodeType || ! k.getClientRects().length ) );
		};
		const line = ( axis ) => {
			let cur = el;
			for ( let i = 0; i < 8 && cur.parentElement && cur.parentElement !== document.documentElement; i++ ) {
				const p = cur.parentElement;
				if ( only( cur ) && ! paints( p ) ) {
					cur = p;
					continue;
				}
				const s = getComputedStyle( p );
				const row = /^row/.test( s.flexDirection );
				if ( ! /flex$/.test( s.display ) || 'nowrap' !== s.flexWrap || ( 'h' === axis ) !== row ) {
					return null;
				}
				const [ t, b, l, r ] = rect( p );
				return 'h' === axis ? [ t, b ] : [ l, r ];
			}
			return null;
		};
		return { paints: paints( el ), self: rect( el ), items, line: { h: line( 'h' ), w: line( 'w' ) } };
	} )();
	// Paint properties come from the element painting the ground, shape and border (paint.mjs::PAINT_PROPS, paintElement).
	const PAINT = [ 'background-color', 'background-image', 'border-radius', 'box-shadow', 'border-top-width', 'border-top-style', 'border-top-color', 'border-bottom-width', 'border-bottom-color', 'border-left-width', 'border-right-width', 'border-left-color', 'border-right-color' ];
	const paintEl = opts?.paintPart && ! run ? paintElement( el, owned ) : el;
	const pcs = getComputedStyle( paintEl );
	// Colours reported as oklab()/color() (colour-mix, relative colours) go through a
	// canvas, which always hands back #rrggbb or rgba(), so both sides compare in sRGB.
	const ctx = document.createElement( 'canvas' ).getContext( '2d' );
	const srgb = ( v ) => {
		if ( ! /^(oklab|oklch|lab|lch|color)\(/.test( v ) ) {
			return v;
		}
		ctx.fillStyle = '#000';
		ctx.fillStyle = v;
		const f = ctx.fillStyle;
		if ( f.startsWith( '#' ) ) {
			const n = parseInt( f.slice( 1 ), 16 );
			return `rgb(${ ( n >> 16 ) & 255 }, ${ ( n >> 8 ) & 255 }, ${ n & 255 })`;
		}
		return f;
	};
	const onPart = Object.entries( run ? {} : opts?.liveAt || opts?.draftAt || {} )
		.filter( ( [ p ] ) => props.includes( p ) && ! [ ...TEXT_PROPS, ...LAYOUT, ...PAINT ].includes( p ) )
		.map( ( [ p, at ] ) => [ p, opts.liveAt ? partElement( el, at, refPrefix ) : resolve( at ) ] );
	const parts = Object.fromEntries( onPart.filter( ( [ , e ] ) => e ) );
	const offPart = opts?.liveAt ? onPart.filter( ( [ , e ] ) => ! e ).map( ( [ p ] ) => p ) : [];
	// `text-wrap` is inherited by every word inside the element it is set on, and a setting holds it on the whole element: the
	// words' value stands for the element only where every word drawn in it wraps alike (a row of cards whose one label never
	// breaks is not a row that never breaks). Symbols (a tick before a line) wrap nothing.
	const wrapsAlike = () => {
		const seen = new Set();
		const walker = document.createTreeWalker( el, NodeFilter.SHOW_TEXT );
		const range = document.createRange();
		for ( let n = walker.nextNode(); n; n = walker.nextNode() ) {
			if ( /[\p{L}\p{N}]/u.test( n.data ) ) {
				range.selectNodeContents( n );
				range.getClientRects().length && seen.add( getComputedStyle( n.parentElement ).getPropertyValue( 'text-wrap' ) );
			}
		}
		return seen.size < 2;
	};
	const styles = {};
	for ( const p of run ? props.filter( ( x ) => ! finder.group && TEXT_PROPS.includes( x ) ) : props ) {
		const src = TEXT_PROPS.includes( p ) ? ( 'text-wrap' === p && ! run && ! wrapsAlike() ? cs : ccs ) : ( LAYOUT.includes( p ) ? lcs : ( PAINT.includes( p ) ? pcs : ( parts[ p ] ? getComputedStyle( parts[ p ] ) : cs ) ) );
		if ( src && ! /^icon-/.test( p ) ) {
			const v = src.getPropertyValue( p ).trim();
			styles[ p ] = /color$/.test( p ) ? srgb( v ) : ( /gap$/.test( p ) && ( 'normal' === v || ! /(^|-)(flex|grid)$/.test( lcs.display ) ) ? '0px' : v );
		}
	}
	// How a picture fills its box is a picture's look alone: every element computes an `object-fit`, and on any other it paints nothing.
	if ( 'object-fit' in styles && ! /^(img|video|canvas|iframe|object|embed)$/.test( ( parts[ 'object-fit' ] || el ).localName ) ) {
		delete styles[ 'object-fit' ];
	}
	// A centred alignment that paints nothing in the draft (paint.mjs::idleCentring). `opts.idleCentre` 'unread' (Fill's own read): no
	// alignment is read, so none is written; true (a comparing read): it reads as the start edge, which is how it paints.
	if ( opts?.idleCentre && /center$/.test( styles[ 'text-align' ] || '' ) && idleCentring( carrier || el ) ) {
		if ( 'unread' === opts.idleCentre ) {
			delete styles[ 'text-align' ];
		} else {
			styles[ 'text-align' ] = 'start';
		}
	}
	// The starting flex-shrink that squeezes nothing in the draft (no flex row or column to squeeze it, or room for every item)
	// paints nothing: the draft states none. Proved on the page, then put back exactly (`opts.idleShrink`).
	if ( opts?.idleShrink && '1' === styles[ 'flex-shrink' ] ) {
		const item = parts[ 'flex-shrink' ] || el;
		let holder = item.parentElement;
		while ( holder?.parentElement && 'contents' === getComputedStyle( holder ).display ) {
			holder = holder.parentElement;
		}
		let squeezed = false;
		if ( holder && /(^|-)flex$/.test( getComputedStyle( holder ).display ) ) {
			const boxes = () => [ item, ...holder.children ].flatMap( ( e ) => {
				const b = e.getBoundingClientRect();
				return [ b.x, b.y, b.width, b.height ];
			} );
			const attr = item.getAttribute( 'style' );
			const before = boxes();
			item.style.setProperty( 'transition', 'none', 'important' );
			item.style.setProperty( 'flex-shrink', '0', 'important' );
			squeezed = boxes().some( ( v, i ) => Math.abs( v - before[ i ] ) > 0.5 );
			item.style.setProperty( 'flex-shrink', '1', 'important' );
			item.getBoundingClientRect();
			if ( null === attr ) {
				item.removeAttribute( 'style' );
			} else {
				item.setAttribute( 'style', attr );
			}
		}
		if ( ! squeezed ) {
			delete styles[ 'flex-shrink' ];
		}
	}
	// An offset means something only on a box taken out of flow; in flow, the flow-position rows cover where it sits.
	if ( ! [ 'absolute', 'fixed' ].includes( cs.position ) ) {
		delete styles.left;
		delete styles.top;
	}
	if ( ! finder.group && props.includes( 'text-decoration-line' ) ) {
		const deco = paintedDecoration( carrier || el );
		styles[ 'text-decoration-line' ] = deco ? deco.textDecorationLine : 'none';
		styles[ 'text-decoration-color' ] = deco ? srgb( deco.textDecorationColor ) : 'none';
		styles[ 'text-decoration-thickness' ] = deco ? deco.textDecorationThickness : 'none';
		styles[ 'text-underline-offset' ] = deco ? deco.textUnderlineOffset : 'none';
	}
	// An icon's colour: the first painted shape of the pair's svg (or the svg the pair is).
	// `line-height: normal` is the font's own line height: compared as the pixels it paints (a one-line probe in the
	// carrier's font), so a draft's `normal` and a live number compare like for like and a numeric setting can match it.
	// The probe holds the first line of text of the box whose line the carrier sits on (the nearest ancestor of the carrier that is
	// not inline, within the pair's element), so a glyph the font lacks (an arrow, a symbol, an emoji) in the carrier or beside it
	// takes the fallback font's taller line box as it does on the page; a box with no painted text probes 'Hg'.
	if ( 'normal' === styles[ 'line-height' ] && ccs ) {
		const firstLine = ( root ) => {
			const range = document.createRange();
			const walker = document.createTreeWalker( root, NodeFilter.SHOW_TEXT );
			let text = '';
			let bottom = -Infinity;
			for ( let node = walker.nextNode(); node && text.length < 400; node = walker.nextNode() ) {
				for ( let i = 0; i < node.data.length && text.length < 400; i++ ) {
					range.setStart( node, i );
					range.setEnd( node, i + 1 );
					const box = range.getClientRects()[ 0 ];
					if ( ! box || ( ! box.width && ! box.height ) ) {
						continue;
					}
					if ( text && box.top >= bottom - 0.5 ) {
						return text;
					}
					bottom = Math.max( bottom, box.bottom );
					text += node.data[ i ];
				}
			}
			return text;
		};
		const probe = document.createElement( 'div' );
		let lineBox = carrier || el;
		while ( lineBox !== el && lineBox.parentElement && [ 'inline', 'contents' ].includes( getComputedStyle( lineBox ).display ) ) {
			lineBox = lineBox.parentElement;
		}
		probe.textContent = firstLine( lineBox ).trim() || 'Hg';
		probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;line-height:normal;text-transform:${ ccs.textTransform };font:${ ccs.font };`;
		document.body.appendChild( probe );
		styles[ 'line-height' ] = `${ Math.round( probe.getBoundingClientRect().height * 100 ) / 100 }px`;
		probe.remove();
	}
	// An icon: the svg the pair is, or the one painted svg it contains (a container holding several reads no icon at all:
	// the first in document order would be a different icon on each side). The first painted shape of that svg gives its
	// colour; the svg's box its size. `iconKind` says what paints the icon (svg, glyph, dashicon, or null for no icon) and
	// `icon-colour` is the one colour of it whatever the kind: an svg's fill (else stroke), a glyph's text colour.
	let iconEl = null;
	let iconKind = null;
	if ( ! run && props.includes( 'icon-fill' ) ) {
		const icon = iconShape( el );
		const svg = icon ? icon.svg : null;
		const shape = icon ? icon.shape : null;
		if ( shape ) {
			const ss = getComputedStyle( shape );
			styles[ 'icon-fill' ] = 'none' === ss.fill ? 'none' : srgb( ss.fill );
			styles[ 'icon-stroke' ] = 'none' === ss.stroke ? 'none' : srgb( ss.stroke );
			styles[ 'icon-stroke-width' ] = 'none' === ss.stroke ? 'none' : ss.strokeWidth;
			styles[ 'icon-stroke-dasharray' ] = 'none' === ss.stroke ? 'none' : ss.strokeDasharray;
			styles[ 'icon-colour' ] = 'none' !== ss.fill ? srgb( ss.fill ) : ( 'none' !== ss.stroke ? srgb( ss.stroke ) : 'none' );
			const sb = svg.getBoundingClientRect();
			styles[ 'icon-width' ] = `${ Math.round( sb.width * 100 ) / 100 }px`;
			styles[ 'icon-height' ] = `${ Math.round( sb.height * 100 ) / 100 }px`;
			iconEl = svg;
			iconKind = 'svg';
		} else if ( ! svg ) {
			// A font icon: one non-alphanumeric grapheme (an emoji, a plus sign) in an icon context, so a stand-alone bullet
			// separator stays text; or a dashicon, whose glyph is a ::before and leaves no text.
			const word = ( el.textContent || '' ).trim();
			const graphemes = word ? [ ...new Intl.Segmenter( undefined, { granularity: 'grapheme' } ).segment( word ) ].length : 0;
			const iconContext = !! el.closest( '[class*="__icon"], [class*="sgs-icon"], button, summary' ) || !! el.querySelector( '[class*="__icon"], [class*="sgs-icon"]' );
			if ( 1 === graphemes && ! /[\p{L}\p{N}]/u.test( word ) && iconContext ) {
				iconKind = 'glyph';
				styles[ 'icon-colour' ] = srgb( ( ccs || cs ).color );
			} else if ( ! word && ( el.matches( '.dashicons, [class*="dashicons-"]' ) || el.querySelector( '.dashicons, [class*="dashicons-"]' ) ) ) {
				iconKind = 'dashicon';
				styles[ 'icon-colour' ] = srgb( cs.color );
			}
		}
	}
	// Keyframes compared by content, so a namespaced name (sgs-x-pop) matches the draft's (pop); a name with no readable
	// rules reads as `unresolved` whatever its name (the name is an identity, not a painted output).
	const keyframes = ( name ) => {
		if ( ! name || name === 'none' ) {
			return 'none';
		}
		for ( const sheet of document.styleSheets ) {
			let rules = [];
			try {
				rules = [ ...sheet.cssRules ];
			} catch {
				continue;
			}
			const kf = rules.find( ( x ) => x.type === CSSRule.KEYFRAMES_RULE && x.name === name );
			if ( kf ) {
				return [ ...kf.cssRules ].map( ( k ) => `${ k.keyText }{${ k.style.cssText.replace( /\s+/g, '' ).split( ';' ).filter( Boolean ).sort().join( ';' ) }}` ).join( '' );
			}
		}
		return 'unresolved';
	};
	// The element's painting pseudo layers: { '::before': { prop: value } }, absent where content is none or the layer is
	// display:none (a connector line a list layout switches off generates no box and paints nothing).
	const pseudo = {};
	for ( const ps of run || ! pseudoProps ? [] : [ '::before', '::after' ] ) {
		const pcs = getComputedStyle( el, ps );
		if ( ! [ 'none', 'normal', '' ].includes( pcs.getPropertyValue( 'content' ).trim() ) && 'none' !== pcs.getPropertyValue( 'display' ).trim() ) {
			pseudo[ ps ] = Object.fromEntries( pseudoProps.map( ( p ) => [ p, /color$/.test( p ) ? srgb( pcs.getPropertyValue( p ).trim() ) : pcs.getPropertyValue( p ).trim() ] ) );
		}
	}
	// Properties an infinite animation drives on this element (a marquee's transform): they have no resting value, so the
	// comparison leaves them out (compare.mjs::comparePair). Only the properties the animation's keyframes name.
	const loops = [ ...new Set( el.getAnimations().filter( ( a ) => Infinity === a.effect?.getTiming?.().iterations )
		.flatMap( ( a ) => a.effect.getKeyframes().flatMap( ( k ) => Object.keys( k ) ) )
		.filter( ( k ) => ! [ 'offset', 'easing', 'composite', 'computedOffset' ].includes( k ) )
		.map( ( k ) => ( 'cssFloat' === k ? 'float' : k.replace( /[A-Z]/g, ( c ) => `-${ c.toLowerCase() }` ) ) ) ) ].sort();
	let trace;
	if ( refPrefix ) {
		// eslint-disable-next-line no-new-func
		trace = new Function( `return (${ traceSrc });` )()( el, carrier, refPrefix, pathSrc, layoutEl, iconEl, finder.group ? null : decoratedElement( carrier || el ), paintEl, parts );
	}
	// The words the element paints: innerText without visually hidden text (a screen-reader link name clipped to nothing,
	// auto-collect.mjs::collectAuto's srOnly test). An element that paints no words is named by its aria-label, else
	// by that hidden text, so an icon-only link still compares by its name.
	const srOnly = ( a ) => {
		const b = a.getBoundingClientRect();
		const s = getComputedStyle( a );
		return ( 'absolute' === s.position && b.width <= 2 && b.height <= 2 && 'visible' !== s.overflow ) || /rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test( s.clip ) || /inset\(50%\)/.test( s.clipPath );
	};
	const hiddenEls = [ ...el.querySelectorAll( '*' ) ].filter( srOnly );
	let paintedText = el.innerText || '';
	for ( const h of hiddenEls ) {
		const t = ( h.innerText || h.textContent || '' ).trim();
		if ( t ) {
			paintedText = paintedText.replace( t, ' ' );
		}
	}
	const hiddenText = hiddenEls.map( ( h ) => h.textContent || '' ).join( ' ' );
	// What the element shows besides the state's other pairs inside it (`bare`, GAP-CHECKLIST 38): `nested`, the names
	// (opts.names, beside opts.others) of the other pairs whose element lies inside this one, and `own`, whether anything
	// else inside it shows: a painted text run (not under visibility: hidden), a shown element holding none of those pairs
	// (not visually hidden), or an element around one of them that paints (`paints`, the passThrough test). A box that
	// generates nothing itself but can hold what shows, `display: contents` (no client rects) or `visibility: hidden` (a
	// descendant can be `visibility: visible`), is walked into; only `display: none` ends the walk. Null where no other
	// pair lies inside, and for a text run or a group.
	const bare = ( () => {
		if ( run || ! opts?.names ) {
			return null;
		}
		const mine = new Map();
		( opts.others || [] ).forEach( ( f, i ) => {
			const o = resolve( f );
			if ( o && o !== el && el.contains( o ) ) {
				mine.set( o, opts.names[ i ] );
			}
		} );
		if ( ! mine.size ) {
			return null;
		}
		const shows = ( e ) => e.getClientRects().length > 0 && 'none' !== getComputedStyle( e ).display && 'hidden' !== getComputedStyle( e ).visibility && ! srOnly( e );
		let own = false;
		const walk = ( n ) => {
			for ( const k of n.childNodes ) {
				if ( own ) {
					return;
				}
				if ( 3 === k.nodeType && k.textContent.trim() && 'visible' === getComputedStyle( n ).visibility ) {
					const rg = document.createRange();
					rg.selectNodeContents( k );
					const b = rg.getBoundingClientRect();
					own = b.width > 0 && b.height > 0;
				} else if ( 1 === k.nodeType && ! mine.has( k ) ) {
					const ks = getComputedStyle( k );
					if ( 'none' === ks.display ) {
						continue;
					}
					const holds = [ ...mine.keys() ].some( ( o ) => k.contains( o ) );
					if ( ! holds && 'contents' !== ks.display && 'visible' === ks.visibility ) {
						own = shows( k );
					} else if ( holds ? paints( k ) : layer( k, '::before' ) || layer( k, '::after' ) ) {
						own = true;
					} else {
						walk( k );
					}
				}
			}
		};
		walk( el );
		return { own, nested: [ ...new Set( mine.values() ) ] };
	} )();
	// What an element holding no text shows (`textless`, GAP-CHECKLIST 35): the evidence that a text property read on it
	// in a state (its own colour, the state passes' fallback where there is no text carrier) paints nothing. `svg`: its
	// one painted svg (paint.mjs::iconShape, the svg the state passes' icon read judges) and nothing else; `replaced`: one
	// or more replaced elements (img, picture, video, canvas) and nothing else; `other`: anything else (nothing at all
	// included), which a colour or a font size can reach (a rendered element that paints, such as burger bars drawn with `background: currentColor`, a
	// painted ::before or ::after on the element or inside it, two svgs, an svg beside an image). A wrapper that paints
	// nothing (`paints`), a `display: contents` or `visibility: hidden` box and a visually hidden element are passed
	// through (their descendants still count); a `display: none` one shows nothing. Null for a text run, a group, or an
	// element holding text (`textFrom` not `none`).
	const textless = ( () => {
		if ( run || textAt ) {
			return null;
		}
		const tag = ( e ) => e.tagName.toLowerCase();
		const REPLACED = /^(img|picture|video|canvas)$/;
		const svgShown = ( e ) => e.getClientRects().length > 0 && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0 && 'visible' === getComputedStyle( e ).visibility;
		const iconSvg = iconShape( el )?.svg || null;
		if ( 'svg' === tag( el ) ) {
			return iconSvg === el ? 'svg' : 'other';
		}
		if ( REPLACED.test( tag( el ) ) ) {
			return 'replaced';
		}
		if ( layer( el, '::before' ) || layer( el, '::after' ) ) {
			return 'other';
		}
		let [ svgs, replaced, other ] = [ 0, 0, false ];
		const walk = ( n ) => {
			for ( const k of n.children ) {
				const ks = getComputedStyle( k );
				if ( other || 'none' === ks.display ) {
					continue;
				}
				if ( 'svg' === tag( k ) ) {
					svgs += svgShown( k ) ? 1 : 0;
				} else if ( REPLACED.test( tag( k ) ) ) {
					replaced += k.getClientRects().length > 0 && 'visible' === ks.visibility ? 1 : 0;
				} else if ( layer( k, '::before' ) || layer( k, '::after' ) || ( 'contents' !== ks.display && 'visible' === ks.visibility && ! srOnly( k ) && paints( k ) ) ) {
					other = true;
				} else {
					walk( k );
				}
			}
		};
		walk( el );
		if ( other || ( svgs && replaced ) ) {
			return 'other';
		}
		if ( 1 === svgs ) {
			return iconSvg ? 'svg' : 'other';
		}
		return ! svgs && replaced ? 'replaced' : 'other';
	} )();
	// The one image this element is or holds (its painted address, alt and natural size), for the image check.
	// Whether each side margin of the element shows anything beyond the element's own place (its x and width, read with its
	// box): with that margin at 0, does any other box or line of text move or change size (a neighbour pushed, a
	// shrink-to-fit parent widened)? Proved on the page, then put back exactly. Not read where the margin is an inner part's,
	// whose own place is in no record.
	const movesOthers = ( prop ) => {
		const watched = [];
		const texts = [];
		const parent = el.parentElement;
		if ( ! parent ) {
			return true;
		}
		for ( const e of [ parent, ...parent.querySelectorAll( '*' ) ] ) {
			if ( ! el.contains( e ) ) {
				watched.push( e );
				texts.push( ...[ ...e.childNodes ].filter( ( t ) => 3 === t.nodeType && t.textContent.trim() ) );
			}
		}
		for ( let below = parent, a = parent.parentElement; a; below = a, a = a.parentElement ) {
			watched.push( a, ...[ ...a.children ].filter( ( c ) => c !== below ) );
		}
		const places = () => [
			...watched.flatMap( ( e ) => {
				const b = e.getBoundingClientRect();
				return [ b.x, b.y, b.width, b.height ];
			} ),
			...texts.flatMap( ( t ) => {
				const range = document.createRange();
				range.selectNodeContents( t );
				return [ ...range.getClientRects() ].flatMap( ( b ) => [ b.x, b.y, b.width, b.height ] );
			} ),
		];
		const attr = el.getAttribute( 'style' );
		const keep = el.style.getPropertyValue( prop );
		const priority = el.style.getPropertyPriority( prop );
		const before = places();
		el.style.setProperty( 'transition', 'none', 'important' );
		el.style.setProperty( prop, '0px', 'important' );
		const without = places();
		// The value goes back while transitions are still off, so none starts.
		keep ? el.style.setProperty( prop, keep, priority ) : el.style.removeProperty( prop );
		el.getBoundingClientRect();
		null === attr ? el.removeAttribute( 'style' ) : el.setAttribute( 'style', attr );
		return before.length !== without.length || before.some( ( v, i ) => Math.abs( v - without[ i ] ) > 0.5 );
	};
	const marginShows = Object.fromEntries( props.filter( ( p ) => ! run && ( 'margin-left' === p || 'margin-right' === p ) && ( ! parts[ p ] || parts[ p ] === el ) )
		.map( ( p ) => [ p, '0px' !== cs.getPropertyValue( p ) && movesOthers( p ) ] ) );
	const imgEl = el.matches( 'img' ) ? el : ( 1 === el.querySelectorAll( 'img' ).length ? el.querySelector( 'img' ) : null );
	return {
		trace,
		...( offPart.length ? { offPart } : {} ),
		...( opts?.draftAt && Object.keys( parts ).length ? { rootStyles: Object.fromEntries( Object.keys( parts ).map( ( p ) => [ p, cs.getPropertyValue( p ).trim() ] ) ) } : {} ),
		...( Object.keys( marginShows ).length ? { marginShows } : {} ),
		// Words cut with "…", or a button label shrunk to fit them (text-shrink.mjs).
		...( 'ellipsis' === ccs?.textOverflow && carrier.scrollWidth > carrier.clientWidth ? { cut: true } : {} ),
		...( carrier?.closest( '[data-sgs-fitted]' ) ? { fit: carrier.closest( '[data-sgs-text-fit]' )?.getAttribute( 'data-sgs-text-fit' ) } : {} ),
		img: imgEl ? { src: imgEl.currentSrc || imgEl.getAttribute( 'src' ) || '', alt: imgEl.getAttribute( 'alt' ), w: imgEl.naturalWidth, h: imgEl.naturalHeight } : null,
		text: ( paintedText.trim() || el.getAttribute( 'aria-label' ) || hiddenText ).replace( /\s+/g, ' ' ).trim().slice( 0, 400 ),
		keyframes: cs.animationName.split( ',' ).every( ( n ) => 'none' === n.trim() ) ? 'none' : cs.animationName.split( ',' ).map( ( n ) => keyframes( n.trim() ) ).join( ' | ' ),
		box: run ? run.box : { x: Math.round( r.x ), y: Math.round( r.y + window.scrollY ), w: Math.round( r.width ), h: Math.round( r.height ) },
		// The painting element's own size (opts.paintPart): a 20px dot inside a 44px link is not a 44px disc, whatever its
		// colour and radius. `own` when the pair's element paints itself (its box rows already say its size).
		...( opts?.paintPart && ! run ? { paintBox: { w: Math.round( paintEl.getBoundingClientRect().width ), h: Math.round( paintEl.getBoundingClientRect().height ), own: paintEl === el } } : {} ),
		// A text run's rows (paint.mjs::textRun): compared as the spacing between them.
		...( run?.rows ? { rows: run.rows } : {} ),
		styles,
		// The point the pose turns and scales about (compared inside the pose, transform.mjs::effectiveMatrix).
		...( ! run && props.includes( 'transform' ) ? { origin: cs.transformOrigin } : {} ),
		iconKind,
		loops,
		pseudo,
		layoutDisplay: lcs.display,
		layoutChildren,
		...( null === layoutLines ? {} : { layoutLines } ),
		// The draft runtime's key of the element that lays the children out (tplKeyOf), when it is a stamped draft element: Solve
		// compares a layout row's draft with the live part only where this is the element the origin map names for that part.
		...( layoutKey ? { layoutKey } : {} ),
		...( textKeys.length ? { textKeys } : {} ),
		// The words of the element the text properties were read on: Solve compares two sides' text look only where they hold
		// like words (computed-route/lib/solve-carrier.mjs::otherWordWidths).
		...( carrier ? { carrierText: String( carrier.innerText ?? carrier.textContent ).replace( /\s+/g, ' ' ).trim().slice( 0, 200 ) } : {} ),
		...( run ? {} : { passThrough } ),
		...( bare ? { bare } : {} ),
		// Where the text properties were read (paint.mjs::textCarrier): `own` text the pair holds or lays out itself,
		// `nested` text in a nested block no pair measures inside a pair holding another pair, `none` no text.
		...( run ? {} : { textFrom: textAt ? ( textAt.nested ? 'nested' : 'own' ) : 'none' } ),
		...( textless ? { textless } : {} ),
		tag: el.tagName.toLowerCase(),
		motion: {
			animation: cs.animationName.split( ',' ).every( ( n ) => 'none' === n.trim() ) ? 'none' : `${ cs.animationDuration } ${ cs.animationTimingFunction } ${ cs.animationDelay } ${ cs.animationIterationCount } ${ cs.animationFillMode }`,
			transition: cs.transitionProperty === 'all' && cs.transitionDuration === '0s' ? 'none' : cs.transition.replace( /\s+/g, ' ' ),
		},
	};
}

// The animations and transitions running on a pair's element right after a state's
// action (a price "pop", a step "rise"); read about 60ms after the click.
export function collectRunning( [ finder, resolveSrc ] ) {
	// eslint-disable-next-line no-new-func
	const resolve = new Function( `return (${ resolveSrc });` )();
	const el = resolve( finder );
	if ( ! el ) {
		return null;
	}
	return el.getAnimations().map( ( a ) => {
		const t = a.effect?.getTiming?.() || {};
		// Kind and timing only: animation names are compared through their keyframes.
		return `${ a.transitionProperty ? 'transition ' + a.transitionProperty : 'animation' } ${ t.duration }ms ${ t.easing || '' }`.trim();
	} ).sort();
}

// Centre of a pair's element in viewport coordinates, scrolled into view first.
export function centreOf( [ finder, resolveSrc ] ) {
	// eslint-disable-next-line no-new-func
	const resolve = new Function( `return (${ resolveSrc });` )();
	const el = resolve( finder );
	if ( ! el ) {
		return null;
	}
	// Instant: a site with smooth scrolling would still be moving when the rect is read.
	el.scrollIntoView( { block: 'center', inline: 'nearest', behavior: 'instant' } );
	const r = el.getBoundingClientRect();
	return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

// Where a real pointer must go to hover a pair's element, in viewport coordinates, scrolled into view first: the centre of
// the element's rect intersected with the viewport (a marquee track far wider than the screen has its raw centre off it, and
// a pointer there never fires mouseenter), checked with elementFromPoint to land on the element or something inside it.
// A few points of the visible part are tried when the centre is covered. Returns null when the element is missing,
// { unreached: true } when it exists but no visible point of it can take a pointer (never read that as a hover that
// changed nothing), else { x, y, clamped } (clamped: the point is not the raw rect's centre).
// With `paintSrc` and `opts` (the ones hoverStyles takes) the pointer goes to the element painting the text that hoverStyles reads
// when that is a strict descendant of the element and a visible point of it takes a pointer: a grid of date circles read at
// the circle's colour would otherwise be hovered on a column that never touched the circle, and the hover row would be the
// circle's resting colour. The element is still hovered (the carrier lies inside it); where no point reaches the carrier the
// pointer goes to the element as before.
export function hoverPointOf( [ finder, resolveSrc, paintSrc = null, opts = null ] ) {
	// eslint-disable-next-line no-new-func
	const resolve = new Function( `return (${ resolveSrc });` )();
	const el = resolve( finder );
	if ( ! el ) {
		return null;
	}
	const reach = ( target, root ) => {
		const r = target.getBoundingClientRect();
		const left = Math.max( r.left, 0 );
		const right = Math.min( r.right, document.documentElement.clientWidth );
		const top = Math.max( r.top, 0 );
		const bottom = Math.min( r.bottom, document.documentElement.clientHeight );
		if ( right <= left || bottom <= top ) {
			return null;
		}
		for ( const [ fx, fy ] of [ [ 0.5, 0.5 ], [ 0.25, 0.5 ], [ 0.75, 0.5 ], [ 0.5, 0.25 ], [ 0.5, 0.75 ], [ 0.25, 0.25 ], [ 0.75, 0.25 ], [ 0.25, 0.75 ], [ 0.75, 0.75 ] ] ) {
			const x = left + ( right - left ) * fx;
			const y = top + ( bottom - top ) * fy;
			const hit = document.elementFromPoint( x, y );
			if ( hit && ( hit === root || root.contains( hit ) ) ) {
				return { x, y, clamped: x !== r.x + r.width / 2 || y !== r.y + r.height / 2 };
			}
		}
		return null;
	};
	if ( paintSrc ) {
		// eslint-disable-next-line no-new-func
		const { textCarrier } = new Function( `${ paintSrc }; return { textCarrier };` )();
		const ownedOf = ( list ) => new Set( ( list || [] ).map( ( f ) => resolve( f ) || ( 'string' === typeof f ? document.querySelector( f ) : null ) ).filter( ( o ) => o && o !== el ) );
		const carrier = textCarrier( el, opts?.textOthers ? ownedOf( opts.textOthers ) : ownedOf( opts?.others ) );
		if ( carrier && carrier !== el && el.contains( carrier ) ) {
			carrier.scrollIntoView( { block: 'center', inline: 'nearest', behavior: 'instant' } );
			const onCarrier = reach( carrier, carrier );
			if ( onCarrier ) {
				return onCarrier;
			}
		}
	}
	el.scrollIntoView( { block: 'center', inline: 'nearest', behavior: 'instant' } );
	const r = el.getBoundingClientRect();
	const left = Math.max( r.left, 0 );
	const right = Math.min( r.right, document.documentElement.clientWidth );
	const top = Math.max( r.top, 0 );
	const bottom = Math.min( r.bottom, document.documentElement.clientHeight );
	if ( right <= left || bottom <= top ) {
		return { unreached: true };
	}
	const raw = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
	for ( const [ fx, fy ] of [ [ 0.5, 0.5 ], [ 0.25, 0.5 ], [ 0.75, 0.5 ], [ 0.5, 0.25 ], [ 0.5, 0.75 ], [ 0.25, 0.25 ], [ 0.75, 0.25 ], [ 0.25, 0.75 ], [ 0.75, 0.75 ] ] ) {
		const x = left + ( right - left ) * fx;
		const y = top + ( bottom - top ) * fy;
		const hit = document.elementFromPoint( x, y );
		if ( hit && ( hit === el || el.contains( hit ) ) ) {
			return { x, y, clamped: x !== raw.x || y !== raw.y };
		}
	}
	return { unreached: true };
}

// Hover-relevant styles of a pair's element (read at rest and at the hover end state). Text colour and the underline
// are read where the text is painted, as collectPair reads them: a link whose label sits in a span is judged by the
// span's colour, not by its root's unused one. in: [ finder, props, resolveSrc, paintSrc, opts ]; opts as collectPair's:
// `others` keeps an inner pair's label out of the colour read, `paintPart` reads paint properties where they paint.
// `icon` (the walker's state passes, state-passes.mjs): where the element paints no text, its colour in the state shows
// only through its icon, so the icon's fill and stroke (paint.mjs::iconShape, as collectPair reads them at rest) are read
// too, as `icon: { 'icon-fill', 'icon-stroke' }` (compare.mjs::comparePair judges them against the resting icon).
export function hoverStyles( [ finder, props, resolveSrc, paintSrc, opts = null ] ) {
	// eslint-disable-next-line no-new-func
	const resolve = new Function( `return (${ resolveSrc });` )();
	// eslint-disable-next-line no-new-func
	const { textCarrier, paintedDecoration, paintElement, iconShape } = new Function( `${ paintSrc }; return { textCarrier, paintedDecoration, paintElement, iconShape };` )();
	const el = resolve( finder );
	if ( ! el ) {
		return null;
	}
	const cs = getComputedStyle( el );
	const ownedOf = ( list ) => new Set( ( list || [] ).map( ( f ) => resolve( f ) || ( 'string' === typeof f ? document.querySelector( f ) : null ) ).filter( ( o ) => o && o !== el ) );
	const owned = ownedOf( opts?.others );
	const carrier = textCarrier( el, opts?.textOthers ? ownedOf( opts.textOthers ) : owned );
	const PAINT = [ 'background-color', 'background-image', 'border-radius', 'box-shadow', 'border-top-width', 'border-top-style', 'border-top-color', 'border-bottom-width', 'border-bottom-style', 'border-bottom-color', 'border-left-width', 'border-right-width', 'border-left-color', 'border-right-color' ];
	const pcs = opts?.paintPart ? getComputedStyle( paintElement( el, owned ) ) : cs;
	const deco = props.some( ( p ) => /^text-decoration-/.test( p ) ) ? paintedDecoration( carrier || el ) : null;
	// Same sRGB normalising as collectPair (oklab()/color() through a canvas).
	const ctx = document.createElement( 'canvas' ).getContext( '2d' );
	const srgb = ( v ) => {
		if ( ! /^(oklab|oklch|lab|lch|color)\(/.test( v ) ) {
			return v;
		}
		ctx.fillStyle = '#000';
		ctx.fillStyle = v;
		const f = ctx.fillStyle;
		if ( ! f.startsWith( '#' ) ) {
			return f;
		}
		const n = parseInt( f.slice( 1 ), 16 );
		return `rgb(${ ( n >> 16 ) & 255 }, ${ ( n >> 8 ) & 255 }, ${ n & 255 })`;
	};
	const out = {};
	for ( const p of props ) {
		let v;
		if ( 'color' === p && carrier ) {
			v = getComputedStyle( carrier ).color;
		} else if ( /^text-decoration-/.test( p ) ) {
			v = deco ? deco.getPropertyValue( p ).trim() : 'none';
		} else {
			v = ( PAINT.includes( p ) ? pcs : cs ).getPropertyValue( p ).trim();
		}
		out[ p ] = /color$/.test( p ) && 'none' !== v ? srgb( v ) : v;
	}
	const shape = opts?.icon && ! carrier && props.includes( 'color' ) ? iconShape( el )?.shape : null;
	if ( shape ) {
		const ss = getComputedStyle( shape );
		out.icon = { 'icon-fill': 'none' === ss.fill ? 'none' : srgb( ss.fill ), 'icon-stroke': 'none' === ss.stroke ? 'none' : srgb( ss.stroke ) };
	}
	return out;
}
