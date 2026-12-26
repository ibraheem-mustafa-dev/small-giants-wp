// A skeleton holds no painting setting among its attributes (R-47-10): the writer's last step moves whatever a builder chose
// into the node's decided (lint.mjs::decidePaintingSettings). Real case: a question list that opens at once, whose builder set
// the opening time after its own move, so the help page was refused.
import assert from 'node:assert/strict';
import test from 'node:test';
import { decidePaintingSettings, lintSkeleton } from '../lint.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const tree = () => [ { name: 'sgs/container', attributes: { tagName: 'section' }, innerBlocks: [
	{ name: 'sgs/accordion', attributes: { panelDuration: 1, allowMultiple: true }, decided: { iconPosition: 'left' } },
] } ];

test( 'MUST FAIL: the opening time a builder chose is moved into decided, and the skeleton passes its lint', () => {
	const t = tree();
	assert.equal( lintSkeleton( t, db ).length, 1, 'refused as it stands' );
	decidePaintingSettings( t, db );
	assert.deepEqual( lintSkeleton( t, db ), [] );
	const [ box ] = t;
	assert.deepEqual( box.innerBlocks[ 0 ].decided, { iconPosition: 'left', panelDuration: 1 } );
	assert.deepEqual( box.innerBlocks[ 0 ].attributes, { allowMultiple: true } );
} );

test( 'negative control: a setting that paints nothing stays an attribute, and no empty decided is made', () => {
	const t = tree();
	decidePaintingSettings( t, db );
	assert.deepEqual( t[ 0 ].attributes, { tagName: 'section' } );
	assert.equal( 'decided' in t[ 0 ], false );
} );

test( 'a painting setting of any other block, at any depth, is moved the same way', () => {
	const t = [ { name: 'sgs/container', attributes: {}, innerBlocks: [ { name: 'sgs/container', attributes: {}, innerBlocks: [ { name: 'sgs/heading', attributes: { textColour: 'primary', level: 'h2' } } ] } ] } ];
	decidePaintingSettings( t, db );
	assert.deepEqual( lintSkeleton( t, db ), [] );
	assert.deepEqual( t[ 0 ].innerBlocks[ 0 ].innerBlocks[ 0 ], { name: 'sgs/heading', attributes: { level: 'h2' }, decided: { textColour: 'primary' } } );
} );
