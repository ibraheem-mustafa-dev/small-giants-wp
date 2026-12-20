// Waits until every picture the page has started to fetch has arrived or failed, so a read of its natural size is the file's own.
// A picture from another server can land after the page's own files and animations have settled, and until then `naturalWidth` is 0
// and Fill has no size to save with it. Pictures inside an open shadow root count. A lazy picture the browser has not started (below
// the fold, or drawn by nothing) is left out: it would never arrive. `cap` bounds the wait in ms; returns how many were still missing.
export async function picturesReady( page, { cap = 10000 } = {} ) {
	return page.evaluate( async ( ms ) => {
		const roots = [ document ];
		for ( let i = 0; i < roots.length; i++ ) {
			roots.push( ...[ ...roots[ i ].querySelectorAll( '*' ) ].map( ( e ) => e.shadowRoot ).filter( Boolean ) );
		}
		const started = ( img ) => {
			if ( 'lazy' !== img.loading ) {
				return true;
			}
			const r = img.getBoundingClientRect();
			return img.getClientRects().length > 0 && r.top < innerHeight && r.bottom > 0;
		};
		const waiting = roots.flatMap( ( r ) => [ ...r.querySelectorAll( 'img' ) ] ).filter( ( img ) => ! img.complete && started( img ) );
		const arrived = waiting.map( ( img ) => new Promise( ( done ) => {
			img.addEventListener( 'load', done, { once: true } );
			img.addEventListener( 'error', done, { once: true } );
		} ) );
		await Promise.race( [ Promise.all( arrived ), new Promise( ( done ) => setTimeout( done, ms ) ) ] );
		return waiting.filter( ( img ) => ! img.complete ).length;
	}, cap );
}
