// The signed-in views of an account surface for the part-look command (template-rework Task 7): the orders list, an order's page,
// the addresses and the account details, read from the draft signed in and from the scratch copy signed in as the seeded customer.
//
// The draft side. A draft draws its signed-in account from its own store (the account, its orders and addresses), and only after a
// sign-in: the data-branch seam (lib/skeleton-data-branches.mjs::forceRenderVals) can force the signed-in branch's test, but the
// lists inside it are derived from the same store, so a forced branch renders an account with no orders and no addresses and no
// card to read. So the read signs in the way a visitor does: on the draft's sign-in page it fills the form that holds a
// current-password field (any identity and password; the draft's own logic seeds its sample account) and submits it through the
// form's own submit, then opens the account page in the same browser context (the draft keeps the account in its own storage).
// Each view is then opened by the draft's own controls: every repeated control of the account menu in turn (a tab), and the
// item page through the first listed item's own control (a repeated card that holds an amount). Nothing is told by its words. Each
// tab is also described (menuInPage 'describe': its label, count, glyph, icon and place) with the parts its own view located and
// whether that view lists another component's cards (viewInPage), so the account's menu modes can tell which view each tab opens
// (lib/part-look-account-views.mjs).
//
// Which parts a view reads: a part of the locator group with `view: "detail"` is read only on the item page (its locators would
// find the list's own elements on a tab); every other part is read on the tabs. The first view that locates a part keeps it.
//
// The live side: the scratch copy is opened signed in through WordPress's own sign-in form, at each width, on the account page and
// on every view its own menu links to (the sign-out link left out) and the seeded order's page; the first view whose page holds a
// part's selector keeps it.
import { tplKeyOf } from '../../parity/lib/collect.mjs';
import path from 'node:path';
import { serveDraft } from './draft.mjs';
import { loadDraft } from './draft-boot.mjs';
import { loadChromium } from './fill-read.mjs';
import { READ_PROPS, WIDTHS, findPartsInPage } from './fill-part-look.mjs';
import { declaredFromCascade } from './part-look-declared.mjs';
import { readLiveInPage } from './part-look-verify.mjs';
import { runOpeningSteps } from './part-look-run.mjs';
import { readHover, selectorOfKey } from './part-look-hover.mjs';
import { readFormErrors } from './part-look-form-errors.mjs';
import { makeAndRead } from './part-look-made-data.mjs';
import { itemPageInPage, markAlways } from './part-look-item-page.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { settleAfter } from '../../parity/lib/devtools.mjs';
import { idleCentring } from '../../parity/lib/paint.mjs';

// The parts of a locator group a view reads: the parts marked with the view's name (`view: "detail"`), 'tab' every part that names none.
export function partsOfView( parts, view ) {
	return Object.entries( parts || {} ).filter( ( [ , loc ] ) => ( loc?.view ?? 'tab' ) === view ).map( ( [ name ] ) => name );
}

// The views a tab opens in place (an address card's Edit form): `opens` maps a view to the part whose first located element opens it
// ({ view: part }, data/part-locators.json). Opens each view whose opener this tab located, reads it, and leaves the next tab's control to
// put the page back. `kept( part )` answers whether this tab is the one the part is kept from (mergeViewReads): another tab's find of it is some
// other control, which may lead off the page. `click( key )` answers whether the element was there to click. Returns the views read.
export async function readOpenedViews( { opens = {}, found, kept = () => true, click, read } ) {
	const done = [];
	for ( const [ view, part ] of Object.entries( opens ) ) {
		const opener = found?.[ part ]?.[ 0 ];
		if ( opener && kept( part ) && await click( opener.key ) ) {
			await read( view );
			done.push( view );
		}
	}
	return done;
}

// The card a list gives way to while it is empty (`card`, the part it is read as, and the parts read in the view that keeps it), where no tab
// drew one: the first tab whose template holds such a card is opened again and the card is put beside its list for one read. `show( on )` puts
// it there (its stamp, or null) or takes it away. Returns whether it was read.
export async function readEmptyCard( { card, parts, filled, tabs, open, show, read } ) {
	const at = card && ( ! filled[ card ] || 'empty' === filled[ card ] ) ? ( tabs || [] ).findIndex( ( t ) => t.empty ) : -1;
	if ( at < 0 || ! await open( at ) ) {
		return false;
	}
	const stamp = await show( true );
	stamp && await read( 'empty', Object.keys( parts ).filter( ( p ) => p === card || parts[ p ].sameViewAs === card ), stamp );
	await show( false );
	return !! stamp;
}

// Adds one view's finds at one width to `reads` ({ part: { width: [ instance ] } }). A part another view located first keeps that
// view (`filled` maps a part to the view that located it); an empty find adds nothing.
// A part whose locator names `sameViewAs` (a part read inside a list: an order card's number or button) is kept only from the view that
// keeps that part, so a later view's list of another kind (a plan list) never stands in for it.
export function mergeViewReads( { reads, filled, found, width, view, parts = {} } ) {
	const entries = Object.entries( found || {} ).sort( ( [ a ], [ b ] ) => Number( !! parts[ a ]?.sameViewAs ) - Number( !! parts[ b ]?.sameViewAs ) );
	for ( const [ part, list ] of entries ) {
		const anchor = parts[ part ]?.sameViewAs;
		if ( ! list?.length || ( filled[ part ] && filled[ part ] !== view ) || ( anchor && filled[ anchor ] !== view ) ) {
			continue;
		}
		filled[ part ] = view;
		( reads[ part ] ??= {} )[ width ] = list;
	}
	return reads;
}

// In-page: signs in through the page's sign-in form, the form holding a current-password field (else the one form with one password
// field and no new-password field), with an identity field (an email input, or an email or username token). Sets each value through
// the input's own value setter and an input event (a framework-controlled field keeps it) and submits through the form's own submit.
// Returns null, or why it could not.
export function signInInPage( { identity, password } ) {
	const tokens = ( el ) => String( el.getAttribute( 'autocomplete' ) || el.getAttribute( 'sc-camel-auto-complete' ) || '' ).toLowerCase().split( /\s+/ );
	const forms = [ ...document.querySelectorAll( 'form' ) ].filter( ( f ) => f.getBoundingClientRect().height > 0 );
	const pw = ( f ) => [ ...f.querySelectorAll( 'input[type=password]' ) ];
	let form = forms.find( ( f ) => pw( f ).some( ( i ) => tokens( i ).includes( 'current-password' ) ) );
	if ( ! form ) {
		const plain = forms.filter( ( f ) => 1 === pw( f ).length && ! pw( f ).some( ( i ) => tokens( i ).includes( 'new-password' ) ) );
		form = 1 === plain.length ? plain[ 0 ] : null;
	}
	if ( ! form ) {
		return 'the page has no sign-in form (a form with a current-password field)';
	}
	const id = [ ...form.querySelectorAll( 'input' ) ].find( ( i ) => 'email' === i.type || tokens( i ).some( ( t ) => [ 'email', 'username' ].includes( t ) ) );
	if ( ! id ) {
		return 'the sign-in form has no email or username field';
	}
	const setter = Object.getOwnPropertyDescriptor( HTMLInputElement.prototype, 'value' ).set;
	const fill = ( el, v ) => {
		setter.call( el, v );
		el.dispatchEvent( new Event( 'input', { bubbles: true } ) );
		el.dispatchEvent( new Event( 'change', { bubbles: true } ) );
	};
	fill( id, identity );
	fill( pw( form ).find( ( i ) => tokens( i ).includes( 'current-password' ) ) || pw( form )[ 0 ], password );
	const submit = form.querySelector( 'button[type=submit], input[type=submit], button:not([type])' );
	submit ? form.requestSubmit( submit ) : form.requestSubmit();
	return null;
}

// In-page: the account menu's view controls, or does one thing with them. The menu is the navigation landmark (a nav, or an element
// of role navigation or tablist) inside the main content that holds two or more repeated controls (buttons or links sharing their
// shape); its view controls are those repeated controls, so a lone control beside them (sign out) is not one.
// { action: 'count' } returns how many; { action: 'open', index } clicks that one and returns whether it could; { action: 'describe' }
// returns each one's parts, told by structure: [ { label, count, glyph, icon, top, left } ]: `count` the words of a descendant holding only
// digits, `glyph` those of one holding one or two characters that are neither letters nor digits (a tick), `label` the control's words
// without them, `icon` whether it holds an svg or img, `top`/`left` its box's place (controls side by side share a top).
export function menuInPage( { action, index = 0 } ) {
	const isControl = ( el ) => [ 'BUTTON', 'A' ].includes( el.tagName ) || 'button' === el.getAttribute( 'role' ) || 'tab' === el.getAttribute( 'role' );
	const signature = ( el ) => `${ el.tagName }|${ [ ...el.children ].map( ( c ) => c.tagName ).join( ',' ) }`;
	const shown = ( el ) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;
	const controlsOf = ( nav ) => {
		const all = [ ...nav.querySelectorAll( '*' ) ].filter( ( el ) => isControl( el ) && shown( el ) );
		return all.filter( ( el ) => all.some( ( o ) => o !== el && o.parentElement?.parentElement === el.parentElement?.parentElement && signature( o ) === signature( el ) ) );
	};
	const main = document.querySelector( 'main' ) || document.body;
	const navs = [ ...main.querySelectorAll( 'nav, [role=navigation], [role=tablist]' ) ].filter( ( n ) => shown( n ) && ! n.closest( 'header, footer' ) && controlsOf( n ).length >= 2 );
	const controls = navs.length ? controlsOf( navs[ 0 ] ) : [];
	if ( 'count' === action ) {
		return controls.length;
	}
	if ( 'describe' === action ) {
		const norm = ( s ) => String( s || '' ).replace( /\s+/g, ' ' ).trim();
		return controls.map( ( c ) => {
			const leaves = [ ...c.querySelectorAll( '*' ) ].filter( ( el ) => ! el.children.length && shown( el ) && norm( el.textContent ) );
			const count = leaves.find( ( el ) => /^\d+$/.test( norm( el.textContent ) ) );
			const glyph = leaves.find( ( el ) => /^[^\p{L}\p{N}\s]{1,2}$/u.test( norm( el.textContent ) ) );
			const label = [ ...c.childNodes ].map( ( n ) => ( [ count, glyph ].some( ( x ) => x && ( n === x || n.contains?.( x ) ) && norm( n.textContent ) === norm( x.textContent ) ) ? '' : n.textContent ) ).join( ' ' );
			const r = c.getBoundingClientRect();
			const mark = ( el ) => [ 'aria-current', 'aria-selected' ].some( ( a ) => ! [ null, '', 'false' ].includes( el.getAttribute( a ) ) );
			return { label: norm( label ), count: count ? norm( count.textContent ) : null, glyph: glyph ? norm( glyph.textContent ) : null, icon: !! c.querySelector( 'svg, img' ), current: mark( c ) || !! c.querySelector( '[aria-current]:not([aria-current=false]), [aria-selected=true]' ), top: Math.round( r.top ), left: Math.round( r.left ) };
		} );
	}
	if ( ! controls[ index ] ) {
		return false;
	}
	controls[ index ].click();
	return true;
}

// In-page: what the shown view of the account beside its menu is made of, from the draft's own template: { list } is true when the view's
// template mounts another component inside a loop (a list of cards drawn by the draft's own card component, such as saved products),
// whether or not the loop holds anything now (an empty saved list shows its empty state); `hint` is the one line of words beside that list. The view is each shown element after the
// menu in the menu's row; its template is the stamped template of the component it renders in (window.__dcAnnotatedTemplate, the
// data-dc-tpl number). Returns { list: false } when the page has no menu or no stamped template.
// { show: 'on' } puts the view's empty card on the page beside the list and returns its { tpl, host } stamp (null where the view has none
// whose look the template states in full); { show: 'off' } takes it away.
export function viewInPage( { show = null } = {} ) {
	const shown = ( el ) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;
	const main = document.querySelector( 'main' ) || document.body;
	const nav = [ ...main.querySelectorAll( 'nav, [role=navigation], [role=tablist]' ) ].find( ( n ) => shown( n ) && ! n.closest( 'header, footer' ) );
	if ( ! nav || 'function' !== typeof window.__dcAnnotatedTemplate ) {
		return show ? null : { list: false };
	}
	const docs = new Map();
	const templateOf = ( el ) => {
		const n = el.getAttribute( 'data-dc-tpl' );
		const host = el.closest( '[data-sc-name]' )?.getAttribute( 'data-sc-name' );
		const comp = ! host || 'Root' === host ? ( 'function' === typeof window.__dcRootName ? window.__dcRootName() : null ) : host;
		if ( ! n || ! comp ) {
			return null;
		}
		if ( ! docs.has( comp ) ) {
			const t = document.createElement( 'template' );
			t.innerHTML = window.__dcAnnotatedTemplate( comp ) || '';
			docs.set( comp, t.content );
		}
		return docs.get( comp ).querySelector( `[data-dc-tpl="${ CSS.escape( n ) }"]` );
	};
	const after = [];
	for ( let s = nav.nextElementSibling; s; s = s.nextElementSibling ) {
		shown( s ) && after.push( s );
	}
	// The content beside the menu holds every view's branch in its template, so a view is its shown child (or the element itself when it
	// has none).
	const views = after.flatMap( ( s ) => ( ( kids ) => ( kids.length ? kids : [ s ] ) )( [ ...s.children ].filter( shown ) ) );
	// A view whose elements stand straight in that content (a heading and its cards, with no box of their own) is the branch that holds them.
	const branchOf = ( t ) => ( 'sc-if' === t.parentElement?.localName ? t.parentElement : t );
	const templates = [ ...new Set( views.map( templateOf ).filter( Boolean ).map( branchOf ) ) ];
	// What the view says while its list is empty: a branch of its template, drawn now or not, holding one or two lines of words and one button,
	// no list and no field. Words the draft fills in are not its wording, so a branch holding any is passed over. `empty` is [ heading, line,
	// button ]; a branch of one line alone has no heading.
	const squash = ( text ) => text.replace( /\s+/g, ' ' ).trim();
	const wordsOf = ( el ) => {
		const walk = document.createTreeWalker( el, NodeFilter.SHOW_TEXT );
		const out = [];
		while ( walk.nextNode() ) {
			squash( walk.currentNode.textContent ) && out.push( squash( walk.currentNode.textContent ) );
		}
		return out;
	};
	// The line of words beside a list drawn with the draft's own card component (how to take an item off it).
	const hints = templates.flatMap( ( t ) => [ t, ...t.querySelectorAll( 'sc-if' ) ] ).filter( ( b ) => 'sc-if' === b.localName && b.querySelector( 'sc-for dc-import' ) ).flatMap( ( b ) => [ ...b.children ] ).filter( ( p ) => 'p' === p.localName && ! p.textContent.includes( '{{' ) && ! p.querySelector( 'a, button, input' ) );
	const empty = templates.flatMap( ( t ) => [ ...t.querySelectorAll( 'sc-if' ) ] ).filter( ( b ) => 1 === b.querySelectorAll( 'button, a' ).length && ! b.querySelector( 'sc-for, sc-if, dc-import, input, select, textarea, form' ) && ! b.textContent.includes( '{{' ) ).map( ( b ) => ( { branch: b, words: wordsOf( b ), button: squash( b.querySelector( 'button, a' ).textContent ) } ) ).filter( ( e ) => [ 2, 3 ].includes( e.words.length ) && e.words.at( -1 ) === e.button );
	if ( show ) {
		// The branch as the draft writes it, beside the view: a list that holds something never draws it. `show: 'off'` takes it away again.
		document.querySelector( '[data-read-empty]' )?.remove();
		const card = 1 === empty.length && 1 === empty[ 0 ].branch.children.length ? empty[ 0 ].branch.children[ 0 ] : null;
		if ( 'off' === show || ! card || ! after.length || card.outerHTML.replace( /\son\w+="[^"]*"/gi, '' ).includes( '{{' ) ) {
			return null;
		}
		const box = document.createElement( 'div' );
		box.setAttribute( 'data-read-empty', '' );
		box.append( document.importNode( card, true ) );
		after[ 0 ].append( box );
		return { tpl: card.getAttribute( 'data-dc-tpl' ), host: box.closest( '[data-sc-name]' )?.getAttribute( 'data-sc-name' ) ?? null };
	}
	return { ...( 1 === hints.length ? { hint: squash( hints[ 0 ].textContent ) } : {} ), list: templates.some( ( t ) => !! t.querySelector( 'sc-for dc-import' ) ), empty: 1 === empty.length ? [ ...( 2 === empty[ 0 ].words.length ? [ '' ] : [] ), ...empty[ 0 ].words ] : null, amount: after.some( ( s ) => /[£$€]\s?\d|\d\s?[£$€]/.test( s.textContent || '' ) ) };
}

// In-page: opens the first listed item's own page: the first of two or more repeated cards outside the account menu that each hold
// an amount and a control, through that card's last control; or, where each item is itself a control holding an amount (a whole-row
// button) that also holds an order's own sign, a date or a status pill (as the orderCards anchor of data/part-locators.json), through
// that control; a saved list or a plan list of priced rows has neither. Returns whether it found one to click.
export function openItemInPage() {
	const AMOUNT = /[£$€]\s?\d|\d\s?[£$€]/;
	const DATE = /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/i;
	const isControl = ( el ) => [ 'BUTTON', 'A' ].includes( el.tagName ) || 'button' === el.getAttribute( 'role' );
	const signature = ( el ) => `${ el.tagName }|${ [ ...el.children ].map( ( c ) => c.tagName ).join( ',' ) }`;
	const isPill = ( el ) => {
		const s = getComputedStyle( el );
		const h = el.getBoundingClientRect().height;
		return !! s.backgroundColor && 'transparent' !== s.backgroundColor && ! /^rgba\([^)]*,\s*0\)$/.test( s.backgroundColor ) && h > 0 && parseFloat( s.borderTopLeftRadius ) >= 0.4 * h;
	};
	const orderSign = ( el ) => [ ...el.querySelectorAll( '*' ) ].some( ( d ) => ( ! d.children.length && DATE.test( d.textContent || '' ) ) || isPill( d ) );
	const main = document.querySelector( 'main' ) || document.body;
	const inMenu = ( el ) => !! el.closest( 'nav, [role=navigation], [role=tablist], header, footer' );
	const cards = [ ...main.querySelectorAll( '*' ) ].filter( ( el ) => ! inMenu( el ) && 'TR' !== el.tagName && el.getBoundingClientRect().height > 0 && AMOUNT.test( el.textContent || '' ) && ( ( isControl( el ) && orderSign( el ) ) || [ ...el.querySelectorAll( '*' ) ].some( isControl ) ) && [ ...( el.parentElement?.children || [] ) ].some( ( s ) => s !== el && signature( s ) === signature( el ) ) );
	const smallest = cards.filter( ( c ) => ! cards.some( ( o ) => o !== c && c.contains( o ) ) );
	const first = smallest[ 0 ];
	const controls = first ? ( isControl( first ) ? [ first ] : [ ...first.querySelectorAll( '*' ) ].filter( isControl ) ) : [];
	if ( ! controls.length ) {
		return false;
	}
	controls.at( -1 ).click();
	return true;
}

// Opens each account-menu tab in turn and reads it. `open( i )` answers whether tab i opened (menuInPage's answer); a tab that did not
// open is noted and skipped, never read, because the page still shows the previous view and its parts would be recorded under this
// tab's name. Returns how many tabs were read.
export async function readTabViews( { tabs, open, read, notes, width } ) {
	let done = 0;
	for ( let i = 0; i < tabs; i++ ) {
		if ( ! await open( i ) ) {
			notes.push( `tab ${ i + 1 } of the account menu could not be opened at ${ width }px, so it is not read` );
			continue;
		}
		await read( i );
		done++;
	}
	return done;
}

// Opens the item page from the first tab's list and reads it. `openFirstTab()` answers whether the first tab opened (menuInPage's
// answer) and `openItem()` whether an item page opened from its list. A first tab that did not open is noted and nothing is read,
// because the page still shows the last tab's view and an item opened from it would be recorded as the first tab's item page.
// Returns whether the item page was read.
export async function readItemView( { openFirstTab, openItem, read, notes, width } ) {
	if ( ! await openFirstTab() ) {
		notes.push( `the first tab of the account menu could not be opened again at ${ width }px, so no item page is read` );
		return false;
	}
	if ( ! await openItem() ) {
		1440 === width && notes.push( 'the first tab lists no item with an amount and a control, so no item page is read' );
		return false;
	}
	await read();
	return true;
}

// What the account's own forms (the details, a new password, an address) say when they are sent empty: each tab is opened again after everything else
// is read, as an error stays in the draft's own state, then each view a tab opens in place. `open( i )` opens tab i, `openers( i )` the keys of the
// controls on it that open such a view, `click( key )` clicks one, `read()` reads the forms shown ([ { fields, lines } ]).
export async function readTabErrors( { tabs, open, openers, click, read } ) {
	const out = [];
	for ( let i = 0; i < tabs; i++ ) {
		for ( const key of [ null, ...openers( i ) ] ) {
			await open( i ) && ( null === key || await click( key ) ) && out.push( ...await read() );
		}
	}
	return out;
}

const settle = async ( page ) => {
	await page.waitForFunction( () => document.querySelector( '#dc-root' )?.children.length > 0, null, { timeout: 45000 } ).catch( () => {} );
	await page.evaluate( () => document.fonts?.ready ).catch( () => {} );
	await settleAfter( page, 900 );
};

// Signs the draft in on one width's page and leaves it on the signed-in account: through the sign-in page file, then the account
// page file; or, in a one-file draft (`signinRoute`), on the main file sent to its own sign-in route by the draft's logic, where the
// draft's sign-in takes the visitor on to its account itself. `goto( file )` opens a served file; `openRoute( route )` runs the route
// (lib/part-look-run.mjs::runOpeningSteps' answer: null, or why not). Throws when a step fails.
export async function signInDraft( { page, mainFile, signinFile = null, signinRoute = null, goto, openRoute, settleMs = 1200 } ) {
	const where = signinFile ?? `${ mainFile } at its route "${ signinRoute }"`;
	await goto( signinFile ?? mainFile );
	if ( ! signinFile ) {
		const failure = await openRoute( signinRoute );
		if ( failure ) {
			throw new Error( `${ where }: ${ failure }` );
		}
		await settleAfter( page, 900 );
	}
	const failure = await page.evaluate( signInInPage, { identity: 'reader@example.com', password: 'Reader-pass-2026' } );
	if ( failure ) {
		throw new Error( `${ where }: ${ failure }` );
	}
	await settleAfter( page, settleMs );
	signinFile && await goto( mainFile );
	return where;
}

// One tab's record from its own view's finds: { opened, parts (the parts it located), texts (each located part's first words), list
// (its view lists another component's cards, viewInPage), hint (the line beside that list), amount (its view shows a price) }.
export function tabRecord( found, list = false, empty = null, amount = false, hint = null ) {
	const hit = Object.entries( found || {} ).filter( ( [ , l ] ) => l?.length );
	return { opened: true, parts: hit.map( ( [ name ] ) => name ), texts: Object.fromEntries( hit.map( ( [ name, l ] ) => [ name, String( l[ 0 ].text ?? '' ) ] ) ), list: !! list, amount: !! amount, ...( empty ? { empty } : {} ), ...( hint ? { hint } : {} ) };
}

// Reads one signed-in view the page shows now: locates the parts of `names` (the parts the view reads, partsOfView), gives each
// located instance of the parts in `hover` its hovered look from the main state reader against `states` (the state vocabulary:
// lib/part-look-hover.mjs::readHover), and keeps the finds in `reads`/`filled` (mergeViewReads) and the count in `views[ view ][ width ]`.
// Returns the finds.
export async function readView( { page, width, view, names, spec, parts, pages, hover = [], states = [], reads, filled, views, log = () => {} } ) {
	const found = await page.evaluate( findPartsInPage, { spec, names, props: READ_PROPS, idle: idleCentring.toString(), pages, pxTol: PX_TOL, keyOf: tplKeyOf.toString() } );
	await declaredFromCascade( { page, found, spec } );
	states.length && await readHover( { page, found, parts: hover.filter( ( part ) => names.includes( part ) ), rows: states, log } );
	mergeViewReads( { reads, filled, found, width, view, parts } );
	( views[ view ] ??= {} )[ width ] = Object.values( found ).filter( ( l ) => l.length ).length;
	return found;
}

// Reads the signed-in views of a served draft at each width: { reads, filled, views, notes, tabs, errors } (`errors`: readTabErrors).
// `tabs` maps a width to each menu
// tab's description (menuInPage 'describe') with its tabRecord, or `opened: false` where it did not open. `mainFile` is the account page,
// `signinFile` the draft's sign-in page, or `signinRoute` the sign-in route of a one-file draft (no sign-in file); `spec` the locator
// group's spec as readParts takes it (`emptyCard`, { part, anchor }: readEmptyCard); `made` maps a view read by making its data to how it is made (lib/part-look-made-data.mjs::makeAndRead); `parts` the group's parts (for their `view`). Each width opens a fresh browser context, signs in,
// opens the account page and reads every view.
export async function readSignedInParts( { draftDir, mainFile, signinFile = null, signinRoute = null, spec, parts, opens = {}, emptyCard = null, made = {}, pages, hover = [], states = [], headed = false, log = () => {} } ) {
	if ( ! signinFile && ! signinRoute ) {
		throw new Error( 'the signed-in views need the draft\'s sign-in page file or, in a one-file draft, its sign-in route' );
	}
	const { chromium } = await loadChromium();
	const served = await serveDraft( draftDir, { index: mainFile } );
	const browser = await chromium.launch( { headless: ! headed, args: [ '--hide-scrollbars' ] } );
	const reads = {};
	const filled = {};
	const views = {};
	const notes = [];
	const tabs = {};
	let errors = [];
	const read = ( page, width, view, names, pins = null ) => readView( { page, width, view, names, spec: pins ? { ...spec, pins } : spec, parts, pages, hover, states, reads, filled, views, log } );
	try {
		for ( const width of WIDTHS ) {
			const ctx = await browser.newContext( { viewport: { width, height: 900 } } );
			try {
				const page = await ctx.newPage();
				const where = await signInDraft( {
					page, mainFile, signinFile, signinRoute,
					goto: async ( file ) => {
						await loadDraft( page, () => page.goto( `${ served.url }${ encodeURIComponent( file ) }`, { waitUntil: 'load', timeout: 60000 } ), { what: `signed-in views ${ width }px`, log } );
						await settle( page );
					},
					openRoute: ( route ) => runOpeningSteps( page, { route } ),
				} );
				const count = await page.evaluate( menuInPage, { action: 'count' } );
				if ( ! count ) {
					throw new Error( `${ mainFile } shows no account menu after signing in on ${ where }: the draft did not sign in` );
				}
				const described = await page.evaluate( menuInPage, { action: 'describe' } );
				tabs[ width ] = described.map( ( d ) => ( { ...d, opened: false, parts: [], texts: {}, list: false } ) );
				const openTab = async ( i ) => {
					const opened = await page.evaluate( menuInPage, { action: 'open', index: i } );
					await settleAfter( page, 700 );
					return opened;
				};
				const click = async ( key ) => {
					const there = await page.evaluate( ( selector ) => {
						const el = document.querySelector( selector );
						el?.click();
						return !! el;
					}, selectorOfKey( key ) );
					there && await settleAfter( page, 700 );
					return there;
				};
				// The control on a tab that opens a view in place, by tab.
				const openers = {};
				await readTabViews( {
					tabs: count,
					width,
					notes,
					open: openTab,
					read: async ( i ) => {
						const found = await read( page, width, `tab ${ i + 1 }`, partsOfView( parts, 'tab' ) );
						if ( tabs[ width ][ i ] ) {
							const shown = await page.evaluate( viewInPage );
							Object.assign( tabs[ width ][ i ], tabRecord( found, shown.list, shown.empty, shown.amount, shown.hint ) );
						}
						await readOpenedViews( {
							opens,
							found,
							kept: ( part ) => reads[ part ]?.[ width ] === found[ part ],
							click: ( key ) => {
								( openers[ i ] ??= [] ).push( key );
								return click( key );
							},
							read: ( view ) => read( page, width, view, partsOfView( parts, view ) ),
						} );
					},
				} );
				await readEmptyCard( {
					card: emptyCard?.part, parts, filled, tabs: tabs[ width ],
					open: openTab,
					show: ( on ) => page.evaluate( viewInPage, { show: on ? 'on' : 'off' } ),
					read: ( view, names, stamp ) => read( page, width, view, names, { [ emptyCard.anchor ]: stamp } ),
				} );
				// The item page opens from the first tab's list.
				await readItemView( {
					width,
					notes,
					openFirstTab: () => openTab( 0 ),
					openItem: async () => {
						const opened = await page.evaluate( openItemInPage );
						opened && await settleAfter( page, 900 );
						return opened;
					},
					read: async () => {
						const { note, always } = await page.evaluate( itemPageInPage );
						return markAlways( await read( page, width, 'detail', partsOfView( parts, 'detail' ), note && { noteCard: note } ), always );
					},
				} );
				const errorParts = partsOfView( parts, 'form-error' );
				const drawn = ( line ) => ( line.stamp && errorParts.length ? read( page, width, 'form-error', errorParts, { viewError: line.stamp } ) : null );
				const said = await readTabErrors( { tabs: count, open: openTab, openers: ( i ) => openers[ i ] || [], click, read: () => readFormErrors( { page, drawn } ) } );
				// The words are the same at every width.
				1440 === width && ( errors = said );
				// Last, as it changes what the views hold.
				for ( const [ view, how ] of Object.entries( made ) ) {
					await makeAndRead( {
						page, made: how, run: runOpeningSteps, tabs: tabs[ width ], open: openTab, click, mainFile, notes, width,
						goto: ( file ) => loadDraft( page, () => page.goto( `${ served.url }${ encodeURIComponent( file ) }`, { waitUntil: 'load', timeout: 60000 } ), { what: `signed-in views ${ width }px`, log } ).then( () => settle( page ) ),
						args: { props: READ_PROPS, idle: idleCentring.toString(), pages, pxTol: PX_TOL, keyOf: tplKeyOf.toString() },
						read: () => read( page, width, view, partsOfView( parts, view ) ),
					} );
				}
				log( `read ${ mainFile } signed in at ${ width }px: ${ count } tabs and ${ views.detail?.[ width ] !== undefined ? 'the item page' : 'no item page' }` );
			} finally {
				await ctx.close();
			}
		}
	} finally {
		await browser.close();
		await served.close();
	}
	return { reads, filled, views, notes, tabs, errors };
}

// The customer the seed made and the order page it gave them, from seed.php's output (its last JSON line): { login, orderView }.
export function signedInSeedOf( text ) {
	const line = String( text ).split( '\n' ).map( ( l ) => l.trim() ).filter( ( l ) => l.startsWith( '{' ) ).pop();
	const seed = line ? JSON.parse( line ) : null;
	if ( ! seed?.customer?.login ) {
		throw new Error( 'the seed file names no customer (the output of scripts/render-check/seed.php)' );
	}
	return { login: seed.customer.login, orderView: seed.order?.view ?? null };
}

// The live views to read, in order: the account page, every view its menu links to except signing out, then the seeded order's
// page. `menu` is [ { href, logout } ] read from the live menu; paths are kept site-relative.
export function liveViewPaths( { accountPath, menu = [], orderView = null } ) {
	const rel = ( href ) => {
		try {
			const u = new URL( href, 'http://site.invalid' );
			return `${ u.pathname }${ u.search }`;
		} catch ( e ) {
			return null;
		}
	};
	const out = [ accountPath ];
	for ( const m of menu ) {
		const p = m.logout ? null : rel( m.href );
		p && ! out.includes( p ) && out.push( p );
	}
	orderView && ! out.includes( orderView ) && out.push( orderView );
	return out;
}

// In-page: the live account menu's links: [ { href, logout } ] (WooCommerce's menu item classes name the endpoint).
export function liveMenuInPage() {
	return [ ...document.querySelectorAll( '.woocommerce-MyAccount-navigation-link a[href]' ) ].map( ( a ) => ( { href: a.getAttribute( 'href' ), logout: !! a.closest( '.woocommerce-MyAccount-navigation-link--customer-logout' ) } ) );
}

// Reads the scratch copy's signed-in views at each width: { reads, shown, paths }. `login` is { user, pass }; `pagePath` the
// account page's address. Signs in through wp-login.php, opens the account page, follows its menu and the seeded order's page.
export async function readLiveSignedIn( { base, pagePath, login, orderView = null, selectors, props = READ_PROPS, headed = false } ) {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: ! headed, args: [ '--hide-scrollbars' ] } );
	const reads = {};
	const shown = {};
	const filled = {};
	let paths = [];
	try {
		for ( const width of WIDTHS ) {
			const ctx = await browser.newContext( { viewport: { width, height: 900 }, reducedMotion: 'reduce' } );
			try {
				const page = await ctx.newPage();
				await signInLive( page, base, login );
				await page.goto( `${ base }${ pagePath }`, { waitUntil: 'load', timeout: 60000 } );
				const accountPath = new URL( page.url() ).pathname;
				paths = liveViewPaths( { accountPath, menu: await page.evaluate( liveMenuInPage ), orderView } );
				for ( const p of paths ) {
					await page.goto( `${ base }${ p }`, { waitUntil: 'load', timeout: 60000 } );
					await page.evaluate( () => document.fonts && document.fonts.ready ).catch( () => {} );
					await settleAfter( page, 900 );
					const found = await page.evaluate( readLiveInPage, { selectors, props } );
					mergeViewReads( { reads, filled, found: Object.fromEntries( Object.entries( found ).map( ( [ part, r ] ) => [ part, r.instances ] ) ), width, view: p } );
					1440 === width && Object.entries( found ).forEach( ( [ part, r ] ) => ( shown[ part ] = Math.max( shown[ part ] || 0, r.instances.length ) ) );
				}
			} finally {
				await ctx.close();
			}
		}
	} finally {
		await browser.close();
	}
	return { reads, shown, paths };
}

// Signs a browser page in to a WordPress site through its own sign-in form; throws when the site does not accept the login.
export async function signInLive( page, base, { user, pass } ) {
	await page.goto( `${ base }/wp-login.php`, { waitUntil: 'load', timeout: 60000 } );
	await page.fill( '#user_login', user );
	await page.fill( '#user_pass', pass );
	await Promise.all( [ page.waitForNavigation( { timeout: 60000 } ).catch( () => {} ), page.click( '#wp-submit', { timeout: 60000 } ) ] );
	const cookies = await page.context().cookies();
	if ( ! cookies.some( ( c ) => c.name.startsWith( 'wordpress_logged_in' ) ) ) {
		throw new Error( `${ base } did not sign ${ user } in` );
	}
}

// The file name of a live view's picture: the site path with every run of characters a Windows file name cannot hold (`?`, `=`, `&`, `:`, `/`)
// as one hyphen, so plain permalinks (`/?page_id=12&view-order=7`) name a file and two such views never share one.
export function shotName( { prefix, path: viewPath, width } ) {
	const slug = String( viewPath ).split( /[^A-Za-z0-9._-]+/ ).filter( Boolean ).join( '-' ) || 'account';
	return `${ prefix }-${ slug }-${ width }.png`;
}

// Full-page pictures of the scratch copy's signed-in views at one width: { path: file }.
export async function shootLiveSignedIn( { base, pagePath, login, orderView = null, width = 1440, dir, prefix } ) {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true, args: [ '--hide-scrollbars' ] } );
	const files = {};
	try {
		const ctx = await browser.newContext( { viewport: { width, height: 900 }, reducedMotion: 'reduce' } );
		const page = await ctx.newPage();
		await signInLive( page, base, login );
		await page.goto( `${ base }${ pagePath }`, { waitUntil: 'load', timeout: 60000 } );
		const paths = liveViewPaths( { accountPath: new URL( page.url() ).pathname, menu: await page.evaluate( liveMenuInPage ), orderView } );
		for ( const p of paths ) {
			await page.goto( `${ base }${ p }`, { waitUntil: 'load', timeout: 60000 } );
			await settleAfter( page, 1200 );
			const file = path.join( dir, shotName( { prefix, path: p, width } ) );
			await page.screenshot( { path: file, fullPage: true } );
			files[ p ] = file;
		}
	} finally {
		await browser.close();
	}
	return files;
}
