// rules.navigation.parentRowToggle (Spec 48 FR-48-6): a drawer's navigation whose item rows are disclosure buttons (a button
// the draft marks with aria-expanded that holds the item's words, with no link inside it) is the drawer menu with
// parentRowAction toggle, so tapping a parent's words opens its section as the draft does. A row whose words are a link
// beside a glyph-only disclosure button, a navigation of plain links and a header's navigation keep the block's default.
// Synthetic inventories and fact records in the readers' shapes. Tests marked MUST FAIL fail before the rule; each carries
// its negative control.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts, decisionsProblems } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const facts = ( edit = null ) => {
	const f = loadFacts( { db, client: 'fixture-client', repo: REPO } );
	f.decisions = structuredClone( f.decisions );
	edit && edit( f.decisions.rules );
	return f;
};

const box = ( n ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { x: n * 10, y: n * 20, w: 300, h: 20 } ] ) );
const el = ( n, parent, tag, words, o = {} ) => ( { key: `Root/${ n }#0`, parentKey: parent ? `Root/${ parent }#0` : null, depth: o.depth ?? 1, tag, template: 'Root', tpl: n, attrs: o.attrs?.[ 'aria-expanded' ] ? { 'aria-expanded': 'false' } : {}, words, allText: o.allText ?? words, membership: [], srcTag: tag, srcOwnText: words,
	snippet: `<${ tag } data-dc-tpl="${ n }">${ words }</${ tag }>`, visible: { 375: true, 768: true, 1440: true }, box: box( n ), display: o.display || 'block', widths: [ 375, 768, 1440 ], flexDirection: 'column' } );
const rec = ( n, parent, tag, o = {} ) => ( { template: { key: `Root/${ n }`, component: 'Root', n: String( n ), tag, realTag: tag, attrs: o.attrs || {}, style: { static: [], holes: [] }, pseudo: {}, holes: [],
	parent: parent ? `Root/${ parent }` : null, realParent: parent ? `Root/${ parent }` : null, parentChain: [], membership: { scIf: [], scFor: [], dcImport: [] }, own: {}, inHelmet: false, inFor: false, ref: null, hooks: {}, events: [], words: '', srcLine: n }, logic: { holes: {} }, surfaces: [], instances: [], fingerprint: {} } );

// The row's template attributes; the render shows aria-expanded (false while closed).
const EXPANDED = { onClick: '{{ item.onAcc }}', 'aria-expanded': '{{ item.accOpen }}' };
// A drawer's navigation with two item rows. `row` 'button': the row is one button (aria-expanded) holding the item's number
// and words; 'link': the words are a link and a glyph-only button beside it carries aria-expanded; 'plain': links only.
const NAV = ( row = 'button', o = {} ) => {
	const item = ( i, n ) => ( {
		button: o.direct ? [ [ n, 51, 'button', `Item${ i }`, { depth: 3, attrs: o.attrs ?? EXPANDED } ] ]
			: [ [ n, 51, 'button', '', { depth: 3, attrs: o.attrs ?? EXPANDED, allText: `0${ i } Item${ i }` } ], [ n + 1, n, 'span', `0${ i }`, { depth: 4 } ], [ n + 2, n, 'span', `Item${ i }`, { depth: 4 } ], [ n + 3, n, 'span', '', { depth: 4 } ] ],
		link: [ [ n, 51, 'div', '', { depth: 3, display: 'flex', allText: `Item${ i }` } ], [ n + 1, n, 'a', `Item${ i }`, { depth: 4, attrs: { href: `/item${ i }/` } } ], [ n + 2, n, 'button', '', { depth: 4, attrs: o.attrs ?? EXPANDED } ] ],
		plain: [ [ n, 51, 'a', `Item${ i }`, { depth: 3, attrs: { href: `/item${ i }/` } } ] ],
	}[ row ] );
	// `o.wrap`: each row sits in a list item of a list inside the navigation.
	const rows = [ ...item( 1, 60 ), ...item( 2, 70 ) ];
	const wrapped = o.wrap ? [ [ 52, 51, 'ul', '', { depth: 2 } ], [ 53, 52, 'li', '', { depth: 3 } ], ...rows.map( ( [ n, p, tag, w, x ] ) => [ n, 51 === p ? 53 : p, tag, w, x ] ) ] : rows;
	return [
		[ 50, null, 'aside', '', { depth: 0 } ],
		[ 51, 50, 'nav', '', { depth: 1, allText: 'Item1 Item2' } ],
		...wrapped,
	];
};
function run( row, o = {} ) {
	const list = NAV( row, o );
	const elements = Object.fromEntries( list.map( ( [ n, p, tag, , x ] ) => [ `Root/${ n }`, rec( n, p, tag, x ) ] ) );
	const factRecord = { schema: '1', client: 'fixture-client', elements, surfaces: {}, sources: { files: {} } };
	const inventory = { checks: {}, source: 'fixture', root: 'aside', generated: 'fixture', elements: list.map( ( [ n, p, tag, words, x ] ) => el( n, p, tag, words, x ) ) };
	return proposeSkeleton( { inventory, facts: facts( o.edit ), surface: 'drawer-menu', surfaceKind: o.kind ?? 'drawer', surfaceName: 'Menu', db, factRecord, openers: {}, pageMap: [] } );
}
const all = ( l ) => l.flatMap( ( n ) => [ n, ...all( n.innerBlocks || [] ) ] );
const navNode = ( r ) => all( r.skeleton ).find( ( n ) => n.draftRef?.tpl === 'Root/51#0' );
// The navigation's parentRowAction, after asserting the navigation was proposed as a menu block at all.
const action = ( r ) => {
	const node = navNode( r );
	assert.match( node?.name || '', /^sgs\/nav-(drawer|bar)-menu$/, 'the navigation is a menu block' );
	return node.attributes.parentRowAction;
};

test( 'MUST FAIL: a drawer navigation whose item rows are worded disclosure buttons is the drawer menu with parentRowAction toggle', () => {
	const node = navNode( run( 'button' ) );
	assert.equal( node?.name, 'sgs/nav-drawer-menu' );
	assert.equal( node.attributes.parentRowAction, 'toggle' );
	assert.equal( action( run( 'button', { direct: true } ) ), 'toggle', 'words written straight in the button' );
	assert.equal( action( run( 'button', { wrap: true } ) ), 'toggle', 'rows inside a list in the navigation' );
} );

test( 'NEGATIVE: a linked row beside a glyph disclosure, plain links, a button the draft does not mark expanded, a header and the rule removed keep the default', () => {
	assert.equal( action( run( 'link' ) ), undefined, 'the words are a link: tapping them follows it' );
	assert.equal( action( run( 'plain' ) ), undefined, 'no disclosure at all' );
	assert.equal( action( run( 'button', { attrs: { onClick: '{{ item.go }}' } } ) ), undefined, 'a worded button with no aria-expanded is no disclosure' );
	assert.equal( action( run( 'button', { kind: 'header' } ) ), undefined, 'a header navigation is the menu bar, which has no such setting' );
	assert.equal( action( run( 'button', { edit: ( R ) => delete R.navigation.parentRowToggle } ) ), undefined, 'the rule removed' );
	assert.equal( action( run( 'button', { edit: ( R ) => ( R.navigation.parentRowToggle.block = 'sgs/nav-bar-menu' ) } ) ), undefined, 'a rule for another block does not apply to the drawer menu' );
} );

test( 'decisionsProblems refuses a parent-row toggle value the drawer menu does not have, and accepts the shipped one', () => {
	assert.deepEqual( decisionsProblems( facts() ).filter( ( p ) => /parentRowToggle/.test( p ) ), [] );
	assert.ok( decisionsProblems( facts( ( R ) => ( R.navigation.parentRowToggle.attributes.parentRowAction = 'expand' ) ) ).some( ( p ) => /parentRowToggle\.attributes parentRowAction expand/.test( p ) ) );
	assert.ok( decisionsProblems( facts( ( R ) => ( R.navigation.parentRowToggle.attributes = { noSuchSetting: 'toggle' } ) ) ).some( ( p ) => /parentRowToggle\.attributes noSuchSetting/.test( p ) ) );
} );
