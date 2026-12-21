// A mega item whose drawer copy the draft draws as code of its own is carried as two versions in its panel (lib/mega-drawer-version.mjs,
// Spec 36 FR-36-34): the bar's blocks marked `bar`, the drawer copy's blocks marked `drawer`, and no `drawer*` setting written for it.
// A mega item whose drawer copy reuses the bar's own templates keeps one unmarked version and today's `drawer*` path. Synthetic
// skeleton and inventory in the readers' shapes. Tests marked MUST FAIL fail before the rule; each carries its negative control.
// Mutation list: tests/mega-drawer-version.mutations.json.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chrome } from '../lib/apply-family-chrome.mjs';
import { drawerLookRule, ownCopy } from '../lib/apply-chrome-drawer-look.mjs';
import { flatten } from '../lib/apply-skeleton.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { drawerCopyVersion, drawerPanelOf, markVersions, mergeDrawerTwin, separateDrawerCopy, versionSurvey, SHOW_IN } from '../lib/mega-drawer-version.mjs';
import { drawerVersionTree } from '../site-run.mjs';

const panel = ( name, kids ) => ( { b: 'sgs/mega-panel', t: '134', a: { source: `sgs_mega_menu: ${ name }` }, c: kids } );
const drawer = ( ...panels ) => ( { id: 'drawer', nodes: flatten( [ { b: 'sgs/nav-drawer', t: '108', c: [ { b: 'sgs/nav-drawer-menu', t: '122', c: panels } ] } ] ) } );
const bar = ( id, kids ) => ( { id, nodes: flatten( [ { b: 'sgs/mega-panel', t: '65', c: kids } ] ) } );
// About: the bar draws its group (68) and card (76); the drawer draws a card (139) and group (149) of its own templates.
const SEPARATE = [ bar( 'mega-about', [ { b: 'sgs/mega-group', t: '68' }, { b: 'sgs/mega-aside', t: '76' } ] ), drawer( panel( 'about', [ { b: 'sgs/mega-aside', t: '139' }, { b: 'sgs/mega-group', t: '149' } ] ) ) ];
// The draft reuses one tree: the drawer's panel copy holds the same templates (149 and 139) the bar's panel does.
const SAME = [ bar( 'mega-about', [ { b: 'sgs/mega-group', t: '149' }, { b: 'sgs/mega-aside', t: '139' } ] ), drawer( panel( 'about', [ { b: 'sgs/mega-aside', t: '139' }, { b: 'sgs/mega-group', t: '149' } ] ) ) ];
// No bar surface in the skeleton: nothing shows the copy to be separate.
const NO_BAR = [ drawer( panel( 'about', [ { b: 'sgs/mega-aside', t: '139' }, { b: 'sgs/mega-group', t: '149' } ] ) ) ];

const SHELL = { 'background-image': 'linear-gradient(135deg, rgb(235, 221, 120) 0%, rgb(216, 202, 80) 100%)', 'border-top-left-radius': '22px', 'padding-top': '14px', 'padding-right': '14px', 'padding-bottom': '14px', 'padding-left': '14px', 'font-size': '19px' };
const el = ( key, parentKey, tag, o = {} ) => ( { key, parentKey, tag, words: o.words ?? '', attrs: { style: o.style ?? '' }, membership: [], resolved: { 375: { 'font-size': '19px', ...( o.r ?? {} ) } } } );
const inventory = [ el( 'Root/108#0', null, 'aside' ), el( 'Root/134#0', 'Root/108#0', 'div' ), el( 'Root/137#0', 'Root/134#0', 'div', { r: SHELL } ), el( 'Root/139#0', 'Root/137#0', 'a', { r: { 'background-color': 'rgb(44, 62, 80)' } } ), el( 'Root/149#0', 'Root/137#0', 'div' ) ];
const ctx = ( skeleton ) => ( { block: 'sgs/mega-panel', target: { tpl: 'Root/85#0', key: 'k', ref: 'k', owns: [] }, skeleton, surface: { name: 'mega-about' }, clientData: { inventory }, saved: {}, snapshot: null, draft: {}, live: {}, aux: {}, all: { blocks: {} } } );
const ops = ( items ) => items.filter( ( i ) => 'op' === i.status && /^drawer/.test( i.prop ) );

const HOVER = ( id, tpl, descr, props ) => ( { id, mechanism: 'css-transition', status: 'active', element: { dc: 'D', template_tpl_id: String( tpl ), description: descr }, trigger: { type: 'hover', detail: ':hover rule (style-hover)' }, properties: props } );
const LABEL_SHIFT = [ HOVER( 'TR-033', 149, 'span {{ link.label }}', [ { property: 'transform', from: null, to: 'translateX(4px)' } ] ) ];

test( 'MUST FAIL: a drawer copy with templates of its own is separate code', () => {
	const found = drawerPanelOf( ctx( SEPARATE ) );
	const v = drawerCopyVersion( { skeleton: SEPARATE, surface: { name: 'mega-about' }, ...found } );
	assert.equal( v.version, 'separate' );
	assert.deepEqual( v.own, [ 139, 149 ] );
	assert.equal( separateDrawerCopy( ctx( SEPARATE ) ), true );
} );

test( 'MUST FAIL: a surface the manifest gave a drawer twin is separate code whatever the skeleton says, and writes no drawer setting', () => {
	const registered = ( skeleton ) => ( { ...ctx( skeleton ), surface: { name: 'mega-about', drawerTwin: 'mega-about-drawer' } } );
	assert.equal( separateDrawerCopy( registered( SAME ) ), true, 'the draft\'s own rows of the two said so: the skeleton\'s ids are not asked again' );
	assert.equal( separateDrawerCopy( registered( NO_BAR ) ), true );
	assert.equal( separateDrawerCopy( registered( [] ) ), true, 'a client with no hand skeleton at all (no drawer panel node to read) is judged by the registration alone' );
	assert.deepEqual( ops( chrome.decide( registered( SAME ) ) ), [] );
	assert.equal( separateDrawerCopy( ctx( SAME ) ), false, 'negative control: with no twin registered the same skeleton keeps the drawer* path' );
	assert.equal( drawerCopyVersion( { skeleton: NO_BAR, surface: { name: 'mega-about' } } ).version, 'unjudged', 'negative control: no twin and no bar leaves it unjudged' );
} );

test( 'NEGATIVE: a drawer copy of the bar\'s own templates is the same markup; no bar or no template ids leave it unjudged', () => {
	assert.equal( drawerCopyVersion( { skeleton: SAME, surface: { name: 'mega-about' }, ...drawerPanelOf( ctx( SAME ) ) } ).version, 'same' );
	assert.equal( separateDrawerCopy( ctx( SAME ) ), false );
	assert.equal( drawerCopyVersion( { skeleton: NO_BAR, surface: { name: 'mega-about' }, ...drawerPanelOf( ctx( NO_BAR ) ) } ).version, 'unjudged' );
	assert.equal( separateDrawerCopy( ctx( NO_BAR ) ), false );
	const bare = [ bar( 'mega-about', [ { b: 'sgs/mega-group' } ] ), SEPARATE[ 1 ] ];
	assert.equal( drawerCopyVersion( { skeleton: bare, surface: { name: 'mega-about' }, ...drawerPanelOf( ctx( bare ) ) } ).version, 'unjudged', 'a bar panel with no template ids shows nothing' );
	assert.equal( drawerCopyVersion( { skeleton: SEPARATE, surface: { name: 'mega-nothing' }, nodes: SEPARATE[ 1 ].nodes, panel: SEPARATE[ 1 ].nodes.find( ( n ) => 'sgs/mega-panel' === n.b ) } ).version, 'unjudged', 'an item with no bar surface' );
} );

test( 'MUST FAIL: separate drawer code writes no drawer setting of its panel (look, hide, grid, tiers, hover, aside)', () => {
	assert.equal( ownCopy( ctx( SEPARATE ) ), null );
	assert.deepEqual( drawerLookRule( ctx( SEPARATE ) ), [] );
	const items = chrome.decide( { ...ctx( SEPARATE ), recordsIndex: recordIndex( LABEL_SHIFT, 'D' ) } );
	assert.deepEqual( ops( items ), [], 'no drawer* write at all' );
} );

test( 'NEGATIVE: a drawer copy of the bar\'s own templates, or one the skeleton cannot judge, keeps the drawer* path', () => {
	for ( const skeleton of [ SAME, NO_BAR ] ) {
		const items = chrome.decide( { ...ctx( skeleton ), recordsIndex: recordIndex( LABEL_SHIFT, 'D' ) } );
		assert.equal( items.find( ( i ) => 'drawerShellRadius' === i.prop )?.status, 'op', 'the shell is read' );
		assert.equal( items.find( ( i ) => 'drawerLinkTextShiftHover' === i.prop )?.status, 'op', 'the hover is read' );
	}
} );

test( 'MUST FAIL: separate code yields two marked versions in the one panel', () => {
	const barTree = [ { name: 'sgs/mega-panel', attributes: { variant: 'general' }, innerBlocks: [ { name: 'sgs/container', attributes: { className: 'cr-ref-mega-sectors-1' }, innerBlocks: [ { name: 'sgs/heading', attributes: {} } ] } ] } ];
	const twin = [ { name: 'sgs/container', attributes: { className: 'cr-ref-mega-sectors-drawer-0' }, innerBlocks: [ { name: 'sgs/container', attributes: { className: 'cr-ref-mega-sectors-drawer-1' }, innerBlocks: [ { name: 'sgs/multi-button', attributes: {} } ] } ] } ];
	const [ root ] = mergeDrawerTwin( { bar: barTree, twin } );
	assert.equal( root.name, 'sgs/mega-panel' );
	assert.deepEqual( root.innerBlocks.map( ( b ) => [ b.attributes.className, b.attributes[ SHOW_IN ] ] ), [ [ 'cr-ref-mega-sectors-1', 'bar' ], [ 'cr-ref-mega-sectors-drawer-1', 'drawer' ] ], 'the drawer\'s accordion row wrapper is the drawer menu\'s own, so its blocks are the version' );
	assert.equal( root.innerBlocks[ 0 ].innerBlocks[ 0 ].attributes[ SHOW_IN ], undefined, 'only the panel\'s direct children are marked' );
	assert.equal( barTree[ 0 ].innerBlocks[ 0 ].attributes[ SHOW_IN ], undefined, 'the input tree is not changed' );
} );

test( 'NEGATIVE: a panel with no drawer copy, or a tree with no panel, stays one unmarked version', () => {
	const barTree = [ { name: 'sgs/mega-panel', attributes: {}, innerBlocks: [ { name: 'sgs/container', attributes: {} } ] } ];
	assert.equal( mergeDrawerTwin( { bar: barTree, twin: [] } ), barTree );
	assert.equal( mergeDrawerTwin( { bar: barTree, twin: null } ), barTree );
	const noPanel = [ { name: 'sgs/container', attributes: {} } ];
	assert.equal( mergeDrawerTwin( { bar: noPanel, twin: [ { name: 'sgs/container', attributes: {} } ] } ), noPanel );
	assert.deepEqual( markVersions( { panel: barTree[ 0 ], drawerBlocks: [] } ).innerBlocks[ 0 ].attributes, { [ SHOW_IN ]: 'bar' }, 'markVersions alone marks the bar; the merge never calls it without a drawer copy' );
} );

test( 'MUST FAIL: the build of a panel with a drawer twin takes the merged tree, and stops when the twin has no Fill', () => {
	const bar = [ { name: 'sgs/mega-panel', attributes: {}, innerBlocks: [ { name: 'sgs/container', attributes: {} } ] } ];
	const twin = [ { name: 'sgs/container', attributes: {}, innerBlocks: [ { name: 'sgs/heading', attributes: {} } ] } ];
	const made = drawerVersionTree( { entry: { drawerTwin: 'mega-about-drawer' }, bar, twinDir: '/fill/x', readTwin: () => twin } );
	assert.deepEqual( made.tree[ 0 ].innerBlocks.map( ( b ) => b.attributes[ SHOW_IN ] ), [ 'bar', 'drawer' ] );
	assert.match( drawerVersionTree( { entry: { drawerTwin: 'mega-about-drawer' }, bar, twinDir: null, readTwin: () => twin } ).stop, /no Fill/ );
	assert.equal( drawerVersionTree( { entry: {}, bar, twinDir: null, readTwin: () => twin } ).tree, bar, 'a panel with no twin builds its own tree, unmarked' );
} );

test( 'the survey names each mega surface\'s verdict, and none where the drawer draws no copy', () => {
	const rows = versionSurvey( { skeleton: SEPARATE, surfaces: [ { name: 'mega-about' }, { name: 'mega-sectors' }, { name: 'header' } ] } );
	assert.deepEqual( rows.map( ( r ) => [ r.surface, r.version ] ), [ [ 'mega-about', 'separate' ], [ 'mega-sectors', 'none' ] ] );
	assert.deepEqual( versionSurvey( { skeleton: SAME, surfaces: [ { name: 'mega-about' } ] } ).map( ( r ) => r.version ), [ 'same' ] );
} );
