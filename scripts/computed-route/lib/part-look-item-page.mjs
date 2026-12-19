// What an item's own page (an order) draws only for some items, for the signed-in read (lib/part-look-signed-in.mjs). The draft's sample
// items seldom hold such an extra (an order placed as a gift, with its note), so its card stands in the template and never on the page read.

// In-page, on the open item page: puts the page's note card where its template holds it, and answers which controls the page draws for every
// item. The note card is one element in a branch of its own, holding one line of the draft's own words that
// name a note or message and at least one line the item fills in, and no control, field, list or component. A line the item fills in is
// given sample words, so its look is read as drawn words. A card the item shown now draws itself is left as it is. Nothing is put on the page
// where the template has no such card, more than one, or one whose look itself is filled in by the item. Returns { note: the card's
// { tpl, host } stamp or null, always: [ the stamps of the page's controls
// that stand in no branch inside the item page ] }.
export function itemPageInPage( { sample = 'Sample words for a note' } = {} ) {
	const none = { note: null, always: [] };
	const main = document.querySelector( 'main' ) || document.body;
	if ( 'function' !== typeof window.__dcAnnotatedTemplate ) {
		return none;
	}
	const shown = ( el ) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;
	const heading = [ ...main.querySelectorAll( 'h1, h2, h3' ) ].filter( ( h ) => shown( h ) && h.hasAttribute( 'data-dc-tpl' ) ).at( -1 );
	const host = heading?.closest( '[data-sc-name]' )?.getAttribute( 'data-sc-name' );
	const comp = ! host || 'Root' === host ? ( 'function' === typeof window.__dcRootName ? window.__dcRootName() : null ) : host;
	if ( ! heading || ! comp ) {
		return none;
	}
	const doc = document.createElement( 'template' );
	doc.innerHTML = window.__dcAnnotatedTemplate( comp ) || '';
	const stamp = ( t ) => t.getAttribute( 'data-dc-tpl' );
	const drawn = ( t ) => ( stamp( t ) ? [ ...main.querySelectorAll( `[data-dc-tpl="${ CSS.escape( stamp( t ) ) }"]` ) ].find( shown ) : null ) ?? null;
	const page = doc.content.querySelector( `[data-dc-tpl="${ CSS.escape( stamp( heading ) ) }"]` )?.closest( 'sc-if' );
	if ( ! page ) {
		return none;
	}
	const always = [ ...page.querySelectorAll( 'button, a' ) ].filter( ( c ) => stamp( c ) && page === c.parentElement.closest( 'sc-if, sc-for' ) ).map( stamp );
	const lines = ( card ) => [ ...card.querySelectorAll( '*' ) ].filter( ( e ) => ! e.children.length && e.textContent.trim() ).map( ( e ) => e.textContent.trim() );
	const cards = [ ...page.querySelectorAll( 'sc-if' ) ].filter( ( b ) => 1 === b.children.length && page === b.parentElement.closest( 'sc-if, sc-for' ) ).map( ( b ) => b.children[ 0 ] ).filter( ( card ) => {
		const own = lines( card ).filter( ( l ) => ! l.includes( '{{' ) );
		return stamp( card ) && ! card.querySelector( 'sc-if, sc-for, dc-import, button, a, input, select, textarea, form' ) && 1 === own.length && /\b(note|message)\b/i.test( own[ 0 ] ) && lines( card ).length > 1
			&& ! [ card, ...card.querySelectorAll( '*' ) ].some( ( e ) => ( e.getAttribute( 'style' ) || '' ).includes( '{{' ) );
	} );
	if ( 1 !== cards.length ) {
		return { note: null, always };
	}
	const note = { tpl: stamp( cards[ 0 ] ), host: host ?? null };
	if ( drawn( cards[ 0 ] ) ) {
		return { note, always };
	}
	const branch = cards[ 0 ].parentElement;
	const parent = drawn( branch.parentElement );
	if ( ! parent ) {
		return { note: null, always };
	}
	let before = branch.previousElementSibling;
	while ( before && ! ( drawn( before ) && parent === drawn( before ).parentElement ) ) {
		before = before.previousElementSibling;
	}
	const card = document.importNode( cards[ 0 ], true );
	[ ...card.querySelectorAll( '*' ) ].filter( ( e ) => ! e.children.length && e.textContent.includes( '{{' ) ).forEach( ( e ) => ( e.textContent = sample ) );
	before ? drawn( before ).after( card ) : parent.prepend( card );
	return { note, always };
}

// Marks each located control the item page draws for every item (`always`, the stamps itemPageInPage answered).
export function markAlways( found, always = [] ) {
	Object.values( found || {} ).flat().filter( ( i ) => null !== ( i?.tpl ?? null ) && always.includes( String( i.tpl ) ) ).forEach( ( i ) => ( i.always = true ) );
	return found;
}
