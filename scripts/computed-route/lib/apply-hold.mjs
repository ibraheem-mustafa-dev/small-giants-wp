// How a site run holds an applier between its reads and its writes. The run starts each applier with a message channel (`ipc` in its stdio). An
// applier that has something to write says when its reads are over and waits; the run answers when it is that surface's place to write. An
// applier with more to read after its writes gives the place back and waits until every surface of its wave has written, then asks again. An
// applier started by hand has no channel and goes straight on.
const READS_DONE = 'reads done';
const PLACE_BACK = 'place back';
const GO = 'go';
// The channels that hold a place to write: an applier that writes in more than one step asks once for the place it holds.
const placed = new WeakSet();

// Says `what` and resolves on the run's answer. A run that ended first closes the channel, which rejects: nothing is written for a run that is
// gone. Nothing listens to the channel between two asks, so it does not keep the process open.
const ask = ( channel, what ) => new Promise( ( resolve, reject ) => {
	const answered = () => {
		channel.off( 'disconnect', gone );
		resolve();
	};
	const gone = () => {
		channel.off( 'message', answered );
		reject( new Error( 'the site run ended before this surface\'s place to write, so nothing was written' ) );
	};
	channel.once( 'disconnect', gone );
	channel.once( 'message', answered );
	channel.connected ? channel.send( what ) : gone();
} );

// The applier's side: resolves when the run says go, at once without a channel or while this applier holds its place.
export async function heldForWrite( channel = process ) {
	if ( channel.send && ! placed.has( channel ) ) {
		await ask( channel, READS_DONE );
		placed.add( channel );
	}
}

// The applier's side, before it reads again after a write: gives the place back and resolves once no surface of the wave is writing, at once
// for an applier that holds none (it wrote nothing, so it is still among the wave's readers).
export async function placeBack( channel = process ) {
	if ( placed.delete( channel ) ) {
		await ask( channel, PLACE_BACK );
	}
}

// The run's side: when `child` says its reads are over, calls `place()` and tells it to go once that resolves; when it gives the place back,
// calls what `place()` resolved (lib/apply-lanes.mjs::applyWave's `leave`) and tells it to go once that resolves.
export function writeInPlace( child, place ) {
	let leave;
	child.on( 'message', async ( said ) => {
		if ( READS_DONE === said ) {
			leave = await place();
		} else if ( PLACE_BACK === said ) {
			await leave?.();
		} else {
			return;
		}
		child.connected && child.send( GO );
	} );
}
