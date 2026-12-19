// The order confirmation is read at an order that exists (lib/order-address.mjs): a run without Fill, and the clone ledger, never use the
// address of the test order an earlier run deleted.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isOrderSurface, pointAtOrder, withOrderAddress } from '../lib/order-address.mjs';
import { walkerConfigs } from '../lib/fill-config.mjs';

const NEW = '/checkout/order-received/8/?key=wc_order_b';
const CONFIG = 'export default {\n\tdraft: { url: "http://127.0.0.1:5000/" },\n\tlive: { url: "http://localhost:8141/checkout/order-received/7/?key=wc_order_a" },\n};\n';

test( 'the live url moves to the order, on its own origin, and nothing else changes', () => {
	assert.equal( withOrderAddress( CONFIG, NEW ), CONFIG.replace( 'order-received/7/?key=wc_order_a', 'order-received/8/?key=wc_order_b' ) );
	assert.throws( () => withOrderAddress( 'export default {};', NEW ), /names no live url/ );
} );

test( 'the config Fill writes is one it can move', () => {
	const { baseText } = walkerConfigs( { surface: 's', nodes: [], tree: [], draftUrl: 'http://127.0.0.1:5000/', liveUrl: 'http://localhost:8141/checkout/order-received/7/?key=a', open: null, divergences: [], state: null } );
	assert.match( withOrderAddress( baseText, NEW ), /live: \{ url: "http:\/\/localhost:8141\/checkout\/order-received\/8\/\?key=wc_order_b"/ );
} );

test( 'only the files that exist are written', () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'order-address-' ) );
	const file = path.join( dir, 'a.mjs' );
	fs.writeFileSync( file, CONFIG );
	assert.deepEqual( pointAtOrder( [ file, path.join( dir, 'none.mjs' ) ], NEW ), [ file ] );
	assert.match( fs.readFileSync( file, 'utf8' ), /wc_order_b/ );
	fs.rmSync( dir, { recursive: true } );
} );

test( 'the confirmation template copy is an order surface; another template is not', () => {
	assert.equal( isOrderSurface( { target: { template: 'order-confirmation' }, copy: { from: 'fill' } } ), true );
	assert.equal( isOrderSurface( { target: { template: 'checkout' }, copy: { from: 'fill' } } ), false );
	assert.equal( isOrderSurface( undefined ), false );
} );
