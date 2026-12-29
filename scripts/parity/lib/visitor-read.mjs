// What a visitor sees on a page, read in the page itself: every drawn word, control, picture, icon and painted box, with its
// place, its look, the box it sits on and how much of it is cut off by a scrolling or clipping parent.
// Runs inside the browser (page.evaluate), so it uses nothing from outside the function.
export function readVisitor() {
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
			if ( 'none' === c.display || +c.opacity < 0.02 || ( c.clipPath && /inset\((50%|100%)/.test( c.clipPath ) ) ) {
				return true;
			}
		}
		return 'hidden' === style( e ).visibility;
	};
	const shadow = ( v ) => v.split( /,(?![^(]*\))/ ).map( ( z ) => z.trim() ).filter( ( z ) => 'none' !== z && ! /(\) |^)0px 0px 0px 0px/.test( z ) ).join( ', ' ) || 'none';
	const over = ( e ) => [ '::after', '::before' ].map( ( z ) => style( e, z ) ).find( ( k ) => 'none' !== k.content && 'absolute' === k.position && ! clear( k.backgroundColor ) && +k.opacity > 0.02 && px( k.width ) > e.clientWidth - 4 && px( k.height ) > e.clientHeight - 4 );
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
			return fill( k ).colour && +style( k ).opacity > 0.9 && q.left <= r.left + 1 && q.top <= r.top + 1 && q.right >= r.right - 1 && q.bottom >= r.bottom - 1;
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
		return R - l < 1 || b - t < 1 ? 'all' : [ l - r.left, t - r.top, r.right - R, r.bottom - b ].map( ( v ) => +Math.max( 0, v ).toFixed( 1 ) ).join( ' ' );
	};
	const region = ( e ) => ( e.closest( 'header' ) && ! e.closest( 'main' ) ? 'header' : e.closest( 'footer' ) && ! e.closest( 'main' ) ? 'footer' : e.closest( 'dialog,[role=dialog]' ) ? 'dialog' : 'page' );
	const round = ( r ) => ( { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height } );
	const items = [];
	const words = document.createTreeWalker( document.body, NodeFilter.SHOW_TEXT );
	for ( let n = words.nextNode(); n; n = words.nextNode() ) {
		const said = n.textContent.replace( /[‘’]/g, "'" ).replace( /\s+/g, ' ' ).trim();
		const e = n.parentElement;
		if ( ! said || /^[·/|]$/.test( said ) || TEXT_SKIP.test( e.tagName ) || e.closest( 'svg' ) ) {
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
			caps: c.textTransform, line, opacity: opacity.toFixed( 2 ), cut: cut( e, r, e ), ground: behind( e ),
			...( q && q.height < 900 ? { inX: r.x - q.x, inY: r.y - q.y, around: [ q.width, q.height ] } : {} ),
		} );
	}
	const FIELD = 'input:not([type=hidden]),select,textarea';
	const PICTURE = 'img,video,iframe,canvas';
	const DRAWN = 'svg';
	for ( const e of document.body.querySelectorAll( '*' ) ) {
		if ( ( e.closest( 'svg' ) && 'svg' !== e.tagName.toLowerCase() ) || TEXT_SKIP.test( e.tagName ) ) {
			continue;
		}
		const kind = e.matches( DRAWN ) ? 'icon' : e.matches( PICTURE ) || /url\(/.test( style( e ).backgroundImage ) ? 'picture' : e.matches( FIELD ) ? 'field' : paints( e ) ? 'box' : null;
		if ( ! kind ) {
			continue;
		}
		const r = e.getBoundingClientRect();
		if ( r.width < 1.5 || r.height < 0.5 || r.width * r.height < 3 || hiddenBy( e ) ) {
			continue;
		}
		const c = style( e );
		// A frame on the picture itself and a frame on a box around it are the same frame: the picture is what lies inside it.
		if ( 'picture' === kind && ( borders( c ).some( ( b ) => '0' !== b ) || 'none' !== shadow( c.boxShadow ) ) ) {
			items.push( { kind: 'box', name: '', region: region( e ), ...round( r ), cut: cut( e, r ), ...look( e, r ), picture: '', opacity: ( +c.opacity ).toFixed( 2 ) } );
			const [ t, R, b, l ] = [ 'Top', 'Right', 'Bottom', 'Left' ].map( ( s ) => px( c[ `border${ s }Width` ] ) );
			items.push( { kind, name: e.getAttribute( 'alt' ) ?? '', region: region( e ), x: r.x + scrollX + l, y: r.y + scrollY + t, w: r.width - l - R, h: r.height - t - b, fit: c.objectFit, at: c.objectPosition, filter: c.filter } );
			continue;
		}
		const typed = 'field' === kind;
		const drawn = look( e, r );
		// A box that paints the colour already behind it, with no edge, shadow or picture, is not there to an eye.
		if ( 'box' === kind && drawn.ground === behind( e.parentElement ) && ! drawn.picture && 'none' === drawn.shadow && '0 / 0 / 0 / 0' === drawn.border ) {
			continue;
		}
		const hint = typed && e.placeholder ? style( e, '::placeholder' ) : null;
		items.push( {
			kind, region: region( e ), ...round( r ), cut: cut( e, r ), ...drawn, opacity: ( +c.opacity ).toFixed( 2 ),
			name: ( typed ? e.placeholder || e.getAttribute( 'aria-label' ) || e.name || e.type : e.getAttribute( 'alt' ) || e.textContent.replace( /\s+/g, ' ' ).trim() ).slice( 0, 60 ),
			...( typed ? { size: c.fontSize, weight: c.fontWeight, colour: c.color, pads: [ c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft ].map( ( v ) => +px( v ).toFixed( 1 ) ).join( ' ' ), hint: hint ? `${ hint.color } ${ hint.opacity }` : '', value: 'SELECT' === e.tagName ? e.selectedOptions[ 0 ]?.textContent.trim() ?? '' : '' } : {} ),
			...( 'picture' === kind ? { fit: c.objectFit, at: c.objectPosition, filter: c.filter } : {} ),
			...( 'icon' === kind ? { colour: inkColour( e ) } : {} ),
		} );
	}
	// A dot, line or mark drawn by ::before or ::after has no element to measure: its look and size are read, and its place is worked
	// out from its offsets where it is laid over its element, else taken as its element's leading edge and not compared (`roughly`).
	for ( const e of document.body.querySelectorAll( '*' ) ) {
		for ( const z of [ '::before', '::after' ] ) {
			const c = style( e, z );
			const w = px( c.width );
			const h = px( c.height );
			if ( 'none' === c.content || 'none' === c.display || +c.opacity < 0.02 || 'hidden' === c.visibility || e.closest( 'svg' ) || ! ( w >= 1 && h >= 1 ) || /matrix\(0,|scale\(0/.test( c.transform ) ) {
				continue;
			}
			const image = 'none' === c.backgroundImage || /^0(px|%)?( |$)| 0(px|%)?$/.test( c.backgroundSize ) ? '' : c.backgroundImage.replace( /url\([^)]*\)/g, 'picture' );
			const border = borders( c ).join( ' / ' );
			const at = e.getBoundingClientRect();
			const laid = 'absolute' === c.position && 'static' !== style( e ).position;
			const x = laid ? at.x + px( c.left ) : 'left' === c.float || '::before' === z ? at.x + px( style( e ).paddingLeft ) : at.right - w - px( style( e ).paddingRight );
			const y = laid ? at.y + px( c.top ) : at.y + ( at.height - h ) / 2;
			if ( hiddenBy( e ) || ( clear( c.backgroundColor ) && ! image && '0 / 0 / 0 / 0' === border ) || ( ! image && '0 / 0 / 0 / 0' === border && c.backgroundColor === behind( e ) ) ) {
				continue;
			}
			const r = { x, y, width: w, height: h };
			items.push( { kind: image.includes( 'picture' ) ? 'picture' : 'box', name: '', region: region( e ), ...round( r ), ground: image ? 'under its picture' : clear( c.backgroundColor ) ? behind( e ) : c.backgroundColor, picture: image, border, corners: corners( c, r ), shadow: shadow( c.boxShadow ), opacity: ( +c.opacity ).toFixed( 2 ), roughly: true } );
		}
	}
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
	const rows = [ ...document.body.querySelectorAll( '*' ) ].filter( ( e ) => e.scrollWidth > e.clientWidth + 2 && /auto|scroll/.test( style( e ).overflowX ) && ! hiddenBy( e ) );
	rows.forEach( ( e ) => items.push( { kind: 'sliding row', name: e.textContent.replace( /\s+/g, ' ' ).trim().slice( 0, 60 ), region: region( e ), ...round( e.getBoundingClientRect() ), run: +e.scrollWidth.toFixed( 0 ) } ) );
	return { items, height: document.documentElement.scrollHeight, sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth };
}
