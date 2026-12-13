// R075: a row of category chips keeps its own box (margin, width limit, padding). The shop's category chips are WooCommerce's product-filter taxonomy
// block (rules.optionSetFilter.categoryFilter), which has no calibration or settings of its own, so the draft chip row's box (margin 20/28/32,
// max-width 1240, padding) was never written. The rule must return an sgs/container wrapper anchored on the chip row, around the product-filters wrapper.
// (The harness below is copied from tests/skeleton-shop-category-filter.test.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const db = openDb();
const SHOP = { role: 'shop', checkout: null, filters: { facets: [], brands: [], categories: [ 'Zookies', 'Vegan', 'Gifts' ], categoryOrder: [ 'Zookies', 'Vegan', 'Gifts' ] } };
// `off` names a rule, or `rule.entry` for one entry of a rule, to remove from a copy of the decisions.
const facts = ( repo, ...off ) => {
	const f = loadFacts( { db, client: 'fixture-client', repo: REPO } );
	f.decisions = structuredClone( f.decisions );
	off.forEach( ( id ) => ( id.includes( '.' ) ? delete f.decisions.rules[ id.split( '.' )[ 0 ] ][ id.split( '.' )[ 1 ] ] : delete f.decisions.rules[ id ] ) );
	return { ...f, repo };
};

// N( tag, { attrs, words, loop (true, or the loop list's name) }, kids ) in the inventory's shape with its fact record.
const N = ( tag, o = {}, kids = [] ) => ( { tag, o, kids } );
function build( root ) {
	const elements = [];
	const recs = {};
	let n = 0;
	const walk = ( node, parentKey, depth, chain ) => {
		const id = ++n;
		const key = `Root/${ id }#0`;
		const tk = `Root/${ id }`;
		const words = node.o.words || '';
		const el = { key, parentKey, depth, tag: node.tag, template: 'Root', tpl: id, attrs: node.o.attrs || {}, words, allText: words, membership: [], srcTag: node.tag, srcOwnText: words, snippet: `<${ node.tag } data-dc-tpl="${ id }">${ words }</${ node.tag }>`,
			box: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { x: 0, y: id * 30, w: 100, h: 20 } ] ) ), visible: { 375: true, 768: true, 1440: true }, display: 'block', flexDirection: 'row', screenshots: {} };
		elements.push( el );
		const parentTk = parentKey ? parentKey.replace( /#0$/, '' ) : null;
		const list = node.o.loop ? ( true === node.o.loop ? 'xs' : node.o.loop ) : null;
		list && ( recs[ `Root/f${ id }` ] = record( `Root/f${ id }`, 'sc-for', {}, parentTk, parentTk, [], chain ) );
		recs[ tk ] = record( tk, node.tag, node.o.attrs || {}, list ? `Root/f${ id }` : parentTk, parentTk, list ? [ { key: `Root/f${ id }`, list: `{{ ${ list } }}`, as: 'x' } ] : [], chain );
		const texts = node.kids.map( ( k ) => walk( k, key, depth + 1, [ tk, ...chain ] ) );
		el.allText = [ words, ...texts ].filter( Boolean ).join( ' ' );
		return el.allText;
	};
	walk( root, null, 0, [] );
	return { inventory: { checks: {}, source: 'fixture', root: root.tag, generated: 'fixture', elements }, recs };
}
function record( key, realTag, attrs, parent, realParent, scFor, chain ) {
	return {
		template: { key, component: 'Root', n: key.split( '/' ).pop(), tag: realTag, realTag, attrs, style: { static: [], holes: [] }, pseudo: {}, holes: [], parent, realParent, parentChain: chain,
			membership: { scIf: [], scFor, dcImport: [] }, own: {}, inHelmet: false, inFor: !! scFor.length, ref: null, hooks: {}, events: [], words: '', srcLine: 1 },
		logic: { holes: {} }, surfaces: [], instances: [], fingerprint: {},
	};
}

// A temp repo holding the client's draft `Root.dc.html` whose logic is `logic`; returns { repo, hash }.
function draftRepo( logic ) {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'shopcat-' ) );
	const dir = path.join( repo, 'sites', 'fixture-client', 'handoff' );
	fs.mkdirSync( dir, { recursive: true } );
	const text = `<x-dc name="Root"><div></div></x-dc>\n<script data-dc-script>\n${ logic }\n</script>\n`;
	fs.writeFileSync( path.join( dir, 'Root.dc.html' ), text );
	return { repo, hash: crypto.createHash( 'sha256' ).update( text ).digest( 'hex' ) };
}
// The chips loop `chips` and write the `filter` state key the list `shown` is filtered by; `list` is another list of the component.
const LOGIC = ( list ) => `class Component {
	state = { filter: 'all' };
	renderVals() {
		const { filter } = this.state;
		const all = [ 'a', 'b' ];
		const shown = all.filter( ( p ) => 'all' === filter || p === filter );
		return {
			chips: [ 'a', 'b' ].map( ( id ) => ( { pick: () => this.setState( { filter: id } ) } ) ),
			shown: shown.map( ( p ) => p ),
			${ list }: [ 1, 2 ],
		};
	}
}`;

// The listing's items are members of one loop and each holds an element of another component (a mounted card).
const run = ( root, o = {} ) => {
	const b = build( root );
	b.inventory.elements.filter( ( e ) => 'li' === e.tag ).forEach( ( li ) => {
		li.membership = [ { kind: 'sc-for', tpl: 'cards' } ];
		b.inventory.elements.filter( ( k ) => k.parentKey === li.key ).forEach( ( k ) => ( k.template = 'Card' ) );
	} );
	const draft = draftRepo( o.logic );
	const rec = { schema: '1', client: 'fixture-client', elements: b.recs, surfaces: {}, sources: { files: { 'Root.dc.html': draft.hash } } };
	return proposeSkeleton( { inventory: b.inventory, facts: facts( draft.repo, ...( o.off || [] ) ), surface: 'fixture', surfaceKind: 'page', surfaceName: 'Fixture', motion: new Set(), db, factRecord: rec, openers: {}, commerce: undefined === o.commerce ? SHOP : o.commerce } );
};
const rows = ( r ) => r.proposal.rows;
const cat = ( words, count ) => N( 'button', { loop: 'chips', attrs: { 'aria-pressed': '{{ x.on }}' }, words }, count ? [ N( 'span', { words: count } ) ] : [] );
const chipRow = ( labels, counted ) => N( 'div', { attrs: { id: 'chips' } }, labels.map( ( l, i ) => cat( l, counted ? String( i + 1 ) : '' ) ) );
const card = ( list ) => N( 'li', { loop: list, words: '£9.50' }, [ N( 'span', { words: 'Zookies' } ) ] );
// The chip row above a listing of two cards looping `list`.
const page = ( chips, list = 'shown', ...more ) => N( 'section', {}, [ chips, N( 'ul', {}, [ card( list ), card( list ) ] ), ...more ] );
const picked = ( r ) => rows( r ).find( ( x ) => 'div' === x.tag && 1 === x.depth );
const node = ( r, name ) => {
	const walk = ( l ) => l.flatMap( ( n ) => [ n, ...walk( n.innerBlocks || [] ) ] );
	return walk( r.skeleton ).find( ( n ) => n.name === name );
};

const LABELS = [ 'All', 'Zookies', 'Vegan', 'Gifts' ];

test( 'R075: the category chip row is an sgs/container (the row\'s own box) around the product-filters wrapper, anchored on the chip row', () => {
	const r = run( page( chipRow( LABELS ) ), { logic: LOGIC( 'cards' ) } );
	const flat = ( l ) => l.flatMap( ( n ) => [ n, ...flat( n.innerBlocks || [] ) ] );
	const filters = flat( r.skeleton ).find( ( n ) => /^woocommerce\/product-filters$/.test( n.name ) );
	assert.ok( filters, 'the chips did not become a woocommerce/product-filters block at all' );
	const parent = flat( r.skeleton ).find( ( n ) => ( n.innerBlocks || [] ).includes( filters ) );
	assert.equal( parent?.name, 'sgs/container', `expected an sgs/container wrapping the product-filters block, got parent ${ parent?.name }` );
	assert.equal( parent?.draftRef?.tpl, 'Root/2#0', `expected the wrapper anchored on the chip row Root/2#0 (its margin, max-width and padding), got ${ JSON.stringify( parent?.draftRef ) }` );
	const taxonomy = flat( r.skeleton ).find( ( n ) => 'woocommerce/product-filter-taxonomy' === n.name );
	assert.equal( taxonomy?.draftRef?.tpl, 'Root/2#0', 'the chips look is still read at the chip row' );
	assert.equal( filters.draftRef, undefined, 'the wrapper reads nothing' );
} );
