// The in-page half of Fill's draft read (lib/fill-read.mjs::readDraft): collectMany runs inside the draft page through
// page.evaluate, so it holds everything it uses; the walker's collectors arrive as source text.

// In-page. Collects every job's pair snapshot with the walker's collectPair, plus what Fill adds: the exact border box,
// whether it takes part in flow, the element's own words and link, and (a block holding other blocks) its own text
// styles. jobs: [{ id, finder, mark (a number: stamp the element so slot finders scope to it), own, stampOnly (stamp the
// element as the job's node's own and read nothing: lib/region-stand-in.mjs) }].
export async function collectMany( [ jobs, collectSrc, resolveSrc, paintSrc, props, pseudoProps, scopeAttr ] ) {
	// eslint-disable-next-line no-new-func
	const collect = new Function( `return (${ collectSrc });` )();
	// eslint-disable-next-line no-new-func
	const resolve = new Function( `return (${ resolveSrc });` )();
	let decorated = null;
	let lineReaders = null;
	const ctx = document.createElement( 'canvas' ).getContext( '2d' );
	// The one colour every visible shape of an element's inline drawings is painted in (fill and stroke), or null where it holds no drawing,
	// a paint is no plain colour (a gradient) or the shapes use two or more.
	// The draft's `::-webkit-scrollbar` rules that apply here, read from its stylesheets: a pointed-at thumb is no computed style.
	let barRulesFound = null;
	const barRules = () => {
		if ( barRulesFound ) {
			return barRulesFound;
		}
		barRulesFound = [];
		const walk = ( rules ) => {
			for ( const r of rules ) {
				if ( r.selectorText ) {
					for ( const sel of r.selectorText.split( ',' ) ) {
						const m = /^(.*?)::-webkit-scrollbar(-thumb|-track)?(:hover)?$/.exec( sel.trim() );
						m && barRulesFound.push( { base: m[ 1 ].trim() || '*', part: m[ 2 ] ? m[ 2 ].slice( 1 ) : 'bar', hover: !! m[ 3 ], style: r.style } );
					}
				} else if ( r.cssRules && ( ! r.media || window.matchMedia( r.media.mediaText ).matches ) ) {
					walk( r.cssRules );
				}
			}
		};
		for ( const sheetOf of document.styleSheets ) {
			try {
				walk( sheetOf.cssRules );
			} catch {
				// A sheet from another origin cannot be read; it styles no draft bar.
			}
		}
		return barRulesFound;
	};
	// What those rules state for one box's bar: the thumb, track and pointed-at thumb, its thickness and corners; null where
	// none paints it or the box hides it.
	const barParts = ( el ) => {
		const mine = barRules().filter( ( r ) => {
			try {
				return el.matches( r.base );
			} catch {
				return false;
			}
		} );
		const said = ( part, hover, prop ) => mine.filter( ( r ) => r.part === part && r.hover === hover ).map( ( r ) => r.style.getPropertyValue( prop ) ).filter( Boolean ).at( -1 ) ?? null;
		if ( 'none' === said( 'bar', false, 'display' ) ) {
			return null;
		}
		const parts = {
			thumb: said( 'thumb', false, 'background-color' ),
			track: said( 'track', false, 'background-color' ),
			hover: said( 'thumb', true, 'background-color' ),
			width: said( 'bar', false, 'width' ),
			height: said( 'bar', false, 'height' ),
			thumbRadius: said( 'thumb', false, 'border-top-left-radius' ),
			trackRadius: said( 'track', false, 'border-top-left-radius' ),
			thumbBorder: said( 'thumb', false, 'border-top-width' ),
		};
		return parts.thumb ? parts : null;
	};
	// A sideways row the draft's own pointer handler drags: a mouse pressed on it and moved writes its scroll position. The gesture
	// is made and undone on the spot, then pressed once more without moving so the draft does not take the next click for a drag.
	const dragsRow = ( el ) => {
		const props = Object.keys( el ).find( ( k ) => k.startsWith( '__reactProps' ) );
		if ( ! ( props && el[ props ].onPointerDown ) && ! el.onpointerdown ) {
			return false;
		}
		if ( ! /^(auto|scroll)$/.test( getComputedStyle( el ).overflowX ) || el.scrollWidth <= el.clientWidth + 1 ) {
			return false;
		}
		const at = el.scrollLeft;
		const style = el.getAttribute( 'style' );
		const send = ( type, x ) => el.dispatchEvent( new PointerEvent( type, { bubbles: true, cancelable: true, pointerType: 'mouse', pointerId: 1, button: 0, buttons: 'pointerup' === type ? 0 : 1, clientX: x } ) );
		send( 'pointerdown', 200 );
		send( 'pointermove', 100 );
		let moved = el.scrollLeft !== at;
		send( 'pointermove', 300 );
		moved = moved || el.scrollLeft !== at;
		send( 'pointerup', 300 );
		send( 'pointerdown', 200 );
		send( 'pointerup', 200 );
		el.scrollLeft = at;
		null === style ? el.removeAttribute( 'style' ) : el.setAttribute( 'style', style );
		return moved;
	};
	const oneDrawnColour = ( el ) => {
		const seen = new Set();
		for ( const x of el.querySelectorAll( 'path, circle, rect, ellipse, line, polyline, polygon, text' ) ) {
			const g = getComputedStyle( x );
			// A shape held for reuse (defs, a clip path, a mask, a symbol) draws no box of its own.
			if ( ! x.getClientRects().length || 'hidden' === g.visibility ) {
				continue;
			}
			for ( const v of [ g.fill, 0 === parseFloat( g.strokeWidth ) ? 'none' : g.stroke ] ) {
				if ( 'none' !== v && ! /^rgba\([^)]*,\s*0\)$/.test( v ) ) {
					seen.add( /^(?:rgb|color|oklch|oklab|lab|lch)/.test( v ) ? srgb( v ) : 'other' );
				}
			}
		}
		return 1 === seen.size && ! seen.has( 'other' ) ? [ ...seen ][ 0 ] : null;
	};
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
	// Every target's element is stamped with its node first, so a layout read never descends into an element another node owns
	// (parity/lib/paint.mjs::layoutElement). Each node's root is stamped before any other target is resolved: a derived slot
	// (lib/part-derive.mjs::graphicIn) takes a drawing as its node's own only where no other node's stamp sits between them,
	// so one listed before a nested block would take that block's icon as its node's one drawing. An element a root holds keeps its
	// node's stamp whatever part of another node resolves to it.
	const roots = new Set( jobs.filter( ( x ) => x.root || x.stampOnly ) );
	const rooted = new Set();
	for ( const j of roots ) {
		const el = resolve( j.finder );
		el?.setAttribute( 'data-fill-owner', String( j.owner ) );
		// A width alternative stands for its node's root: its element keeps its own layout (parity/lib/collect.mjs::collectPair).
		el && j.layoutSelf && el.setAttribute( 'data-fill-layout-self', '1' );
		el && rooted.add( el );
	}
	for ( const j of jobs.filter( ( x ) => ! roots.has( x ) && ! x.boxOnly ) ) {
		const el = resolve( j.finder );
		el && ! rooted.has( el ) && el.setAttribute( 'data-fill-owner', String( j.owner ) );
		// A part of a node (a slot target) is marked, so a width alternative's own layout never descends into it (parity/lib/collect.mjs).
		el && ! rooted.has( el ) && ! j.stampOnly && el.setAttribute( 'data-fill-part', '1' );
	}
	// The room an element's in-flow content takes along each axis, its own padding and border included: the span of its child
	// boxes (a display: contents child stands for its own children) with their margins, and never less than the box plus what
	// overflows it. Overflow an out-of-flow descendant makes (a count badge on a button's corner) is not the content's, so there
	// the child boxes alone answer, and text of the element's own, whose line box is taller than its glyph box, gives no answer.
	// Null for an inline element, a replaced one, a form control and a shadow host: their content is not their children.
	const contentRoom = ( el, box ) => {
		const c = getComputedStyle( el );
		if ( /^(inline|contents|none)$/.test( c.display ) || el.shadowRoot || el.ownerSVGElement || /^(img|svg|video|canvas|iframe|object|embed|input|select|textarea)$/.test( el.localName ) ) {
			return null;
		}
		const px = ( v ) => parseFloat( v ) || 0;
		const boxes = [];
		let words = false;
		const take = ( parent ) => parent.childNodes.forEach( ( n ) => {
			if ( 3 === n.nodeType && /\S/.test( n.data ) ) {
				const range = document.createRange();
				range.selectNodeContents( n );
				boxes.push( range.getBoundingClientRect() );
				words = true;
			} else if ( 1 === n.nodeType ) {
				const cs = getComputedStyle( n );
				if ( 'contents' === cs.display ) {
					take( n );
				} else if ( 'none' !== cs.display && ! [ 'absolute', 'fixed' ].includes( cs.position ) ) {
					const b = n.getBoundingClientRect();
					boxes.push( { left: b.left - px( cs.marginLeft ), right: b.right + px( cs.marginRight ), top: b.top - px( cs.marginTop ), bottom: b.bottom + px( cs.marginBottom ) } );
				}
			}
		} );
		take( el );
		const pinned = () => [ ...el.querySelectorAll( '*' ) ].filter( ( n ) => [ 'absolute', 'fixed' ].includes( getComputedStyle( n ).position ) ).map( ( n ) => n.getBoundingClientRect() );
		const axis = ( near, far, edges, size, over ) => {
			const own = edges.reduce( ( sum, p ) => sum + px( c[ p ] ), 0 );
			const span = boxes.length ? Math.max( ...boxes.map( ( b ) => b[ far ] ) ) - Math.min( ...boxes.map( ( b ) => b[ near ] ) ) : 0;
			const spills = over > 1 && pinned().some( ( b ) => b[ far ] > box[ far ] - px( c[ edges[ 3 ] ] ) );
			if ( spills && words ) {
				return null;
			}
			return Math.round( Math.max( span + own, over > 1 && ! spills ? size + over : 0 ) * 1000 ) / 1000;
		};
		const w = axis( 'left', 'right', [ 'paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth' ], box.width, el.scrollWidth - el.clientWidth );
		const h = axis( 'top', 'bottom', [ 'paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth' ], box.height, el.scrollHeight - el.clientHeight );
		return { ...( null === w ? {} : { w } ), ...( null === h ? {} : { h } ) };
	};
	// A line of words parted by a drawn separator (`<b>name</b> · date`): a block holding each side as its own item spaces them with a
	// column gap, so the element's gap is the space drawn before the separator, not the 0 block flow reads. Null for anything else.
	const separatorSpace = ( el ) => {
		if ( /flex|grid|none|contents/.test( getComputedStyle( el ).display ) ) {
			return null;
		}
		const [ first, text ] = [ ...el.childNodes ].filter( ( n ) => 8 !== n.nodeType && ( 3 !== n.nodeType || /\S/.test( n.data ) ) );
		const found = 1 === first?.nodeType && /\S/.test( first.textContent ) && 3 === text?.nodeType && /^(\s+)[\u00b7\u2022|\u2013\u2014/](?=\s)/.exec( text.data );
		if ( ! found ) {
			return null;
		}
		const glyph = document.createRange();
		glyph.setStart( text, found[ 1 ].length );
		glyph.setEnd( text, found[ 0 ].length );
		const at = glyph.getBoundingClientRect();
		const before = [ ...first.getClientRects() ].filter( ( r ) => r.width > 0 && r.top < at.bottom && r.bottom > at.top ).map( ( r ) => r.right );
		const gap = at.width && before.length ? at.left - Math.max( ...before ) : -1;
		return gap >= 0 ? Math.round( gap * 10 ) / 10 : null;
	};
	// A finite animation playing forward is held at its end while the page is read, so a fade still running is never read as styling.
	// Timers run on, and a looping or reversed animation is left alone. Held again after an await, during which a timer can start one.
	const held = new Map();
	const hold = () => {
		for ( const a of document.getAnimations() ) {
			const end = a.effect?.getComputedTiming().endTime;
			if ( 'running' === a.playState && a.playbackRate > 0 && a.timeline === document.timeline && Number.isFinite( end ) ) {
				held.has( a ) || held.set( a, a.currentTime ?? 0 );
				a.pause();
				a.currentTime = end;
			}
		}
	};
	hold();
	// The inherited text properties on which the words drawn in an element differ: a value read at the element is then one part's,
	// never every word's (lib/fill-part-pairing.mjs::rootIsPart).
	const TEXT_PROPS = [ 'color', 'font-family', 'font-size', 'font-style', 'font-weight', 'letter-spacing', 'line-height', 'text-transform' ];
	const mixedText = ( el, skip ) => {
		const walker = document.createTreeWalker( el, NodeFilter.SHOW_TEXT );
		const seen = TEXT_PROPS.map( () => new Set() );
		const range = document.createRange();
		for ( let t = walker.nextNode(); t; t = walker.nextNode() ) {
			const p = t.parentElement;
			if ( ! /\S/.test( t.data ) || skip.some( ( s ) => s.contains( p ) ) ) {
				continue;
			}
			range.selectNodeContents( t );
			const b = range.getBoundingClientRect();
			const s = getComputedStyle( p );
			// Words a visitor sees: not hidden, and not clipped to a pixel for screen readers only.
			if ( b.width > 1 && b.height > 1 && 'visible' === s.visibility && p.getBoundingClientRect().width !== 1 ) {
				TEXT_PROPS.forEach( ( name, i ) => seen[ i ].add( s.getPropertyValue( name ) ) );
			}
		}
		return TEXT_PROPS.filter( ( _, i ) => seen[ i ].size > 1 );
	};
	// The inherited properties every element inside a box shows the same as the box does (`sameInside`): one of them written on
	// the box passes nothing inside that the draft does not already show (the leak guard, lib/fill-residual-css.mjs).
	const SAME_PROPS = [ ...TEXT_PROPS, 'cursor', 'direction', 'text-align', 'text-shadow', 'text-underline-offset', 'text-wrap' ];
	// A form control left at the browser's own pointer shape never takes the box's, so it does not count against it.
	const ownShape = ( x, cursor ) => x.matches( 'input, select, textarea, button' ) && /^(auto|default)$/.test( cursor );
	const sameInside = ( el ) => {
		const own = getComputedStyle( el );
		let same = SAME_PROPS.map( ( name ) => [ name, own.getPropertyValue( name ) ] );
		for ( const x of el.querySelectorAll( '*' ) ) {
			if ( ! same.length ) {
				break;
			}
			const s = getComputedStyle( x );
			same = same.filter( ( [ name, value ] ) => s.getPropertyValue( name ) === value || ( 'cursor' === name && ownShape( x, s.cursor ) ) );
		}
		return same.map( ( [ name ] ) => name );
	};
	// A pointer shape carried down from a read box that shows it on everything inside is that box's to write: stated again on
	// each part it would outrank what the box shows while a visitor drags. A box of another block keeps the shape off itself
	// where a part of it shows another one (arrows drawn outside the draft's own row), so the inner block states its own.
	const whole = new Map();
	let readAt = null;
	const carried = ( el, owner, cursor ) => {
		if ( undefined === cursor ) {
			return false;
		}
		readAt ??= jobs.filter( ( x ) => ! x.stampOnly ).map( ( x ) => [ resolve( x.finder ), x.owner ] ).filter( ( [ e ] ) => e );
		let up = el.parentElement;
		while ( up && ! readAt.some( ( [ e ] ) => e === up ) ) {
			up = up.parentElement;
		}
		if ( ! up || getComputedStyle( up ).cursor !== cursor ) {
			return false;
		}
		whole.has( up ) || whole.set( up, sameInside( up ).includes( 'cursor' ) );
		const owners = readAt.filter( ( [ e ] ) => e === up ).map( ( [ , o ] ) => o );
		return whole.get( up ) && ( owners.includes( owner ) || owners.some( ( o ) => readAt.every( ( [ e, x ] ) => x !== o || getComputedStyle( e ).cursor === cursor ) ) );
	};
	// The text sizes an element carries that nothing drawn in it shows (`unshownText`): `font-size` and `line-height` size words and the
	// line a box of inline content lays them on, so an element whose every word and line states its own (a <button> row with the browser's
	// 13.333px round spans of 12px and 19px) shows neither. A control's own words, a pseudo-element's, and an empty element a script may
	// still fill count as words; the children of a flex or grid box compute to blocks, so such a box lays no line.
	const NO_WORDS = new Set( [ 'IMG', 'SVG', 'PICTURE', 'SOURCE', 'VIDEO', 'AUDIO', 'CANVAS', 'IFRAME', 'BR', 'HR', 'SCRIPT', 'STYLE', 'TEMPLATE' ] );
	const sizeKeys = ( s ) => ( { 'font-size': s.fontSize, 'line-height': 'normal' === s.lineHeight ? `normal ${ s.fontSize } ${ s.fontFamily }` : s.lineHeight } );
	// Whether an element draws generated content (words or a mark from ::before or ::after).
	const generated = ( x ) => [ '::before', '::after' ].some( ( p ) => ! [ 'none', 'normal', '""' ].includes( getComputedStyle( x, p ).content ) );
	const unshownText = ( el ) => {
		const own = sizeKeys( getComputedStyle( el ) );
		const open = new Set( Object.keys( own ) );
		const stack = [ el ];
		while ( open.size && stack.length ) {
			const x = stack.pop();
			if ( NO_WORDS.has( x.tagName.toUpperCase() ) ) {
				continue;
			}
			const s = getComputedStyle( x );
			const kids = [ ...x.children ];
			const draws = [ 'INPUT', 'SELECT', 'TEXTAREA' ].includes( x.tagName ) || !! x.shadowRoot || ! x.childNodes.length
				|| [ ...x.childNodes ].some( ( n ) => 3 === n.nodeType && /\S/.test( n.data ) )
				|| generated( x )
				|| kids.some( ( k ) => /^inline/.test( getComputedStyle( k ).display ) );
			if ( draws ) {
				const at = sizeKeys( s );
				[ ...open ].filter( ( k ) => at[ k ] === own[ k ] ).forEach( ( k ) => open.delete( k ) );
			}
			stack.push( ...kids );
		}
		return [ ...open ];
	};
	// The text looks an element holds no words of its own to show (`notOwnText`): colour, weight and letter spacing read on such a box
	// are its children's. A control's words, a pseudo-element's and a text node of its own count; a drawing held directly takes its colour.
	// A family, size, slant or case is read from the first words in the box (`shown`), so it is the box's own only where the box has
	// that very value: a group box whose title is 22px in the heading face gives neither to the buttons under the title.
	const notOwnText = ( el, shown = {} ) => {
		const holds = [ 'INPUT', 'SELECT', 'TEXTAREA' ].includes( el.tagName )
			|| [ ...el.childNodes ].some( ( n ) => 3 === n.nodeType && /\S/.test( n.data ) )
			|| generated( el );
		if ( holds ) {
			return [];
		}
		const drawing = [ ...el.children ].some( ( k ) => 'SVG' === k.tagName.toUpperCase() );
		return [ ...( drawing ? [] : [ 'color' ] ), 'font-weight', 'letter-spacing',
			...[ 'font-family', 'font-size', 'font-style', 'text-transform' ].filter( ( p ) => undefined !== shown[ p ] && shown[ p ] !== getComputedStyle( el ).getPropertyValue( p ) ) ];
	};
	// A row whose cells are parts of different blocks (the column headings over a small table of fields, each one printed by the field
	// under it) is read by none of them: the space above and below the row is then each cell's own, added to the cell's margin.
	// A cell that is a block's root keeps its own: the space round a block is its parent's gap.
	const rowSpace = ( j, el ) => {
		const row = el.parentElement;
		const s = row && getComputedStyle( row );
		if ( j.root || ! s || ! /^(inline-)?(grid|flex)$/.test( s.display ) || ( /flex$/.test( s.display ) && /^column/.test( s.flexDirection ) ) ) {
			return {};
		}
		const read = jobs.filter( ( x ) => ! x.stampOnly ).map( ( x ) => [ x.owner, resolve( x.finder ) ] ).filter( ( [ , x ] ) => x && row.contains( x ) );
		if ( jobs.some( ( x ) => x.root && resolve( x.finder ) === el ) || read.some( ( [ , x ] ) => x === row ) || ! read.some( ( [ owner, x ] ) => owner !== j.owner && x.parentElement === row ) || read.some( ( [ owner, x ] ) => owner === j.owner && x !== el && ! el.contains( x ) ) ) {
			return {};
		}
		const own = getComputedStyle( el );
		return Object.fromEntries( [ 'margin-top', 'margin-bottom' ].filter( ( p ) => parseFloat( s.getPropertyValue( p ) ) ).map( ( p ) => [ p, `${ ( parseFloat( own.getPropertyValue( p ) ) || 0 ) + parseFloat( s.getPropertyValue( p ) ) }px` ] ) );
	};
	for ( const j of jobs.filter( ( x ) => ! x.stampOnly ) ) {
		const el = resolve( j.finder );
		if ( el && null !== j.mark ) {
			el.setAttribute( scopeAttr, String( j.mark ) );
		}
		// Text inside another node's element is that node's: the walker's text carrier skips it (`textOthers`), so a group read
		// as one node (a menu whose element also holds a phone link another node draws) never takes that node's look as its own.
		const others = jobs.filter( ( x ) => x.root && x.owner !== j.owner ).map( ( x ) => x.finder );
		// Text in another read element pinned out of flow inside this one (a count badge part positioned on the bag's corner)
		// paints over the box, never in it: where the element's own label is hidden at a width, the pinned count would
		// otherwise be its first text and give the whole element the count's white.
		const pinned = el ? jobs.filter( ( x ) => x !== j && ! x.stampOnly ).filter( ( x ) => {
			const p = resolve( x.finder );
			return !! p && p !== el && el.contains( p ) && [ 'absolute', 'fixed' ].includes( getComputedStyle( p ).position );
		} ).map( ( x ) => x.finder ) : [];
		// A read element inside this one that holds only a symbol (a tick, a plus, an arrow character: no letter or digit) beside words in
		// this element is that element's own text, so the element's text look is its words' and never the symbol's (a trust list's
		// 12px tick before its 14.5px words gave the whole row 12px). An element whose only text is symbols keeps them.
		const symbols = el && /[\p{L}\p{N}]/u.test( el.textContent ) ? jobs.filter( ( x ) => x !== j && ! x.stampOnly ).filter( ( x ) => {
			const p = resolve( x.finder );
			return !! p && p !== el && el.contains( p ) && /\S/.test( p.textContent ) && ! /[\p{L}\p{N}]/u.test( p.textContent );
		} ).map( ( x ) => x.finder ) : [];
		const snap = collect( [ j.finder, props, resolveSrc, null, null, null, paintSrc, pseudoProps, { textOthers: [ ...others, ...pinned, ...symbols ], idleCentre: 'unread', idleShrink: true } ] );
		if ( ! el || snap.missing ) {
			out[ j.id ] = { missing: true };
			continue;
		}
		Object.assign( snap.styles ?? {}, rowSpace( j, el ) );
		const mixed = j.root ? mixedText( el, [ ...others, ...pinned, ...symbols ].map( resolve ).filter( ( p ) => p && p !== el && el.contains( p ) ) ) : [];
		mixed.length && ( snap.mixedText = mixed );
		j.root && ( snap.sameInside = sameInside( el ) );
		carried( el, j.owner, snap.styles?.cursor ) && delete snap.styles.cursor;
		const unshown = unshownText( el );
		unshown.length && ( snap.unshownText = unshown );
		const borrowed = notOwnText( el, snap.styles );
		borrowed.length && ( snap.notOwnText = borrowed );
		const r = el.getBoundingClientRect();
		snap.rect = { x: Math.round( r.x * 1000 ) / 1000, y: Math.round( ( r.y + window.scrollY ) * 1000 ) / 1000, w: Math.round( r.width * 1000 ) / 1000, h: Math.round( r.height * 1000 ) / 1000 };
		// The content box of the parent of an element wider than it (`parentBox`, page coordinates): a block as wide as the screen inside a
		// narrower column reads margin-right 0 (the over-constrained margin is dropped), so the margin it uses is the parent's right edge less
		// its own (lib/fill-pin-stage.mjs). Read only for an element that overflows its parent, which costs nothing for the rest.
		if ( el.parentElement && r.width > el.parentElement.clientWidth + 1 ) {
			const pr = el.parentElement.getBoundingClientRect();
			const pc = getComputedStyle( el.parentElement );
			const inset = ( a, b ) => ( parseFloat( pc[ a ] ) || 0 ) + ( parseFloat( pc[ b ] ) || 0 );
			snap.parentBox = { x: Math.round( ( pr.x + inset( 'borderLeftWidth', 'paddingLeft' ) ) * 1000 ) / 1000, w: Math.round( ( pr.width - inset( 'borderLeftWidth', 'paddingLeft' ) - inset( 'borderRightWidth', 'paddingRight' ) ) * 1000 ) / 1000, h: Math.round( ( pr.height - inset( 'borderTopWidth', 'paddingTop' ) - inset( 'borderBottomWidth', 'paddingBottom' ) ) * 1000 ) / 1000 };
		}
		// Which element was read: its place in the document (each ancestor's child index), the same in every read of one page,
		// so two parts that share a box can still be told apart as two draft elements (lib/fill-residual-css.mjs::oneElement).
		const place = [];
		for ( let e = el; e?.parentElement; e = e.parentElement ) {
			place.unshift( [ ...e.parentElement.children ].indexOf( e ) );
		}
		snap.el = place.join( '.' );
		snap.position = getComputedStyle( el ).position;
		snap.inFlow = ! [ 'absolute', 'fixed' ].includes( snap.position );
		// How much room the element's own content takes (`content`, border box), so a declared size is known to hold it.
		const room = contentRoom( el, r );
		room && ( snap.content = room );
		// The properties an endless animation on the element itself moves: each value read for one is a frame of that loop, never the
		// element's resting look (lib/fill-residual-css.mjs writes no rule from it).
		const loops = el.getAnimations().filter( ( a ) => Infinity === a.effect?.getComputedTiming().iterations ).flatMap( ( a ) => a.effect.getKeyframes().flatMap( Object.keys ) )
			.filter( ( k ) => ! [ 'offset', 'computedOffset', 'easing', 'composite' ].includes( k ) ).map( ( k ) => k.replace( /[A-Z]/g, ( c ) => `-${ c.toLowerCase() }` ) );
		loops.length && ( snap.moving = [ ...new Set( loops ) ] );
		// What a visitor can see of the element across the page: its opacity with every ancestor's multiplied in, its visibility,
		// the horizontal span every ancestor that clips it leaves (overflow other than visible, paint containment, or a clip-path,
		// whose ancestor's box stands for its shape; null when none clips), and the page width (lib/fill-visible-count.mjs::visibleCount
		// reads it: a stacked card at opacity 0 or a card past a clipping edge is not shown).
		const seenCs = getComputedStyle( el );
		let opacity = Number( seenCs.opacity );
		let span = null;
		for ( let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement ) {
			const s = getComputedStyle( a );
			// An ancestor drawn as display: contents has no box (a Claude Design host is one), so it neither clips nor fades.
			if ( 'contents' === s.display ) {
				continue;
			}
			opacity *= Number( s.opacity );
			const boxClips = 'visible' !== s.overflowX || /\b(?:paint|strict|content)\b/.test( s.contain ) || /^(?:auto|hidden)$/.test( s.contentVisibility || '' );
			if ( boxClips || 'none' !== s.clipPath ) {
				const b = a.getBoundingClientRect();
				let own = [ b.x, b.x + b.width ];
				// An inset() clip-path moves the box's left and right edges by its insets (a negative inset widens it, as the
				// full-bleed `inset(0 -100vw)` does), within the box when the ancestor also clips to it; any other shape stands
				// as the box.
				const inset = 'none' === s.clipPath ? null : /^inset\(([^)]*)\)/.exec( s.clipPath )?.[ 1 ].split( /\s+round\s+/ )[ 0 ].trim().split( /\s+/ );
				const len = ( v ) => ( /^-?[\d.]+px$/.test( v ) ? parseFloat( v ) : /^-?[\d.]+%$/.test( v ) ? ( parseFloat( v ) / 100 ) * b.width : null );
				const [ right, left ] = inset ? [ len( inset[ 1 ] ?? inset[ 0 ] ), len( inset[ 3 ] ?? inset[ 1 ] ?? inset[ 0 ] ) ] : [ null, null ];
				if ( null !== left && null !== right ) {
					const cut = [ b.x + left, b.x + b.width - right ];
					own = boxClips ? [ Math.max( own[ 0 ], cut[ 0 ] ), Math.min( own[ 1 ], cut[ 1 ] ) ] : cut;
				}
				span = span ? [ Math.max( span[ 0 ], own[ 0 ] ), Math.min( span[ 1 ], own[ 1 ] ) ] : own;
			}
		}
		const clip = span ? { x: Math.round( span[ 0 ] * 1000 ) / 1000, w: Math.round( Math.max( 0, span[ 1 ] - span[ 0 ] ) * 1000 ) / 1000 } : null;
		snap.view = { opacity: Math.round( opacity * 1000 ) / 1000, visibility: seenCs.visibility, clip, page: document.documentElement.clientWidth };
		// Where line-height computes to normal, the px height of one line box of the element's font at normal (the value
		// lib/fill-normal-keywords.mjs writes in place of a keyword the setting cannot hold).
		const lineCs = getComputedStyle( el );
		if ( 'normal' === lineCs.lineHeight ) {
			const probe = document.createElement( 'div' );
			probe.style.cssText = 'position:absolute;visibility:hidden;left:-99999px;top:0;margin:0;padding:0;border:0;white-space:nowrap;line-height:normal';
			for ( const p of [ 'font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch', 'font-variant', 'font-feature-settings', 'font-variation-settings', 'font-optical-sizing' ] ) {
				probe.style.setProperty( p, lineCs.getPropertyValue( p ) );
			}
			// The same sample as lib/fill-normal-keywords.mjs::normalLineBox: the element's own words, whose fallback glyphs can make the line taller.
			const own = [ ...el.childNodes ].filter( ( n ) => 3 === n.nodeType ).map( ( n ) => n.textContent ).join( '' ).replace( /\s+/g, ' ' ).trim();
			probe.textContent = `Hg${ own }`;
			document.body.appendChild( probe );
			const lh = probe.getBoundingClientRect().height;
			probe.remove();
			lh > 0 && ( snap.normalLineHeight = Math.round( lh * 1000 ) / 1000 );
		}
		snap.words = ( el.textContent || '' ).replace( /\s+/g, ' ' ).trim();
		// The words' size in px where the element keeps every one of them on one line and cuts it with "…" where it does not fit,
		// itself or through a box inside it (a link whose label span does it), else 0 (lib/fill-text-shrink.mjs).
		const cuts = ( n ) => {
			const s = getComputedStyle( n );
			return 'inline' !== s.display && [ 'nowrap', 'pre' ].includes( s.whiteSpace ) && [ 'hidden', 'clip' ].includes( s.overflowX ) && 'ellipsis' === s.textOverflow;
		};
		const sizes = [];
		const texts = el.ownerDocument.createTreeWalker( el, NodeFilter.SHOW_TEXT );
		for ( let t = texts.nextNode(); t; t = texts.nextNode() ) {
			if ( ! t.textContent.trim() || ! t.parentElement.getClientRects().length ) {
				continue;
			}
			let box = t.parentElement;
			while ( box !== el && ! cuts( box ) ) {
				box = box.parentElement;
			}
			sizes.push( cuts( box ) ? parseFloat( getComputedStyle( t.parentElement ).fontSize ) : 0 );
		}
		snap.cutLine = sizes.length ? Math.min( ...sizes ) : 0;
		const anchors = el.matches( 'a[href]' ) ? [ el ] : [ ...el.querySelectorAll( 'a[href]' ) ];
		const sole = 1 === anchors.length && ( el === anchors[ 0 ] || anchors[ 0 ].textContent.replace( /\s+/g, ' ' ).trim() === snap.words );
		snap.href = sole ? anchors[ 0 ].getAttribute( 'href' ) : null;
		const anchor = sole ? anchors[ 0 ] : null;
		snap.target = anchor?.getAttribute( 'target' ) || null;
		snap.rel = anchor?.getAttribute( 'rel' ) || null;
		snap.id = el.getAttribute( 'id' ) || null;
		snap.ariaLabel = el.getAttribute( 'aria-label' ) || anchor?.getAttribute( 'aria-label' ) || null;
		// A picture's own name: the aria-label of an element that is a picture: a role="img" element (WAI-ARIA img role), a
		// roleless <img>, <svg> or <picture>, or a roleless, textless element with no link inside whose one element child is
		// such a picture (a custom-element logo before its script gives it a role). Never an element hidden from assistive
		// technology (aria-hidden="true" on it or an ancestor), one with a click handler or a tab stop, or a link, control,
		// list, section, landmark, form or media element.
		const ownLabel = el.getAttribute( 'aria-label' ) || null;
		const role = el.getAttribute( 'role' );
		const kids = [ ...el.children ];
		const pictureTag = ( n ) => [ 'img', 'svg', 'picture' ].includes( n.localName );
		const container = el.matches( 'a, button, input, select, textarea, label, ul, ol, li, dl, menu, section, article, nav, aside, header, footer, main, form, fieldset, table, video, audio, iframe, canvas, object, embed, dialog, details, summary' );
		const holder = ! role && ! container && ! snap.words && ! anchors.length && 1 === kids.length && pictureTag( kids[ 0 ] );
		const picture = 'img' === role || ( ! role && pictureTag( el ) ) || holder;
		const silent = !! el.closest( '[aria-hidden="true"]' ) || el.matches( '[onclick], [tabindex]' );
		snap.imageName = ownLabel && picture && ! silent ? ownLabel : null;
		// A form control, a checkbox button or a group of choice chips: what the field blocks hold as settings (lib/fill-form.mjs).
		snap.form = ( () => {
			const text = ( n ) => ( n.textContent || '' ).replace( /\s+/g, ' ' ).trim();
			const control = el.matches( 'input, select, textarea' );
			// The type and colour of the first shown words inside `root` (a lone star and a control's own text are not them).
			const lookOfWords = ( root ) => {
				const walker = document.createTreeWalker( root, NodeFilter.SHOW_TEXT );
				for ( let n = walker.nextNode(); n; n = walker.nextNode() ) {
					const owner = n.parentElement;
					if ( ! n.textContent.trim() || '*' === n.textContent.trim() || owner.closest( 'input, select, textarea' ) ) {
						continue;
					}
					const r = owner.getBoundingClientRect();
					const s = getComputedStyle( owner );
					if ( r.width > 1 && r.height > 1 && 'hidden' !== s.visibility ) {
						return { size: Math.round( parseFloat( s.fontSize ) * 100 ) / 100, weight: s.fontWeight, colour: s.color };
					}
				}
				return null;
			};
			const toggle = el.matches( 'button[role="checkbox"], [role="checkbox"]' );
			const pressed = [ ...el.querySelectorAll( 'button[aria-pressed], [role="radio"], [role="option"]' ) ];
			if ( ! control && ! toggle && pressed.length < 2 && ! el.matches( 'button' ) ) {
				return null;
			}
			const f = { tag: el.localName, type: el.getAttribute( 'type' ), role: el.getAttribute( 'role' ), id: el.getAttribute( 'id' ), name: el.getAttribute( 'name' ) };
			for ( const a of [ 'autocomplete', 'inputmode', 'maxlength', 'placeholder', 'accept', 'rows', 'min', 'max', 'step' ] ) {
				f[ a ] = el.getAttribute( a );
			}
			f.required = el.hasAttribute( 'required' ) || 'true' === el.getAttribute( 'aria-required' );
			if ( control && 'select' !== el.localName ) {
				f.value = el.value;
				f.checked = !! el.checked;
			} else if ( toggle ) {
				f.checked = 'true' === el.getAttribute( 'aria-checked' );
			}
			if ( 'select' === el.localName ) {
				f.options = [ ...el.options ].map( ( o ) => ( { value: o.value, label: text( o ), selected: o.selected && o.defaultSelected, explicit: o.hasAttribute( 'value' ), disabled: o.disabled, hidden: o.hidden } ) );
				f.value = el.value;
			}
			if ( pressed.length >= 2 ) {
				f.chips = pressed.map( ( c ) => {
					const leaves = [ ...c.querySelectorAll( '*' ) ].filter( ( x ) => ! x.children.length && text( x ) );
					const label = leaves.length ? text( leaves[ 0 ] ) : text( c );
					return { label, description: leaves.length > 1 ? text( leaves[ 1 ] ) : '', on: 'true' === c.getAttribute( 'aria-pressed' ) || 'true' === c.getAttribute( 'aria-checked' ) };
				} );
			}
			// A choice group's question: its legend, else its labelling element, else the words drawn before the group. A block holding a
			// heading is the section's heading, which has a look of its own, not the question.
			const grouped = ( f.chips || el.matches( 'fieldset, [role="radiogroup"], [role="group"]' ) ) && ! control;
			if ( grouped ) {
				const before = el.previousElementSibling || el.parentElement?.previousElementSibling;
				const headed = before && ( before.matches( 'h1, h2, h3, h4, h5, h6, [role="heading"]' ) || before.querySelector( 'h1, h2, h3, h4, h5, h6, [role="heading"]' ) );
				const named = document.getElementById( el.getAttribute( 'aria-labelledby' ) || '' );
				const ask = el.querySelector( 'legend' ) || named || ( headed ? null : before );
				f.legendLook = ask && ! ask.querySelector( 'input, select, textarea, button' ) ? lookOfWords( ask ) : null;
			}
			// The label that names the control: inside its box (floating) or outside it (static); and a live "n / max" counter beside it.
			if ( control ) {
				const lab = ( el.labels && el.labels[ 0 ] ) || ( f.id ? document.querySelector( `label[for="${ CSS.escape( f.id ) }"]` ) : null );
				// A file control is drawn by its drop area: the area's border colour at rest, and what the draft's hover rule turns it to.
				const zone = 'file' === f.type && ( el.closest( 'label' ) || lab );
				const drawn = zone ? getComputedStyle( zone ) : null;
				if ( drawn && parseFloat( drawn.borderTopWidth ) && 'none' !== drawn.borderTopStyle ) {
					let hover = null;
					const look = ( rules ) => [ ...rules ].forEach( ( r ) => {
						if ( ! r.selectorText ) {
							r.cssRules && look( r.cssRules );
							return;
						}
						try {
							if ( r.selectorText.includes( ':hover' ) && zone.matches( r.selectorText.replaceAll( ':hover', '' ) ) ) {
								hover = r.style.borderTopColor || hover;
							}
						} catch {
							// A selector that is nothing without its :hover.
						}
					} );
					[ ...document.styleSheets ].forEach( ( sheet ) => {
						try {
							look( sheet.cssRules );
						} catch {
							// Another origin's sheet cannot be read.
						}
					} );
					f.zoneEdge = { base: drawn.borderTopColor, hover };
				}
				const box = el.getBoundingClientRect();
				const lr = lab ? lab.getBoundingClientRect() : null;
				f.labelInside = lr ? lr.top >= box.top - 1 && lr.bottom <= box.bottom + 1 && lr.height > 0 : null;
				// The type and colour of a label drawn outside the box, at the element holding its words (a tick box's sentence is its
				// own text, not a field's label; a screen-reader-only label is not drawn).
				f.labelLook = lab && ! f.labelInside && ! [ 'checkbox', 'radio', 'file' ].includes( f.type ) ? lookOfWords( lab ) : null;
				// The field group that holds the control alone: its parent, or one of the two levels above while no other control is inside
				// (a counter drawn beside the label rather than beside the control).
				let holder = null;
				for ( let up = el.parentElement, depth = 0; up && depth < 3 && up.querySelectorAll( 'input, select, textarea' ).length < 2; up = up.parentElement, depth++ ) {
					holder = up;
				}
				const m = holder ? /(?:^|[^\d.])\d+\s*\/\s*(\d+)(?!\d)/.exec( text( holder ) ) : null;
				f.counterMax = m ? Number( m[ 1 ] ) : null;
				// The counter's own look and place: whether it is drawn inside the box, and there over the box's own bottom padding.
				const count = m && [ ...holder.querySelectorAll( '*' ) ].find( ( n ) => ! n.children.length && /^\d+\s*\/\s*\d+$/.test( text( n ) ) && n.getClientRects().length > 0 );
				if ( count ) {
					const at = count.getBoundingClientRect();
					const type = getComputedStyle( count );
					f.counterLook = { size: Math.round( parseFloat( type.fontSize ) * 100 ) / 100, colour: type.color, inside: at.top >= box.top - 1 && at.bottom <= box.bottom + 1, overlaps: box.bottom - at.top > parseFloat( getComputedStyle( el ).paddingBottom ) };
				}
				// The required star the draft draws on this control's label: a leaf element holding only "*" in the label or beside
				// the control (a part of the label's own words is not one), else a "*" ending the label's words; null where it draws none
				// (rules.formMarks `required`: the same "*").
				const field = lab && lab.parentElement && lab.parentElement.querySelectorAll( 'input, select, textarea' ).length < 2 ? lab.parentElement : lab || holder;
				const shownLeaf = ( n ) => ! n.children.length && '*' === text( n ) && n.getClientRects().length > 0 && 'hidden' !== getComputedStyle( n ).visibility;
				const star = field ? [ ...field.querySelectorAll( '*' ) ].find( shownLeaf ) : null;
				f.mark = star ? 'element' : lab && /\*$/.test( ( lab.innerText || '' ).trim() ) ? 'words' : null;
				// The "Optional" tag the draft prints beside a field's label: a shown leaf element of the label or its field group whose words
				// are only "Optional"; null where it prints none (lib/fill-form.mjs: the field's `optionalTag`).
				const optionalLeaf = ( n ) => ! n.children.length && /^optional$/i.test( text( n ) ) && n.getClientRects().length > 0 && 'hidden' !== getComputedStyle( n ).visibility;
				f.optionalMark = !! ( field && [ ...field.querySelectorAll( '*' ) ].find( optionalLeaf ) );
				// The share of its row the field takes, and whether another field stands on the row: the form's grid places `half` and `third` fields
				// by these (lib/fill-form.mjs: the field's `width`). The cell is the field group holding the control alone, the row its parent.
				const cell = holder || el.parentElement;
				const row = cell && cell.parentElement;
				if ( cell && row ) {
					const cr = cell.getBoundingClientRect();
					const rr = row.getBoundingClientRect();
					const rs = getComputedStyle( row );
					const inner = rr.width - ( parseFloat( rs.paddingLeft ) || 0 ) - ( parseFloat( rs.paddingRight ) || 0 );
					if ( inner > 0 && cr.width > 0 ) {
						f.rowShare = Math.round( cr.width / inner * 1000 ) / 1000;
						f.rowMates = [ ...row.children ].filter( ( c ) => c !== cell && c.getClientRects().length && c.querySelector( 'input, select, textarea' ) && Math.abs( c.getBoundingClientRect().top - cr.top ) < 2 ).length;
					}
				}
				// A file control the draft shows as the browser's own (its Choose File button): the input itself takes up room and is not hidden
				// behind a drop zone of the draft's own (lib/fill-form.mjs: the file field's `zoneStyle` native).
				if ( 'file' === f.type ) {
					const fc = getComputedStyle( el );
					f.nativeFile = box.width > 1 && box.height > 1 && 'none' !== fc.display && 'hidden' !== fc.visibility && Number( fc.opacity ) > 0;
				}
				if ( star ) {
					// The gap the draft leaves before its star, margin and spacing alike: from the last glyph of what precedes it on its line
					// to the star's own edge (null where nothing precedes it on that line), and the star's own type size.
					let prev = star.previousSibling;
					while ( prev && ( 8 === prev.nodeType || ( 3 === prev.nodeType && ! prev.textContent.trim() ) ) ) {
						prev = prev.previousSibling;
					}
					const range = document.createRange();
					if ( prev && 3 === prev.nodeType ) {
						range.setStart( prev, 0 );
						range.setEnd( prev, prev.textContent.replace( /\s+$/, '' ).length );
					} else if ( prev ) {
						range.selectNodeContents( prev );
					}
					// The star's own glyph: a star element may hold the space before it (" *"), which is part of the gap.
					const glyph = document.createRange();
					const words = star.firstChild;
					glyph.setStart( words, words.textContent.indexOf( '*' ) );
					glyph.setEnd( words, words.textContent.indexOf( '*' ) + 1 );
					const at = glyph.getBoundingClientRect();
					const rights = prev ? [ ...range.getClientRects() ].filter( ( r ) => r.width > 0 && r.top < at.bottom && r.bottom > at.top ).map( ( r ) => r.right ) : [];
					const gap = rights.length ? at.left - Math.max( ...rights ) : null;
					f.markGap = null !== gap && gap >= 0 ? Math.round( gap * 10 ) / 10 : null;
					f.markSize = parseFloat( getComputedStyle( star ).fontSize ) || null;
				}
			}
			return f;
		} )();
		// The one image this element is (an <img>, or a <figure> / <picture> holding exactly one) and its figcaption's words.
		// A custom element draws its picture in its open shadow root (an image placeholder element), so the <img>s with an
		// address in the open shadow roots of the element and its descendants count too, those showing one address as one
		// image (such an element keeps a second copy of its picture for its own editing chrome).
		const imgSrc = ( i ) => i.getAttribute( 'src' ) ?? i.getAttribute( 'data-src' ) ?? '';
		const shadowImgs = ( n ) => ( n.shadowRoot ? [ ...n.shadowRoot.querySelectorAll( 'img' ), ...[ ...n.shadowRoot.querySelectorAll( '*' ) ].flatMap( shadowImgs ) ] : [] );
		const drawn = [ el, ...el.querySelectorAll( '*' ) ].flatMap( shadowImgs ).filter( ( i ) => '' !== imgSrc( i ) );
		const imgs = el.matches( 'img' ) ? [ el ] : [ ...el.querySelectorAll( 'img' ), ...drawn.filter( ( i, n ) => drawn.findIndex( ( j ) => imgSrc( j ) === imgSrc( i ) ) === n ) ];
		const cap = el.matches( 'figure' ) ? el.querySelector( 'figcaption' ) : null;
		snap.img = 1 === imgs.length ? { tag: el.localName, src: imgSrc( imgs[ 0 ] ), alt: imgs[ 0 ].getAttribute( 'alt' ), caption: cap ? ( cap.textContent || '' ).replace( /\s+/g, ' ' ).trim() : null } : null;
		// The media this element is or holds that shows at this width, in document order (Spec 49 section 11: the kind per
		// width is read from the visible element): { tag, src, poster, alt, natural, markup, own, hostOwn, element } each (`hostOwn`: a picture this element draws in its own shadow root), where `element`
		// is what lib/media/absorb.mjs::placement reads. A hidden sibling (display:none) is not drawn, so it is not listed. An
		// inline svg counts only when it is this element or the only media it holds (an icon beside a photo is no media here).
		{
			const shown = ( n ) => {
				const r = n.getBoundingClientRect();
				const c = getComputedStyle( n );
				return r.width > 0 && r.height > 0 && 'none' !== c.display && 'hidden' !== c.visibility && ! n.closest( '[hidden]' );
			};
			const rasters = ( el.matches( 'img, video, iframe' ) ? [ el ] : [ ...el.querySelectorAll( 'img, video, iframe' ) ] ).filter( shown );
			// A link's or button's icon inside this element is that control's glyph, never this element's media (the hero's
			// arrow inside its call-to-action is no hero picture); the element's own svg, or one inside the control it is, counts.
			const glyph = ( n ) => {
				const ctl = n.closest( 'a, button, [role="button"]' );
				return !! ctl && ctl !== el && el.contains( ctl );
			};
			const vectors = ( el.matches( 'svg' ) ? [ el ] : [ ...el.querySelectorAll( 'svg' ) ] ).filter( ( n ) => ! n.parentElement?.closest( 'svg' ) && shown( n ) && ! glyph( n ) );
			// A picture a custom element draws in its shadow root (an <image-slot> photo) is a picture as much as a light-DOM
			// <img>: while one shows, an inline svg beside it is no media here.
			const shadowShown = drawn.some( shown );
			const nodes = rasters.length ? rasters : ( ! shadowShown && 1 === vectors.length ? vectors : [] );
			// The image placeholders this element is or holds that draw no picture (a custom element whose open shadow root has an
			// <img> with no address, an <image-slot> the client fills later): { id, placeholder } each, shown ones only.
			snap.emptyPictures = [ el, ...el.querySelectorAll( '*' ) ]
				.filter( ( n ) => n.localName.includes( '-' ) && n.shadowRoot && n.shadowRoot.querySelector( 'img' ) && ! shadowImgs( n ).some( ( i ) => '' !== imgSrc( i ) ) && shown( n ) )
				.map( ( n ) => ( { id: n.id || null, placeholder: n.getAttribute( 'placeholder' ) || null } ) );
			// The outermost absolutely placed wrapper between a picture and this element that covers this element's whole box and
			// holds no words (a parallax wrapper sized past the hero): the picture is laid behind the element's content through it.
			const coverOf = ( n ) => {
				const er = el.getBoundingClientRect();
				let wrap = null;
				for ( let a = n.parentElement; a && a !== el; a = a.parentElement ) {
					const r = a.getBoundingClientRect();
					if ( 'absolute' === getComputedStyle( a ).position && r.width >= er.width - 1 && r.height >= er.height - 1 && '' === ( a.textContent || '' ).trim() ) {
						wrap = a;
					}
				}
				return wrap;
			};
			// The box a picture's percentage height and align-self resolve against: its nearest ancestor that makes a box (a `<picture>`
			// or inline wrapper draws none, a `display: contents` one gives its children to its parent).
			const boxParent = ( x ) => {
				let p = x.parentElement;
				while ( p && /^(contents|inline)$/.test( getComputedStyle( p ).display ) ) {
					p = p.parentElement;
				}
				return p;
			};
			// Whether a percentage height on the element resolves against its parent (the parent's height is definite), asked of the browser: at
			// 100% and at 50% the element is twice as tall in the first as in the second only where the percentage resolves, whatever
			// way the parent got its height (a length, calc(), min(), dvh, a stretched grid or flex item, a rule of any sheet).
			// Whether the parent keeps its height with the element's own size removed: a row the picture itself makes tall (a percentage
			// resolves in a stretched cell) is no frame the layout gives it, and filling it would let the picture shrink to its neighbour.
			const frameHolds = ( x ) => {
				const frame = boxParent( x );
				const full = frame.getBoundingClientRect().height;
				const min = [ x.style.getPropertyValue( 'min-height' ), x.style.getPropertyPriority( 'min-height' ) ];
				x.style.setProperty( 'min-height', '0px', 'important' );
				x.style.setProperty( 'height', '0px', 'important' );
				const emptied = frame.getBoundingClientRect().height;
				min[ 0 ] ? x.style.setProperty( 'min-height', min[ 0 ], min[ 1 ] ) : x.style.removeProperty( 'min-height' );
				return Math.abs( full - emptied ) <= 1;
			};
			const percentResolves = ( x ) => {
				const had = [ x.style.getPropertyValue( 'height' ), x.style.getPropertyPriority( 'height' ) ];
				const heightAt = ( v ) => {
					x.style.setProperty( 'height', v, 'important' );
					return x.getBoundingClientRect().height;
				};
				try {
					const full = heightAt( '100%' );
					const half = heightAt( '50%' );
					return full > 0 && Math.abs( full - 2 * half ) <= 1 && frameHolds( x );
				} finally {
					had[ 0 ] ? x.style.setProperty( 'height', had[ 0 ], had[ 1 ] ) : x.style.removeProperty( 'height' );
				}
			};
			const readOne = ( n ) => {
				const c = getComputedStyle( n );
				const par = n.parentElement;
				const box = n.getBoundingClientRect();
				const pr = par ? par.getBoundingClientRect() : box;
				const sibs = par ? [ ...par.children ].filter( ( x ) => x !== n && ! x.matches( 'source, track, figcaption' ) && 'none' !== getComputedStyle( x ).display ) : [];
				const later = sibs.some( ( x ) => 4 & n.compareDocumentPosition( x ) );
				const tag = n.localName;
				const attr = ( k ) => n.getAttribute( k );
				const src = 'img' === tag ? ( n.closest( 'picture' ) && n.currentSrc ? n.currentSrc : null ) ?? attr( 'src' ) ?? attr( 'data-src' ) ?? '' : 'video' === tag ? ( attr( 'src' ) ?? n.querySelector( 'source' )?.getAttribute( 'src' ) ?? '' ) : 'iframe' === tag ? attr( 'src' ) ?? '' : '';
								// An svg file drawn by an img has an intrinsic size only if it states one, which the element cannot tell from the browser's default: no natural size.
				const svgFile = 'img' === tag && /^data:image\/svg|\.svg([?#]|$)/i.test( src );
				const ni = svgFile ? null : 'img' === tag ? { w: n.naturalWidth, h: n.naturalHeight } : 'video' === tag ? { w: n.videoWidth, h: n.videoHeight } : null;
				// The element this picture's sizes size is this element (it, or the picture its own shadow root draws); the facts of the
				// real parent it sits in, whatever skeleton nodes the draft's wrappers became.
				const sized = n === el || ( !! el.shadowRoot && n.getRootNode() === el.shadowRoot ) ? el : n;
				const sp = sized === el ? boxParent( sized ) : null;
				const parent = sp ? { display: getComputedStyle( sp ).display, alignItems: getComputedStyle( sp ).alignItems, definiteHeight: percentResolves( sized ) } : null;
				return {
					parent,
					tag, src, poster: 'video' === tag ? attr( 'poster' ) : null, alt: 'img' === tag ? attr( 'alt' ) : null,
					natural: ni && ni.w > 0 && ni.h > 0 ? ni : null, markup: 'svg' === tag ? new XMLSerializer().serializeToString( n ) : null, own: n === el,
					element: {
						computed: { position: c.position, inset: [ c.top, c.right, c.bottom, c.left ].every( ( v ) => '0px' === v ) },
						fullBox: Math.abs( box.width - pr.width ) <= 1 && Math.abs( box.height - pr.height ) <= 1,
						behindSiblings: later || Number( c.zIndex ) < 0, hasSiblingContent: sibs.length > 0,
						hasText: '' !== ( n.textContent || '' ).trim(), offsets: [ c.top, c.right, c.bottom, c.left ].some( ( v ) => 'auto' !== v ),
					},
				};
			};
			// A picture laid behind this element's content through a covering wrapper reads as that wrapper's placement (the hero's
			// background), not as the static picture inside it.
			const read = ( n ) => {
				const out = readOne( n );
				const cover = n === el ? null : coverOf( n );
				if ( ! cover ) {
					return out;
				}
				const sibs = [ ...cover.parentElement.children ].filter( ( x ) => x !== cover && 'none' !== getComputedStyle( x ).display );
				return { ...out, element: { computed: { position: 'absolute', inset: true }, fullBox: true, behindSiblings: sibs.some( ( x ) => 4 & cover.compareDocumentPosition( x ) ), hasSiblingContent: sibs.length > 0, hasText: false, offsets: true } };
			};
			// A wordless element with no child element that paints one picture as its own background
			// (`<div style="background-image:url(card.jpg)">`, a card's photo drawn with CSS) shows that picture: it is the
			// element's own image, with an empty alt (a background has no accessible name). A gradient, two layers, or an
			// element holding words or elements is no picture of its own.
			const bgUrl = /^url\(\s*(["']?)([^"')]+)\1\s*\)$/.exec( getComputedStyle( el ).backgroundImage || '' )?.[ 2 ] || null;
			const painted = ! nodes.length && ! el.children.length && '' === ( el.textContent || '' ).trim() && shown( el ) ? bgUrl : null;
			const light = painted ? ( ( one ) => [ { ...one, tag: 'img', src: painted, alt: '', element: { ...one.element, ownBackground: true } } ] )( read( el ) ) : nodes.map( read );
			// A custom element draws its picture in its open shadow root: those images, one per address, when no light-DOM media shows.
			const seen = new Set();
			const shadow = light.length ? [] : drawn.filter( ( i ) => shown( i ) && ! seen.has( imgSrc( i ) ) && seen.add( imgSrc( i ) ) ).map( ( i ) => ( { ...read( i ), hostOwn: i.getRootNode() === el.shadowRoot } ) );
			snap.media = [ ...light, ...shadow ];
		}
		// Every picture the element draws when it draws two or more, in document order (one image placeholder's copies of one
		// address count once), so a list block can give each of its items the picture the draft draws in that item.
		const pictures = [];
		for ( const n of [ el, ...el.querySelectorAll( '*' ) ] ) {
			if ( n.matches( 'img' ) && '' !== imgSrc( n ) ) {
				pictures.push( imgSrc( n ) );
			}
			const own = shadowImgs( n ).map( imgSrc ).filter( Boolean );
			pictures.push( ...own.filter( ( s, k ) => own.indexOf( s ) === k ) );
		}
		snap.pictures = pictures.length > 1 ? pictures : null;
		// The pictures drawn as a CSS background by the elements inside it that are nothing else (no child element, no words, one
		// `url()` layer, shown), in document order: a list item that draws its picture as `background-image:url({{ s.img }})`, which the
		// <img> list above does not hold (lib/fill-list-content.mjs::withPictures gives each item its own).
		const backgrounds = [ ...el.querySelectorAll( '*' ) ].filter( ( n ) => ! n.children.length && '' === ( n.textContent || '' ).trim() ).map( ( n ) => {
			const r = n.getBoundingClientRect();
			return r.width > 0 && r.height > 0 ? /^url\(\s*(["']?)([^"')]+)\1\s*\)$/.exec( getComputedStyle( n ).backgroundImage || '' )?.[ 2 ] || null : null;
		} ).filter( Boolean );
		snap.backgroundPictures = backgrounds.length ? backgrounds : null;
		// The one embedded frame this element is or holds (a map): its address, the filter it paints and its height.
		const frames = el.matches( 'iframe' ) ? [ el ] : [ ...el.querySelectorAll( 'iframe' ) ];
		snap.embed = 1 === frames.length ? { src: frames[ 0 ].getAttribute( 'src' ) ?? '', filter: getComputedStyle( frames[ 0 ] ).filter, h: frames[ 0 ].getBoundingClientRect().height } : null;
		// The first scroller in this element (or inside it) that sets its own scrollbar colour: the colours it paints, the width
		// it asks, the parts the draft declares beside them and the ground it sits on, for the theme's scrollbar tokens.
		const scroller = [ el, ...[ ...el.querySelectorAll( '*' ) ].slice( 0, 400 ) ].find( ( n ) => 'auto' !== getComputedStyle( n ).scrollbarColor );
		snap.scrollbar = null;
		if ( scroller ) {
			const sc = getComputedStyle( scroller );
			let ground = 'rgba(0, 0, 0, 0)';
			for ( let a = scroller; a && 'rgba(0, 0, 0, 0)' === ground; a = a.parentElement ) {
				ground = getComputedStyle( a ).backgroundColor;
			}
			const part = ( name ) => {
				try {
					return getComputedStyle( scroller, `::-webkit-scrollbar-${ name }` ).backgroundColor || null;
				} catch {
					return null;
				}
			};
			snap.scrollbar = { color: sc.scrollbarColor, width: sc.scrollbarWidth, ground, thumbPart: part( 'thumb' ), trackPart: part( 'track' ) };
		}
		// The first box here that styles its bar through the parts alone (a `scrollbar-color` makes Chrome ignore them).
		const styled = barRules().length ? [ el, ...[ ...el.querySelectorAll( '*' ) ].slice( 0, 400 ) ].find( ( n ) => 'auto' === getComputedStyle( n ).scrollbarColor && barParts( n ) ) : null;
		snap.scrollbarParts = styled ? barParts( styled ) : null;
		// A bar the draft hides with the engine's own part, which `scrollbar-width` does not show.
		snap.barHidden = barRules().some( ( r ) => 'bar' === r.part && ! r.hover && 'none' === r.style.getPropertyValue( 'display' ) && ( () => {
			try {
				return el.matches( r.base );
			} catch {
				return false;
			}
		} )() );
		// Whether an ancestor that covers the whole document (the draft's page wrapper, the body or the root) clips sideways
		// overflow: a site-wide fact, for the theme's page token (lib/fill-page-clip.mjs).
		const root = el.ownerDocument.documentElement;
		snap.pageClip = false;
		for ( let a = el.parentElement; a && ! snap.pageClip; a = a.parentElement ) {
			const box = a.getBoundingClientRect();
			snap.pageClip = /^(?:clip|hidden)$/.test( getComputedStyle( a ).overflowX ) && box.width >= root.clientWidth - 1 && box.height >= root.scrollHeight - 1;
		}
		// The one inline SVG this element is or holds, as XML with the paint the draft's CSS gave each drawing element written onto it
		// (fill, stroke and stroke width, a colour equal to the SVG's own colour as currentColor), for the icon writer.
		const svgs = el.matches( 'svg' ) ? [ el ] : [ ...el.querySelectorAll( 'svg' ) ];
		// How many glyphs (inline svgs, light DOM) the element is or holds: none is the draft's evidence that a block's own icon
		// part is absent (lib/fill-resolve.mjs::glyphEvidence).
		snap.glyphs = svgs.length;
		snap.svg = null;
		if ( 1 === svgs.length ) {
			const [ from ] = svgs;
			const copy = from.cloneNode( true );
			const own = getComputedStyle( from ).color;
			const pairs = [ [ from, copy ], ...[ ...from.querySelectorAll( '*' ) ].map( ( o, i ) => [ o, copy.querySelectorAll( '*' )[ i ] ] ) ];
			const drawn = /^(?:path|circle|ellipse|rect|line|polyline|polygon)$/;
			for ( const [ o, c ] of pairs ) {
				if ( drawn.test( o.localName ) ) {
					const cs = getComputedStyle( o );
					for ( const p of [ 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'fill-rule', 'opacity' ] ) {
						const v = cs.getPropertyValue( p ).trim();
						const plain = { 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter', 'stroke-dasharray': 'none', 'fill-rule': 'nonzero', opacity: '1' }[ p ];
						if ( v && v !== plain ) {
							c.setAttribute( p, v === own ? 'currentColor' : v );
						}
					}
				}
			}
			if ( ! copy.getAttribute( 'viewBox' ) ) {
				const b = from.getBoundingClientRect();
				copy.setAttribute( 'viewBox', `0 0 ${ Math.round( b.width ) } ${ Math.round( b.height ) }` );
			}
			// Which side of the words the icon is drawn on, from where it and each piece of text paint along the row (or the
			// column, when the words sit beneath it): 'before' when it is drawn ahead of all of them, 'after' behind all of
			// them, null when there are no words or it sits among them.
			const ic = from.getBoundingClientRect();
			const words = [];
			const walk = document.createTreeWalker( el, NodeFilter.SHOW_TEXT );
			while ( walk.nextNode() ) {
				const t = walk.currentNode;
				if ( t.textContent.trim() && ! from.contains( t ) && ! /^(?:SCRIPT|STYLE)$/.test( t.parentElement?.tagName ?? '' ) ) {
					const range = document.createRange();
					range.selectNodeContents( t );
					const r = range.getBoundingClientRect();
					r.width && r.height && words.push( r );
				}
			}
			const ahead = words.map( ( r ) => {
				const dx = r.left + r.width / 2 - ( ic.left + ic.width / 2 );
				const dy = r.top + r.height / 2 - ( ic.top + ic.height / 2 );
				return Math.abs( dx ) >= Math.abs( dy ) ? dx > 0 : dy > 0;
			} );
			const position = ! ahead.length ? null : ahead.every( Boolean ) ? 'before' : ahead.some( Boolean ) ? null : 'after';
			// Whether the drawing takes its colour from the text colour around it (a paint of currentColor, declared anywhere):
			// the svg's colour is set to a probe colour, with no transition, and a drawing element whose fill or stroke follows it
			// takes the text colour. A paint that only equals the text colour at rest (`stroke="#141414"` in an ink link) does not.
			const probe = 'rgb(1, 2, 3)';
			const kept = [ 'color', 'transition' ].map( ( p ) => [ p, from.style.getPropertyValue( p ), from.style.getPropertyPriority( p ) ] );
			from.style.setProperty( 'transition', 'none', 'important' );
			from.style.setProperty( 'color', probe, 'important' );
			const followsColour = pairs.some( ( [ o ] ) => drawn.test( o.localName ) && [ 'fill', 'stroke' ].some( ( p ) => getComputedStyle( o ).getPropertyValue( p ).trim() === probe ) );
			kept.forEach( ( [ p, v, pri ] ) => ( v ? from.style.setProperty( p, v, pri ) : from.style.removeProperty( p ) ) );
			snap.svg = { markup: new XMLSerializer().serializeToString( copy ), position, followsColour, size: { w: Math.round( ic.width * 1000 ) / 1000, h: Math.round( ic.height * 1000 ) / 1000 } };
		}
		// The drawn extent of a glyph this element is (lib/fill-glyph-ink.mjs sizes the live glyph by it): `text`, the ink box in px of
		// a short text glyph (a typed plus or cross, at most two characters, no drawing) at its own computed font, measured on a canvas 16
		// times the size so the box is not rounded to whole pixels; `markup`, the source of the svg the element is (an inline svg, or an
		// img whose address is an svg file or data address, fetched), whose viewBox and drawing say how much of the box its ink fills.
		// null for each where the element is no such glyph. The glyph a ring or a button holds is read at the element that is the glyph.
		snap.glyphInk = null;
		const typed = ( el.textContent || '' ).trim();
		if ( typed && [ ...typed ].length <= 2 && ! el.querySelector( 'svg, img, canvas, picture' ) ) {
			const SCALE = 16;
			const c2d = document.createElement( 'canvas' ).getContext( '2d' );
			const gcs = getComputedStyle( el );
			c2d.font = `${ gcs.fontStyle } ${ gcs.fontWeight } ${ parseFloat( gcs.fontSize ) * SCALE }px ${ gcs.fontFamily }`;
			const m = c2d.measureText( typed );
			// The line the glyph is drawn with: the glyph is painted on the canvas, each inked pixel takes the shortest run of ink through
			// it (across, down and both diagonals), and the middle one of those is the line's width.
			const [ cw, ch ] = [ Math.ceil( m.actualBoundingBoxLeft + m.actualBoundingBoxRight ) + 2, Math.ceil( m.actualBoundingBoxAscent + m.actualBoundingBoxDescent ) + 2 ];
			let stroke = null;
			if ( cw > 2 && ch > 2 && cw * ch < 1e6 ) {
				c2d.canvas.width = cw;
				c2d.canvas.height = ch;
				c2d.font = `${ gcs.fontStyle } ${ gcs.fontWeight } ${ parseFloat( gcs.fontSize ) * SCALE }px ${ gcs.fontFamily }`;
				c2d.fillText( typed, m.actualBoundingBoxLeft + 1, m.actualBoundingBoxAscent + 1 );
				const alpha = c2d.getImageData( 0, 0, cw, ch ).data;
				const inked = ( x, y ) => x >= 0 && x < cw && y >= 0 && y < ch && alpha[ ( y * cw + x ) * 4 + 3 ] >= 128;
				const least = new Float32Array( cw * ch ).fill( Infinity );
				for ( const [ dx, dy, step ] of [ [ 1, 0, 1 ], [ 0, 1, 1 ], [ 1, 1, Math.SQRT2 ], [ 1, -1, Math.SQRT2 ] ] ) {
					for ( let y = 0; y < ch; y++ ) {
						for ( let x = 0; x < cw; x++ ) {
							if ( inked( x, y ) && ! inked( x - dx, y - dy ) ) {
								let n = 1;
								while ( inked( x + n * dx, y + n * dy ) ) {
									n++;
								}
								for ( let i = 0; i < n; i++ ) {
									const at = ( y + i * dy ) * cw + x + i * dx;
									least[ at ] = Math.min( least[ at ], n * step );
								}
							}
						}
					}
				}
				const runs = [ ...least ].filter( Number.isFinite ).sort( ( a, b ) => a - b );
				stroke = runs.length ? runs[ Math.floor( runs.length / 2 ) ] / SCALE : null;
			}
			snap.glyphInk = { text: { w: ( m.actualBoundingBoxLeft + m.actualBoundingBoxRight ) / SCALE, h: ( m.actualBoundingBoxAscent + m.actualBoundingBoxDescent ) / SCALE, stroke }, markup: null };
		} else if ( el.matches( 'svg' ) && snap.svg ) {
			snap.glyphInk = { text: null, markup: snap.svg.markup };
		} else if ( el.matches( 'img' ) && /\.svg(?:[?#]|$)|^data:image\/svg\+xml/i.test( el.currentSrc || el.getAttribute( 'src' ) || '' ) ) {
			// A request that never answers is cut after three seconds, so a run with external requests on cannot hang on one asset.
			const ctl = new AbortController();
			const cut = setTimeout( () => ctl.abort(), 3000 );
			try {
				const body = await ( await fetch( el.currentSrc || el.src, { signal: ctl.signal } ) ).text();
				/<svg\b/i.test( body ) && ( snap.glyphInk = { text: null, markup: body } );
			} catch ( e ) {
				// An asset the page cannot fetch (or that did not answer in time) has no ink read: the box size stands.
			} finally {
				clearTimeout( cut );
			}
			hold();
		}
		// Whether the glyph element paints a ground or an edge of its own (a visible background colour or image, or a border): an icon that
		// draws its own tile is sized by its box, not by the ink inside the tile (lib/fill-glyph-ink.mjs::sizeByInk).
		if ( snap.glyphInk ) {
			const gcs = getComputedStyle( el );
			const alpha = ( /^rgba?\(([^)]*)\)$/.exec( gcs.backgroundColor ) || [] )[ 1 ]?.split( /[\s,/]+/ ).filter( Boolean )[ 3 ];
			const grounded = ( gcs.backgroundColor && 'transparent' !== gcs.backgroundColor && 0 !== parseFloat( alpha ) ) || 'none' !== gcs.backgroundImage;
			const edged = [ 'Top', 'Right', 'Bottom', 'Left' ].some( ( side ) => parseFloat( gcs[ `border${ side }Width` ] ) > 0 && 'none' !== gcs[ `border${ side }Style` ] && 'hidden' !== gcs[ `border${ side }Style` ] );
			snap.glyphInk.boxed = Boolean( grounded || edged );
		}
		// The stroke of the one svg this element is or holds: its first stroked drawing element's computed stroke width (user units), the
		// svg's drawn width and its viewBox's width, and whether the stroke is set not to scale (vector-effect: non-scaling-stroke). The
		// width the line paints on screen is `strokeRendered` of these (lib/fill-caret-stroke.mjs). null when there is no one svg, no
		// stroked drawing element or no viewBox.
		snap.stroke = null;
		if ( 1 === svgs.length ) {
			const [ icon ] = svgs;
			const vb = icon.viewBox?.baseVal;
			const ib = icon.getBoundingClientRect();
			const line = [ icon, ...icon.querySelectorAll( '*' ) ].find( ( o ) => /^(?:path|circle|ellipse|rect|line|polyline|polygon)$/.test( o.localName ) && 'none' !== getComputedStyle( o ).stroke && parseFloat( getComputedStyle( o ).strokeWidth ) > 0 );
			if ( line && vb && vb.width > 0 && vb.height > 0 && ib.width > 0 && ib.height > 0 ) {
				const cs = getComputedStyle( line );
				snap.stroke = { width: parseFloat( cs.strokeWidth ), viewBox: [ vb.width, vb.height ], size: [ ib.width, ib.height ], nonScaling: 'non-scaling-stroke' === cs.vectorEffect };
			}
		}
		// The intrinsic ratio of the image or SVG this element is, or of the one it wraps: an image's natural size, else its
		// width and height attributes, else an SVG's viewBox. A wrapper is media only when that image is its only rendered
		// content (no words, no other element) and fills its box; a button or card holding one icon is not media. null when
		// there is no such element or none states a ratio.
		const only = el.matches( 'img, svg' ) ? null : ( 1 === el.querySelectorAll( 'img, svg' ).length ? el.querySelector( 'img, svg' ) : null );
		const fills = ( m ) => {
			const [ a, b ] = [ el.getBoundingClientRect(), m.getBoundingClientRect() ];
			return Math.abs( a.width - b.width ) <= 1 && Math.abs( a.height - b.height ) <= 1;
		};
		const wraps = only && ! el.textContent.trim() && [ ...el.querySelectorAll( '*' ) ].every( ( d ) => d === only || d.contains( only ) || only.contains( d ) ) && fills( only );
		const media = el.matches( 'img, svg' ) ? el : ( wraps ? only : null );
		let ratio = null;
		if ( media && 'svg' === media.localName ) {
			const vb = media.viewBox?.baseVal;
			ratio = vb && vb.width > 0 && vb.height > 0 ? vb.width / vb.height : null;
		} else if ( media ) {
			const attrs = [ 'width', 'height' ].map( ( a ) => parseFloat( media.getAttribute( a ) ) );
			ratio = media.naturalWidth > 0 && media.naturalHeight > 0 ? media.naturalWidth / media.naturalHeight : ( attrs.every( ( n ) => n > 0 ) ? attrs[ 0 ] / attrs[ 1 ] : null );
		}
		snap.intrinsic = ratio ? { tag: media.localName, ratio } : null;
		// The size a wrapper takes from its one child: an svg or img the draft sizes with width and height attributes, that is the
		// wrapper's only content and fills its box (a caret span holding an 11px svg). The wrapper declares no size of its own.
		const kid = 1 === el.children.length && ! el.matches( 'img, svg' ) && /^(svg|img)$/.test( el.children[ 0 ].localName ) ? el.children[ 0 ] : null;
		const attrPx = ( a ) => ( /^\d+(\.\d+)?(px)?$/.test( String( kid?.getAttribute( a ) ?? '' ).trim() ) ? parseFloat( kid.getAttribute( a ) ) : null );
		const [ kw, kh ] = [ attrPx( 'width' ), attrPx( 'height' ) ];
		const kr = kid ? kid.getBoundingClientRect() : null;
		snap.childSize = kid && null !== kw && null !== kh && Math.abs( kr.width - r.width ) <= 1 && Math.abs( kr.height - r.height ) <= 1 ? { width: `${ kw }px`, height: `${ kh }px`, tag: kid.localName } : null;
		// A leading marker layer (`::before`, lib/skeleton-conserve-slots.mjs::LEADING_LAYER) the draft draws as a glyph: the colour the
		// glyph shows is its first painted shape's fill, else its stroke (currentColor resolved), or 'none' when it paints nothing
		// (lib/fill-glyph-marker.mjs puts it where the layer's `background-color` is read).
		if ( '::before' === j.slot && ! j.root && 'svg' === el.localName ) {
			const shape = [ ...el.querySelectorAll( 'path, circle, rect, ellipse, line, polyline, polygon, use, text' ) ].find( ( x ) => x.getClientRects().length && 'none' !== getComputedStyle( x ).display );
			const gs = shape ? getComputedStyle( shape ) : null;
			snap.glyphColour = gs ? ( 'none' !== gs.fill ? srgb( gs.fill ) : 'none' !== gs.stroke ? srgb( gs.stroke ) : 'none' ) : 'none';
		}
		snap.role = el.getAttribute( 'role' );
		snap.className = String( el.getAttribute( 'class' ) || '' );
		// A list item's CSS-drawn marker (lib/fill-list-marker.mjs): its list-style type and image and its ::marker content,
		// with the ::marker's colour and size. Null for an element that is not a list item.
		const ics = getComputedStyle( el );
		if ( /list-item/.test( ics.display ) ) {
			const mk = getComputedStyle( el, '::marker' );
			snap.marker = { type: ics.listStyleType, image: ics.listStyleImage, content: mk.content, color: srgb( mk.color ), fontSize: mk.fontSize };
		} else {
			snap.marker = null;
		}
		// An element with words of its own (a text node directly inside it, or the bare span the draft runtime puts around every
		// `{{ value }}`: support.js, `sc-interp`) paints its own text, whatever its first text is: `<p><b>Lead:</b> the rest</p>` is
		// the paragraph's look, never the bold lead-in's.
		const filledIn = ( c ) => 1 === c.nodeType && 'sc-interp' === c.getAttribute( 'class' ) && ! c.hasAttribute( 'data-dc-tpl' );
		const direct = [ ...el.childNodes ].some( ( c ) => ( 3 === c.nodeType || filledIn( c ) ) && '' !== c.textContent.trim() );
		// A one-line control that shows words (a field, a list, a file or submit button) draws them itself with no text node inside
		// it, so it is its own text carrier too. A message box keeps the read it has: its line comes from its block's root.
		const control = el.matches( 'select, input:not([type="checkbox"], [type="radio"], [type="range"], [type="color"], [type="image"], [type="hidden"])' );
		if ( j.own || direct || control ) {
			const cs = getComputedStyle( el );
			// Whether the words are the element's own (a text node or a filled-in value directly inside it), where `words` and `textLines`
			// also cover the words of the elements inside it when the read was asked for the element's own look (lib/fill-text-home.mjs).
			snap.directText = direct;
			// The lines its text renders on (`textLines`): each text node's line boxes, a box starting below the line before it opening
			// a new line (lib/fill-centred-line.mjs centres one line only).
			const boxes = [];
			for ( const walk = document.createTreeWalker( el, NodeFilter.SHOW_TEXT ); walk.nextNode(); ) {
				if ( '' !== walk.currentNode.textContent.trim() ) {
					const range = document.createRange();
					range.selectNodeContents( walk.currentNode );
					boxes.push( ...[ ...range.getClientRects() ].filter( ( b ) => b.width > 0 && b.height > 0 ) );
				}
			}
			let bottom = -Infinity;
			snap.textLines = boxes.sort( ( a, b ) => a.top - b.top ).reduce( ( n, b ) => {
				const next = b.top + b.height / 2 > bottom;
				bottom = next ? b.bottom : Math.max( bottom, b.bottom );
				return n + ( next ? 1 : 0 );
			}, 0 );
			for ( const p of props.filter( ( x ) => [ 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'color', 'text-shadow' ].includes( x ) ) ) {
				const v = cs.getPropertyValue( p ).trim();
				snap.styles[ p ] = /color$/.test( p ) ? srgb( v ) : v;
			}
			// A typed symbol (no letter or digit) the stack lacks is drawn by the browser's default font, a serif one, where the
			// stack names no generic of its own: the read says so, or a preset with sans fallbacks would be written and draw another shape.
			// The two measures differ only where the generic added after the stack draws the character: a stack naming its own never does.
			const symbol = ( el.textContent || '' ).trim();
			const stack = snap.styles[ 'font-family' ];
			if ( stack && symbol && ! /[\p{L}\p{N}]/u.test( symbol ) ) {
				const measure = document.createElement( 'canvas' ).getContext( '2d' );
				const widthIn = ( generic ) => ( ( measure.font = `100px ${ stack }, ${ generic }` ), measure.measureText( symbol ).width );
				widthIn( 'serif' ) !== widthIn( 'monospace' ) && ( snap.styles[ 'font-family' ] = `${ stack }, serif` );
			}
			// A decoration paints down, never up: this element shows the one it draws or an ancestor paints onto it, not the underline of a
			// link somewhere inside it (the collector's first-text carrier). A wrapper around a breadcrumb of underlined links is not
			// underlined, and an ancestor's line never reaches an inline-block, floated or out-of-flow box (parity/lib/paint.mjs::decoratedElement).
			if ( props.includes( 'text-decoration-line' ) ) {
				decorated ??= new Function( `${ paintSrc }; return decoratedElement;` )();
				const from = decorated( el );
				const dc = from ? getComputedStyle( from ) : null;
				snap.styles[ 'text-decoration-line' ] = dc ? dc.textDecorationLine : 'none';
				snap.styles[ 'text-decoration-color' ] = dc ? srgb( dc.textDecorationColor ) : 'none';
				snap.styles[ 'text-decoration-thickness' ] = dc ? dc.textDecorationThickness : 'none';
				snap.styles[ 'text-underline-offset' ] = dc ? dc.textUnderlineOffset : 'none';
			}
		}
		// An element read whole, undecorated itself, whose words' line is a link's inside it: the read says so, and the block's link
		// underline setting takes it where it has one (lib/fill-underline-sweep.mjs::linkLineResult).
		if ( ! ( j.own || direct ) && /underline/.test( snap.styles[ 'text-decoration-line' ] ?? '' ) ) {
			lineReaders ??= new Function( `${ paintSrc }; return { decoratedElement, textCarrier };` )();
			const link = lineReaders.textCarrier( el, others.map( resolve ).filter( Boolean ) )?.closest( 'a' );
			link && link !== el && el.contains( link ) && ! lineReaders.decoratedElement( el ) && ( snap.linksDecoration = true );
		}
		// A box with a preferred aspect ratio starts in a grid or flex row whose alignment is left at `normal` (CSS Grid 6.2): its
		// computed `align-self` still says auto, and the clone's parent may stretch it, which the ratio loses to. Where the draft's box
		// keeps its ratio beside another box, the read states the start the draft draws.
		const preferred = /^([\d.]+)(?:\s*\/\s*([\d.]+))?$/.exec( getComputedStyle( el ).aspectRatio );
		if ( preferred && el.parentElement ) {
			const own = getComputedStyle( el );
			const held = getComputedStyle( el.parentElement );
			const box = el.getBoundingClientRect();
			const row = /grid/.test( held.display ) || ( /flex/.test( held.display ) && ! /^column/.test( held.flexDirection ) );
			const starts = [ 'auto', 'normal' ].includes( own.alignSelf ) && 'normal' === held.alignItems && ! [ 'absolute', 'fixed' ].includes( own.position );
			const beside = () => [ ...el.parentElement.children ].some( ( x ) => {
				const r = x.getBoundingClientRect();
				return x !== el && r.width > 0 && r.height > 0 && r.top < box.bottom && r.bottom > box.top && ( r.left >= box.right - 1 || r.right <= box.left + 1 ) && ! [ 'absolute', 'fixed' ].includes( getComputedStyle( x ).position );
			} );
			if ( row && starts && box.width > 0 && Math.abs( box.width * Number( preferred[ 2 ] || 1 ) / Number( preferred[ 1 ] ) - box.height ) <= 1 && beside() ) {
				snap.styles[ 'align-self' ] = 'start';
			} else {
				// Stated at every width the ratio is read, so a start drawn beside a sibling at one width is a whole layout value.
				snap.styles[ 'align-self' ] = own.alignSelf;
			}
		}
		// collectPair reads a text colour off the paint carrying most of its text (parity/lib/paint.mjs::textCarrier); an element with no text (an icon-only link)
		// keeps its own, which a glyph drawn in currentColor paints and lib/fill-state.mjs::holdDefaults holds with its ground. A drawing with one
		// colour of its own (an svg stroked `#141414` in a button whose text colour is the browser's black) shows that colour, and nothing shows
		// the element's: the drawing's is the colour read. A drawing in two or more colours has no one colour to read.
		const drawnColour = props.includes( 'color' ) && ! snap.styles.color ? oneDrawnColour( el ) : null;
		if ( props.includes( 'color' ) && ! snap.styles.color ) {
			snap.styles.color = drawnColour ?? srgb( getComputedStyle( el ).color );
		}
		// The element's own colour, beside the carrier's: an element with no words of its own (a timeline's list of entries) reads the colour of
		// its first text, a part's (an outlined date: transparent), while `currentcolor`, its hover colour and the colour it hands down are its own
		// (lib/fill-state.mjs::holdDefaults holds that one).
		if ( props.includes( 'color' ) ) {
			snap.ownColour = drawnColour ?? srgb( getComputedStyle( el ).color );
		}
		const spaced = props.includes( 'column-gap' ) && snap.styles ? separatorSpace( el ) : null;
		null !== spaced && ( snap.styles[ 'column-gap' ] = `${ spaced }px` );
		out[ j.id ] = snap;
	}
	// Each read element's layout box (`layoutRect`, page coordinates): its border box with every transform switched off, as
	// layout places it. Siblings are laid out (and their gap measured, lib/fill-resolve-state.mjs::planSpacing) between these
	// boxes, whatever a rotation or a scroll entrance paints over them. Transitions are held off while the transforms switch,
	// so nothing animates back afterwards.
	const sheet = ( css ) => {
		const tag = document.createElement( 'style' );
		tag.textContent = css;
		document.head.appendChild( tag );
		document.documentElement.getBoundingClientRect();
		return tag;
	};
	const calm = sheet( '*, *::before, *::after { transition: none !important; }' );
	const flat = sheet( '*, *::before, *::after { transform: none !important; rotate: none !important; scale: none !important; translate: none !important; }' );
	for ( const j of jobs ) {
		const el = out[ j.id ] && ! out[ j.id ].missing ? resolve( j.finder ) : null;
		if ( el ) {
			const r = el.getBoundingClientRect();
			out[ j.id ].layoutRect = { x: Math.round( r.x * 1000 ) / 1000, y: Math.round( ( r.y + window.scrollY ) * 1000 ) / 1000, w: Math.round( r.width * 1000 ) / 1000, h: Math.round( r.height * 1000 ) / 1000 };
		}
	}
	// A piece of text drawn inline and alone on its line stands in a line box its parent's words share, which is where a block
	// holding it prints (`lineBox`, lib/fill-inline-line.mjs). A sibling drawn inline, or words beside it, share the line; a <br> ends it.
	const shares = ( el, step ) => {
		for ( let n = el[ step ]; n; n = n[ step ] ) {
			if ( 3 === n.nodeType && /\S/.test( n.data ) ) {
				return true;
			}
			if ( 1 !== n.nodeType ) {
				continue;
			}
			const cs = getComputedStyle( n );
			if ( 'BR' === n.nodeName ) {
				return false;
			}
			if ( 'none' !== cs.display && 'none' === cs.float && ! [ 'absolute', 'fixed' ].includes( cs.position ) ) {
				return /^(inline|contents)/.test( cs.display );
			}
		}
		return false;
	};
	for ( const j of jobs.filter( ( x ) => x.root && out[ x.id ]?.layoutRect ) ) {
		const el = resolve( j.finder );
		const cs = el ? getComputedStyle( el ) : null;
		if ( 'inline' !== cs?.display || ! el.parentElement || ! /\S/.test( el.textContent ) || 1 !== el.getClientRects().length ) {
			continue;
		}
		const held = getComputedStyle( el.parentElement );
		const box = out[ j.id ].layoutRect;
		if ( ! /^(block|flow-root|list-item|inline-block)$/.test( held.display ) || shares( el, 'previousSibling' ) || shares( el, 'nextSibling' ) ) {
			continue;
		}
		// The line is measured as the browser drew it, a `normal` line height and a taller neighbour's alike: two empty inline blocks
		// of no size, one aligned to the line's top and one to its bottom.
		const probes = [ 'top', 'bottom' ].map( ( side ) => {
			const probe = document.createElement( 'sgs-line-probe' );
			probe.style.cssText = `display:inline-block !important;width:0 !important;height:0 !important;margin:0 !important;padding:0 !important;border:0 !important;vertical-align:${ side } !important`;
			el.prepend( probe );
			return probe;
		} );
		const [ top, bottom ] = probes.map( ( p ) => p.getBoundingClientRect().top );
		const drawn = el.getBoundingClientRect().top;
		probes.forEach( ( p ) => p.remove() );
		const letters = () => {
			const range = document.createRange();
			range.selectNodeContents( el );
			return range.getBoundingClientRect().top;
		};
		const inLine = letters() - top;
		// The height a block holding the piece prints it at by itself: the piece's own one line.
		const styled = el.getAttribute( 'style' );
		el.style.setProperty( 'display', 'block', 'important' );
		const own = el.getBoundingClientRect().height;
		const line = { y: box.y + top - drawn, h: bottom - top };
		// How far down such a block with the line's height draws the letters: the browser halves the free space to a whole pixel,
		// so the place is read, never worked out from the two heights.
		el.style.setProperty( 'line-height', `${ line.h }px`, 'important' );
		const inBlock = letters() - el.getBoundingClientRect().top;
		null === styled ? el.removeAttribute( 'style' ) : el.setAttribute( 'style', styled );
		// Only a line that differs from the box of the letters changes what is measured round the piece.
		if ( line.h > 0 && ( Math.abs( line.h - box.h ) > 1.5 || Math.abs( line.y - box.y ) > 1.5 ) ) {
			const to = ( n ) => Math.round( n * 1000 ) / 1000;
			out[ j.id ].lineBox = { y: to( line.y ), h: to( line.h ), own: to( own ), shift: to( inLine - inBlock ) };
		}
	}
	// The items each read element's layout separates (`layoutItemOf`: { node index: { item, self, box, by } }): which direct in-flow
	// item of the flex or grid box laying the element out (paint.mjs::layoutElement) every other node's root stands in, whether it is
	// all that item holds (`self`: the item itself, or alone inside wrappers whose padding is empty space), else the box of what the item
	// draws round it (a field's label and control; transforms off, page coordinates), and the read elements whose layout holds the root
	// directly (`by`). A gap separates items, never the blocks inside one (lib/fill-gap-items.mjs).
	const { layoutElement: layoutOf } = new Function( `${ paintSrc }; return { layoutElement };` )();
	const upFrom = ( e ) => {
		let up = e.parentElement;
		while ( up && 'contents' === getComputedStyle( up ).display ) {
			up = up.parentElement;
		}
		return up;
	};
	// What an element draws in flow: its elements with a box (a display: contents one's own children), and its text.
	const drawnIn = ( e ) => [ ...e.childNodes ].flatMap( ( n ) => {
		if ( 1 !== n.nodeType ) {
			return 3 === n.nodeType && n.textContent.trim() ? [ n ] : [];
		}
		const cs = getComputedStyle( n );
		return 'contents' === cs.display ? drawnIn( n ) : ( 'none' === cs.display || /absolute|fixed/.test( cs.position ) || ! n.getClientRects().length ? [] : [ n ] );
	} );
	const heldIn = ( item, el ) => {
		let at = item;
		for ( let inside = drawnIn( at ); at !== el && 1 === inside.length && 1 === inside[ 0 ].nodeType; inside = drawnIn( at ) ) {
			at = inside[ 0 ];
		}
		const b = at.getBoundingClientRect();
		const cs = getComputedStyle( at );
		const edge = ( s ) => ( at === el ? 0 : parseFloat( cs[ `padding-${ s }` ] ) + parseFloat( cs[ `border-${ s }-width` ] ) );
		const three = ( v ) => Math.round( v * 1000 ) / 1000;
		return { self: at === el, box: { x: three( b.x + edge( 'left' ) ), y: three( b.y + window.scrollY + edge( 'top' ) ), w: three( b.width - edge( 'left' ) - edge( 'right' ) ), h: three( b.height - edge( 'top' ) - edge( 'bottom' ) ) } };
	};
	const hosts = new Map();
	for ( const j of jobs.filter( ( x ) => out[ x.id ] && ! out[ x.id ].missing ) ) {
		const el = resolve( j.finder );
		const host = el ? layoutOf( el ) : null;
		host && /(^|-)(flex|grid)$/.test( getComputedStyle( host ).display ) && hosts.set( host, [ ...( hosts.get( host ) ?? [] ), j ] );
	}
	const items = new Map();
	for ( const r of jobs.filter( ( x ) => x.root && out[ x.id ] && ! out[ x.id ].missing ) ) {
		const el = resolve( r.finder );
		const by = el ? ( hosts.get( upFrom( el ) ) ?? [] ).map( ( j ) => j.id ) : [];
		for ( let item = el; item; item = upFrom( item ) ) {
			for ( const j of ( hosts.get( upFrom( item ) ) ?? [] ).filter( ( x ) => x.owner !== r.owner ) ) {
				items.has( item ) || items.set( item, items.size );
				( out[ j.id ].layoutItemOf ??= {} )[ r.owner ] = { item: items.get( item ), by, ...heldIn( item, el ) };
			}
		}
	}
	// The nearest thing drawn before each node's element, walking back through the document (`drawnBefore`: its box). Where it
	// lies between the node and the sibling above it, the draft draws something there and the space is that thing's, not a
	// dropped wrapper's margin (lib/fill-spacing.mjs::carriedGaps).
	const REPLACED = /^(img|svg|video|canvas|iframe|input|select|textarea|button|hr)$/i;
	const boxed = ( r ) => ( r.width > 0 && r.height > 0 ? r : null );
	const lastDrawn = ( n ) => {
		if ( 3 === n.nodeType ) {
			const range = document.createRange();
			range.selectNodeContents( n );
			return /\S/.test( n.data ) ? boxed( range.getBoundingClientRect() ) : null;
		}
		if ( 1 !== n.nodeType ) {
			return null;
		}
		const cs = getComputedStyle( n );
		if ( 'none' === cs.display || 'hidden' === cs.visibility || [ 'absolute', 'fixed' ].includes( cs.position ) ) {
			return null;
		}
		const replaced = REPLACED.test( n.nodeName );
		for ( let c = replaced ? null : n.lastChild; c; c = c.previousSibling ) {
			const box = lastDrawn( c );
			if ( box ) {
				return box;
			}
		}
		const paints = replaced || 'rgba(0, 0, 0, 0)' !== cs.backgroundColor || 'none' !== cs.backgroundImage || 'none' !== cs.boxShadow || parseFloat( cs.borderTopWidth ) > 0 || parseFloat( cs.borderBottomWidth ) > 0;
		return paints ? boxed( n.getBoundingClientRect() ) : null;
	};
	const before = ( el ) => {
		for ( let n = el; n && n !== document.body; n = n.parentElement ) {
			for ( let s = n.previousSibling; s; s = s.previousSibling ) {
				const box = lastDrawn( s );
				if ( box ) {
					return box;
				}
			}
		}
		return null;
	};
	for ( const j of jobs.filter( ( x ) => x.root && out[ x.id ]?.layoutRect ) ) {
		const el = resolve( j.finder );
		const box = el ? before( el ) : null;
		if ( box ) {
			out[ j.id ].drawnBefore = { y: Math.round( ( box.y + window.scrollY ) * 1000 ) / 1000, h: Math.round( box.height * 1000 ) / 1000 };
		}
	}
	flat.remove();
	document.documentElement.getBoundingClientRect();
	calm.remove();
	for ( const j of jobs.filter( ( x ) => out[ x.id ] && ! out[ x.id ].missing ) ) {
		const el = resolve( j.finder );
		el && dragsRow( el ) && ( out[ j.id ].dragScrolls = true );
	}
	// The held animations play on from where they were.
	for ( const [ a, at ] of held ) {
		if ( 'paused' === a.playState ) {
			a.currentTime = at;
			a.play();
		}
	}
	return out;
}
