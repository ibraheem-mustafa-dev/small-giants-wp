// A list whose draft draws a line on each row's bottom (or top) edge writes it to the block's Separators setting, found in the
// framework DB (`block_supports` names the setting, the setting record places it on an item's ::before or ::after), never by name:
// a line under every item is `after-each`, one above every item `before-each`, one under every item but the last in a single
// column `between`. Before, the line went to Custom CSS on the row. The record and the supports row are stood in so the test
// needs no reseed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { itemLineDecisions, lineSetting, lineHeld, itemSlots, rowEdges, linePitch, endRoom, LINES } from '../lib/fill-item-lines.mjs';

const row = ( setting, part, props ) => ( { setting, part, props: JSON.stringify( props ), state: '', tiers: '[]', kind: 'value', unproved: null, accepted: null, selector: '', setting_values: '[]', symbolic: null } );
const RECORD = [
	row( 'separators', 'sgs-icon-list__item::before', [ 'border-color', 'border-style', 'border-width' ] ),
	row( 'separators', 'sgs-icon-list__item::after', [ 'border-color', 'border-style', 'border-width' ] ),
	row( 'itemPaddingBlock', 'sgs-icon-list__item', [ 'padding-block' ] ),
];
const SUPPORTS = { separators: { separators: { axes: [ 'row' ], edges: true, hover: false, sweep: false } } };
const withDb = ( { rows = RECORD, sgs = SUPPORTS } = {} ) => ( {
	prepare: ( sql ) => ( /setting_placements/.test( sql ) ? { all: () => rows } : /setting_record_blocks/.test( sql ) ? { get: () => ( { tested_no_paint: '[]', replaces_block: '[]', unvalued: '[]' } ) } : /block_supports/.test( sql ) ? { get: () => ( sgs ? { support_value: JSON.stringify( sgs ) } : undefined ) } : { all: () => [], get: () => undefined } ),
} );

const ITEM = ( k ) => `.sgs-icon-list > .sgs-icon-list__item:nth-of-type(${ k })`;
const LINK = ( k ) => `${ ITEM( k ) } > .sgs-icon-list__text > .sgs-icon-list__item-link`;
const LINE = 'rgba(255, 255, 255, 0.08)';
const styles = ( bottom, top ) => ( {
	'border-bottom-width': bottom ? '1px' : '0px', 'border-bottom-style': bottom ? 'solid' : 'none', 'border-bottom-color': bottom ?? 'rgb(255, 255, 255)',
	'border-top-width': top ? '1px' : '0px', 'border-top-style': top ? 'solid' : 'none', 'border-top-color': top ?? 'rgb(255, 255, 255)',
} );
// One item of a list: its own element draws the sides given; `x` and `y` place it (a second column has a larger x).
const item = ( { bottom = null, top = null, x = 0, y = 0, w = 130, h = 45 } = {} ) => ( { styles: styles( bottom, top ), rect: { x, y, w, h }, words: 'A' } );
const list = ( sides, columns = 1 ) => Object.fromEntries( sides.map( ( s, i ) => [ ITEM( i + 1 ), item( { ...s, x: ( i % columns ) * 155, y: Math.floor( i / columns ) * 49 } ) ] ) );
const widths = ( reads ) => ( { 1440: reads, 768: reads, 375: reads } );
const run = ( readsAt, attributes = {}, d = withDb() ) => itemLineDecisions( { db: d, block: 'sgs/icon-list', attributes, readsAt } );
const val = ( r ) => r.writes.find( ( w ) => 'separators' === w.attr )?.value;

test( 'MUST FAIL: the line setting is the one block_supports names that the record places on an item\'s ::before or ::after', () => {
	assert.deepEqual( lineSetting( withDb(), 'sgs/icon-list' ), { attr: 'separators', edges: true, part: 'sgs-icon-list__item', gap: null } );
	assert.equal( lineSetting( withDb( { sgs: null } ), 'sgs/icon-list' ), null, 'a block that declares no Separators setting has none' );
	assert.equal( lineSetting( withDb( { sgs: { separators: { separators: { axes: [ 'column' ] } } } } ), 'sgs/icon-list' ), null, 'a column-only setting is no row line' );
	assert.equal( lineSetting( withDb( { rows: RECORD.slice( 2 ) } ), 'sgs/icon-list' ), null, 'a setting the record does not place on an item pseudo-element draws no item line' );
	assert.equal( lineSetting( withDb( { rows: RECORD.map( ( r ) => ( { ...r, unproved: 'part-not-rendered' } ) ) } ), 'sgs/icon-list' ), null, 'an unproved placement is not acted on' );
	assert.equal( lineSetting( withDb( { rows: [ row( 'separators', 'sgs-icon-list__item', [ 'border-color', 'border-style', 'border-width' ] ) ] } ), 'sgs/icon-list' ), null, 'a border on the item itself is no pseudo-element line' );
	assert.equal( lineSetting( withDb( { rows: [ row( 'separators', 'sgs-icon-list__item::before', [ 'border-width' ] ) ] } ), 'sgs/icon-list' ), null, 'a setting that sets only a width is no line setting' );
} );

test( 'MUST FAIL: a line under every item, in two columns, is after-each with the line\'s width, style and colour', () => {
	const r = run( widths( list( Array( 6 ).fill( { bottom: LINE } ), 2 ) ) );
	assert.deepEqual( val( r ), { row: { style: 'solid', width: { desktop: '1px' }, colour: '#FFFFFF14' }, edges: 'after-each' } );
	assert.deepEqual( r.decided, { separators: val( r ) } );
	assert.equal( r.line.side, 'bottom' );
} );

test( 'MUST FAIL: a line above every item is before-each', () => {
	const r = run( widths( list( Array( 4 ).fill( { top: 'rgba(30, 42, 60, 0.12)' } ) ) ) );
	assert.equal( val( r ).edges, 'before-each' );
	assert.equal( val( r ).row.colour, '#1E2A3C1F' );
} );

test( 'MUST FAIL: a line under every item but the last, in one column, is between and writes no edges', () => {
	const r = run( widths( list( [ { bottom: LINE }, { bottom: LINE }, { bottom: LINE }, {} ] ) ), { separators: { edges: 'all' } } );
	assert.equal( val( r ).edges, undefined );
	assert.equal( val( r ).row.width.desktop, '1px' );
	const top = run( widths( list( [ {}, { top: LINE }, { top: LINE } ] ) ) );
	assert.equal( val( top ).edges, undefined, 'a line above every item but the first is the lines between them' );
} );

test( 'MUST FAIL: the line the row\'s link draws at the item\'s bottom edge is the item\'s line', () => {
	const reads = {};
	for ( let k = 1; k <= 3; k++ ) {
		reads[ ITEM( k ) ] = item( { y: ( k - 1 ) * 49 } );
		reads[ LINK( k ) ] = item( { bottom: LINE, y: ( k - 1 ) * 49 } );
	}
	assert.equal( val( run( widths( reads ) ) ).edges, 'after-each' );
	reads[ LINK( 2 ) ] = item( { bottom: LINE, y: 10, h: 20 } );
	assert.equal( val( run( widths( reads ) ) ), undefined, 'a nested element that does not sit on the item\'s edge draws no item line' );
} );

test( 'MUST FAIL: a tier is written only where its line differs from the tier it falls back to', () => {
	const none = list( Array( 3 ).fill( {} ) );
	const some = list( Array( 3 ).fill( { bottom: LINE } ) );
	assert.deepEqual( val( run( { 1440: some, 768: some, 375: none } ) ).row.width, { desktop: '1px', mobile: '0px' } );
	assert.deepEqual( val( run( { 1440: some, 768: some, 375: some } ) ).row.width, { desktop: '1px' } );
} );

test( 'MUST FAIL: the residual pass settles a border row the setting draws, and no other', () => {
	const node = {};
	const r = run( widths( list( Array( 3 ).fill( { bottom: LINE } ) ) ) );
	LINES.set( node, r.line );
	const held = ( property, stated, slot = ITEM( 1 ) ) => lineHeld( { node, slot, property, stated } );
	assert.deepEqual( held( 'border-bottom-width', { 1440: '1px', 768: '1px', 375: '1px' } ), { attr: 'separators' } );
	assert.deepEqual( held( 'border-bottom-style', { 1440: 'solid' } ), { attr: 'separators' } );
	assert.deepEqual( held( 'border-bottom-color', { 1440: 'rgba(255, 255, 255, 0.08)' } ), { attr: 'separators' } );
	assert.equal( held( 'border-bottom-width', { 1440: '3px' } ), null, 'another width is not the line' );
	assert.equal( held( 'border-bottom-color', { 1440: 'rgb(255, 0, 0)' } ), null, 'another colour is not the line' );
	assert.equal( held( 'border-top-width', { 1440: '1px' } ), null, 'the other side is not the line' );
	assert.equal( held( 'border-bottom-width', { 1440: '1px' }, '.sgs-icon-list' ), null, 'a border on the list is not an item line' );
	assert.equal( lineHeld( { node: {}, slot: LINK( 1 ), property: 'border-bottom-width', stated: { 1440: '1px' } } ), null, 'a node with no line written holds nothing' );
} );

// Mama's drawer (trial c3): the round arrow button at the end of a row has a 2px border like the line between the rows, and lost its
// bottom edge to the Separators setting.
test( 'MUST FAIL: only the item, or what fills its width on that edge, is the line: an arrow button in the row keeps its own border', () => {
	const reads = {};
	const ARROW = `${ LINK( 1 ) } > .sgs-icon-list__arrow`;
	for ( let k = 1; k <= 3; k++ ) {
		reads[ ITEM( k ) ] = item( { y: ( k - 1 ) * 49 } );
		reads[ LINK( k ) ] = item( { bottom: LINE, y: ( k - 1 ) * 49 } );
	}
	reads[ ARROW ] = { ...item( { bottom: LINE } ), rect: { ...item( {} ).rect, w: 32 } };
	const node = {};
	LINES.set( node, run( widths( reads ) ).line );
	const held = ( slot ) => lineHeld( { node, slot, property: 'border-bottom-width', stated: { 1440: '1px' } } );
	assert.deepEqual( held( LINK( 1 ) ), { attr: 'separators' } );
	assert.equal( held( ARROW ), null );
} );

// A row's slot is spelled from the item down where the reads are spelled from the list root down: the same element.
test( 'MUST FAIL: a border row on the item or its text, spelled without the list root, is the line the setting draws', () => {
	const reads = {};
	const TEXT = `${ ITEM( 1 ) } > .sgs-icon-list__text`;
	for ( let k = 1; k <= 3; k++ ) {
		reads[ ITEM( k ) ] = item( { y: ( k - 1 ) * 49 } );
		reads[ `${ ITEM( k ) } > .sgs-icon-list__text` ] = item( { top: LINE, y: ( k - 1 ) * 49 } );
	}
	const node = {};
	LINES.set( node, run( widths( reads ) ).line );
	const held = ( slot ) => lineHeld( { node, slot, property: 'border-top-width', stated: { 1440: '1px' } } );
	const short = ( slot ) => slot.slice( slot.indexOf( '.sgs-icon-list__item' ) );
	assert.deepEqual( held( short( TEXT ) ), { attr: 'separators' } );
	assert.deepEqual( held( short( ITEM( 1 ) ) ), { attr: 'separators' } );
	assert.equal( held( `${ short( TEXT ) } > .sgs-icon-list__badge` ), null, 'an element the line was not read on keeps its border' );
} );

test( 'negative control: uneven, mixed or unmapped lines write nothing', () => {
	const uneven = run( widths( list( [ { bottom: LINE }, { bottom: 'rgba(255, 0, 0, 0.5)' }, { bottom: LINE } ] ) ) );
	assert.equal( val( uneven ), undefined );
	assert.match( uneven.notes.join( ' ' ), /different widths, styles or colours/ );
	const patchy = run( widths( list( [ { bottom: LINE }, {}, { bottom: LINE } ] ) ) );
	assert.equal( val( patchy ), undefined );
	assert.match( patchy.notes.join( ' ' ), /a pattern no outer-lines choice draws/ );
	const columns = run( widths( list( [ { bottom: LINE }, { bottom: LINE }, { bottom: LINE }, {} ], 2 ) ) );
	assert.equal( val( columns ), undefined, 'under every item but the last is the lines between them only in a single column' );
	const dashed = run( widths( Object.fromEntries( [ 1, 2 ].map( ( k ) => [ ITEM( k ), { ...item( { bottom: LINE, y: ( k - 1 ) * 49 } ), styles: { ...styles( LINE ), 'border-bottom-style': 'dashed' } } ] ) ) ) );
	assert.equal( val( dashed ).row.style, 'dashed' );
	assert.equal( val( run( widths( list( Array( 3 ).fill( {} ) ) ) ) ), undefined, 'no line at any item writes nothing' );
} );

test( 'negative control: a border that draws nothing is no line, and a line on both sides of every item maps to no choice', () => {
	const dead = ( over ) => Object.fromEntries( [ 1, 2, 3 ].map( ( k ) => [ ITEM( k ), { ...item( { y: ( k - 1 ) * 49 } ), styles: { ...styles( LINE ), ...over } } ] ) );
	assert.equal( val( run( widths( dead( { 'border-bottom-style': 'none' } ) ) ) ), undefined, 'a border whose style is none draws nothing' );
	assert.equal( val( run( widths( dead( { 'border-bottom-color': 'rgba(0, 0, 0, 0)' } ) ) ) ), undefined, 'a transparent border draws nothing' );
	const both = run( widths( list( Array( 3 ).fill( { bottom: LINE, top: LINE } ) ) ) );
	assert.equal( val( both ), undefined );
	assert.match( both.notes.join( ' ' ), /a pattern no outer-lines choice draws/ );
} );

test( 'negative control: a width where the setting draws no line holds no border row', () => {
	const node = {};
	const some = list( Array( 3 ).fill( { bottom: LINE } ) );
	LINES.set( node, run( { 1440: some, 768: some, 375: list( Array( 3 ).fill( {} ) ) } ).line );
	assert.deepEqual( lineHeld( { node, slot: ITEM( 1 ), property: 'border-bottom-width', stated: { 1440: '1px' } } ), { attr: 'separators' } );
	assert.equal( lineHeld( { node, slot: ITEM( 1 ), property: 'border-bottom-width', stated: { 375: '1px' } } ), null );
} );

test( 'negative control: a block without the setting, one without the outer-lines choice, and a value already held write no duplicate', () => {
	assert.equal( val( run( widths( list( Array( 3 ).fill( { bottom: LINE } ) ) ), {}, withDb( { sgs: null } ) ) ), undefined );
	const noEdges = run( widths( list( Array( 3 ).fill( { bottom: LINE } ) ) ), {}, withDb( { sgs: { separators: { separators: { axes: [ 'row' ], edges: false } } } } ) );
	assert.equal( val( noEdges ), undefined );
	assert.equal( noEdges.unmapped[ 0 ].property, 'border-bottom' );
	const held = { row: { style: 'solid', width: { desktop: '1px' }, colour: '#FFFFFF14' }, edges: 'after-each' };
	assert.deepEqual( run( widths( list( Array( 3 ).fill( { bottom: LINE } ) ) ), { separators: held } ).writes, [] );
	assert.deepEqual( itemSlots( { [ ITEM( 1 ) ]: item(), [ ITEM( 2 ) ]: { missing: true }, '.other:nth-of-type(1)': item() }, 'sgs-icon-list__item' ), { 1: ITEM( 1 ) } );
} );

// Fill reads one row of each look, so the row that alone lacks a line (the last) is never read: the skeleton's inventory lists every row.
const el = ( key, parentKey, bottom, tag = 'a' ) => ( { key, parentKey, tag, resolved: { 375: { 'border-bottom-width': bottom ? '1px' : '0px', 'border-bottom-style': bottom ? 'dashed' : 'none', 'border-bottom-color': 'rgb(230, 212, 180)', 'border-top-width': '0px', 'border-top-style': 'none', 'border-top-color': 'rgb(0, 0, 0)' } } } );
const ROWS = ( bottoms ) => ( { elements: [ el( 'nav', null, false, 'nav' ), ...bottoms.map( ( b, i ) => el( `row${ i }`, 'nav', b ) ), el( 'x', 'row0', false, 'span' ) ] } );

test( 'MUST FAIL: the inventory lists the rows of the list the node\'s slots name, each with the lines it draws', () => {
	assert.deepEqual( rowEdges( { inventory: ROWS( [ true, true, false ] ), finders: [ 'row1' ] } ), [ { top: false, bottom: true }, { top: false, bottom: true }, { top: false, bottom: false } ] );
	assert.equal( rowEdges( { inventory: ROWS( [ true, true ] ), finders: [ 'row1' ] } ), null, 'two rows are no list' );
	assert.equal( rowEdges( { inventory: ROWS( [ true, true, true ] ), finders: [ 'gone' ] } ), null );
} );

test( 'MUST FAIL: rows read all draw a line under them and the inventory shows the last row draws none: between, not after-each', () => {
	const reads = widths( list( Array( 3 ).fill( { bottom: LINE } ) ) );
	const rows = rowEdges( { inventory: ROWS( [ true, true, true, true, false ] ), finders: [ 'row0' ] } );
	const r = itemLineDecisions( { db: withDb(), block: 'sgs/icon-list', attributes: {}, readsAt: reads, rows } );
	assert.deepEqual( val( r ), { row: { style: 'solid', width: { desktop: '1px' }, colour: '#FFFFFF14' } }, 'between writes no edges' );
	assert.equal( itemLineDecisions( { db: withDb(), block: 'sgs/icon-list', attributes: {}, readsAt: reads, rows: rowEdges( { inventory: ROWS( [ true, true, true, true, true ] ), finders: [ 'row0' ] } ) } ).writes[ 0 ].value.edges, 'after-each', 'a last row with a line leaves after-each' );
	assert.equal( run( reads ).writes[ 0 ].value.edges, 'after-each', 'no inventory: the rows read decide' );
} );

test( 'MUST FAIL: an item no draft element is paired to is stood for by the row link read inside it', () => {
	const reads = Object.fromEntries( [ 1, 2, 3 ].map( ( k ) => [ `${ ITEM( k ) } > .sgs-icon-list__item-link`, item( { bottom: LINE, y: k * 49 } ) ] ) );
	assert.deepEqual( Object.keys( itemSlots( reads, 'sgs-icon-list__item' ) ), [ '1', '2', '3' ] );
	assert.equal( val( run( widths( reads ) ) ).edges, 'after-each' );
	assert.deepEqual( itemSlots( { ...reads, [ ITEM( 1 ) ]: item( { bottom: LINE } ) }, 'sgs-icon-list__item' ), { 1: ITEM( 1 ) }, 'an item that is read stands for itself' );
} );

test( 'MUST FAIL: a line\'s width is the length the draft\'s code declares, not the whole pixel the browser rounds it down to', () => {
	const reads = list( Array( 3 ).fill( { bottom: LINE } ) );
	const declared = ( v ) => widths( Object.fromEntries( Object.entries( reads ).map( ( [ k, r ] ) => [ k, { ...r, declared: { 'border-bottom-width': v } } ] ) ) );
	const r = run( declared( '1.5px' ) );
	assert.deepEqual( val( r ).row.width, { desktop: '1.5px' } );
	assert.deepEqual( val( run( declared( 'thin' ) ) ).row.width, { desktop: '1px' }, 'a declared width that is no px length leaves the drawn one' );
	assert.deepEqual( val( run( declared( undefined ) ) ).row.width, { desktop: '1px' } );
	const node = {};
	LINES.set( node, run( declared( '1.75px' ) ).line );
	for ( const v of [ '1px', '1.75px' ] ) {
		assert.ok( lineHeld( { node, slot: ITEM( 1 ), property: 'border-bottom-width', stated: { 1440: v } } ), `a border row stating ${ v } is the line as written` );
	}
} );

// IN-017: the footer opening hours. The block's own files stand in for the DB (the supports row is block.json's `supports.sgs`, the
// record rows are the committed setting record), so a block that stops offering the outer-lines choice, or a record that stops
// placing the line on the hours row, fails here.
const REPO = new URL( '../../../plugins/sgs-blocks/', import.meta.url );
const readJson = async ( rel ) => JSON.parse( await ( await import( 'node:fs/promises' ) ).readFile( new URL( rel, REPO ), 'utf8' ) );
const hoursDb = async ( { edges } = {} ) => {
	const block = await readJson( 'src/blocks/business-info/block.json' );
	const record = await readJson( 'scripts/data/setting-records/business-info.json' );
	const sgs = JSON.parse( JSON.stringify( block.supports.sgs ) );
	if ( undefined !== edges ) {
		sgs.separators.separators.edges = edges;
	}
	const rows = record.entries.map( ( e ) => ( { setting: e.setting, part: e.part, props: JSON.stringify( e.props ), state: e.state ?? '', tiers: JSON.stringify( e.tiers ), kind: e.kind, unproved: e.unproved ?? null, accepted: null, selector: e.selector ?? '', setting_values: JSON.stringify( e.values ?? null ), symbolic: null } ) );
	return withDb( { rows, sgs } );
};
const HOURS_ROW = ( k ) => `.sgs-business-hours > .sgs-business-hours__row:nth-of-type(${ k })`;
const hoursReads = () => widths( Object.fromEntries( [ 1, 2, 3, 4 ].map( ( k ) => [ HOURS_ROW( k ), item( { bottom: LINE, y: ( k - 1 ) * 39, w: 360, h: 39 } ) ] ) ) );

test( 'MUST FAIL: the footer hours rows offer the outer-lines choice, so a line under every row (the last included) is after-each', async () => {
	assert.deepEqual( lineSetting( await hoursDb(), 'sgs/business-info' ), { attr: 'separators', edges: true, part: 'sgs-business-hours__row', gap: null, pad: { top: 'hoursRowPadding', bottom: 'hoursRowPadding' } } );
	const r = itemLineDecisions( { db: await hoursDb(), block: 'sgs/business-info', attributes: {}, readsAt: hoursReads() } );
	assert.equal( val( r )?.edges, 'after-each' );
	assert.deepEqual( val( r )?.row, { style: 'solid', width: { desktop: '1px' }, colour: '#FFFFFF14' } );
} );

test( 'MUST FAIL: without the outer-lines choice the hours rows cannot take a line under the last row', async () => {
	assert.equal( lineSetting( await hoursDb( { edges: false } ), 'sgs/business-info' )?.edges, false );
	const r = itemLineDecisions( { db: await hoursDb( { edges: false } ), block: 'sgs/business-info', attributes: {}, readsAt: hoursReads() } );
	assert.notEqual( val( r )?.edges, 'after-each' );
} );

// The rows of a drawer menu as Fill reads them: each row is stood for by the link (or, in an accordion, the head three elements
// down) that took the row's border from the element round it; a row's border adds its width to the row, a separator does not.
const MENU_RECORD = [ ...RECORD, row( 'gap', 'sgs-icon-list', [ 'gap' ] ) ];
const HEAD = `${ ITEM( 3 ) } > .acc-row > .acc > .acc-summary`;
const CARET = `${ HEAD } > .caret`;
const rootOf = ( gap ) => ( { styles: { 'row-gap': gap }, rect: { x: 0, y: 0, w: 335, h: 400 } } );
const menuReads = ( gap = 'normal' ) => widths( {
	'': rootOf( gap ),
	[ LINK( 1 ) ]: item( { bottom: LINE, w: 335, h: 72 } ),
	[ LINK( 2 ) ]: item( { bottom: LINE, y: 73, w: 335, h: 72 } ),
	[ HEAD ]: item( { bottom: LINE, y: 146, w: 335, h: 72 } ),
	[ CARET ]: item( { bottom: LINE, x: 290, y: 160, w: 40, h: 40 } ),
} );
const menu = ( reads, lifted = new Set( [ LINK( 1 ), LINK( 2 ), HEAD ] ), sgsRows = MENU_RECORD ) => itemLineDecisions( { db: withDb( { rows: sgsRows } ), block: 'sgs/icon-list', attributes: {}, readsAt: reads, lifted } );

test( 'MUST FAIL: an accordion row is stood for by its head, not by the circle inside it', () => {
	assert.equal( itemSlots( menuReads()[ 375 ], 'sgs-icon-list__item' )[ 3 ], HEAD );
	assert.equal( itemSlots( { [ CARET ]: menuReads()[ 375 ][ CARET ], [ HEAD ]: menuReads()[ 375 ][ HEAD ] }, 'sgs-icon-list__item' )[ 3 ], HEAD, 'whatever order they are read in' );
} );

test( 'MUST FAIL: rows that touch and each carry a border draw `end`, the gap the line\'s width, and every row\'s own border is held', () => {
	const r = menu( menuReads() );
	assert.equal( val( r ).edges, 'end' );
	assert.deepEqual( r.line.space, { 1440: 1, 768: 1, 375: 1 } );
	assert.deepEqual( linePitch( { line: r.line } ), { attr: 'gap', value: { desktop: '1px', tablet: '1px', mobile: '1px' }, widths: { 1440: 1, 768: 1, 375: 1 } } );
	const node = {};
	LINES.set( node, r.line );
	assert.deepEqual( lineHeld( { node, slot: HEAD, property: 'border-bottom-width', stated: { 375: '1px' } } ), { attr: 'separators' } );
} );

test( 'rows the draft already spaces keep after-each, their gap the draft\'s plus the line', () => {
	const r = menu( menuReads( '12px' ) );
	assert.equal( val( r ).edges, 'after-each' );
	assert.equal( linePitch( { line: r.line } ).value.mobile, '13px' );
	assert.equal( linePitch( { line: r.line, attributes: { gap: { mobile: '20px 4px' } }, written: true } ).value.mobile, '21px 4px', 'a gap another writer set from the draft is the base' );
	assert.equal( linePitch( { line: r.line, attributes: { gap: { mobile: '8px' } } } ).value.mobile, '13px', 'a gap nothing wrote from the draft (a default) is not the base' );
} );

test( 'a border inside a row held at a height adds nothing, and neither does a block with no setting for the space between items', () => {
	const sized = menuReads();
	Object.values( sized[ 375 ] ).forEach( ( s ) => s.styles && s.styles[ 'border-bottom-width' ] && ( s.styles[ 'min-height' ] = `${ s.rect.h }px` ) );
	const held = menu( sized, new Set() );
	assert.equal( val( held ).edges, 'after-each' );
	assert.equal( held.line.gap, undefined );
	assert.equal( linePitch( { line: held.line } ), null );
	const none = menu( menuReads(), undefined, RECORD );
	assert.equal( val( none ).edges, 'after-each' );
	assert.equal( linePitch( { line: none.line } ), null );
} );

test( 'MUST FAIL: the border read from the element round one row stands for the rows the inventory shows drawing it too', () => {
	const one = widths( { '': rootOf( 'normal' ), [ LINK( 1 ) ]: item( { bottom: LINE, w: 335, h: 72 } ), [ LINK( 2 ) ]: item( { y: 73, w: 335, h: 72 } ), [ HEAD ]: item( { y: 146, w: 335, h: 72 } ) } );
	const every = Array( 6 ).fill( { top: false, bottom: true } );
	const run1 = ( lifted, rows ) => itemLineDecisions( { db: withDb( { rows: MENU_RECORD } ), block: 'sgs/icon-list', attributes: {}, readsAt: one, rows, lifted } );
	assert.equal( val( run1( new Set( [ LINK( 1 ) ] ), every ) )?.edges, 'end' );
	assert.equal( val( run1( new Set( [ LINK( 1 ) ] ), [ ...every.slice( 1 ), { top: false, bottom: false } ] ) )?.edges, undefined, 'the last row bare: between' );
	assert.equal( val( run1( new Set(), every ) ), undefined, 'a border read on the row\'s own element says nothing of the others' );
} );

test( 'MUST FAIL: a row read only through the circle inside it is stood for by nothing', () => {
	const reads = { [ LINK( 1 ) ]: item( { bottom: LINE, w: 290 } ), [ LINK( 2 ) ]: item( { bottom: LINE, w: 290 } ), [ CARET ]: item( { bottom: LINE, w: 32 } ) };
	assert.deepEqual( Object.keys( itemSlots( reads, 'sgs-icon-list__item' ) ), [ '1', '2' ] );
} );

test( 'MUST FAIL: rows standing in two columns keep their column gap beside the row gap that takes the line', () => {
	const two = widths( { '': { styles: { 'row-gap': 'normal', 'column-gap': '24px' } }, [ LINK( 1 ) ]: item( { top: LINE } ), [ LINK( 2 ) ]: item( { top: LINE, x: 155 } ) } );
	const r = menu( two, new Set() );
	assert.equal( linePitch( { line: r.line } ).value.mobile, '1px 24px' );
	assert.equal( linePitch( { line: r.line, attributes: { gap: { mobile: '0px' } }, written: true } ).value.mobile, '1px 0px' );
} );

// A row with loose text is one draft element read as two parts (the item and its text): its line is one line.
test( 'MUST FAIL: a part that reads the item\'s own draft element is held, and a part that reads another is not', () => {
	const node = {};
	LINES.set( node, { ...run( widths( list( Array( 3 ).fill( { bottom: LINE } ) ) ) ).line, drafts: [ 'Root/9#0' ] } );
	const held = ( draft ) => lineHeld( { node, slot: '.sgs-icon-list__item > .sgs-icon-list__text', draft, property: 'border-bottom-width', stated: { 1440: '1px' } } );
	assert.deepEqual( held( 'Root/9#0' ), { attr: 'separators' } );
	assert.equal( held( 'Root/10#0' ), null, 'another element keeps its own line' );
	assert.equal( held( undefined ), null );
} );

const padded = ( edges ) => ( { pad: 'hoursRowPadding', side: 'bottom', edges, slots: [ '.r:nth-of-type(1)' ], space: { 1440: 1, 768: 1, 375: 1 }, draftPad: { 1440: 7, 768: 7, 375: 7 } } );

test( 'MUST FAIL: a list with no gap setting keeps the line width in the item padding', () => {
	const pitch = linePitch( { line: padded( 'after-each' ), attributes: { hoursRowPadding: { desktop: { top: '7px', bottom: '7px' } } }, written: true } );
	assert.equal( pitch.attr, 'hoursRowPadding' );
	assert.deepEqual( pitch.value.desktop, { top: '7px', bottom: '8px' } );
	assert.deepEqual( pitch.value.mobile, { bottom: '8px' } );
	assert.equal( pitch.prop, 'padding-bottom' );
} );

test( 'MUST FAIL: a root that reads the first row element does not draw that row line a second time', () => {
	const node = {};
	LINES.set( node, { attr: 'separators', side: 'bottom', slots: [ '.r:nth-of-type(1)' ], drafts: [ 'Root/1#0' ], widths: { desktop: { w: 1, drawn: 1, style: 'solid', hex: '#FFFFFF' } } } );
	const stated = { 1440: '1px' };
	assert.deepEqual( lineHeld( { node, slot: '', draft: 'Root/1#0', property: 'border-bottom-width', stated } ), { attr: 'separators' } );
	assert.equal( lineHeld( { node, slot: '', draft: 'Root/9#0', property: 'border-bottom-width', stated } ), null, 'a root with its own element keeps its border' );
	assert.equal( lineHeld( { node, slot: '', draft: 'Root/1#0', property: 'border-top-width', stated } ), null, 'the other side is the root\'s' );
} );

test( 'MUST FAIL: the line outside the last row takes its width in the list\'s own padding, over the draft\'s; `between` has none', () => {
	const padded = [ ...MENU_RECORD, row( 'padding', 'ROOT', [ 'padding' ] ) ];
	const reads = menuReads();
	Object.values( reads ).forEach( ( r ) => ( r[ '' ].styles[ 'padding-bottom' ] = '6px' ) );
	const r = menu( reads, undefined, padded );
	assert.deepEqual( endRoom( { line: r.line } ), { attr: 'padding', value: { desktop: { bottom: '7px' }, tablet: { bottom: '7px' }, mobile: { bottom: '7px' } }, widths: { 1440: 1, 768: 1, 375: 1 }, prop: 'padding-bottom' } );
	assert.equal( endRoom( { line: r.line, attributes: { padding: { desktop: { bottom: '10px', top: '2px' } } }, written: true } ).value.desktop.bottom, '11px', 'a padding another writer set from the draft is the base' );
	const bare = widths( list( [ { bottom: LINE }, { bottom: LINE }, { bottom: LINE }, {} ] ) );
	assert.equal( endRoom( { line: run( bare, {}, withDb( { rows: padded } ) ).line } ), null );
} );
