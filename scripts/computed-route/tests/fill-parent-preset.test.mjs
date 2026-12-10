// FR-48-116: a block above a node can restyle the child blocks placed in it (sgs/mega-panel's columns style prints an uppercase
// eyebrow preset on every sgs/heading directly inside a mega group). The site look of the block above marks the property its
// stylesheet declares on the child's element as `_own:<property>`; lib/fill-parent-preset.mjs reads it as the `parent-preset` baseline
// of a node whose chain of blocks below that ancestor is the look path's chain. The Indus mega-trade case: a group heading the draft
// sets to `text-transform: none` was settled equal to the heading's own look and left unwritten, so the preset showed uppercase.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { baselineSourceFn, ownPaint } from '../lib/fill-resolve-state.mjs';
import { parentPresetPaint, pathBlocks } from '../lib/fill-parent-preset.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const FIVE = [ 375, 768, 1024, 1440, 1920 ];
const BASE = { _parentDisplay: 'block', display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'line-height': '24px', 'text-transform': 'none' };
const widthsOf = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );

const DIRECT = '.sgs-mega-panel__content > .sgs-mega-group > h3';
const NESTED = '.sgs-mega-panel__content > .sgs-mega-group > .sgs-container > .sgs-container__inner > h3';
// The panel's look: the columns preset is declared on a heading placed directly in a group (`_own:text-transform`); a heading inside
// a container in the group is not the preset's.
const PANEL = ( over = {} ) => ( {
	block: 'sgs/mega-panel',
	elements: {
		'': widthsOf( BASE ),
		'.sgs-mega-panel__content': widthsOf( BASE ),
		'.sgs-mega-panel__content > .sgs-mega-group': widthsOf( BASE ),
		[ DIRECT ]: widthsOf( { ...BASE, 'text-transform': 'uppercase', '_own:text-transform': 'uppercase', _fs: '16px' } ),
		'.sgs-mega-panel__content > .sgs-mega-group > .sgs-container': widthsOf( BASE ),
		'.sgs-mega-panel__content > .sgs-mega-group > .sgs-container > .sgs-container__inner': widthsOf( BASE ),
		[ NESTED ]: widthsOf( { ...BASE, _fs: '16px' } ),
	},
	pathClasses: {
		'': [ 'sgs-mega-panel', 'wp-block-sgs-mega-panel' ],
		'.sgs-mega-panel__content > .sgs-mega-group': [ 'sgs-mega-group', 'wp-block-sgs-mega-group' ],
		[ DIRECT ]: [ 'sgs-heading', 'wp-block-sgs-heading' ],
		'.sgs-mega-panel__content > .sgs-mega-group > .sgs-container': [ 'sgs-container', 'wp-block-sgs-container' ],
		[ NESTED ]: [ 'sgs-heading', 'wp-block-sgs-heading' ],
	},
	settings: {},
	discovered: {},
	...over,
} );
const HEADING = {
	block: 'sgs/heading',
	elements: { '': widthsOf( { ...BASE, '_own:color': 'rgb(20, 20, 20)', _fs: '16px' } ) },
	settings: { textTransform: { slot: '', slots: [ '' ], property: 'text-transform', state: null, reachedAt: THREE, effects: [] } },
	discovered: {},
};
const PLAIN = ( block ) => ( { block, elements: { '': widthsOf( BASE ) }, settings: {}, discovered: {} } );
const looks = { 'sgs/mega-panel': PANEL(), 'sgs/heading': HEADING };
const calFor = ( block ) => looks[ block ] ?? PLAIN( block );

const NODES = [
	{ index: 0, parent: null, name: 'sgs/mega-panel' },
	{ index: 1, parent: 0, name: 'sgs/mega-group' },
	{ index: 2, parent: 1, name: 'sgs/heading' },
	{ index: 3, parent: 1, name: 'sgs/container' },
	{ index: 4, parent: 3, name: 'sgs/heading' },
];
const stub = ( over = {} ) => ( { page: () => ( { own: () => false, value: ( p ) => ( 'text-transform' === p ? 'none' : undefined ) } ), flat: NODES.map( () => ( { attributes: {} } ) ), nodes: NODES, shown: new Map(), db, fixtures: null, calFor, ...over } );

test( 'pathBlocks lists the blocks along a look path and skips a block\'s own parts', () => {
	assert.deepEqual( pathBlocks( PANEL().pathClasses, DIRECT, 'sgs/mega-panel' ), [ 'sgs/mega-group', 'sgs/heading' ] );
	assert.deepEqual( pathBlocks( PANEL().pathClasses, NESTED, 'sgs/mega-panel' ), [ 'sgs/mega-group', 'sgs/container', 'sgs/heading' ] );
	// The block's own root class on an element of its look names the block itself, not one placed in it.
	assert.deepEqual( pathBlocks( { '.a': [ 'wp-block-sgs-mega-panel' ], '.a > h3': [ 'wp-block-sgs-heading' ] }, '.a > h3', 'sgs/mega-panel' ), [ 'sgs/heading' ] );
} );

test( 'MUST FAIL before the fix: a heading directly in a group shows the panel\'s preset, which is its baseline', () => {
	const st = stub();
	// The heading's own look has no text-transform of its own: the old baseline was the theme's `none`.
	assert.deepEqual( baselineSourceFn( st, NODES[ 2 ], calFor( 'sgs/heading' ), 'text-transform' )( '', 1440 ), { value: 'uppercase', source: 'parent-preset' } );
	assert.equal( baselineSourceFn( st, NODES[ 2 ], calFor( 'sgs/heading' ), 'text-transform' )( '', 375 ).value, 'uppercase' );
} );

test( 'negative controls: a heading in a container, the panel and group themselves, a property the preset does not set, and a look with no panel keep their baseline', () => {
	const st = stub();
	const at = ( node, prop ) => baselineSourceFn( st, node, calFor( node.name ), prop )( '', 1440 );
	assert.notEqual( at( NODES[ 4 ], 'text-transform' ).source, 'parent-preset', 'the preset reaches only a heading directly in the group' );
	assert.equal( at( NODES[ 4 ], 'text-transform' ).value, 'none' );
	assert.notEqual( at( NODES[ 1 ], 'text-transform' ).source, 'parent-preset' );
	assert.notEqual( at( NODES[ 0 ], 'text-transform' ).source, 'parent-preset' );
	assert.notEqual( at( NODES[ 2 ], 'letter-spacing' ).source, 'parent-preset', 'a property the look declares no preset for' );
	assert.notEqual( baselineSourceFn( st, NODES[ 2 ], calFor( 'sgs/heading' ), 'text-transform' )( '.sgs-heading__part', 1440 ).source, 'parent-preset', 'a part of the heading inherits the heading\'s shown value, it is not the preset\'s target' );
	const bare = stub( { calFor: ( b ) => ( 'sgs/mega-panel' === b ? PLAIN( b ) : calFor( b ) ) } );
	assert.notEqual( baselineSourceFn( bare, NODES[ 2 ], calFor( 'sgs/heading' ), 'text-transform' )( '', 1440 ).source, 'parent-preset' );
	assert.deepEqual( baselineSourceFn( { ...st, calFor: undefined }, NODES[ 2 ], calFor( 'sgs/heading' ), 'text-transform' )( '', 1440 ), { value: 'none', source: 'theme' }, 'a run with no looks reads none' );
} );

test( 'a preset equal to what the block paints alone is no preset, and paths that disagree answer nothing', () => {
	const alone = { ...HEADING, elements: { '': widthsOf( { ...BASE, '_own:text-transform': 'uppercase', _fs: '16px' } ) } };
	const args = { nodes: NODES, rec: NODES[ 2 ], ownPaint, prop: 'text-transform', width: 1440, fontPx: undefined };
	assert.equal( parentPresetPaint( { ...args, calFor: ( b ) => ( 'sgs/heading' === b ? alone : calFor( b ) ) } ), undefined );
	assert.equal( parentPresetPaint( { ...args, calFor } ), 'uppercase' );
	const two = PANEL();
	// A second group (the aside's) holds the same chain with another value: the panel paints the node two ways, so it answers nothing.
	const ASIDE = '.sgs-mega-panel__aside > .sgs-mega-group > h3';
	two.elements[ ASIDE ] = widthsOf( { ...BASE, '_own:text-transform': 'capitalize' } );
	two.pathClasses[ '.sgs-mega-panel__aside > .sgs-mega-group' ] = [ 'sgs-mega-group', 'wp-block-sgs-mega-group' ];
	two.pathClasses[ ASIDE ] = [ 'sgs-heading', 'wp-block-sgs-heading' ];
	assert.equal( parentPresetPaint( { ...args, calFor: ( b ) => ( 'sgs/mega-panel' === b ? two : calFor( b ) ) } ), undefined );
} );

test( 'MUST FAIL before the fix: a property the child\'s own stylesheet declares, and a mark on a part inside the child, are no preset', () => {
	const args = { nodes: NODES, rec: NODES[ 2 ], ownPaint, prop: 'font-size', width: 1440, fontPx: undefined };
	const sized = PANEL();
	sized.elements[ DIRECT ] = widthsOf( { ...BASE, '_own:font-size': '11px', _fs: '16px' } );
	const alone = { ...HEADING, elements: { '': widthsOf( { ...BASE, '_own:font-size': '17px', _fs: '16px' } ) } };
	const withLooks = ( panel, heading ) => ( b ) => ( 'sgs/mega-panel' === b ? panel : 'sgs/heading' === b ? heading : calFor( b ) );
	assert.equal( parentPresetPaint( { ...args, calFor: withLooks( sized, alone ) } ), undefined, 'the heading declares its own size: its own look is the baseline' );
	assert.equal( parentPresetPaint( { ...args, calFor: withLooks( sized, HEADING ) } ), '11px', 'negative control: the heading declares no size of its own, so the panel\'s is the only painter' );
	// A mark on an element inside the heading (its focus source, its part) is that element's paint, not the heading root's.
	const part = PANEL();
	part.elements[ `${ DIRECT } > .sgs-heading__part` ] = widthsOf( { ...BASE, '_own:text-transform': 'capitalize' } );
	part.pathClasses[ `${ DIRECT } > .sgs-heading__part` ] = [ 'sgs-heading__part' ];
	assert.equal( parentPresetPaint( { ...args, prop: 'text-transform', calFor: withLooks( part, HEADING ) } ), 'uppercase', 'the root\'s mark answers; the part\'s other value is not a disagreement' );
} );

test( 'a nearer ancestor whose look marks nothing on the chain leaves the answer to a higher one', () => {
	const group = { block: 'sgs/mega-group', elements: { '': widthsOf( BASE ), '.x > h3': widthsOf( BASE ) }, pathClasses: { '.x > h3': [ 'wp-block-sgs-heading' ] }, settings: {}, discovered: {} };
	const args = { nodes: NODES, rec: NODES[ 2 ], ownPaint, prop: 'text-transform', width: 1440, fontPx: undefined };
	assert.equal( parentPresetPaint( { ...args, calFor: ( b ) => ( 'sgs/mega-group' === b ? group : calFor( b ) ) } ), 'uppercase' );
} );

// The whole Fill on the mega-trade shape: panel > group > heading, the draft heading `text-transform: none`.
function run( headingStyle, { nested = false } = {} ) {
	const heading = { name: 'sgs/heading', draftRef: '.h', attributes: { level: 'h3' } };
	const skeleton = [ { name: 'sgs/mega-panel', draftRef: '.p', attributes: {}, innerBlocks: [ { name: 'sgs/mega-group', draftRef: '.g', attributes: {}, innerBlocks: [ nested ? { name: 'sgs/container', draftRef: '.c', attributes: {}, innerBlocks: [ heading ] } : heading ] } ] } ];
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fx' );
	const read = ( st ) => ( { styles: { ...BASE, ...st }, layoutDisplay: 'block', pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: 'A', href: null } );
	const last = nested ? 3 : 2;
	const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, Object.fromEntries( Array.from( { length: last + 1 }, ( _, i ) => [ `${ i }:`, read( i === last ? headingStyle : {} ) ] ) ) ] ) );
	return fillTree( { tree, nodes: skeletonNodes( skeleton ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
}

const row = ( out, property, rows = 'settled' ) => out[ rows ].filter( ( r ) => r.property === property && /-2$|-3$/.test( r.node ) );
const written = ( out ) => out.writes.filter( ( w ) => 'sgs/heading' === w.block && 'textTransform' === w.attr );

test( 'MUST FAIL before the fix: the draft\'s `text-transform: none` on a group heading is written, not settled equal to the heading\'s own look', () => {
	const out = run( { 'text-transform': 'none' } );
	assert.deepEqual( written( out ).map( ( w ) => w.after ), [ 'none' ], 'the heading\'s own setting, which outranks the preset by specificity, resets it' );
	assert.equal( out.settled.filter( ( r ) => 'equal' === r.reason && 'text-transform' === r.property && r.node.endsWith( '-2' ) ).length, 0, 'no equal row for the heading' );
} );

test( 'negative control: a draft heading that is uppercase as the preset paints it stays unwritten, equal to the preset', () => {
	const out = run( { 'text-transform': 'uppercase' } );
	assert.equal( written( out ).length, 0 );
	const equal = out.settled.find( ( r ) => 'equal' === r.reason && 'text-transform' === r.property && r.node.endsWith( '-2' ) );
	assert.ok( equal, 'settled equal' );
	assert.equal( equal.baseline, 'parent-preset' );
} );

test( 'negative control: a heading inside a container (not directly in the group) is judged against its own look, as before', () => {
	const out = run( { 'text-transform': 'none' }, { nested: true } );
	assert.equal( written( out ).length, 0, 'the preset does not reach it, so `none` is what it already shows' );
	assert.ok( out.settled.some( ( r ) => 'equal' === r.reason && 'text-transform' === r.property && r.node.endsWith( '-3' ) && 'parent-preset' !== r.baseline ) );
} );
