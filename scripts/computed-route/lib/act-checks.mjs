// What a comparison of styles at rest cannot see, read draft against clone by doing it (tools/act-check.mjs, run beside the group sweep):
//   stays  : a bar the draft keeps at the foot of its open drawer is still there with a section of the drawer open and everything scrolled to its end;
//   basket : the basket's first open shows its contents while the server is slow to answer, and pressing "Add" does on the clone what it does on the draft;
//   paint  : the ground and ink each header control paints inside its own shape (never the page at a round button's corners), at rest and under the pointer;
//   lines  : border and outline widths and styles as declared, read on a sharp screen (a 1.5px border is painted as 1px on a plain one).
// Every part asks what a visitor gets, never which style a block declares. The pure judges return rows { part, label, draft, live }; the in-page
// functions run in the page. Nothing here writes to a site: tools/act-check.mjs answers every request that is not a read in the browser.

// The longest the first open of the basket may take to show its contents while every request made after the page settled is held back.
export const OPEN_BUDGET_MS = 1000;
export const HELD_MS = 3000;
// How long the first open is watched: three answers in a row, so requests made one after another are told from one.
export const OPEN_LIMIT_MS = 3 * HELD_MS + 500;
// The control that puts the shown product in the basket ("Add your prescription" does not).
export const ADD_TO_BASKET = '^\\s*add\\b.*\\b(?:basket|bag|cart)\\b';

// The product page of each side, from the records: the fill walker's saved live address (on `base`, whatever port it was read on) and its draft
// state, the draft page served from `draftUrl`. { why } where the records name a product page that cannot be addressed; null where they name none.
export function productPages( manifest, walkerText, { base, draftUrl } ) {
	const product = Object.values( manifest ).find( ( s ) => 'single-product' === s.target?.template );
	if ( ! product ) {
		return null;
	}
	const text = product.walker ? walkerText( product.walker ) : null;
	const live = /\blive: \{ url: "([^"]+)"/.exec( text ?? '' )?.[ 1 ];
	if ( ! live ) {
		return { why: `no saved address for the product page (${ product.walker ?? 'no walker recorded' })` };
	}
	const state = /\bdraft: \{ url: [^"\n]*"[^"#\n]*(#[^"\n]*)?"/.exec( text )?.[ 1 ] ?? '';
	return { live: new URL( new URL( live ).pathname.replace( /^\//, '' ), base ).href, draft: draftUrl + encodeURIComponent( product.draftIndex ) + state };
}

// How near the foot of the screen a bar's lowest words stand (its own padding below them), and how far it may drift and still be where it was.
const FOOT_PX = 72;
const STILL_PX = 4;
// Two painted colours are one colour within this, per channel (antialiasing and a photograph's noise).
export const INK_TOL = 16;

export const nameKey = ( t ) => String( t ?? '' ).toLowerCase().replace( /[^a-z0-9]+/g, ' ' ).trim();

// In-page. The open panel: a shown dialog or fixed layer at least half the screen tall and 240px wide, the one with the most words (a backdrop beside its
// panel says nothing; a wrapper round both says what the panel says); null where none is open.
export function openLayerSrc() {
	const layers = [ ...document.querySelectorAll( 'body *' ) ].filter( ( e ) => {
		const s = getComputedStyle( e );
		if ( ! ( 'fixed' === s.position || e.matches( 'dialog[open], [role=dialog], [aria-modal=true]' ) ) || 'hidden' === s.visibility || Number( s.opacity ) <= 0.05 ) {
			return false;
		}
		const r = e.getBoundingClientRect();
		const w = Math.max( 0, Math.min( r.right, innerWidth ) - Math.max( r.left, 0 ) );
		const h = Math.max( 0, Math.min( r.bottom, innerHeight ) - Math.max( r.top, 0 ) );
		return w >= Math.min( 240, innerWidth ) && h >= 0.5 * innerHeight;
	} );
	return layers.reduce( ( best, e ) => ( ! best || e.innerText.length >= best.innerText.length ? e : best ), null );
}

// In-page. The words of the open panel that a visitor sees, each { key, text, top, bottom }: its own text, inside the screen and not covered.
export function panelWordsInPage( [ layerSrc ] ) {
	// eslint-disable-next-line no-new-func
	const layer = new Function( `return (${ layerSrc });` )()();
	if ( ! layer ) {
		return null;
	}
	const out = [];
	for ( const el of layer.querySelectorAll( '*' ) ) {
		const text = [ ...el.childNodes ].filter( ( n ) => 3 === n.nodeType ).map( ( n ) => n.textContent ).join( ' ' ).replace( /\s+/g, ' ' ).trim();
		if ( ! text || 'hidden' === getComputedStyle( el ).visibility ) {
			continue;
		}
		const r = el.getBoundingClientRect();
		if ( r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= innerHeight ) {
			continue;
		}
		const hit = document.elementFromPoint( Math.min( innerWidth - 1, Math.max( 0, r.left + r.width / 2 ) ), Math.min( innerHeight - 1, Math.max( 0, r.top + r.height / 2 ) ) );
		const seen = !! hit && ( el.contains( hit ) || hit.contains( el ) );
		seen && out.push( { key: text.toLowerCase().replace( /[^a-z0-9£]+/g, ' ' ).trim(), text: text.slice( 0, 60 ), top: Math.round( r.top ), bottom: Math.round( r.bottom ) } );
	}
	return { words: out, height: innerHeight };
}

// In-page. Scrolls everything in the open panel that scrolls, and the panel itself, to its end; returns how many boxes moved.
export function scrollPanelInPage( [ layerSrc ] ) {
	// eslint-disable-next-line no-new-func
	const layer = new Function( `return (${ layerSrc });` )()();
	let moved = 0;
	for ( const el of layer ? [ layer, ...layer.querySelectorAll( '*' ) ] : [] ) {
		if ( el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test( getComputedStyle( el ).overflowY ) ) {
			el.scrollTo( { top: el.scrollHeight, behavior: 'instant' } );
			moved++;
		}
	}
	return moved;
}

// In-page. Presses the next section control of the open panel that says it is collapsed and has not been tried, and marks it: true when one was pressed.
export function pressSectionInPage( [ layerSrc ] ) {
	// eslint-disable-next-line no-new-func
	const layer = new Function( `return (${ layerSrc });` )()();
	const next = layer && [ ...layer.querySelectorAll( '[aria-expanded=false]:not([data-act-tried]), details:not([open]) > summary:not([data-act-tried])' ) ]
		.find( ( e ) => e.getClientRects().length > 0 );
	next?.setAttribute( 'data-act-tried', '' );
	next?.click();
	return !! next;
}

// In-page. Whether a section control this pressed now says it is open.
export function sectionOpenedInPage() {
	return !! document.querySelector( '[data-act-tried][aria-expanded=true], details[open] > summary[data-act-tried]' );
}

// The words standing at the foot of the panel before the scroll.
const footOf = ( read ) => ( read?.words ?? [] ).filter( ( w ) => w.bottom >= read.height - FOOT_PX );

// Draft and clone: each { before, after } (panelWordsInPage). A word the draft holds at the foot, unmoved after scrolling, is the draft's foot bar.
export function judgeStays( draft, live ) {
	const at = ( read, key ) => ( read?.words ?? [] ).find( ( w ) => w.key === key );
	const held = footOf( draft.before ).filter( ( w ) => {
		const after = at( draft.after, w.key );
		return after && Math.abs( after.top - w.top ) <= STILL_PX;
	} );
	return held.flatMap( ( w ) => {
		const [ before, after ] = [ at( live.before, w.key ), at( live.after, w.key ) ];
		const atFoot = before && before.bottom >= live.before.height - FOOT_PX;
		if ( atFoot && after && Math.abs( after.top - before.top ) <= STILL_PX ) {
			return [];
		}
		const where = ! before ? 'not on the screen when the drawer opens' : ! atFoot ? `not at the foot when the drawer opens (bottom ${ before.bottom } of ${ live.before.height })` : ! after ? 'scrolled off the screen' : `moved from ${ before.top } to ${ after.top }`;
		return [ { part: 'stays', label: `drawer foot "${ w.text }" after scrolling`, draft: `stays at the foot (top ${ w.top })`, live: where } ];
	} );
}

// What a press did: 'the basket opens', 'a message', 'a new page' or 'nothing'. `seen` is changesInPage's result.
export function pressResult( seen ) {
	if ( seen?.navigated ) {
		return 'a new page';
	}
	if ( seen?.layer ) {
		return 'the basket opens';
	}
	return seen?.words?.length ? `a message ("${ seen.words.join( ' ' ).slice( 0, 60 ) }")` : 'nothing shows';
}

export function judgeBasket( { open = null, press = null } ) {
	const rows = [];
	if ( open && open.live > OPEN_BUDGET_MS && open.draft <= OPEN_BUDGET_MS ) {
		const after = open.live >= OPEN_LIMIT_MS ? `no contents within ${ OPEN_LIMIT_MS }ms` : open.live >= 2 * HELD_MS ? `contents only after ${ Math.floor( open.live / HELD_MS ) } answers in a row (${ open.live }ms)` : open.live >= HELD_MS ? `contents only once the server answers (${ open.live }ms)` : `contents in ${ open.live }ms`;
		rows.push( { part: 'basket', label: `first basket open with the server answering ${ HELD_MS / 1000 }s late`, draft: `contents in ${ open.draft }ms`, live: after } );
	}
	if ( press && press.draft.split( ' (' )[ 0 ] !== press.live.split( ' (' )[ 0 ] ) {
		rows.push( { part: 'basket', label: 'pressing "Add to basket" on a product', draft: press.draft, live: press.live } );
	}
	return rows;
}

// In-page, before and after a press. { mode: 'mark' } remembers what shows in layers over the page; { mode: 'fresh' } returns what shows now and did not:
// { layer: a panel at least half the screen tall opened, words: the new words of anything smaller }.
export function changesInPage( { mode } ) {
	const shown = ( e ) => {
		const r = e.getBoundingClientRect();
		if ( r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth ) {
			return false;
		}
		for ( let x = e; x; x = x.parentElement ) {
			const s = getComputedStyle( x );
			if ( 'none' === s.display || Number( s.opacity ) < 0.05 ) {
				return false;
			}
		}
		return 'hidden' !== getComputedStyle( e ).visibility;
	};
	const all = [ ...document.body.querySelectorAll( '*' ) ];
	const layered = ( e ) => {
		for ( let x = e; x && x !== document.body; x = x.parentElement ) {
			if ( 'fixed' === getComputedStyle( x ).position || x.matches( 'dialog, [role=dialog], [role=status], [role=alert]' ) ) {
				return x;
			}
		}
		return null;
	};
	const own = ( e ) => [ ...e.childNodes ].filter( ( n ) => 3 === n.nodeType ).map( ( n ) => n.textContent ).join( ' ' ).replace( /\s+/g, ' ' ).trim();
	const now = all.filter( ( e ) => layered( e ) && shown( e ) );
	if ( 'mark' === mode ) {
		window.__actSeen = new Map( now.map( ( e ) => [ e, own( e ) ] ) );
		return null;
	}
	const fresh = now.filter( ( e ) => ! window.__actSeen?.has( e ) || window.__actSeen.get( e ) !== own( e ) );
	const big = fresh.some( ( e ) => {
		const r = layered( e ).getBoundingClientRect();
		return Math.min( r.width, innerWidth ) >= Math.min( 240, innerWidth ) && Math.min( r.height, innerHeight ) >= 0.5 * innerHeight;
	} );
	return { layer: big, words: fresh.map( own ).filter( ( t ) => t.length > 1 ).slice( 0, 6 ) };
}

// In-page. Polls until a layer over the page shows the basket's contents (words, nothing marked busy, its pictures arrived); resolves with the
// milliseconds since it was called, or the limit.
export function untilContentsInPage( [ layerSrc, limit ] ) {
	// eslint-disable-next-line no-new-func
	const openLayer = new Function( `return (${ layerSrc });` )();
	const t0 = performance.now();
	return new Promise( ( done ) => {
		const tick = () => {
			const layer = openLayer();
			const ready = layer && ! layer.matches( '[aria-busy=true]' ) && ! layer.querySelector( '[aria-busy=true]' ) && ( layer.innerText.match( /[\p{L}\p{N}]+/gu ) ?? [] ).length >= 3 &&
				[ ...layer.querySelectorAll( 'img' ) ].every( ( i ) => ! i.getClientRects().length || ( i.complete && i.naturalWidth > 0 ) || 'lazy' === i.loading );
			const t = Math.round( performance.now() - t0 );
			if ( ready || t >= limit ) {
				done( ready ? t : limit );
				return;
			}
			requestAnimationFrame( tick );
		};
		tick();
	} );
}

// In-page. The header's shown controls: [ { i, name, box, radius, picture } ]. `radius` is the largest corner of the control or of anything drawn exactly
// where it is, so a round button's page corners are known however the round is drawn; `picture`: it holds a photograph or logo, whose colours are not the control's.
export function headerControlsInPage() {
	const header = [ ...document.querySelectorAll( 'header' ) ].filter( ( h ) => h.getBoundingClientRect().height > 20 && ! h.closest( 'main' ) )
		.find( ( h, i, l ) => ! l.some( ( o ) => o !== h && o.contains( h ) ) );
	if ( ! header ) {
		return [];
	}
	const norm = ( t ) => String( t ?? '' ).replace( /\s+/g, ' ' ).trim();
	const same = ( a, b ) => Math.abs( a.left - b.left ) <= 1.5 && Math.abs( a.top - b.top ) <= 1.5 && Math.abs( a.right - b.right ) <= 1.5 && Math.abs( a.bottom - b.bottom ) <= 1.5;
	return [ ...header.querySelectorAll( 'a, button, [role=button]' ) ].flatMap( ( el, i ) => {
		const r = el.getBoundingClientRect();
		const s = getComputedStyle( el );
		if ( r.width < 8 || r.height < 8 || 'hidden' === s.visibility || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth ) {
			return [];
		}
		const hit = document.elementFromPoint( r.left + r.width / 2, r.top + r.height / 2 );
		if ( ! hit || ! ( el.contains( hit ) || hit.contains( el ) ) ) {
			return [];
		}
		const corner = ( e ) => {
			const v = getComputedStyle( e ).borderTopLeftRadius;
			return v.includes( '%' ) ? ( parseFloat( v ) / 100 ) * Math.min( r.width, r.height ) : parseFloat( v ) || 0;
		};
		const there = [ el, ...el.querySelectorAll( '*' ) ].filter( ( e ) => same( e.getBoundingClientRect(), r ) );
		for ( let p = el.parentElement; p && same( p.getBoundingClientRect(), r ); p = p.parentElement ) {
			there.push( p );
		}
		el.setAttribute( 'data-act-c', String( i ) );
		return [ {
			i,
			name: norm( el.innerText ) || norm( el.getAttribute( 'aria-label' ) ) || norm( el.querySelector( 'img' )?.alt ),
			box: { x: r.left, y: r.top, width: r.width, height: r.height },
			radius: Math.min( Math.max( ...there.map( corner ) ), Math.min( r.width, r.height ) / 2 ),
			picture: !! el.querySelector( 'img' ),
		} ];
	} );
}

// Whether a pixel of a `w` by `h` box with corners of `radius` lies inside the shape, one pixel in from its edge.
export function insideShape( x, y, w, h, radius ) {
	const [ px, py ] = [ x + 0.5, y + 0.5 ];
	if ( px < 1 || py < 1 || px > w - 1 || py > h - 1 ) {
		return false;
	}
	const r = Math.max( 0, Math.min( radius, w / 2, h / 2 ) );
	const [ cx, cy ] = [ Math.min( Math.max( px, r ), w - r ), Math.min( Math.max( py, r ), h - r ) ];
	return Math.hypot( px - cx, py - cy ) <= Math.max( 0, r - 1 ) || ( cx === px && cy === py ) || ( ( cx === px || cy === py ) && Math.hypot( px - cx, py - cy ) <= r );
}

// The two colours a control mostly paints inside its shape, from its picture's RGBA pixels: its ground, and its ink (the colour farthest from the ground
// that more than 4 pixels hold; null where it paints one flat tone).
export function paintFromPixels( data, w, h, radius ) {
	const counts = new Map();
	for ( let y = 0; y < h; y++ ) {
		for ( let x = 0; x < w; x++ ) {
			if ( insideShape( x, y, w, h, radius ) ) {
				const q = ( y * w + x ) * 4;
				const key = `${ data[ q ] },${ data[ q + 1 ] },${ data[ q + 2 ] }`;
				counts.set( key, ( counts.get( key ) ?? 0 ) + 1 );
			}
		}
	}
	const list = [ ...counts ].sort( ( a, b ) => b[ 1 ] - a[ 1 ] );
	if ( ! list.length ) {
		return { ground: null, ink: null };
	}
	const rgb = ( k ) => k.split( ',' ).map( Number );
	const ground = rgb( list[ 0 ][ 0 ] );
	const off = ( k ) => rgb( k ).reduce( ( t, v, j ) => t + Math.abs( v - ground[ j ] ), 0 );
	const ink = list.filter( ( [ k, n ] ) => n > 4 && rgb( k ).some( ( v, j ) => Math.abs( v - ground[ j ] ) > 48 ) ).sort( ( a, b ) => off( b[ 0 ] ) - off( a[ 0 ] ) )[ 0 ];
	return { ground: list[ 0 ][ 0 ], ink: ink?.[ 0 ] ?? null };
}

// In-page: paintFromPixels of a screenshot (base64 PNG) of one control. `src`: insideShape and paintFromPixels as source.
export async function paintInPage( [ shot, radius, src ] ) {
	const img = new Image();
	img.src = `data:image/png;base64,${ shot }`;
	await img.decode();
	const g = new OffscreenCanvas( img.width, img.height ).getContext( '2d', { willReadFrequently: true } );
	g.drawImage( img, 0, 0 );
	// eslint-disable-next-line no-new-func
	const read = new Function( `${ src }; return paintFromPixels;` )();
	return read( g.getImageData( 0, 0, img.width, img.height ).data, img.width, img.height, radius );
}
export const PAINT_SRC = `${ insideShape.toString() }\n${ paintFromPixels.toString() }`;

const far = ( a, b ) => ( null === a ) !== ( null === b ) || ( null !== a && a.split( ',' ).some( ( v, i ) => Math.abs( v - b.split( ',' )[ i ] ) > INK_TOL ) );
const rgbText = ( v ) => ( null === v ? 'nothing (one flat tone)' : `rgb(${ v })` );

// Draft and clone controls of one width: [ { key, name, picture, rest: { ground, ink }, hover: {...} } ]. Paired by `key`; a control only one side
// draws is the word and box compare's to report.
export function judgePaint( draft, live ) {
	const rows = [];
	for ( const d of draft ) {
		const l = live.find( ( x ) => x.key === d.key );
		if ( ! l || d.picture || l.picture ) {
			continue;
		}
		for ( const state of [ 'rest', 'hover' ] ) {
			for ( const what of [ 'ground', 'ink' ] ) {
				far( d[ state ][ what ], l[ state ][ what ] ) && rows.push( { part: 'paint', label: `"${ d.name || d.key }" painted ${ what } ${ 'rest' === state ? 'at rest' : 'under the pointer' }`, draft: rgbText( d[ state ][ what ] ), live: rgbText( l[ state ][ what ] ) } );
			}
		}
	}
	return rows;
}

// The rows of one width's visible compare (lib/sweep-visible.mjs::compareVisible, strictLines) that are about a line's declared width or style.
export function lineRows( compared ) {
	return ( compared?.rows ?? [] ).filter( ( r ) => [ 'line', 'outline' ].includes( r.type ) && [ 'thickness', 'line style' ].includes( r.prop ) && ! r.technical )
		.map( ( r ) => ( { part: 'lines', label: `${ r.type } "${ String( r.label ).slice( 0, 60 ) }" ${ 'thickness' === r.prop ? 'declared width' : 'style' }`, draft: 'thickness' === r.prop ? `${ r.draft }px` : r.draft, live: 'thickness' === r.prop ? `${ r.live }px` : r.live } ) );
}

// One row per part, label and difference, with the widths it shows at.
export function byWidth( rows ) {
	const by = new Map();
	for ( const r of rows ) {
		const key = JSON.stringify( [ r.part, r.label, r.draft.replace( /\d+/g, '#' ), r.live.replace( /\d+/g, '#' ) ] );
		const had = by.get( key ) ?? by.set( key, { surface: 'header', state: r.part, label: r.label, prop: r.part, draft: r.draft, live: r.live, widths: [] } ).get( key );
		! had.widths.includes( r.width ) && had.widths.push( r.width );
	}
	return [ ...by.values() ];
}

// In-page: the centre of the first shown, enabled control whose label or words match `source` (a regex) and that a press there would reach once brought
// into view (one a rail holds off the screen, or one under a layer, is passed over); null where there is none.
export function controlByNameInPage( [ source ] ) {
	const re = new RegExp( source, 'i' );
	const shown = ( e ) => e.getClientRects().length > 0 && 'hidden' !== getComputedStyle( e ).visibility && ! e.disabled && 'true' !== e.getAttribute( 'aria-disabled' );
	const named = [ ...document.querySelectorAll( 'a, button, [role=button], summary, input[type=submit]' ) ]
		.filter( ( e ) => shown( e ) && re.test( String( e.getAttribute( 'aria-label' ) || e.innerText || e.value || '' ).replace( /\s+/g, ' ' ).trim() ) );
	for ( const el of named ) {
		el.scrollIntoView( { block: 'center', inline: 'nearest', behavior: 'instant' } );
		const r = el.getBoundingClientRect();
		const at = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
		const hit = document.elementFromPoint( at.x, at.y );
		if ( hit && ( el.contains( hit ) || hit.contains( el ) ) ) {
			return at;
		}
	}
	return null;
}
