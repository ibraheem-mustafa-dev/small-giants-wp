// The opened views of Apply's last pass (lib/apply-space-states.mjs): which recorded states are opened, the control that opens one on
// the copy, what is never pressed, the words an empty view is read with, and where a login is used.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chooseStates, openedViews, pressOpen, signBothIn, signInOf, writeWords } from '../lib/apply-space-states.mjs';
import { rootsOf } from '../lib/apply-space.mjs';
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
		const pair = async ( work ) => {
			const [ draft, live ] = [ await tab( DRAFT ), await tab( copy ) ];
			await work( draft, live, 0 );
			await draft.close();
			await live.close();
		};
		const shown = async ( pages ) => seen.push( [ pages.view, pages.only, await pages.draft.locator( 'aside' ).count(), await pages.live.locator( 'aside:visible' ).count() ] );
		await views( { pair, shown } );
		await views( { pair, shown } );
		return { seen, said };
	};
	const open = await run( COPY );
	assert.deepEqual( open.seen, Array( 2 ).fill( [ 'opened {"open":true}', [ 'cr-ref-drawer' ], 1, 1 ] ) );
	const shut = await run( COPY.replace( "'go' === e.target.id", 'false' ) );
	assert.deepEqual( shut.seen, [] );
	assert.equal( shut.said.length, 1 );
	assert.match( shut.said[ 0 ], /no control of the copy draws cr-ref-drawer/ );
} );

test( 'a pair shown only after a press is a block of the pass', () => {
	const surface = { pairs: [ { ref: 'cr-ref-a', tpl: 'Root/9#0', reveal: reveal( { open: true } ) } ] };
	assert.deepEqual( rootsOf( surface, { 'cr-ref-a': { block: 'sgs/text' } } ).map( ( r ) => r.key ), [ 'cr-ref-a' ] );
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
	const pair = async ( work ) => {
		const draft = await tab( DRAFT );
		await work( draft, null, 0 );
		await draft.close();
	};
	let opened = 0;
	await views( { pair: async ( work ) => ( opened++, await pair( work ) ), shown: () => assert.fail( 'not shown' ), wanted: () => false } );
	assert.equal( opened, 1, 'only the pair that chooses the states' );
} );
