// A unit companion is written only beside the value it qualifies (lib/fill-resolve-element.mjs::loneUnit).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loneUnit } from '../lib/fill-resolve-element.mjs';

const unit = { attr: 'aLineHeightUnit', value: '', unit: true };
const value = { attr: 'aLineHeight', value: { desktop: 1.5 } };

test( 'MUST FAIL on the old code: a unit with no value written and none held is dropped', () => {
	assert.equal( loneUnit( unit, [ unit ], {} ), true );
	assert.equal( loneUnit( unit, [ unit ], undefined ), true );
} );

test( 'control: a unit beside its value, or beside a value the node holds, is written', () => {
	assert.equal( loneUnit( unit, [ value, unit ], {} ), false );
	assert.equal( loneUnit( unit, [ unit ], { aLineHeight: { desktop: 2 } } ), false );
} );

test( 'control: a value write is never taken for a lone unit', () => {
	assert.equal( loneUnit( value, [ value ], {} ), false );
} );
