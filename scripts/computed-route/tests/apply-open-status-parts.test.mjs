// An open-status badge whose parts alone name draft elements still takes their colours. Run: node --test tests/apply-open-status-parts.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { decideSurface, partTargets } from '../apply.mjs';
import { chrome } from '../lib/apply-family-chrome.mjs';
import { originMap, skeletonNodes } from '../lib/fill-skeleton.mjs';
import { pairsReport } from '../lib/apply-targets.mjs';

const parts = { '.badge > .x__pill': { tpl: 'Root/9#0' }, '.badge > .x__dot': { tpl: 'Root/10#0' } };
const origin = originMap( skeletonNodes( [
	{ name: 'sgs/business-info', draftSlotsOnly: true, draftSlots: parts, attributes: { displayType: 'open-status' } },
	{ name: 'sgs/business-info', draftRef: { tpl: 'Root/12#0' }, attributes: { displayType: 'open-status' } },
] ), [ 'cr-ref-s-0', 'cr-ref-s-1' ] );
const saved = {
	'cr-ref-s-0': { block: 'sgs/business-info', attrs: { displayType: 'open-status', openStatusShowLine: false } },
	'cr-ref-s-1': { block: 'sgs/business-info', attrs: { displayType: 'open-status', openStatusShowPill: false } },
};
const face = ( text, color, ground ) => ( { text, box: { w: 102, h: 32 }, styles: { display: 'flex', color, 'background-color': ground } } );
const dot = ( ground ) => ( { box: { w: 8, h: 8 }, styles: { display: 'block', 'background-color': ground } } );

test( 'MUST FAIL: a badge read by its parts alone takes the pill and dot colours of both states', () => {
	const { pairs } = pairsReport( {}, origin );
	assert.deepEqual( pairs.map( ( p ) => p.ref ), [ 'cr-ref-s-1' ], 'its parts never pair the block itself' );
	const added = partTargets( { families: [ chrome ], origin, saved, pairs } );
	assert.deepEqual( added.map( ( t ) => [ t.ref, t.tpl, t.aux[ 0 ].tpl ] ), [ [ 'cr-ref-s-0', 'Root/9#0', 'Root/10#0' ] ] );
	const [ { key, aux: [ { key: dotKey } ] } ] = added;
	const facts = { [ key ]: face( 'Open now', 'rgb(184, 240, 184)', 'rgba(120, 200, 120, 0.16)' ), [ dotKey ]: dot( 'rgb(110, 224, 122)' ) };
	const side = { 1440: { facts, headerHeight: 0, animate: [] } };
	const closed = { draft: { [ key ]: face( 'Closed', 'rgb(255, 255, 255)', 'rgba(255, 255, 255, 0.1)' ), [ dotKey ]: dot( 'rgb(232, 161, 58)' ) }, animate: [] };
	const { ops, rows } = decideSurface( { surface: { name: 's', postId: 7, pairs: added, coverage: false }, drafts: side, lives: { 1440: { facts: {} } }, blocks: { 7: { blocks: saved } }, families: [ chrome, { name: 'other', decide: () => assert.fail( 'no other family reads a part target' ) } ], ledger: new Map(), closed, records: [], recordsIndex: new Map() } );
	assert.deepEqual( rows.map( ( r ) => r.status ), [ 'written' ] );
	assert.deepEqual( Object.fromEntries( ops.flatMap( ( o ) => o.writes ).map( ( w ) => [ w.attr, w.value ] ) ), { openStatusOpenText: '#B8F0B8', openStatusClosedText: '#FFFFFF', openStatusOpenBackground: '#78C87829', openStatusClosedBackground: '#FFFFFF1A', openStatusOpenDot: '#6EE07A', openStatusClosedDot: '#E8A13A' } );
} );

test( 'a block a pair already reaches, or one that is no open-status badge, gets no part target', () => {
	assert.deepEqual( partTargets( { families: [ chrome ], origin, saved, pairs: [ { ref: 'cr-ref-s-0' } ] } ), [] );
	assert.deepEqual( partTargets( { families: [ chrome ], origin, saved: { 'cr-ref-s-0': { block: 'sgs/business-info', attrs: { displayType: 'hours' } } }, pairs: [] } ), [] );
} );
