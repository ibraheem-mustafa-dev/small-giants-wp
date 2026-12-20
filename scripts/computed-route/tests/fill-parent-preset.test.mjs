// FR-48-117: a block above a node can restyle the child blocks placed in it (sgs/mega-panel's columns style prints an uppercase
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
import { parentPresetPaint, pathBlocks, blocksBetween, reachesChildren } from '../lib/fill-parent-preset.mjs';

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

// R234: the panel's columns style also pads the rows of an icon list placed in it (`padding: 11px 12px` on `.sgs-icon-list__item`), so a draft
// row with no padding (the Brands menu's "All 40 brands" list, padding-left 0) differs from what the clone paints (12px) although it equals the
// list block's own look (0) and its setting's default. The look of the block above holds the painted padding on the part's path.
const LIST_ROOT = '.sgs-mega-panel__content > .sgs-mega-group > .sgs-icon-list';
const ITEM_OF = ( k ) => `.sgs-icon-list > .sgs-icon-list__item:nth-of-type(${ k })`;
const PART_NODES = [
	{ index: 0, parent: null, name: 'sgs/mega-panel' },
	{ index: 1, parent: 0, name: 'sgs/mega-group' },
	{ index: 2, parent: 1, name: 'sgs/icon-list' },
];
const pad = ( l, r, v = '11px' ) => ( { ...BASE, 'padding-top': v, 'padding-right': r, 'padding-bottom': v, 'padding-left': l } );
const PANEL_LIST = ( over = {} ) => ( {
	block: 'sgs/mega-panel',
	elements: {
		'': widthsOf( BASE ),
		'.sgs-mega-panel__content > .sgs-mega-group': widthsOf( BASE ),
		[ LIST_ROOT ]: widthsOf( BASE ),
		[ `${ LIST_ROOT } > .sgs-icon-list__item:nth-of-type(1)` ]: widthsOf( pad( '12px', '12px' ) ),
		[ `${ LIST_ROOT } > .sgs-icon-list__item:nth-of-type(2)` ]: widthsOf( pad( '12px', '12px' ) ),
	},
	pathClasses: {
		'': [ 'sgs-mega-panel', 'wp-block-sgs-mega-panel' ],
		'.sgs-mega-panel__content > .sgs-mega-group': [ 'sgs-mega-group', 'wp-block-sgs-mega-group' ],
		[ LIST_ROOT ]: [ 'sgs-icon-list', 'wp-block-sgs-icon-list' ],
		[ `${ LIST_ROOT } > .sgs-icon-list__item:nth-of-type(1)` ]: [ 'sgs-icon-list__item' ],
		[ `${ LIST_ROOT } > .sgs-icon-list__item:nth-of-type(2)` ]: [ 'sgs-icon-list__item' ],
	},
	settings: {},
	discovered: {},
	...over,
} );
const LIST_ALONE = {
	block: 'sgs/icon-list',
	elements: { '': widthsOf( BASE ), '.sgs-icon-list': widthsOf( BASE ), [ ITEM_OF( 1 ) ]: widthsOf( pad( '0px', '0px', '11px' ) ), [ ITEM_OF( 2 ) ]: widthsOf( pad( '0px', '0px', '11px' ) ) },
	pathClasses: { '': [ 'sgs-container' ], '.sgs-icon-list': [ 'sgs-icon-list', 'wp-block-sgs-icon-list' ], [ ITEM_OF( 1 ) ]: [ 'sgs-icon-list__item' ], [ ITEM_OF( 2 ) ]: [ 'sgs-icon-list__item' ] },
	settings: {},
	discovered: {},
};
const partLooks = ( panel = PANEL_LIST() ) => ( b ) => ( 'sgs/mega-panel' === b ? panel : 'sgs/icon-list' === b ? LIST_ALONE : PLAIN( b ) );
const partArgs = ( over = {} ) => ( { nodes: PART_NODES, rec: PART_NODES[ 2 ], calFor: partLooks(), ownPaint, prop: 'padding-left', width: 1440, fontPx: undefined, slot: ITEM_OF( 1 ), ...over } );

test( 'MUST FAIL before the fix: the padding a block above paints on a part of the node is that part\'s baseline, not the block\'s own 0', () => {
	assert.equal( parentPresetPaint( partArgs() ), '12px' );
	assert.equal( parentPresetPaint( partArgs( { slot: ITEM_OF( 2 ), prop: 'padding-right', width: 375 } ) ), '12px' );
	const st = { ...stub( { nodes: PART_NODES, flat: PART_NODES.map( () => ( { attributes: {} } ) ), calFor: partLooks() } ) };
	assert.deepEqual( baselineSourceFn( st, PART_NODES[ 2 ], LIST_ALONE, 'padding-left' )( ITEM_OF( 1 ), 1440 ), { value: '12px', source: 'parent-preset' } );
	assert.deepEqual( baselineSourceFn( st, PART_NODES[ 2 ], LIST_ALONE, 'padding-left' )( ITEM_OF( 1 ), 375 ), { value: '12px', source: 'parent-preset' } );
} );

test( 'negative controls: the node\'s root, a property the panel does not change, a padding the panel paints as the block alone does, and disagreeing items answer nothing', () => {
	assert.equal( parentPresetPaint( partArgs( { slot: '' } ) ), undefined, 'the root keeps the text-property path' );
	assert.equal( parentPresetPaint( partArgs( { prop: 'padding-top' } ) ), undefined, 'the panel paints the block\'s own 11px top padding: no preset' );
	const same = PANEL_LIST();
	same.elements[ `${ LIST_ROOT } > .sgs-icon-list__item:nth-of-type(1)` ] = widthsOf( pad( '0px', '0px' ) );
	assert.equal( parentPresetPaint( partArgs( { calFor: partLooks( same ) } ) ), undefined, 'the panel paints the same 0 the block paints alone: no preset' );
	const two = PANEL_LIST();
	two.elements[ '.sgs-mega-panel__aside > .sgs-mega-group > .sgs-icon-list > .sgs-icon-list__item:nth-of-type(1)' ] = widthsOf( pad( '0px', '0px' ) );
	two.elements[ '.sgs-mega-panel__aside > .sgs-mega-group > .sgs-icon-list' ] = widthsOf( BASE );
	two.elements[ '.sgs-mega-panel__aside > .sgs-mega-group' ] = widthsOf( BASE );
	two.pathClasses[ '.sgs-mega-panel__aside > .sgs-mega-group' ] = [ 'wp-block-sgs-mega-group' ];
	two.pathClasses[ '.sgs-mega-panel__aside > .sgs-mega-group > .sgs-icon-list' ] = [ 'wp-block-sgs-icon-list' ];
	two.pathClasses[ '.sgs-mega-panel__aside > .sgs-mega-group > .sgs-icon-list > .sgs-icon-list__item:nth-of-type(1)' ] = [ 'sgs-icon-list__item' ];
	assert.equal( parentPresetPaint( partArgs( { calFor: partLooks( two ) } ) ), undefined, 'two places paint the part two ways' );
	assert.equal( parentPresetPaint( partArgs( { prop: 'color' } ) ), undefined, 'a property the part\'s look carries identically' );
	const tinted = PANEL_LIST();
	tinted.elements[ `${ LIST_ROOT } > .sgs-icon-list__item:nth-of-type(1)` ] = widthsOf( { ...pad( '12px', '12px' ), color: 'rgb(255, 0, 0)' } );
	assert.equal( parentPresetPaint( partArgs( { calFor: partLooks( tinted ), prop: 'color' } ) ), undefined, 'a part\'s colour is read by the text path, never as box spacing' );
	assert.equal( parentPresetPaint( partArgs( { prop: 'row-gap' } ) ), undefined, 'a property outside the box spacing is not read for parts' );
	assert.equal( parentPresetPaint( partArgs( { calFor: ( b ) => ( 'sgs/mega-panel' === b ? PLAIN( b ) : partLooks()( b ) ) } ) ), undefined, 'a panel look with no list in it' );
} );

// The whole Fill on the panel > group > list shape: the draft's rows are padded `pad` on the sides.
function runList( pad ) {
	const skeleton = [ { name: 'sgs/mega-panel', draftRef: '.p', attributes: {}, innerBlocks: [ { name: 'sgs/mega-group', draftRef: '.g', attributes: {}, innerBlocks: [ { name: 'sgs/icon-list', draftRef: '.l', draftSlots: { [ ITEM_OF( 1 ) ]: '.i' }, attributes: {} } ] } ] } ];
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fx' );
	const read = ( st ) => ( { styles: { ...BASE, ...st }, layoutDisplay: 'block', pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: 'A', href: null } );
	const row = read( { 'padding-left': pad, 'padding-right': pad, 'padding-top': '11px', 'padding-bottom': '11px' } );
	const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': read( {} ), '1:': read( {} ), '2:': read( {} ), [ `2:${ ITEM_OF( 1 ) }` ]: row } ] ) );
	const panel = PANEL_LIST();
	delete panel.elements[ `${ LIST_ROOT } > .sgs-icon-list__item:nth-of-type(2)` ];
	return fillTree( { tree, nodes: skeletonNodes( skeleton ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: partLooks( panel ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
}
const sideRows = ( out, rows ) => out[ rows ].filter( ( r ) => 'padding-left' === r.property );

test( 'MUST FAIL before the fix: a draft row with no padding is not held as the list\'s own 0 where the panel pads it 12px; the painted 12px is equal', () => {
	const none = runList( '0px' );
	assert.equal( sideRows( none, 'settled' ).length, 0, 'the 0 is no settled-equal row' );
	const gap = sideRows( none, 'unmapped' )[ 0 ];
	assert.ok( gap, 'the row is open for the walker to judge' );
	assert.doesNotMatch( gap.reason, /held \(default\)/, gap.reason );
	assert.match( gap.reason, /default paint 12px/ );
	const painted = sideRows( runList( '12px' ), 'settled' )[ 0 ];
	assert.deepEqual( [ painted?.reason, painted?.baseline ], [ 'equal', 'parent-preset' ] );
} );

test( 'negative control: with no panel above, a draft row with no padding stays held as the list\'s own 0', () => {
	const out = ( () => {
		const skeleton = [ { name: 'sgs/icon-list', draftRef: '.l', draftSlots: { [ ITEM_OF( 1 ) ]: '.i' }, attributes: {} } ];
		const tree = cleanTree( skeleton );
		addRefs( tree, 'fx' );
		const read = ( st ) => ( { styles: { ...BASE, ...st }, layoutDisplay: 'block', pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: 'A', href: null } );
		const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': read( {} ), [ `0:${ ITEM_OF( 1 ) }` ]: read( { 'padding-left': '0px', 'padding-right': '0px', 'padding-top': '11px', 'padding-bottom': '11px' } ) } ] ) );
		return fillTree( { tree, nodes: skeletonNodes( skeleton ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: partLooks(), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	} )();
	const left = [ ...sideRows( out, 'settled' ), ...sideRows( out, 'unmapped' ) ][ 0 ];
	assert.ok( left, 'the row is settled or reported' );
	assert.ok( 'equal' === left.reason || /held \(default\)/.test( left.reason ), left.reason );
} );

// The panel's own preview draws its list only inside two containers in the group; the clone's list sits straight in the group.
const DEEP_ROOT = '.sgs-mega-panel__content > .sgs-mega-group > .sgs-container > .sgs-container > .sgs-icon-list';
const PANEL_DEEP = ( paint = pad( '12px', '12px' ) ) => ( {
	block: 'sgs/mega-panel',
	elements: { '': widthsOf( BASE ), '.sgs-mega-panel__content > .sgs-mega-group': widthsOf( BASE ), [ DEEP_ROOT ]: widthsOf( BASE ), [ `${ DEEP_ROOT } > .sgs-icon-list__item:nth-of-type(1)` ]: widthsOf( paint ) },
	pathClasses: {
		'': [ 'wp-block-sgs-mega-panel' ],
		'.sgs-mega-panel__content > .sgs-mega-group': [ 'wp-block-sgs-mega-group' ],
		'.sgs-mega-panel__content > .sgs-mega-group > .sgs-container': [ 'wp-block-sgs-container' ],
		'.sgs-mega-panel__content > .sgs-mega-group > .sgs-container > .sgs-container': [ 'wp-block-sgs-container' ],
		[ DEEP_ROOT ]: [ 'wp-block-sgs-icon-list' ],
	},
	settings: {},
	discovered: {},
} );

test( 'MUST FAIL before the fix: a look that draws the list only deeper still answers for the padding it paints on the list\'s rows', () => {
	assert.equal( parentPresetPaint( partArgs( { calFor: partLooks( PANEL_DEEP() ) } ) ), '12px' );
} );

test( 'negative controls: a deeper path answers nothing where a block in between paints the part, where the chain is not in it, or where an exact path exists', () => {
	const between = { ...PLAIN( 'sgs/container' ), elements: { '': widthsOf( BASE ), '.sgs-icon-list': widthsOf( BASE ), [ ITEM_OF( 1 ) ]: widthsOf( pad( '12px', '12px' ) ) }, pathClasses: { '.sgs-icon-list': [ 'wp-block-sgs-icon-list' ] } };
	const looked = ( b ) => ( 'sgs/container' === b ? between : partLooks( PANEL_DEEP() )( b ) );
	assert.equal( parentPresetPaint( partArgs( { calFor: looked } ) ), undefined, 'the container pads the rows, not the panel' );
	const quiet = { ...between, elements: { ...between.elements, [ ITEM_OF( 1 ) ]: widthsOf( pad( '0px', '0px' ) ) } };
	assert.equal( parentPresetPaint( partArgs( { calFor: ( b ) => ( 'sgs/container' === b ? quiet : looked( b ) ) } ) ), '12px', 'a container that pads nothing is no painter' );
	const other = PART_NODES.map( ( n ) => ( 1 === n.index ? { ...n, name: 'sgs/mega-aside' } : n ) );
	assert.equal( parentPresetPaint( partArgs( { nodes: other, rec: other[ 2 ], calFor: partLooks( PANEL_DEEP() ) } ) ), undefined, 'the look never draws a list in an aside' );
	const both = PANEL_DEEP( pad( '30px', '30px' ) );
	Object.assign( both.elements, PANEL_LIST().elements );
	Object.assign( both.pathClasses, PANEL_LIST().pathClasses );
	assert.equal( parentPresetPaint( partArgs( { calFor: partLooks( both ) } ) ), '12px', 'the exact path outranks the deeper one' );
} );

test( 'blocksBetween names the extra blocks of a deeper path, or null where it does not hold the chain', () => {
	assert.deepEqual( blocksBetween( [ 'g', 'c', 'c', 'l' ], [ 'g', 'l' ] ), [ 'c', 'c' ] );
	assert.deepEqual( blocksBetween( [ 'g', 'l' ], [ 'g', 'l' ] ), [] );
	assert.equal( blocksBetween( [ 'c', 'l' ], [ 'g', 'l' ] ), null );
	assert.equal( blocksBetween( [ 'l', 'g' ], [ 'g', 'l' ] ), null );
	assert.equal( blocksBetween( [ 'g', 'c', 'h' ], [ 'g', 'l' ] ), null );
} );

test( 'reachesChildren: a setting on the root or on the part holding the children passes to them, one on a part beside them does not', () => {
	const of = ( slots, cal = PANEL() ) => reachesChildren( { cal, block: 'sgs/mega-panel', slots } );
	assert.equal( of( [ '.sgs-mega-panel__eyebrow' ] ), false );
	assert.equal( of( [ '.sgs-mega-panel__content' ] ), true );
	assert.equal( of( [ '' ] ), true );
	assert.equal( of( [ '.sgs-mega-panel__eyebrow', '' ] ), true );
	assert.equal( of( [ '.sgs-mega-panel__eyebrow' ], PLAIN( 'sgs/mega-panel' ) ), true, 'a look with no child block cannot tell' );
} );

// The Help menu: the host header passes uppercase to the panel, whose only text-transform setting paints its eyebrow.
function runHost( groupTransform ) {
	const skeleton = [ { name: 'sgs/mega-panel', draftRef: '.p', attributes: {}, innerBlocks: [ { name: 'sgs/mega-group', draftRef: '.g', attributes: {}, innerBlocks: [ { name: 'sgs/container', draftRef: '.c', attributes: {}, innerBlocks: [ { name: 'sgs/heading', draftRef: '.h', attributes: { level: 'h3' } } ] } ] } ] } ];
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fx' );
	const read = ( st = {} ) => ( { styles: { ...BASE, ...st }, layoutDisplay: 'block', pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: 'A', href: null } );
	const text = { 'text-transform': groupTransform };
	const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': read( text ), '1:': read( text ), '2:': read( text ), '3:': read( text ) } ] ) );
	const panel = PANEL( { settings: { brandsEyebrowTextTransform: { slot: '.sgs-mega-panel__eyebrow', slots: [ '.sgs-mega-panel__eyebrow' ], property: 'text-transform', state: null, reachedAt: THREE, effects: [] } } } );
	const at = ( v ) => Object.fromEntries( THREE.map( ( w ) => [ w, v ] ) );
	const host = { menu: { inherits: { 'text-transform': at( 'uppercase' ) }, items: {} } };
	return fillTree( { tree, nodes: skeletonNodes( skeleton ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => ( 'sgs/mega-panel' === b ? panel : calFor( b ) ), host, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
}

test( 'MUST FAIL before the fix: a value the panel can write only on its eyebrow is not what its children show, so the heading writes its own', () => {
	const out = runHost( 'none' );
	assert.deepEqual( written( out ).map( ( w ) => w.after ), [ 'none' ], JSON.stringify( out.settled.filter( ( r ) => 'text-transform' === r.property ) ) );
} );

test( 'negative control: a heading drawn uppercase as the host passes it stays unwritten', () => {
	assert.equal( written( runHost( 'uppercase' ) ).length, 0 );
} );
