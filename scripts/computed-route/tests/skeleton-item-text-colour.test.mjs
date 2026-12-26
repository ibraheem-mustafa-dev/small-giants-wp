// Stacked links that paint their text differently are still one list: a link that declares a text colour other than the first
// link's holds it on its own item (the list block's item key of role `colour-text`, Spec 02 FR-2-53), so the list's one text
// colour, read from the first link, never paints it. Eye Care's help menu "Talk to me" column (Contact, phone, WhatsApp me in
// green) was one sgs/icon-list and the clone painted WhatsApp me dark (EC-058); the owner's finished site builds it as one
// link-style button per link, and an earlier route split the run into buttons (reverted: the footer's Visit or call column lost
// its Site Info address). Contacts no site (tools/run-tests.mjs).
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
const lists = ( colours ) => nodes( proposeSkeleton( { inventory: inventory( colours ), facts: facts(), surface: 'home', surfaceKind: 'page', surfaceName: 'Home', db, rootComponent: 'Site', openers: {} } ).skeleton ).filter( ( n ) => n.name === facts().listSlug );

test( 'MUST FAIL: the link that declares its own colour holds it on its item and the run stays one list', () => {
	const got = lists( [ null, null, '#1B7F43' ] );
	assert.equal( got.length, 1 );
	assert.deepEqual( got[ 0 ].attributes.items.map( ( i ) => i.textColour ?? null ), [ null, null, '#1B7F43' ] );
	assert.deepEqual( got[ 0 ].attributes.items.map( ( i ) => i.text ), [ 'Contact and visit us', 'Opening times', 'Book a visit' ] );
} );

test( 'MUST FAIL: a link whose colour differs from the first link\'s declared colour holds it, the ones that match hold nothing', () => {
	const got = lists( [ '#141414', '#141414', '#1B7F43' ] );
	assert.deepEqual( got[ 0 ].attributes.items.map( ( i ) => i.textColour ?? null ), [ null, null, '#1B7F43' ] );
} );

test( 'negative control: links with no colour of their own, or one colour in several spellings, hold no item colour', () => {
	assert.deepEqual( lists( [ null, null, null ] )[ 0 ].attributes.items.map( ( i ) => i.textColour ?? null ), [ null, null, null ] );
	assert.deepEqual( lists( [ '#1B7F43', '#1b7f43', ' #1B7F43 ' ] )[ 0 ].attributes.items.map( ( i ) => i.textColour ?? null ), [ null, null, null ] );
	assert.deepEqual( lists( [ '#1B7F43', null, null ] )[ 0 ].attributes.items.map( ( i ) => i.textColour ?? null ), [ null, null, null ], 'a link that declares no colour holds none' );
} );

test( 'MUST FAIL: each link of the run is named for its own text colours, rest and hover, in item order (lib/fill-item-hover.mjs)', () => {
	const list = lists( [ null, null, null ] )[ 0 ];
	assert.deepEqual( list.draftItemTexts, { 1: { tpl: 'Root/3#0' }, 2: { tpl: 'Root/4#0' }, 3: { tpl: 'Root/5#0' } } );
} );


test( 'a list with no wrapper names its last link, so Fill judges the space after the list to it', () => {
	const inv = inventory( [ null, null, null ] );
	inv.elements.push( el( 'Root/6#0', 'Root/2#0', 'span', 'Open weekdays', { depth: 2, box: boxAt( 132 ) } ) );
	const got = nodes( proposeSkeleton( { inventory: inv, facts: facts(), surface: 'home', surfaceKind: 'page', surfaceName: 'Home', db, rootComponent: 'Site', openers: {} } ).skeleton ).find( ( n ) => n.draftItemTexts );
	assert.equal( got.draftRef.tpl, 'Root/3#0' );
	assert.deepEqual( got.draftRunEnd, { tpl: 'Root/5#0' } );
} );
