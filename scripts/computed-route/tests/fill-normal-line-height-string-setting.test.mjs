// `line-height: normal` on a form control (EC-220: Eye Care's contact form message box, <textarea rows="5"> at line-height normal, 120px tall;
// the clone's box kept the theme's 1.5 and came out 143px). sgs/form-field-textarea holds its line height as a free CSS string
// (`inputLineHeight`), so the keyword is the draft's own value and Fill writes it when no line box was measured (`normalLineHeight`);
// a measured line box is written as its share of the font size, because the block prints a plain number or `normal` and nothing else. A setting that stores a number or a per-device number (sgs/button's `lineHeight`)
// cannot print the keyword, so there it stays an unmapped row ("normal cannot be held").
// Inputs: the draft textarea's own read (tests/fixtures/fix-R040/, the saved inventory's resolved styles) with the Eye Care
// sgs/form-field-textarea record, and the real sgs/button records of Mama's and Indus for the numeric-setting control.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const draft = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fix-R040', 'eye-contact-textarea.json' ), 'utf8' ) );
const db = openDb();
const TEXTAREA = loadCalibration( FIXTURE_RECORDS, 'sgs/form-field-textarea', 'eye-care-ward-end' );
const SLOT = '.sgs-form-field__input';

// One node of `block` read at its root (and at `slot` where given): the draft's styles at every width, `normalLineHeight` where measured.
function run( { block, cal, styles, slot = null, measured = null, widthsOf = [ 375, 768, 1024, 1440, 1920 ] } ) {
	const sk = [ { name: block, draftRef: { tpl: draft.key }, attributes: {}, ...( slot ? { draftSlots: { [ slot ]: { tpl: draft.key } } } : {} ), innerBlocks: [] } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const el = ( rect ) => ( { styles: { display: 'block', color: 'rgb(0, 0, 0)', ...styles }, pseudo: {}, rect, inFlow: true, words: '', href: null, ...( null === measured ? {} : { normalLineHeight: measured } ) } );
	const widths = Object.fromEntries( widthsOf.map( ( w ) => [ w, { '0:': el( { x: 0, y: 0, w: 496.562, h: 120 } ), ...( slot ? { [ `0:${ slot }` ]: el( { x: 0, y: 0, w: 496.562, h: 120 } ) } : {} ) } ] ) );
	const out = fillTree( { tree, nodes: skeletonNodes( sk ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: { settings: { custom: {} } }, calFor: () => cal } );
	return { out, attrs: tree[ 0 ]?.attributes ?? tree.attributes };
}
const textarea = ( styles, measured = null ) => run( { block: 'sgs/form-field-textarea', cal: TEXTAREA, styles, slot: SLOT, measured } );
const lineRows = ( out ) => [ ...out.settled, ...out.unmapped ].filter( ( r ) => 'line-height' === ( r.property ?? r.prop ) );

test( 'a draft textarea at line-height normal, no line box measured, writes the keyword to inputLineHeight', () => {
	const { attrs } = textarea( draft.resolved[ 1440 ] );
	assert.equal( attrs.inputLineHeight, 'normal', `inputLineHeight is ${ JSON.stringify( attrs.inputLineHeight ) } for a draft textarea at line-height ${ draft.resolved[ 1440 ][ 'line-height' ] } (attributes: ${ JSON.stringify( Object.keys( attrs ) ) })` );
} );

test( 'the keyword is written once, as the input part\'s value, and no unmapped row says normal cannot be held', () => {
	const { out } = textarea( draft.resolved[ 1440 ] );
	const writes = out.writes.filter( ( w ) => 'line-height' === w.prop );
	assert.equal( writes.length, 1, JSON.stringify( writes ) );
	assert.equal( writes[ 0 ].attr, 'inputLineHeight' );
	assert.equal( writes[ 0 ].slot, SLOT );
	assert.equal( writes[ 0 ].after, 'normal' );
	assert.deepEqual( out.unmapped.filter( ( r ) => 'line-height' === r.property && /cannot be held/.test( r.reason ) ), [] );
} );

const share = ( px ) => String( Math.round( 1000 * px / parseFloat( draft.resolved[ 1440 ][ 'font-size' ] ) ) / 1000 );

test( 'a draft textarea with a drawn line height of 24px writes its share of the font size, not the keyword', () => {
	assert.equal( textarea( { ...draft.resolved[ 1440 ], 'line-height': '24px' } ).attrs.inputLineHeight, share( 24 ) );
} );

test( 'a measured line box is written as its share too (the keyword is for an unmeasured one)', () => {
	assert.equal( textarea( draft.resolved[ 1440 ], 17.25 ).attrs.inputLineHeight, share( 17.25 ) );
} );

test( 'control: a draft line height equal to the calibrated default (1.5 at 15px, 22.5px) writes nothing', () => {
	assert.equal( textarea( { ...draft.resolved[ 1440 ], 'line-height': '22.5px' } ).attrs.inputLineHeight, undefined );
} );

// A setting that stores a number cannot print the keyword: sgs/button's `lineHeight` (per-device number) on the real Mama's and Indus records.
for ( const client of [ 'mamas-munches-redesign', 'indus-foods' ] ) {
	test( `${ client }: a button at line-height normal with no line box measured writes no keyword to its numeric lineHeight`, () => {
		const cal = loadCalibration( FIXTURE_RECORDS, 'sgs/button', client );
		assert.ok( cal.settings?.lineHeight, 'the record has a lineHeight setting' );
		const { attrs, out } = run( { block: 'sgs/button', cal, styles: { ...draft.resolved[ 1440 ], 'line-height': 'normal' } } );
		assert.ok( ! JSON.stringify( attrs.lineHeight ?? null ).includes( 'normal' ), JSON.stringify( attrs.lineHeight ) );
		assert.ok( lineRows( out ).some( ( r ) => /normal cannot be held/.test( r.reason ?? '' ) ), `the row still says normal cannot be held: ${ JSON.stringify( lineRows( out ) ).slice( 0, 400 ) }` );
	} );
}
