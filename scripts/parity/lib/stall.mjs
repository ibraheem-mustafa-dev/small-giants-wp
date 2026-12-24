// Playwright gives page.evaluate, a mouse or key press and a DevTools call no time limit, so a page that stops answering (a
// renderer starved of memory) would hold the walk for ever and say nothing. Each such call gets a limit here; one that
// passes it, or a page that crashes, ends the walk at once with the step named, and no report is written.

// The longest one call may take (SGS_WALK_STALL_MS): far above the slowest real one (a full-page reveal sweep on a busy machine).
export const STALL_MS = 360000;

const stop = ( why ) => {
	console.error( `walk stopped: ${ why }. Nothing from this walk is reported.` );
	process.exit( 3 );
};

// `call()` with the limit; `what` names it in the message.
export function within( call, what, { ms = Number( process.env.SGS_WALK_STALL_MS || STALL_MS ), fail = stop } = {} ) {
	const timer = setTimeout( () => fail( `${ what } gave no answer in ${ Math.round( ms / 1000 ) } s` ), ms );
	return Promise.resolve( call() ).finally( () => clearTimeout( timer ) );
}

const named = ( fn ) => ( 'function' === typeof fn ? fn.name || 'a page script' : String( fn ).slice( 0, 60 ) );

// Puts the limit on every untimed call of `page`; `what` says whose page it is.
export function limitPage( page, what, options ) {
	const wrap = ( target, name, label ) => {
		const call = target[ name ]?.bind( target );
		if ( call ) {
			target[ name ] = ( ...args ) => within( () => call( ...args ), `${ what }: ${ label( args ) }`, options );
		}
	};
	wrap( page, 'evaluate', ( [ fn ] ) => `evaluate(${ named( fn ) })` );
	wrap( page, 'evaluateHandle', ( [ fn ] ) => `evaluateHandle(${ named( fn ) })` );
	[ 'move', 'down', 'up', 'click', 'wheel' ].forEach( ( name ) => wrap( page.mouse, name, () => `mouse.${ name }` ) );
	[ 'press', 'down', 'up', 'type' ].forEach( ( name ) => wrap( page.keyboard, name, () => `keyboard.${ name }` ) );
	page.on( 'crash', () => ( options?.fail ?? stop )( `${ what }: the page crashed` ) );
	return page;
}

// The same limit on a DevTools session's calls.
export function limitSession( session, what, options ) {
	const send = session.send.bind( session );
	session.send = ( method, params ) => within( () => send( method, params ), `${ what }: ${ method }`, options );
	return session;
}
