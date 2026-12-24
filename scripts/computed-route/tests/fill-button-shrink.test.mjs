// A button label the draft keeps on one line and cuts with "…" (Spec 48 FR-48-134): Fill saves the label's one-line rule on the
// button (lib/fill-text-home.mjs::wordsReach) and switches on the block's shrink-to-fit setting (lib/fill-text-shrink.mjs).
// Real case: the Indus drawer button "Become A Trade Customer". The real resolver on the framework database's button rows, with
// a synthetic calibration; the database is held in memory so the setting's row is there before and after a reseed.
import test from 'node:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { frameworkDbPath } from '../lib/framework-db.mjs';

function database( { setting = true } = {} ) {
	const db = new DatabaseSync( ':memory:' );
	db.exec( `ATTACH DATABASE 'file:${ frameworkDbPath().replace( /\\/g, '/' ) }?mode=ro' AS real` );
	db.exec( "CREATE TABLE block_attributes AS SELECT * FROM real.block_attributes WHERE NOT ( block_slug = 'sgs/button' AND attr_name = 'textShrinkMin' )" );
	setting && db.exec( "INSERT INTO block_attributes ( block_slug, attr_name, attr_type, css_property, source ) VALUES ( 'sgs/button', 'textShrinkMin', 'string', 'input:text-shrink-min', 'sgs' )" );
	return db;
}

const LABEL = '.sgs-button__label';
const WIDTHS = [ 375, 768, 1024, 1440, 1920 ];
const paint = ( styles ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { display: 'block', ...styles } ] ) );
const at = ( property, forms = [] ) => ( { slot: '', slots: [ '' ], reaches: [ '', LABEL ], property, state: null, forms, transform: null, reachedAt: [ 375, 768, 1440 ], effects: [], variants: [ 0 ] } );
const CAL = {
	block: 'sgs/button',
	elements: { '': paint( { 'font-size': '18px', 'text-wrap': 'wrap' } ), [ LABEL ]: paint( { 'font-size': '18px', 'text-wrap': 'wrap' } ) },
	settings: { fontSize: at( 'font-size' ), textWrap: at( 'text-wrap' ) },
	discovered: {},
};
const snap = ( styles, extra = {} ) => ( { styles: { display: 'flex', ...styles }, pseudo: {}, rect: { x: 0, y: 0, w: 200, h: 40 }, inFlow: true, words: 'Become A Trade Customer', textLines: 1, href: null, layoutChildren: 1, ...extra } );

function run( { db = database(), size = '16px', cut = true, attributes = {} } = {} ) {
	const skeleton = [ { name: 'sgs/button', draftRef: 'btn', draftSlots: { [ LABEL ]: 'label' }, attributes, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ro' );
	const widths = Object.fromEntries( WIDTHS.map( ( w ) => [ w, {
		'0:': snap( { 'font-size': size, 'text-wrap': 'wrap' } ),
		[ `0:${ LABEL }` ]: snap( { 'font-size': size, 'text-wrap': cut ? 'nowrap' : 'wrap' }, cut ? { cutLine: parseFloat( size ) } : {} ),
	} ] ) );
	const reads = { widths, declared: Object.fromEntries( WIDTHS.map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => CAL, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { attributes: tree[ 0 ].attributes, out };
}

test( 'MUST FAIL: a label the draft cuts on one line saves the one-line rule and a smallest size of 14px', () => {
	const { attributes, out } = run();
	assert.equal( attributes.textWrap, 'nowrap' );
	assert.equal( attributes.textShrinkMin, '14px' );
	assert.equal( out.writes.filter( ( w ) => 'text-shrink' === w.how ).length, 1 );
} );

test( 'a label the draft draws at exactly 14px still takes the setting', () => {
	assert.equal( run( { size: '14px' } ).attributes.textShrinkMin, '14px' );
} );

test( 'negative controls: a label that is not cut, one under 14px, a block without the setting, and a value already held', () => {
	assert.equal( run( { cut: false } ).attributes.textShrinkMin, undefined );
	assert.equal( run( { size: '13px' } ).attributes.textShrinkMin, undefined );
	assert.equal( run( { db: database( { setting: false } ) } ).attributes.textShrinkMin, undefined );
	assert.equal( run( { attributes: { textShrinkMin: '15px' } } ).attributes.textShrinkMin, '15px' );
} );

// The read fact the rule stands on (lib/fill-read-collect.mjs::collectMany), in a real browser: the link is the element read and
// the span inside it cuts the words, as the draft's drawer button is written; all three declarations, or no cut.
test( 'MUST FAIL: the draft read gives the size of a label kept on one line and cut with "…", and 0 for any other', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-button-shrink-' ) );
	const ONE = 'min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
	const span = ( style ) => `<span style="${ style }">Become A Trade Customer</span>`;
	const links = {
		cut: `<svg width="16" height="16"><title>Arrow</title></svg>${ span( ONE ) }`,
		wraps: span( 'min-width:0;overflow:hidden;text-overflow:ellipsis' ),
		spills: span( 'min-width:0;white-space:nowrap;text-overflow:ellipsis' ),
		clips: span( 'min-width:0;white-space:nowrap;overflow:hidden' ),
		beside: `${ span( ONE ) }<small>New</small>`,
	};
	fs.writeFileSync( path.join( dir, 'index.html' ), `<!doctype html><meta charset="utf-8"><main style="font-size:16px">${ Object.entries( links ).map( ( [ name, inner ] ) => `<a class="${ name }" href="#" style="display:flex;width:160px">${ inner }</a>` ).join( '' ) }</main>` );
	const served = await serveDraft( dir );
	try {
		const nodes = skeletonNodes( [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: Object.keys( links ).map( ( name ) => ( { name: 'sgs/button', draftRef: `.${ name }`, attributes: {} } ) ) } ] );
		const read = await readDraft( { url: served.url, nodes, headless: true, sweep: false } );
		const cut = Object.fromEntries( nodes.slice( 1 ).map( ( n ) => [ n.node.draftRef, read.widths[ 375 ][ `${ n.index }:` ].cutLine ] ) );
		assert.deepEqual( cut, { '.cut': 16, '.wraps': 0, '.spills': 0, '.clips': 0, '.beside': 0 } );
	} finally {
		await served.close();
	}
} );
