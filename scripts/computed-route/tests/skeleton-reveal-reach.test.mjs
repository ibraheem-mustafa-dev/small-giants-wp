// R150 and R162 (EC-LF-03, EC-LF-11): a state-opened surface is read in the states its step and panel records reach. The lens
// flow's records name their state by a path into one object (`lens.step`, `lens.rxMode`), which no state key names, and give
// a setState call; the inventory read only the opening step, so the Back of the second step and the prescription grid of the last
// were never read. lib/skeleton-reveal.mjs::discoverReveals with `reach` runs each record's calls, keeps the keys they changed
// as the state, and keeps a state only when the root shows an element the opening state does not; `ready` marks the root again
// when the draft draws it anew. The pure half: lib/surface-state-records.mjs. A fake draft stands in for the runtime (a host with
// a logic object, elements with `data-dc-tpl`); tests/skeleton-reveal-reach-inventory.test.mjs reads through readInventory and the real Eye Care draft.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { discoverReveals, readReveals } from '../lib/skeleton-reveal.mjs';
import { stateRecordsOf, stateRecordsIn, revealFor, REVEAL_KINDS } from '../lib/surface-state-records.mjs';
import { draftStateChanges, snapshotDraftState, reachDraftState } from '../lib/intake-state.mjs';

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

test( 'MUST FAIL: reach reads the states a record\'s setState calls reach (a dotted state key names none), and readReveals adds the Back and the grid', async () => {
	const page = await open();
	const states = await discoverReveals( page, { root: MARK, records: RECORDS, reach: true, ready: ready( page ) } );
	assert.deepEqual( states.map( ( s ) => [ s.source, s.label, s.keys.lens.step, s.keys.lens.rxMode ] ), [ [ 'reach', 'step 1', 1, 'later' ], [ 'reach', 'step 3 typed', 3, 'type' ] ] );
	assert.equal( await page.evaluate( () => JSON.stringify( document.getElementById( 'surface' ) && window.eval( 'logic.state.lens' ) ) ), '{"open":true,"step":0,"rxMode":"later"}', 'the page is back in its opening state' );
	const base = await recordsOf( page );
	const merged = await readReveals( { page, states, read: () => recordsOf( page ), base, ready: ready( page ) } );
	const shown = merged.filter( ( r ) => r.reveal );
	assert.ok( shown.some( ( r ) => 'Back' === r.words && 1 === r.reveal.keys.lens.step ), 'the Back of the second step' );
	assert.equal( shown.filter( ( r ) => 'input' === r.tag && 3 === r.reveal.keys.lens.step ).length, 6, 'the six prescription inputs of the typed panel' );
	assert.ok( base.every( ( b ) => merged.includes( b ) ), 'the opening records are untouched' );
	assert.equal( ( await recordsOf( page ) ).length, base.length, 'the root is findable again once the states are read, for the reads that follow' );
	await page.close();
} );

test( 'negative controls: without reach no state is found; without ready the remade root is lost and nothing is found', async () => {
	const page = await open();
	assert.deepEqual( await discoverReveals( page, { root: MARK, records: RECORDS, ready: ready( page ) } ), [], 'a dotted key is no state key, so without reach the records give nothing (the way the inventory was read before)' );
	assert.deepEqual( await discoverReveals( page, { root: MARK, records: RECORDS, reach: true } ), [], 'a root the draft draws anew has no mark until the caller marks it' );
	await page.close();
} );

test( 'a way is never run when it has a store call or changes a width or route key; one that shows nothing new is no state', async () => {
	const page = await open();
	const records = [
		rec( 'S-2', 'with a width', `L.setState({lens:{...L.state.lens, step:1}, w:375})` ),
		rec( 'S-3', 'with a store call', `MM.cart.add({"id":4}); ${ STEP( 2 ) }` ),
		rec( 'S-5', 'the opening state again', STEP( 0 ) ),
		rec( 'S-6', 'changes something no element shows', 'L.setState({other:1})' ),
	];
	const states = await discoverReveals( page, { root: MARK, records, reach: true, ready: ready( page ) } );
	assert.deepEqual( states.map( ( s ) => s.label ), [], JSON.stringify( states.map( ( s ) => s.label ) ) );
	assert.equal( await page.evaluate( () => window.eval( 'logic.state.bag.length' ) ), 0, 'the store call never ran' );
	// Control: the same page with the plain step record finds it.
	assert.equal( ( await discoverReveals( page, { root: MARK, records: [ rec( 'S-7', 'plain', STEP( 2 ) ) ], reach: true, ready: ready( page ) } ) ).length, 1 );
	await page.close();
} );

test( 'draftStateChanges lists the keys changed since the snapshot as a plain copy, and nothing when none changed', async () => {
	const page = await open();
	await snapshotDraftState( page, 'x' );
	assert.deepEqual( await draftStateChanges( page, { component: 'Root', slot: 'x' } ), [] );
	await reachDraftState( page, { component: 'Root', calls: [ { ident: 'L', args: '{other:2, lens:{...L.state.lens, step:1}}' } ] } );
	assert.deepEqual( await draftStateChanges( page, { component: 'Root', slot: 'x' } ), [ { lens: { open: true, step: 1, rxMode: 'later' }, other: 2 } ] );
	await page.close();
} );

test( 'stateRecordsOf takes the step and panel records below a surface, at any depth, and nothing else', () => {
	const recs = [
		{ id: 'S-1', kind: 'modal', parent: 'S-0' }, { id: 'S-2', kind: 'form-step', parent: 'S-1' }, { id: 'S-3', kind: 'panel', parent: 'S-2' },
		{ id: 'S-4', kind: 'accordion', parent: 'S-1' }, { id: 'S-5', kind: 'form-step', parent: 'S-9' }, { id: 'S-9', kind: 'modal', parent: 'S-0' },
		{ id: 'S-6', kind: 'form-step', parent: 'S-7' }, { id: 'S-7', kind: 'panel', parent: 'S-6' },
	];
	assert.deepEqual( stateRecordsOf( recs, 'S-1' ).map( ( r ) => r.id ), [ 'S-2', 'S-3' ] );
	assert.deepEqual( stateRecordsOf( recs, 'S-9' ).map( ( r ) => r.id ), [ 'S-5' ], 'the records of another surface are its own' );
	assert.deepEqual( stateRecordsOf( recs, 'S-4' ), [], 'an accordion record is left to the toggles\' probe' );
	assert.deepEqual( stateRecordsOf( recs, 'S-6' ).map( ( r ) => r.id ), [ 'S-7' ], 'a parent loop ends' );
	assert.deepEqual( REVEAL_KINDS, [ 'form-step', 'panel' ] );
	assert.deepEqual( stateRecordsOf( null, 'S-1' ), [] );
	assert.deepEqual( stateRecordsIn( path.join( fileURLToPath( import.meta.url ), '..', 'no-such-folder' ), 'S-1' ), [] );
} );

test( 'a record\'s state found twice is one state, and revealFor gives a surface its records only when it has some', async () => {
	const page = await open();
	const twice = [ rec( 'S-2', 'first', STEP( 1 ) ), rec( 'S-3', 'same call again', STEP( 1 ) ) ];
	assert.deepEqual( ( await discoverReveals( page, { root: MARK, records: twice, reach: true, ready: ready( page ) } ) ).map( ( s ) => s.label ), [ 'first' ] );
	await page.close();
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'reveal-for-' ) );
	fs.writeFileSync( path.join( dir, 'surfaces.json' ), JSON.stringify( { records: [ { id: 'S-1', kind: 'modal' }, { id: 'S-2', kind: 'form-step', parent: 'S-1', states: [] }, { id: 'S-3', kind: 'modal' } ] } ) );
	assert.deepEqual( revealFor( dir, 'S-1' ), { records: [ { id: 'S-2', kind: 'form-step', parent: 'S-1', states: [] } ], reach: true } );
	assert.equal( revealFor( dir, 'S-3' ), null, 'a surface with no step or panel record is read as it always was' );
	assert.equal( revealFor( path.join( dir, 'none' ), 'S-1' ), null );
} );
