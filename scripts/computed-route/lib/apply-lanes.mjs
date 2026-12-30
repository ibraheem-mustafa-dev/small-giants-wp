// The order a site run's appliers work in. Reading the draft and the live page and deciding what to write is most of an apply and changes
// nothing, so it runs side by side; the writes and the re-reads that check them do not. Surfaces go in waves (the header, footer, menus, forms,
// modals and flows before the pages that show them, lib/site-run-solve.mjs::solveWaves), and a wave has four parts:
//   1. every surface reads, side by side;
//   2. each writes and is checked, one after another in the wave's order;
//   3. every surface that gave its place back measures its page for the last pass (lib/apply-space.mjs), side by side;
//   4. each of those writes what the last pass found and is checked, one after another in the wave's order.
// So no surface is read or measured while a post of the site is half changed or holds a write its check may still take back, and a page is read
// with its shared parts finished. A surface that never gives its place back is done after part 2.

// A place that is waited for until it is opened.
const place = () => {
	let open;
	const opened = new Promise( ( r ) => ( open = r ) );
	return { open, opened };
};
const LEFT = Symbol( 'left its place' );

// Applies one wave and resolves what each `apply` resolved, in the wave's order, without the surfaces that stopped. `apply( item, readsDone )`
// awaits `readsDone( waits )` before its first write: it gives the worker back, resolves at the surface's place to write and adds the wait to
// `waits` ({ ms }). It resolves `leave`: a surface that has more to read awaits `leave()`, which hands the place to the next surface and
// resolves once every surface of the wave has written, and then awaits `readsDone` again for a place of its own among the last writes.
// `pool( list, fn )` is the run's pool, which also records an apply that throws.
export async function applyWave( list, { pool, apply, now = Date.now } ) {
	const runs = new Map();
	// Runs `begin` for a surface and keeps its worker until the surface asks for its place or ends.
	const untilAsked = ( begin ) => ( item ) => new Promise( ( freed ) => begin( item, freed ) );
	await pool( list, untilAsked( ( item, freed ) => {
		const run = { freed, write: place(), left: place() };
		const readsDone = async ( waits = null ) => {
			const waited = async ( opened ) => {
				const asked = now();
				await opened;
				waits && ( waits.ms += now() - asked );
			};
			run.freed();
			await waited( run.write.opened );
			return () => {
				Object.assign( run, { write: place(), measure: place() } );
				run.left.open( LEFT );
				return waited( run.measure.opened );
			};
		};
		runs.set( item, run );
		run.result = apply( item, readsDone );
		// A surface that stopped while reading never asks for its place.
		run.result.then( freed, freed );
	} ) );
	const ended = new Map();
	for ( let turn = list; turn.length; ) {
		const left = [];
		for ( const item of turn ) {
			const run = runs.get( item );
			const [ got ] = await pool( [ item ], () => {
				run.write.open();
				return Promise.race( [ run.result, run.left.opened ] );
			} );
			LEFT === got ? left.push( item ) : ended.set( item, got );
		}
		await pool( left, untilAsked( ( item, freed ) => {
			const run = runs.get( item );
			Object.assign( run, { freed, left: place() } );
			run.measure.open();
			run.result.then( freed, freed );
		} ) );
		turn = left;
	}
	return list.map( ( item ) => ended.get( item ) ).filter( Boolean );
}
