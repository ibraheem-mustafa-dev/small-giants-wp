// Part-look writes how far a product card's colour dots grow when pointed at (EC-105): the draft's css-transition record that scales the
// dot's template element on hover (`transform: scale(1.25)`) becomes swatchHoverGrow 125. Before, nothing read the record, so no dot
// grew. Planted reads and records; no site, no draft, no browser.
// Run: SGS_NO_SITE=1 node --test tests/part-look-swatch-hover.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { evaluateModes, hoverScalesOf } from '../lib/part-look-modes.mjs';

const DATA = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'data' );
const MODES = JSON.parse( fs.readFileSync( path.join( DATA, 'part-look-modes.json' ), 'utf8' ) ).blocks[ 'sgs/product-card' ].rules;
const ROWS = [ { attr_name: 'swatchHoverGrow' } ];
const hover = ( dc, tpl, to, over = {} ) => ( { id: 'TR', mechanism: 'css-transition', trigger: { type: 'hover' }, element: { dc, template_tpl_id: tpl }, properties: [ { property: 'transform', from: null, to } ], ...over } );
const dot = ( tpl, host = 'Frame Card' ) => ( { tpl: String( tpl ), host, text: '' } );
const run = ( swatch, records ) => evaluateModes( { block: 'sgs/product-card', rules: MODES, rows: ROWS, reads: swatch ? { swatch: { 1440: swatch } } : {}, hovers: hoverScalesOf( records ) } );
const grow = ( r ) => r.writes.find( ( w ) => 'swatchHoverGrow' === w.attr )?.value;

test( 'MUST FAIL: the dots\' draft hover scale is the card\'s swatchHoverGrow as a percent', () => {
	const r = run( [ dot( 31 ), dot( 31 ) ], [ hover( 'Frame Card', '31', 'scale(1.25)' ) ] );
	assert.equal( grow( r ), 125 );
	assert.match( r.writes[ 0 ].evidence, /scales by 1.25/ );
	assert.equal( grow( run( [ dot( 31 ) ], [ hover( 'Frame Card', [ '12', '31' ], 'scale(1.08)' ) ] ) ), 108, 'a record naming several template elements counts for each' );
} );

test( 'negative controls: another element, another component, a non-scale or non-hover record, and copies that disagree write nothing', () => {
	assert.equal( grow( run( [ dot( 31 ) ], [ hover( 'Frame Card', '32', 'scale(1.25)' ) ] ) ), undefined );
	assert.equal( grow( run( [ dot( 31 ) ], [ hover( 'Other', '31', 'scale(1.25)' ) ] ) ), undefined );
	assert.equal( grow( run( [ dot( 31 ) ], [ hover( 'Frame Card', '31', 'translateY(-2px)' ) ] ) ), undefined );
	assert.equal( grow( run( [ dot( 31 ) ], [ hover( 'Frame Card', '31', 'scale(1.25)', { trigger: { type: 'scroll' } } ) ] ) ), undefined );
	assert.equal( grow( run( [ dot( 31 ) ], [ hover( 'Frame Card', '31', 'scale(1.25)', { mechanism: 'css-animation' } ) ] ) ), undefined );
	const two = run( [ dot( 31 ), dot( 40 ) ], [ hover( 'Frame Card', '31', 'scale(1.25)' ), hover( 'Frame Card', '40', 'scale(1.5)' ) ] );
	assert.equal( grow( two ), undefined );
	assert.ok( two.gaps.some( ( g ) => 'swatchHoverGrow' === g.setting && /grow by different amounts/.test( g.what ) ) );
	assert.equal( grow( run( [ dot( 31 ), dot( 40 ) ], [ hover( 'Frame Card', '31', 'scale(1.25)' ) ] ) ), undefined, 'a copy with no hover leaves the block default' );
	assert.equal( grow( run( null, [ hover( 'Frame Card', '31', 'scale(1.25)' ) ] ) ), undefined, 'no dots drawn' );
} );
