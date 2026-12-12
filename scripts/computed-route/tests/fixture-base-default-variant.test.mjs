// A calibration baseline is measured on the block as a default save renders it (fix card R017). The setting-record fixtures
// (plugins/sgs-blocks/scripts/setting-record/fixtures.json) build a block's base instance from `attributes`; a styling variant the
// base switched on (sgs/accordion accordionStyle flush with plus and x icons, sgs/icon-list markerType none, sgs/timeline rowStripes,
// sgs/nav-drawer panelSize 100%) made Fill compare a draft with the variant's paint while a clone saves the block default, so a flush
// draft's 0 side padding read as equal. The base now holds none of them; the variant the old base showed is one of the fixture's separate
// `variants`, so it is still read, as its own variant; and a setting that paints only under a variant still gets it switched on for its
// own probe. Checked on the fixture file against each block.json default, and on the plan the setting-record planner builds from it
// (python instances.py <block>, offline). Contacts no site. A checked-in client record of a block carries the paint read under the old
// base until it is re-recorded (tools/record-fixtures.mjs), so no client record is asserted here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const recordDir = path.join( root, 'plugins/sgs-blocks/scripts/setting-record' );
const fixtures = JSON.parse( fs.readFileSync( path.join( recordDir, 'fixtures.json' ), 'utf8' ) );
const schemaOf = ( dir ) => JSON.parse( fs.readFileSync( path.join( root, `plugins/sgs-blocks/src/blocks/${ dir }/block.json` ), 'utf8' ) ).attributes;
const same = ( a, b ) => JSON.stringify( a ?? null ) === JSON.stringify( b ?? null );
// The base instance: the fixture's `attributes` laid under its first variant (the read that wins), as fixturePreconditions does.
const base = ( block ) => ( { ...( fixtures[ block ].attributes || {} ), ...( ( fixtures[ block ].variants || [] )[ 0 ] || {} ) } );

// block, folder, the variant switches the old base held (attribute: the value it held, which must now be read as a variant).
const CASES = [
	[ 'sgs/accordion', 'accordion', { accordionStyle: 'flush', openIcon: 'plus', closeIcon: 'x' } ],
	[ 'sgs/icon-list', 'icon-list', { markerType: 'none' } ],
	[ 'sgs/timeline', 'timeline', { rowStripes: true } ],
	[ 'sgs/nav-drawer', 'nav-drawer', { panelSize: { desktop: '100%' } } ],
];
// The planner's plan for a block: its instances, each with the attributes it renders.
const plans = new Map();
function planOf( dir ) {
	if ( plans.has( dir ) ) {
		return plans.get( dir );
	}
	const r = spawnSync( 'python', [ path.join( recordDir, 'instances.py' ), dir ], { encoding: 'utf8', maxBuffer: 1 << 28 } );
	assert.equal( r.status, 0, r.stderr );
	plans.set( dir, JSON.parse( r.stdout ) );
	return plans.get( dir );
}

for ( const [ block, dir, old ] of CASES ) {
	for ( const [ attr, was ] of Object.entries( old ) ) {
		test( `the ${ block } base fixture does not switch on a non-default ${ attr }`, () => {
			const def = schemaOf( dir )[ attr ]?.default;
			const value = attr in base( block ) ? base( block )[ attr ] : def;
			assert.ok( ! same( was, def ), `the case is a real non-default: ${ attr } ${ JSON.stringify( was ) } against ${ JSON.stringify( def ) }` );
			assert.ok( same( value, def ), `${ block } base fixture sets ${ attr } = ${ JSON.stringify( value ) } where the block default is ${ JSON.stringify( def ) }` );
		} );
	}
	test( `${ block }: the plan's first default render holds none of the switches the old base held`, () => {
		const first = planOf( dir ).instances.find( ( i ) => 'default-v0' === i.key );
		assert.ok( first, 'the plan has a default render of the base' );
		for ( const attr of Object.keys( old ) ) {
			assert.ok( ! ( attr in first.attrs ) || same( first.attrs[ attr ], schemaOf( dir )[ attr ]?.default ), `${ attr } is ${ JSON.stringify( first.attrs[ attr ] ) } in the base render` );
		}
	} );
}

// The look the old base showed is still read, as the variant it is, for the three blocks whose variant changes what the block paints.
for ( const [ block, dir, old ] of CASES.filter( ( c ) => 'sgs/nav-drawer' !== c[ 0 ] ) ) {
	test( `${ block }: the variant the old base showed is one of its own default renders`, () => {
		const renders = planOf( dir ).instances.filter( ( i ) => i.isDefault && i.variant > 0 );
		assert.ok( renders.some( ( i ) => Object.entries( old ).every( ( [ a, v ] ) => same( i.attrs[ a ], v ) ) ), `no variant render holds ${ JSON.stringify( old ) }` );
	} );
}

test( 'a setting that paints only under a variant is still probed with the variant switched on (timeline row stripe colours)', () => {
	const { instances } = planOf( 'timeline' );
	const probes = instances.filter( ( i ) => 'rowStripeColourA' === i.attr && ! i.isDefault );
	assert.ok( probes.length > 0 );
	assert.ok( probes.every( ( i ) => true === i.attrs.rowStripes ), 'every row stripe colour probe has the stripes on' );
	assert.ok( ! instances.find( ( i ) => 'default-v0' === i.key ).attrs.rowStripes );
} );

test( 'negative control: a styling variant the fixture switches on for a setting Fill compares through preconditions is untouched (social-icons)', () => {
	const attrs = fixtures[ 'sgs/social-icons' ].attributes;
	assert.equal( attrs.childIconShowBackground, true );
	assert.ok( attrs.childIconBorderWidth, 'the 1px border width precondition stays' );
} );

test( 'negative control: the timeline keeps its pinned form as its last variant, with the counter, bar and hint on', () => {
	const v = fixtures[ 'sgs/timeline' ].variants;
	assert.equal( v.at( -1 ).scrollEffect, 'pinned-horizontal' );
	assert.ok( v.at( -1 ).panelCounter && v.at( -1 ).panelProgressBar && v.at( -1 ).panelHint );
} );
