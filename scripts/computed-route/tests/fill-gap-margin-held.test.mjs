// A child's own margin-bottom read (0 beside a 6px row gap) is held by the gap-as-margin write already made at that child, so the
// child's read does not replace the gap's value (a text tile's title over its subtitle, Eye Care's brands panel, 2026-12-20).
import test from 'node:test';
import assert from 'node:assert/strict';
import { heldByGapMargin } from '../lib/fill-gap-margin.mjs';

const TITLE = '.sgs-card-grid__item:nth-of-type(1) > .sgs-card-grid__body > .sgs-card-grid__title';
const rec = { index: 3 };
const st = ( writes ) => ( { flat: [ , , , { name: 'sgs/card-grid', attributes: { className: 'cr-ref-x-3' } } ], out: { writes } } );
const gap = { node: 'cr-ref-x-3', slot: TITLE, attr: 'titleMarginBottom', how: 'equivalent:gap-as-margin' };
const ask = ( writes, extra = {}, target = { slot: TITLE } ) => heldByGapMargin( { ...st( [ gap ] ), ...extra }, rec, target, writes );

test( 'MUST FAIL: the title\'s own margin read is held by the gap write made at the title', () => {
	assert.deepEqual( ask( [ { attr: 'titleMarginBottom' } ] ), [ 'titleMarginBottom' ] );
} );

test( 'negative controls: another setting, another slot, another node, a superseded or non-gap write, and no write are not held', () => {
	assert.equal( ask( [ { attr: 'subtitleMarginBottom' } ] ), null, 'another setting' );
	assert.equal( ask( [ { attr: 'titleMarginBottom' }, { attr: 'subtitleMarginBottom' } ] ), null, 'one write of two is not the gap\'s' );
	assert.equal( ask( [ { attr: 'titleMarginBottom' } ], {}, { slot: `${ TITLE }x` } ), null, 'another slot' );
	assert.deepEqual( ask( [ { attr: 'titleMarginBottom' } ], {}, { slot: TITLE.replace( '(1)', '(2)' ) } ), [ 'titleMarginBottom' ], 'another copy of the repeated item: one setting holds every copy' );
	assert.equal( ask( [ { attr: 'titleMarginBottom' } ], st( [ { ...gap, node: 'other' } ] ) ), null, 'another node' );
	assert.equal( ask( [ { attr: 'titleMarginBottom' } ], st( [ { ...gap, supersededBy: 9 } ] ) ), null, 'a superseded write' );
	assert.equal( ask( [ { attr: 'titleMarginBottom' } ], st( [ { ...gap, how: 'single' } ] ) ), null, 'a write that is not the gap\'s' );
	assert.equal( ask( [] ), null, 'no write' );
} );
