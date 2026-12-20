// One setting that reaches several parts holds one value (lib/fill-competing-write.mjs, called by lib/fill-resolve-element.mjs::apply): the
// value read at the setting's own part stands, a different value read at another part it reaches is reported in `unmapped`, and with no
// read from the own part the first stands. Planted writes and a planted node; the framework DB is the committed one.
import assert from 'node:assert/strict';
import test from 'node:test';
import { competingWrite } from '../lib/fill-competing-write.mjs';
import { apply } from '../lib/fill-resolve-element.mjs';
import { openDb } from '../lib/db.mjs';

const OWN = '.bar > .item:nth-of-type(1) > .link';
const ORN = '.bar > .item:nth-of-type(1) > .link > .ornament';
const CARET = '.bar > .item:nth-of-type(3) > .accordion > .caret';
const wrote = ( slot, after, attr = 'itemMotionDuration', prop = 'transition-duration' ) => ( { node: 'n', attr, prop, slot, after } );

test( 'MUST FAIL: the setting\'s own part wins over another part, in either order; the first stands when neither is its own', () => {
	assert.deepEqual( competingWrite( { writes: [ wrote( ORN, 0 ) ], node: 'n', attr: 'itemMotionDuration', value: 250, slot: OWN, own: OWN } ), { write: true, lost: wrote( ORN, 0 ) } );
	const held = competingWrite( { writes: [ wrote( OWN, 250 ) ], node: 'n', attr: 'itemMotionDuration', value: 300, slot: CARET, own: OWN } );
	assert.equal( held.write, false );
	assert.equal( held.holder.slot, OWN );
	assert.equal( competingWrite( { writes: [ wrote( ORN, 0 ) ], node: 'n', attr: 'itemMotionDuration', value: 300, slot: CARET, own: OWN } ).write, false, 'the first of two other parts stands' );
} );

test( 'negative controls: the same value, the same part, another node or setting, a tier object, a content write and no earlier write all write', () => {
	const ask = ( over ) => competingWrite( { writes: [ wrote( OWN, 250 ) ], node: 'n', attr: 'itemMotionDuration', value: 300, slot: CARET, own: OWN, ...over } );
	assert.equal( ask( { value: 250 } ).write, true, 'the same value' );
	assert.equal( ask( { slot: OWN } ).write, true, 'the same part reads again' );
	assert.equal( ask( { node: 'other' } ).write, true );
	assert.equal( ask( { attr: 'itemMotionEasing' } ).write, true );
	assert.equal( ask( { value: { desktop: '300ms' } } ).write, true, 'a tier object merges across widths' );
	assert.equal( ask( { writes: [ wrote( OWN, 250, 'itemMotionDuration', '(content)' ) ] } ).write, true, 'a content write is not a styling read' );
	assert.equal( ask( { writes: [] } ).write, true );
} );

test( 'MUST FAIL: an inherited property read at a part and again at the text inside it is one value seen twice: the inner read stands', () => {
	const writes = [ wrote( OWN, 'geist-mono', 'itemFontFamily', 'font-family' ) ];
	const inner = competingWrite( { writes, node: 'n', attr: 'itemFontFamily', value: 'heading', slot: `${ OWN } > .link-text`, own: OWN, inherited: true } );
	assert.deepEqual( [ inner.write, inner.lost?.after ], [ true, 'geist-mono' ] );
	assert.equal( competingWrite( { writes, node: 'n', attr: 'itemFontFamily', value: 'heading', slot: `${ OWN } > .link-text`, own: OWN } ).write, false, 'a property that is not inherited keeps the own part\'s value' );
} );

const stub = ( attrs = {} ) => {
	const node = { attributes: { ...attrs } };
	const st = { db: openDb(), flat: [ node ], out: { writes: [], unmapped: [], notes: [] }, calFor: () => ( { settings: { itemMotionDuration: { slot: OWN }, itemFontFamily: { slot: OWN } } } ), settled: [] };
	return { st, node };
};
const put = ( st, slot, value, prop = 'transition-duration', attr = 'itemMotionDuration' ) => apply( st, { index: 0, name: 'sgs/nav-drawer-menu' }, 'n', {}, prop, { writes: [ { attr, value, merge: 'replace' } ], how: 'fill-timing', included: {} }, slot );

test( 'MUST FAIL: apply keeps the own part\'s value, reports a rival part\'s and the one it replaced', () => {
	const { st, node } = stub();
	put( st, ORN, 0 );
	put( st, OWN, 250 );
	put( st, CARET, 300 );
	assert.equal( node.attributes.itemMotionDuration, 250 );
	assert.deepEqual( st.out.unmapped.map( ( u ) => [ u.slot, u.value ] ), [ [ ORN, '0' ], [ CARET, '300' ] ] );
	assert.match( st.out.unmapped[ 1 ].reason, /holds 250/ );
	assert.deepEqual( st.out.writes.map( ( w ) => w.after ), [ 0, 250 ] );
} );

test( 'MUST FAIL: apply lets the text\'s read of an inherited property stand over the part\'s, and reports the part\'s', () => {
	const { st, node } = stub();
	put( st, OWN, 'geist-mono', 'font-family', 'itemFontFamily' );
	put( st, `${ OWN } > .link-text`, 'heading', 'font-family', 'itemFontFamily' );
	assert.equal( node.attributes.itemFontFamily, 'heading' );
	assert.deepEqual( st.out.unmapped.map( ( u ) => [ u.slot, u.value ] ), [ [ OWN, '"geist-mono"' ] ] );
} );

test( 'MUST FAIL: a timing read at another part the setting reaches never overwrites the value read at its own part (lib/fill-timing.mjs::timingWrites)', async () => {
	const { timingWrites } = await import( '../lib/fill-timing.mjs' );
	const { openDb, settingStates } = await import( '../lib/db.mjs' );
	const db = openDb();
	const W = [ 375, 768, 1440 ];
	const cal = { elements: { '': {} }, settings: { itemMotionDuration: { slot: OWN, slots: [ OWN, CARET ], reaches: [ OWN, CARET ], property: 'transition-duration', state: null, forms: [], transform: null, reachedAt: W, effects: [], variants: [ 0 ] } } };
	const run = ( slot, earlier ) => {
		const node = { name: 'sgs/nav-drawer-menu', attributes: {}, innerBlocks: [] };
		const reads = { declared: Object.fromEntries( W.map( ( w ) => [ w, { t: { 'transition-duration': '0.3s' } } ] ) ), states: Object.fromEntries( W.map( ( w ) => [ w, { looks: { t: [] } } ] ) ) };
		const out = timingWrites( { node, ref: 'r0', rec: { index: 0, name: 'sgs/nav-drawer-menu' }, target: { id: 't', slot }, cal, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, reads, held: settingStates( db, 'sgs/nav-drawer-menu' ), earlier } );
		return { out, attrs: node.attributes };
	};
	const own = [ { node: 'r0', attr: 'itemMotionDuration', prop: 'transition-duration', slot: OWN, after: 250 } ];
	const rival = run( CARET, own );
	assert.equal( rival.attrs.itemMotionDuration, undefined, 'nothing written over the own part\'s 250' );
	assert.match( rival.out.unmapped.find( ( u ) => /rival read/.test( u.reason ) ).reason, /holds 250/ );
	// Negative controls: with no earlier write the part writes its read, and the own part itself replaces another part's.
	assert.equal( run( CARET, [] ).attrs.itemMotionDuration, 300 );
	const replaced = run( OWN, [ { ...own[ 0 ], slot: CARET, after: 400 } ] );
	assert.equal( replaced.attrs.itemMotionDuration, 300 );
	assert.match( replaced.out.unmapped.find( ( u ) => /replaced read/.test( u.reason ) ).reason, /reads 300/ );
} );
