// The part-look read of an emptied surface (lib/part-look-run.mjs::readParts) reads its parts hovered, as the filled read does.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { readParts } from '../lib/part-look-run.mjs';
import { openDb, statesVocabulary } from '../lib/db.mjs';

const fixtures = path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'fixtures', 'part-look-emptied' );
const spec = { anchors: {}, parts: {
	title: { from: 'page', match: { tag: [ 'h2' ] }, pick: 'first' },
	emptyCta: { from: 'page', match: { tag: [ 'a' ] }, pick: 'first' },
} };

test( 'MUST FAIL: a part found only on the emptied page is read hovered at every width', async () => {
	const { reads, filled } = await readParts( { draftDir: fixtures, files: [ 'basket.html' ], spec, names: Object.keys( spec.parts ), pages: {}, config: { empty: 'L.empty()' }, hover: [ 'emptyCta' ], states: statesVocabulary( openDb() ).rows } );
	assert.match( filled.emptyCta, /emptied/ );
	for ( const w of [ 375, 768, 1440 ] ) {
		const cta = reads.emptyCta[ w ][ 0 ];
		assert.equal( cta.styles[ 'background-color' ], 'rgb(58, 42, 34)' );
		assert.equal( cta.hover?.[ 'background-color' ], 'rgb(155, 19, 87)' );
		assert.equal( cta.hover?.color, 'rgb(255, 240, 200)' );
	}
} );
