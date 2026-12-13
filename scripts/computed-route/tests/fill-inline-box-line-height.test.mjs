// lib/fill-normal-keywords.mjs::inlineBoxLineHeight, wired in lib/fill-resolve-element.mjs (Spec 48 FR-48-8, Fill's element pass): an inline
// box with a frame of its own (a count badge drawn as a pill beside a heading) paints its font's content area plus its padding and border, not
// its line-height; the block that stands for it paints a paragraph whose line height IS the box. The line height written is the draft box's
// measured height less its vertical padding and border, so the clone's pill is as tall as the draft's.
// Real inputs (tests/fixtures/fill-inline-box-line-height/inline-elements.json, from each client's saved skeleton inventories): Mama's basket counter
// (inline span, padding 4px 12px, 2px border, 44px tall at 1440 where its line-height 1 reads 27.2px), and two inline elements with no
// vertical frame, Indus's careers asterisk and Eye Care's contact phone link, which keep the line height they read. No inventory of the
// three clients holds another inline element with words and a vertical frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { inlineBoxLineHeight } from '../lib/fill-normal-keywords.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const ELEMENTS = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fill-inline-box-line-height', 'inline-elements.json' ), 'utf8' ) );
const [ COUNTER, ASTERISK, PHONE ] = ELEMENTS;
const db = openDb();
const FIVE = [ 375, 768, 1024, 1440, 1920 ];
const THREE = [ 375, 768, 1440 ];
const DEFAULT = { display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'font-weight': '400', 'line-height': '24px', 'letter-spacing': 'normal', 'text-transform': 'none', 'background-color': 'rgba(0, 0, 0, 0)', 'box-shadow': 'none', 'margin-top': '0px', 'margin-right': '0px', 'margin-bottom': '0px', 'margin-left': '0px', 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px', 'row-gap': '0px', 'column-gap': '0px' };
const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
const setting = ( property ) => ( { slot: '', slots: [ '' ], reaches: [ '' ], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
const CAL = {
	'sgs/text': { block: 'sgs/text', elements: { '': tiers( DEFAULT ) }, settings: { fontSize: setting( 'font-size' ), lineHeight: setting( 'line-height' ), padding: setting( 'padding' ) }, discovered: {} },
	'sgs/container': { block: 'sgs/container', elements: { '': tiers( DEFAULT ) }, settings: { padding: setting( 'padding' ) }, discovered: {} },
};
const calFor = ( block ) => CAL[ block ] ?? null;

// The read of a fixture element at width `w` (the nearest read width at or below it), as lib/fill-read.mjs shapes it.
const readAt = ( el, w, over = {} ) => {
	const one = el.widths[ String( w < 768 ? 375 : w < 1440 ? 768 : 1440 ) ];
	return { styles: { ...DEFAULT, ...one.styles, display: one.display, ...over.styles }, pseudo: {}, rect: { x: 0, y: 0, w: one.box.w, h: one.box.h }, inFlow: true, words: el.words, href: null, textLines: over.textLines ?? 1 };
};
// Fill's attributes for one inline element in a container.
function fill( el, over = {} ) {
	const sk = [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [ { name: 'sgs/text', draftRef: '.a', attributes: { text: el.words } } ] } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': { styles: { ...DEFAULT }, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 60 }, inFlow: true, words: '', href: null }, '1:': readAt( el, w, over ) } ] ) );
	fillTree( { tree, nodes: skeletonNodes( sk ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return tree[ 0 ].innerBlocks[ 0 ].attributes;
}
// The painted box of a block paragraph at width `w`: its line height plus its vertical padding and border.
const lineHeightAt = ( attrs, key, fontPx ) => Math.round( attrs.lineHeight[ key ] * fontPx );

test( 'MUST FAIL: Mama\'s basket counter (inline pill, 44px tall at 1440) is written the line height that paints the draft\'s box, not its line-height of 1', () => {
	const attrs = fill( COUNTER );
	assert.deepEqual( attrs.lineHeight, { mobile: 1.136, tablet: 1.157, desktop: 1.176 } );
	assert.equal( lineHeightAt( attrs, 'desktop', 27.2 ) + 12, 44, 'content 32px plus 8px padding and 4px border is the draft\'s 44px' );
	assert.equal( lineHeightAt( attrs, 'tablet', 21.6 ) + 12, 37 );
	assert.equal( lineHeightAt( attrs, 'mobile', 17.6 ) + 12, 32 );
} );

test( 'control: the same element as an inline-block keeps the line height it reads (an inline-block already paints its line box), and one wrapping to two lines does too', () => {
	const flat = fill( COUNTER, { styles: { display: 'inline-block' } } );
	assert.ok( ! flat.lineHeight || [ 1, '1' ].includes( flat.lineHeight ) || 1 === flat.lineHeight?.desktop, JSON.stringify( flat.lineHeight ) );
	const two = fill( COUNTER, { textLines: 2 } );
	assert.ok( ! two.lineHeight || [ 1, '1' ].includes( two.lineHeight ) || 1 === two.lineHeight?.desktop, JSON.stringify( two.lineHeight ) );
} );

test( 'control: Indus\'s inline asterisk and Eye Care\'s inline phone link have no vertical frame, so their line heights are not rewritten to their boxes', () => {
	for ( const el of [ ASTERISK, PHONE ] ) {
		const read = el.widths[ '1440' ];
		const ratio = Math.round( ( parseFloat( read.styles[ 'line-height' ] ) / parseFloat( read.styles[ 'font-size' ] ) ) * 1000 ) / 1000;
		const attrs = fill( el );
		const written = attrs.lineHeight?.desktop ?? attrs.lineHeight;
		assert.ok( undefined === written || ratio === Number( written ), `${ el.client } ${ el.words }: ${ JSON.stringify( attrs.lineHeight ) } against ${ ratio }` );
		assert.notEqual( Number( written ), Math.round( ( read.box.h / parseFloat( read.styles[ 'font-size' ] ) ) * 1000 ) / 1000, `${ el.client }: the line height is not the box height` );
	}
} );

test( 'inlineBoxLineHeight: only line-height, only an inline box, and a draft that already paints the box is left alone', () => {
	const snaps = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, readAt( COUNTER, w ) ] ) );
	const draft = { 375: '17.6px', 768: '21.6px', 1440: '27.2px' };
	assert.deepEqual( inlineBoxLineHeight( 'font-size', draft, { snaps } ).changed, [] );
	const done = inlineBoxLineHeight( 'line-height', draft, { snaps } );
	assert.deepEqual( done.draft, { 375: '20px', 768: '25px', 1440: '32px' } );
	assert.deepEqual( done.declared, { 375: '1.136', 768: '1.157', 1440: '1.176' } );
	assert.deepEqual( done.changed.map( ( c ) => c.width ), [ 375, 768, 1440 ] );
	assert.deepEqual( inlineBoxLineHeight( 'line-height', { 375: '20px', 768: '25px', 1440: '32px' }, { snaps } ).changed, [], 'a line height that already paints the box is not rewritten' );
	assert.deepEqual( inlineBoxLineHeight( 'line-height', { 1440: '20.925px' }, { snaps: { 1440: readAt( ASTERISK, 1440 ) } } ).changed, [], 'no vertical frame: left as read' );
} );
