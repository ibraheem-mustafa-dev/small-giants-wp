// The opened views of Apply's last pass (lib/apply-space-states.mjs): which recorded states are opened, the control that opens one on
// the copy, what is never pressed, the words an empty view is read with, and where a login is used.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chooseStates, openedViews, pressOpen, signBothIn, signInOf, writeWords } from '../lib/apply-space-states.mjs';
import { closeSpaces, ruleText, rootsOf } from '../lib/apply-space.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

let browser;
before( async () => ( browser = await ( await loadChromium() ).chromium.launch() ) );
after( () => browser.close() );

// A draft whose state shows a filter drawer (`open`), a note no block is paired with (`note`) and other words (`cat`).
const DRAFT = `<!doctype html><body><div class="sc-host" data-sc-name="Root"><div id="s"></div></div><script>
const logic = { state: { open: false, note: false, cat: 'all' }, setState(o) { Object.assign(this.state, o); draw(); } };
function draw() {
  document.getElementById('s').innerHTML = '<div data-dc-tpl="1">Shop ' + logic.state.cat + '</div>'
    + (logic.state.open ? '<aside data-dc-tpl="2"><button data-dc-tpl="3">Switch</button></aside>' : '')
    + (logic.state.note ? '<p data-dc-tpl="4">Saved</p>' : '');
}
document.querySelector('.sc-host')['__reactFiber$t'] = { stateNode: { logic, __name: 'Root' }, return: null };
draw();
</script></body>`;
const COPY = `<!doctype html><body>
<form method="post" action="/order"><button>Place order</button></form>
<a href="/away" role="button">Filter guide</a>
<button id="other">Sort</button>
<div class="cr-ref-bar"><button id="go" aria-controls="drawer" aria-expanded="false">Filter</button></div>
<aside id="drawer" class="cr-ref-drawer" hidden><button>Switch</button></aside>
<script>
window.pressed = [];
document.addEventListener('click', (e) => { window.pressed.push(e.target.textContent); if ('go' === e.target.id) { const d = document.getElementById('drawer'); d.hidden = !d.hidden; } });
</script></body>`;

const tab = async ( html ) => {
	const page = await browser.newPage( { viewport: { width: 375, height: 800 } } );
	await page.setContent( html );
	return page;
};
const reveal = ( keys ) => ( { component: 'Root', keys } );
const ROOTS = [ { key: 'cr-ref-bar', block: 'sgs/container', draft: { tpl: 'Root/1#0' }, live: '.cr-ref-bar' }, { key: 'cr-ref-drawer', block: 'sgs/container', draft: { tpl: 'Root/2#0' }, live: '.cr-ref-drawer' } ];

test( 'a state is opened only when it draws a paired block not drawn at rest; one drawn by unpaired elements is named', async () => {
	const draft = await tab( DRAFT );
	const found = await chooseStates( draft, ROOTS, [ reveal( { cat: 'men' } ), reveal( { note: true } ), reveal( { open: true } ) ] );
	assert.deepEqual( found.states, [ { reveal: reveal( { open: true } ), keys: [ 'cr-ref-drawer' ] } ] );
	assert.deepEqual( found.unpaired, [ reveal( { note: true } ) ] );
	assert.equal( await draft.locator( 'aside' ).count(), 0, 'the draft is put back' );
	await draft.close();
} );

test( 'the copy is opened by the control that names the block; a submit, a leaving link and an order are never pressed', async () => {
	const live = await tab( COPY );
	assert.equal( await pressOpen( live, [ '.cr-ref-drawer' ], { wait: 50 } ), true );
	assert.deepEqual( await live.evaluate( () => window.pressed ), [ 'Filter' ] );
	await live.close();
	const shut = await tab( COPY.replace( "'go' === e.target.id", 'false' ) );
	assert.equal( await pressOpen( shut, [ '.cr-ref-drawer' ], { wait: 20 } ), false );
	const pressed = await shut.evaluate( () => window.pressed );
	assert.ok( ! pressed.some( ( p ) => /order|guide/i.test( p ) ), pressed.join() );
	await shut.close();
} );

test( 'the pass is handed the opened view with the blocks it is read for, and a state no control draws is named once', async () => {
	const surface = { pairs: [], reveals: [ reveal( { open: true } ) ] };
	const run = async ( copy ) => {
		const seen = [];
		const said = [];
		const views = openedViews( { surface, roots: ROOTS, say: ( l ) => said.push( l ) } );
		const round = async () => {
			const [ draft, first ] = [ await tab( DRAFT ), await tab( copy ) ];
			const tabs = [ first ];
			await views.states( { draft, live: first, turn: 0, again: async () => tabs[ tabs.push( await tab( copy ) ) - 1 ], shown } );
			await Promise.all( [ draft, ...tabs ].map( ( t ) => t.close() ) );
		};
		const shown = async ( pages ) => seen.push( [ pages.view, pages.only, await pages.draft.locator( 'aside' ).count(), await pages.live.locator( 'aside:visible' ).count() ] );
		await round();
		await round();
		return { seen, said };
	};
	const open = await run( COPY );
	assert.deepEqual( open.seen, Array( 2 ).fill( [ 'opened {"open":true}', [ 'cr-ref-drawer' ], 1, 1 ] ) );
	const shut = await run( COPY.replace( "'go' === e.target.id", 'false' ) );
	assert.deepEqual( shut.seen, [] );
	assert.equal( shut.said.length, 1 );
	assert.match( shut.said[ 0 ], /no control of the copy draws cr-ref-drawer/ );
} );

test( 'two states whose names are cut to the same text keep their views apart', async () => {
	const long = 'x'.repeat( 100 );
	const surface = { pairs: [], reveals: [ reveal( { cat: long, open: true } ), reveal( { cat: long, note: true, other: true } ) ] };
	const roots = [ ...ROOTS, { key: 'cr-ref-note', block: 'sgs/text', draft: { tpl: 'Root/4#0' }, live: '.cr-ref-note' } ];
	const draft = await tab( DRAFT );
	const copy = () => tab( COPY.replace( '<script>', '<button aria-controls="note" onclick="document.getElementById(\'note\').hidden = false">More</button><p id="note" class="cr-ref-note" hidden>Saved</p><script>' ) );
	const tabs = [ await copy() ];
	const seen = [];
	await openedViews( { surface, roots } ).states( { draft, live: tabs[ 0 ], turn: 0, again: async () => tabs[ tabs.push( await copy() ) - 1 ], shown: async ( pages ) => seen.push( pages.view ) } );
	assert.equal( seen.length, 2 );
	assert.equal( new Set( seen ).size, 2, seen.join() );
	await Promise.all( [ draft, ...tabs ].map( ( x ) => x.close() ) );
} );

test( 'a pair shown only after a press is a block of the pass', () => {
	const surface = { pairs: [ { ref: 'cr-ref-a', tpl: 'Root/9#0', reveal: reveal( { open: true } ) } ] };
	assert.deepEqual( rootsOf( surface, { 'cr-ref-a': { block: 'sgs/text' } } ).map( ( r ) => [ r.key, r.reveal ] ), [ [ 'cr-ref-a', true ] ] );
} );

test( 'a pair shown only after a press takes nothing from the block round it while the draft does not draw it', async () => {
	const run = async ( finder ) => {
		const draft = await tab( '<body style="margin:0"><style>p{margin:0}.tip{letter-spacing:2px}</style><div class="box"><p class="tip">Nothing here yet</p></div></body>' );
		const live = await tab( '<body style="margin:0"><style>p{margin:0}</style><div class="box"><div class="cr-ref-note"><p class="tip">Nothing here yet</p></div></div></body>' );
		const rules = [];
		await closeSpaces( { draft, live, roots: [ { key: 'box', draft: '.box', live: '.box' }, { key: 'note', reveal: true, draft: finder, live: '.cr-ref-note' } ], rules } );
		await Promise.all( [ draft.close(), live.close() ] );
		return rules.map( ( r ) => `${ r.key } ${ ruleText( r ) }` );
	};
	assert.deepEqual( await run( { tpl: 'Root/7#0' } ), [ 'box > div .tip{letter-spacing:2px}' ] );
	assert.deepEqual( await run( '.box' ).then( ( all ) => all.filter( ( r ) => r.startsWith( 'box ' ) ) ), [] );
} );

test( 'the words an empty view takes are drawn in it, the link as the block prints it', async () => {
	const live = await tab( '<div class="cr-ref-f"><div class="sgs-accordion__empty">Nothing matches that yet.</div></div>' );
	const roots = [ { key: 'f', live: '.cr-ref-f', empty: { part: '.sgs-accordion__empty', message: 'filterEmptyMessage', link: 'filterEmptyLink' } } ];
	await writeWords( live, { f: [ { attr: 'filterEmptyMessage', value: 'No frames.' }, { attr: 'filterEmptyLink', value: { url: '/shop/', label: 'Clear' } } ] }, roots );
	assert.equal( await live.locator( '.sgs-accordion__empty' ).innerHTML(), 'No frames. <a class="sgs-accordion__empty-link" href="/shop/">Clear</a>' );
	await live.close();
} );

test( 'only the account surface is signed into, only on a local copy, and no login is printed', async () => {
	assert.equal( signInOf( 'shop', { envFile: 'f', envKey: 'K' } ), null );
	const rows = [ { route: 'Account.dc.html', postType: 'page', parts: [ { owner: 'woocommerce', draftId: 'SignIn.dc.html#x' } ] } ];
	assert.deepEqual( signInOf( 'my-account', { envFile: 'f', envKey: 'K', draftIndex: 'Account.dc.html' }, rows ), { envFile: 'f', envKey: 'K', file: 'SignIn.dc.html' } );
	const live = await tab( '<body class="page"></body>' );
	const env = () => assert.fail( 'the login is not read' );
	const surface = { signIn: { envFile: 'f', envKey: 'K' }, cfg: { live: { url: 'https://shop.example.com/my-account/' } } };
	assert.equal( await signBothIn( { live, surface, env } ), 'only a local copy is signed into' );
	await live.setContent( '<body class="woocommerce-account logged-in"></body>' );
	assert.equal( await signBothIn( { live, surface, env } ), '', 'a tab already signed in asks for nothing' );
	await live.close();
} );

test( 'a part no control draws does not shut what a press opened, and the presses stop', async () => {
	const live = await tab( COPY.replace( '</script>', "document.addEventListener('keydown', (e) => { if ('Escape' === e.key) document.getElementById('drawer').hidden = true; });</script>" )
		.replace( '<button id="other">Sort</button>', '<button>Sort</button>'.repeat( 9 ) + '<div class="cr-ref-none" hidden></div>' ) );
	assert.equal( await pressOpen( live, [ '.cr-ref-drawer', '.cr-ref-none' ], { wait: 20 } ), true );
	assert.equal( await live.locator( '#drawer:visible' ).count(), 1 );
	assert.equal( await live.evaluate( () => window.pressed.filter( ( p ) => 'Sort' === p ).length ), 6, 'three controls, each pressed and put back' );
	await live.close();
} );

test( 'a later round opens only the states a rule stands in', async () => {
	const views = openedViews( { surface: { pairs: [], reveals: [ reveal( { open: true } ) ] }, roots: ROOTS } );
	const draft = await tab( DRAFT );
	const used = await views.states( { draft, live: null, turn: 0, shown: () => assert.fail( 'not shown' ), wanted: () => false } );
	await draft.close();
	assert.equal( used, false, 'the copy tab is left as it was' );
} );

test( 'two states read one after the other load the copy tab anew between them, the draft put back', async () => {
	const DRAFT2 = DRAFT.replace( "(logic.state.note ? '<p data-dc-tpl=\"4\">Saved</p>' : '')", "(logic.state.note ? '<em data-dc-tpl=\"4\">Saved</em>' : '')" );
	const COPY2 = COPY.replace( '<script>', '<button id="n" class="cr-ref-note-go" aria-controls="note" aria-expanded="false">Note</button><p id="note" class="cr-ref-note" hidden>Saved</p><script>document.addEventListener( "click", ( e ) => { "n" === e.target.id && ( document.getElementById( "note" ).hidden = false ); } );</script><script>' );
	const roots = [ ...ROOTS, { key: 'cr-ref-note', block: 'sgs/text', draft: { tpl: 'Root/4#0' }, live: '.cr-ref-note' } ];
	const views = openedViews( { surface: { pairs: [], reveals: [ reveal( { open: true } ), reveal( { note: true } ) ] }, roots } );
	const [ draft, live ] = [ await tab( DRAFT2 ), await tab( COPY2 ) ];
	const tabs = [ live ];
	const seen = [];
	await views.states( { draft, live, turn: 0, again: async () => tabs[ tabs.push( await tab( COPY2 ) ) - 1 ], shown: async ( pages ) => seen.push( [ pages.only, await pages.draft.locator( 'aside,em' ).count(), tabs.indexOf( pages.live ) ] ) } );
	await Promise.all( [ draft, ...tabs ].map( ( t ) => t.close() ) );
	assert.equal( seen.length, 2 );
	assert.deepEqual( seen.map( ( s ) => [ s[ 1 ], s[ 2 ] ] ), [ [ 1, 0 ], [ 1, 1 ] ] );
} );
