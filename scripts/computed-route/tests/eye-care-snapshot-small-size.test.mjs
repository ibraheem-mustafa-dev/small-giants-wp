// Eye Care's committed snapshot carries the font scale the extractor gives the draft (extractor fix F-27: `small` is the most used
// secondary size at or below 7/8 of the body size): the draft's small text (the call-out subline, the filter's option pills, the
// gender toggle, the brand search) is 13px, so the `small` token is 13px, not the 9.5px an older extraction left. The re-extraction
// is merged onto the committed file: what the extractor does not produce (accentSets, measuredDiagramPresets, the focus ring on the
// palette's accent slug) stays as committed, and the other clients' snapshots keep their own scale.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const load = ( client ) => JSON.parse( fs.readFileSync( path.join( REPO, 'sites', client, 'theme-snapshot.json' ), 'utf8' ) );
const eye = load( 'eye-care-ward-end' );
const sizes = ( snap ) => Object.fromEntries( snap.settings.typography.fontSizes.map( ( f ) => [ f.slug, f.size ] ) );

test( 'the small size token is the draft\'s 13px, named for it, and the preset-token map follows', () => {
	const small = eye.settings.typography.fontSizes.find( ( f ) => 'small' === f.slug );
	assert.deepEqual( [ small?.size, small?.name ], [ '13px', 'Size 13' ] );
	assert.equal( eye.settings.custom.presetTokens.fontSizes.small, 'size-13' );
	assert.ok( ! JSON.stringify( eye ).includes( '9.5px' ) && ! JSON.stringify( eye ).includes( 'size-9-5' ), 'no 9.5px size is left in the snapshot' );
} );

test( 'the rest of the font scale is the extractor\'s for this draft: regular 16, large 17, x-large 22, xx-large 28', () => {
	const s = sizes( eye );
	assert.deepEqual( [ s.regular ?? s.medium, s.large, s[ 'x-large' ], s[ 'xx-large' ] ].map( String ), [ '16px', '17px', '22px', '28px' ], JSON.stringify( s ) );
} );

test( 'control: the content the extractor does not produce survives the re-extraction', () => {
	assert.equal( eye.settings.custom.accentSets, undefined, 'accent sets are read from the draft, which has removed its sage and navy options' );
	assert.ok( eye.settings.custom.measuredDiagramPresets && Object.keys( eye.settings.custom.measuredDiagramPresets ).length, 'measuredDiagramPresets survives' );
	assert.equal( eye.settings.custom.focus.ring, 'var(--wp--preset--color--acc)', 'the focus ring stays on the palette\'s acc slug (the extractor maps it to accent, a fault)' );
	assert.ok( eye._sgsExtractor?.draft_css_sha256 && eye._sgsExtractor?.manifest_sha256, 'the freshness keys are kept' );
} );

test( 'control: another client\'s snapshot keeps its own scale (the re-extraction touched Eye Care only)', () => {
	for ( const client of [ 'mamas-munches-redesign', 'indus-foods' ] ) {
		const file = path.join( REPO, 'sites', client, 'theme-snapshot.json' );
		if ( ! fs.existsSync( file ) ) {
			continue;
		}
		assert.notEqual( sizes( load( client ) ).small, undefined, `${ client } still has its own small token` );
	}
} );
