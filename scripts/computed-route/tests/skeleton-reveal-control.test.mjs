// A button a draft shows only once a choice is made, where making the choice moves to the next step (so it is met again only by
// stepping back), reaches the inventory's states (Spec 48 FR-48-6): without it the control's look is never read.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { discoverReveals, probeToggles } from '../lib/skeleton-reveal.mjs';

// Three steps: a pick moves on at once; Continue shows on an earlier step that already holds a pick; Add shows on the last.
const PAGE = `<!doctype html><html><body><div class="sc-host" data-sc-name="Root"><main data-dc-tpl="1"></main></div><script>
const host = document.querySelector('.sc-host');
const main = document.querySelector('main');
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
  let main = host.querySelector('main') || host.appendChild(el('main', '1', ''));
  main.replaceChildren(el('button', '10', 'Close', () => logic.setState({ open: false })), el('button', '20', 'Pick', () => logic.setState({ pick: 'one' })));
}
draw();
document.querySelector('main').setAttribute('data-mark', '');
</script></body></html>`;

let browser;
before( async () => ( browser = await chromium.launch() ) );
after( async () => browser.close() );

test( 'MUST FAIL: a button shown only on a step stepped back to is read in a state of its own', async () => {
	const page = await browser.newPage();
	await page.setContent( PAGE );
	const records = [ { dc: 'Root', states: [ { name: 'Step two', state_keys: { step: 1, a: 'one' } }, { name: 'Result', state_keys: { step: 2, a: 'one', b: 'two' } } ] } ];
	const states = await discoverReveals( page, { root: 'main', records } );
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
