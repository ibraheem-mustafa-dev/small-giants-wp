import { HOVER_FROM } from './sweep-pointer.mjs';
import fs from 'fs';
// What a visitor sees of a surface, compared draft against clone (tools/clone-ledger.mjs --visible, run by tools/sweep-matrix.mjs). The ledger's
// targets are the elements the route knows; this reads the page instead: every element that paints, holds words, a picture or a control and is shown.
// On a surface at rest that is everything inside its root; in an opened or changed state it is everything the state newly shows (an open basket panel,
// a drawer level, a backdrop). The two sides are paired by the ledger's own pair numbers where the elements carry them (the route's part knowledge and
// lib/ledger-twins.mjs), then by words, control name, and place. An element with no partner is a difference row; the dimming behind a panel is read
// from the screen. collectInPage and dimFitInPage run in the page; everything else is pure.
import { sameValue } from '../../parity/lib/compare.mjs';
import { blockClass, divergenceFor } from '../../parity/lib/divergences.mjs';
import { shrunkToFit } from '../../parity/lib/text-shrink.mjs';
import { BOX_TOL, READ_EPSILON } from './css-equivalence/tolerance.mjs';

// The states whose whole point is to show something: showing nothing new on either side means nothing was compared.
export const OPENING_STATE = /^(?:open|cart-|expand-|hover-)/;

// In-page. { mode: 'mark' } remembers what is shown now; { mode: 'fresh', root } returns everything shown now and not then (a new element, or one whose
// own words changed); { mode: 'surface', root } returns everything shown on the page. Nothing shown is left out: a record outside `root` (a selector,
// [ selector, narrower ] or null for the page), not in a layer over it, and for a narrowed root (a site header) not a strip above its foot, is marked
// `outside`, so it is compared and reported apart from the surface's own.
// `ledger` on a record is the element's pair numbers (data-ledger-n, stamped by the ledger's read).
export function collectInPage( { mode, root = null, pxTol } ) {
	const norm = ( t ) => String( t ?? '' ).replace( /\s+/g, ' ' ).trim();
	const r1 = ( n ) => Math.round( n * 10 ) / 10;
	const boxOf = ( r ) => ( { x: r1( r.left ), y: r1( r.top ), w: r1( r.width ), h: r1( r.height ) } );
	const canvas = document.createElement( 'canvas' );
	canvas.width = canvas.height = 1;
	const g = canvas.getContext( '2d', { willReadFrequently: true } );
	// Any CSS colour as [ r, g, b, a ]; null when it paints nothing.
	const rgba = ( v ) => {
		let m = /^rgba?\(([^)]+)\)$/.exec( v );
		let c;
		if ( m ) {
			const p = m[ 1 ].split( /[\s,/]+/ ).map( Number );
			c = [ p[ 0 ], p[ 1 ], p[ 2 ], p[ 3 ] ?? 1 ];
		} else if ( ( m = /^color\(srgb ([^)]+)\)$/.exec( v ) ) ) {
			const p = m[ 1 ].split( /[\s/]+/ ).map( Number );
			c = [ p[ 0 ] * 255, p[ 1 ] * 255, p[ 2 ] * 255, p[ 3 ] ?? 1 ];
		} else {
			if ( ! v || 'transparent' === v ) {
				return null;
			}
			g.clearRect( 0, 0, 1, 1 );
			g.fillStyle = v;
			g.fillRect( 0, 0, 1, 1 );
			const d = g.getImageData( 0, 0, 1, 1 ).data;
			c = [ d[ 0 ], d[ 1 ], d[ 2 ], d[ 3 ] / 255 ];
		}
		return c[ 3 ] > 0.004 ? [ Math.round( c[ 0 ] ), Math.round( c[ 1 ] ), Math.round( c[ 2 ] ), Math.round( c[ 3 ] * 1000 ) / 1000 ] : null;
	};
	// The element that holds this one on screen: a shadow tree's top is held by its host.
	const up = ( e ) => e.parentElement || e.getRootNode().host || null;
	const holds = ( top, el ) => {
		for ( let e = el; e; e = up( e ) ) {
			if ( e === top ) {
				return true;
			}
		}
		return false;
	};
	const fadeOf = ( el ) => {
		let f = 1;
		for ( let e = el; e; e = up( e ) ) {
			f *= Number( getComputedStyle( e ).opacity );
		}
		return Math.round( f * 100 ) / 100;
	};
	const shown = ( el ) => {
		const r = el.getBoundingClientRect();
		if ( r.width < pxTol || r.height < pxTol || ( r.width <= 1.5 && r.height <= 1.5 ) || r.right <= 0 || r.left >= innerWidth ) {
			return false;
		}
		if ( el.checkVisibility && ! el.checkVisibility( { opacityProperty: false, visibilityProperty: true, contentVisibilityAuto: true } ) ) {
			return false;
		}
		if ( 'hidden' === getComputedStyle( el ).visibility || fadeOf( el ) < 0.02 ) {
			return false;
		}
		// An ancestor that clips (not one that scrolls) and leaves none of the element: a collapsed level, a slide out of its frame. A fixed box escapes it.
		for ( let e = el; e && 'fixed' !== getComputedStyle( e ).position; e = up( e ) ) {
			const p = up( e );
			if ( ! p || p === document.body || p === document.documentElement ) {
				break;
			}
			const s = getComputedStyle( p );
			const c = p.getBoundingClientRect();
			if ( /hidden|clip/.test( s.overflowX ) && Math.min( r.right, c.right ) - Math.max( r.left, c.left ) < pxTol ) {
				return false;
			}
			if ( /hidden|clip/.test( s.overflowY ) && Math.min( r.bottom, c.bottom ) - Math.max( r.top, c.top ) < pxTol ) {
				return false;
			}
		}
		return true;
	};
	const ownText = ( el ) => {
		if ( 'INPUT' === el.tagName || 'TEXTAREA' === el.tagName ) {
			return /^(?:hidden|checkbox|radio|range|color|file)$/.test( el.type ) ? '' : norm( el.value || el.placeholder );
		}
		if ( 'SELECT' === el.tagName ) {
			return norm( el.selectedOptions?.[ 0 ]?.textContent );
		}
		return 'OPTION' === el.tagName ? '' : norm( [ ...el.childNodes ].filter( ( n ) => 3 === n.nodeType ).map( ( n ) => n.textContent ).join( ' ' ) );
	};
	// What an element says, for telling a changed one: a count's words may sit in a child of the element that paints it.
	const said = ( el ) => {
		const r = el.getBoundingClientRect();
		return el.children.length && r.width <= 48 && r.height <= 48 && el.textContent.trim().length <= 4 ? norm( el.textContent ) : ownText( el );
	};
	const signature = ( el ) => {
		const r = el.getBoundingClientRect();
		return [ el.tagName, said( el ), Math.round( r.left ), Math.round( r.top ), Math.round( r.width ), Math.round( r.height ), getComputedStyle( el ).backgroundColor ].join( '|' );
	};
	const inSvg = ( el ) => !! el.parentElement?.closest( 'svg' );
	// Elements of open shadow trees are on the screen too.
	const deep = ( from ) => [ ...from.querySelectorAll( '*' ) ].flatMap( ( el ) => ( el.shadowRoot ? [ el, ...deep( el.shadowRoot ) ] : [ el ] ) );
	const everything = () => deep( document.body ).filter( ( el ) => ! inSvg( el ) && ! /^(?:SCRIPT|STYLE|TEMPLATE|NOSCRIPT|BR|OPTION)$/.test( el.tagName ) && shown( el ) );
	if ( 'mark' === mode ) {
		const seen = new Map();
		const signs = new Set();
		everything().forEach( ( el ) => {
			seen.set( el, said( el ) );
			signs.add( signature( el ) );
		} );
		window.__sweepSeen = { seen, signs };
		return seen.size;
	}
	const [ sel, narrow ] = Array.isArray( root ) ? root : [ root, null ];
	let top = sel ? document.querySelector( sel ) : document.body;
	top = ( top && narrow && top.querySelector( narrow ) ) || ( ! top && narrow ? document.querySelector( narrow ) : top );
	const layered = ( el ) => {
		for ( let e = el; e && e !== document.body; e = up( e ) ) {
			if ( 'fixed' === getComputedStyle( e ).position || e.matches( 'dialog, [role=dialog], [aria-modal=true]' ) ) {
				return true;
			}
		}
		return false;
	};
	document.querySelectorAll( '[data-sweep-c], [data-sweep-at], [data-sweep-p]' ).forEach( ( e ) => [ 'data-sweep-c', 'data-sweep-at', 'data-sweep-p' ].forEach( ( a ) => e.removeAttribute( a ) ) );
	const CONTROL = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button]';
	// The element whose box a visitor sees as the control: the box a transparent link is stretched over (a card's link), and then every wrapper drawn exactly
	// where that is which holds no other control (a button's block root). Null where the control's own box is it.
	const paintedBox = ( el ) => {
		const near = ( a, b, by ) => Math.abs( a.left - b.left ) <= by && Math.abs( a.top - b.top ) <= by && Math.abs( a.right - b.right ) <= by && Math.abs( a.bottom - b.bottom ) <= by;
		const empty = ! el.textContent.trim() && ! el.querySelector( 'img, svg, video, canvas' ) && ! paintOf( getComputedStyle( el ), boxOf( el.getBoundingClientRect() ) );
		let at = el;
		const holder = el.offsetParent;
		if ( empty && holder && holder !== document.body && /absolute|fixed/.test( getComputedStyle( el ).position ) ) {
			const h = holder.getBoundingClientRect();
			const inner = { left: h.left + holder.clientLeft, top: h.top + holder.clientTop, right: h.left + holder.clientLeft + holder.clientWidth, bottom: h.top + holder.clientTop + holder.clientHeight };
			( near( el.getBoundingClientRect(), inner, 2 ) || near( el.getBoundingClientRect(), h, 2 ) ) && ( at = holder );
		}
		for ( let p = at.parentElement; p && p !== document.body && near( p.getBoundingClientRect(), at.getBoundingClientRect(), 1 ) && 1 === [ ...p.querySelectorAll( CONTROL ) ].filter( ( x ) => x.checkVisibility( { visibilityProperty: true } ) ).length && ! p.matches( CONTROL ); p = p.parentElement ) {
			at = p;
		}
		return at === el ? null : at;
	};
	let list = everything();
	if ( 'fresh' === mode ) {
		const { seen, signs } = window.__sweepSeen ?? { seen: new Map(), signs: new Set() };
		// A node a script drew again with the same words, box and ground is not new.
		list = list.filter( ( el ) => ( seen.has( el ) ? seen.get( el ) !== said( el ) : ! signs.has( signature( el ) ) ) );
	}
	const foot = top && narrow ? top.getBoundingClientRect().bottom : null;
	// A surface whose root the page does not draw has nothing of its own here.
	const absent = !! sel && ! document.querySelector( sel );
	const outside = ( el ) => absent ? ! ( 'fresh' === mode && layered( el ) ) : !! top && ! holds( top, el ) && ! ( 'fresh' === mode && layered( el ) ) && ! ( 'surface' === mode && null !== foot && el.getBoundingClientRect().bottom <= foot );
	const underline = ( el ) => {
		for ( let e = el; e; e = up( e ) ) {
			const d = getComputedStyle( e ).textDecorationLine;
			if ( 'none' !== d ) {
				return d;
			}
		}
		return 'none';
	};
	const styleOf = ( s, el ) => ( { 'font-size': parseFloat( s.fontSize ), 'font-weight': s.fontWeight, 'font-style': s.fontStyle, 'font-family': s.fontFamily.split( ',' )[ 0 ].replace( /["']/g, '' ).trim().toLowerCase(), 'letter-spacing': parseFloat( s.letterSpacing ) || 0, color: rgba( s.color ), 'text-decoration': underline( el ), 'text-shadow': s.textShadow } );
	const paintOf = ( s, box ) => {
		const bg = rgba( s.backgroundColor );
		// A gradient sized to nothing (an underline waiting to grow) paints nothing.
		const unsized = s.backgroundSize.split( ',' ).every( ( x ) => x.trim().split( ' ' ).some( ( v ) => 0 === parseFloat( v ) ) );
		// Nor does one whose every colour is clear.
		const clear = /gradient\(/.test( s.backgroundImage ) && ! /url\(/.test( s.backgroundImage ) && ( s.backgroundImage.match( /(?:rgba?|color|oklab|oklch|lab|lch|hsla?)\([^()]*\)/g ) ?? [ 'x' ] ).every( ( c ) => /^(?:rgba|hsla)\([^()]*,\s*0\)$|\/\s*0\)$/.test( c ) );
		const image = 'none' === s.backgroundImage || unsized || clear ? '' : s.backgroundImage.replace( /url\("[^"]*\/([^"/]+)"\)/g, 'url($1)' ).slice( 0, 160 );
		const shadow = 'none' === s.boxShadow ? '' : s.boxShadow;
		const borders = [ 'Top', 'Right', 'Bottom', 'Left' ].map( ( side ) => {
			const w = parseFloat( s[ `border${ side }Width` ] );
			const c = w > 0 && ! /none|hidden/.test( s[ `border${ side }Style` ] ) ? rgba( s[ `border${ side }Color` ] ) : null;
			return c ? { w, c, style: s[ `border${ side }Style` ] } : null;
		} );
		const radius = s.borderTopLeftRadius.includes( '%' ) ? Math.min( box.w, box.h ) / 2 : Math.min( parseFloat( s.borderTopLeftRadius ) || 0, Math.min( box.w, box.h ) / 2 );
		const ring = parseFloat( s.outlineWidth ) > 0 && 'none' !== s.outlineStyle ? rgba( s.outlineColor ) : null;
		const outline = ring ? { w: parseFloat( s.outlineWidth ), c: ring, style: s.outlineStyle } : null;
		return bg || image || shadow || outline || borders.some( Boolean ) ? { bg, image, shadow, borders, radius, outline } : null;
	};
	const inkOfText = ( el, all = false ) => {
		if ( all ) {
			const range = document.createRange();
			range.selectNodeContents( el );
			return boxOf( range.getBoundingClientRect() );
		}
		// A form field has no text node: its words stand where the field's alignment puts them, one line high.
		if ( /^(?:INPUT|SELECT|TEXTAREA)$/.test( el.tagName ) ) {
			const s = getComputedStyle( el );
			const r = el.getBoundingClientRect();
			g.font = `${ s.fontStyle } ${ s.fontWeight } ${ s.fontSize } ${ s.fontFamily }`;
			const w = g.measureText( ownText( el ) ).width;
			const [ left, right ] = [ r.left + parseFloat( s.borderLeftWidth ) + parseFloat( s.paddingLeft ), r.right - parseFloat( s.borderRightWidth ) - parseFloat( s.paddingRight ) ];
			const x = 'center' === s.textAlign ? ( left + right - w ) / 2 : /right|end/.test( s.textAlign ) ? right - w : left;
			const h = parseFloat( s.lineHeight ) || parseFloat( s.fontSize ) * 1.2;
			return boxOf( new DOMRect( x, 'TEXTAREA' === el.tagName ? r.top : r.top + ( r.height - h ) / 2, w, h ) );
		}
		const nodes = [ ...el.childNodes ].filter( ( n ) => 3 === n.nodeType && n.textContent.trim() );
		if ( ! nodes.length ) {
			return boxOf( el.getBoundingClientRect() );
		}
		const range = document.createRange();
		range.setStart( nodes[ 0 ], 0 );
		range.setEnd( nodes.at( -1 ), nodes.at( -1 ).length );
		return boxOf( range.getBoundingClientRect() );
	};
	const fileName = ( src ) => String( src || '' ).split( /[?#]/ )[ 0 ].split( '/' ).pop().replace( /\.[a-z0-9]+$/i, '' ).replace( /-(?:\d+x\d+|scaled)$/i, '' ).replace( /[^a-z0-9]/gi, '' ).toLowerCase();
	const centred = ( r, w, h ) => ( { x: r1( r.x + r.w / 2 - w / 2 ), y: r1( r.y + r.h / 2 - h / 2 ), w: r1( w ), h: r1( h ) } );
	// What shows of an element: its box, less what a clipping frame above it cuts away.
	const clipped = ( el ) => {
		let { left, top, right, bottom } = el.getBoundingClientRect();
		for ( let e = el; e && 'fixed' !== getComputedStyle( e ).position; e = up( e ) ) {
			const p = up( e );
			if ( ! p || p === document.body || p === document.documentElement ) {
				break;
			}
			const s = getComputedStyle( p );
			const c = p.getBoundingClientRect();
			/hidden|clip/.test( s.overflowX ) && ( [ left, right ] = [ Math.max( left, c.left ), Math.min( right, c.right ) ] );
			/hidden|clip/.test( s.overflowY ) && ( [ top, bottom ] = [ Math.max( top, c.top ), Math.min( bottom, c.bottom ) ] );
		}
		return boxOf( new DOMRect( left, top, right - left, bottom - top ) );
	};
	const pictureOf = ( el, s, text ) => {
		const tag = el.tagName.toLowerCase();
		if ( 'img' === tag ) {
			const src = el.currentSrc || el.src;
			// A photograph (no see-through ground to speak of): what lies wholly under it is not seen.
			const photo = ! /^(?:data:image\/(?:svg|png|gif))|\.(?:svg|png|gif)(?:[?#]|$)/i.test( src );
			return { box: clipped( el ), src: /^(?:data|blob):/.test( src ) ? '' : fileName( src ), ...( photo ? { photo: true } : {} ) };
		}
		if ( 'svg' === tag ) {
			// The drawn shapes, not the frame round them: an icon's size is its ink.
			const shapes = [ ...el.querySelectorAll( 'path,line,circle,rect,polyline,polygon,ellipse,use' ) ].map( ( e ) => e.getBoundingClientRect() ).filter( ( r ) => r.width || r.height );
			const ink = shapes.length ? boxOf( DOMRect.fromRect( { x: Math.min( ...shapes.map( ( r ) => r.left ) ), y: Math.min( ...shapes.map( ( r ) => r.top ) ), width: Math.max( ...shapes.map( ( r ) => r.right ) ) - Math.min( ...shapes.map( ( r ) => r.left ) ), height: Math.max( ...shapes.map( ( r ) => r.bottom ) ) - Math.min( ...shapes.map( ( r ) => r.top ) ) } ) ) : boxOf( el.getBoundingClientRect() );
			const shape = el.querySelector( 'path,line,circle,rect,polyline,polygon,ellipse' );
			const d = shape ? getComputedStyle( shape ) : s;
			const stroked = 'none' !== d.stroke ? rgba( d.stroke ) : null;
			// A stroke paints half its width outside the shape, at the scale the frame draws its units.
			const unit = el.viewBox?.baseVal?.width ? el.getBoundingClientRect().width / el.viewBox.baseVal.width : 1;
			const out = stroked ? parseFloat( d.strokeWidth ) * unit : 0;
			return { box: { x: r1( ink.x - out / 2 ), y: r1( ink.y - out / 2 ), w: r1( ink.w + out ), h: r1( ink.h + out ) }, colour: ( 'none' !== d.fill ? rgba( d.fill ) : null ) || stroked, src: '' };
		}
		if ( 'video' === tag || 'canvas' === tag || 'iframe' === tag ) {
			return { box: boxOf( el.getBoundingClientRect() ), src: '' };
		}
		// A symbol drawn as a letter (a cross, an arrow, a row of stars) is a picture: its size is the glyph's ink.
		if ( text && text.length <= 8 && ! /[\p{L}\p{N}]/u.test( text ) ) {
			// Measured large and scaled down: the ink of a small glyph is rounded out to whole pixels.
			g.font = `${ s.fontStyle } ${ s.fontWeight } 200px ${ s.fontFamily }`;
			const m = g.measureText( text );
			const k = parseFloat( s.fontSize ) / 200;
			return { box: centred( inkOfText( el ), k * ( m.actualBoundingBoxLeft + m.actualBoundingBoxRight ), k * ( m.actualBoundingBoxAscent + m.actualBoundingBoxDescent ) ), colour: rgba( s.color ), src: '', glyph: text };
		}
		const url = /url\("([^"]+)"\)/.exec( s.backgroundImage )?.[ 1 ];
		return url && ! url.startsWith( 'data:' ) ? { box: boxOf( el.getBoundingClientRect() ), src: fileName( url ) } : null;
	};
	// The number a pseudo element's counter() writes, counted as the page does for a flat list: from the last reset, each element that steps it.
	const counted = new Map();
	const counterOf = ( el, name ) => {
		if ( ! counted.has( name ) ) {
			const at = new Map();
			let v = 0;
			const steps = ( value ) => new RegExp( `(?:^| )${ name }( -?\\d+)?(?: |$)` ).exec( value );
			for ( const e of deep( document.body ) ) {
				const s = getComputedStyle( e );
				steps( s.counterReset ) && ( v = Number( steps( s.counterReset )[ 1 ] ?? 0 ) );
				for ( const x of [ s, getComputedStyle( e, '::before' ) ] ) {
					const m = steps( x.counterIncrement );
					m && ( v += Number( m[ 1 ] ?? 1 ) );
				}
				at.set( e, v );
			}
			counted.set( name, at );
		}
		return counted.get( name ).get( el ) ?? 0;
	};
	// What a pseudo element writes: its quoted words and counters, the spoken alternative after "/" left out.
	const written = ( el, content ) => norm( [ ...content.split( / \/ / )[ 0 ].matchAll( /"((?:[^"\\]|\\.)*)"|counter\(\s*([\w-]+)\s*(?:,\s*([\w-]+)\s*)?\)/g ) ].map( ( m ) => {
		if ( undefined !== m[ 1 ] ) {
			return m[ 1 ];
		}
		const n = String( counterOf( el, m[ 2 ] ) );
		return 'decimal-leading-zero' === m[ 3 ] ? n.padStart( 2, '0' ) : n;
	} ).join( '' ) );
	// The design tool's own furniture (a Claude Design draft's <image-slot>): the photo credit chip it writes over a picture, and, while no picture has
	// been dropped in, the placeholder it draws (dashed ring, icon, caption), whose box says where.
	const designOf = ( el ) => {
		let credit = false;
		for ( let e = el; e; e = up( e ) ) {
			credit ||= !! e.classList?.contains( 'credit' );
			if ( 'IMAGE-SLOT' === e.tagName ) {
				return credit ? { design: 'credit' } : e.hasAttribute( 'data-filled' ) ? {} : { design: 'placeholder', slot: boxOf( e.getBoundingClientRect() ) };
			}
		}
		return {};
	};
	const records = [];
	// Words split across spans ("(" <span>0</span> ")") are the holder's: its own text is punctuation only, so it says all its words and they say none.
	const whole = new Set();
	for ( const el of list ) {
		const s = getComputedStyle( el );
		const box = boxOf( el.getBoundingClientRect() );
		let text = [ ...whole ].some( ( h ) => h !== el && h.contains( el ) ) ? '' : ownText( el );
		if ( text && ! /[\p{L}\p{N}]/u.test( text ) && /[\p{L}\p{N}]/u.test( [ ...el.children ].map( ( c ) => c.textContent ).join( '' ) ) ) {
			text = norm( el.textContent ).replace( /\( /g, '(' ).replace( / \)/g, ')' );
			whole.add( el );
		}
		const picture = pictureOf( el, s, text );
		if ( picture ) {
			const r = el.getBoundingClientRect();
			el.setAttribute( 'data-sweep-p', String( records.length ) );
			picture.n = records.length;
			picture.offset = { x: picture.box.x - r.left, y: picture.box.y - r.top, w: picture.box.w, h: picture.box.h };
		}
		const control = el.matches( CONTROL );
		const covers = control ? paintedBox( el ) : null;
		const paint = paintOf( s, box );
		// The outline of the control that holds the keyboard focus is the focus ring.
		paint?.outline && el.matches( ':focus-visible' ) && ( paint.outline.ring = true );
		const fade = fadeOf( el );
		const ledger = String( el.getAttribute( 'data-ledger-n' ) || '' ).split( ' ' ).filter( ( n ) => /^\d+(?:@|$)/.test( n ) ).map( ( n ) => n.split( '@' )[ 0 ] );
		const label = norm( el.getAttribute( 'aria-label' ) || el.innerText || el.querySelector( 'img' )?.alt || el.getAttribute( 'alt' ) || el.getAttribute( 'title' ) ).slice( 0, 60 );
		// What changes how the element is seen without changing its box: a filter, a blend, a clip, a turn or a flip.
		const [ a = 1, b = 0, c = 0, d = 1 ] = /^matrix\(([^)]+)\)$/.exec( s.transform )?.[ 1 ].split( ',' ).map( Number ) ?? [];
		const one = ( v ) => Math.round( v * 10 ) / 10;
		const size = one( Math.hypot( a, b ) * ( 'none' === s.scale ? 1 : Number( s.scale.split( ' ' )[ 0 ] ) ) );
		const turned = one( Math.atan2( b, a ) * 180 / Math.PI + ( parseFloat( s.rotate ) || 0 ) );
		const flipped = a * d - b * c < 0;
		const effects = [ [ 'filter', s.filter ], [ 'backdrop', s.backdropFilter ], [ 'blend', s.mixBlendMode ], [ 'clip', s.clipPath ], [ 'mask', s.maskImage ], [ 'turned', turned ? `${ turned }deg` : '' ], [ 'scaled', 1 !== size ? String( size ) : '' ], [ 'flipped', flipped ? 'yes' : '' ] ].filter( ( [ , v ] ) => v && ! [ 'none', 'normal' ].includes( v ) ).map( ( [ k, v ] ) => `${ k } ${ v.slice( 0, 60 ) }` ).join( '; ' );
		const base = { ...designOf( el ), ...( control && ( el.hasAttribute( 'aria-expanded' ) || el.hasAttribute( 'aria-haspopup' ) ) ? { toggle: true } : {} ), ...( effects ? { effects } : {} ), ledger, ...( outside( el ) ? { outside: true } : {} ), tag: el.tagName.toLowerCase(), cls: String( el.getAttribute( 'class' ) ?? '' ).slice( 0, 60 ), label, fade };
		const words = text && ! picture?.glyph ? {
			text: ( 'uppercase' === s.textTransform ? text.toUpperCase() : 'lowercase' === s.textTransform ? text.toLowerCase() : text ).slice( 0, 160 ),
			box: inkOfText( el, whole.has( el ) ),
			style: styleOf( s, el ),
			// Words cut with "…", or a button label shrunk to fit them (parity/lib/text-shrink.mjs).
			...( 'ellipsis' === s.textOverflow && el.scrollWidth > el.clientWidth ? { cut: true } : {} ),
			...( el.closest( '[data-sgs-fitted]' ) ? { fit: el.closest( '[data-sgs-text-fit]' )?.getAttribute( 'data-sgs-text-fit' ) } : {} ),
		} : null;
		if ( words || picture || control || paint ) {
			// A control in a shadow tree (a design tool's chip) is out of the look reader's reach: it has no looks to read.
		const c = control && ! el.disabled && el.getRootNode() === document ? records.length : null;
			null !== c && el.setAttribute( 'data-sweep-c', String( c ) );
			covers && null !== c && covers.setAttribute( 'data-sweep-at', `${ covers.getAttribute( 'data-sweep-at' ) ?? '' } ${ c }`.trim() );
			// A stretched link says nothing itself: it is named by what it covers, and stands where that does.
			const stretched = covers && ! el.textContent.trim() ? { box: boxOf( covers.getBoundingClientRect() ), label: label || norm( covers.innerText ).slice( 0, 60 ) } : {};
			records.push( { ...base, box, ...stretched, ...( covers ? { covers: true } : {} ), ...( null === c ? {} : { c } ), ...( words ? { words } : {} ), ...( picture ? { picture } : {} ), ...( control ? { control: true } : {} ), ...( paint ? { paint } : {} ) } );
		}
		// A layer a pseudo element paints (a label's ground, a divider, a dot): placed where its computed offsets put it.
		for ( const q of [ '::before', '::after' ] ) {
			const p = getComputedStyle( el, q );
			if ( 'none' === p.content || 'normal' === p.content || 'none' === p.display || 'hidden' === p.visibility || Number( p.opacity ) < 0.02 ) {
				continue;
			}
			// Words or a symbol a pseudo element writes: placed on its holder, whose box is all the page can tell of it.
			const said = written( el, p.content );
			if ( said ) {
				const symbol = ! /[\p{L}\p{N}]/u.test( said );
				records.push( { ...base, ledger: [], tag: `${ base.tag }${ q }`, box, ...( symbol ? { picture: { box, src: '', glyph: said, colour: rgba( p.color ), inHolder: true } } : { words: { text: said.slice( 0, 160 ), box, inHolder: true, style: styleOf( p, el ) } } ) } );
			}
			if ( ! /absolute|fixed/.test( p.position ) ) {
				const flow = paintOf( p, box );
				flow && records.push( { ...base, ledger: [], tag: `${ base.tag }${ q }`, box, paint: flow, inHolder: true } );
				continue;
			}
			const w = parseFloat( p.width ) + parseFloat( p.borderLeftWidth ) + parseFloat( p.borderRightWidth );
			const h = parseFloat( p.height ) + parseFloat( p.borderTopWidth ) + parseFloat( p.borderBottomWidth );
			const at = { x: r1( box.x + ( parseFloat( s.borderLeftWidth ) || 0 ) + ( parseFloat( p.left ) || 0 ) ), y: r1( box.y + ( parseFloat( s.borderTopWidth ) || 0 ) + ( parseFloat( p.top ) || 0 ) ), w: r1( w ), h: r1( h ) };
			const layer = w >= pxTol && h >= pxTol ? paintOf( p, at ) : null;
			layer && records.push( { ...base, ledger: [], tag: `${ base.tag }${ q }`, box: at, paint: layer, fade: Math.round( fade * Number( p.opacity ) * 100 ) / 100 } );
		}
	}
	return { things: records, viewport: { w: innerWidth, h: innerHeight } };
}

// In-page: the dimming between two screenshots of one page (before and after a state), outside `skip` (the boxes of what the state drew): the single
// k and per-channel m of after = k * before + m, fitted with outliers dropped. { alpha, over: { white: [r,g,b], black: [r,g,b] }, share } or null when the
// page outside holds too little variation to tell.
export async function dimFitInPage( [ before, after, skip ] ) {
	const read = async ( b64 ) => {
		const img = new Image();
		img.src = `data:image/png;base64,${ b64 }`;
		await img.decode();
		const c = new OffscreenCanvas( img.width, img.height );
		const g = c.getContext( '2d' );
		g.drawImage( img, 0, 0 );
		return { d: g.getImageData( 0, 0, img.width, img.height ).data, w: img.width, h: img.height };
	};
	const [ a, b ] = [ await read( before ), await read( after ) ];
	const inside = ( x, y ) => skip.some( ( r ) => x >= r.x - 24 && x <= r.x + r.w + 24 && y >= r.y - 24 && y <= r.y + r.h + 24 );
	let points = [];
	for ( let y = 3; y < Math.min( a.h, b.h ); y += 7 ) {
		for ( let x = 3; x < Math.min( a.w, b.w ); x += 7 ) {
			if ( ! inside( x, y ) ) {
				const i = ( y * a.w + x ) * 4;
				points.push( [ [ a.d[ i ], a.d[ i + 1 ], a.d[ i + 2 ] ], [ b.d[ i ], b.d[ i + 1 ], b.d[ i + 2 ] ] ] );
			}
		}
	}
	const total = points.length;
	if ( total < 40 ) {
		return null;
	}
	const mean = ( list, s ) => [ 0, 1, 2 ].map( ( c ) => Math.round( list.reduce( ( t, p ) => t + p[ s ][ c ], 0 ) / list.length ) );
	const all = points;
	let k = 1;
	let m = [ 0, 0, 0 ];
	for ( let pass = 0; pass < 4; pass++ ) {
		const centre = [ 0, 1 ].map( ( s ) => [ 0, 1, 2 ].map( ( c ) => points.reduce( ( t, p ) => t + p[ s ][ c ], 0 ) / points.length ) );
		let num = 0;
		let den = 0;
		for ( const p of points ) {
			for ( let c = 0; c < 3; c++ ) {
				num += ( p[ 0 ][ c ] - centre[ 0 ][ c ] ) * ( p[ 1 ][ c ] - centre[ 1 ][ c ] );
				den += ( p[ 0 ][ c ] - centre[ 0 ][ c ] ) ** 2;
			}
		}
		if ( den / ( points.length * 3 ) < 25 ) {
			// One flat tone gives no line to fit: what the tone was and what it shows as now.
			return { flat: { before: mean( all, 0 ), after: mean( all, 1 ) } };
		}
		k = num / den;
		m = [ 0, 1, 2 ].map( ( c ) => centre[ 1 ][ c ] - k * centre[ 0 ][ c ] );
		const off = ( p ) => Math.max( ...[ 0, 1, 2 ].map( ( c ) => Math.abs( p[ 1 ][ c ] - k * p[ 0 ][ c ] - m[ c ] ) ) );
		const near = points.filter( ( p ) => off( p ) <= Math.max( 4, 24 / ( pass + 1 ) ) );
		if ( near.length < 40 ) {
			break;
		}
		points = near;
	}
	const clamp = ( v ) => Math.round( Math.max( 0, Math.min( 255, v ) ) );
	return { alpha: Math.round( ( 1 - k ) * 1000 ) / 1000, over: { white: m.map( ( v ) => clamp( v + k * 255 ) ), black: m.map( clamp ) }, share: Math.round( ( points.length / total ) * 100 ) / 100 };
}

// The boxes of the things a state drew that the dimming fit leaves out: every one that is not a cover of the whole viewport.
export const drawnBoxes = ( read ) => ( read?.things || [] ).map( ( t ) => t.box ).filter( ( b ) => b.w * b.h < 0.9 * read.viewport.w * read.viewport.h );

const colourText = ( c ) => ( c ? `rgba(${ c[ 0 ] }, ${ c[ 1 ] }, ${ c[ 2 ] }, ${ c[ 3 ] })` : 'none' );
const faded = ( c, fade ) => ( c ? [ c[ 0 ], c[ 1 ], c[ 2 ], c[ 3 ] * ( fade ?? 1 ) ] : null );
const sameColour = ( a, b ) => ( a && b ? [ 0, 1, 2 ].every( ( i ) => Math.abs( a[ i ] - b[ i ] ) <= 2 ) && Math.abs( a[ 3 ] - b[ 3 ] ) <= 0.03 : ! a && ! b );

// The things as facets, one per thing a visitor can tell apart: words, a picture, a control, a painted ground, a line, an outline. Boxes drawn in one
// place with the same kind are one facet (a wrapper and the panel inside it paint one ground), and a translucent cover of the whole viewport is the
// dimming, compared from the screen instead.
export function facetsOf( read ) {
	const out = [];
	const view = read?.viewport ?? { w: 0, h: 0 };
	( read?.things || [] ).forEach( ( t, i ) => {
		const base = { i, ...( t.design ? { design: t.design } : {} ), ...( t.toggle ? { toggle: true } : {} ), ledger: t.ledger || [], fade: t.fade, effects: t.effects ?? '', outside: !! t.outside, inHolder: !! ( t.inHolder || t.words?.inHolder || t.picture?.inHolder ), label: t.words?.text || t.label || `${ t.tag }${ t.cls ? `.${ t.cls.trim().split( /\s+/ )[ 0 ] }` : '' }` };
		t.words && out.push( { ...base, type: 'words', box: t.words.box, text: t.words.text, style: t.words.style, cut: t.words.cut, fit: t.words.fit } );
		t.picture && out.push( { ...base, type: 'picture', box: t.picture.box, src: t.picture.src, photo: !! t.picture.photo, drawing: t.picture.drawing ?? null, colour: t.picture.colour ?? null, label: t.label || t.picture.glyph || t.picture.src || t.tag } );
		t.control && out.push( { ...base, type: 'control', box: t.box, name: plain( t.label || '' ).toLowerCase(), looks: t.looks ?? null } );
		const p = t.paint;
		if ( ! p ) {
			return;
		}
		const { x, y, w, h } = t.box;
		const thin = ( w <= 3 || h <= 3 ) && p.bg && ! p.image;
		// Translucent however it is made so: by its colour's alpha, or by opacity on it or above it.
		const cover = w * h >= 0.9 * view.w * view.h && p.bg && p.bg[ 3 ] * ( t.fade ?? 1 ) < 0.95;
		if ( thin ) {
			out.push( { ...base, type: 'line', side: w >= h ? 'across' : 'down', box: t.box, colour: p.bg, thickness: Math.min( w, h ) } );
		} else if ( ( p.bg || p.image || p.shadow ) && ! cover ) {
			out.push( { ...base, type: 'fill', box: t.box, colour: p.bg, image: p.image, shadow: p.shadow, radius: p.radius, inset: p.borders.map( ( e ) => e?.w ?? 0 ) } );
		}
		if ( p.outline ) {
			out.push( { ...base, type: 'outline', box: t.box, colour: p.outline.c, thickness: p.outline.w, radius: p.radius, style: p.outline.style, ring: !! p.outline.ring } );
		}
		const edges = p.borders;
		const whole = edges.every( Boolean ) && edges.every( ( e ) => e.w === edges[ 0 ].w && sameColour( e.c, edges[ 0 ].c ) );
		if ( whole ) {
			out.push( { ...base, type: 'outline', box: t.box, colour: edges[ 0 ].c, thickness: edges[ 0 ].w, radius: p.radius, style: edges[ 0 ].style } );
			return;
		}
		edges.forEach( ( e, side ) => {
			if ( ! e ) {
				return;
			}
			const box = [ { x, y, w, h: e.w }, { x: x + w - e.w, y, w: e.w, h }, { x, y: y + h - e.w, w, h: e.w }, { x, y, w: e.w, h } ][ side ];
			out.push( { ...base, type: 'line', side: side % 2 ? 'down' : 'across', box, colour: e.c, thickness: e.w, style: e.style } );
		} );
	} );
	const at = new Map();
	for ( const f of out ) {
		const key = [ 'fill', 'line', 'outline' ].includes( f.type ) ? `${ f.type }|${ [ f.box.x, f.box.y, f.box.w, f.box.h ].map( Math.round ).join( ',' ) }` : `${ f.type }|${ f.i }`;
		const under = at.get( key );
		// The later layer is on top: it keeps what it paints and takes what it leaves clear from the one under it.
		at.set( key, under ? { ...under, ...f, colour: f.colour ?? under.colour, image: f.image || under.image, shadow: f.shadow || under.shadow, ledger: [ ...new Set( [ ...under.ledger, ...f.ledger ] ) ] } : f );
	}
	// A box with a shadow or lines and no ground of its own, and a ground painted exactly inside its lines (a later layer of it), are one painted thing.
	const layers = [ ...at.values() ];
	const within = ( f, g ) => 'fill' === g.type && g.i > f.i && g.colour && g.label === f.label && sameBox( g.box, { x: f.box.x + f.inset[ 3 ], y: f.box.y + f.inset[ 0 ], w: f.box.w - f.inset[ 1 ] - f.inset[ 3 ], h: f.box.h - f.inset[ 0 ] - f.inset[ 2 ] } );
	const taken = new Set();
	for ( const f of layers.filter( ( x ) => 'fill' === x.type && ! x.colour ) ) {
		const g = layers.find( ( x ) => ! taken.has( x ) && within( f, x ) );
		if ( g ) {
			f.colour = g.colour;
			f.image ||= g.image;
			f.ledger = [ ...new Set( [ ...f.ledger, ...g.ledger ] ) ];
			taken.add( g );
		}
	}
	const facets = layers.filter( ( x ) => ! taken.has( x ) );
	// A ground is what shows of it: a band an opaque ground drawn later covers from side to side, at its top or foot, is not seen.
	for ( const f of facets.filter( ( x ) => 'fill' === x.type ) ) {
		for ( const g of facets.filter( ( x ) => 'fill' === x.type && x.i > f.i && 1 === x.colour?.[ 3 ] && 1 === x.fade ) ) {
			const b = f.box;
			const c = g.box;
			if ( c.x <= b.x + BOX_TOL && c.x + c.w >= b.x + b.w - BOX_TOL && c.h < b.h - BOX_TOL ) {
				if ( c.y <= b.y + BOX_TOL && c.y + c.h > b.y ) {
					f.box = { ...b, y: c.y + c.h, h: b.y + b.h - c.y - c.h };
				} else if ( c.y + c.h >= b.y + b.h - BOX_TOL && c.y < b.y + b.h ) {
					f.box = { ...b, h: c.y - b.y };
				}
			}
		}
	}
	return facets;
}

const sameBox = ( a, b ) => [ 'x', 'y', 'w', 'h' ].every( ( k ) => Math.abs( a[ k ] - b[ k ] ) <= 2 );
const centre = ( b ) => [ b.x + b.w / 2, b.y + b.h / 2 ];
const distance = ( a, b ) => Math.abs( centre( a.box )[ 0 ] - centre( b.box )[ 0 ] ) + Math.abs( centre( a.box )[ 1 ] - centre( b.box )[ 1 ] ) + 0.5 * ( Math.abs( a.box.w - b.box.w ) + Math.abs( a.box.h - b.box.h ) );
const reach = ( f ) => ( 'line' === f.type ? 48 : Math.max( 40, 0.3 * ( f.box.w + f.box.h ) ) );
// A curly quote and a straight one are one word (WordPress turns the straight ones).
const plain = ( t ) => String( t ).replace( /[\u2018\u2019]/g, "'" ).replace( /[\u201C\u201D]/g, '"' );
const wordsKey = ( t ) => plain( t ).toLowerCase().replace( /\s+/g, ' ' ).trim();

// One-to-one pairs of facets of one type, best first: the same ledger pair and the same words or name, then the same words or name, then the same
// ledger pair in reach, then the nearest in reach. Returns { pairs: [ [ d, l ] ], missing: [ d ], extra: [ l ] }.
export function pairFacets( draft, live ) {
	const candidates = [];
	// The words drawn once on each side anchor the two pages: whatever stands near one is looked for as far from it on the clone.
	const once = ( list ) => {
		const by = new Map();
		list.filter( ( f ) => 'words' === f.type ).forEach( ( f ) => by.set( wordsKey( f.text ), by.has( wordsKey( f.text ) ) ? null : f ) );
		return by;
	};
	const there = once( live );
	const anchors = [ ...once( draft ) ].filter( ( [ k, d ] ) => d && there.get( k ) ).map( ( [ k, d ] ) => ( { at: centre( d.box ), dx: there.get( k ).box.x - d.box.x, dy: there.get( k ).box.y - d.box.y } ) );
	const moved = ( d ) => {
		const [ x, y ] = centre( d.box );
		const near = anchors.reduce( ( best, a ) => ( ! best || Math.abs( a.at[ 1 ] - y ) + 0.25 * Math.abs( a.at[ 0 ] - x ) < Math.abs( best.at[ 1 ] - y ) + 0.25 * Math.abs( best.at[ 0 ] - x ) ? a : best ), null );
		return near && Math.abs( near.at[ 1 ] - y ) <= 400 ? { ...d, box: { ...d.box, x: d.box.x + near.dx, y: d.box.y + near.dy } } : d;
	};
	const shifted = new Map( draft.map( ( d ) => [ d, moved( d ) ] ) );
	draft.forEach( ( d ) => live.forEach( ( l ) => {
		if ( d.type !== l.type || ( 'line' === d.type && d.side !== l.side ) ) {
			return;
		}
		const id = d.ledger.some( ( n ) => l.ledger.includes( n ) );
		const named = ( 'words' === d.type && wordsKey( d.text ) === wordsKey( l.text ) ) || ( 'control' === d.type && !! d.name && d.name === l.name );
		const cost = Math.min( distance( d, l ), distance( shifted.get( d ), l ) );
		const near = cost <= reach( d );
		const rank = named ? ( id ? 0 : 1 ) : id && near ? 2 : near ? 3 : null;
		null !== rank && candidates.push( { d, l, rank, cost } );
	} ) );
	candidates.sort( ( a, b ) => a.rank - b.rank || a.cost - b.cost );
	const used = new Set();
	const pairs = [];
	for ( const { d, l } of candidates ) {
		if ( ! used.has( d ) && ! used.has( l ) ) {
			used.add( d ).add( l );
			pairs.push( [ d, l ] );
		}
	}
	return { pairs, missing: draft.filter( ( d ) => ! used.has( d ) ), extra: live.filter( ( l ) => ! used.has( l ) ) };
}

// How far apart two boxes may be drawn before a visitor sees it, by facet type: [ position, size ] in px.
const OFF = { words: [ 2, 3 ], picture: [ 2, 1.5 ], control: [ 2, 2 ], fill: [ 2, 2 ], line: [ 1.5, 2 ], outline: [ 1.5, 2 ] };

const lookOf = ( f ) => ( 'words' === f.type ? `${ f.text }` : 'picture' === f.type ? `${ f.box.w }x${ f.box.h }${ f.src ? ` ${ f.src }` : '' }` : 'fill' === f.type && ! f.colour ? String( f.image || `shadow ${ f.shadow }` ).slice( 0, 80 ) : f.colour !== undefined ? `${ colourText( f.colour ) }${ f.thickness ? ` ${ f.thickness }px` : '' }` : `${ f.box.w }x${ f.box.h }` );

// The mean difference of two drawings (each pixel 0 to 1 between its own darkest and lightest, so a colour is the colour row's business) past which they are
// not the same picture, after a 3 by 3 blur and at the best of a one pixel shift either way (two renderers place an edge a fraction of a pixel apart).
export const DRAWN_APART = 0.15;
export function drawnApart( a, b ) {
	const blur = ( { w, h, px } ) => px.map( ( _, i ) => {
		const [ x, y ] = [ i % w, Math.floor( i / w ) ];
		let [ sum, n ] = [ 0, 0 ];
		for ( let v = Math.max( 0, y - 1 ); v <= Math.min( h - 1, y + 1 ); v++ ) {
			for ( let u = Math.max( 0, x - 1 ); u <= Math.min( w - 1, x + 1 ); u++ ) {
				sum += px[ v * w + u ];
				n++;
			}
		}
		return sum / n;
	} );
	const [ p, q ] = [ blur( a ), blur( b ) ];
	// Pixel of `b` at the place of `a`'s pixel, the two boxes stretched to one.
	const at = ( x, y ) => q[ Math.max( 0, Math.min( b.h - 1, Math.round( ( ( y + 0.5 ) * b.h ) / a.h - 0.5 ) ) ) * b.w + Math.max( 0, Math.min( b.w - 1, Math.round( ( ( x + 0.5 ) * b.w ) / a.w - 0.5 ) ) ) ];
	const shifts = [ -1, 0, 1 ];
	return Math.min( ...shifts.flatMap( ( dy ) => shifts.map( ( dx ) => p.reduce( ( t, v, i ) => t + Math.abs( v - at( ( i % a.w ) + dx, Math.floor( i / a.w ) + dy ) ), 0 ) / p.length ) ) );
}

// In-page: brings picture `n` (data-sweep-p) into view and returns where its ink box then stands, with what was scrolled to put back; null where
// it cannot be brought whole into the viewport.
export function viewPictureInPage( [ n, offset ] ) {
	const el = document.querySelector( `[data-sweep-p="${ n }"]` );
	if ( ! el ) {
		return null;
	}
	const scrolled = [];
	for ( let e = el.parentElement; e; e = e.parentElement ) {
		scrolled.push( [ e, e.scrollLeft, e.scrollTop ] );
	}
	const where = () => {
		const r = el.getBoundingClientRect();
		return { x: r.left + offset.x, y: r.top + offset.y, w: offset.w, h: offset.h };
	};
	// Whole on screen: inside the viewport and inside every box above it that scrolls or clips.
	const inView = ( b ) => {
		const within = ( r ) => b.x >= r.left - 1 && b.y >= r.top - 1 && b.x + b.w <= r.right + 1 && b.y + b.h <= r.bottom + 1;
		for ( let e = el.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement ) {
			const s = getComputedStyle( e );
			if ( 'visible' !== s.overflowY && ! within( e.getBoundingClientRect() ) ) {
				return false;
			}
		}
		return b.x >= 0 && b.y >= 0 && b.x + b.w <= innerWidth && b.y + b.h <= innerHeight;
	};
	inView( where() ) || el.scrollIntoView( { block: 'center', inline: 'nearest', behavior: 'instant' } );
	window.__sweepScrolled = scrolled;
	const b = where();
	return inView( b ) ? b : null;
}
export function unscrollInPage() {
	( window.__sweepScrolled || [] ).forEach( ( [ e, x, y ] ) => {
		e.scrollLeft !== x && e.scrollTo( { left: x, behavior: 'instant' } );
		e.scrollTop !== y && e.scrollTo( { top: y, behavior: 'instant' } );
	} );
}

// In-page: the drawing in a screenshot of an ink box and `pad` pixels round it (`at`: where the box stands in the screenshot): the ink as the pixels show
// it, trimmed to what differs from a flat ground (a glyph does not stand mid-line, so its computed box is a pixel or more out), drawn at its own size:
// { w, h, px } grey 0 to 1 between its darkest and lightest; null where it holds one flat tone.
export async function drawingInPage( [ shot, at ] ) {
	const img = new Image();
	img.src = `data:image/png;base64,${ shot }`;
	await img.decode();
	const whole = new OffscreenCanvas( img.width, img.height ).getContext( '2d', { willReadFrequently: true } );
	whole.drawImage( img, 0, 0 );
	const grey = ( d, n ) => Array.from( { length: n }, ( _, i ) => 0.3 * d[ i * 4 ] + 0.59 * d[ i * 4 + 1 ] + 0.11 * d[ i * 4 + 2 ] );
	const all = grey( whole.getImageData( 0, 0, img.width, img.height ).data, img.width * img.height );
	const corners = [ 0, img.width - 1, img.width * ( img.height - 1 ), img.width * img.height - 1 ].map( ( i ) => all[ i ] );
	let box = at;
	// What the drawing itself covers, where a flat ground lets it be told from the box round it.
	let ink = null;
	if ( Math.max( ...corners ) - Math.min( ...corners ) < 8 ) {
		// A large picture holds more ink pixels than a spread argument list takes.
		let [ x0, y0, x1, y1 ] = [ Infinity, Infinity, -1, -1 ];
		for ( let i = 0; i < all.length; i++ ) {
			if ( Math.abs( all[ i ] - corners[ 0 ] ) > 48 ) {
				const [ x, y ] = [ i % img.width, Math.floor( i / img.width ) ];
				[ x0, y0, x1, y1 ] = [ Math.min( x0, x ), Math.min( y0, y ), Math.max( x1, x ), Math.max( y1, y ) ];
			}
		}
		if ( x1 >= 0 ) {
			box = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
			ink = { w: box.w, h: box.h };
		}
	}
	const [ w, h ] = [ Math.max( 1, Math.min( 48, Math.round( box.w ) ) ), Math.max( 1, Math.min( 48, Math.round( box.h ) ) ) ];
	const g = new OffscreenCanvas( w, h ).getContext( '2d', { willReadFrequently: true } );
	g.drawImage( img, box.x, box.y, box.w, box.h, 0, 0, w, h );
	const l = grey( g.getImageData( 0, 0, w, h ).data, w * h );
	const [ lo, hi ] = [ Math.min( ...l ), Math.max( ...l ) ];
	return hi - lo < 24 ? null : { w, h, ...( ink ? { ink } : {} ), px: l.map( ( v ) => Math.round( ( ( v - lo ) / ( hi - lo ) ) * 100 ) / 100 ) };
}

// The differences of one paired facet: [ { prop, draft, live } ].
export function facetDiffs( d, l, { strictLines = false, narrow = false, ease = null } = {} ) {
	const rows = [];
	const add = ( prop, a, b ) => rows.push( { prop, draft: a, live: b } );
	const [ place, size ] = OFF[ d.type ];
	// Words are placed by where they start; anything else by its centre, so a size change is not also a move.
	const [ a, b ] = 'words' === d.type ? [ [ d.box.x, d.box.y ], [ l.box.x, l.box.y ] ] : [ centre( d.box ), centre( l.box ) ];
	const placed = ! d.inHolder && ! l.inHolder;
	// A box that starts where the draft's does has not moved, however its size differs.
	const moved = Math.abs( d.box.x - l.box.x ) > BOX_TOL || Math.abs( d.box.y - l.box.y ) > BOX_TOL;
	if ( placed && moved && ( Math.abs( a[ 0 ] - b[ 0 ] ) > place || Math.abs( a[ 1 ] - b[ 1 ] ) > place ) ) {
		add( 'position', `${ d.box.x },${ d.box.y }`, `${ l.box.x },${ l.box.y }` );
	}
	// A button label shrunk to fit the words the draft cuts is meant to differ in size (parity/lib/text-shrink.mjs).
	const shrunk = 'words' === d.type && shrunkToFit( d, l, d.style[ 'font-size' ], l.style[ 'font-size' ] );
	const length = 'line' === d.type ? ( 'across' === d.side ? 'w' : 'h' ) : null;
	// An icon is the size of what it draws, not of the box round it: one drawing with more air in its box is the same picture.
	const icon = ( f ) => 'picture' === f.type && f.box.w <= 48 && f.box.h <= 48 && f.drawing?.ink;
	const sameInk = icon( d ) && icon( l ) && Math.abs( d.drawing.ink.w - l.drawing.ink.w ) <= size && Math.abs( d.drawing.ink.h - l.drawing.ink.h ) <= size;
	if ( placed && icon( d ) && icon( l ) ) {
		sameInk || add( 'size', `${ d.drawing.ink.w }x${ d.drawing.ink.h } drawn`, `${ l.drawing.ink.w }x${ l.drawing.ink.h } drawn` );
	} else if ( placed && ! shrunk && ( length ? Math.abs( d.box[ length ] - l.box[ length ] ) > size : ( Math.abs( d.box.w - l.box.w ) > size || ( 'words' !== d.type && Math.abs( d.box.h - l.box.h ) > size ) ) ) ) {
		add( 'size', `${ d.box.w }x${ d.box.h }`, `${ l.box.w }x${ l.box.h }` );
	}
	if ( 'words' === d.type ) {
		wordsKey( d.text ) !== wordsKey( l.text ) ? add( 'words', d.text, l.text ) : plain( d.text ) !== plain( l.text ) && add( 'letter case', d.text, l.text );
		for ( const prop of [ 'font-size', 'font-weight', 'font-style', 'font-family', 'letter-spacing', 'text-decoration', 'text-shadow' ] ) {
			const [ x, y ] = [ d.style[ prop ], l.style[ prop ] ];
			if ( shrunk && ( 'font-size' === prop || ( 'letter-spacing' === prop && Math.abs( x / d.style[ 'font-size' ] - y / l.style[ 'font-size' ] ) < 0.01 ) ) ) {
				continue;
			}
			if ( 'number' === typeof x ? Math.abs( x - y ) > 0.2 : x !== y ) {
				add( prop, x, y );
			}
		}
	}
	const [ dc, lc ] = [ faded( 'words' === d.type ? d.style.color : d.colour, d.fade ), faded( 'words' === l.type ? l.style.color : l.colour, l.fade ) ];
	// A raster picture carries no colour: only a drawn one (a glyph, an svg) is compared.
	if ( 'picture' !== d.type || ( dc && lc ) ) {
		! sameColour( dc, lc ) && add( 'colour', colourText( dc ), colourText( lc ) );
	}
	// An upload of a file whose name the library already holds takes a number after it.
	const numbered = ( x, y ) => x.startsWith( y ) && /^\d{1,2}$/.test( x.slice( y.length ) );
	// A stock photo keeps its long number whatever word the upload puts before it.
	const stock = ( x ) => /\d{10}[0-9a-f]*$/.exec( x )?.[ 0 ] ?? null;
	if ( 'picture' === d.type && d.src && l.src && d.src !== l.src && ! numbered( l.src, d.src ) && ! ( stock( d.src ) && stock( d.src ) === stock( l.src ) ) ) {
		add( 'picture', d.src, l.src );
	}
	// Two pictures of one size can still draw different things: their shapes as they stand on screen.
	// A raster picture shows its opacity nowhere else.
	if ( 'picture' === d.type && ! ( dc && lc ) && Math.abs( ( d.fade ?? 1 ) - ( l.fade ?? 1 ) ) > 0.05 ) {
		add( 'opacity', d.fade, l.fade );
	}
	if ( 'control' !== d.type && ( d.effects ?? '' ) !== ( l.effects ?? '' ) ) {
		add( 'effect', d.effects || 'none', l.effects || 'none' );
	}
	if ( 'picture' === d.type && d.drawing && l.drawing && drawnApart( d.drawing, l.drawing ) > DRAWN_APART ) {
		add( 'drawing', 'as drawn', 'another picture or shape' );
	}
	if ( 'fill' === d.type ) {
		d.image.replace( /url\([^)]*\)/g, 'url()' ) !== l.image.replace( /url\([^)]*\)/g, 'url()' ) && add( 'background image', d.image || 'none', l.image || 'none' );
		! sameValue( 'box-shadow', d.shadow || 'none', l.shadow || 'none', BOX_TOL ) && add( 'shadow', d.shadow || 'none', l.shadow || 'none' );
	}
	if ( [ 'fill', 'outline' ].includes( d.type ) && Math.abs( d.radius - l.radius ) > 1 ) {
		add( 'corner radius', d.radius, l.radius );
	}
	// `strictLines`: a sharp screen's read (tools/act-check.mjs), where 1.5px and 1px are two declared widths and dashed is not dotted.
	if ( [ 'line', 'outline' ].includes( d.type ) && Math.abs( d.thickness - l.thickness ) > ( strictLines ? READ_EPSILON : BOX_TOL ) ) {
		add( 'thickness', d.thickness, l.thickness );
	}
	if ( strictLines && [ 'line', 'outline' ].includes( d.type ) && d.style && l.style && d.style !== l.style ) {
		add( 'line style', d.style, l.style );
	}
	if ( 'control' === d.type && d.looks && l.looks ) {
		rows.push( ...lookDiffs( d.looks, l.looks, { narrow, ease } ) );
	}
	return rows;
}

// How far apart two settled poses may be before they are told apart: px of movement, size and ground, a share of scale, degrees of turn.
const MOVE_TOL = [ 1.5, 1.5, 0.04, 0.04, 1.5 ];
const PX_TOL_LOOK = 1.5;
function samePose( look, v, w ) {
	if ( v === w ) {
		return true;
	}
	const [ a, b ] = [ v, w ].map( ( x ) => String( x ).split( ',' ).map( Number ) );
	const tol = 'transform' === look ? MOVE_TOL : 'ground movement' === look ? [ PX_TOL_LOOK, PX_TOL_LOOK, PX_TOL_LOOK, PX_TOL_LOOK ] : null;
	if ( tol && a.length === tol.length && b.length === tol.length ) {
		return a.every( ( n, i ) => Math.abs( n - b[ i ] ) <= tol[ i ] );
	}
	return sameValue( look.endsWith( 'color' ) ? 'color' : look, v, w, /px$/.test( String( v ) ) ? PX_TOL_LOOK : BOX_TOL );
}

// Whether the clone times a change otherwise than the draft. A hover or press change the draft does not time ('untimed') takes the
// site's normal ease, `ease` (Bean: transition.fast): that ease on the clone is a match and any other timing is not. A clone that changes
// such a look at once differs where an ease could carry it (paint, shadow, movement), and matches where none could. Where the clone's page
// states no ease, any ease stands. A stated 0s ('at once') and a focus look are compared as written.
const EASED = /^(?:color|background-color|border-.*color|box-shadow|fill|stroke|opacity|filter|transform|ground movement)$/;
function timedOtherwise( draft, live, mode, look, ease ) {
	const atOnce = ( t ) => ( 'untimed' === t ? 'at once' : t );
	const stated = draft.filter( ( t ) => 'untimed' !== t );
	if ( ! stated.length && 'focus' !== mode ) {
		const stands = ( t ) => ( 'at once' === atOnce( t ) ? ! EASED.test( look ) : ! ease || t === ease );
		return ! live.every( stands );
	}
	return [ ...new Set( draft.map( atOnce ) ) ].sort().join() !== [ ...new Set( live.map( atOnce ) ) ].sort().join();
}

// The differences of two controls' hover, focus and pressed looks: [ { prop: '<mode> <look>', draft, live } ]. A look one side changes and the other does
// not, a change to another value, or one timed otherwise. `narrow` (below HOVER_FROM): a hover is compared only where the draft states one.
export function lookDiffs( d, l, { narrow = false, ease = null } = {} ) {
	const rows = [];
	const modes = narrow && ! Object.keys( d.hover ?? {} ).length ? [ 'focus', 'active' ] : [ 'hover', 'focus', 'active' ];
	for ( const mode of modes ) {
		for ( const look of new Set( [ ...Object.keys( d[ mode ] ?? {} ), ...Object.keys( l[ mode ] ?? {} ) ] ) ) {
			const [ a, b ] = [ d[ mode ]?.[ look ], l[ mode ]?.[ look ] ];
			const prop = `${ mode } ${ look }`;
			// Only the settled poses one side reaches and the other does not: one control's pieces (its box, words, icon) are one list of poses.
			const lone = ( x, y ) => ( x?.to ?? [] ).filter( ( v ) => ! ( y?.to ?? [] ).some( ( w ) => samePose( look, v, w ) ) );
			const [ onlyDraft, onlyLive ] = [ lone( a, b ), lone( b, a ) ];
			const say = ( x, only ) => ( ! x ? 'no change' : only.length ? only.join( ' | ' ) : 'the same' );
			if ( ! a || ! b || onlyDraft.length || onlyLive.length ) {
				rows.push( { prop, draft: say( a, onlyDraft ), live: say( b, onlyLive ) } );
			} else if ( timedOtherwise( a.timed, b.timed, mode, look, ease ) ) {
				const unstated = 'focus' !== mode && a.timed.every( ( t ) => 'untimed' === t );
				const said = ( timed ) => timed.map( ( t ) => ( 'untimed' === t ? 'at once' : t ) ).join( ' | ' );
				rows.push( { prop: `${ prop } timing`, draft: unstated ? `not stated, so the site's ease${ ease ? ` (${ ease })` : '' }` : a.timed.join( ' | ' ), live: said( b.timed ) } );
			}
		}
	}
	// A press is read with the pointer over the control: what the hover row already says is not said again.
	return rows.filter( ( r ) => ! ( r.prop.startsWith( 'active ' ) && rows.some( ( h ) => h.prop === r.prop.replace( 'active ', 'hover ' ) && h.draft === r.draft && h.live === r.live ) ) );
}

// Whether a ground or outline with no partner is the colour already under it: the smallest earlier ground holding it paints the same, so nothing shows.
function unseen( f, facets ) {
	if ( 'fill' !== f.type || f.image || f.shadow ) {
		return false;
	}
	const holds = ( o ) => o !== f && 'fill' === o.type && o.i < f.i && o.box.x <= f.box.x + BOX_TOL && o.box.y <= f.box.y + BOX_TOL && o.box.x + o.box.w >= f.box.x + f.box.w - BOX_TOL && o.box.y + o.box.h >= f.box.y + f.box.h - BOX_TOL;
	const under = facets.filter( holds ).sort( ( a, b ) => a.box.w * a.box.h - b.box.w * b.box.h )[ 0 ];
	return !! under && sameColour( under.colour, f.colour );
}

// Whether a ground lies wholly under a photograph drawn over it: the frame a picture sits in.
function underPhoto( f, facets ) {
	const holds = ( o ) => 'picture' === o.type && o.photo && o.i > f.i && 1 === o.fade && o.box.x <= f.box.x + BOX_TOL && o.box.y <= f.box.y + BOX_TOL && o.box.x + o.box.w >= f.box.x + f.box.w - BOX_TOL && o.box.y + o.box.h >= f.box.y + f.box.h - BOX_TOL;
	return 'fill' === f.type && facets.some( holds );
}

// The technical rules: a difference a visitor does not see, kept apart under the rule that put it there.
export const RULE_ECHO = 'moved by one difference above it, which says how many moved';
export const RULE_SAME_COLOUR = 'painted over the same colour, so nothing shows';
export const RULE_UNDER_PHOTO = 'a ground wholly under a photograph, so nothing shows';
export const RULE_TAP_AREA = 'a tap area paints nothing (the control\'s own words and ground are compared apart)';
export const RULE_MOCK_BASKET = 'the clone\'s basket is a mock (Item 1, £5.00), so its item words are not the draft\'s';
export const RULE_BARE_LINK = 'a link one side wraps round content both sides draw, with no look of its own: what is seen matches, only what a press does differs';
export const RULE_ANOTHER_LAYER = 'the same look drawn on another layer: what is painted in that place matches';
export const RULE_FOLLOWS_WORDS = 'a line, outline or stroke in the words\' own colour: the colour has its own row';
export const RULE_SAME_LOOK = 'a hover, focus or pressed property of part of a control: what the control paints is compared in its own looks';
export const RULE_FOCUS_RING = 'the universal focus ring (house rule)';
export const RULE_COVERED = 'a press or focus read of an element under the open basket panel, which a visitor cannot reach';
export const RULE_TRANSLATE = 'the same movement written as translate on one side and transform on the other';
export const RULE_PLACEHOLDER = 'the draft\'s design-tool picture placeholder (no photo given yet): the clone draws its own no-photo box there';
export const RULE_CREDIT = 'the design tool\'s photo credit caption on the draft';
export const RULE_SPLIT_TOGGLE = 'the clone\'s separate button for a link\'s submenu (the draft folds it into the link): the same look, needed for keyboard and screen reader';
export const RULE_CLOSE_CROSS = 'a cross drawn by two turned bars on one side and by one icon on the other: the same picture in the same place';
// Rules whose rows are counted in one line, not listed: hundreds of them say one thing.
const COUNTED_RULES = new Set( [ RULE_PLACEHOLDER, RULE_CREDIT, RULE_SPLIT_TOGGLE ] );

// The differences of one state at one width. `draft` and `live` are collectInPage results ({ things, viewport }), `dim` { draft, live } dimFitInPage's,
// `mock` true in a state whose clone basket is mocked. Rows: { type, what: 'missing' | 'extra' | 'differs', label, prop?, draft, live, box, technical? }.
export function compareVisible( draft, live, { dim = null, mock = false, strictLines = false, narrow = false, ease = null } = {} ) {
	// `looked`: where the clone's controls stand whose looks were read on both sides, for the property rows of their parts.
	const compared = ( more ) => echoes( { draft: df.length, live: lf.length, compared: pairs.length, looked: pairs.filter( ( [ d, l ] ) => 'control' === d.type && d.looks && l.looks ).map( ( [ , l ] ) => l.box ), ...more, rows: [ ...rows, ...( more.rows || [] ) ] } );
	const [ df, lf ] = [ facetsOf( draft ), facetsOf( live ) ];
	const { pairs, missing, extra } = pairFacets( df, lf );
	const rows = [];
	const alone = ( f, what, all ) => rows.push( { type: f.type, what, label: f.label, draft: 'missing' === what ? lookOf( f ) : 'nothing', live: 'extra' === what ? lookOf( f ) : 'nothing', box: f.box, ...( f.outside ? { outside: true } : {} ), ...( f.ring ? { technical: RULE_FOCUS_RING } : unseen( f, all ) ? { technical: RULE_SAME_COLOUR } : underPhoto( f, all ) ? { technical: RULE_UNDER_PHOTO } : {} ) } );
	missing.forEach( ( f ) => alone( f, 'missing', df ) );
	extra.forEach( ( f ) => alone( f, 'extra', lf ) );
	// A control only one side has, lying exactly on a picture or words the two sides share and changing nothing under the pointer or a press, shows nothing.
	const shared = ( f, side ) => pairs.some( ( p ) => [ 'picture', 'words', 'fill', 'control' ].includes( p[ side ].type ) && p[ side ] !== f && ( p[ side ].i === f.i || sameBox( p[ side ].box, f.box ) ) );
	const bare = ( f ) => 'control' === f.type && ! Object.entries( f.looks ?? { unread: 1 } ).some( ( [ mode, l ] ) => 'focus' !== mode && Object.keys( l ).length );
	rows.filter( ( r ) => 'control' === r.type && 'differs' !== r.what ).forEach( ( r ) => {
		const side = 'missing' === r.what ? 0 : 1;
		const f = ( side ? extra : missing ).find( ( x ) => 'control' === x.type && x.box === r.box );
		f && bare( f ) && shared( f, side ) && ( r.technical = RULE_BARE_LINK );
	} );
	// A clone-only button that opens something, beside a paired link whose name it holds ("Show submenu for About" beside "About").
	const beside = ( a, b ) => Math.min( a.y + a.h, b.y + b.h ) - Math.max( a.y, b.y ) > 0 && Math.max( a.x, b.x ) - Math.min( a.x + a.w, b.x + b.w ) <= 8;
	const splits = extra.filter( ( f ) => 'control' === f.type && f.toggle && pairs.some( ( [ , l ] ) => 'control' === l.type && l.name && f.name !== l.name && f.name.includes( l.name ) && beside( l.box, f.box ) ) );
	rows.filter( ( r ) => 'extra' === r.what && splits.some( ( f ) => f.box === r.box || sameBox( f.box, r.box ) ) ).forEach( ( r ) => ( r.technical = RULE_SPLIT_TOGGLE ) );
	// A bar turned 45 degrees (two of them about one centre read as one ground) and one picture at that centre on the other side.
	const bar = ( f ) => 'fill' === f.type && /turned -?45deg/.test( f.effects ) && Math.abs( f.box.w - f.box.h ) <= 1;
	const near = ( a, b ) => Math.abs( centre( a.box )[ 0 ] - centre( b.box )[ 0 ] ) <= 4 && Math.abs( centre( a.box )[ 1 ] - centre( b.box )[ 1 ] ) <= 4;
	for ( const [ bars, icons ] of [ [ missing, extra ], [ extra, missing ] ] ) {
		for ( const a of bars.filter( bar ) ) {
			const icon = icons.find( ( f ) => 'picture' === f.type && near( a, f ) );
			icon && rows.filter( ( r ) => [ a.box, icon.box ].includes( r.box ) ).forEach( ( r ) => ( r.technical = RULE_CLOSE_CROSS ) );
		}
	}
	for ( const [ d, l ] of pairs ) {
		for ( const r of facetDiffs( d, l, { strictLines, narrow, ease } ) ) {
			// The focus ring may be drawn as a spread shadow round the control where the draft draws none.
			const ringShadow = 'focus box-shadow' === r.prop && 'no change' === r.draft && /^rgba?\([^)]*\) 0px 0px 0px \d+px$/.test( r.live );
			const technical = /^focus outline/.test( r.prop ) || ringShadow ? RULE_FOCUS_RING : underPhoto( d, df ) && underPhoto( l, lf ) ? RULE_UNDER_PHOTO : 'control' === d.type && ! /^(?:hover|focus|active) /.test( r.prop ) ? RULE_TAP_AREA : mock && 'words' === d.type && /^item \d+$|^£[\d.]+$/i.test( l.text ) ? RULE_MOCK_BASKET : null;
			rows.push( { type: d.type, what: 'differs', label: d.label, ...r, box: d.box, ...( d.outside && l.outside ? { outside: true } : {} ), ...( technical ? { technical } : {} ) } );
		}
	}
	designRows( rows, draft );
	const flat = dim?.draft?.flat || dim?.live?.flat;
	if ( flat ) {
		return { ...compared( flatRows( dim.draft, dim.live ) ) };
	}
	const dimmed = ( x ) => x && ! x.unknown && x.share >= 0.5 && x.alpha >= 0.03;
	if ( dimmed( dim?.draft ) || dimmed( dim?.live ) ) {
		const [ a, b ] = [ dim.draft, dim.live ];
		const far = ( x, y ) => [ 'white', 'black' ].some( ( k ) => x.over[ k ].some( ( v, i ) => Math.abs( v - y.over[ k ][ i ] ) > 5 ) );
		const say = ( x ) => ( x.unknown ? 'not measured' : dimmed( x ) ? `dimmed ${ Math.round( x.alpha * 100 ) }% (white shows as rgb(${ x.over.white.join( ', ' ) }))` : 'not dimmed' );
		if ( ! a || ! b || a.unknown || b.unknown || ( dimmed( a ) !== dimmed( b ) ) || far( a, b ) ) {
			rows.push( { type: 'dimming', what: 'differs', label: 'the page behind the panel', prop: 'colour', draft: a ? say( a ) : 'not measured', live: b ? say( b ) : 'not measured', box: null } );
		}
	}
	return compared( {} );
}

// The rows that are the design tool's own furniture: whatever lies inside an empty picture slot of the draft (on either side), and its credit
// chips. A control's own hover, focus and pressed looks stay: a tile that answers the pointer otherwise is a real difference.
function designRows( rows, draft ) {
	const things = draft?.things || [];
	const slots = things.filter( ( t ) => 'placeholder' === t.design ).map( ( t ) => t.slot );
	const credits = things.filter( ( t ) => 'credit' === t.design ).map( ( t ) => t.box );
	const inside = ( b, s ) => Math.max( 0, Math.min( b.x + b.w, s.x + s.w ) - Math.max( b.x, s.x ) ) * Math.max( 0, Math.min( b.y + b.h, s.y + s.h ) - Math.max( b.y, s.y ) ) >= 0.7 * b.w * b.h;
	for ( const r of rows ) {
		if ( r.technical || ! r.box || /^(?:hover|focus|active) /.test( r.prop ?? '' ) ) {
			continue;
		}
		// The clone has no chip to stand in a credit's place, so only the draft's own credit rows are its.
		if ( 'extra' !== r.what && credits.some( ( c ) => inside( r.box, c ) ) ) {
			r.technical = RULE_CREDIT;
		} else if ( slots.some( ( s ) => inside( r.box, s ) ) ) {
			r.technical = RULE_PLACEHOLDER;
		}
	}
}

// The dimming rows of two sides where one or both pages outside the panel are one flat tone: what a tone is painted as is compared, a fitted side
// saying what it would paint the other's tone as; two different tones with no fit cannot be compared (`undimmed`).
export function flatRows( draft, live ) {
	const painted = ( x, tone ) => x?.over && x.over.black.map( ( b, i ) => b + ( ( x.over.white[ i ] - b ) * tone[ i ] ) / 255 );
	const near = ( a, b, by = 6 ) => a.every( ( v, i ) => Math.abs( v - b[ i ] ) <= by );
	const [ f, other ] = draft?.flat ? [ draft.flat, live ] : [ live.flat, draft ];
	const theirs = other?.flat ? ( near( f.before, other.flat.before ) ? other.flat.after : null ) : painted( other, f.before ) || null;
	const shows = theirs ?? ( other ? null : f.before );
	if ( ! shows ) {
		return { undimmed: 'the two pages behind the panel are different flat tones' };
	}
	if ( near( f.after, shows ) ) {
		return { rows: [] };
	}
	const [ mine, its ] = [ `shows rgb(${ f.after.join( ', ' ) })`, `shows rgb(${ shows.map( Math.round ).join( ', ' ) })` ];
	return { rows: [ { type: 'dimming', what: 'differs', label: 'the page behind the panel', prop: 'colour', draft: draft?.flat ? mine : its, live: draft?.flat ? its : mine, box: null } ] };
}

// Rows that follow from one difference: everything below an element that changed height stands the same distance off. The cause (the thing above them
// whose size or presence accounts for the distance, else the topmost moved thing) says how many moved with it; the others are technical.
export function echoes( result ) {
	const by = new Map();
	for ( const r of result.rows ) {
		if ( 'position' !== r.prop || r.technical || ! r.box ) {
			continue;
		}
		const [ x, y ] = [ r.draft, r.live ].map( ( v ) => String( v ).split( ',' ).map( Number ) );
		const [ dx, dy ] = [ y[ 0 ] - x[ 0 ], y[ 1 ] - x[ 1 ] ];
		if ( Math.abs( dx ) <= 2 && Math.abs( dy ) > 1.5 ) {
			const key = [ ...by.keys() ].find( ( k ) => Math.abs( k - dy ) <= 1.5 ) ?? dy;
			( by.get( key ) ?? by.set( key, [] ).get( key ) ).push( r );
		}
	}
	const height = ( v ) => Number( String( v ).split( 'x' )[ 1 ]?.split( ' ' )[ 0 ] );
	for ( const [ dy, group ] of by ) {
		group.sort( ( a, b ) => a.box.y - b.box.y );
		const cause = result.rows.find( ( r ) => r.box && r.box.y <= group[ 0 ].box.y && ( 'size' === r.prop ? Math.abs( height( r.live ) - height( r.draft ) - dy ) <= 2 : 'differs' !== r.what && Math.abs( r.box.h - Math.abs( dy ) ) <= 0.35 * Math.abs( dy ) && ( 'extra' === r.what ) === dy > 0 ) );
		const followers = cause ? group : group.slice( 1 );
		if ( ! followers.length ) {
			continue;
		}
		const head = cause ?? group[ 0 ];
		head.moved = { n: followers.length, px: Math.round( dy * 10 ) / 10 };
		followers.forEach( ( r ) => ( r.technical = RULE_ECHO ) );
	}
	return result;
}

// The identity of a row, for leaving a state the rows the first read already shows.
export const rowKey = ( r ) => JSON.stringify( [ r.type, r.what, r.label, r.prop ?? '', r.draft, r.live ] );

// One state's visible account for ledger.json: { [width]: { draft, live, compared, loose, rows } | { error } }. `reads` is the ledger's per-width
// { draft, live } page reads (each holding __visible), `loose` counts the things that are in no ledger pair, on each side.
// `lines`: a state whose mocked basket is to hold the draft's lines.
export function visibleState( reads, widths, { mock = false, lines = false } = {} ) {
	if ( process.env.SGS_SWEEP_DUMP ) {
		fs.appendFileSync( process.env.SGS_SWEEP_DUMP, `${ JSON.stringify( { mock, lines, widths, reads: Object.fromEntries( widths.map( ( w ) => [ w, { lines: reads[ w ].lines, draft: { __visible: reads[ w ].draft.__visible, __act: reads[ w ].draft.__act }, live: { __visible: reads[ w ].live.__visible, __act: reads[ w ].live.__act } } ] ) ) } ) }\n` );
	}
	return Object.fromEntries( widths.map( ( w ) => {
		const [ d, l ] = [ reads[ w ].draft.__visible, reads[ w ].live.__visible ];
		const failed = [ [ 'draft', d ], [ 'live', l ] ].filter( ( [ , v ] ) => ! v || v.error );
		if ( failed.length ) {
			return [ w, { error: failed.map( ( [ side, v ] ) => `${ side }: ${ v?.error ?? 'not read' }` ).join( '; ' ), uncompared: ( d?.things?.length ?? 0 ) + ( l?.things?.length ?? 0 ) } ];
		}
		// The surface's own shown things that no ledger pair holds, and how many things the page shows beyond the surface.
		const loose = ( v ) => v.things.filter( ( t ) => ! t.ledger.length && ! t.outside ).length;
		const beyond = ( v ) => v.things.filter( ( t ) => t.outside ).length;
		// A state the run has no action for on the clone was never put there: what the draft shows of it has nothing to be compared with.
		const acted = reads[ w ].live.__act;
		// What the draft draws outside the surface moves on its own (a carousel), so only the surface's own things count.
		const own = d.things.filter( ( t ) => ! t.outside ).length;
		if ( acted && ! acted.log?.length && own && ! l.things.length ) {
			return [ w, { error: 'the clone has no action for this state', uncompared: own } ];
		}
		const unhovered = [ d, l ].reduce( ( n, v ) => n + v.things.filter( ( t ) => undefined !== t.c && ! t.outside && ! t.looks && ! t.seenBefore ).length, 0 );
		// A filled basket whose draft lines could not be read holds made-up items, which compare with nothing.
		if ( lines && ! reads[ w ].lines ) {
			return [ w, { error: 'the draft\'s basket lines could not be read, so the clone\'s basket does not hold them', uncompared: d.things.length } ];
		}
		const lookError = [ d, l ].flatMap( ( v ) => v.things ).find( ( t ) => t.lookError )?.lookError;
			return [ w, { unhovered, ...( lookError ? { lookError } : {} ), ...compareVisible( d, l, { dim: { draft: d.dim, live: l.dim }, mock: mock && ! lines, narrow: Number( w ) < HOVER_FROM, ease: l.ease } ), things: { draft: d.things.length, live: l.things.length }, loose: { draft: loose( d ), live: loose( l ) }, outside: { draft: beyond( d ), live: beyond( l ) } } ];
	} ) );
}

// The matrix cells of one surface: one per read state and width. A state whose elements were not compared is missing, with the count.
export function visibleCells( surface, ledger, widths ) {
	const cells = [];
	for ( const rd of ledger.reads || [] ) {
		for ( const w of widths.filter( ( x ) => rd.widths.includes( x ) ) ) {
			const cell = { surface, axis: 'visible', key: rd.state, width: w };
			const v = ledger.visible?.[ rd.state ]?.[ w ];
			const pw = rd.perWidth?.[ w ] ?? {};
			// A basket state the draft has no control for is the state cell's not applicable.
			if ( /^cart-/.test( rd.state ) && ( pw.missed || [] ).some( ( m ) => m.startsWith( 'draft ' ) ) ) {
				cells.push( { ...cell, status: 'not-applicable', reason: 'the state cannot be reached on the draft' } );
			} else if ( ! v ) {
				cells.push( { ...cell, status: 'missing', reason: `what a visitor sees in this state was not compared (the ledger ran without --visible); ${ pw.draftShown ?? 0 } paired targets are all that was read` } );
			} else if ( v.skipped ) {
				cells.push( { ...cell, status: 'not-applicable', reason: v.skipped } );
			} else if ( v.error ) {
				cells.push( { ...cell, status: 'missing', reason: `${ v.uncompared } shown elements were not compared: ${ v.error }` } );
			} else if ( OPENING_STATE.test( rd.state ) && ! v.things.draft && ! v.things.live ) {
				cells.push( { ...cell, status: 'missing', reason: 'the state showed nothing new on either side, so nothing of it was compared' } );
			} else {
				v.undimmed && cells.push( { ...cell, key: `${ rd.state } dimming`, status: 'missing', reason: `the dimming behind what the state drew was not compared: ${ v.undimmed }` } );
				v.unhovered > 0 && cells.push( { ...cell, key: `${ rd.state } pointer looks`, status: 'missing', reason: `the hover, focus and pressed looks of ${ v.unhovered } shown controls were not read${ v.lookError ? ` (${ v.lookError })` : '' }` } );
				cells.push( { ...cell, status: 'read', diffs: v.rows.filter( ( r ) => ! r.technical && ! r.outside ).length, compared: `${ v.things.draft } things shown on the draft, ${ v.things.live } on the clone (${ v.loose.draft } and ${ v.loose.live } of the surface's own in no ledger pair); ${ v.compared } facets paired; ${ v.rows.filter( ( r ) => r.outside && ! r.technical ).length } differences elsewhere on the page` } );
			}
		}
	}
	return cells;
}

const ELEMENT_STATE = /(?:^| )(hover|focus|active)$/;
// The paints CSS draws in the element's own colour where none is set for them.
const INK_KEY = /^(?:border(?:-\w+)?-color|outline-color|text-decoration-color|-webkit-text-stroke-color)$/;
const coloursIn = ( v ) => String( v ).match( /rgba?\([^)]*\)/g ) ?? [ String( v ) ];
// Whether a row's two values are, side for side, the two values of the same element's `color` row in the same state: a paint that only
// follows the words, drawn or not.
const followsWords = ( r, rows ) => INK_KEY.test( r.key ) && rows.some( ( c ) => 'color' === c.key && c.ref === r.ref && c.slot === r.slot && c.state === r.state && coloursIn( r.draft ).every( ( x ) => x === c.draft ) && coloursIn( r.live ).every( ( x ) => x === c.live ) );
const PAINT_KEY = /^(?:background|border|box-shadow|outline)/;
// The properties whose change under a pointer, focus or press the pointer compare reads from what is painted.
const LOOK_KEY = /^(?:color|background-color|border(?:-\w+)?-color|box-shadow|outline-color|text-decoration-color|transform|translate|padding-left)$/;
const holds = ( a, b, by = 6 ) => b.x >= a.x - by && b.y >= a.y - by && b.x + b.w <= a.x + a.w + by && b.y + b.h <= a.y + a.h + by;
// Whether an element-state row's element is part of a control both sides draw and both had their looks read (in the row's state, or in the first state,
// which later ones leave a control to): the control's own rows then say every difference of what it paints.
function comparedAsPainted( r, ledger, state ) {
	const first = ledger.reads?.[ 0 ]?.state;
	return !! r.box && LOOK_KEY.test( r.key.replace( /^::(?:before|after) /, '' ) ) && ( r.widths || [] ).some( ( w ) => [ state, first ].some( ( s ) => ( ledger.visible?.[ s ]?.[ w ]?.looked ?? [] ).some( ( c ) => holds( c, r.box ) ) ) );
}

const offsetOf = ( v ) => {
	const s = String( v );
	const m = /matrix\(\s*1,\s*0,\s*0,\s*1,\s*(-?[\d.]+),\s*(-?[\d.]+)\s*\)/.exec( s );
	if ( m ) {
		return `${ +m[ 1 ] },${ +m[ 2 ] }`;
	}
	if ( 'none' === s ) {
		return '0,0';
	}
	const t = /^(-?[\d.]+)px(?: (-?[\d.]+)px)?$/.exec( s );
	return t ? `${ +t[ 1 ] },${ +( t[ 2 ] ?? 0 ) }` : null;
};
const overlaps = ( a, b ) => a && b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// The ledger's property rows of a surface put where a person reads them: `accepted` (a divergences entry rules them), `technical` (a rule above),
// `hover` (a difference of a hover, focus or pressed look, which the visible compare does not take), `rest` (everything else, held in LEDGER.md).
export function rankLedgerRows( ledger, divergences, surface ) {
	const out = { accepted: [], technical: [], hover: [], rest: [] };
	// A ledger.json row (lib/ledger-row.mjs::asRunRow) holds its property, part and live read under their own names.
	const rows = ( ledger.rows || [] ).map( ( r ) => ( { ...r, key: r.property ?? r.key, slot: r.part ?? r.slot, box: r.live?.box ?? r.box, live: r.live && 'object' === typeof r.live && 'value' in r.live ? r.live.value : r.live, state: 'rest' === r.state ? undefined : r.state } ) );
	const mine = ( divergences || [] ).filter( ( e ) => ( e.surfaces ? e.surfaces.includes( surface ) : String( e.scope ?? '' ).split( /\s+/ ).includes( surface ) ) );
	// A transform row and a translate row of one element and state that move by the same amount.
	const moved = new Set();
	for ( const t of rows.filter( ( r ) => 'transform' === r.key ) ) {
		const other = rows.find( ( r ) => 'translate' === r.key && r.ref === t.ref && r.slot === t.slot && r.state === t.state );
		if ( other && offsetOf( t.draft ) && offsetOf( t.draft ) === offsetOf( other.live ) && offsetOf( t.live ) === offsetOf( other.draft ) ) {
			moved.add( t ).add( other );
		}
	}
	for ( const r of rows ) {
		const [ , element = null ] = ELEMENT_STATE.exec( r.state ?? '' ) ?? [];
		const state = String( r.state ?? '' ).replace( ELEMENT_STATE, '' ) || ledger.reads?.[ 0 ]?.state;
		const block = r.block ? blockClass( r.block ) : null;
		const ruled = mine.find( ( e ) => ( r.widths || [] ).some( ( w ) => divergenceFor( [ 'transform' === e.property && 'translate' === r.key ? { ...e, property: 'translate' } : e ], { state: element ?? state, width: w }, { key: r.key, ref: r.ref, block, part: r.slot ?? '', ...( 'hover' === element ? { kind: 'hover' } : {} ), ...( r.pseudo ? { pseudo: r.pseudo } : {} ) } ) ) );
		if ( ruled ) {
			out.accepted.push( { ...r, ruling: `${ ruled.id } (${ ruled.expected?.rule ?? `value ${ ruled.expected?.value }` }): ${ ruled.reason }` } );
		} else if ( 'focus' === element && /^(?:outline|box-shadow)/.test( r.key ) ) {
			out.technical.push( { ...r, technical: RULE_FOCUS_RING } );
		} else if ( element && /^cart-/.test( state ) ) {
			out.technical.push( { ...r, technical: RULE_COVERED } );
		} else if ( moved.has( r ) ) {
			out.technical.push( { ...r, technical: RULE_TRANSLATE } );
		} else if ( element && comparedAsPainted( r, ledger, state ) ) {
			out.technical.push( { ...r, technical: RULE_SAME_LOOK } );
		} else if ( element && followsWords( r, rows ) ) {
			out.technical.push( { ...r, technical: RULE_FOLLOWS_WORDS } );
		} else if ( element ) {
			out.hover.push( r );
		} else if ( PAINT_KEY.test( r.key ) && r.box && ( r.widths || [] ).every( ( w ) => {
			const v = ledger.visible?.[ state ]?.[ w ];
			return v?.rows && ! v.rows.some( ( x ) => [ 'fill', 'line', 'outline', 'dimming' ].includes( x.type ) && ( ! x.box || overlaps( x.box, r.box ) ) );
		} ) ) {
			out.technical.push( { ...r, technical: RULE_ANOTHER_LAYER } );
		} else {
			out.rest.push( r );
		}
	}
	return out;
}

// The order a person reads the noticed rows in: what is not there, then what differs, by how much it shows.
const ORDER = [ 'missing', 'extra', 'words', 'picture', 'dimming', 'colour', 'size', 'position' ];
const rankOf = ( r ) => {
	if ( /^(?:hover|focus|active) /.test( r.prop ?? '' ) ) {
		return ORDER.length + 1;
	}
	const i = ORDER.indexOf( 'differs' !== r.what ? r.what : 'dimming' === r.type ? 'dimming' : r.prop );
	return -1 === i ? ORDER.length : i;
};

// The visible rows of a matrix's surfaces, one per difference with the widths it shows at: [ { surface, state, widths, ...row } ], ranked.
export function visibleRows( surface, ledger ) {
	const by = new Map();
	for ( const [ state, widths ] of Object.entries( ledger.visible || {} ) ) {
		for ( const [ w, v ] of Object.entries( widths ) ) {
			for ( const r of v.rows || [] ) {
				// A move or a resize is one difference however its numbers change from width to width.
				const key = `${ state }|${ [ 'position', 'size' ].includes( r.prop ) ? JSON.stringify( [ r.type, r.label, r.prop ] ) : rowKey( r ) }|${ r.technical ?? '' }`;
				const had = by.get( key ) ?? by.set( key, { surface, state, widths: [], ...r } ).get( key );
				! had.widths.includes( Number( w ) ) && had.widths.push( Number( w ) );
			}
		}
	}
	return [ ...by.values() ].sort( ( a, b ) => rankOf( a ) - rankOf( b ) );
}

const short = ( v ) => String( v ?? '' ).replace( /\|/g, '\\|' ).replace( /\s+/g, ' ' ).slice( 0, 90 );
export const noticedLine = ( r ) => {
	const what = 'differs' !== r.what ? `${ r.what } ${ r.type } "${ short( r.label ) }" (${ short( 'missing' === r.what ? r.draft : r.live ) })${ r.box ? ` at ${ r.box.x },${ r.box.y } ${ r.box.w }x${ r.box.h }` : '' }` : `${ r.type } "${ short( r.label ) }" ${ r.prop }: ${ short( r.draft ) } -> ${ short( r.live ) }`;
	return `- ${ what }${ r.moved ? `; and ${ r.moved.n } below it move by the same ${ r.moved.px }px` : '' } [${ r.widths.join( '/' ) }]`;
};
const ledgerLine = ( r ) => `- ${ r.ref ?? r.draftKey } ${ r.block ?? '' }${ r.slot ? ` ${ r.slot }` : '' } ${ r.key }${ r.state ? ` (${ r.state })` : '' }: ${ short( JSON.stringify( r.draft ) ) } -> ${ short( JSON.stringify( r.live ) ) } [${ ( r.widths || [] ).join( '/' ) }]`;

// How many of the differences outside the surfaces read the Markdown lists; matrix.json holds all.
const ELSEWHERE_LISTED = 40;

// The matrix's three reading sections: `noticed` (visibleRows without a rule, and ledger hover-state rows), `technical`, `accepted`.
export function noticedMarkdown( { noticed = [], hover = [], technical = [], accepted = [], motion = [], rest = {} } ) {
	const out = [ '## What a visitor would notice', '' ];
	// One difference seen in several states or surfaces is one row, under the first, naming the others and every width.
	const found = new Map();
	const push = ( r, what, say ) => {
		const had = found.get( what ) ?? found.set( what, { r: { ...r, widths: [ ...( r.widths || [] ) ] }, say, places: [] } ).get( what );
		had.r.widths = [ ...new Set( [ ...had.r.widths, ...( r.widths || [] ) ] ) ].sort( ( a, b ) => a - b );
		const place = `${ r.surface }, ${ r.state }`;
		! had.places.includes( place ) && had.places.push( place );
	};
	noticed.filter( ( r ) => ! r.outside ).forEach( ( r ) => push( r, rowKey( r ), noticedLine ) );
	hover.forEach( ( r ) => push( r, ledgerLine( { ...r, state: '', widths: [] } ), ledgerLine ) );
	const groups = new Map();
	for ( const { r, say, places: [ first, ...others ] } of found.values() ) {
		( groups.get( first ) ?? groups.set( first, [] ).get( first ) ).push( `${ say( r ) }${ others.length ? ` (also in ${ others.join( '; ' ) })` : '' }` );
	}
	const moving = motion.map( ( r ) => `- ${ r.label }: draft ${ short( r.draft ) }, clone ${ short( r.live ) } [${ r.widths.join( '/' ) }] (${ r.surface })` );
	groups.size || moving.length || out.push( 'Nothing: every shown element is paired and looks the same.', '' );
	for ( const [ name, lines ] of groups ) {
		out.push( `### ${ name } (${ lines.length })`, '', ...lines, '' );
	}
	moving.length && out.push( `### Movement, presses, scrolling, paint and lines (${ moving.length })`, '', ...moving, '' );
	const elsewhere = [ ...new Map( noticed.filter( ( r ) => r.outside ).map( ( r ) => [ `${ r.state }|${ rowKey( r ) }`, r ] ) ).values() ];
	elsewhere.length && out.push( `## Elsewhere on the page, outside the surface read (${ elsewhere.length })`, '', ...elsewhere.slice( 0, ELSEWHERE_LISTED ).map( ( r ) => `${ noticedLine( r ) } (${ r.surface }, ${ r.state })` ), elsewhere.length > ELSEWHERE_LISTED ? `- and ${ elsewhere.length - ELSEWHERE_LISTED } more in matrix.json (\`reading.noticed\`, \`outside\`); the surface that draws them lists them as its own.` : '', '' );
	out.push( '## Technical differences', '' );
	const rules = new Map();
	technical.forEach( ( r ) => ( rules.get( r.technical ) ?? rules.set( r.technical, [] ).get( r.technical ) ).push( r.what ? `${ noticedLine( r ) } (${ r.surface }, ${ r.state })` : `${ ledgerLine( r ) } (${ r.surface })` ) );
	for ( const [ rule, lines ] of rules ) {
		out.push( `### ${ rule } (${ lines.length })`, '', ...( COUNTED_RULES.has( rule ) ? [ `${ lines[ 0 ] }${ lines.length > 1 ? ` and ${ lines.length - 1 } more like it (matrix.json \`reading.technical\`)` : '' }` ] : lines ), '' );
	}
	for ( const [ surface, n ] of Object.entries( rest ) ) {
		n && out.push( `- ${ surface }: ${ n } further property rows of paired elements are in ledger/${ surface }/LEDGER.md.` );
	}
	out.push( '', `## Accepted by a ruling (${ accepted.length })`, '', ...accepted.map( ( r ) => `${ r.label ? `- ${ r.label } ${ r.prop ?? r.what }: ${ short( r.draft ) } -> ${ short( r.live ) } [${ r.widths.join( '/' ) }]` : ledgerLine( r ) } (${ r.surface }) ${ r.ruling }` ), '' );
	return out.join( '\n' );
}
