// Every saved value is compared with what the page shows, and those not shown are named by stage, block and setting
// (lib/saved-shown.mjs, scripts/parity/lib/read-saved.mjs, lib/apply-write.mjs keeping what a re-read kept).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadChromium } from '../lib/fill-read.mjs';
import { compareSaved, savedShown, savedValues, wantedReads } from '../lib/saved-shown.mjs';
import { writeAndCheck } from '../lib/apply-write.mjs';
import { keepOps, keptOps } from '../lib/apply-run-files.mjs';
import { readSavedInPage, savedKey } from '../../parity/lib/read-saved.mjs';

const made = [];
after( () => made.forEach( ( d ) => fs.rmSync( d, { recursive: true, force: true } ) ) );
const tmp = () => made[ made.push( fs.mkdtempSync( path.join( os.tmpdir(), 'saved-shown-' ) ) ) - 1 ];

const confirm = ( node, attribute, property, renderedDraft, slot = '' ) => ( { node, attribute, property, slot, width: 1440, renderedDraft } );
const write = ( node, attr, more = {} ) => ( { node, block: 'sgs/x', attr, ...more } );
const walkOf = ( entries ) => ( { saved: { 1440: Object.fromEntries( entries.map( ( [ ref, slot, property, value ] ) => [ savedKey( { ref, slot, property } ), { value, fontSize: '16px' } ] ) ) } } );

test( 'a value the page does not show is named by stage, block and setting; the rest are counted, never dropped', () => {
	const values = savedValues( {
		fill: {
			writes: [ write( 'a', 'maxWidth' ), write( 'a', 'colour' ), write( 'a', 'mystery' ), write( 'a', 'hoverColour', { state: 'hover' } ), write( 'child', 'gap', { from: { node: 'parent', index: 0 } } ), write( 'gone', 'colour' ) ],
			confirm: [ confirm( 'a', 'maxWidth', 'max-width', '140px' ), confirm( 'a', 'colour', 'color', 'rgb(0, 0, 0)' ), confirm( 'child', 'gap', 'row-gap', '8px', '.inner' ), confirm( 'gone', 'colour', 'color', 'rgb(0, 0, 0)' ) ],
		},
	} );
	// A write made through another element's need is read on that element.
	assert.deepEqual( wantedReads( values ).map( ( w ) => w.key ), [ 'a||max-width', 'a||color', 'parent|.inner|row-gap', 'gone||color' ] );
	const out = compareSaved( values, walkOf( [ [ 'a', '', 'max-width', '1108px' ], [ 'a', '', 'color', 'rgb(0, 0, 0)' ], [ 'parent', '.inner', 'row-gap', '8px' ] ] ) );
	assert.deepEqual( out.notShown, [ { stage: 'fill', block: 'sgs/x', setting: 'maxWidth', ref: 'a', values: [ { property: 'max-width', part: '', width: 1440, draft: '140px', page: '1108px' } ] } ] );
	assert.deepEqual( out.shown.map( ( v ) => v.setting ), [ 'colour', 'gap' ] );
	assert.deepEqual( out.noRecord.map( ( v ) => v.setting ), [ 'mystery' ] );
	assert.deepEqual( out.notRead.map( ( v ) => [ v.setting, v.why ] ), [ [ 'hoverColour', 'a state value: the page is read at rest' ], [ 'colour', 'its element is not on the page' ] ] );
} );

test( 'a later writer owns the setting; it keeps the earlier record where it names none, and an unset takes the value off', () => {
	const values = savedValues( {
		fill: { writes: [ write( 'a', 'size' ), write( 'a', 'old' ) ], confirm: [ confirm( 'a', 'size', 'font-size', '20px' ), confirm( 'a', 'old', 'color', 'red' ) ] },
		solve: { writes: [ { ref: 'a', block: 'sgs/x', attr: 'pad', prop: 'padding-top', path: '.inner', rows: [ { width: 1440, draft: '4px' } ] } ] },
		ops: [
			{ ref: 'a', block: 'sgs/x', writes: [ { attr: 'size', value: 1 }, { attr: 'old', unset: true } ] },
			{ ref: 'a', block: 'sgs/x', writes: [ { attr: 'clip', value: 'hidden' } ], checks: [ { width: 1440, prop: 'overflow', want: 'hidden' } ] },
			{ ref: 'a', block: 'sgs/x', checked: true, writes: [ { attr: 'motion', value: 'fade' } ], checks: [ { width: 1440, motion: 'fade' } ] },
		],
	} );
	const out = compareSaved( values, walkOf( [ [ 'a', '', 'font-size', '16px' ], [ 'a', '.inner', 'padding-top', '4px' ], [ 'a', '', 'overflow', 'visible' ] ] ) );
	assert.deepEqual( out.notShown.map( ( v ) => [ v.stage, v.setting ] ), [ [ 'apply', 'size' ], [ 'apply', 'clip' ] ] );
	assert.deepEqual( out.shown.map( ( v ) => [ v.stage, v.setting ] ), [ [ 'solve', 'pad' ] ] );
	assert.deepEqual( out.checkedByApply.map( ( v ) => v.setting ), [ 'motion' ] );
	assert.ok( ! [ ...values.values() ].some( ( v ) => 'old' === v.attr ) );
} );

test( 'one value spelled two ways is shown, a box painted on an inner band is shown, and the walk\'s paired element is read first', () => {
	const rec = ( attr, property, draft ) => ( { write: write( 'a', attr ), confirm: confirm( 'a', attr, property, draft ) } );
	const list = [ rec( 'align', 'text-align', 'start' ), rec( 'justify', 'justify-content', 'normal' ), rec( 'pad', 'padding-top', '32px' ), rec( 'other', 'padding-left', '32px' ), rec( 'gap', 'row-gap', '10px' ) ];
	const values = savedValues( { fill: { writes: list.map( ( x ) => x.write ), confirm: list.map( ( x ) => x.confirm ) } } );
	const flex = { display: 'flex', direction: 'ltr' };
	const hit = ( property, value, inner = [] ) => [ savedKey( { ref: 'a', slot: '', property } ), { value, fontSize: '16px', ctx: flex, inner } ];
	const walk = {
		saved: { 1440: Object.fromEntries( [ hit( 'text-align', 'left' ), hit( 'justify-content', 'flex-start' ), hit( 'padding-top', '0px', [ '32px' ] ), hit( 'padding-left', '12px', [ '32px' ] ), hit( 'row-gap', 'normal' ) ] ) },
		runs: [ { width: 1440, state: 'default', pairs: { block: { live: { trace: { ref: 'a', path: '' }, styles: { 'row-gap': '10px' } } } } } ],
	};
	const out = compareSaved( values, walk );
	assert.deepEqual( out.shown.map( ( v ) => v.setting ), [ 'align', 'justify', 'pad', 'gap' ] );
	// A box that paints its own value is not excused by an inner one.
	assert.deepEqual( out.notShown.map( ( v ) => [ v.setting, v.values[ 0 ].page ] ), [ [ 'other', '12px' ] ] );
} );

test( 'the read finds the element by ref, path and layer, and takes the drawn one of two', async () => {
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( '<style>.cr-a .inner{width:40px;display:block}.cr-a::before{content:"x";color:rgb(1, 2, 3)}</style><div class="cr-a" style="display:none;max-width:1px"></div><div class="cr-a" style="max-width:2px"><span><i class="inner">deep</i></span><span class="inner">near</span></div>' );
		const want = [ [ 'cr-a', '', 'max-width' ], [ 'cr-a', '> .inner', 'width' ], [ 'cr-a', '::before', 'color' ], [ 'cr-a', '.none', 'color' ], [ 'cr-b', '', 'color' ], [ 'cr-a', '>>bad', 'color' ] ].map( ( [ ref, slot, property ] ) => ( { ref, slot, property, key: savedKey( { ref, slot, property } ) } ) );
		const got = await page.evaluate( readSavedInPage, want );
		assert.equal( got[ 'cr-a||max-width' ].value, '2px' );
		assert.equal( got[ 'cr-a|::before|color' ].value, 'rgb(1, 2, 3)' );
		await page.setContent( '<div class="cr-a"><div style="padding-top:8px"><p style="padding-top:5px"></p><p class="wp-block-sgs-heading" style="padding-top:9px">t</p></div></div>' );
		const box = await page.evaluate( readSavedInPage, [ { ref: 'cr-a', slot: '', property: 'padding-top', key: 'box' } ] );
		assert.deepEqual( box.box.inner, [ '8px', '5px' ] );
		assert.deepEqual( Object.keys( got ).filter( ( k ) => /none|cr-b|bad/.test( k ) ), [] );
	} finally {
		await browser.close();
	}
} );

test( 'the writer keeps what its re-read kept, and not what it took back', async () => {
	const d = tmp();
	const op = ( ref ) => ( { surface: 's', postId: 7, ref, block: 'sgs/text', family: 'f', prop: 'p', writes: [ { attr: 'a', value: 2 } ] } );
	await writeAndCheck( {
		site: 'site', label: 't', outDir: d, stamp: 'now', ops: [ op( 'x' ), op( 'y' ) ], patches: [],
		blocks: { 7: { blocks: { x: { block: 'sgs/text', attrs: {} }, y: { block: 'sgs/text', attrs: {} } } } },
		patch: () => {}, reread: async () => ( {} ), judge: ( all ) => all.map( ( o ) => ( { op: o, ok: 'y' === o.ref, unchecked: false, results: [] } ) ),
		keyOf: ( o ) => `key ${ o.ref }`, hold: async () => {}, turn: { dir: path.join( d, 'turn' ), pollMs: 5 },
	} );
	assert.deepEqual( keptOps( d, 's', 0 ).map( ( o ) => [ o.ref, o.checked ] ), [ [ 'y', true ] ] );
	assert.deepEqual( keptOps( d, 's', Date.now() + 1000 ), [] );
} );

test( 'the walk is asked for the newest Fill\'s values, and its report gives the status line and the list', () => {
	const build = tmp();
	const run = path.join( build, 'qa', 'fill', 'home', '2026-01-01T00-00-00' );
	fs.mkdirSync( run, { recursive: true } );
	assert.deepEqual( savedShown( { build, key: 'about', site: 's' } ).args, [] );
	fs.writeFileSync( path.join( run, 'fill-report.json' ), JSON.stringify( { writes: [ write( 'a', 'maxWidth' ) ], confirm: [ confirm( 'a', 'maxWidth', 'max-width', '140px' ) ] } ) );
	keepOps( path.join( build, 'qa', 'apply' ), [ { surface: 'home', ref: 'a', block: 'sgs/x', writes: [ { attr: 'applied', value: 1 } ], checked: true } ], Date.now() + 1000 );
	const saved = savedShown( { build, key: 'home', site: 's' } );
	assert.equal( saved.args[ 0 ], '--read' );
	assert.equal( JSON.parse( fs.readFileSync( saved.args[ 1 ], 'utf8' ) ).length, 1 );
	const report = path.join( build, 'qa', 'parity', 'out', 'home', 'report.json' );
	fs.writeFileSync( report, JSON.stringify( walkOf( [ [ 'a', '', 'max-width', '1108px' ] ] ) ) );
	assert.equal( saved.report(), 'saved values: 0 shown, 1 not shown, 0 name nothing to look for, 0 not read, 1 left to Apply\'s check (saved-shown.json)' );
	assert.equal( JSON.parse( fs.readFileSync( path.join( path.dirname( report ), 'saved-shown.json' ), 'utf8' ) ).notShown[ 0 ].setting, 'maxWidth' );
} );

test( 'an image with no media map is listed as not read, never a failed walk', () => {
	const values = savedValues( { fill: { writes: [ write( 'a', 'image' ) ], confirm: [ { ...confirm( 'a', 'image', 'src', 'x.png' ), kind: 'image' } ] } } );
	assert.deepEqual( wantedReads( values ), [] );
	assert.deepEqual( compareSaved( values, { runs: [] }, { media: { map: null } } ).notRead.map( ( v ) => v.why ), [ 'the build has no media map' ] );
} );
