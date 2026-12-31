// The views Apply's last pass opens beyond rest, form steps, errors, sent and no results (lib/apply-space.mjs::eachView): each state the
// reading recorded for the page that draws part of a paired block the page does not draw at rest, and a signed-in page. Both sides are
// put in the same state: the draft through its own logic (or its sign-in page), the copy by pressing the control that draws the same
// blocks (or signing in). A state that cannot be opened, or has no paired block, is named in the run's result.
import fs from 'node:fs';
import { restoreDraftState, setDraftState, snapshotDraftState } from './intake-state.mjs';
import { revealState } from './apply-reveal-read.mjs';
import { revealId } from './reveal-merge.mjs';
import { signInDraft, signInLive } from './part-look-signed-in.mjs';
import { signInFilesOf } from './skeleton-commerce-region.mjs';
import { runOpeningSteps } from './part-look-run.mjs';
import { readEnv } from './wp-run-session.mjs';
import { loadDraft } from './draft-boot.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { settleAfter } from '../../parity/lib/devtools.mjs';
import { holdPosts } from '../../parity/lib/visitor-steps.mjs';

// The most recorded states one page opens at one width; the rest are named.
const MOST_STATES = 6;

// The distinct states of a reading's inventory (`revealed[].reveal`).
export function revealsOf( file ) {
	const seen = fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ).revealed ?? [] : [];
	return [ ...new Map( seen.filter( ( e ) => e.reveal ).map( ( e ) => [ revealId( e.reveal ), e.reveal ] ) ).values() ];
}

// How the account surface is signed in, or null for every other surface: the copy's login file, and the draft's sign-in page where the
// draft is more than one file (`rows`: the page map).
export function signInOf( name, entry, rows = [] ) {
	if ( 'my-account' !== name || ! entry.envFile || ! entry.envKey ) {
		return null;
	}
	const row = rows.find( ( r ) => r.route === entry.draftIndex );
	return { envFile: entry.envFile, envKey: entry.envKey, file: row ? signInFilesOf( row, rows )[ 0 ] ?? null : null };
}

export const statesOf = ( surface ) => [ ...new Map( [ ...( surface.reveals ?? [] ), ...surface.pairs.map( ( p ) => p.reveal ).filter( Boolean ) ]
	.map( ( r ) => [ revealId( r ), r ] ) ).values() ];

const label = ( reveal ) => JSON.stringify( reveal.keys ).slice( 0, 90 );

// A state's name in the pass: its views' readings are kept under it, so two states whose words are cut to the same text are numbered.
const nameIn = ( states ) => ( reveal ) => {
	const alike = states.filter( ( s ) => label( s ) === label( reveal ) );
	return alike.length > 1 ? `${ label( reveal ) } #${ alike.indexOf( reveal ) + 1 }` : label( reveal );
};

// In the draft tab: what each paired root draws now, as `key tpl` (an element counts for the innermost root that holds it), and how many
// elements the whole page draws.
function drawnParts( { roots, src } ) {
	// eslint-disable-next-line no-new-func
	const resolve = new Function( `return ${ src }` )();
	const drawn = ( e ) => {
		const r = e.getBoundingClientRect();
		return e.checkVisibility( { opacityProperty: true, visibilityProperty: true } ) && r.width > 1.5 && r.height > 1.5 && r.right > 0 && r.left < window.innerWidth;
	};
	const depth = ( e ) => ( e ? 1 + depth( e.parentElement ) : 0 );
	const owner = new Map();
	roots.map( ( r ) => ( { key: r.key, e: resolve( r.finder ) } ) ).filter( ( r ) => r.e ).sort( ( a, b ) => depth( a.e ) - depth( b.e ) )
		.forEach( ( r ) => [ r.e, ...r.e.querySelectorAll( '*' ) ].forEach( ( x ) => owner.set( x, r.key ) ) );
	const parts = [ ...owner ].filter( ( [ e ] ) => drawn( e ) ).map( ( [ e, key ] ) => `${ key } ${ e.dataset.dcTpl ?? e.tagName }` );
	const keys = roots.filter( ( r ) => {
		const e = resolve( r.finder );
		return e && [ e, ...e.querySelectorAll( '*' ) ].some( drawn );
	} ).map( ( r ) => r.key );
	return { keys, parts: [ ...new Set( parts ) ], all: [ ...document.body.querySelectorAll( '*' ) ].filter( drawn ).length };
}

// The reveal pairs' blocks the draft does not draw in the view it stands in. Such a block is left out of the view's reading: it
// would take its live parts from the block round it, which would lose them, with nothing of the draft to compare them with.
export async function absentReveals( draft, roots ) {
	const reveals = roots.filter( ( r ) => r.reveal );
	if ( ! reveals.length ) {
		return new Set();
	}
	const { keys } = await draft.evaluate( drawnParts, { roots: reveals.map( ( r ) => ( { key: r.key, finder: r.draft } ) ), src: resolveFinder.toString() } );
	return new Set( reveals.map( ( r ) => r.key ).filter( ( k ) => ! keys.includes( k ) ) );
}

// Which recorded states to open: each is tried on the one draft tab and put back, and those that draw something of a paired block that
// is not drawn at rest are taken, the one drawing most first, until nothing new is left. { states: [ { reveal, keys } ], unopened, unpaired, over }.
export async function chooseStates( draft, roots, states ) {
	const args = { roots: roots.map( ( r ) => ( { key: r.key, finder: r.draft } ) ), src: resolveFinder.toString() };
	const rest = await draft.evaluate( drawnParts, args );
	const seen = new Set( rest.parts );
	const offers = [];
	const unopened = [];
	const unpaired = [];
	await snapshotDraftState( draft, 'views' );
	for ( const reveal of states ) {
		if ( ! await setDraftState( draft, reveal ) ) {
			unopened.push( reveal );
			continue;
		}
		await draft.waitForTimeout( 350 );
		const now = await draft.evaluate( drawnParts, args );
		const more = now.parts.filter( ( p ) => ! seen.has( p ) );
		more.length ? offers.push( { reveal, more } ) : now.all > rest.all && unpaired.push( reveal );
		await restoreDraftState( draft, 'views' );
		await draft.waitForTimeout( 150 );
	}
	const chosen = [];
	const fresh = ( o ) => o.more.filter( ( p ) => ! seen.has( p ) );
	for ( ;; ) {
		const best = offers.reduce( ( a, o ) => ( fresh( o ).length > ( a ? fresh( a ).length : 0 ) ? o : a ), null );
		if ( ! best ) {
			break;
		}
		chosen.push( { reveal: best.reveal, keys: [ ...new Set( fresh( best ).map( ( p ) => p.split( ' ' )[ 0 ] ) ) ] } );
		best.more.forEach( ( p ) => seen.add( p ) );
	}
	return { states: chosen.slice( 0, MOST_STATES ), unopened, unpaired, over: chosen.slice( MOST_STATES ).map( ( c ) => c.reveal ) };
}

// In the copy's tab: how many elements each selector's first element draws.
function drawnCounts( selectors ) {
	const drawn = ( e ) => {
		const r = e.getBoundingClientRect();
		return e.checkVisibility( { opacityProperty: true, visibilityProperty: true } ) && r.width > 1.5 && r.height > 1.5 && r.right > 0 && r.left < window.innerWidth;
	};
	return selectors.map( ( s ) => {
		const root = document.querySelector( s );
		return root ? [ root, ...root.querySelectorAll( '*' ) ].filter( drawn ).length : 0;
	} );
}

// In the copy's tab: marks the untried control likeliest to draw one of `want`: one that names it (aria-controls, a summary), then a
// closed one, then the nearest in the page. A link that leaves the page, a form's submit and anything that buys, removes, sends or signs
// out is never offered.
function markControl( want ) {
	const targets = want.map( ( s ) => document.querySelector( s ) ).filter( Boolean );
	document.querySelector( '[data-sgs-press]' )?.removeAttribute( 'data-sgs-press' );
	const depth = ( e ) => ( e ? 1 + depth( e.parentElement ) : 0 );
	const near = ( c, t ) => {
		let a = c;
		while ( a && ! a.contains( t ) ) {
			a = a.parentElement;
		}
		return depth( a );
	};
	const never = /\b(pay|place order|check ?out|buy|add to|remove|delete|sign ?out|log ?out|subscribe|send|submit)\b/i;
	const score = ( c ) => {
		const link = c.closest( 'a[href]' )?.getAttribute( 'href' );
		if ( ( link && ! link.startsWith( '#' ) ) || ( c.form && 'submit' === c.type ) || never.test( `${ c.textContent } ${ c.getAttribute( 'aria-label' ) ?? '' }` ) ) {
			return -1;
		}
		const named = document.getElementById( c.getAttribute( 'aria-controls' ) ?? '' );
		return Math.max( -1, ...targets.map( ( t ) => ( named && ( named.contains( t ) || t.contains( named ) ) ? 1000 : 0 )
			+ ( c.matches( 'summary' ) && c.parentElement.contains( t ) ? 500 : 0 )
			+ ( 'false' === c.getAttribute( 'aria-expanded' ) || 'false' === c.getAttribute( 'aria-selected' ) ? 100 : 0 )
			+ near( c, t ) ) );
	};
	const best = [ ...document.querySelectorAll( 'button,summary,[role="button"],[role="tab"],[aria-expanded],[aria-controls],label,input[type="checkbox"],input[type="radio"]' ) ]
		.filter( ( c ) => ! c.hasAttribute( 'data-sgs-tried' ) && c.checkVisibility( { visibilityProperty: true } ) && c.getClientRects().length )
		.map( ( c ) => [ score( c ), c ] ).filter( ( [ s ] ) => s >= 0 ).sort( ( a, b ) => b[ 0 ] - a[ 0 ] )[ 0 ];
	best?.[ 1 ].setAttribute( 'data-sgs-tried', '' );
	best?.[ 1 ].setAttribute( 'data-sgs-press', '' );
	return !! best;
}

// Presses the copy's controls until each of `selectors` draws more than it did at rest, or `most` presses are spent (three that draw
// nothing, once one has drawn). A press that draws nothing is undone, and Escape is pressed only while nothing is open yet, so it never
// shuts what a press opened. Nothing is sent: every request that is not a read is answered in the tab, and the page is never left. True when at
// least one selector drew more.
export async function pressOpen( live, selectors, { most = 8, wait = 500 } = {} ) {
	await holdPosts( live );
	await live.route( '**/*', ( route ) => ( route.request().isNavigationRequest() ? route.abort() : route.fallback() ) );
	const rest = await live.evaluate( drawnCounts, selectors );
	let now = rest;
	const opened = () => now.some( ( n, i ) => n > rest[ i ] );
	for ( let presses = 0, wasted = 0; presses < most && ( ! opened() || wasted < 3 ); presses++ ) {
		const want = selectors.filter( ( s, i ) => now[ i ] <= rest[ i ] );
		if ( ! want.length || ! await live.evaluate( markControl, want ) ) {
			break;
		}
		const press = () => live.evaluate( () => document.querySelector( '[data-sgs-press]' )?.click() );
		await press();
		await live.waitForTimeout( wait );
		const after = await live.evaluate( drawnCounts, selectors );
		if ( after.some( ( n, i ) => n > now[ i ] ) ) {
			now = after;
		} else {
			wasted++;
			await press();
			opened() || await live.keyboard.press( 'Escape' );
			await live.waitForTimeout( 150 );
		}
	}
	await live.waitForTimeout( wait );
	return opened();
}

// Signs both tabs in. Null when both are signed in, '' when the copy's tab is signed in already, else why it could not be done. Only a
// local copy is signed into, and the login is never printed.
export async function signBothIn( { draft, live, surface, env = readEnv } ) {
	const { signIn, cfg } = surface;
	// A signed-out visitor of the account page stands on it or on the sign-in page it sends them to.
	if ( await live.locator( 'body.logged-in' ).count() ) {
		return '';
	}
	const at = new URL( cfg.live.url.replace( '{cb}', '' ) );
	if ( 'localhost' !== at.hostname ) {
		return 'only a local copy is signed into';
	}
	try {
		const { user, pwd } = env( signIn.envFile, signIn.envKey );
		await signInLive( live, at.origin, { user, pass: pwd } );
	} catch {
		return `the copy did not sign in with the login in ${ signIn.envFile }`;
	}
	await live.goto( at.href, { waitUntil: 'networkidle' } );
	try {
		await signInDraft( {
			page: draft, mainFile: cfg.draft.url, signinFile: signIn.file ? new URL( encodeURIComponent( signIn.file ), cfg.draft.url ).href : null,
			signinRoute: signIn.file ? null : 'signin', openRoute: ( route ) => runOpeningSteps( draft, { route } ),
			goto: async ( url ) => {
				await loadDraft( draft, () => draft.goto( url, { waitUntil: 'load', timeout: 60000 } ), { what: 'the signed-in draft' } );
				await settleAfter( draft, 900 );
			},
		} );
	} catch ( e ) {
		return `the draft did not sign in: ${ e.message.split( '\n' )[ 0 ] }`;
	}
	return null;
}

// Draws in the copy's empty view the words the pass writes for it (`words`: { key: [ { attr, value } ] }), as the block prints them.
export const writeWords = ( live, words, roots ) => live.evaluate( ( list ) => {
	for ( const { at, part, message, link } of list ) {
		const box = document.querySelector( at )?.querySelector( part );
		if ( box && message ) {
			box.textContent = message;
			if ( link ) {
				const a = Object.assign( document.createElement( 'a' ), { className: `${ part.slice( 1 ) }-link`, href: link.url, textContent: link.label } );
				box.append( ' ', a );
			}
		}
	}
}, Object.entries( words ).map( ( [ key, of ] ) => {
	const { live: at, empty } = roots.find( ( r ) => r.key === key );
	const value = ( attr ) => of.find( ( w ) => w.attr === attr )?.value ?? null;
	return { at, part: empty.part, message: value( empty.message ), link: value( empty.link ) };
} ) );

// The opened views of one surface at one width. What to open is found on the first call and used again on every later one; `say` takes
// what could not be opened. The recorded states are read in the tabs the call is handed (`draft`, `live`): the draft's state is put back
// after each, and `again()` resolves a freshly loaded copy tab for the next. `shown( pages, turn )` hands an opened view to the pass
// (`only`: the roots the view is read for), `pair( work )` opens both sides afresh for the signed-in page, and `wanted( keys )` says
// whether a state's view is worth opening again. Blocks no control drew are not tried again for another state of the same blocks.
// `states` resolves true when a tab was left changed.
export function openedViews( { surface, roots, say = () => {} } ) {
	const paired = roots.filter( ( r ) => ! r.block.startsWith( 'sgs/form' ) );
	const states = statesOf( surface );
	const name = nameIn( states );
	const shut = new Set();
	const undrawn = new Set();
	let chosen = null;
	const inTabs = async ( { draft, live, turn, again, shown, wanted = () => true } ) => {
		if ( ! states.length || ! paired.length ) {
			return false;
		}
		if ( ! chosen ) {
			chosen = await chooseStates( draft, paired, states );
			chosen.unopened.forEach( ( r ) => say( `state ${ name( r ) } not opened: the draft does not hold it` ) );
			chosen.unpaired.forEach( ( r ) => say( `state ${ name( r ) } not compared: the draft draws it with elements no block is paired with` ) );
			chosen.over.forEach( ( r ) => say( `state ${ name( r ) } not opened: only ${ MOST_STATES } states are opened a page` ) );
		}
		let tab = live;
		let used = false;
		for ( const { reveal, keys } of chosen.states ) {
			const id = revealId( reveal );
			if ( shut.has( id ) || ! wanted( keys ) ) {
				continue;
			}
			const unreached = () => {
				shut.add( id );
				say( `state ${ name( reveal ) } not compared: no control of the copy draws ${ keys.join( ', ' ) }` );
			};
			if ( keys.every( ( k ) => undrawn.has( k ) ) ) {
				unreached();
				continue;
			}
			tab = used ? await again() : tab;
			used = true;
			await snapshotDraftState( draft, 'view' );
			await revealState( reveal ).draft( { page: draft } );
			if ( await pressOpen( tab, keys.map( ( k ) => paired.find( ( r ) => r.key === k ).live ) ) ) {
				await shown( { draft, live: tab, view: `opened ${ name( reveal ) }`, only: keys }, turn );
			} else {
				keys.forEach( ( k ) => undrawn.add( k ) );
				unreached();
			}
			await restoreDraftState( draft, 'view' );
		}
		return used;
	};
	const signedIn = async ( { pair, shown } ) => {
		if ( surface.signIn && ! shut.has( 'signed in' ) ) {
			await pair( async ( draft, live, turn ) => {
				const why = await signBothIn( { draft, live, surface } );
				if ( null !== why ) {
					shut.add( 'signed in' );
					why && say( `signed-in page not compared: ${ why }` );
					return;
				}
				await shown( { draft, live, view: 'signed in' }, turn );
			} );
		}
	};
	// The pass opens its views more than once: a line about one of them is told once.
	const told = new Set();
	return { states: inTabs, signedIn, say: ( line ) => told.has( line ) || ( told.add( line ), say( line ) ) };
}
