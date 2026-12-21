// The seconds each step of a Fill run took (Spec 48 FR-48-120): the browser reads and the resolve logic between them, so a run's log says
// where its time went. `lap( name, fn )` runs `fn` (sync or async), adds its seconds to `name` and returns its result; `lines()` is the
// summary the run logs last: the steps in the order first run, the browser steps first named, and the rest as "resolve and write".
const sec = ( ms ) => ( ms / 1000 ).toFixed( 1 );

export function fillLaps( now = Date.now ) {
	const t0 = now();
	const spent = new Map();
	const lap = async ( name, fn ) => {
		const from = now();
		try {
			return await fn();
		} finally {
			spent.set( name, ( spent.get( name ) ?? 0 ) + ( now() - from ) );
		}
	};
	const lines = () => {
		const total = now() - t0;
		const measured = [ ...spent.values() ].reduce( ( a, b ) => a + b, 0 );
		return `step seconds: ${ [ ...spent ].map( ( [ k, v ] ) => `${ k } ${ sec( v ) }` ).join( ', ' ) }, resolve and write ${ sec( Math.max( 0, total - measured ) ) }, total ${ sec( total ) }`;
	};
	return { lap, lines };
}
