// The cards a record page's list leaves out. A list of the other records on a product page ("You might also like") never holds the
// record the page shows, so a look or a word only that record's card has (a "from" price, the button of a product chosen before
// buying) is in no read of the page. The page is read again at the record of one of its own cards: that record's list holds the one
// left out, and each card not read before joins the first read. A list that holds every record gains no card.
//
// The draft reaches a record by the address parameter a handoff record names (`?id=<draftId>`), else by the state key its id
// lookup compares with (catalogue.json `source.stateKey`); a draft that names neither is read once.

const words = ( text ) => String( text ?? '' ).replace( /\s+/g, ' ' ).trim().toLowerCase();
const within = ( outer, inner ) => String( inner.key ).startsWith( `${ outer.key }>` );
const titleOf = ( reads, width, card, title ) => words( ( reads?.[ title ]?.[ width ] ?? [] ).find( ( t ) => within( card, t ) )?.text );
const cardsOf = ( reads, card ) => Object.entries( reads?.[ card ] ?? {} ).sort( ( [ a ], [ b ] ) => b - a );

function paramOf( records, productPage, ids ) {
	for ( const r of records || [] ) {
		const [ file, query ] = String( r.route || '' ).split( '?' );
		const hit = file === productPage && query ? [ ...new URLSearchParams( query ) ].find( ( [ , value ] ) => ids.includes( value ) ) : null;
		if ( hit ) {
			return hit[ 0 ];
		}
	}
	return null;
}

// How to open the page at the record of its first card: { query } or { init } (a script run on the draft's live logic `L`), or
// null where the page is not the catalogue's product page, no card names a product, or nothing says how a record is reached.
export function secondRecord( { catalogue, records, file, reads, card = 'wrapper', title = 'title' } ) {
	const { productPage, stateKey = null } = catalogue?.source ?? {};
	const products = ( catalogue?.products || [] ).filter( ( p ) => p.draftId );
	if ( ! productPage || file !== productPage ) {
		return null;
	}
	const named = new Map( products.map( ( p ) => [ words( p.name ), String( p.draftId ) ] ) );
	const id = cardsOf( reads, card ).flatMap( ( [ width, cards ] ) => cards.map( ( c ) => named.get( titleOf( reads, width, c, title ) ) ) ).find( Boolean );
	if ( undefined === id ) {
		return null;
	}
	const param = paramOf( records, productPage, products.map( ( p ) => String( p.draftId ) ) );
	if ( param ) {
		return { query: `?${ new URLSearchParams( { [ param ]: id } ) }` };
	}
	const key = JSON.stringify( stateKey );
	return stateKey ? { init: `L.setState( { [ ${ key } ]: 'number' === typeof L.state[ ${ key } ] ? Number( ${ JSON.stringify( id ) } ) : ${ JSON.stringify( id ) } } );` } : null;
}

// `reads` ({ part: { width: [ instance ] } }) with each card of `again` whose title no card of `reads` has, and every part inside
// it, added at the same width. An added instance's key is marked, so it is never taken as inside a card of the first read.
export function joinRecordCards( reads, again, { card = 'wrapper', title = 'title' } = {} ) {
	const out = { ...reads };
	for ( const [ width, cards ] of cardsOf( again, card ) ) {
		const had = new Set( ( reads[ card ]?.[ width ] ?? [] ).map( ( c ) => titleOf( reads, width, c, title ) ) );
		const fresh = cards.filter( ( c ) => {
			const name = titleOf( again, width, c, title );
			return name && ! had.has( name );
		} );
		for ( const [ part, byWidth ] of Object.entries( again ) ) {
			const taken = ( byWidth[ width ] ?? [] ).filter( ( i ) => fresh.some( ( c ) => i.key === c.key || within( c, i ) ) );
			if ( taken.length ) {
				out[ part ] = { ...out[ part ], [ width ]: [ ...( out[ part ]?.[ width ] ?? [] ), ...taken.map( ( i ) => ( { ...i, key: `again:${ i.key }` } ) ) ] };
			}
		}
	}
	return out;
}
