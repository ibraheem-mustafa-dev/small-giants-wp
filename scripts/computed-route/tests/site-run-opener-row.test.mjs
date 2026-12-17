// A modal or choice-flow surface is read live at a page that opens it (lib/site-run-opener-row.mjs::openerRow, used by
// site-run.mjs's prepare step). It has no page of its own, so the run read it at the home page, where it is not placed: Eye
// Care's size guide and lens configurator walked hollow on 2026-10-28 ("no .cr-ref-modal-size-guide-0 on the page") and
// failed the absence check on 2026-11-01 (restores 066238eef's rule, lost in the 2026-11-02 rewind).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { openerRow, openersUnrecorded, needsShopAddresses } from '../lib/site-run-opener-row.mjs';
import { liveAddress, runExit, stageRecord } from '../site-run.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const ROWS = [
	{ id: 1, postType: 'page', slug: 'home', route: 'home' },
	{ id: 2, postType: 'product', slug: 'product', template: 'single-product', opens: [ { kind: 'flow', slug: 'lens' }, { kind: 'modal', slug: 'size-guide' } ] },
	{ id: 3, postType: 'page', slug: 'help', route: 'help', opens: [ { kind: 'modal', slug: 'size-guide' }, { kind: 'form', slug: 'contact-form' } ] },
	{ id: 5, postType: 'sgs_form', slug: 'contact-form' },
	{ id: 4, postType: 'sgs_footer', slug: 'footer', opens: [ { kind: 'modal', slug: 'size-guide' }, { kind: 'modal', slug: 'footer-only' } ] },
	{ id: 118, postType: 'sgs_modal', slug: 'size-guide' },
	{ id: 120, postType: 'sgs_choice_flow', slug: 'lens' },
	{ id: 121, postType: 'sgs_modal', slug: 'unopened' },
	{ id: 122, postType: 'sgs_modal', slug: 'footer-only' },
];

test( 'MUST FAIL: a modal or flow surface is read live at a page that opens it, a page before a product', () => {
	assert.equal( openerRow( { target: { postId: 118 } }, ROWS ).slug, 'help' );
	assert.equal( openerRow( { target: { postId: 120 } }, ROWS ).slug, 'product', 'a flow only a product opens is read at the product' );
	// Negative controls: a modal nothing opens, one only the footer opens (it renders on every page), a page, and an entry
	// with no post keep the surface's own reach.
	assert.equal( openerRow( { target: { postId: 121 } }, ROWS ), null );
	assert.equal( openerRow( { target: { postId: 122 } }, ROWS ), null, 'a footer has no live address of its own' );
	assert.equal( openerRow( { target: { postId: 1 } }, ROWS ), null );
	assert.equal( openerRow( { target: { postId: 5 } }, ROWS ), null, 'a form is read on its own page (its draftRoute)' );
	assert.equal( openerRow( { target: { template: 'single-product' } }, ROWS ), null );
	assert.equal( openerRow( null, ROWS ), null );
} );

test( 'MUST FAIL: site-run reads the surface at the opener row\'s address', () => {
	assert.equal( liveAddress( openerRow( { target: { postId: 120 } }, ROWS ), ROWS, { 'single-product': '/product/frames/' } ), '/product/frames/' );
	const siteRun = fs.readFileSync( path.join( HERE, '..', 'site-run.mjs' ), 'utf8' );
	assert.ok( siteRun.includes( 'const address = liveAddress( openerRow( entry, rows ) ?? row, rows, shown );' ), 'prepare reads a modal or flow at its opener row' );
} );

// The Eye Care intake taken 2026-11-19T07:39Z holds no `opens` on any row (the product row has only `opensFlow`), so every flow and
// modal of the 2026-11-24 proof clones was read at the home page and walked hollow.
test( 'MUST FAIL: a modal or flow surface in a page map that records no opener is named, so the run says to run intake again', () => {
	const stale = ROWS.map( ( { opens, ...r } ) => r );
	assert.equal( openersUnrecorded( { target: { postId: 120 } }, stale ), true );
	assert.equal( openersUnrecorded( { target: { postId: 118 } }, stale ), true );
	// Negative controls: a recorded opener anywhere, a page, a form, an entry with no post and no rows.
	assert.equal( openersUnrecorded( { target: { postId: 120 } }, ROWS ), false );
	assert.equal( openersUnrecorded( { target: { postId: 1 } }, stale ), false );
	assert.equal( openersUnrecorded( { target: { postId: 5 } }, stale ), false );
	assert.equal( openersUnrecorded( { target: { template: 'single-product' } }, stale ), false );
	assert.equal( openersUnrecorded( null, stale ), false );
	assert.equal( openersUnrecorded( { target: { postId: 120 } }, [] ), false );
	const siteRun = fs.readFileSync( path.join( HERE, '..', 'site-run.mjs' ), 'utf8' );
	assert.ok( siteRun.includes( "openersUnrecorded( entry, rows ) && note( key, 'openers', true, 0, null, 'read at the home page" ), 'prepare records it in the surface status (a skipped stage, which --strict counts), not a console line' );
	const status = { 'modal-x': { openers: stageRecord( { ok: true, skipped: 'read at the home page, where it is not placed' } ) } };
	assert.equal( runExit( status, { strict: true } ), 1, '--strict fails a surface read at the home page for want of a recorded opener' );
	assert.equal( runExit( status ), 0, 'a run without --strict still passes' );
} );

test( 'MUST FAIL: a run of only a flow a product opens asks for the live shop addresses, so it is not read at the home page', () => {
	const surfaces = { lens: { target: { postId: 120 } }, guide: { target: { postId: 118 } }, home: { target: { postId: 1 } }, product: { target: { template: 'single-product' } } };
	assert.equal( needsShopAddresses( [ 'lens' ], surfaces, ROWS ), true, 'the lens flow is read at the product, whose address comes from the live shop' );
	assert.equal( needsShopAddresses( [ 'product' ], surfaces, ROWS ), true, 'a product template surface, as before' );
	// Negative controls: a modal a page opens and a plain page need no shop query.
	assert.equal( needsShopAddresses( [ 'guide', 'home' ], surfaces, ROWS ), false );
	const siteRun = fs.readFileSync( path.join( HERE, '..', 'site-run.mjs' ), 'utf8' );
	assert.ok( siteRun.includes( 'if ( needsShopAddresses( keys, surfaces, rows ) ) {' ), 'site-run asks for the live shop facts by this rule' );
} );
