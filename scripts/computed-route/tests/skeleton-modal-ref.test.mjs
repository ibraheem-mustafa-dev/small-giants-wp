// Spec 48 FR-48-95: a modal's frame names its saved post by id, so the page map a skeleton is proposed from holds the ids the
// site build wrote to page-map.json (lib/intake-pagemap-regen.mjs::withSiteIds); intake's own page map holds none. Ids written for
// another site name nothing here and are left out. A temporary folder only: no site, no browser.
// Mutation list: tests/skeleton-modal-ref.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../lib/db.mjs';
import { withSiteIds } from '../lib/intake-pagemap-regen.mjs';
import { openerTargets } from '../lib/skeleton-openers.mjs';
import { REPO } from '../lib/skeleton-facts.mjs';
import { refreshIntakeSkeletons, rerunSkeletons } from '../lib/skeleton-rerun.mjs';
import { intakeContext, surfaceDecisions } from '../skeleton.mjs';

const MODAL = { slug: 'modal-size-guide', postType: 'sgs_modal', title: 'Size guide', draftId: 'surfaces.json S-25' };
const PAGE = { slug: 'modal-size-guide', postType: 'page', route: 'guide' };
const NEW = { slug: 'modal-new', postType: 'sgs_modal', title: 'New', draftId: 'surfaces.json S-26' };
const TARGETS = { 'test-a': {}, 'mirror-a': { mirrorOf: 'test-a' }, 'test-b': {} };

function fixture( { site = 'test-a', built = [ { ...PAGE, id: 9 }, { ...MODAL, id: 118 } ] } = {} ) {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'modal-ref-' ) );
	const dir = path.join( repo, 'sites', 'c', 'build' );
	const write = ( file, value ) => {
		fs.mkdirSync( path.dirname( path.join( dir, file ) ), { recursive: true } );
		fs.writeFileSync( path.join( dir, file ), 'string' === typeof value ? value : JSON.stringify( value ) );
	};
	const intake = { pageMap: [ PAGE, MODAL, NEW ], skeletons: { page: { id: 'S-01', kind: 'page', name: 'Page', inventory: {} } } };
	write( 'intake/intake.json', intake );
	write( 'intake/inventories/page.json', { elements: [], checks: { tagDisagree: [], unstamped: [], keysMissingAt: {}, screenshotSkips: [] } } );
	write( 'surfaces.json', { page: { intakeSurface: 'page' } } );
	built && write( 'page-map.json', built );
	site && write( 'page-map.site', `${ site }\n` );
	write( '../handoff/surfaces.json', { records: [ 'S-25', 'S-26' ].map( ( id ) => ( { id, kind: 'modal', dc: 'Root', states: [ { name: 'open', how_to_reach_structured: { setState: { modal: id } } } ] } ) ) } );
	[ 'Root', 'Help' ].forEach( ( n ) => write( `../handoff/${ n }.dc.html`, `<x-dc name="${ n }"><a href="Help.dc.html">Help</a><a href="Root.dc.html">Home</a></x-dc>
<script data-dc-script>
class Component { renderVals() { return {}; } }
</script>
` ) );
	// The list block's items are read from the checkout's block.json.
	const list = 'plugins/sgs-blocks/src/blocks/icon-list';
	fs.cpSync( path.join( REPO, list, 'block.json' ), path.join( repo, list, 'block.json' ) );
	return { repo, intake, folder: path.join( repo, 'sites', 'c', 'handoff' ) };
}
const ids = ( rows ) => rows.map( ( r ) => r.id ?? null );

test( 'MUST FAIL: a skeleton is proposed from the page map with the ids the site build wrote, matched by post type and slug', () => {
	const f = fixture();
	const { pageMap } = intakeContext( { client: 'c', surface: 'page', repo: f.repo } );
	assert.deepEqual( ids( pageMap ), [ 9, 118, null ], 'a page and a modal of one slug are two rows; a post not built yet has no id' );
	assert.deepEqual( openerTargets( { pageMap, folder: f.folder } ).map( ( t ) => [ t.slug, t.postId ] ), [ [ 'modal-size-guide', 118 ], [ 'modal-new', undefined ] ] );
} );

test( 'MUST FAIL: the offline rerun reads the same ids, from the saved intake and from the intake it refreshes', () => {
	const f = fixture();
	const seen = [];
	const db = openDb();
	const propose = ( a ) => {
		seen.push( ids( a.pageMap ) );
		return { skeleton: [], proposal: { counts: {}, rows: [] }, problems: [] };
	};
	rerunSkeletons( { client: 'c', db, repo: f.repo, skeletons: f.intake.skeletons, propose } );
	refreshIntakeSkeletons( { intake: f.intake, client: 'c', db, repo: f.repo, propose } );
	assert.deepEqual( seen, [ [ 9, 118, null ], [ 9, 118, null ] ] );
} );

test( 'MUST FAIL: ids written for another site are left out; a mirror shares its test site\'s', () => {
	const f = fixture();
	const on = ( site ) => ids( withSiteIds( { repo: f.repo, client: 'c', rows: f.intake.pageMap, site, targets: TARGETS } ) );
	assert.deepEqual( on( 'test-a' ), [ 9, 118, null ] );
	assert.deepEqual( on( 'mirror-a' ), [ 9, 118, null ] );
	assert.deepEqual( on( 'test-b' ), [ null, null, null ] );
	assert.deepEqual( ids( surfaceDecisions( { client: 'c', surface: 'page', repo: f.repo, inventory: {}, file: path.join( f.repo, 'none.json' ), site: 'another-site' } ).ctx.pageMap ), [ null, null, null ], 'the site of the run decides' );
} );

test( 'negative control: before the site build has run, no row has an id', () => {
	const f = fixture( { built: null, site: null } );
	assert.deepEqual( ids( intakeContext( { client: 'c', surface: 'page', repo: f.repo } ).pageMap ), [ null, null, null ] );
} );

test( 'MUST FAIL: a full skeleton rerun drops the note that an earlier one failed, and only that; a rerun of some surfaces keeps it', () => {
	const db = openDb();
	const f = fixture();
	const propose = () => ( { skeleton: [], proposal: { counts: {}, rows: [] }, problems: [] } );
	const other = { construct: 'stage:flags', draftId: 'x', error: 'e' };
	const intake = { ...f.intake, gaps: [ other, { construct: 'skeleton-refresh', draftId: 'c', error: 'no look' } ] };
	const after = ( only ) => refreshIntakeSkeletons( { intake, client: 'c', db, repo: f.repo, propose, only } ).intake.gaps;
	assert.deepEqual( after( null ), [ other ] );
	assert.equal( after( [ 'none' ] ).length, 2 );
} );
