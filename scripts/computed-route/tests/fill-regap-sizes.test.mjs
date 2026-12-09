// A pass that asks the resolver again (lib/fill-regap.mjs::reresolve: the width ladder, the size pass) hands it the element's
// read width and height, as the main pass does, so a setting that paints one length onto several properties is tied to a
// length row only where the element's exact sizes agree (lib/resolve.mjs::otherSizeAgrees). Without them the width ladder
// wrote Eye Care's bag count's 14px line-height into sgs/cart pillBadgeSize, which paints it as the bubble's height too, and
// the 20px round bubble drew as a 19x14 oval.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { reresolve } from '../lib/fill-regap.mjs';

const db = openDb();
const BADGE = '.sgs-cart__trigger > .sgs-cart__badge';
const badgeSize = { slot: BADGE, slots: [ BADGE ], state: null, forms: [], reachedAt: [ 375, 768, 1440 ], effects: [], tiers: [ [] ], property: 'height', properties: [ 'height', 'line-height', 'min-width' ] };
const run = ( styles ) => reresolve( {
	rec: { name: 'sgs/cart' }, node: { attributes: {} }, target: { id: 't' }, slot: BADGE, prop: 'line-height', draft: { 375: '14px', 768: '14px', 1440: '14px' },
	ctx: { db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: () => ( { settings: { pillBadgeSize: badgeSize } } ),
		reads: { widths: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { t: { styles } } ] ) ) } },
} );

test( 'MUST FAIL: a re-asked length row is not written to a setting that paints it as a height the element reads otherwise', () => {
	const r = run( { height: '20px', width: '20.2188px' } );
	assert.equal( r.writes, undefined, JSON.stringify( r.writes ) );
} );

test( 'negative controls: an agreeing height, and an unread one, keep the setting', () => {
	assert.deepEqual( run( { height: '14px' } ).writes?.map( ( w ) => w.attr ), [ 'pillBadgeSize' ] );
	assert.deepEqual( run( {} ).writes?.map( ( w ) => w.attr ), [ 'pillBadgeSize' ] );
} );
