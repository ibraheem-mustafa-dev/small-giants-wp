// What a visitor sees on a page, read in the page itself: every drawn word, control, picture, icon and painted box, with its
// place, its look, the box it sits on and how much of it is cut off by a scrolling or clipping parent.
// Runs inside the browser (page.evaluate), so it uses nothing from outside the function.
//
// `full` adds what the check after a clone needs (computed-route/lib/after-clone-own.mjs): the element behind each item (`n`, its place
// in window.__visitorSeen), the block and part it belongs to on the clone, its line height, what makes the space above it, whether it is
// held to the window, and whether something else is drawn over it. With `full`, only what lies inside window.__visitorRoot (an element; the
// page when unset) is read, and what is never shown to a visitor (a spam trap's field) is left out. Without it the reading is the plain one.
export function readVisitor( { full = false } = {} ) {
	const top = full && window.__visitorRoot?.isConnected ? window.__visitorRoot : document.body;
	const seen = [];
	// A field inside a part hidden from every reader is a trap for robots, and a loading placeholder is no content yet.
	const unshown = ( e ) => full && ( ( e.matches( 'input,select,textarea' ) && !! e.closest( '[aria-hidden=true]' ) ) || !! e.closest( '[class*="honeypot"],[class*="skeleton"],[class*="screen-reader-text"]' ) );
	const named = ( e ) => {
		const cls = ( x ) => [ ...x.classList ].filter( ( k ) => ! /^sgs-c-[0-9a-f]+$/.test( k ) );
		const part = cls( e ).find( ( k ) => /^sgs-[a-z0-9-]+__/.test( k ) ) ?? cls( e.parentElement ?? e ).find( ( k ) => /^sgs-[a-z0-9-]+__/.test( k ) ) ?? '';
		const held = e.closest( '[class*="cr-ref-"]' );
		const block = e.closest( '[class*="wp-block-"],[class^="sgs-"],[class*=" sgs-"]' );
		return {
			ref: held ? cls( held ).find( ( k ) => k.startsWith( 'cr-ref-' ) ) ?? '' : '', part,
			block: held ? cls( held ).find( ( k ) => /^(wp-block-|sgs-)/.test( k ) ) ?? '' : block ? cls( block ).find( ( k ) => /^(wp-block-|sgs-)/.test( k ) ) ?? '' : '',
		};
	};
	// The settings that make the space over an element: its own and those of every parent it is the first thing in.
	const above = ( e ) => {
		const out = [];
		for ( let x = e, k = 0; x && x !== document.body && k < 8; x = x.parentElement, k++ ) {
			const c = getComputedStyle( x );
			const name = x.classList[ 0 ] ?? x.tagName.toLowerCase();
			parseFloat( c.marginTop ) && out.push( `margin-top ${ c.marginTop } (${ name })` );
			x !== e && parseFloat( c.paddingTop ) && out.push( `padding-top ${ c.paddingTop } (${ name })` );
			const before = x.previousElementSibling;
			const p = x.parentElement && getComputedStyle( x.parentElement );
			if ( before && before.getClientRects().length ) {
				const g = p && /flex|grid/.test( p.display ) ? p.rowGap : '';
				parseFloat( g ) && out.push( `gap ${ g } (${ x.parentElement.classList[ 0 ] ?? x.parentElement.tagName.toLowerCase() })` );
				const m = getComputedStyle( before ).marginBottom;
				parseFloat( m ) && out.push( `margin-bottom ${ m } (${ before.classList[ 0 ] ?? before.tagName.toLowerCase() })` );
				break;
			}
		}
		return out.join( ', ' );
	};
	// Whether something that is neither the element, its parent nor its child is drawn over its middle. Only what is on the screen can be asked.
	const covered = ( e, r ) => {
		const x = r.x + r.width / 2;
		const y = r.y + r.height / 2;
		if ( x < 0 || y < 0 || x >= innerWidth || y >= innerHeight || 'none' === getComputedStyle( e ).pointerEvents ) {
			return false;
		}
		const over = document.elementsFromPoint( x, y );
		const at = over.findIndex( ( k ) => k === e || e.contains( k ) );
		return over.slice( 0, at < 0 ? over.length : at ).some( ( k ) => {
			const c = getComputedStyle( k );
			return ! k.contains( e ) && ! e.contains( k ) && +c.opacity > 0.9 && ( /rgb\(/.test( c.backgroundColor ) || /url\(/.test( c.backgroundImage ) || /^(IMG|VIDEO)$/.test( k.tagName ) );
		} );
	};
	// How far a thing is turned on the page, its parents' turns with it, in whole degrees.
	const turned = ( e, up = true ) => {
		let sum = 0;
		for ( let x = e; x && x !== document.body; x = up ? x.parentElement : null ) {
			const c = getComputedStyle( x );
			const m = /^matrix\(([^,]+),([^,]+)/.exec( c.transform );
			sum += ( m ? Math.atan2( +m[ 2 ], +m[ 1 ] ) * 180 / Math.PI : 0 ) + ( parseFloat( c.rotate ) || 0 );
		}
		return ( Math.round( sum ) % 360 + 360 ) % 360;
	};
	// How a picture fills its room: a picture laid behind an element says it by the size given to it.
	const fitOf = ( e, c ) => ( ! full || /^(IMG|VIDEO)$/.test( e.tagName ) ? c.objectFit : /cover|contain/.exec( c.backgroundSize )?.[ 0 ] );
	// The box of a thing before its own turn: a square stood on its corner measures 1.4 times itself.
	const placed = ( e, r ) => {
		if ( ! full || ! ( turned( e, false ) % 90 ) ) {
			return r;
		}
		const c = getComputedStyle( e );
		const [ w, h ] = [ e.offsetWidth || parseFloat( c.width ) || r.width, e.offsetHeight || parseFloat( c.height ) || r.height ];
		return new DOMRect( r.x + ( r.width - w ) / 2, r.y + ( r.height - h ) / 2, w, h );
	};
	// The words of an element as a visitor could read them: what a script or a style sheet in it says is not among them.
	const saidIn = ( e ) => {
		if ( ! full || ! e.querySelector( 'script,style,noscript,template' ) ) {
			return e.textContent;
		}
		const walk = document.createTreeWalker( e, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, ( n ) => ( 1 === n.nodeType ? ( TEXT_SKIP.test( n.tagName ) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP ) : NodeFilter.FILTER_ACCEPT ) );
		let text = '';
		while ( walk.nextNode() ) {
			text += walk.currentNode.data;
		}
		return text;
	};
	// The room above and below a thing inside the wrappers that hold nothing but it.
	const roomOf = ( e, r ) => {
		const only = ( x ) => `${ x.textContent.replace( /\s+/g, '' ).length }|${ x.querySelectorAll( 'img,svg,video,input,select,textarea,canvas,iframe' ).length }`;
		const mine = only( e );
		let x = e;
		while ( x.parentElement && x.parentElement !== top && x.parentElement !== document.body && only( x.parentElement ) === mine ) {
			x = x.parentElement;
		}
		const o = x.getBoundingClientRect();
		return [ r.top - o.top, o.bottom - r.bottom ].map( ( v ) => +v.toFixed( 1 ) );
	};
	const more = ( e, r, words = false ) => {
		if ( ! full ) {
			return {};
		}
		let held = false;
		// In a panel or row that scrolls, how much of a thing shows says only how far the panel is scrolled and how tall what stands over it is.
		let rolls = false;
		for ( let x = e; x && x !== document.body && ! held; x = x.parentElement ) {
			const c = getComputedStyle( x );
			held = x !== top && 'fixed' === c.position;
			rolls = rolls || ( x !== e && ( ( /auto|scroll/.test( c.overflowY ) && x.scrollHeight > x.clientHeight + 2 ) || ( /auto|scroll/.test( c.overflowX ) && x.scrollWidth > x.clientWidth + 2 ) ) );
		}
		let line = 0;
		if ( words ) {
			let x = e;
			while ( x.parentElement && /^(inline|contents)$/.test( getComputedStyle( x ).display ) ) {
				line = Math.max( line, parseFloat( getComputedStyle( x ).lineHeight ) || 0 );
				x = x.parentElement;
			}
			line = Math.max( line, parseFloat( getComputedStyle( x ).lineHeight ) || 1.2 * parseFloat( getComputedStyle( e ).fontSize ) );
		}
		// What is pressed there, where no ground or line of its own shows its size: a visitor still meets it by pointing, and it sets the row's height.
		const press = words && e.closest( 'a[href],button,[role=button],[role=tab],label,summary' );
		const bare = press && top.contains( press ) && 'inline' !== getComputedStyle( press ).display && ! paints( press ) ? press.getBoundingClientRect() : null;
		return { n: seen.push( e ) - 1, id: named( e ), above: above( e ), held, ...( rolls ? { rolls } : {} ), hidden: covered( e, r ), ...( e.naturalWidth ? { ratio: +( e.naturalWidth / e.naturalHeight ).toFixed( 3 ) } : {} ), turn: turned( e, ! ( e.offsetWidth && ! words && ! /^(IMG|VIDEO)$/.test( e.tagName ) && ! /url\(/.test( getComputedStyle( e ).backgroundImage ) ) ), ...( words ? { lead: +line.toFixed( 2 ), room: roomOf( e, r ) } : {} ), ...( bare ? { press: [ bare.x + scrollX, bare.y + scrollY, bare.width, bare.height ].map( ( v ) => +v.toFixed( 1 ) ) } : {} ) };
	};
	const TEXT_SKIP = /^(SCRIPT|STYLE|NOSCRIPT|OPTION|TEMPLATE|TITLE)$/;
	const style = ( e, pseudo ) => getComputedStyle( e, pseudo );
	const clear = ( v ) => ! v || 'transparent' === v || /^rgba\(.*, 0\)$/.test( v );
	const px = ( v ) => parseFloat( v ) || 0;
	// The colours an icon's shapes are drawn in, line before fill; its text colour paints nothing unless a shape uses it.
	const inkColour = ( e ) => {
		const inks = [ ...e.querySelectorAll( 'path,circle,rect,line,polyline,polygon,ellipse,text' ) ].flatMap( ( x ) => {
			const c = style( x );
			return [ px( c.strokeWidth ) > 0 ? c.stroke : 'none', c.fill ].filter( ( v ) => v && 'none' !== v && ! clear( v ) );
		} );
		return [ ...new Set( inks.map( ( v ) => ( /^url/.test( v ) ? 'gradient' : v ) ) ) ].sort().join( ' and ' ) || style( e ).color;
	};
	// Whether the shape a thing is cut to leaves nothing of it: a look that waits to open out of a point or an edge.
	const shut = ( c ) => {
		if ( ! full || ! c.clipPath || 'none' === c.clipPath ) {
			return false;
		}
		const [ t, R = t, b = t, l = R ] = ( /^inset\(([^)]*?)( round.*)?\)$/.exec( c.clipPath )?.[ 1 ] ?? '0' ).split( ' ' ).map( ( v ) => ( v.endsWith( '%' ) ? parseFloat( v ) : 0 ) );
		return /^(circle|ellipse)\(0(px|%)?[ )]/.test( c.clipPath ) || t + b >= 100 || l + R >= 100;
	};
	const hiddenBy = ( e ) => {
		// The inside of a closed fold (a <details>) keeps its place in the page and is not drawn.
		let boxed = e;
		while ( 'contents' === style( boxed ).display && boxed.parentElement ) {
			boxed = boxed.parentElement;
		}
		if ( ! boxed.checkVisibility() ) {
			return true;
		}
		for ( let x = e; x && x !== document.documentElement; x = x.parentElement ) {
			const c = style( x );
			if ( 'none' === c.display || +c.opacity < 0.02 || ( c.clipPath && /inset\((50%|100%)/.test( c.clipPath ) ) || shut( c ) ) {
				return true;
			}
		}
		return 'hidden' === style( e ).visibility;
	};
	const shadow = ( v ) => v.split( /,(?![^(]*\))/ ).map( ( z ) => z.trim() ).filter( ( z ) => 'none' !== z && ! /(\) |^)0px 0px 0px 0px/.test( z ) ).join( ', ' ) || 'none';
	const over = ( e ) => [ '::after', '::before' ].map( ( z ) => style( e, z ) ).find( ( k ) => 'none' !== k.content && 'absolute' === k.position && ! clear( k.backgroundColor ) && +k.opacity > 0.02 && ! shut( k ) && px( k.width ) > e.clientWidth - 4 && px( k.height ) > e.clientHeight - 4 );
	const fill = ( e ) => {
		const c = style( e );
		// A layer sized to nothing (an underline waiting to grow) shows nothing.
		const image = 'none' === c.backgroundImage || /^0(px|%)?( |$)| 0(px|%)?$/.test( c.backgroundSize ) ? '' : c.backgroundImage.replace( /url\([^)]*\)/g, 'picture' );
		const k = over( e );
		return { colour: k ? k.backgroundColor : clear( c.backgroundColor ) ? null : c.backgroundColor, image };
	};
	const borders = ( c ) => [ 'Top', 'Right', 'Bottom', 'Left' ].map( ( s ) => ( 'none' === c[ `border${ s }Style` ] || px( c[ `border${ s }Width` ] ) < 0.1 || clear( c[ `border${ s }Color` ] ) ? '0' : `${ +px( c[ `border${ s }Width` ] ).toFixed( 2 ) } ${ c[ `border${ s }Style` ] } ${ c[ `border${ s }Color` ] }` ) );
	const corners = ( c, r ) => [ 'TopLeft', 'TopRight', 'BottomRight', 'BottomLeft' ].map( ( s ) => {
		const v = c[ `border${ s }Radius` ].split( ' ' )[ 0 ];
		const n = v.endsWith( '%' ) ? px( v ) * r.width / 100 : px( v );
		return +Math.min( n, Math.min( r.width, r.height ) / 2 ).toFixed( 1 );
	} ).join( ' ' );
	const paints = ( e ) => {
		const c = style( e );
		const f = fill( e );
		return !! ( f.colour || f.image || 'none' !== shadow( c.boxShadow ) || borders( c ).some( ( b ) => '0' !== b ) );
	};
	// The colour an eye sees behind a point: the first ground from the element up, the page's own white last.
	// A parent's ground can be a layer of its own laid over the whole of it, drawn before the element.
	const layer = ( x, e ) => {
		const r = e.getBoundingClientRect();
		return [ ...x.children ].filter( ( k ) => k !== e && ! k.contains( e ) && 'absolute' === style( k ).position && k.compareDocumentPosition( e ) & 4 ).reverse().find( ( k ) => {
			const q = k.getBoundingClientRect();
			return fill( k ).colour && +style( k ).opacity > 0.9 && ! shut( style( k ) ) && q.left <= r.left + 1 && q.top <= r.top + 1 && q.right >= r.right - 1 && q.bottom >= r.bottom - 1;
		} );
	};
	const behind = ( e ) => {
		for ( let x = e; x; x = x.parentElement ) {
			const under = x !== e && layer( x, e );
			const g = under ? fill( under ).colour : fill( x ).colour;
			if ( g ) {
				return g;
			}
		}
		return 'rgb(255, 255, 255)';
	};
	const look = ( e, r ) => {
		const c = style( e );
		const f = fill( e );
		return { ground: f.image ? 'under its picture' : behind( e ), picture: f.image, border: borders( c ).join( ' / ' ), corners: corners( c, r ), shadow: shadow( c.boxShadow ) };
	};
	// Whether a visitor can bring a box that is wholly out of sight into it by scrolling the panels and rows it lies in: 'away' when so,
	// 'point' when it is kept for a screen reader in a clipped point, 'all' when nothing but the page's own script would show it.
	const reached = ( e, r, from ) => {
		let [ l, t, R, b ] = [ r.left, r.top, r.right, r.bottom ];
		for ( let x = 'fixed' === style( e ).position ? null : from; x && x !== document.body; x = 'fixed' === style( x ).position ? null : x.parentElement ) {
			const c = style( x );
			const q = x.getBoundingClientRect();
			// One axis of the box once this parent is scrolled to it, or cut by it where it does not scroll.
			const along = ( from0, to, start, end, overflow, at, run, room ) => {
				if ( 'visible' === overflow ) {
					return [ from0, to ];
				}
				const place = from0 - start + at;
				if ( /auto|scroll/.test( overflow ) && run > room + 2 && place > -1 && place + to - from0 < run + 2 && ( from0 < start || to > end ) ) {
					return [ start, Math.min( end, start + to - from0 ) ];
				}
				return [ Math.max( from0, start ), Math.min( to, end ) ];
			};
			if ( ( q.width < 3 && 'visible' !== c.overflowX ) || ( q.height < 3 && 'visible' !== c.overflowY ) ) {
				return 'point';
			}
			[ l, R ] = along( l, R, q.left, q.right, c.overflowX, x.scrollLeft, x.scrollWidth, x.clientWidth );
			[ t, b ] = along( t, b, q.top, q.bottom, c.overflowY, x.scrollTop, x.scrollHeight, x.clientHeight );
		}
		return Math.min( R, document.documentElement.clientWidth ) - Math.max( l, 0 ) < 1.5 || b - t < 1.5 ? 'all' : 'away';
	};
	// The part of a box left after every clipping parent and the window's own sides, as the amount lost on each side.
	const cut = ( e, r, from = e.parentElement ) => {
		let l = r.left, t = r.top, R = r.right, b = r.bottom;
		let fixed = 'fixed' === style( e ).position;
		for ( let x = from; x && x !== document.body && ! fixed; x = x.parentElement ) {
			const c = style( x );
			const q = x.getBoundingClientRect();
			if ( 'visible' !== c.overflowX ) {
				l = Math.max( l, q.left );
				R = Math.min( R, q.right );
			}
			if ( 'visible' !== c.overflowY ) {
				t = Math.max( t, q.top );
				b = Math.min( b, q.bottom );
			}
			fixed = 'fixed' === c.position;
		}
		l = Math.max( l, 0 );
		R = Math.min( R, document.documentElement.clientWidth );
		// Words kept for a screen reader lie in a clipped point one pixel wide.
		const least = full ? 1.5 : 1;
		return R - l < least || b - t < least ? ( full ? reached( e, r, from ) : 'all' ) : [ l - r.left, t - r.top, r.right - R, r.bottom - b ].map( ( v ) => +Math.max( 0, v ).toFixed( 1 ) ).join( ' ' );
	};
	const region = ( e ) => ( e.closest( 'header' ) && ! e.closest( 'main' ) ? 'header' : e.closest( 'footer' ) && ! e.closest( 'main' ) ? 'footer' : e.closest( 'dialog,[role=dialog]' ) ? 'dialog' : 'page' );
	const round = ( r ) => ( { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height } );
	const items = [];
	const words = document.createTreeWalker( top, NodeFilter.SHOW_TEXT );
	for ( let n = words.nextNode(); n; n = words.nextNode() ) {
		const said = n.textContent.replace( /[‘’]/g, "'" ).replace( /\s+/g, ' ' ).trim();
		const e = n.parentElement;
		if ( ! said || /^[·/|]$/.test( said ) || TEXT_SKIP.test( e.tagName ) || e.closest( 'svg' ) || unshown( e ) ) {
			continue;
		}
		const range = document.createRange();
		// From the first letter to the last: a space typed before or after the words is not part of them.
		range.setStart( n, n.textContent.search( /\S/ ) );
		range.setEnd( n, n.textContent.trimEnd().length );
		const r = range.getBoundingClientRect();
		if ( r.width < 2 || r.height < 2 || hiddenBy( e ) ) {
			continue;
		}
		const c = style( e );
		let opacity = 1;
		let line = 'none';
		let open = true;
		for ( let x = e; x && x !== document.body; x = x.parentElement ) {
			const z = style( x );
			opacity *= +z.opacity;
			if ( open && 'none' === line && 'none' !== z.textDecorationLine ) {
				line = z.textDecorationLine;
			}
			open = open && ! /^inline-(block|flex)$/.test( z.display );
		}
		let box = e;
		while ( box && box !== document.body && ! paints( box ) ) {
			box = box.parentElement;
		}
		const q = box && box !== document.body ? box.getBoundingClientRect() : null;
		items.push( {
			kind: 'words', name: said.slice( 0, 120 ), region: region( e ), ...round( r ), lines: new Set( [ ...range.getClientRects() ].map( ( z ) => Math.round( z.top / 4 ) ) ).size,
			size: c.fontSize, weight: c.fontWeight, font: c.fontFamily.split( ',' )[ 0 ].replace( /["']/g, '' ), slant: c.fontStyle, colour: c.webkitTextFillColor || c.color, spacing: 'normal' === c.letterSpacing ? '0px' : c.letterSpacing,
			...more( e, r, true ), caps: c.textTransform, line, opacity: opacity.toFixed( 2 ), cut: cut( e, r, e ), ground: behind( e ),
			...( q && q.height < 900 ? { inX: r.x - q.x, inY: r.y - q.y, around: [ q.width, q.height ] } : {} ),
		} );
	}
	const FIELD = 'input:not([type=hidden]),select,textarea';
	const PICTURE = 'img,video,iframe,canvas';
	const DRAWN = 'svg';
	const parts = full ? [ top, ...top.querySelectorAll( '*' ) ] : document.body.querySelectorAll( '*' );
	// The picture an element of the draft's own making holds inside itself, where no search of the page reaches.
	const pictureIn = ( e ) => ( full && e.shadowRoot && [ ...e.shadowRoot.querySelectorAll( 'img' ) ].find( ( i ) => i.naturalWidth && i.checkVisibility( { opacityProperty: true, visibilityProperty: true } ) ) ) || null;
	for ( const e of parts ) {
		if ( ( e.closest( 'svg' ) && 'svg' !== e.tagName.toLowerCase() ) || TEXT_SKIP.test( e.tagName ) || unshown( e ) ) {
			continue;
		}
		const inner = pictureIn( e );
		const kind = e.matches( DRAWN ) ? 'icon' : inner || e.matches( PICTURE ) || /url\(/.test( style( e ).backgroundImage ) ? 'picture' : e.matches( FIELD ) ? 'field' : paints( e ) ? 'box' : null;
		if ( ! kind ) {
			continue;
		}
		const r = placed( e, e.getBoundingClientRect() );
		if ( r.width < 1.5 || r.height < 0.5 || r.width * r.height < 3 || hiddenBy( e ) ) {
			continue;
		}
		const c = style( e );
		// A frame on the picture itself and a frame on a box around it are the same frame: the picture is what lies inside it.
		if ( 'picture' === kind && ( borders( c ).some( ( b ) => '0' !== b ) || 'none' !== shadow( c.boxShadow ) ) ) {
			items.push( { kind: 'box', name: '', region: region( e ), ...round( r ), cut: cut( e, r ), ...look( e, r ), picture: '', opacity: ( +c.opacity ).toFixed( 2 ), ...more( e, r ), ...( full ? { turn: turned( e, false ) } : {} ) } );
			const [ t, R, b, l ] = [ 'Top', 'Right', 'Bottom', 'Left' ].map( ( s ) => px( c[ `border${ s }Width` ] ) );
			items.push( { kind, name: e.getAttribute( 'alt' ) ?? '', region: region( e ), x: r.x + scrollX + l, y: r.y + scrollY + t, w: r.width - l - R, h: r.height - t - b, fit: fitOf( e, c ), at: c.objectPosition, filter: c.filter, ...more( e, r ) } );
			continue;
		}
		// A field with no box of its own shows only what is typed in it: to an eye that is a word.
		if ( full && 'field' === kind && 'SELECT' !== e.tagName && e.value.trim() && ! /^(checkbox|radio|range|color|file)$/.test( e.type ) && ! paints( e ) ) {
			const pen = document.createElement( 'canvas' ).getContext( '2d' );
			pen.font = `${ c.fontStyle } ${ c.fontWeight } ${ c.fontSize } ${ c.fontFamily }`;
			const m = pen.measureText( e.value.trim() );
			const tall = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
			const [ from, to ] = [ r.x + px( c.paddingLeft ), r.right - px( c.paddingRight ) ];
			const x = 'center' === c.textAlign ? ( from + to - m.width ) / 2 : /right|end/.test( c.textAlign ) ? to - m.width : from;
			const at = new DOMRect( x, r.y + ( r.height - tall ) / 2, m.width, tall );
			items.push( { kind: 'words', name: e.value.trim().slice( 0, 120 ), region: region( e ), ...round( at ), lines: 1, size: c.fontSize, weight: c.fontWeight, font: c.fontFamily.split( ',' )[ 0 ].replace( /["']/g, '' ), slant: c.fontStyle, colour: c.color, spacing: 'normal' === c.letterSpacing ? '0px' : c.letterSpacing, ...more( e, r ), caps: c.textTransform, line: 'none', opacity: ( +c.opacity ).toFixed( 2 ), cut: cut( e, r ), ground: behind( e ) } );
			continue;
		}
		const typed = 'field' === kind;
		const drawn = look( e, r );
		// A box that paints the colour already behind it, with no edge, shadow or picture, is not there to an eye.
		if ( 'box' === kind && drawn.ground === behind( e.parentElement ) && ! drawn.picture && 'none' === drawn.shadow && '0 / 0 / 0 / 0' === drawn.border ) {
			continue;
		}
		const hint = typed && ( full ? e.placeholder?.trim() : e.placeholder ) ? style( e, '::placeholder' ) : null;
		const label = full && typed ? e.placeholder?.trim() || [ ...( e.labels ?? [] ) ].map( ( l ) => l.innerText.replace( /\s+/g, ' ' ).replace( /\s*\*?\s*(\(required\))?\s*$/i, '' ).trim() ).find( Boolean ) || e.getAttribute( 'aria-label' ) || e.type : null;
		items.push( {
			kind, region: region( e ), ...round( r ), ...more( e, r ), cut: cut( e, r ), ...drawn, opacity: ( +c.opacity ).toFixed( 2 ),
			name: ( label ? label : typed ? e.placeholder || e.getAttribute( 'aria-label' ) || e.name || e.type : e.getAttribute( 'alt' ) || saidIn( e ).replace( /\s+/g, ' ' ).trim() ).slice( 0, 60 ),
			...( label ? { hinted: e.placeholder?.trim() ?? '' } : {} ),
			...( typed ? { size: c.fontSize, weight: c.fontWeight, colour: c.color, pads: [ c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft ].map( ( v ) => +px( v ).toFixed( 1 ) ).join( ' ' ), hint: hint ? `${ hint.color } ${ hint.opacity }` : '', value: 'SELECT' === e.tagName ? e.selectedOptions[ 0 ]?.textContent.trim() ?? '' : '' } : {} ),
			...( inner ? { ratio: +( inner.naturalWidth / inner.naturalHeight ).toFixed( 3 ), fit: fitOf( inner, style( inner ) ), at: style( inner ).objectPosition, filter: style( inner ).filter } : 'picture' === kind ? { fit: fitOf( e, c ), at: c.objectPosition, filter: c.filter } : {} ),
			...( 'icon' === kind ? { colour: inkColour( e ) } : {} ),
		} );
	}
	// A dot, line or mark drawn by ::before or ::after has no element to measure: its look and size are read, and its place is worked
	// out from its offsets where it is laid over its element, else taken as its element's leading edge and not compared (`roughly`).
	for ( const e of parts ) {
		if ( unshown( e ) ) {
			continue;
		}
		for ( const z of [ '::before', '::after' ] ) {
			const c = style( e, z );
			const w = px( c.width );
			const h = px( c.height );
			if ( 'none' === c.content || 'none' === c.display || +c.opacity < 0.02 || 'hidden' === c.visibility || shut( c ) || e.closest( 'svg' ) || ! ( w >= 1 && h >= 1 ) || /matrix\(0,|scale\(0/.test( c.transform ) || ( full && /^0( |$)/.test( c.scale ) ) ) {
				continue;
			}
			const image = 'none' === c.backgroundImage || /^0(px|%)?( |$)| 0(px|%)?$/.test( c.backgroundSize ) ? '' : c.backgroundImage.replace( /url\([^)]*\)/g, 'picture' );
			const border = borders( c ).join( ' / ' );
			const at = e.getBoundingClientRect();
			const laid = 'absolute' === c.position && 'static' !== style( e ).position;
			// A sheen or slide waits beside its element, moved there by a transform.
			const by = full && laid ? new DOMMatrix( c.transform ) : null;
			const [ tx, ty ] = by && 'none' !== c.translate ? c.translate.split( ' ' ).map( ( v, k ) => ( v.endsWith( '%' ) ? parseFloat( v ) * [ w, h ][ k ] / 100 : px( v ) ) ) : [];
			const [ dx, dy ] = by ? [ by.e + ( tx ?? 0 ), by.f + ( ty ?? 0 ) ] : [ 0, 0 ];
			const x = laid ? at.x + px( c.left ) + dx : 'left' === c.float || '::before' === z ? at.x + px( style( e ).paddingLeft ) : at.right - w - px( style( e ).paddingRight );
			const y = laid ? at.y + px( c.top ) + dy : at.y + ( at.height - h ) / 2;
			if ( ( full && laid && 'all' === cut( e, new DOMRect( x, y, w, h ), e ) ) || hiddenBy( e ) || ( clear( c.backgroundColor ) && ! image && '0 / 0 / 0 / 0' === border ) || ( ! image && '0 / 0 / 0 / 0' === border && c.backgroundColor === behind( e ) ) ) {
				continue;
			}
			const r = { x, y, width: w, height: h };
			items.push( { kind: image.includes( 'picture' ) ? 'picture' : 'box', name: '', region: region( e ), ...round( r ), ground: image ? 'under its picture' : clear( c.backgroundColor ) ? behind( e ) : c.backgroundColor, picture: image, border, corners: corners( c, r ), shadow: shadow( c.boxShadow ), opacity: ( +c.opacity ).toFixed( 2 ), roughly: true, ...( full ? { id: { ...named( e ), pseudo: z }, held: false } : {} ) } );
		}
	}
	// A sheen drawn see-through by its layer and one drawn in see-through colours are the same to an eye.
	items.filter( ( i ) => full && 'box' === i.kind && ! i.name && +i.opacity < 1 && 'under its picture' === i.ground && 'none' === i.shadow && '0 / 0 / 0 / 0' === i.border ).forEach( ( i ) => {
		i.picture = i.picture.replace( /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/g, ( all, r, g, b, a ) => `rgba(${ r }, ${ g }, ${ b }, ${ +( ( a ?? 1 ) * i.opacity ).toFixed( 3 ) })` );
		i.opacity = '1.00';
	} );
	// Boxes laid exactly on one another (a frame, its ground and its shadow on three elements) are one box to an eye.
	const bare = '0 / 0 / 0 / 0';
	for ( let i = 0; i < items.length; i++ ) {
		const a = items[ i ];
		for ( let j = i + 1; 'box' === a.kind && j < items.length && j < i + 12; j++ ) {
			const b = items[ j ];
			if ( 'box' === b.kind && [ 'x', 'y', 'w', 'h' ].every( ( p ) => Math.abs( a[ p ] - b[ p ] ) < 1.01 ) ) {
				Object.assign( a, { ground: b.ground, picture: b.picture || a.picture, border: b.border === bare ? a.border : b.border, shadow: 'none' === b.shadow ? a.shadow : b.shadow, corners: a.corners === '0 0 0 0' ? b.corners : a.corners } );
				items.splice( j--, 1 );
			}
		}
	}
	// How far each sideways-scrolling row reaches: the edge a card is cut at.
	const rows = [ ...parts ].filter( ( e ) => e.scrollWidth > e.clientWidth + 2 && /auto|scroll/.test( style( e ).overflowX ) && ! hiddenBy( e ) );
	rows.forEach( ( e ) => items.push( { kind: 'sliding row', name: saidIn( e ).replace( /\s+/g, ' ' ).trim().slice( 0, 60 ), region: region( e ), ...round( e.getBoundingClientRect() ), run: +e.scrollWidth.toFixed( 0 ), ...more( e, e.getBoundingClientRect() ) } ) );
	if ( full ) {
		window.__visitorSeen = seen;
		// A thing in reach by scrolling is read as shown where the panel lays it out: what is drawn over that spot now is not over it.
		items.forEach( ( i ) => {
			'away' === i.cut && Object.assign( i, { cut: '0 0 0 0', away: true, hidden: false } );
			'point' === i.cut && Object.assign( i, { cut: 'all', kept: true } );
		} );
	}
	// The part's own ground, edge and shadow: its own, or those of what covers the whole of it.
	const ownLook = () => {
		const r = top.getBoundingClientRect();
		let e = top;
		while ( e && ! fill( e ).colour && ! fill( e ).image ) {
			e = [ ...e.children ].find( ( k ) => {
				const q = k.getBoundingClientRect();
				return Math.abs( q.width - r.width ) < 3 && Math.abs( q.height - r.height ) < 3;
			} );
		}
		return e ? { id: named( e ), ...look( e, r ) } : { id: named( top ), ground: behind( top ) };
	};
	const whole = full ? { root: { ...round( top.getBoundingClientRect() ), look: ownLook() }, screen: [ innerWidth, innerHeight, Math.round( scrollY ) ] } : {};
	return { ...whole, items, height: document.documentElement.scrollHeight, sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth };
}
