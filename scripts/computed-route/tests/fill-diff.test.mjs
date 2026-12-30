// The comparison of two Fills (lib/fill-diff.mjs) and the check before a clone that prints it (tools/value-check.mjs): what one Fill's record holds,
// what counts as a change, and which changes a declared intent covers. Then the known slips: real records of two versions of the code, kept small
// (fixtures/fill-diff/), whose harmful value the comparison must name. Fixtures only: no browser, no site, no Fill.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fillValues, compareFills, placeOf, readIntent, intentOf, changeLine, formatResult } from '../lib/fill-diff.mjs';
import { parseArgs, judge } from '../tools/value-check.mjs';

const FIXTURES = path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'fixtures', 'fill-diff' );
const block = ( name, ref, attributes = {}, innerBlocks = [] ) => ( { name, attributes: { ...attributes, className: `cr-ref-home-${ ref }` }, innerBlocks } );
const origin = ( ...refs ) => Object.fromEntries( refs.map( ( r ) => [ `cr-ref-home-${ r }`, { tpl: `Root/${ r }#0` } ] ) );
const write = ( ref, attr, after, extra = {} ) => ( { node: `cr-ref-home-${ ref }`, attr, after, how: 'draft style', ...extra } );
const page = ( blocks, { writes = [], refs = [ 1, 2, 3, 4 ], ...report } = {} ) => fillValues( { tree: blocks, report: { writes, ...report }, origin: origin( ...refs ) } );
const base = () => page( [ block( 'sgs/container', 1, { padding: { mobile: { top: '4px' } } }, [ block( 'sgs/text', 2, { fontSize: '15px' } ) ] ) ], { writes: [ write( 2, 'fontSize', '15px', { prop: 'font-size', slot: 'text', widths: [ 1440, 375 ] } ), write( 1, 'padding', { mobile: { top: '4px' } } ) ] } );

test( 'the same record twice is no change', () => {
	assert.deepEqual( compareFills( base(), base() ), { changes: [], reasons: 0 } );
} );

test( 'MUST FAIL: one setting that differs is named with its block, both values, where it applies and the reason of the write', () => {
	const after = page( [ block( 'sgs/container', 1, { padding: { mobile: { top: '4px' } } }, [ block( 'sgs/text', 2, { fontSize: '20px' } ) ] ) ], { writes: [ write( 2, 'fontSize', '20px', { prop: 'font-size', slot: 'text', widths: [ 1440, 375 ] } ), write( 1, 'padding', { mobile: { top: '4px' } } ) ] } );
	const { changes } = compareFills( base(), after );
	assert.equal( changes.length, 1 );
	const [ c ] = changes;
	assert.deepEqual( [ c.kind, c.node, c.block, c.setting, c.before, c.after, c.widths ], [ 'value', 'Root/2#0', 'sgs/text', 'fontSize', '"15px"', '"20px"', [ 1440, 375 ] ] );
	assert.match( c.reason, /draft font-size; on text/ );
	assert.match( changeLine( 'a/home', c ), /a\/home \| sgs\/text Root\/2#0 \| fontSize \(read at 1440, 375px\) \| "15px" -> "20px"/ );
} );

test( 'MUST FAIL: a value no longer written, and one newly written, are both changes', () => {
	const gone = page( [ block( 'sgs/container', 1, { padding: { mobile: { top: '4px' } } }, [ block( 'sgs/text', 2, { gap: '3px' } ) ] ) ] );
	const by = Object.fromEntries( compareFills( base(), gone ).changes.map( ( c ) => [ c.path, c ] ) );
	assert.equal( by.fontSize.after, null );
	assert.equal( by.fontSize.reason, 'no longer written' );
	assert.equal( by.gap.before, null );
} );

test( 'a block that joins the page is one change, and the blocks after it are none', () => {
	const inner = [ block( 'sgs/icon', 3 ), block( 'sgs/text', 9, { fontSize: '15px' } ) ];
	const after = fillValues( { tree: [ block( 'sgs/container', 1, { padding: { mobile: { top: '4px' } } }, inner ) ], report: { writes: [ write( 9, 'fontSize', '15px', { prop: 'font-size', slot: 'text', widths: [ 1440, 375 ] } ), write( 1, 'padding', { mobile: { top: '4px' } } ) ] }, origin: { ...origin( 1, 3 ), 'cr-ref-home-9': { tpl: 'Root/2#0' } } } );
	const { changes } = compareFills( base(), after );
	assert.deepEqual( changes.map( ( c ) => [ c.kind, c.node, c.before, c.after ] ), [ [ 'block', 'Root/3#0', null, 'sgs/icon' ] ] );
} );

test( 'a block that changed kind, and one that moved to another parent, are changes', () => {
	const kind = page( [ block( 'sgs/container', 1, {}, [ block( 'sgs/heading', 2 ) ] ) ] );
	assert.ok( compareFills( base(), kind ).changes.some( ( c ) => 'block' === c.kind && 'sgs/text' === c.before && 'sgs/heading' === c.after ) );
	const moved = page( [ block( 'sgs/container', 1 ), block( 'sgs/text', 2 ) ] );
	assert.ok( compareFills( base(), moved ).changes.some( ( c ) => 'block' === c.kind && 'sgs/text in page' === c.after ) );
} );

test( 'problem lines are compared by what they say of which draft element; a stopped Fill is one', () => {
	const u = { node: 'cr-ref-home-2', block: 'sgs/text', property: 'filter', value: 'blur(2px)', reason: 'no setting' };
	const one = page( [ block( 'sgs/text', 2 ) ], { unmapped: [ u ] } );
	const two = page( [ block( 'sgs/text', 2 ) ], { unmapped: [ u, u ] } );
	assert.deepEqual( compareFills( one, two ).changes.map( ( c ) => [ c.kind, c.of, c.node, c.before, c.after ] ), [ [ 'problem', 'unmapped', 'Root/2#0', 1, 2 ] ] );
	const stopped = fillValues( { tree: [], stopped: 'a value breaks the plan' } );
	assert.equal( compareFills( fillValues( { tree: [] } ), stopped ).changes[ 0 ].of, 'stopped' );
} );

test( 'a value that stays while the write behind it changes is counted, never listed', () => {
	const after = page( [ block( 'sgs/container', 1, { padding: { mobile: { top: '4px' } } }, [ block( 'sgs/text', 2, { fontSize: '15px' } ) ] ) ], { writes: [ write( 2, 'fontSize', '15px', { how: 'another rule' } ), write( 1, 'padding', { mobile: { top: '4px' } } ) ] } );
	assert.deepEqual( compareFills( base(), after ), { changes: [], reasons: 1 } );
} );

test( 'the width tier and the state are read out of a path', () => {
	assert.deepEqual( placeOf( 'padding.mobile.top' ), { setting: 'padding.top', tier: 'mobile', state: null, widths: [] } );
	assert.equal( placeOf( 'textColourHover' ).state, 'hover' );
	assert.equal( placeOf( 'columnsMobile' ).tier, 'mobile' );
} );

const change = ( extra = {} ) => ( { kind: 'value', node: 'Root/2#0', block: 'sgs/text', path: 'padding.mobile.top', setting: 'padding.top', before: '"4px"', after: '"8px"', ...extra } );
test( 'an intent covers only what every one of its keys names', () => {
	const [ e ] = readIntent( { changes: [ { why: 'x', surfaces: [ 'a/home' ], blocks: [ 'sgs/text' ], settings: [ 'padding' ], values: [ '8px' ] } ] } );
	assert.equal( intentOf( [ e ], 'a/home', change() ), e );
	assert.equal( intentOf( [ e ], 'b/home', change() ), null );
	assert.equal( intentOf( [ e ], 'a/home', change( { block: 'sgs/heading' } ) ), null );
	assert.equal( intentOf( [ e ], 'a/home', change( { path: 'paddingInline', setting: 'paddingInline' } ) ), null, 'a longer name is another setting' );
	assert.equal( intentOf( [ e ], 'a/home', change( { after: '"9px"' } ) ), null );
	assert.equal( intentOf( [ e ], 'a/home', { kind: 'block', node: 'Root/2#0', block: 'sgs/text', before: null, after: 'sgs/text' } ), null, 'a block joining is only covered by an intent of that kind' );
} );

test( 'an intent that would explain every change is refused, as is an unknown key', () => {
	assert.throws( () => readIntent( { changes: [ { why: 'everything', surfaces: [ 'a/*' ] } ] } ), /names no block, setting or node/ );
	assert.throws( () => readIntent( { changes: [ { why: 'x', block: [ 'sgs/text' ] } ] } ), /unknown key block/ );
	assert.throws( () => readIntent( { changes: [ { blocks: [ 'sgs/text' ] } ] } ), /no "why"/ );
	assert.throws( () => readIntent( {} ), /an intent file is/ );
} );

test( 'MUST FAIL: a surface one side could not Fill is never a clean result', () => {
	const ok = { ok: true, values: base() };
	const j = judge( { before: { 'a/home': ok }, after: { 'a/home': { ok: false, error: 'browser closed' } }, intents: [] } );
	assert.equal( j.ok, false );
	assert.deepEqual( j.failed, [ { key: 'a/home', side: 'after', error: 'browser closed' } ] );
	assert.match( formatResult( { ...j, filled: 0 } ), /NOT COMPARED.*1\n {2}a\/home \(after\): browser closed/ );
	assert.doesNotMatch( formatResult( { ...j, filled: 0 } ), /NOTHING CHANGED/ );
} );

test( 'an intent entry no change matched is reported', () => {
	const ok = { ok: true, values: base() };
	const intents = readIntent( { changes: [ { why: 'the heading grows', blocks: [ 'sgs/heading' ] } ] } );
	const j = judge( { before: { 'a/home': ok }, after: { 'a/home': ok }, intents } );
	assert.deepEqual( [ j.ok, j.unused ], [ true, [ 'the heading grows' ] ] );
} );

test( 'arguments: an unknown option, a missing value and a job count of none are refused', () => {
	assert.ok( parseArgs( [ '--befor', 'x' ] ).error );
	assert.ok( parseArgs( [ '--before' ] ).error );
	assert.ok( parseArgs( [ '--jobs', '0' ] ).error );
	assert.deepEqual( parseArgs( [ '--freeze', 'a:b', 'c:d', '--fresh' ] ).freeze, [ 'a:b', 'c:d' ] );
} );

// Each file: { commit, surface, harm: { node, path, before, after }, intent, before, after }, the two records cut to the blocks around the harm.
for ( const f of fs.readdirSync( FIXTURES ).sort() ) {
	const c = JSON.parse( fs.readFileSync( path.join( FIXTURES, f ), 'utf8' ) );
	test( `known slip ${ c.commit }: ${ c.what }`, () => {
		const record = ( values ) => ( { [ c.surface ]: { ok: true, values } } );
		const j = judge( { before: record( c.before ), after: record( c.after ), intents: readIntent( c.intent ) } );
		const hit = j.surfaces[ c.surface ].changes.filter( ( x ) => x.node === c.harm.node && x.path === c.harm.path );
		assert.equal( hit.length, 1, 'the harmful value is among the changes' );
		assert.deepEqual( [ hit[ 0 ].before, hit[ 0 ].after ], [ c.harm.before, c.harm.after ] );
		assert.equal( hit[ 0 ].intent, null, 'what the commit said it was for does not cover it' );
		assert.equal( j.ok, false );
		assert.deepEqual( judge( { before: record( c.after ), after: record( c.after ), intents: [] } ).ok, true, 'the same record twice passes' );
	} );
}
