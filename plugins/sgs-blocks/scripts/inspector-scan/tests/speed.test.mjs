// node --test plugins/sgs-blocks/scripts/inspector-scan/tests/speed.test.mjs
// The scan reads and walks each source once, however many attributes or blocks ask about it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire( import.meta.url );
const { SourceCache } = require( '../core/sources.js' );
const rule41 = require( '../rules/41-co2-element-grouping-order.js' );

const EDIT = `/* lead */ const Edit = ( { attributes, setAttributes } ) => (
	<InspectorControls>
		<PanelBody title="One">
			{ /* a */ }
			<TextControl value={ attributes.a } onChange={ ( a ) => setAttributes( { a } ) } />
			<TextControl value={ b } />{ /* b */ }
		</PanelBody>
		<PanelBody title="Two"><TextControl value={ c } /></PanelBody>
	</InspectorControls>
);
`;

function fixture() {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'inspector-speed-' ) );
	fs.mkdirSync( path.join( dir, 'x' ) );
	fs.writeFileSync( path.join( dir, 'x', 'edit.js' ), EDIT );
	return dir;
}

test( 'comments are blanked in place, offsets kept', () => {
	const dir = fixture();
	const text = new SourceCache().strippedText( path.join( dir, 'x', 'edit.js' ) );
	assert.equal( text.length, EDIT.length );
	assert.equal( text, EDIT.replace( /\/\*.*?\*\//g, ( m ) => ' '.repeat( m.length ) ) );
	fs.rmSync( dir, { recursive: true } );
} );

test( 'the grouping rule walks edit.js a fixed number of times, not once per attribute', () => {
	const dir = fixture();
	const cache = new SourceCache();
	let walks = 0;
	const traverse = cache.traverse.bind( cache );
	cache.traverse = ( ...args ) => ( walks++, traverse( ...args ) );
	const ctx = {
		cache,
		blocksDir: dir,
		stripped: ( f ) => cache.strippedText( f ),
		components: {},
		__placementReach: {
			'sgs/x': { elements: { title: { order: 1 } }, ownership: { a: 'title', b: 'title', c: 'title' }, contested: {} },
		},
	};
	const findings = rule41.run( ctx, { slug: 'sgs/x', tail: 'x' } );
	assert.ok( findings.length > 0, 'c sits in another panel' );
	assert.equal( walks, 3 ); // the panel imports, the panels, then the references of every attribute at once
	fs.rmSync( dir, { recursive: true } );
} );
