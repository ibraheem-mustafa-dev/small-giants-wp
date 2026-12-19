// Boxes whose contents do not sit right in them: words or a drawing off the middle of a button, pill, count or field, words that touch the side of
// their box, and words that run out of it. Read from the rendered page alone, so a thing the draft never drew (a widget a plugin swaps in) is
// looked at like everything else; what the draft page draws that way too is its look and is left out (`notInDraft`).
//
// A box here is an element that draws its own edge (a ground or a line on both sides) no taller than `tallest`, holding one line of words or
// one small drawing: a card, a band and a paragraph are not.
export const LIMITS = { tallest: 90, offMiddle: 2, offShare: 0.05, side: 4, out: 2 };

// Runs in the page (serialised). Returns [ { fault, what, text, box, by } ] at the page's width.
export function boxFaultsInPage( { limits, root = null } ) {
	const out = [];
	const round = ( n ) => Math.round( n * 10 ) / 10;
	const clear = ( c ) => /^(transparent|rgba\(.*, 0\))$/.test( c );
	const shown = ( el ) => {
		const r = el.getBoundingClientRect();
		const s = getComputedStyle( el );
		return r.width > 1 && r.height > 1 && 'visible' === s.visibility && 0 < Number( s.opacity ) && ! /inset\((50|100)%\)|rect\((0px|1px)/.test( `${ s.clipPath } ${ s.clip }` );
	};
	const groundOf = ( el ) => {
		for ( let n = el; n; n = n.parentElement ) {
			const c = getComputedStyle( n ).backgroundColor;
			if ( ! clear( c ) ) {
				return c;
			}
		}
		return 'rgb(255, 255, 255)';
	};
	const line = ( s, side ) => ( /none|hidden/.test( s[ `border${ side }Style` ] ) || clear( s[ `border${ side }Color` ] ) ? 0 : parseFloat( s[ `border${ side }Width` ] ) || 0 );
	const name = ( el ) => `${ el.tagName.toLowerCase() }${ [ ...el.classList ].slice( 0, 3 ).map( ( c ) => `.${ c }` ).join( '' ) }`;
	for ( const el of ( root ? document.querySelector( root ) : document.body )?.querySelectorAll( '*' ) ?? [] ) {
		const r = el.getBoundingClientRect();
		// A box wholly off the page's top or left is hidden there on purpose (a form's anti-spam field).
		if ( r.right <= 0 || r.bottom + scrollY <= 0 || r.height > limits.tallest || r.height < 8 || r.width < 8 || el.closest( 'svg, [aria-hidden="true"][class*="screen"], .screen-reader-text' ) || ! shown( el ) ) {
			continue;
		}
		const s = getComputedStyle( el );
		const edged = ( line( s, 'Left' ) > 0 && line( s, 'Right' ) > 0 ) || ( ! clear( s.backgroundColor ) && s.backgroundColor !== groundOf( el.parentElement ) );
		if ( ! edged || r.width >= innerWidth - 2 || /inline$/.test( s.display ) ) {
			continue;
		}
		const inner = { top: r.top + line( s, 'Top' ), bottom: r.bottom - line( s, 'Bottom' ), left: r.left + line( s, 'Left' ), right: r.right - line( s, 'Right' ) };
		const control = /^(INPUT|SELECT|TEXTAREA)$/.test( el.tagName );
		if ( control ) {
			if ( 'TEXTAREA' !== el.tagName && ! /^(checkbox|radio|range|color|hidden|file|image)$/.test( el.type ) && ( parseFloat( s.paddingLeft ) < limits.side ) ) {
				out.push( { fault: 'side', what: name( el ), text: el.name || el.placeholder || '', by: round( parseFloat( s.paddingLeft ) ), box: [ round( r.x ), round( r.y ), round( r.width ), round( r.height ) ] } );
			}
			continue;
		}
		// What the box holds: its lines of words and its small drawings, each as the rectangle it takes.
		const words = [];
		// A count hung on the corner of its box is placed there, not laid out in it.
		const badge = ( n ) => {
			for ( ; n && n !== el; n = n.parentElement ) {
				if ( 'absolute' === getComputedStyle( n ).position ) {
					return true;
				}
			}
			return false;
		};
		const walk = document.createTreeWalker( el, NodeFilter.SHOW_TEXT );
		for ( let n = walk.nextNode(); n; n = walk.nextNode() ) {
			if ( ! n.textContent.trim() || ! shown( n.parentElement ) || n.parentElement.closest( '.screen-reader-text, script, style' ) || badge( n.parentElement ) ) {
				continue;
			}
			const range = document.createRange();
			range.selectNodeContents( n );
			words.push( ...[ ...range.getClientRects() ].filter( ( q ) => q.width > 1 && q.height > 1 ) );
		}
		const drawn = [ ...el.querySelectorAll( 'svg, img, b, i' ) ].filter( ( d ) => ! d.textContent.trim() && shown( d ) && d.getBoundingClientRect().height <= 32 && ! d.parentElement.closest( 'svg' ) ).map( ( d ) => d.getBoundingClientRect() );
		if ( ! words.length && ! drawn.length ) {
			continue;
		}
		const tall = Math.max( 0, ...words.map( ( q ) => q.height ) );
		const span = words.length ? { top: Math.min( ...words.map( ( q ) => q.top ) ), bottom: Math.max( ...words.map( ( q ) => q.bottom ) ), left: Math.min( ...words.map( ( q ) => q.left ) ), right: Math.max( ...words.map( ( q ) => q.right ) ) } : null;
		// More than one line of words, or another edged box inside, is a card: it is read by its parts.
		if ( ( span && span.bottom - span.top > tall * 1.6 ) || [ ...el.querySelectorAll( '*' ) ].some( ( k ) => k.getBoundingClientRect().height >= r.height * 0.6 && k.getBoundingClientRect().width < r.width * 0.9 && line( getComputedStyle( k ), 'Left' ) > 0 && line( getComputedStyle( k ), 'Right' ) > 0 && shown( k ) ) ) {
			continue;
		}
		const text = ( el.innerText || '' ).replace( /\s+/g, ' ' ).trim().slice( 0, 40 );
		const put = ( fault, by, what = name( el ) ) => out.push( { fault, what, text, by: round( by ), box: [ round( r.x ), round( r.y ), round( r.width ), round( r.height ) ] } );
		const middle = ( inner.top + inner.bottom ) / 2;
		const allowed = Math.max( limits.offMiddle, ( inner.bottom - inner.top ) * limits.offShare );
		const off = ( q ) => ( q.top + q.bottom ) / 2 - middle;
		span && Math.abs( off( span ) ) > allowed && put( 'middle', off( span ) );
		drawn.forEach( ( q ) => Math.abs( off( q ) ) > allowed && put( 'drawing', off( q ) ) );
		if ( span ) {
			const [ before, after ] = [ span.left - inner.left, inner.right - span.right ];
			if ( before < -limits.out || after < -limits.out || span.top < inner.top - limits.out - 2 || span.bottom > inner.bottom + limits.out + 2 ) {
				'hidden' !== s.overflowX && put( 'out', Math.min( before, after, span.top - inner.top, inner.bottom - span.bottom ) );
			} else if ( Math.min( before, after ) < limits.side && r.width > 40 ) {
				put( 'side', Math.min( before, after ) );
			}
			if ( r.width <= 40 && ! drawn.length && Math.abs( before - after ) > 2 * limits.offMiddle ) {
				put( 'across', ( before - after ) / 2 );
			}
		}
	}
	return out;
}

// One row per fault and kind of box, with how many copies show it: a list of equal pills is one fault.
export function grouped( faults ) {
	const by = new Map();
	faults.forEach( ( f ) => {
		const key = `${ f.fault } ${ f.what }`;
		by.set( key, { ...( by.get( key ) ?? f ), copies: ( by.get( key )?.copies ?? 0 ) + 1 } );
	} );
	return [ ...by.values() ];
}

// The faults the draft does not draw itself: one of the same kind, off by about as much, on the same words (on a box of the same size where either
// has none, such as an icon button) is the draft's own look.
export const notInDraft = ( faults, draft ) => {
	const size = ( a, b ) => [ 2, 3 ].every( ( i ) => Math.abs( ( a.box?.[ i ] ?? 0 ) - ( b.box?.[ i ] ?? 0 ) ) <= 4 );
	const same = ( a, b ) => ( a.text && b.text ? a.text.toLowerCase() === b.text.toLowerCase() : !! a.box && !! b.box && size( a, b ) );
	return faults.filter( ( f ) => ! draft.some( ( d ) => d.fault === f.fault && same( d, f ) && Math.abs( d.by - f.by ) <= 2 ) );
};

const SAYS = { middle: 'words off the middle', drawing: 'drawing off the middle', across: 'words to one side', side: 'words close to the side', out: 'contents past the edge' };

// The walker's rows for one state and width: one `align` row per fault and kind of box on the live page that the draft does not draw itself. `by` is
// how far off the middle, how much room is left at the side, or how far past the edge, in px.
export const boxFaultRows = ( draft, live ) => grouped( notInDraft( live ?? [], draft ?? [] ) ).map( ( f ) => ( {
	kind: 'align', key: `${ SAYS[ f.fault ] }: ${ f.what }`, draft: 'side' === f.fault ? `${ LIMITS.side }px or more` : '0px', live: `${ f.by }px`, words: f.text, copies: f.copies, box: { x: f.box[ 0 ], y: f.box[ 1 ], w: f.box[ 2 ], h: f.box[ 3 ] },
} ) );
