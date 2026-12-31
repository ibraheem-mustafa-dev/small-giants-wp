// The applier's read of draft elements that exist only in a reveal state (lib/skeleton-reveal.mjs): an accordion's answer, a
// later step of a form. A pair carries `reveal: { component, keys }` (lib/refresh-pairs.mjs); the draft is opened as every other
// read opens it (lib/pairs-page.mjs::openDraft) with the walker state `{ draft }` that puts the component in those keys through
// the draft's own logic (lib/intake-state.mjs::setDraftState), and the pair's element is read there. Pairs with one reveal share
// one page.
import { setDraftState } from './intake-state.mjs';
import { revealId } from './reveal-merge.mjs';
import { settleAnimations } from '../../parity/lib/devtools.mjs';
import { holdPosts, nextStep } from '../../parity/lib/visitor-steps.mjs';

// The pairs that need a reveal state, grouped by it: [ { reveal, pairs } ].
export function revealGroups( pairs ) {
	const groups = new Map();
	for ( const p of pairs ) {
		if ( p.reveal ) {
			const id = revealId( p.reveal );
			groups.set( id, { reveal: p.reveal, pairs: [ ...( groups.get( id )?.pairs || [] ), p ] } );
		}
	}
	return [ ...groups.values() ];
}

// The walker state (lib/pairs-page.mjs::openDraft's `state`) that puts the draft in a reveal state. Throws when the component is
// not mounted, so a read never silently measures the opening state.
export const revealState = ( reveal ) => ( {
	draft: async ( h ) => {
		if ( ! await setDraftState( h.page, reveal ) ) {
			throw new Error( `${ reveal.component } is not mounted: cannot show ${ JSON.stringify( reveal.keys ) }` );
		}
		await settleAnimations( h.page, { floor: 500, cap: 3000 } );
	},
} );

// A stored pair whose element the draft does not draw in its own state is compared nowhere, so it is named, once a run.
const told = new Set();
function tell( say, p ) {
	const line = `reveal pair not found in the draft: ${ p.key ?? p.ref } ${ p.tpl } in ${ JSON.stringify( p.reveal.keys ) }`;
	if ( ! told.has( line ) ) {
		told.add( line );
		say( line );
	}
}

// Reads every reveal group on the draft. open: lib/pairs-page.mjs::openDraft (or the prepared wrapper); readPage( page, pairs ):
// the facts of those pairs as the caller reads them ({ facts, animate }); ready( page ): whether the draft rendered. Returns
// { facts, animate } to merge into the opening state's read.
export async function readRevealGroups( { open, cfg, width, pairs, readPage, ready, say = console.log } ) {
	const out = { facts: {}, animate: [] };
	for ( const group of revealGroups( pairs ) ) {
		let done = false;
		for ( let attempt = 0; attempt < 3 && ! done; attempt++ ) {
			const page = await open( cfg, width, revealState( group.reveal ) );
			try {
				if ( await ready( page ) ) {
					const read = await readPage( page, group.pairs );
					Object.assign( out.facts, read.facts );
					out.animate.push( ...( read.animate || [] ) );
					done = true;
					group.pairs.filter( ( p ) => ! ( ( p.key ?? p.ref ) in read.facts ) ).forEach( ( p ) => tell( say, p ) );
				}
			} finally {
				await page.close();
			}
		}
		if ( ! done ) {
			throw new Error( `the draft did not render in the state ${ JSON.stringify( group.reveal.keys ) } at ${ width }` );
		}
	}
	return out;
}

// The live side's reveal elements the loaded page does not draw: a form's later steps, each read on the first step that draws it,
// every storing request answered in the browser. items: the pairs' finders ({ key, finder }); drawn( page, items ): those of
// them on show; readPage( page, items ): their facts. An element no step draws stays unread.
export async function readLaterSteps( { open, items, drawn, readPage } ) {
	const out = { facts: {}, animate: [] };
	if ( ! items.length ) {
		return out;
	}
	const page = await open();
	try {
		await holdPosts( page );
		let waiting = items;
		for ( let step = 2; step <= 6 && waiting.length && await nextStep( page ); step++ ) {
			// The pointer and the focus stay where the step was left, and either repaints what it is on.
			await page.mouse.move( 1, 1 );
			await page.evaluate( () => document.activeElement?.blur() );
			await settleAnimations( page, { floor: 500, cap: 3000 } );
			const here = await drawn( page, waiting );
			if ( here.length ) {
				const read = await readPage( page, here );
				Object.assign( out.facts, read.facts );
				out.animate.push( ...( read.animate || [] ) );
				waiting = waiting.filter( ( i ) => ! ( i.key in out.facts ) );
			}
		}
	} finally {
		await page.close();
	}
	return out;
}
