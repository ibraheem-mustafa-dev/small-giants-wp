// The order a site run's appliers work in. Reading the draft and the live page and deciding what to write is most of an apply and changes
// nothing, so it runs side by side; the writes and the re-reads that check them do not. Surfaces go in waves (the header, footer, menus, forms,
// modals and flows before the pages that show them, lib/site-run-solve.mjs::solveWaves), and a wave has two parts: every surface reads, then
// each writes and is checked, one after another in the wave's order. So no surface is read while a post of the site is half
// changed or holds a write its check may still take back, and a page is read with its shared parts finished.

// Applies one wave and resolves what each `apply` resolved, without the surfaces that stopped. `apply( item, readsDone )` awaits
// `readsDone( waits )` before its first write: it gives the worker back, resolves at the surface's place to write and adds the wait to
// `waits` ({ ms }). `pool( list, fn )` is the run's pool, which also records an apply that throws.
export async function applyWave( list, { pool, apply, now = Date.now } ) {
	const runs = new Map();
	await pool( list, ( item ) => new Promise( ( freed ) => {
		let open;
		const place = new Promise( ( r ) => ( open = r ) );
		const readsDone = async ( waits = null ) => {
			const asked = now();
			freed();
			await place;
			waits && ( waits.ms += now() - asked );
		};
		const result = apply( item, readsDone );
		runs.set( item, { open, result } );
		// A surface that stopped while reading never asks for its place.
		result.then( freed, freed );
	} ) );
	const applied = [];
	for ( const item of list ) {
		applied.push( ...await pool( [ item ], () => {
			runs.get( item ).open();
			return runs.get( item ).result;
		} ) );
	}
	return applied.filter( Boolean );
}
