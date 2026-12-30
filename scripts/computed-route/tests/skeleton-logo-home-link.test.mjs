// A logo is a link to the home page only where the draft's link round it goes there (lib/skeleton-write-content.mjs::linkedHome):
// sgs/responsive-logo `linkToHome` and the drawer's own `chromeLogoLink` are both on by default, so a logo the draft draws as a
// plain picture, or inside a link to another page, has the setting written off. The drawers are the saved inventories of
// tests/fixtures/skeleton-drawer-top-row/ (one draft links its phone menu's logo home, two do not); the logo blocks are invented
// pages. Mutation list: tests/skeleton-logo-home-link.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { N, run, find } from './fixtures/skeleton-widgets/build.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const FIX = path.join( HERE, 'fixtures', 'skeleton-drawer-top-row' );
const read = ( f ) => JSON.parse( fs.readFileSync( path.join( FIX, f ), 'utf8' ) );
const db = openDb();
const DRAWERS = {
	linked: { client: 'indus-foods', files: 'indus-drawer', surface: 'drawer-site-menu', component: 'Indus Foods Website v2' },
	unlinkedA: { client: 'mamas-munches-redesign', files: 'mamas-drawer', surface: 'drawer-menu', component: 'Home' },
	unlinkedB: { client: 'eye-care-ward-end', files: 'eye-drawer', surface: 'drawer-eye-care-birmingham', component: 'Eye Care Birmingham' },
};

function drawer( which ) {
	const c = DRAWERS[ which ];
	const log = console.log;
	console.log = () => {};
	try {
		const r = proposeSkeleton( { inventory: read( `${ c.files }.inventory.json` ), facts: loadFacts( { db, client: c.client, repo: REPO } ), surface: c.surface, surfaceKind: 'drawer', surfaceName: 'Drawer', db, factRecord: read( `${ c.files }.record.json` ), motion: new Set(), openers: {}, rootComponent: c.component } );
		return find( r.skeleton, ( n ) => 'sgs/nav-drawer' === n.name )[ 0 ].attributes;
	} finally {
		console.log = log;
	}
}

test( 'MUST FAIL: a phone menu whose draft logo is no link has the drawer logo link written off', () => {
	assert.equal( drawer( 'unlinkedA' ).chromeLogoLink, false );
	assert.equal( drawer( 'unlinkedB' ).chromeLogoLink, false );
} );

test( 'a phone menu whose draft links its logo home keeps the default', () => {
	assert.equal( drawer( 'linked' ).chromeLogoLink, undefined );
} );

const LOGIC = 'class Component { renderVals() { return {}; } }';
const logo = () => N( 'brand-logo', { box: [ 180, 40 ] } );
const linkTo = ( href ) => N( 'a', { attrs: { href }, box: [ 180, 40 ] }, [ logo() ] );
const linkToHome = ( wrapped ) => {
	const r = run( N( 'section', {}, [ N( 'div', {}, [ wrapped ] ) ] ), LOGIC );
	const nodes = find( r.skeleton, ( n ) => 'sgs/responsive-logo' === n.name );
	assert.equal( nodes.length, 1, 'the logo builds one logo block' );
	return nodes[ 0 ].attributes.linkToHome;
};

test( 'MUST FAIL: a logo block the draft draws with no link is not linked', () => {
	assert.equal( linkToHome( logo() ), false );
} );

test( 'MUST FAIL: a logo block inside a link to another page is not linked home', () => {
	assert.equal( linkToHome( linkTo( '/gift-card/' ) ), false );
} );

test( 'negative control: a logo block inside a link home keeps the default, as does one whose link has no known destination', () => {
	assert.equal( linkToHome( linkTo( '/' ) ), undefined );
	assert.equal( linkToHome( linkTo( '#' ) ), undefined );
} );
