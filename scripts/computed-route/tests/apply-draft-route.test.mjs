// The applier reads a state-page draft's surface at its own route (Spec 48 FR-48-94, FR-48-26): lib/pairs-page.mjs::openDraft sets the
// route the address carries (`#@state/page=<route>`, lib/state-route.mjs::applyStateRoute) before any read, because the draft ignores
// the fragment and would otherwise stay on its entry page. Eye Care's contact, help, about, account and lenses surfaces were read as the
// home page, so no form, field width or other row of theirs was ever made (Apply wrote nothing on form-submit-contact). Runs the state-route
// fixture (tests/fixtures/state-route/, a state-page export of three pages) through its replayed sandbox; each test MUST FAIL on the code before.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { recheckManifest, openSandbox } from '../lib/intake-sandbox.mjs';
import { recordExport } from '../lib/intake-record.mjs';
import { openDraft } from '../lib/pairs-page.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const FOLDER = path.join( HERE, 'fixtures', 'state-route' );
const ENTRY = 'Home.dc.html';
let harPath;

test.before( async () => {
	const { manifestHash } = recheckManifest( FOLDER );
	harPath = path.join( os.tmpdir(), 'sgs-state-route-replay', `${ manifestHash }.har` );
	if ( ! fs.existsSync( harPath ) ) {
		await recordExport( { folder: FOLDER, index: ENTRY, harPath } );
	}
} );

// openDraft on the fixture at `hash`, with the sandbox's replayed page as the browser; the page's `.page-*` sections tell the route.
async function routeAt( hash, state = null ) {
	const sb = await openSandbox( { folder: FOLDER, index: ENTRY, harPath, mode: 'replay', widths: [ 1440 ] } );
	const browser = { newPage: async ( { viewport } ) => {
		const page = await sb.newPage();
		await page.setViewportSize( viewport );
		return page;
	} };
	try {
		const page = await openDraft( browser, { draft: { url: `${ sb.origin }/${ ENTRY }${ hash }` } }, 1440, state );
		return await page.evaluate( () => [ ...document.querySelectorAll( '[class^="page-"]' ) ].map( ( e ) => e.className ) );
	} finally {
		await sb.close();
	}
}

test( 'MUST FAIL: the draft opens at the state route its address carries, not at the entry page', async () => {
	assert.deepEqual( await routeAt( '#@state/page=about' ), [ 'page-about' ] );
	assert.deepEqual( await routeAt( '#@state/page=shop' ), [ 'page-shop' ] );
} );

test( 'MUST FAIL: a read that names a walker state opens the route too, then the state', async () => {
	const seen = [];
	const state = { draft: async ( h ) => seen.push( await h.page.locator( '.page-about' ).count() ) };
	assert.deepEqual( await routeAt( '#@state/page=about', state ), [ 'page-about' ] );
	assert.deepEqual( seen, [ 1 ], 'the state is entered on the route page' );
} );

test( 'negative control: an address with no state route stays on the entry page, and a hash route is left to the draft', async () => {
	assert.deepEqual( await routeAt( '' ), [ 'page-home' ] );
	assert.deepEqual( await routeAt( '#/about' ), [ 'page-home' ] );
} );
