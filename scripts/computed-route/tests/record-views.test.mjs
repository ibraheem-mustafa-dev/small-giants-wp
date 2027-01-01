// lib/record-views.mjs and the record jobs of lib/after-clone-surface.mjs::jobsOf, on a made-up shop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { recordViews, recordUrls } from '../lib/record-views.mjs';
import { jobsOf, WIDTHS } from '../lib/after-clone-surface.mjs';

const write = ( file, data ) => {
	fs.mkdirSync( path.dirname( file ), { recursive: true } );
	fs.writeFileSync( file, JSON.stringify( data ) );
};
const product = ( draftId, type = 'simple', badge = null ) => ( { draftId, slug: `the-${ draftId }`, name: draftId, type, card: badge ? { badge } : {} } );

// A shop whose draft picks a product by `?thing=`, or by a state key.
function shop( products, { source = { productPage: 'Item.dc.html' }, branches = null } = {} ) {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'record-views-' ) );
	const client = path.join( repo, 'sites', 'shop' );
	write( path.join( client, 'build', 'catalogue.json' ), { source, products } );
	write( path.join( client, 'handoff', 'surfaces.json' ), { records: [ { route: `Item.dc.html?thing=${ products[ 1 ]?.draftId }` } ] } );
	branches && write( path.join( client, 'build', 'skeleton', 'product.inventory.json' ), { productTexts: { branches } } );
	return { repo, client: 'shop', key: 'product', liveUrl: `http://shop.test/product/the-${ products[ 0 ].draftId }/` };
}

test( 'a record whose type, badge or branch differs has a view of its own, and only the first of each view', () => {
	const at = shop( [ product( 'a', 'variable' ), product( 'b' ), product( 'c' ), product( 'd', 'simple', 'New' ), product( 'e' ), product( 'f', 'variable' ) ], { branches: [ { draws: [ 'e' ] } ] } );
	const view = recordViews( at );
	assert.equal( view.param, 'thing' );
	assert.equal( view.stateKey, null );
	assert.deepEqual( view.records.map( ( r ) => r.id ), [ 'b', 'd', 'e' ] );
	assert.deepEqual( recordUrls( view, view.records[ 0 ], { draftUrl: 'http://draft.test/Item.dc.html#top', liveUrl: at.liveUrl } ), { draftUrl: 'http://draft.test/Item.dc.html?thing=b#top', liveUrl: 'http://shop.test/product/the-b/' } );
} );

test( 'a uniform shop adds no view', () => {
	assert.equal( recordViews( shop( [ product( 'a' ), product( 'b' ), product( 'c' ) ] ) ), null );
} );

test( 'a draft that picks a record by a state key keeps its address', () => {
	const at = shop( [ product( '1' ), product( '2', 'variable' ) ], { source: { productPage: 'Item.dc.html', stateKey: 'curId' } } );
	const view = recordViews( at );
	assert.equal( view.stateKey, 'curId' );
	assert.equal( view.param, null );
	assert.equal( recordUrls( view, view.records[ 0 ], { draftUrl: 'http://draft.test/#@state/page=item', liveUrl: at.liveUrl } ).draftUrl, 'http://draft.test/#@state/page=item' );
} );

test( 'each record view is read at rest at every width, under a name of its own', () => {
	const cfg = { states: [ { name: 'desktop' } ] };
	const { jobs } = jobsOf( { key: 'product', cfg, act: false, records: [ { id: 'b' } ] } );
	const own = jobs.filter( ( j ) => j.record );
	assert.deepEqual( own.map( ( j ) => [ j.kind, j.width, j.record, j.state ] ), WIDTHS.map( ( w ) => [ 'rest', w, 'b', 'the b record' ] ) );
	assert.equal( jobsOf( { key: 'product', cfg, act: false } ).jobs.some( ( j ) => j.record ), false );
} );
