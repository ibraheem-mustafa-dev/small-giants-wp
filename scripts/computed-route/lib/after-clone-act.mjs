// The states a visitor makes on a page, made on the draft and the clone alike: scrolling, pressing, pointing, typing. Each returns the
// views it read, { state, draft, clone, base? }, for after-clone-judge.mjs; a press that does something on one side only is a row of its own.
// A thing is pressed on both sides only where the two are a pair: the pairs of the readings (after-clone-own.mjs) name them, never a place.
import { fillVisible, nextStep, sendForm } from '../../parity/lib/visitor-steps.mjs';
import { pairReadings } from './after-clone-own.mjs';
import { answered, markMoving, quiet, readPage, setLock, still } from './after-clone-read.mjs';
import { whyNotPressed } from './after-clone-reach.mjs';
import { loadDraft } from './draft-boot.mjs';

const NEVER = /place (your )?order|\bpay\b|pay now|log ?out|sign ?out|^remove|delete|clear (basket|cart)|^cookie|go to checkout|^checkout/i;
const LAST = /^(submit|send|continue|next|save|sign in|log ?in|create|apply|subscribe|join|register|get|request|notify)/i;
const PRESS_MOST = 36;
// The controls one opening of a page presses: a page with more is opened again for each further run of them, side by side.
const PRESS_SHARE = 9;
const INNER_MOST = 8;
// What closes a part is pressed after everything else in it.
const CLOSES = /^(close|[×✕✖x])(\s|$)|(\s|^)close(\s|$)|^dismiss/i;
const ONWARD = /^(next|continue|skip|back|carry on)\b/i;
// A press the shop answers: what it changes is there only after the answer.
const SHOP = /cart|basket|\bbag\b|quantity|checkout|coupon|discount|\badd\b|woocommerce/i;
const both = ( f ) => Promise.all( [ f( 'draft' ), f( 'clone' ) ] );

// In-page: for each item number, the thing a visitor would press or point at there. The things found are kept in window.__pressed.
function pressables( ns ) {
	const all = ( window.__pressed ||= [] );
	const top = window.__visitorRoot ?? document.body;
	const own = 'button,[role=button],[role=tab],[role=radio],[role=checkbox],[role=switch],[role=option],[role=menuitem],summary,select,textarea,input,a,label';
	const out = {};
	for ( const n of ns ) {
		const e = window.__visitorSeen[ n ];
		let found = e?.closest( own );
		if ( e && ! found ) {
			for ( let x = e; x && x !== top && 'pointer' === getComputedStyle( x ).cursor; x = x.parentElement ) {
				found = x;
			}
		}
		if ( ! found || ! top.contains( found ) ) {
			continue;
		}
		let id = all.indexOf( found );
		id = id < 0 ? all.push( found ) - 1 : id;
		const href = found.getAttribute( 'href' ) ?? '';
		const r = found.getBoundingClientRect();
		const c = getComputedStyle( found );
		const field = found.matches( 'select,textarea,input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit])' );
		// A card with a link laid over it is that link: pressing the card itself goes nowhere.
		const over = found.matches( 'a,button,input,select,textarea' ) ? null : [ ...found.querySelectorAll( 'a[href]' ) ].find( ( a ) => {
			const [ q, z ] = [ a.getBoundingClientRect(), parseFloat( getComputedStyle( a, '::after' ).width ) * parseFloat( getComputedStyle( a, '::after' ).height ) ];
			return Math.max( q.width * q.height, 'absolute' === getComputedStyle( a, '::after' ).position ? z || 0 : 0 ) > 0.8 * r.width * r.height;
		} );
		out[ n ] = {
			id, href: href ? found.href : '', look: [ c.backgroundColor, c.color, c.borderTopColor, c.borderTopWidth, c.borderRadius, c.fontSize ].join( ' ' ), words: ( found.innerText || found.getAttribute( 'aria-label' ) || found.value || '' ).replace( /\s+/g, ' ' ).trim().slice( 0, 60 ), label: found.getAttribute( 'aria-label' ) ?? '', field, type: found.type ?? '',
			leaves: ( !! over && ! /^(#|javascript:)/i.test( over.getAttribute( 'href' ) ) ) || 'A' === found.tagName && !! href && ! href.startsWith( '#' ) && ! /^javascript:/i.test( href ), off: !! found.disabled || 'true' === found.getAttribute( 'aria-disabled' ),
			tag: found.tagName, cls: [ ...found.classList ].filter( ( k ) => ! /^cr-ref|^wp-(elements|container)|\d{3,}/.test( k ) ).join( '.' ), form: !! found.closest( 'form' ), w: Math.round( r.width ), h: Math.round( r.height ),
		};
	}
	return out;
}

// The things both sides have a visitor press, in reading order.
export async function controlsOf( pages, views ) {
	const { pairs } = pairReadings( views.draft, views.clone );
	const [ d, c ] = await both( ( s ) => pages[ s ].page.evaluate( pressables, views[ s ].items.map( ( i ) => i.n ).filter( ( n ) => undefined !== n ) ) );
	const votes = new Map();
	for ( const [ a, b ] of pairs ) {
		const [ x, y ] = [ d[ a.n ], c[ b.n ] ];
		if ( x && y ) {
			const k = `${ x.id } ${ y.id }`;
			votes.set( k, { d: x, c: y, y: Math.min( a.y, votes.get( k )?.y ?? 1e9 ), n: ( votes.get( k )?.n ?? 0 ) + 1, block: b.id?.block, part: b.id?.part, ref: b.id?.ref } );
		}
	}
	const used = { d: new Set(), c: new Set() };
	return [ ...votes.values() ].sort( ( a, b ) => b.n - a.n ).filter( ( v ) => ! used.d.has( v.d.id ) && ! used.c.has( v.c.id ) && used.d.add( v.d.id ) && used.c.add( v.c.id ) ).sort( ( a, b ) => a.y - b.y );
}

// In-page: the layer that came over the page since the last look (a panel, drawer, dialog or notice), made the part that is read.
export function newLayer( mark ) {
	const known = ( window.__layers ||= new WeakSet() );
	window.__pageRoot ??= window.__visitorRoot ?? document.body;
	const shown = ( e ) => {
		const r = e.getBoundingClientRect();
		return r.width > 40 && r.height > 24 && r.right > 4 && r.left < innerWidth - 4 && r.bottom > 4 && r.top < innerHeight - 4 && e.checkVisibility( { checkOpacity: true, checkVisibilityCSS: true } );
	};
	const list = [ ...document.querySelectorAll( 'body *' ) ].filter( ( e ) => ( e.matches( 'dialog[open],[role=dialog],[popover]' ) || 'fixed' === getComputedStyle( e ).position ) && shown( e ) && e.innerText?.trim() );
	const fresh = list.filter( ( e ) => ! known.has( e ) );
	if ( mark ) {
		list.forEach( ( e ) => known.add( e ) );
		return { found: false };
	}
	const area = ( e ) => e.getBoundingClientRect().width * e.getBoundingClientRect().height;
	// The panel, not the shade behind it: the innermost of the new ones that still holds all the words.
	const most = fresh.sort( ( a, b ) => b.innerText.length - a.innerText.length || area( a ) - area( b ) )[ 0 ];
	if ( most ) {
		window.__visitorRoot = most;
	}
	return { found: !! most, words: most?.innerText.replace( /\s+/g, ' ' ).trim().slice( 0, 60 ) ?? '', head: most?.innerText.trim().split( '\n' )[ 0 ].replace( /\s+/g, ' ' ).slice( 0, 12 ) ?? '' };
}
const pageRoot = () => {
	window.__visitorRoot = window.__pageRoot ?? window.__visitorRoot;
};
const layerGone = () => ! window.__visitorRoot?.isConnected || ! window.__visitorRoot.checkVisibility( { checkOpacity: true, checkVisibilityCSS: true } ) || window.__visitorRoot.getBoundingClientRect().right <= 4 || window.__visitorRoot.getBoundingClientRect().left >= innerWidth - 4 || window.__visitorRoot.getBoundingClientRect().top >= innerHeight - 4;

// Whether a panel that opens with these words still stands on a page that was drawn anew; it is made the part that is read.
const stillOpen = ( words ) => {
	const text = ( e ) => e.innerText?.replace( /\s+/g, ' ' ).trim() ?? '';
	const it = [ ...document.querySelectorAll( 'body *' ) ].filter( ( e ) => ( e.matches( 'dialog[open],[role=dialog],[popover]' ) || 'fixed' === getComputedStyle( e ).position ) && e.checkVisibility( { checkOpacity: true, checkVisibilityCSS: true } ) && text( e ).startsWith( words ) ).pop();
	const r = it?.getBoundingClientRect();
	if ( ! words || ! r || r.right <= 4 || r.left >= innerWidth - 4 || r.top >= innerHeight - 4 ) {
		return false;
	}
	window.__visitorRoot = it;
	return true;
};

// A filled field or a pressed button leaves the mouse where it was used: what then lies under it would be read as pointed at.
export const letGo = async ( page, least = 200 ) => {
	await page.mouse.move( 1, 1 );
	await quiet( page, least );
};
// Waits until the part reads the same for `same` ms: its words, its height, how solid each thing is and which are switched off. A thing that only moves is not waited for.
const steady = ( page, same = 260, most = 5000 ) => page.evaluate( async ( { same, most } ) => {
	const print = () => {
		const top = window.__visitorRoot ?? document.body;
		return [ top.innerText, top.scrollHeight, ...[ ...top.querySelectorAll( '*' ) ].map( ( e ) => `${ getComputedStyle( e ).opacity }${ e.disabled ? 'x' : '' }${ e.getAttribute( 'aria-busy' ) ?? '' }` ) ].join( '|' );
	};
	const till = performance.now() + most;
	let [ was, since ] = [ print(), performance.now() ];
	while ( performance.now() < till && performance.now() - since < same ) {
		await new Promise( ( r ) => setTimeout( r, 90 ) );
		const now = print();
		[ was, since ] = [ now, now === was ? since : performance.now() ];
	}
}, { same, most } ).catch( () => {} );
const shapeOf = ( i ) => JSON.stringify( [ i.kind, i.name, i.ground, i.colour, i.border, i.picture, i.value, i.weight, i.opacity, i.cut === 'all' ] );
const restless = ( i ) => !! ( i.moving || i.roughly );
const whose = ( i ) => JSON.stringify( [ i.kind, i.name, i.id?.block, i.id?.part ] );
// What a press changed, in words: '' when nothing did. A thing that moves by itself in either reading (a strip that drifts while the page is
// at its top, and stood still when it was read first) is no answer to the press.
export function changed( was, now ) {
	const stirs = new Set( [ was, now ].flatMap( ( r ) => r.items.filter( restless ).map( whose ) ) );
	const [ a, b ] = [ was, now ].map( ( r ) => {
		const by = new Map();
		r.items.filter( ( i ) => ! restless( i ) && ! stirs.has( whose( i ) ) ).forEach( ( i ) => by.set( shapeOf( i ), [ ...( by.get( shapeOf( i ) ) ?? [] ), i ] ) );
		return by;
	} );
	const unmet = ( from, to ) => [ ...from ].flatMap( ( [ k, list ] ) => list.filter( ( i ) => ! ( to.get( k ) ?? [] ).some( ( o ) => [ 'x', 'w', 'h' ].every( ( p ) => Math.abs( o[ p ] - i[ p ] ) < 2 ) ) ) );
	const [ come, gone ] = [ unmet( b, a ), unmet( a, b ) ];
	const first = come.find( ( i ) => i.name ) ?? gone.find( ( i ) => i.name ) ?? come[ 0 ] ?? gone[ 0 ];
	return first ? `the page changes (${ come.length + gone.filter( ( i ) => ! come.some( ( o ) => o.kind === i.kind && o.name === i.name ) ).length } things look different, first: ${ first.kind } "${ first.name.slice( 0, 40 ) }")` : '';
}

// Presses what can be pressed in place, one thing after another without going back, and reads both sides after each press.
// The controls of a page split between openings of it: this opening's own, and a list for each other. What a press sends or closes stays last.
export function shares( keys, { each = PRESS_SHARE, most = PRESS_MOST } = {} ) {
	const [ all, out ] = [ [ ...new Set( keys ) ], [] ];
	const n = Math.ceil( Math.min( all.length, most ) / each );
	for ( let i = 0; i < n; i++ ) {
		out.push( all.slice( i * each, i === n - 1 ? all.length : ( i + 1 ) * each ) );
	}
	return out;
}

// `share( lists )`: told once of the controls other openings of the page are to press (`shares`). `only`: this opening is such a one, { mine, all }.
export async function pressTour( pages, first, { reload, never = NEVER, pick = () => true, most = PRESS_MOST, share = null, only = null } ) {
	// `spared`: what is never pressed, by reason, each named once.
	const out = { views: [], rows: [], pressed: 0, left: [], spared: new Map() };
	let now = first;
	const done = new Set();
	const failed = new Set();
	// The things pressed inside each opened part so far: a press in it that shuts it, or draws the page anew, has it opened again for the rest.
	const inside = new Map();
	let theirs = new Set( only ? only.all.filter( ( k ) => ! only.mine.includes( k ) ) : [] );
	const spare = ( v, why, within = '' ) => ( out.spared.get( why ) ?? out.spared.set( why, new Set() ).get( why ) ).add( `${ v.d.words || v.c.words || v.part || 'a thing with no words' }${ within }` );
	// A button that takes the visitor on a step is another press on each step: the step is named by the largest words on show.
	const stepNow = () => now.draft.items.filter( ( i ) => 'words' === i.kind ).reduce( ( m, i ) => ( parseFloat( i.size ) > parseFloat( m?.size ?? 0 ) ? i : m ), null )?.name ?? '';
	const keyOf = ( v ) => [ v.d.words.replace( /\d+/g, '#' ), v.c.part || v.c.cls, v.d.tag, ONWARD.test( v.d.words ) ? stepNow() : '' ].join( '|' );
	const ready = async () => {
		await both( ( s ) => pages[ s ].page.evaluate( newLayer, true ) );
		await both( ( s ) => setLock( pages[ s ].page, true ) );
	};
	const again = async () => {
		for ( let i = 1; ; i++ ) {
			try {
				await both( ( s ) => setLock( pages[ s ].page, false ) );
				await reload();
				await ready();
				now = await viewsOf( pages );
				return;
			} catch ( e ) {
				// A page that went on loading by itself (a shop's filter) is opened once more.
				if ( i > 1 ) {
					throw e;
				}
			}
		}
	};
	await ready();
	const listed = ( list ) => list.filter( ( v ) => ! v.d.field && ! v.d.leaves && ! v.c.leaves && ! v.d.off && ! v.c.off && ! never.test( v.d.words ) && ! never.test( v.c.words ) && pick( v ) );
	const queueOf = async ( depth ) => {
		const met = await controlsOf( pages, now );
		met.forEach( ( v ) => {
			const why = whyNotPressed( v, never );
			why && spare( v, why );
		} );
		const list = listed( met ).filter( ( v ) => ! done.has( keyOf( v ) ) );
		const forms = list.filter( ( v ) => LAST.test( v.d.words ) && ( v.d.form || v.c.form || /submit/.test( v.c.type ) ) );
		const closes = list.filter( ( v ) => CLOSES.test( v.d.words ) && ! forms.includes( v ) );
		return [ ...list.filter( ( v ) => ! forms.includes( v ) && ! closes.includes( v ) ), ...( depth ? [] : forms ), ...closes ];
	};
	// Whether a thing met earlier still stands on both pages.
	const here = async ( v ) => ( await both( ( s ) => pages[ s ].page.evaluate( ( id ) => !! window.__pressed?.[ id ]?.isConnected, v[ 'draft' === s ? 'd' : 'c' ].id ).catch( () => false ) ) ).every( Boolean );
	// `panel`: the opened part this thing stands in, as { words: its first line on each side (what follows may count what is chosen), page: the page before it was opened }.
	const press = async ( v, depth, trail, panel = null ) => {
		done.add( keyOf( v ) );
		out.pressed++;
		const name = v.d.words || v.c.words || v.part || 'a button with no words';
		const state = `${ trail }after pressing "${ name }"`;
		await both( ( s ) => pages[ s ].page.evaluate( ( id ) => {
			const e = window.__pressed[ id ];
			e?.scrollIntoView( { block: 'nearest', behavior: 'instant' } );
			e?.click();
		}, v[ 'draft' === s ? 'd' : 'c' ].id ) );
		const shop = ( s ) => 'clone' === s && SHOP.test( `${ name } ${ v.block } ${ v.c.cls }` );
		await both( ( s ) => answered( pages[ s ].page, { quiet: shop( s ) ? 600 : 240 } ) );
		const anew = await both( ( s ) => pages.renew( s ) );
		await both( ( s ) => quiet( pages[ s ].page ) );
		await both( ( s ) => steady( pages[ s ].page, shop( s ) ? 700 : 200 ) );
		const layers = await both( ( s ) => pages[ s ].page.evaluate( newLayer, false ) );
		// What opened is now the part that is read, and what the page fetched meanwhile can have set a movement going of its own.
		await both( ( s ) => still( pages[ s ].page ) );
		const where = { kind: 'control', region: 'page', name, ref: v.ref ?? '', block: v.block ?? '', part: v.part ?? '', at: Math.round( v.y ), state };
		if ( layers[ 0 ].found !== layers[ 1 ].found ) {
			out.rows.push( { ...where, what: 'what pressing it opens', draft: layers[ 0 ].found ? `opens: ${ layers[ 0 ].words }` : 'opens nothing over the page', clone: layers[ 1 ].found ? `opens: ${ layers[ 1 ].words }` : 'opens nothing over the page' } );
			await again();
			return;
		}
		if ( ! layers[ 0 ].found ) {
			// A press that closed the part being read leaves nothing of it to compare.
			let shut = await both( async ( s ) => ( panel && anew[ 'draft' === s ? 0 : 1 ] ? ! await pages[ s ].page.evaluate( stillOpen, panel.words[ 'draft' === s ? 0 : 1 ] ) : pages[ s ].page.evaluate( layerGone ) ) );
			if ( ! depth && ( shut[ 0 ] || shut[ 1 ] ) ) {
				await pages.reroot();
				shut = await both( ( s ) => pages[ s ].page.evaluate( layerGone ) );
			}
			if ( shut[ 0 ] || shut[ 1 ] ) {
				shut[ 0 ] !== shut[ 1 ] && out.rows.push( { ...where, what: 'what pressing it changes', draft: shut[ 0 ] ? 'closes this part' : 'this part stays open', clone: shut[ 1 ] ? 'closes this part' : 'this part stays open' } );
				if ( panel && shut[ 0 ] && shut[ 1 ] ) {
					// A choice that shuts its panel shows on the page behind it.
					await both( ( s ) => pages[ s ].page.evaluate( pageRoot ) );
					await both( ( s ) => pages[ s ].page.evaluate( () => window.scrollTo( { top: 0, behavior: 'instant' } ) ) );
					const page = await viewsOf( pages );
					[ 'draft', 'clone' ].some( ( s ) => changed( panel.page[ s ], page[ s ] ) ) && out.views.push( { state, ...page } );
				}
				! depth && await again();
				return true;
			}
			await both( ( s ) => pages[ s ].page.evaluate( () => window.scrollTo( { top: 0, behavior: 'instant' } ) ) );
		}
		const was = now;
		const next = await viewsOf( pages );
		if ( layers[ 0 ].found ) {
			inside.has( keyOf( v ) ) || out.views.push( { state, ...next } );
			await both( ( s ) => pages[ s ].page.evaluate( newLayer, true ) );
			if ( ! depth ) {
				const page = was;
				now = next;
				const within = await queueOf( 1 );
				const room = INNER_MOST - ( inside.get( keyOf( v ) ) ?? 0 );
				within.slice( room ).forEach( ( v ) => spare( v, `past the ${ INNER_MOST } things pressed inside one opened part`, ` (${ state })` ) );
				const list = within.slice( 0, room );
				for ( const inner of list ) {
					if ( out.pressed >= most ) {
						break;
					}
					inside.set( keyOf( v ), ( inside.get( keyOf( v ) ) ?? 0 ) + 1 );
					const shut = await press( inner, 1, `${ state }, `, { words: layers.map( ( l ) => l.head ), page } );
					const rest = list[ list.indexOf( inner ) + 1 ];
					if ( rest && ( shut || ! await here( rest ) ) ) {
						done.delete( keyOf( v ) );
						out.pressed--;
						await again();
						return;
					}
					if ( shut ) {
						break;
					}
				}
			}
			await both( ( s ) => pages[ s ].page.keyboard.press( 'Escape' ) );
			await both( ( s ) => quiet( pages[ s ].page, 350 ) );
			const gone = await both( ( s ) => pages[ s ].page.evaluate( layerGone ) );
			if ( gone[ 0 ] && gone[ 1 ] && ! depth ) {
				await both( ( s ) => pages[ s ].page.evaluate( pageRoot ) );
				now = await viewsOf( pages );
			} else {
				! depth && await again();
			}
			return;
		}
		const moved = [ 'draft', 'clone' ].map( ( s ) => changed( was[ s ], next[ s ] ) );
		if ( ! moved[ 0 ] !== ! moved[ 1 ] ) {
			out.rows.push( { ...where, what: 'what pressing it changes', draft: moved[ 0 ] || 'nothing changes', clone: moved[ 1 ] || 'nothing changes' } );
			! depth && await again();
			return;
		}
		if ( moved[ 0 ] ) {
			out.views.push( { state, ...next } );
			now = next;
		}
	};
	// Each round presses at least one thing not pressed before.
	for ( let round = 0; round < most; round++ ) {
		let queue;
		try {
			queue = await queueOf( 0 );
		} catch {
			await again();
			queue = await queueOf( 0 );
		}
		if ( ! round && share ) {
			const lists = shares( queue.map( keyOf ), { most } );
			theirs = new Set( lists.slice( 1 ).flat() );
			lists.length > 1 && share( lists.slice( 1 ).map( ( mine ) => ( { mine, all: lists.flat() } ) ) );
		}
		queue = queue.filter( ( v ) => ! theirs.has( keyOf( v ) ) );
		if ( out.pressed >= most ) {
			out.left.push( ...queue.map( ( v ) => v.d.words ) );
		}
		if ( ! queue.length || out.pressed >= most ) {
			break;
		}
		for ( const v of queue ) {
			if ( out.pressed >= most ) {
				break;
			}
			try {
				await press( v, 0, '' );
			} catch ( e ) {
				// A page that moved under the press is opened anew and the press made once more.
				if ( failed.has( keyOf( v ) ) ) {
					out.left.push( `${ v.d.words } (${ String( e.message ).split( '\n' )[ 0 ].slice( 0, 100 ) })` );
				} else {
					failed.add( keyOf( v ) );
					done.delete( keyOf( v ) );
				}
				await again();
				break;
			}
			// A press that drew the page again leaves the rest of the list pointing at things that are gone.
			if ( ! await here( v ) ) {
				break;
			}
		}
	}
	return out;
}
export const viewsOf = async ( pages, opt ) => {
	const [ draft, clone ] = await both( ( s ) => readPage( pages[ s ].page, { quick: true, ...opt } ) );
	return { draft, clone };
};

// Fills a form and goes through its steps to the end, the send answered in the browser.
// In-page: whether the page asks a visitor for something, by a field to write in or a button that goes on or sends. A shop's filters and sort order
// hold fields too, and each one filled only loads the page anew.
export function asksFor() {
	const seen = ( e ) => e.checkVisibility() && e.getClientRects().length > 0;
	const fields = [ ...document.querySelectorAll( 'main input,main textarea' ) ].filter( ( e ) => seen( e ) && ! e.closest( '[role=search]' ) );
	const writes = ( e ) => 'TEXTAREA' === e.tagName || ( /^(text|email|tel|url|date|password)$/.test( e.type ) && ! /search|find/i.test( `${ e.name } ${ e.placeholder } ${ e.getAttribute( 'aria-label' ) ?? '' }` ) );
	return fields.some( writes ) || [ ...document.querySelectorAll( 'main button' ) ].some( ( e ) => seen( e ) && /^\s*(continue|next|submit|send)\b/i.test( e.innerText ) );
}
export async function formSteps( pages ) {
	const out = { views: [], rows: [], left: [] };
	for ( let step = 2; step < 9; step++ ) {
		// What a choice looks like once made, and a field once filled.
		await both( ( s ) => fillVisible( pages[ s ].page ).catch( () => {} ) );
		await both( ( s ) => letGo( pages[ s ].page ) );
		out.views.push( { state: 2 === step ? 'form filled' : `form step ${ step - 1 } filled`, ...await viewsOf( pages ) } );
		const moved = await both( ( s ) => nextStep( pages[ s ].page ).catch( () => false ) );
		if ( moved[ 0 ] !== moved[ 1 ] ) {
			out.left.push( `form step ${ step }: the ${ moved[ 0 ] ? 'clone' : 'draft' } would not go on from step ${ step - 1 }` );
			return out;
		}
		if ( ! moved[ 0 ] ) {
			break;
		}
		await both( ( s ) => letGo( pages[ s ].page ) );
		await both( ( s ) => pages[ s ].page.evaluate( () => window.scrollTo( { top: 0, behavior: 'instant' } ) ) );
		out.views.push( { state: `form step ${ step }`, ...await viewsOf( pages ) } );
	}
	const sent = await both( ( s ) => sendForm( pages[ s ].page, { pick: true } ).catch( () => false ) );
	if ( sent[ 0 ] && sent[ 1 ] ) {
		await both( ( s ) => letGo( pages[ s ].page ) );
		await both( ( s ) => steady( pages[ s ].page, 700 ) );
		// A page may answer with another part in the form's place.
		await pages.reroot();
		await both( ( s ) => pages[ s ].page.evaluate( () => window.scrollTo( { top: 0, behavior: 'instant' } ) ) );
		out.views.push( { state: 'form sent', ...await viewsOf( pages ) } );
	} else if ( sent.some( ( s ) => null !== s ) ) {
		// False where the send button still stands, null where there is none: a side is named for either.
		out.left.push( `form sent: not compared, ${ [ 'the draft', 'the clone' ].flatMap( ( side, i ) => ( sent[ i ] ? [] : [ null === sent[ i ] ? `no send button was found on ${ side }` : `${ side } did not send` ] ) ).join( ' and ' ) }` );
	}
	return out;
}

// In-page: the part of the page round a thing that its own hover can change: the largest parent no bigger than a card.
function zoneOf( id ) {
	const e = window.__pressed[ id ];
	if ( ! e?.isConnected ) {
		return null;
	}
	window.__pageRoot ??= window.__visitorRoot ?? document.body;
	let zone = e;
	for ( let x = e.parentElement; x && x !== window.__pageRoot && x !== document.body; x = x.parentElement ) {
		const r = x.getBoundingClientRect();
		if ( r.height > ( r.width > 700 ? 320 : 700 ) ) {
			break;
		}
		zone = x;
	}
	e.scrollIntoView( { block: 'center', behavior: 'instant' } );
	window.__visitorRoot = zone;
	const r = e.getClientRects()[ 0 ] ?? e.getBoundingClientRect();
	return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

// In-page: a point inside the open part with no control under it.
function restingPlace() {
	const top = window.__pageRoot ?? window.__visitorRoot ?? document.body;
	const r = top.getBoundingClientRect();
	for ( let y = Math.max( 0, r.top ) + 4; y < Math.min( innerHeight, r.bottom ); y += 9 ) {
		for ( let x = Math.max( 0, r.left ) + 4; x < Math.min( innerWidth, r.right ); x += 23 ) {
			const e = document.elementFromPoint( x, y );
			if ( e && top.contains( e ) && 'pointer' !== getComputedStyle( e ).cursor && ! e.closest( 'a,button,input,label,select' ) ) {
				return [ x, y ];
			}
		}
	}
	return [ Math.max( 0, r.left ) + 2, Math.max( 0, r.top ) + 2 ];
}

// Points at each paired thing in turn. A card, button or link met many times over is pointed at once: `keyOf` says when two are the same.
// `overlay`: the part is a menu or panel that shuts when the mouse leaves it, so the mouse rests in it, off every control.
export async function hoverTour( pages, first, { most = 70, part = 0, parts = 1, overlay = false } = {} ) {
	const out = { views: [], left: [], pointed: 0 };
	const seen = new Set();
	const list = ( await controlsOf( pages, first ) ).filter( ( v ) => {
		const k = [ v.block, v.part, v.c.cls, v.d.tag, v.c.w > 250, v.d.look, v.c.look, v.d.w === v.c.w ? '' : v.d.words ].join( '|' );
		const n = ( [ ...seen ].filter( ( x ) => x.startsWith( `${ k }#` ) ) ).length;
		return ! v.d.off && ! v.c.off && n < 2 && seen.add( `${ k }#${ n }` );
	} );
	list.slice( most ).forEach( ( v ) => out.left.push( v.d.words ) );
	for ( const v of list.slice( 0, most ).filter( ( _, i ) => i % parts === part ) ) {
		const at = await both( ( s ) => pages[ s ].page.evaluate( zoneOf, v[ 'draft' === s ? 'd' : 'c' ].id ) );
		if ( ! at[ 0 ] || ! at[ 1 ] ) {
			continue;
		}
		const read = ( s ) => spot( pages[ s ].page );
		const off = overlay ? await both( ( s ) => pages[ s ].page.evaluate( restingPlace ) ) : [ [ 1, 1 ], [ 1, 1 ] ];
		await both( ( s ) => pages[ s ].page.mouse.move( ...off[ 'draft' === s ? 0 : 1 ] ) );
		await both( ( s ) => quiet( pages[ s ].page, 40 ) );
		const base = await both( read );
		await both( ( s ) => pages[ s ].page.mouse.move( at[ 'draft' === s ? 0 : 1 ].x, at[ 'draft' === s ? 0 : 1 ].y ) );
		await both( ( s ) => quiet( pages[ s ].page, 60 ) );
		const on = await both( read );
		out.pointed++;
		out.views.push( { state: `pointing at "${ v.d.words || v.part || v.d.tag.toLowerCase() }"`, draft: on[ 0 ], clone: on[ 1 ], base: { draft: base[ 0 ], clone: base[ 1 ] }, on: { ref: v.ref ?? '', block: v.block ?? '', part: v.part ?? '', name: v.d.words } } );
	}
	await both( ( s ) => pages[ s ].page.evaluate( pageRoot ) );
	return out;
}
// The neighbourhood of one thing, read at once.
const spot = async ( page ) => markMoving( page, await page.evaluate( () => window.__readVisitor( { full: true } ) ) );

// In-page: gives the keyboard to a thing, or to the link that makes a card one thing to press.
function reach( id ) {
	const e = window.__pressed[ id ];
	const takes = 'a[href],button,input,select,textarea,summary,[tabindex]:not([tabindex="-1"])';
	( e.matches( takes ) ? e : e.querySelector( takes ) ?? e.closest( takes ) ?? e ).focus( { preventScroll: true } );
}
// In-page: the ring drawn round what the keyboard has reached, on the thing itself, on what is laid over it, or on what it sits in.
function ringOf( id ) {
	const top = window.__pressed[ id ];
	const from = top.contains( document.activeElement ) ? document.activeElement : top;
	for ( let e = from, past = 0; e && past < 4; e = e.parentElement ) {
		past += e === top || past ? 1 : 0;
		for ( const c of [ null, '::after', '::before' ].map( ( p ) => getComputedStyle( e, p ) ) ) {
			if ( 'none' !== c.outlineStyle && parseFloat( c.outlineWidth ) > 0 && ! /, 0\)$|^transparent$/.test( c.outlineColor ) ) {
				return 'auto' === c.outlineStyle ? 'the browser\'s own' : `${ c.outlineWidth } ${ c.outlineStyle } ${ c.outlineColor }, ${ c.outlineOffset } out`;
			}
		}
	}
	return 'none';
}

// Goes with the keyboard to one field, button and link of each kind.
export async function focusTour( pages, { most = 24 } = {} ) {
	const out = { views: [], left: [] };
	const seen = new Set();
	const list = ( await controlsOf( pages, await viewsOf( pages ) ) ).filter( ( v ) => v.d.field === v.c.field && ! v.d.off && ! v.c.off && ! seen.has( `${ v.d.tag }${ v.block }${ v.c.part }${ v.c.cls }` ) && seen.add( `${ v.d.tag }${ v.block }${ v.c.part }${ v.c.cls }` ) ).sort( ( a, b ) => b.d.field - a.d.field );
	// A page that has seen the keyboard used shows its rings.
	await both( ( s ) => pages[ s ].page.keyboard.press( 'Tab' ) );
	list.slice( most ).forEach( ( v ) => out.left.push( v.d.words ) );
	for ( const v of list.slice( 0, most ) ) {
		const at = await both( ( s ) => pages[ s ].page.evaluate( zoneOf, v[ 'draft' === s ? 'd' : 'c' ].id ) );
		if ( ! at[ 0 ] || ! at[ 1 ] ) {
			continue;
		}
		const base = await both( ( s ) => spot( pages[ s ].page ) );
		await both( ( s ) => pages[ s ].page.evaluate( reach, v[ 'draft' === s ? 'd' : 'c' ].id ) );
		// What opens for the keyboard can be put on the page by a script a little later.
		await both( ( s ) => quiet( pages[ s ].page, 250 ) );
		const on = await both( ( s ) => spot( pages[ s ].page ) );
		const ring = await both( ( s ) => pages[ s ].page.evaluate( ringOf, v[ 'draft' === s ? 'd' : 'c' ].id ) );
		out.views.push( { state: v.d.field ? 'typing in the field' : `reaching "${ v.d.words || v.part || v.d.tag.toLowerCase() }" by keyboard`, draft: on[ 0 ], clone: on[ 1 ], base: { draft: base[ 0 ], clone: base[ 1 ] }, on: { ref: v.ref ?? '', block: v.block ?? '', part: v.part ?? '', name: v.d.words, ring } } );
	}
	await both( ( s ) => pages[ s ].page.evaluate( pageRoot ) );
	return out;
}

// Down the page: what is held to the window (a header that changes, a bar that slides in) is read there; the rest was read at the top.
export async function scrolled( pages, by ) {
	await both( ( s ) => pages[ s ].page.evaluate( async ( by ) => {
		window.scrollTo( { top: by - 60, behavior: 'instant' } );
		await new Promise( ( r ) => setTimeout( r, 80 ) );
		window.scrollTo( { top: by, behavior: 'instant' } );
	}, by ) );
	await both( ( s ) => quiet( pages[ s ].page, 500 ) );
	const views = await viewsOf( pages );
	await both( ( s ) => pages[ s ].page.evaluate( () => window.scrollTo( { top: 0, behavior: 'instant' } ) ) );
	await both( ( s ) => quiet( pages[ s ].page, 300 ) );
	return views;
}

// In-page, on the draft: signs in with the draft's own form, which keeps what is typed in the browser. False when no form was found.
function draftSignIn() {
	const pass = [ ...document.querySelectorAll( 'input[type=password]' ) ].find( ( e ) => e.checkVisibility() );
	const mail = [ ...( pass?.closest( 'form,section,main' ) ?? document ).querySelectorAll( 'input[type=email],input[type=text]' ) ].find( ( e ) => e.checkVisibility() );
	if ( ! pass || ! mail ) {
		return false;
	}
	for ( const [ e, v ] of [ [ mail, 'visitor@example.com' ], [ pass, 'practice-only-1' ] ] ) {
		Object.getOwnPropertyDescriptor( HTMLInputElement.prototype, 'value' ).set.call( e, v );
		e.dispatchEvent( new Event( 'input', { bubbles: true } ) );
		e.dispatchEvent( new Event( 'change', { bubbles: true } ) );
	}
	const on = [ ...( pass.closest( 'form' ) ?? document ).querySelectorAll( 'button,[role=button],input[type=submit]' ) ].filter( ( e ) => e.checkVisibility() && /^(sign|log) ?in\b/i.test( ( e.innerText || e.value ).trim() ) );
	on.at( -1 )?.click();
	return !! on.length;
}
const atRest = async ( pages ) => {
	await both( ( s ) => answered( pages[ s ].page, { quiet: 400 } ) );
	await both( ( s ) => pages.renew( s ) );
	await both( ( s ) => quiet( pages[ s ].page ) );
	await both( ( s ) => pages[ s ].page.evaluate( () => window.scrollTo( { top: 0, behavior: 'instant' } ) ) );
};
export async function signInDraft( pages, address ) {
	const page = pages.draft.page;
	if ( ! await page.evaluate( draftSignIn ) ) {
		// A draft whose sign-in form is on a page of its own, which its account page links to.
		const to = await page.evaluate( () => [ ...document.querySelectorAll( 'main a[href],a[href]' ) ].find( ( e ) => e.checkVisibility() && /^(sign|log) ?in\b/i.test( e.innerText.trim() ) )?.href ?? '' );
		if ( ! to || new URL( to ).origin !== new URL( address ).origin ) {
			return false;
		}
		await loadDraft( page, () => page.goto( to, { waitUntil: 'load' } ), { what: 'the sign-in page' } );
		await page.waitForFunction( () => [ ...document.querySelectorAll( 'input[type=password]' ) ].some( ( e ) => e.checkVisibility() ), null, { timeout: 10000 } ).catch( () => {} );
		if ( ! await page.evaluate( draftSignIn ) ) {
			return false;
		}
		await page.waitForTimeout( 1200 );
		await pages.draft.h.goto( address );
	}
	await page.waitForTimeout( 400 );
	await atRest( pages );
	await pages.reroot();
	return ! await page.evaluate( () => [ ...document.querySelectorAll( 'main a,main button,input[type=password]' ) ].some( ( e ) => e.checkVisibility() && ( 'INPUT' === e.tagName || /^(sign|log) ?in\b/i.test( e.innerText.trim() ) ) ) );
}

// The clone keeps some parts of a page at an address of their own under the page's (an account's orders, a forgotten password) where the draft
// changes in place: each is opened by its own link on the clone and by the same button on the draft. `start` puts both back at the first part.
export async function followTour( pages, { start, trail = '', most = 10, never = NEVER, inPlace = false, point = 0 } ) {
	const out = { views: [], left: [] };
	const seen = new Set();
	const under = ( v ) => {
		const [ to, now ] = [ v.c.href, pages.clone.page.url() ].map( ( u ) => ( URL.canParse( u ) ? new URL( u ) : null ) );
		const place = to && now && to.origin === now.origin && ! to.hash && ( to.pathname.startsWith( pages.under ) || ( ! inPlace && ! v.d.leaves ) ) && ! /log-?out|add-to-cart|remove_item|_wpnonce/i.test( to.href ) && ! never.test( v.d.words ) && ! never.test( v.c.words );
		const other = place && ( to.pathname !== now.pathname || ( ! v.d.leaves && to.search !== now.search ) );
		return other && ! ( inPlace && ( v.d.leaves || '/' === pages.under ) ) ? `${ to.pathname }${ to.pathname === now.pathname ? to.search : '' }`.replace( /\d+/g, '#' ) : '';
	};
	const linked = async ( views ) => ( await controlsOf( pages, views ) ).map( ( v ) => ( { ...v, path: under( v ) } ) ).filter( ( v ) => v.path && ! seen.has( v.path ) );
	const follow = async ( v, state ) => {
		seen.add( v.path );
		const was = pages.draft.page.url().split( /[?#]/ )[ 0 ];
		await both( ( s ) => ( 'draft' === s ? pages.draft.page.evaluate( ( id ) => window.__pressed[ id ].click(), v.d.id ) : pages.clone.h.goto( v.c.href ) ) );
		await pages.draft.page.waitForTimeout( 300 );
		if ( pages.draft.page.url().split( /[?#]/ )[ 0 ] !== was ) {
			// The draft went to another page too: that page is read as a surface of its own.
			return null;
		}
		await atRest( pages );
		await pages.reroot();
		const views = await viewsOf( pages );
		out.views.push( { state, ...views } );
		if ( point ) {
			const h = await hoverTour( pages, views, { most: point } );
			out.views.push( ...h.views.map( ( x ) => ( { ...x, state: `${ state }, ${ x.state }` } ) ) );
		}
		return views;
	};
	const first = await viewsOf( pages );
	const names = ( await linked( first ) ).map( ( v ) => v.path );
	for ( const path of names.slice( 0, most ) ) {
		try {
			await start();
			const v = ( await linked( await viewsOf( pages ) ) ).find( ( x ) => x.path === path );
			if ( ! v ) {
				continue;
			}
			const state = `${ trail }after pressing "${ v.d.words }"`;
			const views = await follow( v, state );
			const inner = views && ( await linked( views ) ).find( ( x ) => ! names.includes( x.path ) );
			inner && await follow( inner, `${ state }, after pressing "${ inner.d.words }"` );
		} catch ( e ) {
			out.left.push( `${ path }: ${ String( e.message ).split( '\n' )[ 0 ].slice( 0, 120 ) }` );
		}
	}
	return out;
}

// Types words nothing matches into a page's own search field.
export async function searchNothing( pages, first ) {
	const field = ( await controlsOf( pages, first ) ).find( ( v ) => v.d.field && v.c.field && /search|text/.test( v.d.type ) && /search|find|looking for/i.test( `${ v.d.words } ${ v.c.words } ${ v.c.cls } ${ v.part } ${ v.name ?? '' }` ) );
	if ( ! field ) {
		return [];
	}
	await both( ( s ) => pages[ s ].page.evaluate( ( id ) => {
		const e = window.__pressed[ id ];
		Object.getOwnPropertyDescriptor( HTMLInputElement.prototype, 'value' ).set.call( e, 'zzqqxx' );
		e.dispatchEvent( new Event( 'input', { bubbles: true } ) );
	}, field[ 'draft' === s ? 'd' : 'c' ].id ) );
	await atRest( pages );
	return [ { state: 'searching for words nothing matches', ...await viewsOf( pages ) } ];
}
