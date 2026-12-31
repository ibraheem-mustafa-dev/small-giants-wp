// The inventory half of tests/skeleton-reveal-reach.test.mjs (slow: each width settles every state): readInventory passes `reach` and
// the caller's settle through to the reveal reading, and the real Eye Care draft's lens flow is read through the same path.
// R150 and R162 (EC-LF-03, EC-LF-11): a state-opened surface is read in the states its step and panel records reach. The lens
// flow's records name their state by a path into one object (`lens.step`, `lens.rxMode`), which no state key names, and give
// a setState call; the inventory read only the opening step, so the Back of the second step and the prescription grid of the last
// were never read. lib/skeleton-reveal.mjs::discoverReveals with `reach` runs each record's calls, keeps the keys they changed
// as the state, and keeps a state only when the root shows an element the opening state does not; `ready` marks the root again
// when the draft draws it anew. The pure half: lib/surface-state-records.mjs. A fake draft stands in for the runtime (a host with
// a logic object, elements with `data-dc-tpl`); the last test reads the real Eye Care draft when its server is up (skipped when it is not).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { discoverReveals } from '../lib/skeleton-reveal.mjs';
import { stateRecordsIn } from '../lib/surface-state-records.mjs';
import { readInventory } from '../lib/skeleton-inventory.mjs';
import { reachDraftState } from '../lib/intake-state.mjs';
import { readOpened } from '../lib/intake-skeletons.mjs';

// The flow: step 0 asks, every later step has Back, the last step's typed mode draws six number inputs; the root element is made
// anew on every state change (so a mark put on it is lost, as the lens modal's is).
const PAGE = `<!doctype html><html><body><div class="sc-host" data-sc-name="Root"><div id="holder"></div></div><script>
const host = document.querySelector('.sc-host');
const holder = document.getElementById('holder');
const logic = { state: { lens: { open: true, step: 0, rxMode: 'later' }, w: 1440, other: 0, bag: [] }, setState(p) { Object.assign(this.state, p); draw(); } };
host['__reactFiber$t'] = { stateNode: { logic, __name: 'Root' }, return: null };
const el = (tag, tpl, text) => { const e = document.createElement(tag); e.setAttribute('data-dc-tpl', tpl); if (text) e.textContent = text; return e; };
window.__dcAnnotatedTemplate = () => '';
window.__dcRootName = () => 'Root';
window.MM = { cart: { add(x) { logic.state.bag.push(x); } } };
function draw() {
  const root = el('div', '1');
  root.id = 'surface';
  const L = logic.state.lens;
  if (L.step === 0) root.append(el('h2', '2', 'What is it for?'), el('button', '3', 'Distance'));
  else root.append(el('h2', '4', 'Step ' + (L.step + 1)), el('button', '9', 'Back'));
  if (L.step === 3 && L.rxMode === 'type') ['rs', 'rc', 'ra', 'ls', 'lc', 'la'].forEach((k) => { const i = el('input', '11'); i.setAttribute('aria-label', k); root.append(i); });
  holder.replaceChildren(root);
}
draw();
</script></body></html>`;
const STEP = ( n, extra = '' ) => `L.setState({lens:{...L.state.lens, open:true, step:${ n }${ extra }}})`;
const rec = ( id, name, how, kind = 'form-step', parent = 'S-1', extra = {} ) => ( { id, dc: 'Root', kind, parent, name, states: [ { name, state_keys: { [ 'lens.step' ]: 1 }, how_to_reach: how, ...extra } ] } );
const RECORDS = [
	rec( 'S-2', 'step 1', STEP( 1 ) ),
	rec( 'S-3', 'step 3 typed', STEP( 3, ", rxMode:'type'" ), 'panel' ),
];
const MARK = '[data-root]';
const ready = ( page ) => () => page.evaluate( () => document.getElementById( 'surface' )?.setAttribute( 'data-root', '' ) );

let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( async () => {
	await browser?.close();
} );
const open = async ( html = PAGE ) => {
	const page = await browser.newPage();
	await page.setContent( html );
	await ready( page )();
	return page;
};
const recordsOf = ( page ) => page.evaluate( () => [ ...document.querySelectorAll( '[data-root], [data-root] [data-dc-tpl]' ) ].map( ( e ) => ( { key: `Root/${ e.dataset.dcTpl }#${ [ ...document.querySelectorAll( `[data-dc-tpl="${ e.dataset.dcTpl }"]` ) ].indexOf( e ) }`, tag: e.localName, words: e.textContent.trim(), allText: e.textContent.trim(), parentKey: null, depth: 0 } ) ) );

test( 'readInventory with a reveal that reaches reads the states: its records carry the state that shows them, through the caller\'s settle', async () => {
	const page = await open();
	const inv = await readInventory( { page, root: MARK, settle: ready( page ), shotsDir: null, reveal: { records: RECORDS, reach: true } } );
	assert.ok( inv.revealed.some( ( r ) => 'Back' === r.words && 1 === r.reveal.keys.lens.step ) );
	assert.equal( inv.revealed.filter( ( r ) => 'input' === r.tag && 3 === r.reveal.keys.lens.step ).length, 6 );
	assert.ok( inv.elements.every( ( r ) => ! r.reveal ) );
	// Control: with no reveal, or a reveal that does not reach, the inventory holds the opening state alone.
	assert.equal( ( await readInventory( { page, root: MARK, settle: ready( page ), shotsDir: null } ) ).revealed, undefined );
	assert.equal( ( await readInventory( { page, root: MARK, settle: ready( page ), shotsDir: null, reveal: { records: RECORDS } } ) ).revealed, undefined );
	await page.close();
} );

// A surface two openers open, each bounded to its own widths: the wide one names the step it opens at, the narrow one does not. The
// opener belongs to arriving at a width; repeated while a step is being read it would put the surface back at the opening step.
const WIDE = { via: 'reach', state: 'open, wide', bounds: [ { key: 'w', min: 768, max: null } ], calls: [ { ident: 'L', args: '{lens:{...L.state.lens, open:true, step:0}, w:1400}' } ] };
const NARROW = { via: 'reach', state: 'open, narrow', bounds: [ { key: 'w', min: null, max: 767 } ], calls: [ { ident: 'L', args: '{lens:{...L.state.lens, open:true}, w:375}' } ] };
const SURFACE = { id: 'S-1', slug: 'flow', kind: 'modal', component: 'Root', rootTpl: '1', selector: '[data-sgs-skeleton-root="flow"]' };
async function readFlow( { html = PAGE, opener = WIDE, ways = { 375: NARROW } } = {} ) {
	const folder = fs.mkdtempSync( path.join( os.tmpdir(), 'sgs-reveal-flow-' ) );
	const page = await open( html );
	try {
		fs.writeFileSync( path.join( folder, 'surfaces.json' ), JSON.stringify( { records: [ { id: 'S-1', dc: 'Root', kind: 'modal', name: 'flow', states: [] }, ...RECORDS ] } ) );
		return await readOpened( { page }, SURFACE, () => page.waitForTimeout( 60 ), { opener, ways, readAt: {} }, null, folder );
	} finally {
		await page.close();
		fs.rmSync( folder, { recursive: true, force: true } );
	}
}
// The widths a revealed record has a box at, by the record's step.
const widthsAt = ( inv, words, step ) => [ 375, 768, 1440 ].filter( ( w ) => inv.revealed.some( ( r ) => words === r.words && step === r.reveal.keys.lens?.step && r.box?.[ w ] ) );

test( 'MUST FAIL: a later step is read as itself at every width, also where the opener names the step the surface opens at', async () => {
	const inv = await readFlow();
	assert.deepEqual( [ widthsAt( inv, 'Step 2', 1 ), widthsAt( inv, 'Step 4', 3 ) ], [ [ 375, 768, 1440 ], [ 375, 768, 1440 ] ] );
	assert.ok( inv.elements.some( ( r ) => 'What is it for?' === r.words && [ 375, 768, 1440 ].every( ( w ) => r.box?.[ w ] ) ), 'the opening read stays the first step' );
} );

test( 'a state that takes the surface away has it opened again, and the read does not stop', async () => {
	// Step 1 draws nothing, so its root is gone: the opener runs again; step 3 is still read at every width.
	const inv = await readFlow( { html: PAGE.replace( "const root = el('div', '1');", "holder.replaceChildren(); if (logic.state.lens.step === 1) return; const root = el('div', '1');" ), ways: {} } );
	assert.deepEqual( widthsAt( inv, 'Step 4', 3 ), [ 375, 768, 1440 ] );
} );

// The real draft: skipped when the draft server is not up (compare-sites.sh start serves it).
const DRAFT = 'http://localhost:5393/Eye%20Care%20Birmingham.dc.html';
const draftUp = await fetch( DRAFT ).then( ( r ) => r.ok, () => false );
const HANDOFF = path.join( fileURLToPath( import.meta.url ), '../../../../sites/eye-care-ward-end/handoff' );

test( 'the Eye Care lens flow: the records below the lens configurator reach the steps with Back and the typed prescription grid', { skip: ! draftUp || ! fs.existsSync( HANDOFF ) }, async () => {
	const lens = JSON.parse( fs.readFileSync( path.join( HANDOFF, 'surfaces.json' ), 'utf8' ) ).records.find( ( r ) => 'modal' === r.kind && 'Lens configurator' === r.name );
	const records = stateRecordsIn( HANDOFF, lens.id );
	assert.ok( records.length >= 6, `${ records.length } step and panel records below the lens configurator` );
	const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
	await page.goto( DRAFT, { timeout: 180000 } );
	await page.waitForTimeout( 2500 );
	const mark = () => page.evaluate( ( tpl ) => document.querySelector( `[data-dc-tpl="${ tpl }"]` )?.setAttribute( 'data-sgs-skeleton-root', 'lens' ), lens.template_tpl_id );
	await reachDraftState( page, { component: lens.dc, calls: [ { ident: 'L', args: '{lens:{...L.state.lens, open:true, step:0}}' } ] } );
	await page.waitForTimeout( 800 );
	await mark();
	const root = '[data-sgs-skeleton-root="lens"]';
	const states = await discoverReveals( page, { root, records, reach: true, ready: async () => {
		await page.evaluate( () => document.querySelector( '[data-sgs-skeleton-root="lens"]' ) || 0 );
		await mark();
	} } );
	const steps = states.map( ( s ) => s.keys.lens?.step );
	assert.ok( [ 1, 2, 3 ].every( ( n ) => steps.includes( n ) ), `the steps reached: ${ steps }` );
	assert.ok( states.some( ( s ) => 'type' === s.keys.lens?.rxMode && 3 === s.keys.lens.step ), 'the typed prescription panel' );
	await page.close();
} );
