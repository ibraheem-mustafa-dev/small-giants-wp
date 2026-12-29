// How a site run holds an applier between its reads and its writes. The run starts each applier with a message channel (`ipc` in its stdio). An
// applier that has something to write says when its reads are over and waits; the run answers when it is that surface's place to write. An
// applier started by hand has no channel and goes straight on.
const READS_DONE = 'reads done';
const WRITE = 'write';
// The channels whose run has said write: an applier writes in more than one step (its settings, then its last pass), all in the one place.
const placed = new WeakSet();

// The applier's side: resolves when the run says write, at once without a channel or once the run has said it. A run that ended first closes the channel, which rejects:
// nothing is written for a run that is gone. The channel is closed after the answer, so it does not keep the process open.
export function heldForWrite( channel = process ) {
	if ( ! channel.send || placed.has( channel ) ) {
		return Promise.resolve();
	}
	return new Promise( ( resolve, reject ) => {
		const gone = () => reject( new Error( 'the site run ended before this surface\'s place to write, so nothing was written' ) );
		channel.once( 'disconnect', gone );
		channel.once( 'message', () => {
			placed.add( channel );
			channel.off( 'disconnect', gone );
			channel.disconnect();
			resolve();
		} );
		channel.connected ? channel.send( READS_DONE ) : gone();
	} );
}

// The run's side: when `child` says its reads are over, calls `place()` and tells it to write once that resolves.
export function writeInPlace( child, place ) {
	child.on( 'message', async ( said ) => {
		if ( READS_DONE === said ) {
			await place();
			child.connected && child.send( WRITE );
		}
	} );
}
