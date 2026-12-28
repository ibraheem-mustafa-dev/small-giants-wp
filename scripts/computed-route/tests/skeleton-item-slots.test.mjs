// The items of a repeated part whose inner parts are read take the part's slot (lib/skeleton-part-census.mjs::repeatedItemSlots).
import test from 'node:test';
import assert from 'node:assert/strict';
import { repeatedItemSlots } from '../lib/skeleton-part-census.mjs';

const el = ( key, parentKey ) => ( { key, parentKey } );
// list > 2 items (their words written straight into them) > a number each.
const byKey = Object.fromEntries( [ el( 'list' ), el( 'a', 'list' ), el( 'an', 'a' ), el( 'b', 'list' ), el( 'bn', 'b' ) ].map( ( e ) => [ e.key, e ] ) );
const ITEM = ( n ) => `.l > .l__item:nth-of-type(${ n })`;
const calibration = { settings: { gap: { slot: ITEM( 1 ), slots: [ ITEM( 2 ) ] } } };
const read = ( slots, cal = calibration ) => repeatedItemSlots( { host: byKey.list, byKey, calibration: cal, slots, finder: ( e ) => ( { tpl: e.key } ) } );

test( 'MUST FAIL: the element round each item\'s read number is the item, at the item\'s own slot', () => {
	assert.deepEqual( read( { [ `${ ITEM( 1 ) } > .l__number` ]: { tpl: 'an' }, [ `${ ITEM( 2 ) } > .l__number` ]: { tpl: 'bn' } } ), { [ ITEM( 1 ) ]: { tpl: 'a' }, [ ITEM( 2 ) ]: { tpl: 'b' } } );
} );

test( 'no item is named where the parts have no box of their own, where one position is read, or where no setting is calibrated there', () => {
	assert.deepEqual( read( { [ `${ ITEM( 1 ) } > .l__number` ]: { tpl: 'a' }, [ `${ ITEM( 2 ) } > .l__number` ]: { tpl: 'b' } } ), {} );
	assert.deepEqual( read( { [ `${ ITEM( 1 ) } > .l__number` ]: { tpl: 'an' } } ), {} );
	assert.deepEqual( read( { [ `${ ITEM( 1 ) } > .l__number` ]: { tpl: 'an' }, [ `${ ITEM( 2 ) } > .l__number` ]: { tpl: 'bn' } }, { settings: {} } ), {} );
} );
