// A WordPress that runs the writer's real PHP (lib/site-build-nav-current.mjs) under the php binary, shared by tests/fix-R104.test.mjs and
// tests/site-run-nav-current.test.mjs.
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { NAV_CURRENT_META } from '../lib/nav-current-item.mjs';

// A WordPress that runs the writer's real PHP under the php binary: the few WordPress functions it calls are stubbed over a JSON store
// (posts, product draft ids, meta), so the dry-run, same-value and read-back branches are the PHP's own.
export const PHP_STUBS = `<?php
$store = json_decode( file_get_contents( getenv( 'R104_STORE' ) ), true );
function save() { global $store; file_put_contents( getenv( 'R104_STORE' ), json_encode( $store ) ); }
function get_posts( $a ) { global $store; foreach ( $store['products'] as $id => $d ) { if ( '_sgs_draft_product' === $a['meta_key'] && $d === $a['meta_value'] ) { return array( (int) $id ); } } return array(); }
function get_post( $id ) { global $store; return isset( $store['posts'][ (string) $id ] ) ? (object) array( 'ID' => $id ) : false; }
function get_post_meta( $id, $k, $single ) { global $store; return $store['meta'][ (string) $id ][ $k ] ?? ''; }
function update_post_meta( $id, $k, $v ) { global $store; if ( getenv( 'R104_STUCK' ) ) { return; } $store['meta'][ (string) $id ][ $k ] = $v; save(); }
function sanitize_text_field( $s ) { return trim( strip_tags( $s ) ); }
function wp_json_encode( $x ) { return json_encode( $x ); }
`;
export function fakeWp( { products = { zookies: 51, trial: 52 }, posts = [ 7 ], stuck = false } = {} ) {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'r104-php-' ) );
	const file = path.join( dir, 'store.json' );
	const write = ( store ) => fs.writeFileSync( file, JSON.stringify( store ) );
	write( { posts: Object.fromEntries( [ ...posts, ...Object.values( products ) ].map( ( id ) => [ String( id ), 1 ] ) ), products: Object.fromEntries( Object.entries( products ).map( ( [ d, id ] ) => [ String( id ), d ] ) ), meta: {} } );
	const runs = [];
	const runPhp = ( code ) => {
		const script = path.join( dir, `run-${ runs.length }.php` );
		fs.writeFileSync( script, `${ PHP_STUBS }${ code }\n` );
		const r = spawnSync( 'php', [ script ], { encoding: 'utf8', env: { ...process.env, R104_STORE: file, ...( stuck ? { R104_STUCK: '1' } : {} ) } } );
		assert.equal( r.status, 0, `${ r.stderr }${ r.stdout }` );
		runs.push( code );
		return r.stdout;
	};
	return { runs, runPhp, get meta() {
		const store = JSON.parse( fs.readFileSync( file, 'utf8' ) );
		return Object.fromEntries( Object.entries( store.meta ).map( ( [ id, m ] ) => [ id, m[ NAV_CURRENT_META ] ] ) );
	} };
}
