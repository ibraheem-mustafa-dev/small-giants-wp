// A build sends a tree in the shape WordPress reads it back in (scripts/lib/rest-shape.js): an empty object nested in a
// setting goes as an empty list, so the editor's first load matches the save and no settling save is needed for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire( import.meta.url );
const { asRestReads } = require( '../../lib/rest-shape.js' );
const SCRIPT = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', 'wp-build-page.js' );

test( 'a nested empty object goes as an empty list, at any depth and in an inner block', () => {
	const tree = [ { name: 'sgs/a', attributes: { motion: { hover: { effects: [ { values: {} } ] } } }, innerBlocks: [ { name: 'sgs/b', attributes: { query: { tax: {} } } } ] } ];
	assert.deepEqual( asRestReads( tree ), [ { name: 'sgs/a', attributes: { motion: { hover: { effects: [ { values: [] } ] } } }, innerBlocks: [ { name: 'sgs/b', attributes: { query: { tax: [] } } } ] } ] );
	assert.deepEqual( tree[ 0 ].attributes.motion.hover.effects[ 0 ].values, {}, 'the tree given is left as it was' );
} );

test( 'a setting that is itself empty stays an object: the editor drops a value of another type', () => {
	const out = asRestReads( [ { name: 'sgs/a', attributes: { iconSize: {}, items: [], label: 'x', url: null } } ] );
	assert.deepEqual( out, [ { name: 'sgs/a', attributes: { iconSize: {}, items: [], label: 'x', url: null } } ] );
} );

test( 'both builds, a post and a template, send that shape', () => {
	const source = fs.readFileSync( SCRIPT, 'utf8' );
	assert.match( source, /buildTemplate\( page, asRestReads\( tree \)/ );
	assert.match( source, /\{ t: asRestReads\( tree \), title: args\.title/ );
} );
