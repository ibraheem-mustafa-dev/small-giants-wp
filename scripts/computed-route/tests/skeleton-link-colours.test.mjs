// Three bare text links stacked one above the next are one list block only when they paint their text alike: the list block's
// items hold no text colour of their own (data/skeleton-decisions.json structural.linkList.apartBy), so a run whose third
// link declares its own green would paint all three in the first one's colour. Eye Care's help menu "Talk to me" column
// (Contact, phone, WhatsApp me in green) was one sgs/icon-list and the clone painted WhatsApp me dark (EC-058); the owner's
// finished site builds that column as one link-style button per link.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

const db = openDb();
const SHOWN = { 375: true, 768: true, 1440: true };
const boxAt = ( y, h = 40 ) => ( { 375: { x: 0, y, w: 240, h }, 768: { x: 0, y, w: 240, h }, 1440: { x: 0, y, w: 240, h } } );
const tplOf = ( key ) => Number( /\/(\d+)#/.exec( key )[ 1 ] );
const el = ( key, parentKey, tag, words, x = {} ) => ( { key, parentKey, depth: x.depth ?? 1, tag, template: 'Root', tpl: tplOf( key ), attrs: x.attrs || {}, words, allText: x.allText ?? words, membership: [], srcTag: tag, srcOwnText: words, snippet: `<${ tag } data-dc-tpl="${ tplOf( key ) }">${ words }</${ tag }>`, box: x.box ?? boxAt( 0, 200 ), visible: SHOWN, display: x.display ?? 'block', flexDirection: 'row', screenshots: {} } );


const style = ( colour ) => ( colour ? { style: `font-size:14.5px;padding:6px 0;color:${ colour }` } : { style: 'font-size:14.5px;padding:6px 0' } );
const inventory = ( colours ) => ( {
	generated: 'x', source: 'planted', root: 'main', keyFormat: 'x', checks: { duplicateKeys: 0 },
	elements: [
		el( 'Root/1#0', null, 'main', '', { depth: 0 } ),
		el( 'Root/2#0', 'Root/1#0', 'div', '', { display: 'flex' } ),
		el( 'Root/3#0', 'Root/2#0', 'a', 'Contact and visit us', { depth: 2, attrs: { href: '/contact/', ...style( colours[ 0 ] ) }, box: boxAt( 0 ) } ),
		el( 'Root/4#0', 'Root/2#0', 'a', 'Opening times', { depth: 2, attrs: { href: '/times/', ...style( colours[ 1 ] ) }, box: boxAt( 44 ) } ),
		el( 'Root/5#0', 'Root/2#0', 'a', 'Book a visit', { depth: 2, attrs: { href: '/book/', ...style( colours[ 2 ] ) }, box: boxAt( 88 ) } ),
	],
} );
const facts = () => loadFacts( { db, client: 'eye-care-ward-end', repo: new URL( '../../..', import.meta.url ).pathname.replace( /^\/([A-Za-z]:)/, '$1' ), siteName: 'Planted' } );
const nodes = ( list ) => list.flatMap( ( n ) => [ n, ...nodes( n.innerBlocks || [] ) ] );
const names = ( colours ) => nodes( proposeSkeleton( { inventory: inventory( colours ), facts: facts(), surface: 'home', surfaceKind: 'page', surfaceName: 'Home', db, rootComponent: 'Site', openers: {} } ).skeleton ).map( ( n ) => n.name );
const lists = ( got ) => got.filter( ( n ) => n === facts().listSlug ).length;

test( 'MUST FAIL: a run of stacked links whose last declares its own text colour is not one list', () => {
	const got = names( [ null, null, '#1B7F43' ] );
	assert.equal( lists( got ), 0, got.join( ', ' ) );
	assert.equal( got.filter( ( n ) => 'sgs/button' === n ).length, 3, got.join( ', ' ) );
} );

test( 'MUST FAIL: two links declaring different colours are not one list', () => {
	assert.equal( lists( names( [ '#141414', '#141414', '#1B7F43' ] ) ), 0 );
} );

test( 'negative control: stacked links with no colour of their own stay one list', () => {
	assert.equal( lists( names( [ null, null, null ] ) ), 1 );
} );

test( 'negative control: one colour written in two spellings (case, spaces) is one colour, and the links stay one list', () => {
	assert.equal( lists( names( [ '#1B7F43', '#1b7f43', ' #1B7F43 ' ] ) ), 1 );
} );
