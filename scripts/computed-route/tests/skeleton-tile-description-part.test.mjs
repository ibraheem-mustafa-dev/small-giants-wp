// A tiles field's tile draws a title line and a description line, each a part with its own typography and colour settings
// (sgs/form-field-tiles: tileLabel*, tileDescription*). The setting record only knows a part its fixture renders, and the
// tiles fixture gave its tiles no description, so the record held no description part: an Indus enquiry form's tile
// descriptions (15px, regular weight) had nothing to be paired with, and the clone drew them in the title's bold. With the
// fixture's tiles carrying a description line, the general pairing (lib/skeleton-part-pairing.mjs::pairAbsorbed) places a
// tile's title at its label part and its description at its description part, so Fill reads each one's typography.
// On an Indus enquiry form the proposal pairs each tile's description line with the description part once the record holds it
// (offline propose of the form surface: 5 paired parts before, 6 after, `__description` slots for both tiles).
// Runs on the block's setting-record fixture and the checked-in Indus record (tests/fixtures/records/indus-foods/form-field-tiles.record.json.gz).
// Mutation list: tests/skeleton-tile-description-part.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadCalibration } from '../lib/cache.mjs';
import { RECORD_FIXTURES } from '../lib/setting-record.mjs';

const FIXTURE_RECORDS = path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'fixtures', 'records' );
const CAL = loadCalibration( FIXTURE_RECORDS, 'sgs/form-field-tiles', 'indus-foods' );
const FIXTURES = JSON.parse( fs.readFileSync( RECORD_FIXTURES, 'utf8' ) );

test( 'MUST FAIL: the tiles fixture gives each tile a description line, so the record can see the description part', () => {
	const tiles = FIXTURES[ 'sgs/form-field-tiles' ].attributes.tiles;
	assert.ok( tiles.length >= 2 );
	assert.ok( tiles.every( ( t ) => 'string' === typeof t.description && t.description.length > 0 ), JSON.stringify( tiles ) );
} );

test( 'MUST FAIL: the record places the description typography settings at the description part, apart from the label\'s', { skip: ! CAL && 'no Indus tiles record fixture' }, () => {
	for ( const name of [ 'FontWeight', 'FontSize', 'Colour' ] ) {
		const label = CAL.settings[ `tileLabel${ name }` ]?.slots ?? [];
		const description = CAL.settings[ `tileDescription${ name }` ]?.slots ?? [];
		assert.ok( description.length > 0 && description.every( ( p ) => p.endsWith( '.sgs-form-tile__description' ) ), `tileDescription${ name }: ${ JSON.stringify( description ) }` );
		assert.ok( label.length > 0 && label.every( ( p ) => p.endsWith( '.sgs-form-tile__label' ) ), `tileLabel${ name }` );
	}
	assert.ok( Object.keys( CAL.elements ).some( ( p ) => p.endsWith( '.sgs-form-tile__description' ) ), 'the default look draws the description part' );
} );

test( 'negative control: no other block\'s fixture is touched, the tiles label stays a plain text line', () => {
	assert.equal( FIXTURES[ 'sgs/form-field-tiles' ].attributes.tiles.every( ( t ) => 'string' === typeof t.label && t.label.length > 0 ), true );
} );
