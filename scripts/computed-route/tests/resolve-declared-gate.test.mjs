import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inSwitchedMode } from '../lib/resolve-switch-gate.mjs';

const schema = JSON.parse( fs.readFileSync( new URL( '../../../plugins/sgs-blocks/src/blocks/form/block.json', import.meta.url ), 'utf8' ) ).attributes;
const rows = [ 'actionsStickyBorderColour', 'actionsBorderTopColour' ].map( ( attr_name ) => ( { attr_name } ) );
const run = ( current ) => inSwitchedMode( rows, { settings: {}, current, defaultOf: ( a ) => schema[ a ]?.default, declaredOf: ( a ) => schema[ a ]?.gatedBy } ).map( ( r ) => r.attr_name );

test( 'MUST FAIL: on a buttons row that is not pinned, its line colour is the divider\'s, not the pinned row\'s', () => {
	assert.deepEqual( run( {} ), [ 'actionsBorderTopColour' ] );
} );

test( 'NEGATIVE: a pinned buttons row keeps both as candidates', () => {
	assert.deepEqual( run( { actionsSticky: { mobile: true } } ), [ 'actionsStickyBorderColour', 'actionsBorderTopColour' ] );
} );
