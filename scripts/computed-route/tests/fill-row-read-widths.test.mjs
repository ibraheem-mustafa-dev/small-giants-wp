// A property the draft's code declares at some widths only (a timeline's photo box: 190px high in the touch strip, a 4 / 5 ratio on
// the desktop row) has a value at those widths alone. Its no-setting row names those widths (a JSON map), not a plain value, because
// a plain value stands for every width the element was read at, and the Custom CSS writer then held the strip's height at 1440 too
// (lib/fill-resolve-element.mjs, lib/fill-row-widths.mjs::rowWidthValues).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { rowWidthValues } from '../lib/fill-row-widths.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const THREE = [ 375, 768, 1440 ];
const DEFAULT = { display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'font-weight': '400', 'line-height': '24px', 'margin-top': '0px', 'margin-right': '0px', 'margin-bottom': '0px', 'margin-left': '0px', 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px' };
const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
const CAL = { 'sgs/text': { block: 'sgs/text', elements: { '': tiers( DEFAULT ) }, settings: {}, discovered: {} } };
const snap = ( styles ) => ( { styles: { ...DEFAULT, ...styles }, pseudo: {}, rect: { x: 0, y: 0, w: 400, h: 40 }, inFlow: true, words: '', href: null } );

// One text block; `heightAt` is the widths whose read states `height: 190px`.
function run( heightAt ) {
	const sk = [ { name: 'sgs/text', draftRef: '.a', attributes: { text: 'A' } } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const widths = Object.fromEntries( THREE.map( ( w ) => [ w, { '0:': snap( heightAt.includes( w ) ? { height: '190px' } : {} ) } ] ) );
	const decl = Object.fromEntries( THREE.map( ( w ) => [ w, { '0:': heightAt.includes( w ) ? { height: '190px' } : {} } ] ) );
	const out = fillTree( { tree, nodes: skeletonNodes( sk ), reads: { widths, declared: decl, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot, calFor: ( b ) => CAL[ b ] ?? null, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return out;
}

const heightRow = ( out ) => [ ...( out.unmapped ?? [] ), ...( out.settled ?? [] ) ].find( ( r ) => 'height' === r.property );

test( 'MUST FAIL: a height declared at 375 and 768 only is a row of those two widths, not of every width the element was read at', () => {
	const row = heightRow( run( [ 375, 768 ] ) );
	assert.ok( row, 'the height reads as a row' );
	assert.deepEqual( Object.keys( rowWidthValues( row, THREE ) ).map( Number ).sort( ( a, b ) => a - b ), [ 375, 768 ], JSON.stringify( row ) );
} );

test( 'control: a height read at every width is a plain value at every width', () => {
	const row = heightRow( run( THREE ) );
	assert.ok( row );
	assert.deepEqual( Object.keys( rowWidthValues( row, THREE ) ).map( Number ).sort( ( a, b ) => a - b ), THREE, JSON.stringify( row ) );
} );
