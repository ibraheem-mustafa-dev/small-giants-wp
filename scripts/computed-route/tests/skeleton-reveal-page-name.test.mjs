// A served draft mounts its own page as `Root`, and the handoff's surfaces.json records name components by file name: a record of
// the page's own component is opened on the part mounted as `Root` (lib/key-space.mjs::recordName), a state that only changes
// the screen width is not opened, and a page whose recorded states were all left unopened is named (`unread`).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { discoverReveals, pageReveal } from '../lib/skeleton-reveal.mjs';
import { recordName } from '../lib/key-space.mjs';

const FIXTURE = JSON.parse( fs.readFileSync( new URL( './fixtures/reveal-page-records.json', import.meta.url ), 'utf8' ) );

// A served page: each entry of `parts` is a mounted component with its own logic state; `draw` is the body that draws it, given
// `s` (its state), `el( tag, template, words )` and `out` (its element).
const page = ( parts ) => `<!doctype html><html><body>${ parts.map( ( p, i ) => `<div class="sc-host" data-sc-name="${ p.name }" id="h${ i }"></div>` ).join( '' ) }<script>
const el = (tag, tpl, words) => { const e = document.createElement(tag); e.setAttribute('data-dc-tpl', tpl); e.textContent = words; return e; };
${ parts.map( ( p, i ) => `(() => {
const host = document.getElementById('h${ i }');
const out = document.createElement('div'); host.append(out); out.setAttribute('data-dc-tpl', '1');
const logic = { state: ${ JSON.stringify( p.state ) }, setState(q) { Object.assign(this.state, q); draw(); } };
host['__reactFiber$t'] = { stateNode: { logic, __name: ${ JSON.stringify( p.name ) } }, return: null };
function draw() { const s = logic.state; out.replaceChildren(); ${ p.draw } }
draw();
})();` ).join( '\n' ) }
</script></body></html>`;

// The contact page: the sent note shows once sent, and a narrow-screen note shows at the mobile width.
const CONTACT = { name: 'Root', state: { bp: 'd', sent: false, topic: 'order' }, draw: `out.append(el('h1', '2', 'Contact'));
	if (s.bp === 'm') out.append(el('p', '3', 'Narrow screen'));
	if (s.sent) out.append(el('p', '68', 'Message sent'));` };

let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( async () => {
	await browser?.close();
} );

const discover = async ( parts, options ) => {
	const p = await browser.newPage();
	await p.setContent( page( parts ) );
	const unread = [];
	const states = await discoverReveals( p, { root: 'body', unread, ...options } );
	await p.close();
	return { states: states.map( ( s ) => [ s.component, s.keys ] ), unread };
};

// The options a run gives the read, from the client's own files.
const optionsOf = ( { drafts, records, state }, draftIndex = null ) => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'reveal-page-' ) );
	const put = ( rel, body ) => {
		const file = path.join( repo, 'sites', 'client', rel );
		fs.mkdirSync( path.dirname( file ), { recursive: true } );
		fs.writeFileSync( file, JSON.stringify( body ) );
	};
	put( 'handoff/animations.json', { drafts } );
	put( 'handoff/surfaces.json', { records } );
	put( 'build/intake/facts.json', { state } );
	const options = pageReveal( { repo, client: 'client', draftIndex } );
	fs.rmSync( repo, { recursive: true, force: true } );
	return options;
};
const ofDrafts = ( ...names ) => names.map( ( dc ) => ( { file: `${ dc }.dc.html`, dc } ) );

test( 'recordName: the part mounted as Root carries the page\'s own name, every other part its own', () => {
	assert.equal( recordName( 'Root', 'Contact' ), 'Contact' );
	assert.equal( recordName( 'Field', 'Contact' ), 'Field' );
	assert.equal( recordName( 'Root', null ), 'Root' );
} );

test( 'the page\'s own records open on the part mounted as Root, and no width state is opened', async () => {
	const options = optionsOf( FIXTURE, 'Contact.dc.html' );
	assert.equal( options.entry, 'Contact' );
	assert.deepEqual( options.widthKeys, { Contact: [ 'bp' ] } );
	const { states, unread } = await discover( [ CONTACT ], options );
	assert.deepEqual( states, [ [ 'Root', { sent: true } ] ] );
	assert.deepEqual( unread, [] );
} );

test( 'a page whose recorded states were all left unopened is named', async () => {
	const widthOnly = { ...FIXTURE, records: FIXTURE.records.filter( ( r ) => 'Contact' === r.name ) };
	const { states, unread } = await discover( [ CONTACT ], optionsOf( widthOnly, 'Contact.dc.html' ) );
	assert.deepEqual( states, [] );
	assert.deepEqual( unread, [ 'none of the 3 recorded states of Contact was opened' ] );
} );

test( 'opposite: a page with no record of its own, and a part mounted under its own name, are read as before', async () => {
	const card = { name: 'Card', state: { open: false }, draw: `if (s.open) out.append(el('p', '9', 'Back of the card'));` };
	const records = [ { dc: 'Card', states: [ { name: 'open', state_keys: { open: true } } ] } ];
	const { states, unread } = await discover( [ CONTACT, card ], optionsOf( { drafts: ofDrafts( 'Contact' ), records, state: {} } ) );
	assert.deepEqual( states, [ [ 'Card', { open: true } ] ] );
	assert.deepEqual( unread, [] );
} );

test( 'invented: another page name, later in the draft list, with a router key and a width bound among its states', async () => {
	const bookings = { name: 'Root', state: { page: 'book', size: 'wide', party: 2, done: false }, draw: `
		if (s.page !== 'book') out.append(el('p', '4', 'Another page'));
		if (s.size === 'narrow') out.append(el('p', '5', 'Stacked'));
		if (s.party > 6) out.append(el('p', '6', 'Private room'));
		if (s.done) out.append(el('p', '7', 'Booked'));` };
	const records = [ { dc: 'Reservations', states: [
		{ name: 'menu', state_keys: { page: 'menu' } },
		{ name: 'narrow', state_keys: { size: 'narrow' } },
		{ name: 'large party', state_keys: { party: 9 } },
		{ name: 'booked', state_keys: { done: true } },
	] } ];
	const options = optionsOf( { drafts: ofDrafts( 'Welcome', 'Reservations' ), records, state: { Reservations: { widthKeys: [ 'size' ] } } }, 'Reservations.dc.html' );
	const { states, unread } = await discover( [ bookings ], options );
	assert.deepEqual( states, [ [ 'Root', { party: 9 } ], [ 'Root', { done: true } ] ] );
	assert.deepEqual( unread, [] );
} );
