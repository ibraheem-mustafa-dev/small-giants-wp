// A text style read on the draft element that is the block's root and holds its words (a WhatsApp button drawn inline: `font-weight:
// 500`, `font-size: 15px`) belongs to the part that draws those words. The record lists the block's every words part (the label,
// and the card's title and subline), so the root read was asked of them in setting order and the card subline, which the inline
// button does not draw, took it: the label kept the block's own weight (EC-148: 600 against the draft's 500). The part named by
// the record's `text` entries whose setting the node holds words in is asked first (lib/fill-resolve-state.mjs::textPartFirst).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { textPartFirst } from '../lib/fill-resolve-state.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const ALL = [ 375, 768, 1440 ];
const cal = loadCalibration( FIXTURE_RECORDS, 'sgs/whatsapp-cta', 'eye-care-ward-end' );
const snap = ( styles ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w: 200, h: 56 }, inFlow: true, words: 'WhatsApp 07960 5978', href: null, layoutDisplay: 'flex', layoutChildren: 2, el: '0.2' } );

function run( { attributes, styles = { display: 'flex', 'font-size': '15px', 'font-weight': '500' } } ) {
	const skeleton = [ { name: 'sgs/whatsapp-cta', draftRef: 'wa', attributes, decided: { variant: attributes.variant }, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ga' );
	const widths = Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': snap( styles ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( ALL.map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return tree[ 0 ].attributes;
}

test( 'an inline button holding its words: the root weight and size go to the label, not the card subline', () => {
	const a = run( { attributes: { variant: 'inline', label: 'WhatsApp 07960 5978' } } );
	assert.equal( a.labelFontWeight, '500' );
	assert.deepEqual( Object.keys( a ).filter( ( k ) => /^card(Title|Subline)/.test( k ) ), [] );
} );

test( 'a weight the label already has needs no write (the draft is the default 400)', () => {
	const a = run( { attributes: { variant: 'inline', label: 'WhatsApp' }, styles: { display: 'flex', 'font-weight': '400' } } );
	assert.equal( a.cardSublineFontWeight, undefined );
} );

test( 'control: a button with no label text keeps the old order (the card parts are asked, the label is not drawn)', () => {
	const a = run( { attributes: { variant: 'card' } } );
	assert.equal( a.cardSublineFontWeight, '500' );
	assert.equal( a.labelFontWeight, undefined );
} );

test( 'textPartFirst: the part holding the node\'s words first, the others in their order', () => {
	const slots = [ '.a > .sub', '.a > .title', '.label' ];
	const c = { text: { label: { path: '.label' } } };
	assert.deepEqual( textPartFirst( c, 'font-weight', slots, '', { label: 'Hi' } ), [ '.label', '.a > .sub', '.a > .title' ] );
} );

test( 'textPartFirst control: no words, a property that is not inherited, or a read on another element leaves the order', () => {
	const slots = [ '.a > .sub', '.label' ];
	const c = { text: { label: { path: '.label' } } };
	assert.deepEqual( textPartFirst( c, 'font-weight', slots, '', { label: '  ' } ), slots );
	assert.deepEqual( textPartFirst( c, 'padding-top', slots, '', { label: 'Hi' } ), slots );
	assert.deepEqual( textPartFirst( c, 'font-weight', slots, '.x', { label: 'Hi' } ), slots );
} );
