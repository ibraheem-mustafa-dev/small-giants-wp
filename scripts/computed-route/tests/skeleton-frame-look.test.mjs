// Spec 48 FR-48-95: the draft's backdrop, panel and close control become the modal frame's own settings
// (lib/skeleton-frame-look.mjs, rules.surfaceOpener.frame.look). They travel as the frame node's `decided` settings, which Fill
// writes as they stand, so the frame is never measured and the open overlay's placement never reaches the closed wrapper. Fixture
// tests/fixtures/surface-frames (tests/skeleton-openers.test.mjs describes it), each case changing one element's declarations.
// Mutation list: tests/skeleton-frame-look.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { frameSettings, openerTargets, settingDefault, surfaceFrames } from '../lib/skeleton-openers.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const FOLDER = path.join( HERE, 'fixtures', 'surface-frames' );
const FACTS = fs.readFileSync( path.join( FOLDER, 'facts.json' ), 'utf8' );
const R = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'skeleton-decisions.json' ), 'utf8' ) ).rules;
const BLOCK = R.surfaceOpener.frame.block;
const db = openDb();
const attr = ( b, a ) => db.prepare( 'SELECT default_value FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a );
const ROWS = [
	{ slug: 'page', postType: 'page', route: 'page', opens: [ { kind: 'modal', slug: 'modal-size-guide' }, { kind: 'flow', slug: 'choice-flow-lens' } ] },
	{ slug: 'modal-size-guide', postType: 'sgs_modal', draftId: 'surfaces.json S-25' },
	{ slug: 'choice-flow-lens', postType: 'sgs_choice_flow', draftId: 'surfaces.json S-27' },
];
const [ BACKDROP, PANEL, CLOSE, FULL, INNER ] = [ 'Shop/11', 'Shop/12', 'Shop/15', 'Shop/18', 'Shop/19' ];

// The page's frames by anchor, with `edits` ({ key: { property: value, words?, holes? } }) laid over the fixture's declarations.
// `dialogPadding` is the R115 setting the reseed adds to the framework database, so the default `has` counts it as the block's.
function frames( edits = {}, has = ( b, a ) => 'dialogPadding' === a || !! attr( b, a ) ) {
	const factRecord = JSON.parse( FACTS );
	for ( const [ key, { words, holes, ...css } ] of Object.entries( edits ) ) {
		const t = factRecord.elements[ key ].template;
		t.style.static = Object.entries( { ...Object.fromEntries( t.style.static ), ...css } ).filter( ( [ , v ] ) => null !== v );
		undefined !== words && ( t.words = words );
		holes && ( t.style.holes = holes );
	}
	const tree = [ { name: 'sgs/container', attributes: {}, innerBlocks: [] } ];
	const said = surfaceFrames( { tree, targets: openerTargets( { pageMap: ROWS, folder: FOLDER } ), row: ROWS[ 0 ], pageMap: ROWS, R, factRecord, folder: FOLDER, settings: frameSettings( db, BLOCK ), has, defaultOf: settingDefault( { attr } ) } );
	return { tree, notes: said.notes, modal: tree.find( ( n ) => 'modal-size-guide' === n.attributes.anchor ).decided ?? {}, flow: tree.find( ( n ) => 'choice-flow-lens' === n.attributes.anchor ).decided ?? {} };
}
const box = ( w, s = 'solid', c = 'rgb(1, 2, 3)' ) => Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].flatMap( ( side, i ) => [ [ `border-${ side }-width`, [].concat( w )[ i ] ?? w ], [ `border-${ side }-style`, s ], [ `border-${ side }-color`, c ] ] ) );

test( 'MUST FAIL: a page\'s modal frame holds the draft\'s backdrop, panel and close look as its own settings', () => {
	const r = frames( { [ PANEL ]: { ...box( '1px' ), width: '100%', 'max-width': '720px', 'box-shadow': 'rgba(0, 0, 0, 0.3) 0px 30px 70px' }, [ BACKDROP ]: { 'background-color': 'rgba(20, 20, 20, 0.7)', 'backdrop-filter': 'blur(4px)' } } );
	assert.deepEqual( r.modal, {
		scrimColour: '#141414', scrimOpacity: { desktop: 0.7 }, scrimBlur: { desktop: '4px' },
		borderColour: '#010203', borderWidth: { top: '1px', right: '1px', bottom: '1px', left: '1px' }, modalBackground: '#faf8f5',
		dialogWidth: { desktop: '720px' }, dialogShadow: '0 30px 70px', dialogShadowColour: 'rgba(0, 0, 0, 0.3)',
		dialogPadding: { desktop: { top: '0', right: '0', bottom: '0', left: '0' } },
		closeColourText: '#141414', closeStyle: 'glyph',
	} );
	assert.match( r.notes[ 0 ], /the modal-size-guide frame takes the draft's backdrop, panel and close look \(Shop\/11, Shop\/12, Shop\/15\)/ );
	// The frame is written, never measured: no placement of the open overlay can reach the closed wrapper.
	assert.deepEqual( skeletonNodes( r.tree ).filter( ( n ) => BLOCK === n.name ).map( ( n ) => n.targets.length ), [ 0, 0 ] );
	assert.ok( r.tree.slice( 1 ).every( ( n ) => ! Object.keys( { ...n.attributes, ...n.decided } ).some( ( k ) => /position|inset|zIndex/i.test( k ) ) ) );
} );

test( 'a setting the draft already shares with the block\'s default, or the block does not have, is not written', () => {
	assert.equal( frames().modal.scrimOpacity, undefined, 'the strength is the default 0.5' );
	assert.equal( frames( { [ PANEL ]: box( '1px' ) } ).modal.borderStyle, undefined, 'the style is the default solid' );
	assert.equal( frames( { [ PANEL ]: box( '1px', 'dashed' ) } ).modal.borderStyle, 'dashed' );
	assert.equal( frames( {}, ( b, a ) => 'closeStyle' !== a && !! attr( b, a ) ).modal.closeStyle, undefined );
} );

test( 'MUST FAIL: the dialog\'s border is each side\'s own line, its width the width it may fill, its shadow one drop shadow', () => {
	const panel = ( css ) => frames( { [ PANEL ]: css } ).modal;
	assert.deepEqual( panel( box( [ '0px', '0px', '3px', '0px' ] ) ).borderWidth, { top: '0', right: '0', bottom: '3px', left: '0' } );
	assert.equal( panel( { ...box( [ '0px', '0px', '3px', '0px' ] ), 'border-top-color': 'rgb(9, 9, 9)' } ).borderColour, '#010203', 'the colour of the side that draws a line' );
	assert.deepEqual( Object.keys( panel( box( '1px', 'none' ) ) ).filter( ( k ) => /^border/.test( k ) ), [], 'no line, no border setting' );
	assert.deepEqual( Object.keys( panel( box( '0px' ) ) ).filter( ( k ) => /^border/.test( k ) ), [] );
	assert.equal( panel( { 'background-color': null } ).modalBackground, undefined, 'a framed dialog never takes its backdrop colour' );
	assert.deepEqual( panel( { width: '560px' } ).dialogWidth, { desktop: '560px' } );
	assert.equal( panel( { width: '100%', 'max-width': 'none' } ).dialogWidth, undefined, 'a share of the screen is no length' );
	assert.equal( panel( { 'box-shadow': 'rgba(0, 0, 0, 0.3) 0px 8px 20px -4px' } ).dialogShadow, '0 8px 20px -4px' );
	assert.equal( panel( { 'box-shadow': 'inset rgb(0, 0, 0) 0px 8px 20px' } ).dialogShadow, undefined );
	assert.equal( panel( { 'box-shadow': 'rgb(0, 0, 0) 0px 1px 2px, rgb(0, 0, 0) 0px 8px 20px' } ).dialogShadow, undefined, 'two shadows are not guessed into one' );
} );

test( 'MUST FAIL: a close control on no fill has no disc: a typed glyph is the block\'s glyph, a drawn one a clear disc', () => {
	const close = ( css ) => ( ( { closeStyle, closeColourBackground } ) => [ closeStyle, closeColourBackground ] )( frames( { [ CLOSE ]: css } ).modal );
	assert.deepEqual( close( {} ), [ 'glyph', undefined ] );
	assert.deepEqual( close( { words: '' } ), [ undefined, 'transparent' ] );
	assert.deepEqual( close( { words: 'Close' } ), [ undefined, 'transparent' ], 'a word is no glyph' );
	assert.deepEqual( close( { 'background-color': 'rgb(255, 0, 0)' } ), [ undefined, '#ff0000' ], 'its own disc' );
	assert.deepEqual( close( { holes: [ 'style:background#0' ] } ), [ undefined, undefined ], 'a background the draft\'s code fills is not read' );
} );

test( 'MUST FAIL: a full-screen frame covers its scrim, so its opaque backdrop is the dialog\'s background', () => {
	const { flow } = frames( { [ INNER ]: { 'max-width': '900px', 'box-shadow': 'rgb(0, 0, 0) 0px 8px 20px' } } );
	assert.equal( flow.modalBackground, '#faf8f5' );
	assert.deepEqual( Object.keys( flow ).filter( ( k ) => /^scrim|^dialog/.test( k ) ), [], 'no scrim, width or shadow on a dialog that fills the screen' );
	assert.equal( frames( { [ INNER ]: { 'background-color': 'rgb(1, 2, 3)' } } ).flow.modalBackground, '#010203', 'the panel\'s own background wins' );
	assert.equal( frames( { [ FULL ]: { 'background-color': 'rgb(1, 2, 3)' }, [ INNER ]: { 'background-color': 'rgb(255, 255, 255)' } } ).flow.modalBackground, '#ffffff' );
} );

test( 'MUST FAIL: the panel\'s own padding is the dialog\'s padding setting, and a panel that declares none (its header and body carry their own) is 0 on every side (R115, EC-146)', () => {
	const padding = ( css, holes ) => frames( { [ PANEL ]: { ...css, ...( holes ? { holes } : {} ) } } ).modal.dialogPadding;
	const sides = ( t, r, b, l ) => ( { desktop: { top: t, right: r, bottom: b, left: l } } );
	assert.deepEqual( padding( {} ), sides( '0', '0', '0', '0' ), 'no padding declared is 0, not the stylesheet\'s' );
	assert.deepEqual( padding( { padding: '24px' } ), sides( '24px', '24px', '24px', '24px' ) );
	assert.deepEqual( padding( { padding: '24px 32px' } ), sides( '24px', '32px', '24px', '32px' ) );
	assert.deepEqual( padding( { padding: '10px 20px 30px' } ), sides( '10px', '20px', '30px', '20px' ) );
	assert.deepEqual( padding( { padding: '1px 2px 3px 4px' } ), sides( '1px', '2px', '3px', '4px' ) );
	assert.deepEqual( padding( { 'padding-top': '2rem', 'padding-bottom': '1rem' } ), sides( '2rem', '0', '1rem', '0' ), 'longhands alone' );
	assert.deepEqual( padding( { padding: '8px 16px', 'padding-left': '40px' } ), sides( '8px', '16px', '8px', '40px' ), 'a longhand wins over the shorthand' );
	assert.deepEqual( padding( { padding: '0px' } ), sides( '0', '0', '0', '0' ) );
} );

test( 'negative controls: a padding the draft\'s code fills, a calc or a variable, a full-screen frame and a block without the setting write no dialog padding', () => {
	const modal = ( css, holes, has ) => frames( { [ PANEL ]: { ...css, ...( holes ? { holes } : {} ) } }, has ).modal;
	assert.equal( modal( {}, [ 'style:padding#0' ] ).dialogPadding, undefined, 'a padding the draft\'s code fills is not read' );
	assert.equal( modal( { padding: 'calc(1rem + 2px)' } ).dialogPadding, undefined );
	assert.equal( modal( { padding: 'var(--pad)' } ).dialogPadding, undefined );
	assert.equal( modal( { padding: '1px 2px 3px 4px 5px' } ).dialogPadding, undefined );
	assert.equal( modal( {}, undefined, ( b, a ) => 'dialogPadding' !== a && !! attr( b, a ) ).dialogPadding, undefined, 'a block that has no such setting is not written one' );
	assert.equal( frames().flow.dialogPadding, undefined, 'a frame that fills the screen has no padded panel to match' );
} );
