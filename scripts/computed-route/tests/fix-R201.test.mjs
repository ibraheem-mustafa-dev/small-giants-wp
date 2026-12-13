// R201: the Indus Sectors mega panel is a shell root (the panel's own wrapper holds no layout) whose sole child lays a padded, painted grid of whole-card links out.
// lib/skeleton-panel-rules.mjs::panelChild fires `megaGridContainer` only when the grid IS the panel's root, so the grid under a shell root falls to the card grid.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const db = openDb();
const N = ( tag, o = {}, kids = [] ) => ( { tag, o, kids } );
const decl = ( css ) => String( css || '' ).split( ';' ).map( ( p ) => p.split( /:(.+)/ ).slice( 0, 2 ).map( ( x ) => x.trim() ) ).filter( ( p ) => p[ 0 ] && p[ 1 ] );
function entry( key, realTag, attrs, st, holes, parent, realParent, loopKey = null ) {
	return { template: { key, component: 'Root', n: key.split( '/' ).pop(), tag: realTag, realTag, attrs, style: { static: st, holes }, pseudo: {}, holes: [], parent, realParent, parentChain: [], membership: { scIf: [], scFor: loopKey ? [ { key: loopKey, list: '{{ xs }}', as: 'x' } ] : [], dcImport: [] }, own: {}, inHelmet: false, inFor: !! loopKey, ref: null, hooks: {}, events: [], words: '', srcLine: 1 }, logic: { holes: {} }, surfaces: [], instances: [], fingerprint: {} };
}
function build( root ) {
	const elements = [];
	const recs = {};
	let n = 0;
	const walk = ( node, parentKey, depth ) => {
		const id = ++n;
		const key = `Root/${ id }#0`;
		const tk = `Root/${ id }`;
		const attrs = { ...( node.o.attrs || {} ), ...( node.o.style ? { style: node.o.style } : {} ) };
		const words = node.o.words || '';
		const el = { key, parentKey, depth, tag: node.tag, template: 'Root', tpl: id, attrs, words, allText: words, membership: [], srcTag: node.tag, srcOwnText: words, snippet: `<${ node.tag } data-dc-tpl="${ id }">${ words }</${ node.tag }>`,
			box: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { x: 0, y: id * 30, w: 100, h: 20 } ] ) ), visible: { 375: true, 768: true, 1440: true }, display: /display:\s*(flex|grid)/.exec( node.o.style || '' )?.[ 1 ] || 'block', flexDirection: 'row', screenshots: {} };
		elements.push( el );
		const parentTk = parentKey ? parentKey.replace( /#0$/, '' ) : null;
		const loopKey = node.o.loop ? `Root/f${ id }` : null;
		loopKey && ( recs[ loopKey ] = entry( loopKey, 'sc-for', {}, [], [], parentTk, parentTk ) );
		recs[ tk ] = entry( tk, node.tag, node.o.attrs || {}, decl( node.o.style ), [], loopKey || parentTk, parentTk, loopKey );
		const texts = node.kids.map( ( k ) => walk( k, key, depth + 1 ) );
		el.allText = [ words, ...texts ].filter( Boolean ).join( ' ' );
		return el.allText;
	};
	walk( root, null, 0 );
	return { inventory: { checks: {}, source: 'fixture', root: root.tag, generated: 'fixture', elements }, recs };
}
const card = ( a, href ) => N( 'a', { loop: true, attrs: { href } }, [ N( 'span', { words: a } ), N( 'span', { words: 'About ' + a } ) ] );
const GRID = 'display:grid;grid-template-columns:repeat(4, 1fr);padding-top:28px;padding-left:28px;background-color:rgb(10, 126, 168)';
const surfaces = { 'S-1': { id: 'S-1', kind: 'header', name: 'Header', dc: 'Root', parent: null, roots: [], parts: [], states: [] }, 'S-2': { id: 'S-2', kind: 'menu', name: 'Panel', dc: 'Root', parent: 'S-1', roots: [], parts: [], states: [] } };
const gridBlock = ( tree, key = null ) => {
	const b = build( tree );
	const f = loadFacts( { db, client: 'fixture-client', repo: REPO } );
	const r = proposeSkeleton( { inventory: b.inventory, facts: f, surface: 'fixture', surfaceKind: 'menu', surfaceName: 'Panel', motion: new Set(), db, factRecord: { schema: '1', client: 'fixture-client', elements: b.recs, surfaces }, openers: { 'S-2': 'mouseenter or focus on the nav link' } } );
	return ( key && r.proposal.rows.find( ( x ) => key === x.key ) ) || r.proposal.rows.find( ( x ) => x.tag === 'div' && 'grid' === x.display && x.depth > 0 ) || r.proposal.rows.find( ( x ) => 'Root/2#0' === x.key );
};

test( 'R201: the padded painted grid under a shell root panel is sgs/container, not the card grid', () => {
	const root = gridBlock( N( 'div', {}, [ N( 'div', { style: GRID }, [ card( 'Food service', '/a' ), card( 'Retail', '/b' ), card( 'Care', '/c' ), card( 'Education', '/d' ) ] ) ] ) );
	assert.ok( root, 'the grid row exists' );
	assert.equal( root.block, 'sgs/container', `expected the grid under the shell root to be sgs/container (megaGridContainer), got ${ root.block } (rule ${ root.rule })` );
} );

const cards4 = () => [ card( 'Food service', '/a' ), card( 'Retail', '/b' ), card( 'Care', '/c' ), card( 'Education', '/d' ) ];
const NOT = 'sgs/container';
const blockOf = ( tree ) => gridBlock( tree )?.block;

test( 'negative control: a grid with no paint, no padding, static columns, a flex shell, or a second child under the shell stays as before', () => {
	const bare = 'display:grid;grid-template-columns:repeat(4, 1fr)';
	const ruleOfGrid = ( tree, key ) => gridBlock( tree, key )?.rule;
	assert.notEqual( ruleOfGrid( N( 'div', {}, [ N( 'div', {}, [ N( 'div', { style: GRID }, cards4() ) ] ) ] ), 'Root/3#0' ), 'megaGridContainer', 'a grid one wrapper below the shell root is not the root\'s child' );
	assert.notEqual( blockOf( N( 'div', {}, [ N( 'div', { style: GRID }, [ N( 'div', { loop: true }, [ N( 'span', { words: 'One' } ), N( 'span', { words: 'Two' } ) ] ) ] ) ] ) ), NOT, 'repeated items that are not links' );
	assert.notEqual( blockOf( N( 'div', {}, [ N( 'div', { style: `${ bare };padding-top:28px` }, cards4() ) ] ) ), NOT, 'padding with no paint' );
	assert.notEqual( blockOf( N( 'div', {}, [ N( 'div', { style: `${ bare };background-color:rgb(10, 126, 168)` }, cards4() ) ] ) ), NOT, 'paint with no padding' );
	assert.notEqual( blockOf( N( 'div', {}, [ N( 'div', { style: GRID }, [ N( 'div', {}, [ N( 'p', { words: 'One' } ), N( 'a', { words: 'a', attrs: { href: '/a' } } ) ] ), N( 'div', {}, [ N( 'p', { words: 'Two' } ), N( 'a', { words: 'b', attrs: { href: '/b' } } ) ] ) ] ) ] ) ), NOT, 'static columns are not whole-card links' );
	assert.notEqual( blockOf( N( 'div', { style: 'display:flex' }, [ N( 'div', { style: GRID }, cards4() ) ] ) ), NOT, 'a shell that lays out (flex) is not a shell root' );
	assert.notEqual( blockOf( N( 'div', {}, [ N( 'div', { style: GRID }, cards4() ), N( 'p', { words: 'Another child' } ) ] ) ), NOT, 'the grid is not the shell root\'s only child' );
	assert.notEqual( blockOf( N( 'div', {}, [ N( 'div', { style: GRID.replace( 'display:grid', 'display:flex' ) }, cards4() ) ] ) ), NOT, 'a flex row is not a grid' );
} );

test( 'a root that is itself the padded painted grid keeps its rule (megaGridContainer on the root)', () => {
	const b = build( N( 'div', { style: GRID }, cards4() ) );
	const f = loadFacts( { db, client: 'fixture-client', repo: REPO } );
	const r = proposeSkeleton( { inventory: b.inventory, facts: f, surface: 'fixture', surfaceKind: 'menu', surfaceName: 'Panel', motion: new Set(), db, factRecord: { schema: '1', client: 'fixture-client', elements: b.recs, surfaces }, openers: { 'S-2': 'mouseenter or focus on the nav link' } } );
	const root = r.proposal.rows.find( ( x ) => 0 === x.depth );
	assert.deepEqual( [ root.block, root.rule ], [ NOT, 'megaGridContainer' ] );
} );
