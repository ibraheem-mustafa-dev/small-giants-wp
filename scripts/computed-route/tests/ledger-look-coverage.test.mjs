// Which painted properties the clone ledger reads (lib/ledger-look-coverage.mjs): a property the framework paints that the read list lacks is named.
// The case that must fail: the list without `vertical-align`. Negative control: the real list names every one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOK_PROPS } from '../lib/ledger-page.mjs';
import { unreadPainted, paintedProperties } from '../lib/ledger-look-coverage.mjs';
import { openDb } from '../lib/db.mjs';

const painted = ( ...names ) => names.map( ( property ) => ( { property, from: 'test' } ) );

test( 'a painted property the read list lacks is named; one it holds, or whose longhands it holds, is not', () => {
	assert.deepEqual( unreadPainted( [ 'color' ], painted( 'color', 'vertical-align' ) ).map( ( x ) => x.property ), [ 'vertical-align' ] );
	assert.deepEqual( unreadPainted( [ 'color', 'vertical-align' ], painted( 'vertical-align', 'color' ) ), [] );
	assert.deepEqual( unreadPainted( [ 'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width' ], painted( 'border-width' ) ), [], 'a shorthand is read when its longhands are' );
	assert.deepEqual( unreadPainted( [ 'border-top-width' ], painted( 'border-width' ) ).map( ( x ) => x.property ), [ 'border-width' ], 'negative control: one longhand is not the shorthand' );
	assert.deepEqual( unreadPainted( [], painted( 'width', 'height' ) ), [], 'the box is read as the element\'s own size' );
} );

test( 'the ledger\'s read list holds vertical-align and every property the framework paints (the DB, the inventory\'s resolved set and the paint defaults)', () => {
	const db = openDb();
	try {
		const all = paintedProperties( db );
		assert.ok( all.length > 50 );
		assert.ok( LOOK_PROPS.includes( 'vertical-align' ) );
		assert.deepEqual( unreadPainted( LOOK_PROPS, all ).map( ( x ) => x.property ), [] );
		assert.deepEqual( unreadPainted( LOOK_PROPS.filter( ( p ) => 'vertical-align' !== p ), all ).map( ( x ) => x.property ), [ 'vertical-align' ], 'the list without it is refused, by that property alone' );
	} finally {
		db.close?.();
	}
} );
