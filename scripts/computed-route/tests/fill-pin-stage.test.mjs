// The box a pinned timeline takes from the stage it unwrapped (lib/fill-pin-stage.mjs): the draft's held stage is as wide as the screen
// (`width: 100vw; margin-left: calc(50% - 50vw)`) and the timeline is paired with the track inside it, so the stage's side margins are
// folded onto the root's reads before anything is resolved. Pure functions over reads; no site is contacted. Mutation list:
// tests/fill-pin-stage.mutations.json. Run: node --test tests/fill-pin-stage.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { columnOf, foldPinStage, pinLengthWrites, pinStageWrites, pinTravel, viewportFormula } from '../lib/fill-pin-stage.mjs';
import { PIN_STAGE_SLOT, skeletonProblems } from '../lib/fill-skeleton.mjs';
import { validate, addEntries, load } from '../lib/ledger.mjs';
import { judgeDivergence } from '../../parity/lib/divergences.mjs';

const STAGE_ID = `0:${ PIN_STAGE_SLOT }`;
const drawn = ( styles, over = {} ) => ( { rect: { x: 0, y: 0, w: 1440, h: 800 }, inFlow: true, styles, ...over } );
function setup( { stage = {}, track = {}, gone = [] } = {} ) {
	const nodes = [ { index: 0, name: 'sgs/timeline', parent: null, targets: [ { id: '0:', slot: '', finder: { tpl: 'Root/4#0' } }, { id: STAGE_ID, slot: PIN_STAGE_SLOT, finder: { tpl: 'Root/3#0' } } ] } ];
	const root = ( w ) => drawn( { 'margin-left': '0px', 'margin-right': '0px', 'margin-top': '36px', ...track } );
	const widths = {
		1440: { '0:': root(), [ STAGE_ID ]: drawn( { 'margin-left': '-100px', 'margin-right': '0px', ...stage }, { parentBox: { x: 100, w: 1240 } } ) },
		768: { '0:': root(), [ STAGE_ID ]: gone.includes( 768 ) ? { missing: true } : { missing: true } },
		375: { '0:': root(), [ STAGE_ID ]: { missing: true } },
	};
	const declared = { 1440: { '0:': { 'margin-left': '0px' }, [ STAGE_ID ]: { 'margin-left': 'calc(50% - 50vw)' } } };
	const sweep = { '0:': { 'margin-left': [ { width: 1040, value: '0px' } ] }, [ STAGE_ID ]: { 'margin-left': [ { width: 1040, value: '-100px' } ] } };
	return { reads: { widths, declared, sweep }, nodes, flat: [ { ref: 'cr-ref-about-14' } ], refOf: ( n ) => n.ref };
}
const fold = ( s, extra = {} ) => foldPinStage( { ...s, scope: 'about', entries: [], date: '2026-12-19', ...extra } );

test( 'MUST FAIL: the stage\'s side margins become the root\'s reads where the stage is drawn, in the form the draft declares them, and the stage is dropped', () => {
	const s = setup();
	const r = fold( s );
	assert.deepEqual( [ s.reads.widths[ 1440 ][ '0:' ].styles[ 'margin-left' ], s.reads.widths[ 1440 ][ '0:' ].styles[ 'margin-right' ] ], [ '-100px', '-100px' ] );
	assert.equal( s.reads.declared[ 1440 ][ '0:' ][ 'margin-left' ], 'calc(50% - 50vw)', 'the declared form is the stage\'s' );
	assert.equal( s.reads.widths[ 768 ][ '0:' ].styles[ 'margin-left' ], '0px', 'a width the stage is not drawn at keeps the root\'s read' );
	assert.equal( s.reads.widths[ 1440 ][ '0:' ].styles[ 'margin-top' ], '36px', 'only the side margins' );
	assert.equal( s.reads.sweep[ '0:' ][ 'margin-left' ], undefined, 'the track\'s own constant sweep no longer says the margin is 0' );
	assert.equal( s.nodes[ 0 ].targets.some( ( t ) => PIN_STAGE_SLOT === t.slot ), false, 'the stage is no target of its own' );
	assert.equal( s.reads.widths[ 1440 ][ STAGE_ID ], undefined );
	assert.equal( r.lines.length, 1 );
	assert.match( r.lines[ 0 ], /node 0 sgs\/timeline: the held stage's side margins \(1440: -100px -100px\)/ );
} );

test( 'the values Fill writes that the track does not read are named in the divergence ledger, at the widths the walker reads', () => {
	const r = fold( setup() );
	assert.deepEqual( r.ledger.map( ( e ) => [ e.node, e.path, e.property, e.widths, e.expected.value ] ), [
		[ 'cr-ref-about-14', '', 'margin-left', [ 1440, 1920 ], '-100px' ],
		[ 'cr-ref-about-14', '', 'margin-right', [ 1440, 1920 ], '-100px' ],
	] );
	assert.equal( validate( r.ledger ), true );
	const judge = ( width, key, draft, live ) => judgeDivergence( r.ledger, { state: 'base', width }, { ref: 'cr-ref-about-14', path: '', key, draft, live }, 1 );
	assert.ok( judge( 1440, 'margin-left', '0px', '-100px' ), 'the walker\'s 1440 row is accepted' );
	assert.ok( judge( 1920, 'margin-right', '0px', '-100px' ), 'so is its 1920 row' );
	assert.ok( ! judge( 1440, 'margin-left', '0px', '-60px' ), 'another live value is still a divergence' );
	assert.deepEqual( fold( setup(), { entries: r.ledger } ).ledger, [], 'an entry the ledger already holds is not added again' );
} );

test( 'negative controls: a stage with no side margin, one not drawn anywhere and a node with no stage leave the root as read', () => {
	const flush = setup( { stage: { 'margin-left': '0px', 'margin-right': '0px' } } );
	assert.deepEqual( fold( flush ).ledger, [] );
	assert.equal( flush.reads.widths[ 1440 ][ '0:' ].styles[ 'margin-left' ], '0px' );
	assert.equal( flush.nodes[ 0 ].targets.length, 1, 'the stage target is still removed' );
	const out = setup();
	out.reads.widths[ 1440 ][ STAGE_ID ] = { missing: true };
	assert.deepEqual( fold( out ), { lines: [], ledger: [] } );
	assert.equal( out.reads.widths[ 1440 ][ '0:' ].styles[ 'margin-left' ], '0px' );
	const absolute = setup();
	absolute.reads.widths[ 1440 ][ STAGE_ID ].inFlow = false;
	assert.deepEqual( fold( absolute ), { lines: [], ledger: [] }, 'an out-of-flow stage has no column to bleed out of' );
	const none = setup();
	none.nodes[ 0 ].targets = none.nodes[ 0 ].targets.filter( ( t ) => '' === t.slot );
	assert.deepEqual( fold( none ), { lines: [], ledger: [] } );
} );

test( 'a skeleton node may name its stage (draftStage), only as one finder on a node with a draftRef; Fill runs the fold before anything resolves', () => {
	const node = ( over ) => ( { name: 'sgs/timeline', draftRef: { tpl: 'Root/4#0' }, attributes: {}, innerBlocks: [], ...over } );
	assert.deepEqual( skeletonProblems( [ node( { draftStage: { tpl: 'Root/3#0' } } ) ] ), [], 'a stage finder' );
	const bad = skeletonProblems( [ node( { draftStage: 7 } ) ] );
	assert.ok( bad.some( ( p ) => /draftStage must be one finder/.test( p ) ), String( bad ) );
	const fill = fs.readFileSync( new URL( '../fill.mjs', import.meta.url ), 'utf8' );
	assert.match( fill, /foldPinStage\( \{ reads, nodes, flat, refOf, scope: o\.surface, entries: divergenceLedger\.entries\(\) \} \)/ );
	assert.ok( fill.indexOf( 'foldPinStage( {' ) < fill.indexOf( 'const ladder = widthLadderWrites(' ), 'before the ladder' );
	assert.match( fill, /result\.writes\.push\( \.\.\.pinStageWrites\( \{ nodes, flat, refOf \} \) \)/ );
	assert.ok( fill.indexOf( 'pinStageWrites( {' ) > fill.indexOf( 'const ladder = widthLadderWrites(' ), 'after the generic passes have written the margin' );
	assert.match( fill, /PASS_PIN_STAGE \]\.includes\( w\.how \)/ );
} );

// The used margin comes from the page read: the stage's computed right margin is 0 where layout drops the over-constrained margin.
const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
body { margin: 0 } .col { width: 1240px; margin: 0 auto; padding: 0 } .stage { width: 100vw; margin-left: calc(50% - 50vw); height: 50px }
</style></head><body><div class="col"><div class="stage">s</div></div></body></html>`;
test( 'MUST FAIL: a stage as wide as the screen reads the right margin layout gives it (the parent\'s edge less its own), not the computed 0', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-pin-stage-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	const served = await serveDraft( dir );
	try {
		const tree = [ { name: 'sgs/timeline', draftRef: '.col', draftStage: '.stage', attributes: {}, innerBlocks: [] } ];
		const nodes = skeletonNodes( tree );
		const read = await readDraft( { url: served.url, nodes, headless: true, sweep: false } );
		const stage = nodes[ 0 ].targets.find( ( t ) => PIN_STAGE_SLOT === t.slot );
		assert.ok( stage, 'the skeleton gives the stage a target' );
		const snap = read.widths[ 1440 ][ stage.id ];
		assert.equal( snap.styles[ 'margin-right' ], '0px', 'the computed right margin is 0' );
		assert.deepEqual( [ snap.parentBox.x, snap.parentBox.w ], [ 100, 1240 ] );
		assert.ok( snap.parentBox.h > 0, 'the wrapper\'s height, which the pin scroll is read from' );
		const root = nodes[ 0 ].targets.find( ( t ) => '' === t.slot );
		const out = foldPinStage( { reads: read, nodes, flat: [ { ref: 'cr-ref-x-1' } ], refOf: ( n ) => n.ref, scope: 'x', entries: [], date: '2026-12-19' } );
		assert.deepEqual( [ read.widths[ 1440 ][ root.id ].styles[ 'margin-left' ], read.widths[ 1440 ][ root.id ].styles[ 'margin-right' ] ], [ '-100px', '-100px' ] );
		assert.equal( out.ledger.length >= 2, true );
	} finally {
		served.close();
	}
} );

test( 'two margins the stage has at different widths are two ledger entries on the file, not one (the file keeps one entry for a node, property and reason)', () => {
	const s = setup();
	s.reads.widths[ 1024 ] = { '0:': drawn( { 'margin-left': '0px', 'margin-right': '0px' } ), [ STAGE_ID ]: drawn( { 'margin-left': '-40px', 'margin-right': '0px' }, { parentBox: { x: 40, w: 944 } } ) };
	const r = fold( s );
	const file = path.join( fs.mkdtempSync( path.join( os.tmpdir(), 'pin-stage-ledger-' ) ), 'divergences.json' );
	fs.writeFileSync( file, '[]' );
	addEntries( file, r.ledger );
	assert.deepEqual( load( file ).filter( ( e ) => 'margin-left' === e.property ).map( ( e ) => [ e.expected.value, e.widths ] ).sort( ( a, b ) => a[ 1 ][ 0 ] - b[ 1 ][ 0 ] ), [ [ '-40px', [ 1024 ] ], [ '-100px', [ 1440, 1920 ] ] ] );
} );

test( 'MUST FAIL: a margin the stage states as a formula of the column and the screen is written as that formula, at every width the stage is drawn at', () => {
	const s = setup();
	s.reads.widths[ 1920 ] = { '0:': drawn( { 'margin-left': '0px', 'margin-right': '0px' } ), [ STAGE_ID ]: drawn( { 'margin-left': '-340px', 'margin-right': '0px' }, { rect: { x: 0, y: 0, w: 1920, h: 800 }, parentBox: { x: 340, w: 1240 } } ) };
	s.reads.declared[ 1920 ] = { [ STAGE_ID ]: { 'margin-left': 'calc(50% - 50vw)' } };
	fold( s );
	assert.deepEqual( s.nodes[ 0 ].pinStage, { formula: 'calc(50% - 50vw)', widths: [ 1440, 1920 ] } );
	s.flat[ 0 ].attributes = { margin: { desktop: { left: '-100px', right: '-100px' }, tablet: { right: '-32px', left: '-32px' } } };
	const writes = pinStageWrites( { nodes: s.nodes, flat: s.flat, refOf: s.refOf } );
	assert.deepEqual( s.flat[ 0 ].attributes.margin, { desktop: { left: 'calc(50% - 50vw)', right: 'calc(50% - 50vw)' }, tablet: { right: '-32px', left: '-32px' } }, 'the tiers the stage is not drawn at keep their margin' );
	assert.deepEqual( writes.map( ( w ) => [ w.attr, w.how, w.widths ] ), [ [ 'margin', 'pin-stage', [ 1440, 1920 ] ] ] );
	assert.deepEqual( pinStageWrites( { nodes: s.nodes, flat: s.flat, refOf: s.refOf } ), [], 'a margin already written is no new write' );
	const ledger = fold( setup() ).ledger.map( ( e ) => [ e.property, e.widths, e.expected.value ] );
	assert.deepEqual( ledger, [ [ 'margin-left', [ 1440, 1920 ], '-100px' ], [ 'margin-right', [ 1440, 1920 ], '-100px' ] ], 'a width with no read of its own stands for the one read' );
	assert.deepEqual( fold( s ).ledger.map( ( e ) => [ e.property, e.widths, e.expected.value ] ).filter( ( e ) => 'margin-left' === e[ 0 ] ), [], 'run again, nothing new' );
	const own = fold( ( () => { const t = setup(); t.reads.widths[ 1920 ] = { '0:': drawn( { 'margin-left': '0px', 'margin-right': '0px' } ), [ STAGE_ID ]: drawn( { 'margin-left': '-340px' }, { rect: { x: 0, y: 0, w: 1920, h: 800 }, parentBox: { x: 340, w: 1240 } } ) }; return t; } )() );
	assert.deepEqual( own.ledger.filter( ( e ) => 'margin-left' === e.property ).map( ( e ) => [ e.widths, e.expected.value ] ), [ [ [ 1440 ], '-100px' ], [ [ 1920 ], '-340px' ] ], 'a width read of its own is named at its own value' );
} );

test( 'the formula is kept only where one calc of the column and the screen gives the margin used at every width', () => {
	const at = ( w, parent, used ) => ( { parentBox: { x: 0, w: parent }, w, left: used, right: used } );
	assert.equal( viewportFormula( 'calc(50% - 50vw)', [ at( 1440, 1240, -100 ), at( 1920, 1240, -340 ) ] ), 'calc(50% - 50vw)' );
	assert.equal( viewportFormula( 'calc(50% - 50vw)', [ at( 1440, 1240, -100 ), at( 1920, 1240, -100 ) ] ), null, 'a width the formula does not give' );
	assert.equal( viewportFormula( 'calc(50% - 50vw)', [ { ...at( 1440, 1240, -100 ), right: 0 } ] ), null, 'a right margin that is not the left\'s' );
	assert.equal( viewportFormula( 'calc(50% - 50vw)', [ { ...at( 1440, 1240, -100 ), left: 0 } ] ), null, 'a left margin that is not the formula\'s' );
	assert.equal( viewportFormula( '-100px', [ at( 1440, 1240, -100 ) ] ), null, 'a margin that is no formula' );
	assert.equal( viewportFormula( 'calc(50% - 50vw)', [] ), null );
	assert.equal( viewportFormula( 'calc(50% - 50vw)', [ { w: 1440, left: -100, right: -100 } ] ), null, 'no parent box, no proof' );
} );

test( 'the formula is written once for the stage\'s every tier, beside what the tier already holds, and only where one form is declared at every width', () => {
	const s = setup();
	s.reads.widths[ 768 ] = { '0:': drawn( { 'margin-left': '0px', 'margin-right': '0px' } ), [ STAGE_ID ]: drawn( { 'margin-left': '-34px', 'margin-right': '0px' }, { rect: { x: 0, y: 0, w: 768, h: 800 }, parentBox: { x: 34, w: 700 } } ) };
	s.reads.declared[ 768 ] = { [ STAGE_ID ]: { 'margin-left': 'calc(50% - 50vw)' } };
	fold( s );
	s.flat[ 0 ].attributes = { margin: { desktop: { top: '5px', left: '-100px' } } };
	pinStageWrites( { nodes: s.nodes, flat: s.flat, refOf: s.refOf } );
	assert.deepEqual( s.flat[ 0 ].attributes.margin, { desktop: { top: '5px', left: 'calc(50% - 50vw)', right: 'calc(50% - 50vw)' }, tablet: { left: 'calc(50% - 50vw)', right: 'calc(50% - 50vw)' } } );
	const mixed = setup();
	mixed.reads.widths[ 1920 ] = { '0:': drawn( { 'margin-left': '0px', 'margin-right': '0px' } ), [ STAGE_ID ]: drawn( { 'margin-left': '-340px', 'margin-right': '0px' }, { rect: { x: 0, y: 0, w: 1920, h: 800 }, parentBox: { x: 340, w: 1240 } } ) };
	mixed.reads.declared[ 1920 ] = { [ STAGE_ID ]: { 'margin-left': '-340px' } };
	fold( mixed );
	assert.equal( mixed.nodes[ 0 ].pinStage, undefined, 'one width declares another form' );
} );

test( 'a width the code states no margin at is judged by the formula alone', () => {
	const s = setup();
	s.reads.widths[ 1920 ] = { '0:': drawn( { 'margin-left': '0px', 'margin-right': '0px' } ), [ STAGE_ID ]: drawn( { 'margin-left': '-340px', 'margin-right': '0px' }, { rect: { x: 0, y: 0, w: 1920, h: 800 }, parentBox: { x: 340, w: 1240 } } ) };
	fold( s );
	assert.equal( s.nodes[ 0 ].pinStage?.formula, 'calc(50% - 50vw)' );
	const off = setup();
	off.reads.widths[ 1920 ] = { '0:': drawn( { 'margin-left': '0px', 'margin-right': '0px' } ), [ STAGE_ID ]: drawn( { 'margin-left': '-300px', 'margin-right': '0px' }, { rect: { x: 0, y: 0, w: 1920, h: 800 }, parentBox: { x: 340, w: 1240 } } ) };
	fold( off );
	assert.equal( off.nodes[ 0 ].pinStage, undefined, 'a width the formula does not give' );
} );

test( 'MUST FAIL: the stage\'s box, and a prompt drawn beside a strip, stay on the root\'s reads so the space to a neighbour is measured to them', () => {
	const s = setup();
	const beside = { id: '0:>beside:0', slot: '>beside:0', finder: { tpl: 'Root/9#0' } };
	s.nodes[ 0 ].targets.push( beside );
	s.reads.widths[ 768 ][ beside.id ] = drawn( {}, { rect: { x: 0, y: 1313, w: 100, h: 23 } } );
	fold( s );
	assert.deepEqual( s.reads.widths[ 1440 ][ '0:' ].insideBoxes, [ { x: 0, y: 0, w: 1440, h: 800 } ] );
	assert.deepEqual( s.reads.widths[ 768 ][ '0:' ].insideBoxes, [ { x: 0, y: 1313, w: 100, h: 23 } ] );
	assert.ok( ! ( beside.id in s.reads.widths[ 768 ] ), 'read for its box only' );
	assert.deepEqual( s.nodes[ 0 ].targets.map( ( t ) => t.id ), [ '0:' ] );
} );

// A held track: a sticky stage inside a wrapper 3510px tall, a header row padded 40px, and the track 36px under it (folded onto the
// row's margin already is not needed here) with 10px of its own top padding and the content column as its side padding.
function heldTrack() {
	const COL = 'max(40px, -580px + 50vw)';
	const nodes = [ { index: 0, name: 'sgs/timeline', parent: null, targets: [ { id: '0:', slot: '', finder: { tpl: 'Root/4#0' } }, { id: '0:row', slot: 'header', finder: { tpl: 'Root/5#0' } }, { id: STAGE_ID, slot: PIN_STAGE_SLOT, finder: { tpl: 'Root/3#0' } } ] } ];
	const widths = { 1440: {
		'0:': { rect: { x: 0, y: 300, w: 1440, h: 400 }, inFlow: true, el: '1.1', styles: { 'padding-left': '140px', 'padding-right': '140px', 'padding-top': '10px', 'margin-top': '36px', 'margin-left': '0px', 'margin-right': '0px' } },
		'0:row': { rect: { x: 100, y: 240, w: 1240, h: 24 }, inFlow: true, el: '1.0', styles: { 'padding-left': '40px', 'padding-right': '40px' } },
		[ STAGE_ID ]: { rect: { x: 0, y: 84, w: 1440, h: 816 }, inFlow: true, parentBox: { x: 100, w: 1240, h: 3510 }, styles: { 'margin-left': '-100px', 'margin-right': '0px' } },
	} };
	const declared = { 1440: { '0:': { 'padding-left': COL, 'padding-right': COL }, [ STAGE_ID ]: { position: 'sticky', height: 'calc(-84px + 100vh)' } } };
	return { reads: { widths, declared, sweep: {} }, nodes, flat: [ { ref: 'cr-ref-story-1', attributes: { entries: [ 1, 2, 3, 4, 5 ] } } ], refOf: ( n ) => n.ref };
}

test( 'MUST FAIL: a held track\'s scroll, column and space under its header row are read: the row\'s own column padding and the track\'s top spacing are 0', () => {
	const s = heldTrack();
	const r = foldPinStage( { ...s, scope: 'story', entries: [], date: '2026-12-25' } );
	const at = s.reads.widths[ 1440 ];
	// 3510 - 816 = 2694px of a 900px screen.
	assert.equal( Math.round( s.nodes[ 0 ].pinTrack.travel * 100 ) / 100, 299.33 );
	assert.equal( s.nodes[ 0 ].pinTrack.column.css, 'max(40px, calc(50vw - 580px))' );
	assert.deepEqual( [ at[ '0:row' ].styles[ 'margin-bottom' ], at[ '0:row' ].styles[ 'padding-left' ], at[ '0:' ].styles[ 'padding-top' ], at[ '0:' ].styles[ 'margin-top' ] ], [ '46px', '0px', '0px', '0px' ] );
	assert.ok( r.ledger.some( ( e ) => 'header' === e.path && 'margin-bottom' === e.property && '46px' === e.expected.value ) );
} );

test( 'MUST FAIL: the column is written on the root\'s side padding and the pin length per card once the cards are written', () => {
	const s = heldTrack();
	foldPinStage( { ...s, scope: 'story', entries: [], date: '2026-12-25' } );
	const column = pinStageWrites( { nodes: s.nodes, flat: s.flat, refOf: s.refOf } ).filter( ( w ) => 'padding' === w.attr );
	assert.deepEqual( column.map( ( w ) => [ w.after.desktop.left, w.after.desktop.right ] ), [ [ 'max(40px, calc(50vw - 580px))', 'max(40px, calc(50vw - 580px))' ] ] );
	const length = pinLengthWrites( { nodes: s.nodes, flat: s.flat, refOf: s.refOf, rule: { settings: { pinLength: 'panelPinLength' } } } );
	assert.deepEqual( length.map( ( w ) => [ w.attr, w.after ] ), [ [ 'panelPinLength', { desktop: 59.87 } ] ] );
	assert.deepEqual( pinLengthWrites( { nodes: s.nodes, flat: [ { ref: 'cr-ref-story-1', attributes: {} } ], refOf: s.refOf, rule: { settings: { pinLength: 'panelPinLength' } } } ), [], 'no cards, no length' );
} );

test( 'negative controls: a stage that is not held, sides that differ and a padding that is not the screen\'s column are left as read', () => {
	const box = { rect: { x: 0, y: 0, w: 1440, h: 816 }, parentBox: { h: 3510 } };
	assert.equal( pinTravel( box, { position: 'relative', height: '816px' } ), null );
	assert.equal( pinTravel( box, { position: 'sticky', height: '816px' } ), null, 'a height that says nothing of the screen' );
	assert.equal( pinTravel( { ...box, parentBox: { h: 816 } }, { position: 'sticky', height: '100vh' } ), null, 'no wrapper taller than the stage' );
	// Invented: a full-screen stage in a wrapper four screens tall is held for three.
	assert.equal( pinTravel( { rect: { h: 700 }, parentBox: { h: 2800 } }, { position: 'sticky', height: '100vh' } ), 300 );
	const col = 'max(24px, -500px + 50vw)';
	assert.equal( columnOf( { 'padding-left': col, 'padding-right': col }, 220, 1440 ).css, 'max(24px, calc(50vw - 500px))' );
	assert.equal( columnOf( { 'padding-left': col, 'padding-right': '24px' }, 220, 1440 ), null );
	assert.equal( columnOf( { 'padding-left': col, 'padding-right': col }, 40, 1440 ), null );
	assert.equal( columnOf( { 'padding-left': '40px', 'padding-right': '40px' }, 40, 1440 ), null );
} );

test( 'MUST FAIL: a held stage that centres what it holds turns on the block\'s screen-high stage; one that does not leaves it', () => {
	const rule = { settings: { pinLength: 'panelPinLength', screenStage: 'panelScreenStage' } };
	const run = ( look ) => {
		const s = heldTrack();
		Object.assign( s.reads.widths[ 1440 ][ STAGE_ID ].styles, look );
		foldPinStage( { ...s, scope: 'story', entries: [], date: '2026-12-26' } );
		const writes = pinLengthWrites( { nodes: s.nodes, flat: s.flat, refOf: s.refOf, rule } );
		return [ s.flat[ 0 ].attributes.panelScreenStage, writes.filter( ( w ) => 'panelScreenStage' === w.attr ).length ];
	};
	assert.deepEqual( run( { 'flex-direction': 'column', 'justify-content': 'center' } ), [ true, 1 ] );
	assert.deepEqual( run( { 'flex-direction': 'column', 'justify-content': 'flex-start' } ), [ undefined, 0 ], 'content at the top' );
	assert.deepEqual( run( { 'flex-direction': 'row', 'justify-content': 'center' } ), [ undefined, 0 ], 'a row centred across, not down' );
} );
