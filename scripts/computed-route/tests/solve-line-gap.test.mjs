// A list gap that holds a draft line's width (lib/fill-item-lines.mjs::linePitch) survives Solve. The walker reads the gap on
// the list's own part (`liveAt`), so the row names a part path, and the draft's row gap there is 0: held only on the block's root,
// the hold let Solve write the tablet and mobile gap back to 0 (Eye Care and Indus drawers, 22 December). The walker config is
// generated, written to disk and imported as Solve imports it.
// Run: node tools/run-tests.mjs tests/solve-line-gap.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeRound } from '../solve.mjs';
import { liveReads } from '../lib/fill-config.mjs';
import { configText } from '../lib/pairs.mjs';
import { heldProperty, holdsOf, keepHeldTiers } from '../lib/solve-holds.mjs';
import { openDb } from '../lib/db.mjs';

const BAR = '.sgs-nav-drawer-menu__bar';
const REF = 'cr-ref-menu-1';
const PITCH = { [ REF ]: { attr: 'gap', widths: { 375: 1, 768: 1 } } };
const FILLED = { desktop: '1px', tablet: '1px', mobile: '1px' };
const pairs = () => liveReads( [ { ref: REF, draft: { tpl: 'Root/1#0' } } ], { nodes: [], tree: [], writes: [], calFor: () => null, linePitches: PITCH } )
	.map( ( p ) => ( { ...p, liveAt: { 'row-gap': BAR, gap: BAR, 'column-gap': BAR } } ) );
// The config as Solve gets it: generated, saved and imported.
const imported = async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'sgs-line-gap-' ) );
	fs.writeFileSync( path.join( dir, 'base.mjs' ), 'export default { pairs: [] };\n' );
	fs.writeFileSync( path.join( dir, 'full.mjs' ), configText( 'base.mjs', 's', pairs() ) );
	const cfg = ( await import( pathToFileURL( path.join( dir, 'full.mjs' ) ).href ) ).default;
	fs.rmSync( dir, { recursive: true, force: true } );
	return cfg.pairs;
};

const tree = () => [ { name: 'sgs/nav-drawer-menu', attributes: { className: REF, gap: { ...FILLED } } } ];
const cal = () => ( { elements: { '': {}, [ BAR ]: {} }, settings: { gap: { slot: BAR, property: 'gap' } } } );
const row = ( key, live = '1px', draft = '0px' ) => ( { kind: 'style', key, draft, live, ref: REF, path: BAR } );
// desktop: the draft's gap at 1440, a width no line was added at (null where the menu is not shown there).
const report = ( keys, desktop = null ) => ( { runs: [ 375, 768, ...( desktop ? [ 1440 ] : [] ) ].map( ( width ) => {
	const draft = 1440 === width ? desktop : '0px';
	return { state: 'opening', width, pairs: { 'gen-menu-1': { draft: { styles: Object.fromEntries( keys.map( ( k ) => [ k, draft ] ) ) }, diffs: keys.map( ( k ) => row( k, '1px', draft ) ) } } };
} ) } );
const solve = async ( keys, holds, desktop = null ) => {
	const t = tree();
	const r = writeRound( report( keys, desktop ), t, { db: openDb(), snapshot: { palette: [], spacing: [], fontSizes: [] }, log: [], stateMap: { opening: null }, calFor: cal, round: 1, heldBy: holds } );
	return { ...r, gap: t[ 0 ].attributes.gap };
};

test( 'MUST FAIL: Solve keeps the gap on every tier the line was added to, on the part the walker reads it on', async () => {
	const holds = holdsOf( await imported() );
	const r = await solve( [ 'row-gap', 'gap' ], holds );
	assert.deepEqual( r.gap, FILLED );
	assert.equal( r.writes.length, 0 );
	assert.match( heldProperty( holds, { pair: 'gen-menu-1', prop: 'row-gap', path: BAR } ), /draft line/, 'the property is held on the part itself' );
	assert.ok( Object.values( r.gaps ).every( ( g ) => 'parent-held' === g.gap && /draft line/.test( g.detail ) ) );
} );

test( 'MUST FAIL: the setting\'s held tiers are kept whichever property names it, and its other tiers are Solve\'s to write', async () => {
	const holds = holdsOf( await imported() );
	const r = await solve( [ 'column-gap' ], holds );
	assert.deepEqual( r.gap, FILLED, 'a column-gap row writes the same setting' );
	assert.deepEqual( ( await solve( [ 'column-gap' ], holds, '8px' ) ).gap, { desktop: '8px', tablet: '1px', mobile: '1px' } );
	const node = { attributes: { gap: { ...FILLED } } };
	assert.deepEqual( keepHeldTiers( holds, REF, node, { attr: 'gap', value: { desktop: '8px', tablet: '0px', mobile: '0px' } } ).write.value, { desktop: '8px', tablet: '1px', mobile: '1px' } );
	assert.equal( keepHeldTiers( holds, REF, node, { attr: 'gap', value: { tablet: '0px' }, merge: 'deep' } ).write, undefined );
} );

test( 'negative control: without the hold the gap is written over, and another block, setting or part is not held', async () => {
	assert.equal( ( await solve( [ 'row-gap' ], {} ) ).gap.mobile, '0px' );
	const holds = holdsOf( await imported() );
	const write = { attr: 'gap', value: { mobile: '0px' } };
	assert.equal( keepHeldTiers( holds, 'cr-ref-other-1', { attributes: { gap: FILLED } }, write ).write, write );
	assert.equal( heldProperty( holds, { pair: 'gen-menu-1', prop: 'gap', path: '.elsewhere' } ), null );
	assert.equal( heldProperty( holds, { pair: 'gen-menu-1', prop: 'gap', path: BAR, state: 'hover' } ), null );
} );

test( 'MUST FAIL: a line width held in the item padding is held on each item pair, not on the root', () => {
	const linePitches = { [ REF ]: { attr: 'hoursRowPadding', widths: { 375: 1 }, prop: 'padding-bottom', slots: [ '.r:nth-of-type(1)' ] } };
	const [ root, item ] = liveReads( [ { ref: REF, draft: { tpl: 'Root/1#0' } }, { ref: REF, slot: '.r:nth-of-type(1)', draft: { tpl: 'Root/2#0' } } ], { nodes: [], tree: [], writes: [], calFor: () => null, linePitches } );
	assert.equal( root.held, undefined );
	assert.match( item.held[ 'padding-bottom' ], /draft line/ );
	assert.deepEqual( item.heldTiers, { ref: REF, attr: 'hoursRowPadding', widths: [ 375 ] } );
} );
