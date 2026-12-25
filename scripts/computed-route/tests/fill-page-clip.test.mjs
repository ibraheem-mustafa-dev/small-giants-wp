// Spec 48 FR-48-8, lib/fill-page-clip.mjs: a draft page wrapper that clips sideways overflow goes to the theme's page token.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pageClipPatch } from '../lib/fill-page-clip.mjs';

const reads = ( pageClip ) => ( { widths: { 1440: { a: { pageClip: false }, b: { pageClip } } } } );

test( 'MUST FAIL: a draft page wrapper that clips is written as the page token', () => {
	assert.deepEqual( pageClipPatch( { reads: reads( true ) } ).patch, { settings: { custom: { page: { overflowX: 'clip' } } } } );
} );

test( 'a draft that clips nothing writes nothing', () => {
	assert.deepEqual( pageClipPatch( { reads: reads( false ) } ).patch, {} );
	assert.deepEqual( pageClipPatch( { reads: { widths: {} } } ).patch, {} );
} );

test( 'a site that holds the token already takes a note and no write', () => {
	const r = pageClipPatch( { reads: reads( true ), site: { overflowX: 'clip' } } );
	assert.deepEqual( r.patch, {} );
	assert.equal( r.notes.length, 1 );
} );

test( 'MUST FAIL: the theme paints the token on the site wrapper and keeps visible without it', () => {
	const css = fs.readFileSync( new URL( '../../../theme/sgs-theme/assets/css/core-blocks-critical.css', import.meta.url ), 'utf8' );
	assert.match( css, /\.wp-site-blocks \{\s*overflow-x: var\(--wp--custom--page--overflow-x, visible\);\s*\}/ );
} );
