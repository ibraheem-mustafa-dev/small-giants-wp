// An icon list's circle size is a setting of its item-icon part (block.json elements.item-icon), so a draft circle's width or
// height read at the icon is written to iconBoxSize and never left as Custom CSS. Real framework DB; the calibration entry is
// the one lib/setting-record.mjs builds from the setting's row where the circle paints only once a partner (a ground) is set.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { resolve } from '../lib/resolve.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const SLOT = '.sgs-icon-list > .sgs-icon-list__item:nth-of-type(1) > .sgs-icon-list__icon';
const calibration = { elements: {}, settings: { iconBoxSize: { slot: SLOT, slots: [ SLOT ], property: 'height', properties: [ 'height', 'width' ], state: null, forms: [], reachedAt: [ 375, 768, 1440 ], fromAttributes: true } } };

test( 'MUST FAIL: a 36px circle read at the item icon is iconBoxSize, from its width or its height', () => {
	for ( const prop of [ 'width', 'height' ] ) {
		const r = resolve( { block: 'sgs/icon-list', slot: SLOT, prop, perWidth: { 375: '36px', 768: '36px', 1440: '36px' } }, { db, snapshot, calibration, log: [] } );
		assert.equal( r.gap, undefined, `${ prop }: ${ r.detail }` );
		assert.deepEqual( r.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'iconBoxSize', '36px' ] ] );
	}
} );
