// What a draft does with its listing's list (Spec 48 FR-48-61; lib/draft-list.mjs): a list the logic never cuts is drawn
// whole, so the built shop asks for as many products at once as each batch setting takes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isCut } from '../lib/draft-list.mjs';
import { logicOf } from '../lib/shop-parts-logic.mjs';
import { decideShopOptions, readShopArtefacts } from '../lib/site-build-shop-options.mjs';

const REPO = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const draft = ( body ) => logicOf( `<x-dc><sc-for list="{{ shown }}" as="p">{{ p.name }}</sc-for></x-dc>
<script type="text/x-dc" data-dc-script>class Component extends DCLogic { renderVals() { ${ body } } }</script>` );

test( 'MUST FAIL: a list the logic never cuts is whole; a copy of it is not a cut', () => {
	assert.equal( isCut( draft( 'const shown = M.products.filter( ( p ) => p.on ).slice().sort(); return { shown };' ), '{{ shown }}' ), false );
	assert.equal( isCut( draft( 'const all = M.products.filter( ( p ) => p.on ); const shown = [ ...all ]; return { shown };' ), 'shown' ), false );
} );

test( 'MUST FAIL: a list cut to a part, or made from a cut list, is not whole', () => {
	assert.equal( isCut( draft( 'const shown = M.products.slice( 0, this.state.limit ); return { shown };' ), '{{ shown }}' ), true );
	assert.equal( isCut( draft( 'const page = M.products.slice( 8, 16 ); const shown = page.map( ( p ) => p ); return { shown };' ), '{{ shown }}' ), true );
	assert.equal( isCut( draft( 'return { shown: M.products.slice( 0, 12 ) };' ), '{{ shown }}' ), true );
	assert.equal( isCut( draft( 'let shown = M.products; if ( this.state.short ) shown = shown.slice( 0, 4 ); return { shown };' ), '{{ shown }}' ), true );
} );

test( 'MUST FAIL: what a mapper cuts inside each item is not the list being cut', () => {
	assert.equal( isCut( draft( 'const deco = ( p ) => ( { ...p, cols: p.cols.slice( 0, 4 ) } ); const shown = M.products.map( deco ); return { shown };' ), '{{ shown }}' ), false );
	assert.equal( isCut( draft( 'const shown = M.products.map( ( p ) => p.cols.slice( 0, 4 ) ); return { shown };' ), '{{ shown }}' ), false );
} );

const BATCH = [ 'sgs_shop_batch_size', 'sgs_shop_desktop_first_load' ];
const batches = ( artefacts ) => {
	const { set, unread } = decideShopOptions( artefacts );
	return BATCH.map( ( o ) => set[ o ]?.value ?? unread.find( ( u ) => u.option === o )?.why );
};

test( 'MUST FAIL: a shop draft that draws every result takes the largest batch and first load the settings allow', () => {
	const artefacts = readShopArtefacts( { repo: REPO, client: 'eye-care-ward-end' } );
	assert.deepEqual( batches( artefacts ), [ 60, 200 ] );
} );

test( 'MUST FAIL: a shop draft that cuts its results keeps the theme\'s batches', () => {
	const artefacts = readShopArtefacts( { repo: REPO, client: 'eye-care-ward-end' } );
	const source = artefacts.source.replace( /\bresults,\s/, 'results: results.slice( 0, this.state.shown ), ' );
	assert.notEqual( source, artefacts.source, 'the draft hands its list to the template as `results`' );
	const [ batch, first ] = batches( { ...artefacts, source } );
	assert.match( String( batch ), /cuts its list/ );
	assert.match( String( first ), /cuts its list/ );
} );
