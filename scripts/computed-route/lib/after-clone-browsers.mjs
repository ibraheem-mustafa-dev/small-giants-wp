// The browsers a run opens its pages in, and what happens when one stops answering. A machine that runs out of memory can lose the process that draws
// a page without a word: whatever was asked of that page is then never answered, and the run would wait for it for ever.
//   browserSet    the browsers of a run: take( n ) the nth page's browser, gone( browser ) whether it was given up, close()
//   againIfLost   does a piece of work in a browser of the set, and does it once more in another when that browser was lost under it

const PAGES_EACH = 4;

// One browser for every PAGES_EACH pages: one that is lost takes few of them with it. Every `every` ms each page is asked a question any page answers at
// once; a browser with a page silent for `silent` ms, and one that crashed, is given up: what waits on it fails, and the next page gets a new browser.
export function browserSet( launch, { every = 15000, silent = 150000 } = {} ) {
	const slots = [];
	const lost = new WeakSet();
	const asked = new WeakMap();
	let closing = false;
	const giveUp = ( b ) => {
		if ( closing || lost.has( b ) ) {
			return;
		}
		lost.add( b );
		slots.forEach( ( s, i ) => s?.browser === b && delete slots[ i ] );
		b.close().catch( () => {} );
	};
	const open = async ( slot ) => {
		slot.browser = await launch();
		slot.browser.on( 'disconnected', () => giveUp( slot.browser ) );
		return slot.browser;
	};
	const take = ( n ) => {
		const i = Math.floor( n / PAGES_EACH );
		if ( ! slots[ i ] ) {
			const slot = slots[ i ] = {};
			slot.ready = open( slot ).catch( ( e ) => {
				slots[ i ] === slot && delete slots[ i ];
				throw e;
			} );
		}
		return slots[ i ].ready;
	};
	const look = () => slots.forEach( ( s ) => s?.browser?.contexts().flatMap( ( c ) => c.pages() ).forEach( ( p ) => {
		const since = asked.get( p );
		if ( ! since ) {
			asked.set( p, Date.now() );
			const answered = () => asked.delete( p );
			p.evaluate( () => 1 ).then( answered, answered );
		} else if ( Date.now() - since > silent ) {
			giveUp( s.browser );
		}
	} ) );
	const timer = setInterval( look, every );
	timer.unref();
	return {
		take,
		gone: ( b ) => lost.has( b ) || ! b.isConnected(),
		async close() {
			closing = true;
			clearInterval( timer );
			await Promise.all( slots.map( ( s ) => s?.ready.then( ( b ) => b.close(), () => {} ) ) );
		},
	};
}

// `turn()` says which page's browser to take, `work( browser )` does it. A second loss is told as it came.
export async function againIfLost( set, turn, work ) {
	const browser = await set.take( turn() );
	const got = await work( browser ).then( ( value ) => ( { value } ), ( error ) => ( { error } ) );
	if ( set.gone( browser ) ) {
		return work( await set.take( turn() ) );
	}
	if ( got.error ) {
		throw got.error;
	}
	return got.value;
}
