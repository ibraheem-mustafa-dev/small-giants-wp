// A repeated item that is itself a link (a tile, a row of pictures): the address and spoken name typed once on it are read with
// the item's fields (lib/fill-list-items.mjs::loopItems, lib/draft-link.mjs::elementAddress), whether they lead to the site's
// own pages or elsewhere. The footer records are what the readers wrote for a draft's row of six linked photos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { loopItems } from '../lib/fill-list-items.mjs';
import { listContentWrites } from '../lib/fill-list-content.mjs';
import { elementAddress } from '../lib/draft-link.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const record = ( name ) => JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fill-list-typed-link', name ), 'utf8' ) );
const footer = () => record( 'footer.inventory.json' );
const FACTS = record( 'footer.facts.json' );
const GRID = 'Root>SiteFooter@250#0/14#0';
const gallery = JSON.parse( fs.readFileSync( path.join( HERE, '..', '..', '..', 'plugins', 'sgs-blocks', 'src', 'blocks', 'gallery', 'block.json' ), 'utf8' ) ).attributes;

const write = ( inventory, facts = FACTS ) => {
	const db = new DatabaseSync( ':memory:' );
	db.exec( 'CREATE TABLE block_attributes ( block_slug TEXT, attr_name TEXT, attr_type TEXT, role TEXT, css_property TEXT, alt_companion_attr TEXT )' );
	db.exec( 'CREATE TABLE block_composition ( block_slug TEXT, accepts_allowed_blocks TEXT )' );
	db.exec( "INSERT INTO block_attributes VALUES ( 'sgs/gallery', 'mediaItems', 'array', 'content', NULL, NULL )" );
	const flat = [ { name: 'sgs/gallery', attributes: { className: 'cr-ref-t-0' }, innerBlocks: [] } ];
	const nodes = [ { index: 0, name: 'sgs/gallery', targets: [ { id: '0:', slot: '', finder: { tpl: GRID } } ] } ];
	const out = listContentWrites( { nodes, flat, refOf: ( n ) => n.attributes.className, facts, inventory, idxFor: () => null, db, schemaOf: () => gallery, media: {}, pages: [], linkOf: elementAddress( null ) } );
	return { items: flat[ 0 ].attributes.mediaItems ?? [], out };
};

// The records with each linked photo's typed attributes replaced by `attrs`.
const retyped = ( attrs, tag = 'a' ) => {
	const inventory = footer();
	inventory.elements.filter( ( e ) => 16 === e.tpl ).forEach( ( e ) => {
		e.tag = tag;
		e.attrs = { ...e.attrs, ...attrs };
	} );
	return inventory;
};

test( 'MUST FAIL: the outside address and spoken name typed once on a linked photo go to every item\'s link fields', () => {
	const { items } = write( footer() );
	assert.equal( items.length, 6 );
	assert.deepEqual( items.map( ( i ) => [ i.linkUrl, i.linkLabel ] ), Array( 6 ).fill( [ 'https://www.instagram.com/mamasmunches/', 'View on Instagram' ] ) );
} );

test( 'MUST FAIL: a typed root-relative address and another wording are read the same way', () => {
	const { items } = write( retyped( { href: '/offers/', 'aria-label': 'See this week\'s offers' } ) );
	assert.deepEqual( items.map( ( i ) => [ i.linkUrl, i.linkLabel ] ), Array( 6 ).fill( [ '/offers/', 'See this week\'s offers' ] ) );
} );

test( 'MUST FAIL: a typed link that goes nowhere, or only down its own page, is written nowhere and said once', () => {
	for ( const [ href, said ] of [ [ '#', /goes nowhere/ ], [ '#reviews', /section of its own page/ ] ] ) {
		const { items, out } = write( retyped( { href } ) );
		assert.deepEqual( items.map( ( i ) => i.linkUrl ), Array( 6 ).fill( undefined ) );
		assert.equal( out.handover.filter( ( h ) => said.test( h.reason ) ).length, 1, href );
	}
} );

test( 'negative control: a repeated box that is no link takes no address or spoken name', () => {
	const inventory = retyped( {}, 'div' );
	inventory.elements.filter( ( e ) => 16 === e.tpl ).forEach( ( e ) => delete e.attrs.href );
	const list = loopItems( { inventory, facts: FACTS, rootKey: GRID, linkOf: elementAddress( null ) } );
	assert.deepEqual( list.fields.map( ( f ) => f.name ), [ 'src' ] );
	assert.deepEqual( list.unlinked, [] );
} );

test( 'negative control: words on the link are its name, so a typed aria-label beside them adds no field', () => {
	const inventory = footer();
	inventory.elements.filter( ( e ) => 17 === e.tpl ).forEach( ( e ) => ( e.words = 'Shop' ) );
	const list = loopItems( { inventory, facts: FACTS, rootKey: GRID, linkOf: elementAddress( null ) } );
	assert.deepEqual( list.fields.map( ( f ) => f.name ).sort(), [ 'href', 'src' ] );
} );
