// The signed-out views a visitor reaches from an account's sign-in form: creating an account, asking for a new password, the "link sent" screen, the
// new-password form, its error and what follows a new password. A draft draws each of them only after the step before it, so a read of
// the sign-in page alone never sees one, and the account block's settings for them stay empty.
//
// The read goes the way a visitor does, and tells every step by structure, never by its words:
//   - the sign-in form holds a current-password field and an email or username field (data/account-parts.json `tokens`); its one other
//     control with words (no submit, no tab, no label) opens the request view, a form newly shown that asks for an email address and no
//     password;
//   - the form that creates an account asks for an identity and for new passwords only; where the page does not show it beside the sign-in
//     form, the one closed tab opens it, and the same way leads back;
//   - submitting that form with an address shows the sent view (the request form is gone);
//   - a mail cannot arrive in a draft, so the draft draws a control that opens the link: the sent view's controls are tried in turn
//     until one shows a form of new-password fields only;
//   - two different passwords show the form's own error (an element that was not there before, inside or beside the form);
//   - one password twice shows what the draft does next.
// Each view's elements are told by what the view before did not show: its title is the last new heading, the line above it its eyebrow,
// the first new words after it its intro, and the control that is no submit its way back. The located elements are handed to the part
// reader as pinned anchors (`viewForm`, `viewTitle`, `viewIntro`, `viewBack`, `viewError`, `viewMark`, `viewBox`), so a part of the locator group
// of the group's `viewParts` ({ view, from: "viewTitle" ... }) is read in its view with the same styles as every other part, and that read
// stands for the part: the block draws its own header only on these views.
import { WIDTHS, READ_PROPS, findPartsInPage } from './fill-part-look.mjs';
import { declaredFromCascade } from './part-look-declared.mjs';
import { tplKeyOf } from '../../parity/lib/collect.mjs';
import { serveDraft } from './draft.mjs';
import { loadDraft } from './draft-boot.mjs';
import { loadChromium } from './fill-read.mjs';
import { readHover } from './part-look-hover.mjs';
import { runOpeningSteps } from './part-look-run.mjs';
import { readFormErrors } from './part-look-form-errors.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { settleAfter } from '../../parity/lib/devtools.mjs';
import { idleCentring } from '../../parity/lib/paint.mjs';

// The views in the order a visitor reaches them.
export const SIGNED_OUT_VIEWS = [ 'register', 'lost', 'lost-sent', 'lost-reset', 'lost-error', 'lost-done' ];
export const READER_EMAIL = 'reader@example.com';

// In-page: one thing with the signed-out views of the shown page. `tokens` are the autocomplete tokens that tell the forms apart.
//   { action: 'shown' }            every shown line of words: [ "tag|words" ], to tell the next view's new lines from
//   { action: 'kind' }             which form shows: 'signin' | 'lost' | 'lost-reset' | 'register' | null (one beside another: not 'register')
//   { action: 'tab' }              clicks the one closed tab; null, or why not
//   { action: 'switched', kind }   how long the form the last `tab` opened took to come in: the milliseconds of the longest movement of its own or of a
//                                  box round it, 0 for an instant swap
//   { action: 'lost' }             clicks the sign-in form's other control; null, or why not
//   { action: 'submit', kind, values }  fills that form's fields in order with `values` (the last repeats) and submits it; null, or why not
//   { action: 'controls', before } how many new controls show; { action: 'press', before, index } clicks one
//   { action: 'read', kind, before }  the view's words and the stamps of its elements
export function signedOutInPage( { action, tokens, kind = null, values = [], before = [], index = 0, back = null } ) {
	const norm = ( s ) => String( s || '' ).replace( /\s+/g, ' ' ).trim();
	const root = [ ...document.querySelectorAll( 'main' ) ].find( ( m ) => m.getBoundingClientRect().height > 0 ) || document.body;
	const shown = ( el ) => {
		const r = el.getBoundingClientRect();
		return r.width > 0 && r.height > 0 && 'hidden' !== getComputedStyle( el ).visibility;
	};
	const token = ( el ) => String( el.getAttribute( 'autocomplete' ) || el.getAttribute( 'sc-camel-auto-complete' ) || '' ).toLowerCase().split( /\s+/ );
	const typed = ( el ) => ! [ 'checkbox', 'radio', 'hidden', 'submit', 'button', 'reset', 'image', 'file' ].includes( ( el.getAttribute( 'type' ) || '' ).toLowerCase() );
	const fieldsOf = ( f ) => [ ...f.querySelectorAll( 'input' ) ].filter( ( i ) => typed( i ) && shown( i ) );
	const isPw = ( i ) => 'password' === i.type;
	const kindOf = ( f ) => {
		const fields = fieldsOf( f );
		const identity = fields.some( ( i ) => 'email' === i.type || token( i ).some( ( t ) => tokens.identity.includes( t ) ) );
		const pw = fields.filter( isPw );
		const fresh = pw.length && pw.every( ( i ) => token( i ).includes( tokens.newPassword ) );
		if ( pw.some( ( i ) => token( i ).includes( tokens.currentPassword ) ) ) {
			return identity ? 'signin' : null;
		}
		if ( fresh && identity ) {
			return 'register';
		}
		return fresh && ! identity && pw.length === fields.length ? 'lost-reset' : ( identity && ! pw.length && 1 === fields.length ? 'lost' : null );
	};
	const forms = () => [ ...root.querySelectorAll( 'form' ) ].filter( shown );
	const formOf = ( k ) => forms().find( ( f ) => k === kindOf( f ) ) ?? null;
	const isControl = ( el ) => [ 'A', 'BUTTON' ].includes( el.tagName ) || 'button' === el.getAttribute( 'role' ) || ( 'INPUT' === el.tagName && [ 'submit', 'button' ].includes( el.type ) );
	const submits = ( el ) => 'submit' === el.type && !! el.closest( 'form' );
	const ownWords = ( el ) => [ ...el.childNodes ].some( ( n ) => 3 === n.nodeType && norm( n.textContent ) );
	// The page's shown lines of words: each element with words of its own that sits in no other such element.
	const lines = () => [ ...root.querySelectorAll( '*' ) ].filter( ( el ) => shown( el ) && ! el.closest( 'svg' ) && ownWords( el ) ).filter( ( el, i, all ) => ! all.some( ( o ) => o !== el && o.contains( el ) ) );
	const says = ( el ) => `${ el.tagName }|${ norm( el.textContent ) }`;
	const fresh = () => lines().filter( ( el ) => ! before.includes( says( el ) ) );
	const controlOf = ( el ) => ( isControl( el ) ? el : el.closest( 'a, button, [role=button]' ) );
	const newControls = () => [ ...new Set( [ ...fresh(), ...fresh().flatMap( ( el ) => [ ...el.querySelectorAll( 'a, button' ) ] ) ].map( controlOf ).filter( ( c ) => c && shown( c ) && ! submits( c ) ) ) ];
	const stamp = ( el ) => {
		const of = el?.closest( '[data-dc-tpl]' );
		return of ? { tpl: of.getAttribute( 'data-dc-tpl' ), host: of.closest( '[data-sc-name]' )?.getAttribute( 'data-sc-name' ) ?? null } : null;
	};
	if ( 'shown' === action ) {
		return lines().map( says );
	}
	if ( 'kind' === action ) {
		const kinds = forms().map( kindOf ).filter( Boolean );
		return kinds.find( ( k ) => 'register' !== k ) ?? kinds[ 0 ] ?? null;
	}
	if ( 'tab' === action ) {
		const closed = [ ...root.querySelectorAll( '[role=tab]' ) ].filter( ( t ) => shown( t ) && 'true' !== t.getAttribute( 'aria-selected' ) );
		if ( 1 !== closed.length ) {
			return `the page shows ${ closed.length } closed tabs`;
		}
		// What moves after the click: gathered for a few frames, as a movement may start late or be over before the page settles.
		const moving = new Set();
		window.__sgsTabSwitch = moving;
		const until = performance.now() + 400;
		const look = () => {
			document.getAnimations().forEach( ( a ) => ! resting.has( a ) && moving.add( a ) );
			performance.now() < until && requestAnimationFrame( look );
		};
		const resting = new Set( document.getAnimations() );
		closed[ 0 ].click();
		look();
		return null;
	}
	if ( 'switched' === action ) {
		const form = formOf( kind );
		const times = [ ...( window.__sgsTabSwitch || [] ) ].filter( ( a ) => a.effect?.target?.contains( form ) && ! a.effect.pseudoElement ).map( ( a ) => a.effect.getComputedTiming().endTime );
		return form ? Math.round( Math.max( 0, ...times.filter( Number.isFinite ) ) ) : null;
	}
	if ( 'lost' === action ) {
		const form = formOf( 'signin' );
		if ( ! form ) {
			return 'the page shows no sign-in form (a current-password field beside an email or username field)';
		}
		const other = [ ...form.querySelectorAll( 'a, button' ) ].filter( ( c ) => shown( c ) && ! submits( c ) && 'tab' !== c.getAttribute( 'role' ) && ! c.closest( 'label' ) && norm( c.textContent ) );
		if ( 1 !== other.length ) {
			return `the sign-in form holds ${ other.length } controls besides its submit button, so which asks for a new password is not shown`;
		}
		other[ 0 ].click();
		return null;
	}
	if ( 'submit' === action ) {
		const form = formOf( kind );
		if ( ! form ) {
			return `the page shows no ${ kind } form`;
		}
		const setter = Object.getOwnPropertyDescriptor( HTMLInputElement.prototype, 'value' ).set;
		fieldsOf( form ).forEach( ( el, i ) => {
			setter.call( el, values[ Math.min( i, values.length - 1 ) ] );
			el.dispatchEvent( new Event( 'input', { bubbles: true } ) );
			el.dispatchEvent( new Event( 'change', { bubbles: true } ) );
		} );
		const submit = [ ...form.querySelectorAll( 'button, input' ) ].find( submits );
		submit ? form.requestSubmit( submit ) : form.requestSubmit();
		return null;
	}
	if ( 'controls' === action ) {
		return newControls().length;
	}
	if ( 'press' === action ) {
		const c = newControls()[ index ];
		c?.click();
		return !! c;
	}
	// The view as it shows now.
	const form = formOf( kind );
	const now = fresh();
	const inField = ( el ) => !! el.closest( 'label' ) || !! el.querySelector( 'input' );
	// Words the draft's logic fills in sit in an element of their own inside the heading or the message that draws them.
	const headingOf = ( el ) => el.closest( 'h1, h2, h3, h4, h5, h6' );
	const ALERT = '[role=alert], [role=status]';
	const plain = now.filter( ( el ) => ! controlOf( el ) && ! inField( el ) && ! el.closest( ALERT ) ).map( ( el ) => headingOf( el ) ?? el );
	const headings = [ ...new Set( plain.filter( headingOf ) ) ];
	// The heading nearest the form (inside its own box) is the view's; any before it belongs to the page around it.
	const title = headings.at( -1 ) ?? null;
	const beside = title ? plain.filter( ( el ) => el !== title && el.parentElement === title.parentElement ) : [];
	const comesBefore = ( a, b ) => !! ( a.compareDocumentPosition( b ) & Node.DOCUMENT_POSITION_FOLLOWING );
	const above = title?.previousElementSibling;
	// A line holding nothing but a mark (a tick, an envelope) is a picture, not an eyebrow.
	const worded = ( el ) => /[\p{L}\p{N}]/u.test( el.textContent );
	const eyebrow = above && beside.includes( above ) && worded( above ) ? above : null;
	const firstField = form ? fieldsOf( form )[ 0 ] : null;
	const intro = beside.filter( ( el ) => comesBefore( title, el ) && worded( el ) && ( ! firstField || comesBefore( el, firstField ) ) )[ 0 ] ?? null;
	const mark = beside.find( ( el ) => comesBefore( el, title ) && ! worded( el ) ) ?? null;
	const holds = [ title, form ].filter( Boolean );
	// The view's own box: the smallest element holding its title and its form (its title's parent where it has no form).
	let box = title?.parentElement ?? form;
	while ( box && ! holds.every( ( el ) => box.contains( el ) ) ) {
		box = box.parentElement;
	}
	const controls = newControls();
	// The control of these words the view before this one drew: it is not new here, though its look may be.
	const sameBack = back ? [ ...root.querySelectorAll( 'a, button, [role=button]' ) ].find( ( c ) => shown( c ) && back === norm( c.textContent ) ) ?? null : null;
	const said = now.map( ( el ) => el.closest( ALERT ) ).find( Boolean ) ?? null;
	const controlWords = controls.map( ( c ) => norm( c.textContent ) );
	const labels = form ? fieldsOf( form ).map( ( i ) => norm( [ ...( i.labels?.[ 0 ]?.childNodes || [] ) ].filter( ( n ) => 3 === n.nodeType ).map( ( n ) => n.textContent ).join( ' ' ) || i.labels?.[ 0 ]?.textContent || i.getAttribute( 'aria-label' ) ) ) : [];
	const submit = form ? [ ...form.querySelectorAll( 'button, input' ) ].find( submits ) : null;
	const words = ( el ) => ( el ? norm( el.textContent ) : null );
	// The paragraphs the form draws under its first field, besides its labels, controls and messages.
	const notes = firstField ? lines().filter( ( el ) => form.contains( el ) && comesBefore( firstField, el ) && worded( el ) && ! controlOf( el ) && ! inField( el ) && ! headingOf( el ) && ! el.closest( ALERT ) ) : [];
	return {
		shows: !! form,
		fields: form ? fieldsOf( form ).map( ( i, n ) => {
			const r = i.getBoundingClientRect();
			return { token: token( i ).find( Boolean ) ?? null, label: labels[ n ], placeholder: norm( i.getAttribute( 'placeholder' ) ) || null, x: r.x, y: r.y, w: r.width };
		} ) : [],
		title: words( title ), eyebrow: words( eyebrow ), intro: words( intro ), message: words( said ), messageInForm: !! said && !! form?.contains( said ), mark: words( mark ),
		markSize: mark ? { glyph: parseFloat( getComputedStyle( mark ).fontSize ), box: mark.offsetWidth } : null, controls: controlWords, labels, notes: notes.map( words ),
		submit: submit ? norm( submit.textContent || submit.value ) : null,
		band: headings.filter( ( el ) => el !== title ).map( words ), backAbove: !! title && !! controls[ 0 ] && comesBefore( controls[ 0 ], title ),
		pins: Object.fromEntries( Object.entries( { viewForm: form, viewTitle: title, viewEyebrow: eyebrow, viewIntro: intro, viewError: said, viewMark: mark, viewBox: box, viewBack: controls[ 0 ], viewSameBack: sameBack, viewAgain: controls.length > 1 ? controls.at( -1 ) : null } ).map( ( [ k, el ] ) => [ k, stamp( el ) ] ).filter( ( [ , v ] ) => v ) ),
	};
}

// The parts of a locator group one signed-out view reads: those marked with it.
export const partsOfSignedOutView = ( parts, view ) => Object.entries( parts || {} ).filter( ( [ , loc ] ) => loc?.view === view ).map( ( [ name ] ) => name );

// A locator group's view parts without its comment.
export const viewPartsOf = ( group ) => Object.fromEntries( Object.entries( group?.viewParts || {} ).filter( ( [ name ] ) => '_comment' !== name ) );

// Whether a surface's account block shows the signed-out views: the sign-in page's own does, and the account page's where the client's
// site has no sign-in page of its own (`surfaces` the client's surface names, `known` the locators' surfaces).
export const showsSignedOutViews = ( { loc, surfaces, known } ) => 'signin' === loc.pageRole || ! surfaces.some( ( s ) => 'signin' === known[ s ]?.pageRole );

// Walks the views on one open page that shows the sign-in form. `ask( input )` runs signedOutInPage and `settle()` waits for the page;
// `read( view )` is called with each view reached ({ view, ...what it says }). A step that cannot be taken ends the walk with a note.
export async function walkSignedOut( { ask, settle, read, notes, width } ) {
	const stop = ( why ) => {
		notes.push( `signed-out views at ${ width }px: ${ why }` );
		return null;
	};
	const seen = async () => ask( { action: 'shown' } );
	const visit = async ( view, kind, before, back = null, extra = {} ) => {
		const said = { view, ...await ask( { action: 'read', kind, before, back } ), ...extra };
		await read( said );
		return said;
	};
	let before = await seen();
	const atFirst = before;
	// The form that creates an account: beside the sign-in form its words alone are read (the page's own read has its looks), else its tab opens it.
	const beside = await ask( { action: 'read', kind: 'register', before } );
	if ( beside.shows ) {
		await read( { ...beside, view: 'register', pins: {} } );
	} else if ( ! await ask( { action: 'tab' } ) ) {
		await settle();
		'register' === await ask( { action: 'kind' } ) && await visit( 'register', 'register', before, null, { switchMs: await ask( { action: 'switched', kind: 'register' } ) } );
		await ask( { action: 'tab' } );
		await settle();
		if ( 'signin' !== await ask( { action: 'kind' } ) ) {
			return stop( 'the closed tab does not lead back to the sign-in form, so the forgotten-password views are not read' );
		}
	}
	const opened = await ask( { action: 'lost' } );
	if ( opened ) {
		return stop( opened );
	}
	await settle();
	if ( 'lost' !== await ask( { action: 'kind' } ) ) {
		return stop( 'the sign-in form\'s other control shows no form asking for an email address alone' );
	}
	const asked = await visit( 'lost', 'lost', before );
	before = await seen();
	await ask( { action: 'submit', kind: 'lost', values: [ READER_EMAIL ] } );
	await settle();
	if ( 'lost' === await ask( { action: 'kind' } ) ) {
		return stop( 'asking for a new password leaves the same form showing, so the view after it is not read' );
	}
	// The sent view may draw the same way back to sign in with a look of its own.
	const sent = await visit( 'lost-sent', null, before, asked.controls[ 0 ] ?? null );
	const onSent = await seen();
	// The way to the new-password form is one of the sent view's controls; the last is tried first, as the way back is drawn before it in
	// one draft and after it in another, and a control that leads elsewhere is undone by asking again.
	let reset = false;
	for ( let i = 0; i < sent.controls.length && ! reset; i++ ) {
		if ( 0 < i ) {
			const at = await ask( { action: 'kind' } );
			if ( 'signin' === at ) {
				await ask( { action: 'lost' } );
				await settle();
			}
			if ( 'lost' === await ask( { action: 'kind' } ) ) {
				await ask( { action: 'submit', kind: 'lost', values: [ READER_EMAIL ] } );
				await settle();
			}
		}
		await ask( { action: 'press', before, index: i } );
		await settle();
		reset = 'lost-reset' === await ask( { action: 'kind' } );
		// The control that stands for the emailed link is the draft's own help: a site has none.
		sent.opener = reset ? sent.controls[ i ] : null;
	}
	if ( ! reset ) {
		return stop( 'no control of the sent view shows a form of new-password fields, so the new-password view is not read' );
	}
	await visit( 'lost-reset', 'lost-reset', onSent );
	before = await seen();
	await ask( { action: 'submit', kind: 'lost-reset', values: [ 'Reader-pass-2026', 'Reader-pass-2027' ] } );
	await settle();
	if ( 'lost-reset' === await ask( { action: 'kind' } ) ) {
		await visit( 'lost-error', 'lost-reset', before );
	}
	before = await seen();
	await ask( { action: 'submit', kind: 'lost-reset', values: [ 'Reader-pass-2026' ] } );
	await settle();
	// A draft that goes back to its sign-in form says something new there: the sign-in page's own lines are not.
	await visit( 'lost-done', await ask( { action: 'kind' } ), [ ...before, ...atFirst ] );
	return true;
}

// What the sign-in, create-account and forgotten-password forms say when they are sent empty (lib/part-look-form-errors.mjs), each on a page opened
// afresh by `open()`, as an error changes what the walk above goes by.
export async function readSignedOutErrors( { open, tokens } ) {
	const out = [];
	for ( const step of [ null, 'tab', 'lost' ] ) {
		const page = await open();
		const ask = ( input ) => page.evaluate( signedOutInPage, { tokens, ...input } );
		// Beside the sign-in form the create-account form is sent with it.
		if ( step && await ask( { action: step } ) ) {
			continue;
		}
		step && await settleAfter( page, 700 );
		out.push( ...await readFormErrors( { page } ) );
	}
	return out;
}

// Reads the signed-out views of a served draft at each width: { reads, words, notes }; `words.errors` is what its forms say sent empty (readSignedOutErrors). `signinFile` is the draft's sign-in page file, or
// `signinRoute` its route in a one-file draft (`mainFile`); `parts` the locator group's `viewParts`; `words` maps a view to what it says per
// width; `hover` the parts whose hovered look is read against `states` (lib/part-look-hover.mjs). `reads` holds each view part's instances ({ part: { width: [ instance ] } }).
export async function readSignedOutViews( { draftDir, mainFile, signinFile = null, signinRoute = null, spec, parts, pages, tokens, hover = [], states = [], headed = false, log = () => {} } ) {
	const { chromium } = await loadChromium();
	const file = signinFile ?? mainFile;
	const served = await serveDraft( draftDir, { index: file } );
	const browser = await chromium.launch( { headless: ! headed, args: [ '--hide-scrollbars' ] } );
	const reads = {};
	const words = {};
	const notes = [];
	try {
		await Promise.all( WIDTHS.map( async ( width ) => {
			const ctx = await browser.newContext( { viewport: { width, height: 900 } } );
			try {
				const page = await ctx.newPage();
				const open = async () => {
					await loadDraft( page, () => page.goto( `${ served.url }${ encodeURIComponent( file ) }`, { waitUntil: 'load', timeout: 60000 } ), { what: `signed-out views ${ width }px`, log } );
					await page.waitForFunction( () => document.querySelector( '#dc-root' )?.children.length > 0, null, { timeout: 45000 } ).catch( () => {} );
					await page.evaluate( () => document.fonts?.ready ).catch( () => {} );
					await settleAfter( page, 900 );
					const failure = ! signinFile && signinRoute ? await runOpeningSteps( page, { route: signinRoute } ) : null;
					if ( failure ) {
						throw new Error( failure );
					}
					! signinFile && signinRoute && await settleAfter( page, 900 );
					return page;
				};
				await open();
				await walkSignedOut( {
					width, notes,
					ask: ( input ) => page.evaluate( signedOutInPage, { tokens, ...input } ),
					settle: () => settleAfter( page, 700 ),
					read: async ( said ) => {
						const { view, pins } = said;
						( words[ view ] ??= {} )[ width ] = said;
						// A view without the element a part is (no line above its heading) has no such part.
						const names = partsOfSignedOutView( parts, view ).filter( ( name ) => pins[ parts[ name ].sameAs ?? parts[ name ].from ] );
						if ( ! names.length ) {
							return;
						}
						const found = await page.evaluate( findPartsInPage, { spec: { ...spec, parts: { ...spec.parts, ...parts }, pins }, names, props: READ_PROPS, idle: idleCentring.toString(), pages, pxTol: PX_TOL, keyOf: tplKeyOf.toString() } );
						await declaredFromCascade( { page, found, spec: { ...spec, parts: { ...spec.parts, ...parts } } } );
						states.length && await readHover( { page, found, parts: hover.filter( ( part ) => names.includes( part ) ), rows: states, log } );
						for ( const [ part, list ] of Object.entries( found ) ) {
							if ( list.length && ! reads[ part ]?.[ width ] ) {
								( reads[ part ] ??= {} )[ width ] = list;
							}
						}
					},
				} );
				// The words are the same at every width.
				1440 === width && ( words.errors = await readSignedOutErrors( { open, tokens } ) );
			} finally {
				await ctx.close();
			}
		} ) );
		log( `read the signed-out views of ${ file }: ${ SIGNED_OUT_VIEWS.filter( ( v ) => words[ v ] ).join( ', ' ) || 'none' }` );
	} finally {
		await browser.close();
		await served.close();
	}
	return { reads, words, notes };
}
