// A part the block draws while its container is folded, and the draft's folded container does not hold, takes no space there
// (lib/fill-part-look.mjs::emptiedWhereFolded, for a locator naming that container in `noneWhenFolded`).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildLook, emptiedWhereFolded } from '../lib/fill-part-look.mjs';
import { blockRows } from '../lib/part-look-run.mjs';

const copy = ( styles, extra = {} ) => ( { key: 'k', styles, ...extra } );
const title = copy( { 'margin-bottom': '14px', 'padding-top': '15px', 'font-size': '18px', 'stack:gap-below': '16px', 'next:space': '16px' } );
const reads = ( panel ) => ( { summary: { 375: [ panel ], 768: [ copy( {} ) ], 1440: [ copy( {} ) ] } } );

test( 'MUST FAIL: the width whose folded container holds no such part gets a copy taking no space', () => {
	const out = emptiedWhereFolded( { 768: [ title ], 1440: [ title ] }, 'summary', reads( copy( {}, { folded: true } ) ) );
	const [ at ] = out[ 375 ];
	assert.deepEqual( [ at.styles[ 'margin-bottom' ], at.styles[ 'padding-top' ], at.styles[ 'stack:gap-below' ], at.styles[ 'next:space' ], at.styles[ 'font-size' ], at.folded ], [ '0px', '0px', '', '', '18px', true ] );
	assert.equal( out[ 768 ][ 0 ], title, 'a width with a reading keeps it' );
} );

test( 'a container on screen at load, or a part its folded panel does hold, is left as read', () => {
	const at768 = { 768: [ title ], 1440: [ title ] };
	assert.deepEqual( emptiedWhereFolded( at768, 'summary', reads( copy( {} ) ) )[ 375 ] ?? [], [], 'shown, not folded: nothing is made up' );
	const held = copy( { 'margin-bottom': '8px' }, { folded: true } );
	assert.equal( emptiedWhereFolded( { ...at768, 375: [ held ] }, 'summary', reads( copy( {}, { folded: true } ) ) )[ 375 ][ 0 ], held );
} );

test( 'MUST FAIL: the checkout summary title rows name the folded summary as the container that empties them', () => {
	const data = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
	const found = [];
	const walk = ( v ) => { if ( v && typeof v === 'object' ) { for ( const [ k, x ] of Object.entries( v ) ) { if ( x?.noneWhenFolded ) found.push( `${ k }:${ x.noneWhenFolded }` ); walk( x ); } } };
	walk( data );
	assert.deepEqual( found.sort(), [ 'summary-title-box:summary', 'summary-title-flex:summary' ] );
} );

test( 'MUST FAIL: the folded phone width is written to the title row\'s margin, and only through the named container', () => {
	const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
	const { rows, names } = blockRows( 'woocommerce/checkout' );
	const heading = copy( { 'margin-top': '0px', 'margin-right': '0px', 'margin-bottom': '0px', 'margin-left': '0px', 'stack:gap-below': '16px', display: 'block' } );
	const bar = copy( { display: 'block' }, { folded: true } );
	const byWidth = { summary: { 375: [ bar ], 768: [ copy( {} ) ], 1440: [ copy( {} ) ] }, 'summary-title-box': { 768: [ heading ], 1440: [ heading ] } };
	const margin = ( parts ) => buildLook( { block: 'woocommerce/checkout', rows, names, locators: { anchors: G.anchors, parts }, reads: byWidth } ).writes.find( ( w ) => w.attr === 'sgsSummaryTitleBoxMargin' )?.value;
	const { noneWhenFolded, ...unflagged } = G.parts[ 'summary-title-box' ];
	assert.equal( noneWhenFolded, 'summary' );
	assert.equal( parseFloat( margin( G.parts ).mobile.bottom ), 0 );
	assert.equal( margin( { ...G.parts, 'summary-title-box': unflagged } )?.mobile, undefined );
} );
