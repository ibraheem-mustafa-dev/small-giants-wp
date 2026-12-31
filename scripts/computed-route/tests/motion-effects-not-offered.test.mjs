// The run's line naming each effect a block does not offer (lib/motion-effects.mjs::notOfferedLine), read from the
// unmapped.json each surface's Fill wrote.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { notOfferedLine, placeEffect } from '../lib/motion-effects.mjs';

const offers = { qualifying: {}, elementsOf: () => null };
const schema = { 'x-sgs-effects': { magnet: {}, ripple: {} } };
const refusal = ( block, effect ) => placeEffect( { block, target: 'root', effect }, { schema, offers } ).refused;

const runOf = ( key, rows ) => {
	const out = fs.mkdtempSync( path.join( os.tmpdir(), 'not-offered-' ) );
	fs.writeFileSync( path.join( out, 'unmapped.json' ), JSON.stringify( rows ) );
	return { key, out };
};

test( 'MUST FAIL: each refused effect is named once with every surface that asked for it', () => {
	const runs = [
		runOf( 'header', [ { reason: `magnet: ${ refusal( 'sgs/cart', 'magnet' ) }` }, { reason: `magnet: ${ refusal( 'sgs/cart', 'magnet' ) }` } ] ),
		runOf( 'home', [ { reason: `magnet: ${ refusal( 'sgs/cart', 'magnet' ) }` }, { reason: `P-1: ripple: ${ refusal( 'sgs/quote', 'ripple' ) }` } ] ),
	];
	const line = notOfferedLine( runs );
	assert.ok( line.startsWith( 'effects a block does not offer, not written: sgs/cart magnet (header, home); sgs/quote ripple (home);' ), line );
} );

test( 'negative control: other rows, and a surface with no Fill, say nothing', () => {
	const other = runOf( 'home', [ { reason: 'sgs/cart declares no dragScroll setting' }, { reason: 'the file the draft does not offer' }, {} ] );
	assert.equal( notOfferedLine( [ other, { key: 'absent', out: path.join( os.tmpdir(), 'not-offered-none' ) } ] ), null );
} );
