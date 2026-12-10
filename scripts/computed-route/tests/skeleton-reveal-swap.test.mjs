// A tab swap (Spec 48 FR-48-6, FR-48-92, FR-48-96): a state that takes one panel out and puts another in its place, with every control
// that was there still there (the new panel may bring controls of its own), reaches the inventory for any draft, with or without a handoff record naming it. Before, a state counted only
// when it showed something new and hid nothing, so a tab's panel was reached only through a handoff record, and then read as a
// replacing state (a form step) that kept a second copy of every element round it.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mergeRevealRecords, toggleStates, recId } from '../lib/reveal-merge.mjs';
import { discoverReveals, readReveals } from '../lib/skeleton-reveal.mjs';

const rec = ( key, tag, words, parentKey = null, extra = {} ) => ( { key, tag, words, allText: words, parentKey, depth: 0, ...extra } );

test( 'MUST FAIL: toggleStates keeps a swap toggle and still refuses one that only hides', () => {
	const swap = { label: 'Details', deltas: [ { component: 'Root', key: 'tab', before: 'a', after: 'b' } ], added: [ 'Root/43|div|' ], removed: 3, swap: true };
	const hides = { label: 'Close', deltas: [ { component: 'Root', key: 'open', before: 1, after: 0 } ], added: [ 'Root/9|div|x' ], removed: 3 };
	const states = toggleStates( [ swap, hides ] );
	assert.deepEqual( states, [ { component: 'Root', keys: { tab: 'b' }, covers: [ 0 ], merged: false } ] );
} );

test( 'MUST FAIL: a swap read is read as one that adds, so the shared elements are the same and only the new panel is kept', () => {
	// The page: a host holding the tab list and one panel. The read in the other tab has the list again and the other panel.
	const base = [ rec( 'R/1#0', 'div', '', null, { allText: 'A B one' } ), rec( 'R/2#0', 'button', 'A', 'R/1#0' ), rec( 'R/2#1', 'button', 'B', 'R/1#0' ), rec( 'R/3#0', 'div', '', 'R/1#0', { allText: 'one' } ), rec( 'R/4#0', 'p', 'one', 'R/3#0' ) ];
	const read = [ rec( 'R/1#0', 'div', '', null, { allText: 'A B two' } ), rec( 'R/2#0', 'button', 'A', 'R/1#0' ), rec( 'R/2#1', 'button', 'B', 'R/1#0' ), rec( 'R/5#0', 'div', '', 'R/1#0', { allText: 'two' } ), rec( 'R/6#0', 'p', 'two', 'R/5#0' ) ];
	const state = { component: 'R', keys: { tab: 'b' } };
	const swapped = mergeRevealRecords( base, [ { reveal: state, records: read, swap: true } ] );
	assert.deepEqual( swapped.filter( ( r ) => r.reveal ).map( ( r ) => r.key ), [ 'R/5#0', 'R/6#0' ] );
	assert.equal( swapped.find( ( r ) => 'R/5#0' === r.key ).after, 'R/2#1', 'it follows the record before it in its own read' );
	assert.ok( base.every( ( b ) => swapped.includes( b ) ), 'the opening records are the same objects' );
	assert.equal( new Set( swapped.map( recId ) ).size, swapped.length );
	// Without the flag the read replaces the opening content (a form step): the host's text differs, so its controls come again as copies.
	const replaced = mergeRevealRecords( base, [ { reveal: state, records: read } ] );
	assert.ok( replaced.filter( ( r ) => r.reveal ).some( ( r ) => 'button' === r.tag ), 'a replacing read keeps copies of the controls' );
} );

// The runtime keeps an element it draws the same on the next render (only a branch that stops holding is removed), so this page builds
// its steady elements once and redraws only the panel, the label's text and the step's button.
const TAB_PAGE = `<!doctype html><html><body><div class="sc-host" data-sc-name="Root"><main id="surface"></main></div><script>
const host = document.querySelector('.sc-host');
const main = document.getElementById('surface');
const logic = { state: { tab: 0, on: false, step: 0, more: false }, setState(p) { Object.assign(this.state, p); draw(); } };
host['__reactFiber$t'] = { stateNode: { logic, __name: 'Root' }, return: null };
const el = (tag, tpl, text, onClick) => { const e = document.createElement(tag); e.setAttribute('data-dc-tpl', tpl); e.textContent = text; if (onClick) { e['__reactProps$t'] = { onClick }; e.addEventListener('click', onClick); } return e; };
main.setAttribute('data-dc-tpl', '1');
const list = el('div', '30', '');
['Tab A', 'Tab B', 'Tab C'].forEach((t, i) => list.append(el('button', '31', t, () => logic.setState({ tab: i }))));
const wrap = el('div', '35', '');
const label = el('p', '50', '');
const stage = el('div', '60', '');
const more = el('p', '70', 'More text');
main.append(el('h1', '2', 'Product'), list, wrap, label, el('button', '51', 'Flip label', () => logic.setState({ on: !logic.state.on })), stage, el('button', '71', 'More', () => logic.setState({ more: !logic.state.more })));
const panels = [['40', ['A one', 'A two']], ['43', ['B one', 'B two', 'B three']], ['47', ['C one']]];
let drawnTab = null;
let drawnStep = null;
function draw() {
  if (drawnTab !== logic.state.tab) {
    const [top, lines] = panels[logic.state.tab];
    const panel = el('div', top, '');
    lines.forEach((t, j) => panel.append(el('p', String(Number(top) + 1 + j), t)));
    if (top === '47') panel.append(el('button', '49', 'Guide', () => {}));
    wrap.replaceChildren(panel);
    drawnTab = logic.state.tab;
  }
  logic.state.more ? more.isConnected || main.append(more) : more.remove();
  label.textContent = 'Label ' + (logic.state.on ? 'on' : 'off');
  if (drawnStep !== logic.state.step) {
    stage.replaceChildren(logic.state.step === 0 ? el('button', '61', 'Next', () => logic.setState({ step: 1 })) : el('button', '63', 'Back', () => logic.setState({ step: 0 })));
    drawnStep = logic.state.step;
  }
}
draw();
</script></body></html>`;

let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( async () => {
	await browser?.close();
} );

const recordsOf = ( page ) => page.evaluate( () => {
	const nth = ( e ) => [ ...document.querySelectorAll( `[data-dc-tpl="${ e.dataset.dcTpl }"]` ) ].indexOf( e );
	const keyOf = ( e ) => `Root/${ e.dataset.dcTpl }#${ nth( e ) }`;
	return [ ...document.querySelectorAll( '#surface, #surface [data-dc-tpl]' ) ].map( ( e ) => {
		const up = e.parentElement && e.parentElement.closest( '[data-dc-tpl]' );
		return { key: keyOf( e ), tag: e.tagName.toLowerCase(), words: e.childElementCount ? '' : e.textContent, allText: e.textContent, parentKey: up ? keyOf( up ) : null };
	} );
} );

test( 'MUST FAIL: discoverReveals finds each tab\'s panel with no handoff record, marks it a swap, and readReveals keeps only that panel\'s elements', async () => {
	const page = await browser.newPage();
	await page.setContent( TAB_PAGE );
	const found = await discoverReveals( page, { root: '#surface', records: [] } );
	// The states inside a tab (the label flipped there) are the nested states of lib/skeleton-reveal.mjs::discoverNested, not read here.
	const states = found.filter( ( s ) => 'nested' !== s.source );
	// A state that only adds (the More text) is no swap: the flag is for a panel put where another was.
	assert.deepEqual( states.map( ( s ) => [ s.source, s.keys, !! s.swap ] ), [ [ 'toggle', { tab: 1 }, true ], [ 'toggle', { tab: 2 }, true ], [ 'toggle', { more: true }, false ] ] );
	assert.equal( await page.evaluate( () => document.querySelector( '[data-dc-tpl="41"]' )?.textContent ), 'A one', 'the page is back in its opening state' );
	const base = await recordsOf( page );
	const merged = await readReveals( { page, states, read: () => recordsOf( page ), base } );
	const shown = ( tab ) => merged.filter( ( r ) => r.reveal && r.reveal.keys.tab === tab ).map( ( r ) => `${ r.key } ${ r.words }`.trim() );
	assert.deepEqual( shown( 1 ), [ 'Root/43#0', 'Root/44#0 B one', 'Root/45#0 B two', 'Root/46#0 B three' ] );
	// The panel of tab C brings a control of its own (Guide); it is one of the panel's elements, and the tab controls are not copied.
	assert.deepEqual( shown( 2 ), [ 'Root/47#0', 'Root/48#0 C one', 'Root/49#0 Guide' ] );
	assert.ok( ! merged.some( ( r ) => r.reveal && 'button' === r.tag && /^Tab /.test( r.words ) ), 'no tab control is copied into a state' );
	assert.ok( base.every( ( b ) => merged.includes( b ) ), 'the opening records are the same objects' );
	assert.equal( merged.find( ( r ) => 'Root/43#0' === r.key ).parentKey, 'Root/35#0', 'a panel hangs under the element that held the other panel' );
	await page.close();
} );

test( 'negative control: a text-only change and a step that swaps the controls are no swap state', async () => {
	const page = await browser.newPage();
	await page.setContent( TAB_PAGE );
	const states = ( await discoverReveals( page, { root: '#surface', records: [] } ) ).filter( ( s ) => 'nested' !== s.source );
	assert.ok( ! states.some( ( s ) => 'on' in s.keys || 'step' in s.keys ), 'the label flip and the Next step are not states' );
	await page.close();
} );

test( 'a record state that changes the controls (a form step: Next becomes Back) is no swap', async () => {
	const page = await browser.newPage();
	await page.setContent( TAB_PAGE );
	const records = [ { dc: 'Root', states: [ { name: 'second step', state_keys: { step: 1 }, how_to_reach: 'setState({ step: 1 })' } ] } ];
	const states = await discoverReveals( page, { root: '#surface', records } );
	const step = states.find( ( s ) => 'record' === s.source );
	assert.deepEqual( [ step.keys, !! step.swap ], [ { step: 1 }, false ] );
	await page.close();
} );
