// tools/width-loss-scan.mjs: the detector for a value Fill wrote at a width where it had judged the property to paint nothing.
// Self-tested on a planted report (the bag count's top and right, Eye Care's header) and on the report with the row's widths kept.
// Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { widthLoss } from '../tools/width-loss-scan.mjs';

const SLOT = '.sgs-cart__trigger > .sgs-cart__badge';
const row = ( o ) => ( { node: 'cr-ref-header-12', block: 'sgs/cart', slot: SLOT, property: 'top', value: '-6px', ...o } );
const notPainted = ( w ) => row( { reason: 'not-painted', widths: [ w ] } );

test( 'MUST FAIL: a residual row written at widths the same Fill judged not painted is reported with those widths', () => {
	const planted = { settled: [ notPainted( 768 ), notPainted( 1440 ), row( { reason: 'residual-css', widths: [ 375, 768, 1440 ] } ) ] };
	assert.deepEqual( widthLoss( planted ).map( ( h ) => [ h.property, h.slot, h.widths ] ), [ [ 'top', SLOT, [ 768, 1440 ] ] ] );
} );

test( 'negative control: the residual row keeping its own widths, another property, another part and another node are not reported', () => {
	assert.deepEqual( widthLoss( { settled: [ notPainted( 768 ), notPainted( 1440 ), row( { reason: 'residual-css', widths: [ 375 ] } ) ] } ), [] );
	const other = { settled: [ notPainted( 768 ), row( { reason: 'residual-css', widths: [ 375, 768 ], property: 'right' } ), row( { reason: 'residual-css', widths: [ 768 ], slot: '' } ), row( { reason: 'residual-css', widths: [ 768 ], node: 'cr-ref-header-13' } ) ] };
	assert.deepEqual( widthLoss( other ), [] );
	// A hover row is another look from the resting one (Mama's footer link underline colour: not painted at rest, painted on hover).
	assert.deepEqual( widthLoss( { settled: [ notPainted( 768 ), row( { reason: 'residual-css', widths: [ 375, 768 ], state: 'hover' } ) ] } ), [] );
	assert.deepEqual( widthLoss( {} ), [] );
} );
