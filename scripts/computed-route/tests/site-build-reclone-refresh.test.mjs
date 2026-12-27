// Spec 48 FR-48-55: a reclone refreshes the titles and product text the pipeline wrote (lib/site-build-fields.mjs,
// lib/site-run-refresh.mjs) and renews a template copy's content marker after patching it (templateUnchangedPhp, templateRecordPhp).
// The marker tests run the PHP under `php` against a stand-in option table. Needs `php` on PATH.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { templateRecordPhp, templateUnchangedPhp } from '../lib/site-build-apply.mjs';
import { fieldsStep, runFields } from '../lib/site-build-fields.mjs';
import { refreshDetail, refreshSteps } from '../lib/site-run-refresh.mjs';

const title = { phase: 'posts', type: 'update', key: 'shop:shop', id: 6, fields: { post_title: 'Sunglasses' }, say: 'shop:shop: post 6 title "Shop" -> "Sunglasses"' };
const child = { phase: 'posts', type: 'update', key: 'page:a', id: 7, fields: { post_parent: { ref: 'page:b' } }, say: 'page:a: parent' };
const plan = ( over = {} ) => ( { actions: [], problems: [ 'template edited' ], problemsByStep: { map: [], posts: [ 'template edited' ] }, notes: [], planned: { actions: [ title, child, { phase: 'posts', type: 'build', key: 'page:c' }, { phase: 'menus', type: 'update', fields: {} } ] }, ...over } );

test( 'the fields step keeps the page updates alone, and leaves one naming a post still to be made', () => {
	const step = fieldsStep( plan() );
	assert.deepEqual( step.actions, [ title ] );
	assert.deepEqual( step.waiting, [ child ] );
} );

test( 'the fields step writes a title while another step has a problem, and a fresh read must plan none', () => {
	const written = [];
	let reads = 0;
	const planFor = () => ( reads++ ? plan( { planned: { actions: [] } } ) : plan() );
	const out = runFields( { planFor, apply: true, wp: null, applyPhase: ( actions ) => written.push( ...actions ), log: () => {}, error: () => {} } );
	assert.deepEqual( written, [ title ] );
	assert.deepEqual( out, { code: 0, changed: [ 'post_title' ] } );
} );

test( 'a dry run writes nothing, and a page map problem stops the step before any write', () => {
	const none = () => assert.fail( 'wrote' );
	assert.equal( runFields( { planFor: () => plan(), apply: false, applyPhase: none, log: () => {} } ).code, 0 );
	const stopped = runFields( { planFor: () => plan( { problemsByStep: { map: [ 'bad row' ] } } ), apply: true, applyPhase: none, log: () => {}, error: () => {} } );
	assert.equal( stopped.code, 1 );
} );

test( 'a run that builds takes the page fields step before the menus, and once built the catalogue step only where it made this site\'s products', () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'refresh-' ) );
	const build = path.join( repo, 'sites', 'demo', 'build' );
	fs.mkdirSync( build, { recursive: true } );
	const keys = ( stages, when, site = 'local-demo' ) => refreshSteps( { script: 'site-build.mjs', client: 'demo', site, repo, stages, when } ).map( ( s ) => s.key );
	assert.deepEqual( keys( [ 'fill' ], 'before-menus' ), [] );
	assert.deepEqual( keys( [ 'fill' ], 'built' ), [] );
	assert.deepEqual( keys( [ 'build' ], 'before-menus' ), [ 'page-fields' ] );
	assert.deepEqual( keys( [ 'build' ], 'built' ), [] );
	fs.writeFileSync( path.join( build, 'catalogue.json' ), JSON.stringify( { sites: { 'local-demo': {} } } ) );
	assert.deepEqual( keys( [ 'build' ], 'before-menus' ), [ 'page-fields' ] );
	assert.deepEqual( keys( [ 'build' ], 'built' ), [ 'catalogue' ] );
	assert.deepEqual( keys( [ 'build' ], 'built', 'local-other' ), [] );
	const source = fs.readFileSync( new URL( '../site-run.mjs', import.meta.url ), 'utf8' );
	assert.ok( source.indexOf( "refreshStage( 'before-menus' )" ) > 0 && source.indexOf( "refreshStage( 'before-menus' )" ) < source.indexOf( 'menusArgs( { script' ), 'a page takes its title before the menus are compared with it' );
	assert.match( refreshDetail( 'note: jar: product 50 page text x was changed on the site, so it is left\n2 product step(s) run; a fresh read plans 0' ), /^2 product step\(s\).*changed on the site/ );
	assert.equal( refreshDetail( 'STOP bad\nFAILED: 1 problem(s)' ), 'STOP bad | FAILED: 1 problem(s)' );
	fs.rmSync( repo, { recursive: true, force: true } );
} );

// The template's saved content and the option table, in one JSON file the PHP reads and writes.
function template( content, options ) {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'mark-' ) );
	const state = path.join( dir, 'state.json' );
	fs.writeFileSync( state, JSON.stringify( { content, options } ) );
	const stub = `<?php
$f = ${ JSON.stringify( state.replace( /\\/g, '/' ) ) };
function sgs_state() { global $f; return json_decode( file_get_contents( $f ), true ); }
function get_stylesheet() { return 'theme'; }
function get_block_template( $id, $type ) { return (object) array( 'content' => sgs_state()['content'] ); }
function get_option( $n, $d = false ) { return sgs_state()['options'][ $n ] ?? $d; }
function update_option( $n, $v ) { global $f; $s = sgs_state(); $s['options'][ $n ] = $v; file_put_contents( $f, json_encode( $s ) ); }
`;
	const php = ( code ) => {
		const file = path.join( dir, 'run.php' );
		fs.writeFileSync( file, stub + code.replace( /^<\?php/, '' ) );
		return execFileSync( 'php', [ file ], { encoding: 'utf8' } ).trim();
	};
	return { php, edit: ( next ) => fs.writeFileSync( state, JSON.stringify( { ...JSON.parse( fs.readFileSync( state, 'utf8' ) ), content: next } ) ), end: () => fs.rmSync( dir, { recursive: true, force: true } ) };
}

test( 'a template still holding what the site build saved takes a new marker after a patch; an edited or unmarked one does not', () => {
	const t = template( 'built', {} );
	assert.equal( t.php( templateUnchangedPhp( 'archive-product' ) ), '0', 'no marker: nothing to renew' );
	t.php( templateRecordPhp( 'archive-product' ) );
	assert.equal( t.php( templateUnchangedPhp( 'archive-product' ) ), '1' );
	t.edit( 'patched by the applier' );
	assert.equal( t.php( templateUnchangedPhp( 'archive-product' ) ), '0', 'the copy moved on from its marker' );
	t.php( templateRecordPhp( 'archive-product' ) );
	assert.equal( t.php( templateUnchangedPhp( 'archive-product' ) ), '1' );
	t.end();
} );
