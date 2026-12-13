// lib/skeleton-child-slots.mjs::trailSlots: the trail's words and the block's own crumbs follow the draft's trail. Fixtures are the
// Indus apply page's trail (Home / Trade, going to the apply page / Apply for Trade Account) and the article trail (Home / Blog / Article).
// Run: node tools/run-tests.mjs tests/skeleton-trail-words.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { trailSlots } from '../lib/skeleton-child-slots.mjs';
import { fixture, HERE } from './fix-skeleton-helper.mjs';

const model = ( els ) => ( { byKey: Object.fromEntries( els.map( ( e ) => [ e.key, e ] ) ), kids: ( e ) => els.filter( ( k ) => k.parentKey === e.key ) } );
const apply = fixture( 'fix-R068', 'indus-apply-trail.inventory.json' ).elements;
const article = fixture( 'fix-R088', 'indus-article-trail.inventory.json' ).elements;
const rules = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'skeleton-decisions.json' ), 'utf8' ) );
const CFG = rules.rules.drawsChildren.blocks.find( ( b ) => 'sgs/breadcrumbs' === b.block ).trail;
const address = ( e ) => ( null != e?.attrs?.href ? e.attrs.href.replace( /^#/, '' ) : null );
const run = ( els, o ) => trailSlots( { cfg: CFG, host: els[ 0 ], m: model( els ), finder: ( e ) => ( { tpl: e.key } ), settings: {}, address, ...o } );

test( 'the trail rule names the block settings that hold the current crumb\'s words and the automatic crumbs', () => {
	assert.equal( CFG.currentLabel, 'currentCrumbLabel' );
	assert.equal( CFG.termCrumb, 'showTermCrumb' );
	assert.equal( CFG.archiveCrumb, 'showArchiveCrumb' );
} );

test( 'a link to the page the trail is on under the current crumb\'s own words is the current crumb repeated, not the middle crumb', () => {
	const twin = apply.map( ( e ) => ( 'Root/326#0' === e.key ? { ...e, words: 'Apply for Trade Account' } : e ) );
	const r = run( twin, { here: '/apply' } );
	assert.equal( r.attributes.middleCrumbLabel, undefined );
	assert.ok( r.notes.some( ( n ) => /not written as the middle crumb/.test( n ) ) );
} );

test( 'a section link to its own page keeps its own words as the middle crumb, with its address', () => {
	const r = run( apply, { here: '/apply' } );
	assert.equal( r.attributes.middleCrumbLabel, 'Trade' );
	assert.equal( r.attributes.middleCrumbUrl, '/apply' );
} );

test( 'the current crumb\'s words are written when the page\'s title is other words, and not when it is the same words or unknown', () => {
	const at = ( pageTitle ) => run( article, { here: '/post', pageTitle } ).attributes.currentCrumbLabel;
	assert.equal( at( 'Falak rice: exclusive UK distribution' ), 'Article' );
	assert.equal( at( '  ARTICLE ' ), undefined );
	assert.equal( at( null ), undefined );
} );

test( 'a trail of home and one middle crumb switches the block\'s category and archive crumbs off', () => {
	const r = run( article, { here: '/post', pageTitle: 'x' } );
	assert.equal( r.attributes.showTermCrumb, false );
	assert.equal( r.attributes.showArchiveCrumb, false );
} );

test( 'a trail with two crumbs between home and the current one leaves the block\'s own crumbs as they are', () => {
	const blog = article.find( ( e ) => 'Root/326#0' === e.key );
	const sep = article.find( ( e ) => 'Root/327#0' === e.key );
	const els = [ ...article.slice( 0, 5 ), { ...blog, key: 'Root/399#0', attrs: { href: '#/blog/news' }, words: 'News' }, { ...sep, key: 'Root/398#0' }, ...article.slice( 5 ) ];
	const r = run( els, { here: '/post', pageTitle: 'x' } );
	assert.ok( r.notes.some( ( n ) => /2 crumbs between home/.test( n ) ), `the two-crumb trail was not read as one: ${ r.notes.join( '; ' ) }` );
	assert.equal( r.attributes.showTermCrumb, undefined );
	assert.equal( r.attributes.showArchiveCrumb, undefined );
} );

test( 'a rule that does not name the settings writes none of them', () => {
	const { currentLabel, termCrumb, archiveCrumb, ...bare } = CFG;
	const r = trailSlots( { cfg: bare, host: article[ 0 ], m: model( article ), finder: ( e ) => ( { tpl: e.key } ), settings: {}, address, here: '/post', pageTitle: 'x' } );
	assert.equal( r.attributes.middleCrumbLabel, 'Blog' );
	for ( const k of [ 'currentCrumbLabel', 'showTermCrumb', 'showArchiveCrumb' ] ) {
		assert.ok( ! ( k in r.attributes ), `${ k } is written though the rule does not name it` );
	}
} );
