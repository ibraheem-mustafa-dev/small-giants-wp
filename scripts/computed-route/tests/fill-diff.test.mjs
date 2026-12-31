// The comparison of two Fills (lib/fill-diff.mjs) and the check before a clone that prints it (tools/value-check.mjs): what one Fill's record holds,
// what counts as a change, and which changes a declared intent covers. Then the known slips: real records of two versions of the code, kept small
// (fixtures/fill-diff/), whose harmful value the comparison must name. Fixtures only: no browser, no site, no Fill.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fillValues, compareFills, placeOf, readIntent, intentOf, checkFaults, unmetClaims, directionOf, readerFaults, plantedFault, recordFault, floorFault, tokensOf, changeLine, shownChange, formatResult, cssChanges } from '../lib/fill-diff.mjs';
import { judge, verdictOf, touchedOf, resultOf } from '../lib/value-judge.mjs';
import { savedCount } from '../lib/value-count.mjs';
import { keptCode, parseArgs } from '../tools/value-check.mjs';

const FIXTURES = path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'fixtures', 'fill-diff' );
const block = ( name, ref, attributes = {}, innerBlocks = [] ) => ( { name, attributes: { ...attributes, className: `cr-ref-home-${ ref }` }, innerBlocks } );
const origin = ( ...refs ) => Object.fromEntries( refs.map( ( r ) => [ `cr-ref-home-${ r }`, { tpl: `Root/${ r }#0` } ] ) );
const write = ( ref, attr, after, extra = {} ) => ( { node: `cr-ref-home-${ ref }`, attr, after, how: 'draft style', ...extra } );
const page = ( blocks, { writes = [], refs = [ 1, 2, 3, 4 ], ...report } = {} ) => fillValues( { tree: blocks, report: { writes, ...report }, origin: origin( ...refs ) } );
const base = () => page( [ block( 'sgs/container', 1, { padding: { mobile: { top: '4px' } } }, [ block( 'sgs/text', 2, { fontSize: '15px' } ) ] ) ], { writes: [ write( 2, 'fontSize', '15px', { prop: 'font-size', slot: 'text', widths: [ 1440, 375 ] } ), write( 1, 'padding', { mobile: { top: '4px' } } ) ] } );

test( 'the same record twice is no change', () => {
	assert.deepEqual( compareFills( base(), base() ), { changes: [], reasons: 0 } );
} );

test( 'MUST FAIL: one setting that differs is named with its block, both values, where it applies and the reason of the write', () => {
	const after = page( [ block( 'sgs/container', 1, { padding: { mobile: { top: '4px' } } }, [ block( 'sgs/text', 2, { fontSize: '20px' } ) ] ) ], { writes: [ write( 2, 'fontSize', '20px', { prop: 'font-size', slot: 'text', widths: [ 1440, 375 ] } ), write( 1, 'padding', { mobile: { top: '4px' } } ) ] } );
	const { changes } = compareFills( base(), after );
	assert.equal( changes.length, 1 );
	const [ c ] = changes;
	assert.deepEqual( [ c.kind, c.node, c.block, c.setting, c.before, c.after, c.widths ], [ 'value', 'Root/2#0', 'sgs/text', 'fontSize', '"15px"', '"20px"', [ 1440, 375 ] ] );
	assert.match( c.reason, /draft font-size; on text/ );
	assert.match( changeLine( 'a/home', c ), /a\/home \| sgs\/text Root\/2#0 \| fontSize \(read at 1440, 375px\) \| "15px" -> "20px"/ );
} );

test( 'MUST FAIL: a value no longer written, and one newly written, are both changes', () => {
	const gone = page( [ block( 'sgs/container', 1, { padding: { mobile: { top: '4px' } } }, [ block( 'sgs/text', 2, { gap: '3px' } ) ] ) ] );
	const by = Object.fromEntries( compareFills( base(), gone ).changes.map( ( c ) => [ c.path, c ] ) );
	assert.equal( by.fontSize.after, null );
	assert.equal( by.fontSize.reason, 'no longer written' );
	assert.equal( by.gap.before, null );
} );

test( 'a block that joins the page is one change, and the blocks after it are none', () => {
	const inner = [ block( 'sgs/icon', 3 ), block( 'sgs/text', 9, { fontSize: '15px' } ) ];
	const after = fillValues( { tree: [ block( 'sgs/container', 1, { padding: { mobile: { top: '4px' } } }, inner ) ], report: { writes: [ write( 9, 'fontSize', '15px', { prop: 'font-size', slot: 'text', widths: [ 1440, 375 ] } ), write( 1, 'padding', { mobile: { top: '4px' } } ) ] }, origin: { ...origin( 1, 3 ), 'cr-ref-home-9': { tpl: 'Root/2#0' } } } );
	const { changes } = compareFills( base(), after );
	assert.deepEqual( changes.map( ( c ) => [ c.kind, c.node, c.before, c.after ] ), [ [ 'block', 'Root/3#0', null, 'sgs/icon' ] ] );
} );

test( 'a block that changed kind, and one that moved to another parent, are changes', () => {
	const kind = page( [ block( 'sgs/container', 1, {}, [ block( 'sgs/heading', 2 ) ] ) ] );
	assert.ok( compareFills( base(), kind ).changes.some( ( c ) => 'block' === c.kind && 'sgs/text' === c.before && 'sgs/heading' === c.after ) );
	const moved = page( [ block( 'sgs/container', 1 ), block( 'sgs/text', 2 ) ] );
	assert.ok( compareFills( base(), moved ).changes.some( ( c ) => 'block' === c.kind && 'sgs/text in page' === c.after ) );
} );

test( 'problem lines are compared by what they say of which draft element; a stopped Fill is one', () => {
	const u = { node: 'cr-ref-home-2', block: 'sgs/text', property: 'filter', value: 'blur(2px)', reason: 'no setting' };
	const one = page( [ block( 'sgs/text', 2 ) ], { unmapped: [ u ] } );
	const two = page( [ block( 'sgs/text', 2 ) ], { unmapped: [ u, u ] } );
	assert.deepEqual( compareFills( one, two ).changes.map( ( c ) => [ c.kind, c.of, c.node, c.before, c.after ] ), [ [ 'problem', 'unmapped', 'Root/2#0', 1, 2 ] ] );
	const stopped = fillValues( { tree: [], stopped: 'a value breaks the plan' } );
	assert.equal( compareFills( fillValues( { tree: [] } ), stopped ).changes[ 0 ].of, 'stopped' );
} );

test( 'MUST FAIL: where a running animation stood when it was read, and how long an unwritten entrance took, are no change; a still part\'s place and a lost reading are', () => {
	const at = ( x, moving, value ) => {
		const read = value ?? JSON.stringify( { 375: `matrix(1, 0, 0, 1, ${ x }, 0)`, 1440: `matrix(1, 0, 0, 1, ${ x - 5.25 }, 0)` } );
		const reason = value ? 'no-setting: draft none' : `no-setting: draft matrix(1, 0, 0, 1, ${ x }, 0) at 375, matrix(1, 0, 0, 1, ${ x - 5.25 }, 0) at 1440`;
		return fillValues( { tree: [ block( 'sgs/text', 2 ) ], origin: origin( 2 ), moving, report: { unmapped: [ { node: 'cr-ref-home-2', block: 'sgs/text', property: 'transform', value: read, reason } ], notes: [ `sgs/text (.x): the render shows a load entrance (${ Math.round( Math.abs( x ) ) }ms) that no code record explains, so nothing is written` ] } } );
	};
	const running = [ [ '2', '', 'transform' ] ];
	assert.deepEqual( compareFills( at( -353.4, running ), at( -354.2, running ) ).changes, [] );
	assert.equal( compareFills( at( -353.4, [] ), at( -354.2, [] ) ).changes.length, 2, 'a part no animation moves' );
	assert.equal( compareFills( at( -353.4, [ [ '2', '.x', 'transform' ], [ '3', '', 'transform' ] ] ), at( -354.2, [ [ '2', '', 'opacity' ] ] ) ).changes.length, 2, 'another part, element or property' );
	assert.equal( compareFills( at( -353.4, running ), at( -354.2, running, 'none' ) ).changes.length, 2, 'the animation no longer read' );
	assert.match( at( -353.4, running ).problems[ 0 ][ 3 ], /375.*matrix\(#, #, #, #, #, #\).*at 1440/ );
} );

test( 'a value that stays while the write behind it changes is counted, never listed', () => {
	const after = page( [ block( 'sgs/container', 1, { padding: { mobile: { top: '4px' } } }, [ block( 'sgs/text', 2, { fontSize: '15px' } ) ] ) ], { writes: [ write( 2, 'fontSize', '15px', { how: 'another rule' } ), write( 1, 'padding', { mobile: { top: '4px' } } ) ] } );
	assert.deepEqual( compareFills( base(), after ), { changes: [], reasons: 1 } );
} );

test( 'the width tier and the state are read out of a path', () => {
	assert.deepEqual( placeOf( 'padding.mobile.top' ), { setting: 'padding.top', tier: 'mobile', state: null, widths: [] } );
	assert.equal( placeOf( 'textColourHover' ).state, 'hover' );
	assert.equal( placeOf( 'columnsMobile' ).tier, 'mobile' );
} );

const reading = ( attribute, property, width, renderedDraft, slot = 'text' ) => ( { node: 'cr-ref-home-2', attribute, property, state: 'default', slot, width, renderedDraft } );
const sized = ( fontSize, extra = {} ) => page( [ block( 'sgs/container', 1, {}, [ block( 'sgs/text', 2, { fontSize, ...extra } ) ] ) ], { confirm: [ reading( 'fontSize', 'font-size', 1440, '15px' ), reading( 'lineHeight', 'line-height', 1440, '30px' ), reading( 'textColour', 'color', 1440, 'rgb(20, 20, 20)' ), reading( 'columns', 'grid-template-columns', 1440, '200px 200px 200px' ) ] } );
const way = ( before, after ) => compareFills( before, after ).changes.map( ( c ) => c.towards ?? null );

test( 'MUST FAIL: a value is told as further from, or nearer to, what the draft renders', () => {
	assert.deepEqual( way( sized( '15px' ), sized( '20px' ) ), [ 'further' ] );
	assert.deepEqual( way( sized( '20px' ), sized( '16px' ) ), [ 'nearer' ] );
	assert.deepEqual( way( sized( '15px', { lineHeight: 2 } ), sized( '15px', { lineHeight: 3 } ) ), [ 'further' ], 'a unitless line height counts by its font size' );
	assert.deepEqual( way( sized( '15px', { textColour: '#141414' } ), sized( '15px', { textColour: '#ffffff' } ) ), [ 'further' ] );
	assert.deepEqual( way( sized( '15px', { columns: 2 } ), sized( '15px', { columns: 3 } ) ), [ 'nearer' ], 'a column count is held beside the draft\'s tracks' );
	assert.deepEqual( way( sized( '15px', { gap: '4px' } ), sized( '15px', { gap: '9px' } ) ), [ null ], 'no reading: nothing is claimed' );
} );

test( 'a size written as an expression is measured at the width it is read at, and one nothing can measure is no step away', () => {
	const drafts = { 'n\tdateFontSize': [ [ 'font-size', 'default', '', 1440, '144px' ] ] };
	const c = ( before, after ) => directionOf( { node: 'n', path: 'dateFontSize.desktop', tier: 'desktop', before: JSON.stringify( before ), after: JSON.stringify( after ) }, { drafts } )?.to;
	assert.equal( c( 144, 'clamp(96px, 10vw, 160px)' ), undefined, 'the same size at 1440' );
	assert.equal( c( 144, 'clamp(96px, 5vw, 160px)' ), 'further', '96px at 1440' );
	assert.equal( c( 100, 'clamp(96px, 10vw, 160px)' ), 'nearer' );
	assert.equal( c( 144, '84%' ), undefined, 'a share of an unknown width' );
	assert.equal( c( 144, 'var(--wp--preset--font-size--large)' ), undefined );
	assert.equal( c( 144, 'inherit' ), 'further', 'a word that is not the draft\'s' );
} );

test( 'a token stands for the colour or size the theme gives it, and a side of a value is read at that side', () => {
	assert.deepEqual( tokensOf( { settings: { color: { palette: [ { slug: 'ink', color: '#141414' } ] }, sizes: [ { slug: 'm', size: 16 } ] } } ), { ink: '#141414', m: '16' } );
	const drafts = { 'n\tpadding': [ [ 'padding-top', 'default', '', 375, '4px' ], [ 'padding-left', 'default', '', 375, '20px' ] ], 'n\ttextColour': [ [ 'color', 'default', '', 375, '#141414' ] ] };
	const c = ( path, tier, before, after ) => directionOf( { node: 'n', path, tier, before: JSON.stringify( before ), after: JSON.stringify( after ) }, { drafts, tokens: { ink: '#141414', sky: '#00aaff' } } )?.to;
	assert.equal( c( 'padding.mobile.top', 'mobile', '20px', '4px' ), 'nearer' );
	assert.equal( c( 'padding.mobile.left', 'mobile', '20px', '4px' ), 'further' );
	assert.equal( c( 'textColour', null, 'ink', 'sky' ), 'further' );
	assert.equal( c( 'padding.tablet.top', 'tablet', '20px', '4px' ), undefined, 'no reading at that width' );
} );

test( 'Fill\'s own agreed differences and the tree\'s notes for the site build are values of the page', () => {
	const run = { tree: [ block( 'sgs/text', 2, {} ) ], origin: origin( 2 ) };
	const with_ = fillValues( { ...run, tree: [ { ...run.tree[ 0 ], marks: { flow: 'x' } } ], agreed: [ { node: 'cr-ref-home-2', property: 'margin-bottom', state: '*', expected: { value: '-1px' }, reason: 'inline words' } ] } );
	assert.deepEqual( compareFills( fillValues( run ), with_ ).changes.map( ( c ) => [ c.path, c.node ] ), [ [ '(for the site build) marks', 'Root/2#0' ], [ 'agreed margin-bottom', 'Root/2#0' ] ] );
} );

test( 'blocks that swap places in one parent are one change', () => {
	const two = ( a, b ) => page( [ block( 'sgs/container', 1, {}, [ block( 'sgs/text', a ), block( 'sgs/text', b ) ] ) ] );
	const { changes } = compareFills( two( 2, 3 ), two( 3, 2 ) );
	assert.deepEqual( changes.map( ( c ) => [ c.kind, c.node, c.after ] ), [ [ 'block', 'Root/1#0', 'holds in order Root/3#0, Root/2#0' ] ] );
} );

const change = ( extra = {} ) => ( { kind: 'value', node: 'Root/2#0', block: 'sgs/text', path: 'padding.mobile.top', setting: 'padding.top', before: '"4px"', after: '"8px"', ...extra } );
const claim = ( extra = {} ) => ( { why: 'x', fault: 'F1', surfaces: [ 'a/home' ], settings: [ 'padding' ], values: [ '8px' ], ...extra } );
test( 'an intent covers only what every one of its keys names', () => {
	const [ e ] = readIntent( { changes: [ claim( { blocks: [ 'sgs/text' ] } ) ] } );
	assert.equal( intentOf( [ e ], 'a/home', change() ), e );
	assert.equal( intentOf( [ e ], 'b/home', change() ), null );
	assert.equal( intentOf( [ e ], 'a/home', change( { block: 'sgs/heading' } ) ), null );
	assert.equal( intentOf( [ e ], 'a/home', change( { path: 'paddingInline', setting: 'paddingInline' } ) ), null, 'a longer name is another setting' );
	assert.equal( intentOf( [ e ], 'a/home', change( { after: '"9px"' } ) ), null );
	assert.equal( intentOf( [ e ], 'a/home', { kind: 'block', node: 'Root/2#0', block: 'sgs/text', before: null, after: 'sgs/text' } ), null, 'a block joining is only covered by an intent of that kind' );
	assert.equal( intentOf( [ e ], 'a/home', { kind: 'problem', of: 'unmapped', node: '', block: '', line: 'padding 8px: no setting', before: 0, after: 1 } ), null, 'nor is a new problem line' );
} );

test( 'MUST FAIL: an intent that would explain a slip on the same pages is refused', () => {
	const refused = ( e, words ) => assert.throws( () => readIntent( { changes: [ e ] } ), words );
	refused( { why: 'x', fault: 'F1', settings: [ 'padding' ], values: [ '8px' ] }, /names no surfaces/ );
	refused( claim( { surfaces: [ 'a/*' ] } ), /"a\/\*" is no surface/ );
	refused( claim( { settings: undefined } ), /names no settings/ );
	refused( claim( { values: undefined } ), /neither the nodes nor the values/ );
	refused( claim( { fault: undefined } ), /no "fault"/ );
	refused( claim( { why: ' ' } ), /no "why"/ );
	refused( claim( { block: [ 'sgs/text' ] } ), /unknown key block/ );
	refused( claim( { kinds: [ 'everything' ] } ), /no kind of change/ );
	refused( claim( { nodes: [] } ), /at least one entry/ );
	for ( const s of [ 'sgsCustomCss', 'sgsCustomCss.gap' ] ) {
		refused( claim( { settings: [ s ] } ), /covers more than one rule/ );
	}
	refused( claim( { values: [ 'null' ] } ), /would explain every setting that goes/ );
	refused( claim( { values: [ null ] } ), /would explain every setting that goes/ );
	refused( claim( { kinds: [ 'problem' ], lines: [ ' ' ] } ), /blank line/ );
	assert.equal( readIntent( { changes: [ claim( { nodes: [ 'n' ], values: [ 'null' ] } ) ] } ).length, 1 );
	assert.throws( () => readIntent( {} ), /an intent file is/ );
} );

test( 'MUST FAIL: a problem line is covered whole, or by its start in 30 characters or more, never by a word in it', () => {
	const line = 'width "240px": no setting of this block holds a width';
	const on = ( l ) => null !== intentOf( readIntent( { changes: [ { why: 'x', fault: 'F1', surfaces: [ 'a/home' ], kinds: [ 'problem' ], lines: [ l ] } ] } ), 'a/home', { kind: 'problem', of: 'unmapped', node: 'n', block: 'sgs/text', line, before: 0, after: 1 } );
	assert.deepEqual( [ line, line.slice( 0, 34 ), line.slice( 0, 12 ), 'no setting', line.slice( 5 ) ].map( on ), [ true, true, false, false, false ] );
} );

const styled = ( sgsCustomCss ) => page( [ block( 'sgs/text', 2, { sgsCustomCss } ) ] );
test( 'MUST FAIL: Custom CSS is compared one declaration at a time, so an intended one hides no other', () => {
	const [ was, is ] = [ '& { width: 100%; gap: 4px; }', '@media (min-width: 900px) { & { width: 50%; } } & { width: 100%; gap: 8px; }' ];
	const { changes } = compareFills( styled( was ), styled( is ) );
	assert.deepEqual( changes.map( ( c ) => [ c.setting, c.path, c.before, c.after ] ), [ [ 'sgsCustomCss.gap', 'sgsCustomCss.gap [&]', '"4px"', '"8px"' ], [ 'sgsCustomCss.width', 'sgsCustomCss.width [@media (min-width: 900px) &]', null, '"50%"' ] ] );
	const intents = readIntent( { changes: [ claim( { settings: [ 'sgsCustomCss.gap [&]' ], values: [ '8px' ], nodes: [ 'Root/2#0' ] } ) ] } );
	const j = both( ok( styled( was ) ), ok( styled( is ) ), intents );
	assert.deepEqual( j.surfaces[ 'a/home' ].changes.map( ( c ) => c.intent ), [ 'x', null ] );
	assert.equal( j.ok, false );
} );

test( 'Custom CSS: a quoted or bracketed mark ends nothing, a new order is a change, and a text that goes takes each declaration', () => {
	const css = ( v ) => JSON.stringify( v );
	const icon = "&::after { content: '; }'; background: url(data:image/svg;x); }";
	assert.deepEqual( cssChanges( css( icon ), css( icon.replace( ';x', ';y' ) ) ).map( ( c ) => [ c.path, c.after ] ), [ [ 'sgsCustomCss.background [&::after]', '"url(data:image/svg;y)"' ] ] );
	assert.deepEqual( cssChanges( css( '& { color: red; color: blue; }' ), css( '& { color: red; color: green; }' ) ).map( ( c ) => [ c.setting, c.path, c.after ] ), [ [ 'sgsCustomCss.color', 'sgsCustomCss.color (2) [&]', '"green"' ] ] );
	assert.deepEqual( cssChanges( css( '& { gap: 1px; } &.a { gap: 2px; }' ), css( '&.a { gap: 2px; } & { gap: 1px; }' ) ).map( ( c ) => c.setting ), [ 'sgsCustomCss.(order)' ] );
	assert.deepEqual( cssChanges( css( '& { gap: 1px; } &.a { gap: 2px; }' ), css( '&.a { gap: 2px; } & { gap: 1px; width: 3px; }' ) ).map( ( c ) => c.setting ), [ 'sgsCustomCss.width', 'sgsCustomCss.(order)' ] );
	assert.deepEqual( cssChanges( css( '& { gap: 1px; width: 2px; }' ), null ).map( ( c ) => c.after ), [ null, null ] );
	assert.equal( recordFault( styled( '& { gap: 1px; }' ) ), null );
} );

test( 'an intent\'s fault is one a cause record holds, named by record where two hold the id', () => {
	const records = { one: [ 'F1', 'F2' ], two: [ 'F1' ] };
	checkFaults( [ claim( { fault: 'F2' } ), claim( { fault: 'two#F1' } ), claim( { fault: 'other: speed' } ) ], records );
	assert.throws( () => checkFaults( [ claim() ], records ), /in 2 cause records \(one, two\): write <record>#F1/ );
	assert.throws( () => checkFaults( [ claim( { fault: 'F9' } ) ], records ), /in no cause record/ );
} );

const ok = ( values, counted = Object.keys( values.values ).filter( ( k ) => ! /^site: |\tagreed /.test( k ) ).length ) => ( { ok: true, values, counted } );
const both = ( before, after, intents = [], more = {} ) => judge( { before: { 'a/home': before }, after: { 'a/home': after }, intents, ...more } );
test( 'MUST FAIL: a removal is printed in full however many kinds of changed values are listed before it', () => {
	const change = ( path, before, after, node ) => ( { key: 'a/home', c: { kind: 'value', node, block: 'sgs/heading', path, before, after, reason: 'r', wasReason: 'the draft width' } } );
	const many = Array.from( { length: 30 }, ( _, i ) => [ 0, 1, 2 ].map( ( n ) => change( `gap${ i }`, '1px', '2px', `n${ n }` ).c ) ).flat();
	const lost = [ 'n0', 'n1' ].map( ( n ) => change( 'columnWidth', '320px', null, n ).c );
	const said = formatResult( { surfaces: { 'a/home': { changes: [ ...many, ...lost ] } }, filled: 1 } );
	assert.match( said, /UNEXPLAINED AND REMOVED \(written before, nothing now\): 2 value[\s\S]*columnWidth[\s\S]*was the draft width[\s\S]*UNEXPLAINED: 90 value[\s\S]*and 18 more kind/ );
	const lots = Array.from( { length: 30 }, ( _, i ) => change( `width${ i }`, '1px', null, 'n0' ).c );
	assert.doesNotMatch( formatResult( { surfaces: { 'a/home': { changes: lots } }, filled: 1 } ), /more kind|UNEXPLAINED:|Every change is inside/ );
} );

test( 'MUST FAIL: a value that goes away from the draft is unexplained whatever the intent says', () => {
	const intents = readIntent( { changes: [ claim( { settings: [ 'fontSize' ], values: [ '20px' ] } ) ] } );
	const j = both( ok( sized( '15px' ) ), ok( sized( '20px' ) ), intents );
	assert.deepEqual( [ j.ok, j.loose, j.claims[ 0 ].unmet ], [ false, 1, [] ] );
	assert.match( formatResult( { ...j, filled: 1 } ), /UNEXPLAINED: 1 value[\s\S]*AWAY FROM THE DRAFT/ );
	assert.equal( both( ok( sized( '25px' ) ), ok( sized( '20px' ) ), intents ).ok, true, 'the same value, reached from further off, is the intended one' );
} );

test( 'MUST FAIL: an intent that names the setting and not the value it came to explains only the draft\'s own', () => {
	const by = ( more ) => readIntent( { changes: [ claim( { settings: [ 'fontSize' ], values: undefined, nodes: [ 'Root/2#0' ], ...more } ) ] } );
	const to = ( v, more ) => both( ok( sized( '30px' ) ), ok( sized( v ) ), by( more ) );
	assert.equal( to( '15px' ).ok, true, 'the draft renders 15px' );
	const other = to( '20px' );
	assert.deepEqual( [ other.ok, other.loose, other.claims[ 0 ].unmet ], [ false, 1, [] ] );
	assert.match( formatResult( { ...other, filled: 1 } ), /names this setting and not this value/ );
	assert.equal( to( '20px', { values: [ '20px' ] } ).ok, true, 'a value it says' );
	assert.equal( to( '20px', { values: [ '21px' ] } ).ok, false );
	assert.equal( to( '15px', { nodes: undefined, values: [ '17px' ] } ).loose, 1, 'an entry with no node covers its own values alone' );
	const [ held, gone ] = [ 1, 2 ].map( () => sized( '20px', { textColour: 'ink' } ) );
	delete gone.values[ 'Root/2#0\tfontSize' ];
	assert.deepEqual( [ by(), by( { values: [ 'null' ] } ) ].map( ( i ) => both( ok( held ), ok( gone ), i ).ok ), [ false, true ], 'a value that goes is named "null"' );
} );

test( 'MUST FAIL: a surface Filled without one of its draft readings is named, on either side', () => {
	const part = { ...ok( base() ), unread: [ 'part-look refused home: web fonts did not load after 3 tries' ] };
	assert.deepEqual( [ both( part, part ), both( ok( base() ), part ), both( ok( base() ), ok( base() ) ) ].map( ( j ) => j.unread ), [ [ 'a/home' ], [ 'a/home' ], [] ] );
	assert.equal( verdictOf( both( part, part ), [] ), 'not judged' );
} );

test( 'MUST FAIL: an intent that names something the change does not alter', () => {
	const intents = readIntent( { changes: [ claim( { settings: [ 'fontSize' ], values: [ '16px', '17px' ] } ) ] } );
	const j = both( ok( sized( '20px' ) ), ok( sized( '16px' ) ), intents );
	assert.deepEqual( [ j.loose, j.ok, j.claims[ 0 ].unmet ], [ 0, false, [ 'value 17px' ] ] );
	assert.equal( both( ok( base() ), ok( base() ), intents ).ok, false, 'nor does a change that alters nothing pass' );
	assert.deepEqual( unmetClaims( intents, [] )[ 0 ].unmet.length, 4 );
} );

test( 'MUST FAIL: a surface one side could not Fill is never a clean result', () => {
	const j = both( ok( base() ), { ok: false, error: 'browser closed' } );
	assert.equal( j.ok, false );
	assert.deepEqual( j.failed, [ { key: 'a/home', side: 'after', error: 'browser closed' } ] );
	assert.match( formatResult( { ...j, filled: 0 } ), /NOT COMPARED.*1\n {2}a\/home \(after\): browser closed/ );
	assert.doesNotMatch( formatResult( { ...j, filled: 0 } ), /NOTHING CHANGED/ );
} );

test( 'MUST FAIL: a reader blind in the same way on both sides, and a page that saves far less than the clone\'s own Fill of it did', () => {
	const tree = [ block( 'sgs/container', 1, { padding: { mobile: { top: '4px', left: '2px' } }, empty: {}, list: [ 1, 2 ] }, [ { ...block( 'sgs/text', 2, { fontSize: '15px' } ), pages: [ 'x' ] }, { name: 'sgs/icon', attributes: { className: 'is-wide cr-ref-home-3' } } ] ) ];
	const seen = page( tree );
	assert.deepEqual( [ savedCount( tree ), savedCount( { blocks: tree } ), savedCount( null ) ], [ 7, 7, 0 ] );
	assert.equal( both( ok( seen, 7 ), ok( seen, 7 ) ).ok, true );
	const blind = { ...seen, values: Object.fromEntries( Object.entries( seen.values ).filter( ( x, i ) => i % 2 ) ) };
	const j = both( ok( blind, 7 ), ok( blind, 7 ) );
	assert.deepEqual( [ j.ok, j.failed.map( ( f ) => f.side ) ], [ false, [ 'before', 'after' ] ] );
	assert.match( j.failed[ 0 ].error, /makes 3 value\(s\) of the 7 this page saves/ );
	assert.match( both( ok( seen, 7 ), { ok: true, values: seen } ).failed[ 0 ].error, /never counted/ );
	assert.match( both( ok( seen, 7 ), ok( seen, 7 ), [], { last: { 'a/home': 12 } } ).failed[ 0 ].error, /saves 7 value\(s\) where the clone's own last Fill saved 12/ );
	assert.equal( both( ok( seen, 7 ), ok( seen, 7 ), [], { last: { 'a/home': 7, 'a/shop': 90 } } ).ok, true );
	assert.equal( both( { ok: true, refused: 'x' }, ok( seen, 7 ), [], { last: { 'a/home': 12 } } ).failed[ 0 ].side, 'after' );
} );

test( 'a surface Fill refuses: the same words twice are named, a new refusal fails, one that ends is a change', () => {
	const no = ( refused ) => ( { ok: true, refused } );
	assert.deepEqual( [ both( no( 'x' ), no( 'x' ) ).ok, both( no( 'x' ), no( 'x' ) ).refused.length ], [ true, 1 ] );
	assert.match( both( ok( base() ), no( 'x' ) ).failed[ 0 ].error, /filled it before: x/ );
	assert.match( both( no( 'x' ), no( 'y' ) ).failed[ 0 ].error, /in other words than before \(x\): y/ );
	const j = both( no( 'x' ), ok( base() ) );
	assert.deepEqual( [ j.ok, j.surfaces[ 'a/home' ].changes[ 0 ].kind ], [ false, 'block' ] );
} );

test( 'MUST FAIL: an empty record, a reader that finds no planted difference, and a page that lost most of itself', () => {
	const empty = fillValues( { tree: [] } );
	assert.match( recordFault( empty ), /reads 0 block\(s\) and 0 value\(s\)/ );
	assert.equal( both( ok( empty ), ok( empty ) ).ok, false );
	assert.equal( recordFault( base() ), null );
	const odd = base();
	let n = 0;
	Object.defineProperty( odd.values[ Object.keys( odd.values )[ 0 ] ], 0, { get: () => String( n++ ) } );
	assert.match( recordFault( { ...odd, values: { ...odd.values, 'Root/2#0\tz': [ '1', '' ] } } ), /came back as 2 change/, 'a value that differs from itself hides a planted one' );
	assert.deepEqual( readerFaults(), [] );
	assert.equal( plantedFault( { tree: [ block( 'sgs/text', 2 ) ], report: {}, origin: origin( 2 ) } ), null );
	assert.match( plantedFault( { tree: [], report: {} } ), /holds no block/ );
	assert.equal( both( { ...ok( base() ), planted: 'lost' }, ok( base() ) ).failed[ 0 ].error, 'lost' );
	assert.equal( both( ok( base() ), ok( base() ), [], { readers: [ 'planted and not found' ] } ).ok, false );
	const many = page( [ block( 'sgs/container', 1, { gap: '4px' }, Array.from( { length: 9 }, () => block( 'sgs/icon', 3 ) ) ) ] );
	assert.match( floorFault( many, page( [ block( 'sgs/container', 1, { gap: '4px' } ) ] ) ), /reads 1 block\(s\) after and 10 before/ );
	assert.equal( floorFault( many, many ), null );
	assert.ok( both( ok( many ), ok( page( [ block( 'sgs/container', 1, { gap: '4px' } ) ] ) ) ).surfaces[ 'a/home' ].changes.some( ( c ) => /far less than before/.test( c.line ) ) );
} );

test( 'the verdict: a need left is not judged, never a pass, and a fault outranks it', () => {
	assert.equal( verdictOf( { ok: true }, [] ), 'pass' );
	assert.equal( verdictOf( { ok: true }, [ {} ] ), 'not judged' );
	assert.equal( verdictOf( { ok: false }, [ {} ] ), 'fail' );
} );

test( 'the answer for the pages step names the pages whose values or blocks changed, not those with a problem line alone', () => {
	const judged = { surfaces: { 'a/home': { changes: [ change( { intent: null } ), { kind: 'block', node: 'n', block: 'sgs/icon', intent: 'x' } ] }, 'a/shop': { changes: [ { kind: 'problem', line: 'x', intent: null } ] } } };
	assert.deepEqual( touchedOf( judged.surfaces ), [ { client: 'a', surface: 'home', changes: 2, unexplained: 1, blocks: [ 'sgs/icon', 'sgs/text' ], settings: [ 'padding.top' ] } ] );
	assert.deepEqual( Object.keys( resultOf( { verdict: 'fail', before: {}, after: {}, judged, stages: [], needs: [ { kind: 'pages', what: 'w', files: [], check: 'c', stages: [] } ] } ) ), [ 'format', 'verdict', 'before', 'after', 'touched', 'stages', 'needs' ] );
} );

test( 'arguments: an unknown option, a missing value and a job count of none are refused', () => {
	assert.ok( parseArgs( [ '--befor', 'x' ] ).error );
	assert.ok( parseArgs( [ '--before' ] ).error );
	assert.ok( parseArgs( [ '--jobs', '0' ] ).error );
	assert.deepEqual( parseArgs( [ '--freeze', 'a:b', 'c:d', '--fresh' ] ).freeze, [ 'a:b', 'c:d' ] );
} );

test( 'MUST FAIL: a check of the kept Fills that compared nothing is no pass', () => {
	assert.deepEqual( [ {}, { 'a/home': { changes: [] } }, { 'a/home': { changes: [] }, 'a/shop': { changes: [ {} ] } } ].map( keptCode ), [ 1, 0, 1 ] );
} );

// Each file: { commit, what, surface, harm: { node, path, before, after }, intent, before, after }, the two records cut to the blocks around the harm.
const cases = fs.readdirSync( FIXTURES ).sort();
test( 'MUST FAIL: the port the draft was served on is no difference', () => {
	const served = ( port ) => page( [ block( 'sgs/text', 1, { url: `http://127.0.0.1:${ port }/assets/a.jpg` } ) ], { unmapped: [ { node: 'cr-ref-home-1', block: 'sgs/text', property: 'image', value: `http://127.0.0.1:${ port }/assets/a.jpg`, reason: `http://127.0.0.1:${ port }/assets/a.jpg is a picture` } ] } );
	assert.deepEqual( compareFills( served( 51720 ), served( 54173 ) ).changes, [] );
	const link = ( url ) => page( [ block( 'sgs/text', 1, { url } ) ] );
	assert.equal( compareFills( link( '/assets/a.jpg' ), link( 'http://127.0.0.1:51720/assets/a.jpg' ) ).changes.length, 1, 'an address saved in place of a path is one' );
} );

test( 'MUST FAIL: two long texts that share their start show what differs', () => {
	const css = '& .a { color: red; } '.repeat( 8 );
	const words = shownChange( JSON.stringify( css ), JSON.stringify( `${ css }& .b { row-gap: 9px; }` ) );
	assert.match( words, /row-gap: 9px/ );
	assert.ok( words.length < 90, words );
	assert.equal( shownChange( null, '"4px"' ), '(not written) -> "4px"' );
} );

test( 'at least three known slips are held', () => assert.ok( cases.length >= 3 ) );
for ( const f of cases ) {
	const c = JSON.parse( fs.readFileSync( path.join( FIXTURES, f ), 'utf8' ) );
	test( `known slip ${ c.commit }: ${ c.what }`, () => {
		const run = ( after, intents ) => judge( { before: { [ c.surface ]: ok( c.before ) }, after: { [ c.surface ]: ok( after ) }, intents } );
		const j = run( c.after, readIntent( c.intent ) );
		const hit = j.surfaces[ c.surface ].changes.filter( ( x ) => x.node === c.harm.node && x.path === c.harm.path );
		assert.equal( hit.length, 1, 'the harmful value is among the changes' );
		assert.deepEqual( [ hit[ 0 ].before, hit[ 0 ].after ], [ c.harm.before, c.harm.after ] );
		assert.equal( hit[ 0 ].intent, null, 'what the commit said it was for does not cover it' );
		assert.equal( j.ok, false );
		assert.equal( run( c.before, [] ).ok, true, 'the same record twice passes' );
	} );
}

test( 'MUST FAIL: the summary says in plain words that NOT JUDGED is never a pass', () => {
	const needs = [ { kind: 'pages', what: 'code the later stages run', files: [ 'x.mjs' ], check: 'the pages step' } ];
	assert.match( formatResult( { surfaces: {}, needs, filled: 1 } ), /NOT JUDGED is never a pass: do not clone on it\.[\s\S]*needs: the pages step/ );
	assert.doesNotMatch( formatResult( { surfaces: {}, filled: 1 } ), /NOT JUDGED/ );
} );
