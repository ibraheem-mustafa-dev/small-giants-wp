// R153 (EC-223): a link outside the header whose handler opens a header mega panel links to the address of the header item that owns the
// panel. Eye Care's footer "All brands" (`<a href="#" onClick="{{ toggleMegaBrands }}">`, line 2021) opens the Brands panel on click and
// sits outside the header, so the page map records it as a bare control and the footer is written as plain text. Bean, 12 December: it is
// an ordinary link to the shop page (the address of the header's Brands item, which reaches the shop). Reads the real Eye Care handoff, read-only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { proposePageMap } from '../lib/intake-pagemap.mjs';
import { readRouting } from '../lib/intake-routing.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const EC = path.resolve( HERE, '../../../sites/eye-care-ward-end/handoff' );
const skip = ! fs.existsSync( EC ) && 'no Eye Care export';

test( 'the footer All brands link is an ordinary link to the shop page', { skip }, () => {
	const pm = proposePageMap( { folder: EC, routing: readRouting( { folder: EC } ) } );
	const src = fs.readFileSync( path.join( EC, 'Eye Care Birmingham.dc.html' ), 'utf8' ).split( '\n' );
	const line = src.findIndex( ( l ) => l.includes( 'toggleMegaBrands' ) && l.includes( '>All brands</a>' ) ) + 1;
	assert.ok( line, 'the draft holds the footer All brands link' );
	const col = src[ line - 1 ].indexOf( '<a href="#" onClick="{{ toggleMegaBrands }}">All brands' ) + 1;
	const entry = pm.linkMap.find( ( x ) => x.from.startsWith( `Eye Care Birmingham.dc.html:${ line }:${ col } ` ) );
	assert.ok( entry, 'the link map holds the link' );
	assert.deepEqual( { kind: entry.kind, slug: entry.slug }, { kind: 'row', slug: 'shop' }, `link map entry: ${ JSON.stringify( entry ) }` );
	// Negative control: the header's Brands item still opens its panel and reaches no page.
	assert.deepEqual( pm.menuItems.find( ( m ) => 'header' === m.menu ).items.find( ( it ) => 'Brands' === it.label ).targets, [ 'brands' ] );
	// Negative control: every other in-page control of the draft (the header's own opener, the other menus' toggles) stays a control.
	const others = [ '578:9', '679:15', '1621:163', '2022:285' ].map( ( at ) => pm.linkMap.find( ( x ) => x.from.startsWith( `Eye Care Birmingham.dc.html:${ at } ` ) )?.kind );
	assert.deepEqual( others, [ 'control', 'control', 'control', 'control' ] );
} );
