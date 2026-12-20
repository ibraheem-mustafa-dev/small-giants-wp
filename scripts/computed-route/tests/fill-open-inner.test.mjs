// The open look of a repeated item inside a surface that is already open (lib/fill-open-inner.mjs): a drawer's accordion row, opened,
// wears a ring and a filled circle the closed rows do not, bound by the draft's script to the row's own state, so no CSS pseudo-class
// names it. The surface's child records (an accordion whose parent is the drawer) name the state that opens a row; the reader opens
// it, finds which copy of each repeated template changed, and reads what that copy declares differently as the `open` look of every
// target drawn from the template. MUST FAIL: without the reader no open look is written for a drawer row.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { openDevtools } from '../../parity/lib/devtools.mjs';
import { innerOpens, readInnerOpen } from '../lib/fill-open-inner.mjs';

const RESOLVE = resolveFinder.toString();
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( async () => {
	await browser?.close();
} );

// A draft stand-in: component Root holds `rows` copies of one template (a ring circle with a gold fill while its row is open),
// its logic keeps `acc` (the open row) and re-draws on setState the way the runtime's fiber exposes it. `all` makes every row
// wear the open look whenever any row is open (a change of the whole list, not of one row).
const PAGE = ( { rows = 4, all = false } ) => `<!doctype html><body><div class="sc-host" data-sc-name="Root" id="h"><ul style="list-style:none;padding:0"></ul></div><script>
const host = document.getElementById('h'), ul = host.querySelector('ul');
const logic = { state: { mobileOpen: true, acc: null }, setState(p) { Object.assign(this.state, p); draw(); } };
host['__reactFiber$x'] = { stateNode: { logic, __name: 'Root' }, return: null };
function draw() {
	ul.innerHTML = '';
	for (let i = 0; i < ${ rows }; i++) {
		const open = logic.state.acc === i || (${ all } && logic.state.acc != null);
		const li = document.createElement('li');
		li.setAttribute('data-dc-tpl', '5');
		li.style.cssText = 'width:40px;height:40px;border-radius:50%;border:1.5px solid ' + (open ? 'rgb(231, 215, 104)' : 'rgb(255, 255, 255)') + ';background:' + (open ? 'rgb(231, 215, 104)' : 'transparent');
		ul.appendChild(li);
	}
}
draw();
</script></body>`;

const open = async ( opts ) => {
	const page = await browser.newPage( { viewport: { width: 375, height: 800 } } );
	await page.setContent( PAGE( opts ) );
	return { page, cdp: await openDevtools( page ) };
};
const INNER = [ { id: 'S-10', name: 'expanded', kind: 'accordion', component: 'Root', keys: { acc: 2 } } ];
const JOBS = [ { id: 'circle', finder: { tpl: 'Root/5#0' } }, { id: 'selector', finder: 'li:first-child' } ];

test( 'MUST FAIL WITHOUT THE READER: the row a child accordion state opens gives the open look of every target drawn from its template', async () => {
	const { page, cdp } = await open( {} );
	const { looks, gaps } = await readInnerOpen( { page, cdp, jobs: JOBS, inner: INNER, resolveSrc: RESOLVE } );
	assert.deepEqual( gaps, [] );
	assert.deepEqual( Object.keys( looks ), [ 'circle' ], 'only a target that is a copy of a template has a row that opens; a selector finder has none' );
	const look = looks.circle[ 0 ];
	assert.deepEqual( look.states, [ 'open' ] );
	assert.equal( look.declared[ 'background-color' ], 'rgb(231, 215, 104)', 'read from the row that opened (copy 2), not from the first copy the target names' );
	assert.equal( look.declared[ 'border-top-color' ], 'rgb(231, 215, 104)' );
	assert.equal( look.rendered[ 'background-color' ], 'rgb(231, 215, 104)' );
	assert.deepEqual( look.logic.keys, { acc: 2 } );
	await page.close();
} );

test( 'the page is put back: the drawer stays open and no row stays open after the read', async () => {
	const { page, cdp } = await open( {} );
	await readInnerOpen( { page, cdp, jobs: JOBS, inner: INNER, resolveSrc: RESOLVE } );
	const state = await page.evaluate( () => document.getElementById( 'h' ).__reactFiber$x.stateNode.logic.state );
	assert.deepEqual( state, { mobileOpen: true, acc: null } );
	await page.close();
} );

test( 'negative control: a change that reaches every copy is the list\'s own, never a row that opened', async () => {
	const { page, cdp } = await open( { all: true } );
	const { looks } = await readInnerOpen( { page, cdp, jobs: JOBS, inner: INNER, resolveSrc: RESOLVE } );
	assert.deepEqual( looks, {} );
	await page.close();
} );

test( 'negative control: a list of one copy has no row to tell from the others', async () => {
	const { page, cdp } = await open( { rows: 1 } );
	const { looks } = await readInnerOpen( { page, cdp, jobs: JOBS, inner: [ { ...INNER[ 0 ], keys: { acc: 0 } } ], resolveSrc: RESOLVE } );
	assert.deepEqual( looks, {} );
	await page.close();
} );

test( 'a state whose keys the draft cannot set is one gap row, never a look', async () => {
	const { page, cdp } = await open( {} );
	const { looks, gaps } = await readInnerOpen( { page, cdp, jobs: JOBS, inner: [ { ...INNER[ 0 ], component: 'Missing' } ], resolveSrc: RESOLVE } );
	assert.deepEqual( looks, {} );
	assert.equal( gaps.length, 1 );
	assert.match( gaps[ 0 ].reason, /acc of S-10 cannot be set/ );
	await page.close();
} );

test( 'two states that open rows with different looks write no look and say so', async () => {
	const { page, cdp } = await open( {} );
	await page.evaluate( () => {
		// The second row, when it is the open one, wears another ring colour.
		const logic = document.getElementById( 'h' ).__reactFiber$x.stateNode.logic;
		const was = logic.setState;
		logic.setState = function ( p ) {
			was.call( this, p );
			if ( 3 === this.state.acc ) {
				document.querySelectorAll( 'li' )[ 3 ].style.borderColor = 'rgb(1, 2, 3)';
			}
		};
	} );
	const { looks, gaps } = await readInnerOpen( { page, cdp, jobs: JOBS, inner: [ INNER[ 0 ], { ...INNER[ 0 ], id: 'S-11', keys: { acc: 3 } } ], resolveSrc: RESOLVE } );
	assert.equal( looks.circle?.length, 1, 'the first state\'s look stands' );
	assert.equal( gaps.length, 1 );
	assert.match( gaps[ 0 ].reason, /differently from the row S-10 opens/ );
	await page.close();
} );

const REC = ( id, kind, parent, states, dc = 'Site' ) => ( { id, kind, parent, dc, name: id, states } );
const OPENER = { id: 'S-09', state: 'open', keys: { mobileOpen: true, acc: null }, ways: [ { via: 'state', state: 'open', keys: { mobileOpen: true, acc: null }, bounds: [] } ] };
const ACC = ( n ) => [ { name: 'collapsed', state_keys: { acc: null } }, { name: 'expanded', state_keys: { acc: n } } ];

test( 'innerOpens: each open-able child record of the surface gives the keys of its opened state, never the keys the surface opens with', () => {
	const records = [
		REC( 'S-10', 'accordion', 'S-09', ACC( 1 ) ),
		REC( 'S-11', 'accordion', 'S-09', ACC( 2 ) ),
		REC( 'S-45', 'accordion', 'S-34', ACC( 3 ) ),
		REC( 'S-50', 'tooltip', 'S-09', ACC( 4 ) ),
	];
	const out = innerOpens( { opener: OPENER, records, rootComponent: 'Site' } );
	assert.deepEqual( out.map( ( o ) => [ o.id, o.keys, o.component ] ), [ [ 'S-10', { acc: 1 }, 'Root' ], [ 'S-11', { acc: 2 }, 'Root' ] ] );
	assert.deepEqual( innerOpens( { opener: { ...OPENER, state: null }, records } ), [], 'a surface that is not opened by a state has no open items to enter' );
} );

test( 'innerOpens: a state that sets only keys the surface already holds opens nothing, and a described value is no key to set', () => {
	const records = [
		REC( 'S-10', 'accordion', 'S-09', [ { name: 'all closed', state_keys: { acc: null } } ] ),
		REC( 'S-11', 'accordion', 'S-09', [ { name: 'item open', state_keys: { acc: '{i: true}' } } ] ),
	];
	assert.deepEqual( innerOpens( { opener: OPENER, records } ), [] );
} );
