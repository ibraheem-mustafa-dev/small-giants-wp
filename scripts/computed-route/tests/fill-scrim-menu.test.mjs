// The page dimming behind an open menu of the header (lib/fill-scrim-menu.mjs; Spec 48 FR-48-8). Real case (2026-12-20): the Indus draft draws one
// backdrop for its drawer and its four mega menus, Eye Care's draft dims behind its menu too, and Fill wrote the look to the drawer alone, so
// the cloned pages stayed bright behind an open menu. A planted draft page in headless Chromium, its state set through the runtime's own path.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { openDb } from '../lib/db.mjs';
import { backdropPart } from '../lib/fill-scrim.mjs';
import { menuScrimBlocks, menuOpeners, menuShowsBackdrop } from '../lib/fill-scrim-menu.mjs';

// dims: the states the backdrop covers the page in; a panel and a backdrop inside one mounted component.
const page = ( dims ) => `<!doctype html><html><body style="margin:0"><div id="dc-root"><div class="sc-host" data-sc-name="Root"><nav data-dc-tpl="1">Menu</nav><div data-dc-tpl="9" style="position:fixed;inset:0;background:rgba(0,0,0,.5);opacity:0"></div></div></div><script>
const dims = ${ JSON.stringify( dims ) };
const host = document.querySelector( '.sc-host' );
const logic = { state: { menu: 'closed' }, setState( p ) { Object.assign( this.state, 'function' === typeof p ? p( this.state ) : p ); document.querySelector( '[data-dc-tpl="9"]' ).style.opacity = dims.includes( this.state.menu ) ? 1 : 0; } };
logic.setState( {} );
host.__reactFiber$t = { stateNode: { logic, __name: 'Root' }, return: null };
</script></body></html>`;
const backdrop = { kind: 'backdrop', roots: [ 'Draft/9' ] };
const facts = { surfaces: { 'S-08': backdrop }, elements: { 'Draft/9': { template: { style: { static: [ [ 'background-color', 'rgba(0,0,0,.5)' ] ] } } } } };
const opener = ( menu, extra = {} ) => ( { id: 'S-04', component: 'Root', route: null, state: menu, ways: [ { via: 'state', state: menu, keys: { menu }, expect: [], bounds: [], dropped: [] } ], ...extra } );
const DRAFTS = { shared: [ 'about', 'drawer' ], own: [ 'drawer' ], always: [ 'closed', 'about' ] };

const served = {};
before( async () => {
	for ( const [ name, dims ] of Object.entries( DRAFTS ) ) {
		const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-scrim-menu-' ) );
		fs.writeFileSync( path.join( dir, 'index.html' ), page( dims ) );
		served[ name ] = await serveDraft( dir );
	}
} );
after( () => Object.values( served ).forEach( ( s ) => s.close() ) );
const judge = ( name, openers, f = facts ) => menuShowsBackdrop( { url: served[ name ].url, facts: f, openers, rootComponent: 'Draft' } );

test( 'MUST FAIL: a backdrop that covers the page behind an open menu is the menu\'s too', async () => {
	const r = await judge( 'shared', [ opener( 'about' ) ] );
	assert.equal( r.shown, true, r.note );
	assert.equal( r.state, 'about' );
} );

test( 'negative controls: a backdrop the drawer alone shows, and one that covers the closed page, are not the menu\'s', async () => {
	assert.equal( ( await judge( 'own', [ opener( 'about' ) ] ) ).shown, false );
	assert.equal( ( await judge( 'always', [ opener( 'about' ) ] ) ).shown, false );
} );

test( 'a menu that does not open is passed over for the next, and none opening is said', async () => {
	const gone = opener( 'about', { component: 'Gone' } );
	assert.equal( ( await judge( 'shared', [ gone, opener( 'about' ) ] ) ).shown, true );
	const none = await judge( 'shared', [ gone ] );
	assert.equal( none.shown, false );
	assert.match( none.note, /no menu of the header opened/ );
} );

test( 'nothing is opened where the draft draws no backdrop or the surface has no menu', async () => {
	const quiet = { shown: false, state: null, note: null };
	assert.deepEqual( await menuShowsBackdrop( { url: 'http://127.0.0.1:1/', facts: { surfaces: {}, elements: {} }, openers: [ opener( 'about' ) ], rootComponent: 'Draft' } ), quiet );
	assert.deepEqual( await menuShowsBackdrop( { url: 'http://127.0.0.1:1/', facts, openers: [], rootComponent: 'Draft' } ), quiet );
} );

test( 'the backdrop is a surface of its own kind or a part of one, the first whose element the facts hold', () => {
	assert.equal( backdropPart( facts ), backdrop );
	assert.equal( backdropPart( { ...facts, surfaces: { a: { kind: 'drawer', parts: [ { kind: 'backdrop', roots: [ 'Draft/7' ] } ] }, b: { kind: 'drawer', parts: [ { kind: 'panel', roots: [ 'Draft/9' ] }, backdrop ] } } } ), backdrop );
	assert.equal( backdropPart( null ), null );
} );

test( 'the openers are the menus recorded under this surface that intake opened, each from its own record', () => {
	const records = [
		{ id: 'S-04', kind: 'menu', parent: 'S-03', dc: 'Draft', states: [ { name: 'closed', state_keys: { menu: 'closed' } }, { name: 'open', state_keys: { menu: 'about' } } ] },
		{ id: 'S-05', kind: 'menu', parent: 'S-99', dc: 'Draft', states: [ { name: 'open', state_keys: { menu: 'x' } } ] },
		{ id: 'S-06', kind: 'drawer', parent: 'S-03', dc: 'Draft', states: [ { name: 'open', state_keys: { menu: 'y' } } ] },
	];
	const skeletons = Object.fromEntries( records.map( ( r ) => [ r.id, { id: r.id, root: { tpl: 1, viaState: true }, opened: { state: 'open' } } ] ) );
	const got = menuOpeners( { parent: 'S-03', skeletons, records, facts: { state: {} }, rootComponent: 'Draft' } );
	assert.deepEqual( got.map( ( o ) => [ o.id, o.component, o.state ] ), [ [ 'S-04', 'Root', 'open' ] ] );
	assert.deepEqual( menuOpeners( { parent: null, skeletons, records } ), [] );
} );

test( 'the framework DB names the bar menu as the block whose scrim is the dimming behind a menu', () => {
	assert.deepEqual( [ ...menuScrimBlocks( openDb() ) ], [ 'sgs/nav-bar-menu' ] );
} );
