// A button a draft shows only once a choice is made, where making the choice moves to the next step (so it is met again only by
// stepping back), reaches the inventory's states (Spec 48 FR-48-6): without it the control's look is never read.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { discoverReveals, probeToggles } from '../lib/skeleton-reveal.mjs';
import { holdNavigation, readInventory } from '../lib/skeleton-inventory.mjs';

// Three steps: a pick moves on at once; Continue shows on an earlier step that already holds a pick; Add shows on the last.
const PAGE = `<!doctype html><html><body><div class="sc-host" data-sc-name="Root"><div role="dialog" data-dc-tpl="1"></div></div><script>
const host = document.querySelector('.sc-host');
const main = host.querySelector('[role=dialog]');
const logic = { state: { step: 0, a: null, b: null }, setState(p) { Object.assign(this.state, p); draw(); } };
host['__reactFiber$t'] = { stateNode: { logic, __name: 'Root' }, return: null };
const el = (tag, tpl, text, onClick) => { const e = document.createElement(tag); e.setAttribute('data-dc-tpl', tpl); e.textContent = text; if (onClick) { e['__reactProps$t'] = { onClick }; e.addEventListener('click', onClick); } return e; };
function draw() {
  const { step, a, b } = logic.state;
  const out = [el('h1', '2', 'Step ' + step)];
  if (step === 0) out.push(el('button', '10', 'One', () => logic.setState({ step: 1, a: 'one' })));
  if (step === 1) out.push(el('button', '20', 'Two', () => logic.setState({ step: 2, b: 'two' })));
  if (step === 2) out.push(el('p', '30', 'Summary'), el('button', '40', 'Add', () => {}));
  if (step > 0) out.push(el('button', '50', 'Back', () => logic.setState({ step: step - 1 })));
  if ((step === 0 && a) || (step === 1 && b)) out.push(el('button', '60', 'Continue', () => logic.setState({ step: step + 1 })));
  main.replaceChildren(...out);
}
draw();
</script></body></html>`;

// A dialog whose first control closes it: putting the state back draws a new root, without the mark the reader put on the old one.
const DIALOG = `<!doctype html><html><body><div class="sc-host" data-sc-name="Root"></div><script>
const host = document.querySelector('.sc-host');
const logic = { state: { open: true, pick: null }, setState(p) { Object.assign(this.state, p); draw(); } };
host['__reactFiber$t'] = { stateNode: { logic, __name: 'Root' }, return: null };
const el = (tag, tpl, text, onClick) => { const e = document.createElement(tag); e.setAttribute('data-dc-tpl', tpl); e.textContent = text; if (onClick) { e['__reactProps$t'] = { onClick }; } return e; };
// As React does, one listener on the document: a button that has left the page hears nothing.
document.addEventListener('click', (e) => e.target.__reactProps$t?.onClick());
function draw() {
  if (!logic.state.open) return host.replaceChildren();
  let main = host.querySelector('[data-dc-tpl="1"]') || host.appendChild(el('div', '1', ''));
  main.replaceChildren(el('button', '10', 'Close', () => logic.setState({ open: false })), el('button', '20', 'Pick', () => logic.setState({ pick: 'one' })));
}
draw();
host.querySelector('[data-dc-tpl="1"]').setAttribute('data-mark', '');
</script></body></html>`;

// A two-step dialog that forgets its step when closed: opened again it starts at step one, as a dialog drawn afresh does.
// `?gone` draws nothing when opened again.
const STEPS = `<!doctype html><html><body><div class="sc-host" data-sc-name="Root"></div><script>
const host = document.querySelector('.sc-host');
let closed = false;
let gone = false;
const logic = { state: { open: true, step: 1, pick: null }, setState(p) { Object.assign(this.state, p); draw(); } };
host['__reactFiber$t'] = { stateNode: { logic, __name: 'Root' }, return: null };
const el = (tag, tpl, text, onClick) => { const e = document.createElement(tag); e.setAttribute('data-dc-tpl', tpl); e.textContent = text; if (onClick) { e['__reactProps$t'] = { onClick }; } return e; };
document.addEventListener('click', (e) => e.target.__reactProps$t?.onClick());
window.__dcAnnotatedTemplate = () => '';
window.__dcRootName = () => 'Root';
function draw() {
  if (!logic.state.open) { closed = true; return host.replaceChildren(); }
  if (closed && gone) return;
  // Opened again, it starts at step one.
  if (closed) { closed = false; logic.state.step = 1; }
  let main = host.querySelector('[data-dc-tpl="1"]') || host.appendChild(el('div', '1', ''));
  const inner = logic.state.step === 1 ? [el('button', '20', 'Next', () => logic.setState({ step: 2 })), el('button', '30', 'Help', () => logic.setState({ pick: 'help' }))]
    : [el('button', '40', 'Pay', () => logic.setState({ pick: 'pay' })), el('button', '50', 'Back', () => logic.setState({ step: 1 }))];
  main.replaceChildren(el('button', '10', 'Close', () => logic.setState({ open: false })), ...inner);
}
draw();
const start = (at, lose) => { logic.state.open = true; logic.state.step = at; closed = false; gone = lose; draw(); host.querySelector('[data-dc-tpl="1"]').setAttribute('data-mark', ''); };
</script></body></html>`;

const walk = async ( at, lose ) => {
	const page = await browser.newPage();
	await page.setContent( STEPS );
	await page.evaluate( `start(${ at }, ${ lose })` );
	const out = await page.evaluate( probeToggles, { rootSelector: '[data-mark]', max: 10 } );
	await page.close();
	return out;
};

let browser;
before( async () => ( browser = await chromium.launch() ) );
after( async () => browser.close() );

test( 'MUST FAIL: a button shown only on a step stepped back to is read in a state of its own', async () => {
	const page = await browser.newPage();
	await page.setContent( PAGE );
	const records = [ { dc: 'Root', states: [ { name: 'Step two', state_keys: { step: 1, a: 'one' } }, { name: 'Result', state_keys: { step: 2, a: 'one', b: 'two' } } ] } ];
	const states = await discoverReveals( page, { root: '[role=dialog]', records } );
	const shows = states.filter( ( s ) => 'control' === s.source );
	assert.equal( shows.length, 1, 'one state for the one unread button' );
	assert.deepEqual( shows[ 0 ].keys, { step: 0, a: 'one' }, 'Back from step two, its pick kept' );
	assert.ok( ! shows[ 0 ].of, 'it replaces what the parent shows' );
	assert.equal( await page.textContent( 'h1' ), 'Step 0', 'the page is back in its opening state' );
	await page.close();
} );

test( 'MUST FAIL: the controls after one that closes the root are still clicked', async () => {
	const page = await browser.newPage();
	await page.setContent( DIALOG );
	const { toggles } = await page.evaluate( probeToggles, { rootSelector: '[data-mark]', max: 10 } );
	assert.deepEqual( toggles.map( ( t ) => t.label ), [ 'Close', 'Pick' ] );
	await page.close();
} );

test( 'a dialog that starts again at step one still has its later controls clicked, and none is named', async () => {
	const { toggles, unreached } = await walk( 1, false );
	assert.deepEqual( toggles.map( ( t ) => t.label ), [ 'Close', 'Next', 'Help' ] );
	assert.deepEqual( unreached, [] );
} );

test( 'MUST FAIL: the controls of a later step a reopened dialog no longer shows are named as not reached', async () => {
	const { unreached } = await walk( 2, false );
	assert.deepEqual( unreached, [ '"Pay" (after "Close" closed the surface)', '"Back" (after "Close" closed the surface)' ] );
} );

test( 'MUST FAIL: a root that is not drawn again is reported in the reading, naming the click and the controls', async () => {
	assert.equal( ( await walk( 1, true ) ).unreached.length, 2 );
	const page = await browser.newPage();
	await page.setContent( STEPS );
	await page.evaluate( 'start(1, true)' );
	const inventory = await readInventory( { page, root: '[data-mark]', url: 'about:blank', shotsDir: null, settle: async () => page.evaluate( 'start(1, true)' ), reveal: { records: [] } } );
	assert.ok( inventory.checks.unreached.includes( '"Help" (after "Close" closed the surface)' ), JSON.stringify( inventory.checks.unreached ) );
	await page.close();
} );

test( 'MUST FAIL: a clicked control sends nothing to another host', async ( t ) => {
	const got = [];
	const listen = ( onRequest ) => new Promise( ( r ) => {
		const server = createServer( onRequest ).listen( 0, '127.0.0.1', () => r( { server, url: `http://127.0.0.1:${ server.address().port }` } ) );
	} );
	const other = await listen( ( req, res ) => {
		got.push( `${ req.method } ${ req.url }` );
		res.writeHead( 200, { 'access-control-allow-origin': '*' } ).end( 'x' );
	} );
	const own = await listen( ( req, res ) => res.writeHead( 200, { 'content-type': 'text/html' } ).end( `<!doctype html><button>Send</button><script>
document.querySelector('button').onclick = () => Promise.allSettled([ fetch('${ other.url }/order', { method: 'POST', body: 'x' }), fetch('${ other.url }/read'), Promise.resolve(navigator.sendBeacon('${ other.url }/beacon', 'x')) ]);
</script>` ) );
	const page = await browser.newPage();
	// Closed whether or not an assertion fails, so a failing run ends instead of waiting on an open server.
	t.after( async () => {
		await page.close();
		for ( const { server } of [ own, other ] ) {
			server.closeAllConnections();
			server.close();
		}
	} );
	await page.goto( own.url );
	const held = { count: 0 };
	await holdNavigation( page, async () => {
		await page.click( 'button' );
		await page.waitForTimeout( 500 );
	}, held );
	assert.deepEqual( got, [] );
	assert.ok( held.count >= 3, String( held.count ) );
} );

// The same draft as the page's own content: the button, the step and the close are inside <main>.
test( 'a page\'s own content keeps no state for a button met by stepping back', async () => {
	const page = await browser.newPage();
	await page.setContent( PAGE.replace( '<div role="dialog" data-dc-tpl="1"></div>', '<main role="dialog" data-dc-tpl="1"></main>' ) );
	const records = [ { dc: 'Root', states: [ { name: 'Step two', state_keys: { step: 1, a: 'one' } } ] } ];
	const states = await discoverReveals( page, { root: 'main', records } );
	assert.equal( states.filter( ( s ) => 'control' === s.source ).length, 0 );
	await page.close();
} );

test( 'MUST FAIL: a page a click redraws is walked no further, and its other controls are named together', async () => {
	const page = await browser.newPage();
	await page.setContent( DIALOG.replace( "el('div', '1', '')", "el('main', '1', '')" ) );
	const { toggles, unreached } = await page.evaluate( probeToggles, { rootSelector: '[data-mark]', max: 10 } );
	assert.deepEqual( toggles.map( ( t ) => t.label ), [ 'Close' ] );
	assert.deepEqual( unreached, [ '"Pick" (after "Close" redrew the page)' ] );
	await page.close();
} );
