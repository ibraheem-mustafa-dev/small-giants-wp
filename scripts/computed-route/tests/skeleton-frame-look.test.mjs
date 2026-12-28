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
import { closeNudge } from '../lib/skeleton-frame-look.mjs';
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
function frames( edits = {}, has = ( b, a ) => [ 'dialogPadding', 'dialogMaxHeight' ].includes( a ) || !! attr( b, a ), added = [] ) {
	const factRecord = JSON.parse( FACTS );
	for ( const [ key, { words, holes, logic, ...css } ] of Object.entries( edits ) ) {
		logic && ( factRecord.elements[ key ].logic = logic );
		const t = factRecord.elements[ key ].template;
		t.style.static = Object.entries( { ...Object.fromEntries( t.style.static ), ...css } ).filter( ( [ , v ] ) => null !== v );
		undefined !== words && ( t.words = words );
		holes && ( t.style.holes = holes );
	}
	const tree = [ { name: 'sgs/container', attributes: {}, innerBlocks: [] } ];
	const said = surfaceFrames( { tree, targets: openerTargets( { pageMap: ROWS, folder: FOLDER } ), row: ROWS[ 0 ], pageMap: ROWS, R, factRecord, folder: FOLDER, settings: ( part ) => [ ...frameSettings( db, BLOCK )( part ), ...( 'dialog' === part ? added : [] ) ], has, defaultOf: settingDefault( { attr } ) } );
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

const ROOT = 'Shop/10';
// The overlay's padding bound to a value of the draft's code: one answer per read width.
const bound = ( byWidth ) => ( { holes: [ 'style:padding#0' ], logic: { holes: { 'style:padding#0': Object.fromEntries( Object.entries( byWidth ).map( ( [ w, v ] ) => [ w, { v: [ { t: 'string', v } ], n: 1, loop: false } ] ) ) } } } );
// The dialog's height setting as the framework database lists it once reseeded: a resting setting of the dialog part.
const LISTED = [ { attr: 'dialogMaxHeight', property: 'max-height', type: 'object' } ];
const tall = ( edits, has ) => frames( edits, has, LISTED ).modal.dialogMaxHeight;

test( 'MUST FAIL: a dialog\'s percentage height limit is worked out against the padded overlay, per width', () => {
	const share = { [ PANEL ]: { 'max-height': '88%' } };
	assert.deepEqual( tall( { ...share, [ ROOT ]: bound( { 375: '16px', 768: '32px', 1440: '32px' } ) } ), { desktop: 'calc((100dvh - 64px) * 0.88)', mobile: 'calc((100dvh - 32px) * 0.88)' } );
	const opened = bound( { 1440: '32px' } );
	assert.deepEqual( tall( { ...share, [ ROOT ]: { ...opened, logic: { holes: {}, holesByState: { 'S-01:open': opened.logic.holes } } } } ), { desktop: 'calc((100dvh - 64px) * 0.88)' }, 'a padding the code gives only while the dialog is open' );
	assert.deepEqual( tall( { ...share, [ ROOT ]: { padding: '20px 10px 4px' } } ), { desktop: 'calc((100dvh - 24px) * 0.88)' } );
	assert.deepEqual( tall( { ...share, [ ROOT ]: { padding: '2rem' } } ), { desktop: 'calc((100dvh - 2rem - 2rem) * 0.88)' } );
	assert.deepEqual( tall( share ), { desktop: '88dvh' }, 'an unpadded overlay' );
	assert.deepEqual( tall( { [ PANEL ]: { 'max-height': '88%', position: 'absolute' }, [ ROOT ]: { padding: '32px' } } ), { desktop: '88dvh' }, 'a positioned panel takes its share of the padded box' );
} );

test( 'a height limit that is a length is the draft\'s own, and one that cannot be worked out is left to the block', () => {
	const panel = ( v, root = {}, has ) => tall( { [ PANEL ]: { 'max-height': v }, [ ROOT ]: root }, has );
	assert.deepEqual( panel( '600px' ), { desktop: '600px' } );
	assert.deepEqual( panel( '80vh' ), { desktop: '80vh' } );
	assert.equal( panel( 'none' ), undefined );
	assert.equal( panel( 'calc(100% - 40px)' ), undefined );
	assert.equal( panel( '88%', { holes: [ 'style:padding#0' ] } ), undefined, 'the padding is bound and the code gives no answer' );
	assert.equal( panel( '88%', { position: 'absolute' } ), undefined, 'a share of an overlay that is not fixed over the screen' );
	assert.equal( panel( '88%', {}, ( b, a ) => 'dialogMaxHeight' !== a && !! attr( b, a ) ), undefined, 'the block has no such setting' );
	assert.equal( tall( { [ PANEL ]: { 'max-height': '88%' }, [ BACKDROP ]: { 'background-color': 'rgb(20, 20, 20)' } } ), undefined, 'a full-screen frame has no limit' );
} );

// The modal row's own surface: overlay > panel > header row > ( title, close control ).
function post( { close = {}, heights = { 375: '85px', 768: '85px', 1440: '85px' }, has = ( b, a ) => !! attr( b, a ) } = {} ) {
	const factRecord = JSON.parse( FACTS );
	const t = factRecord.elements[ CLOSE ].template;
	t.style.static = Object.entries( { ...Object.fromEntries( t.style.static ), ...close } );
	const keys = new Map();
	const node = ( key, name, ...innerBlocks ) => {
		const n = { name, attributes: {}, innerBlocks };
		keys.set( n, key );
		return n;
	};
	const row = node( 'Shop/13', 'sgs/container', node( 'Shop/14', 'sgs/text' ), node( CLOSE, 'sgs/button' ) );
	const other = node( 'Shop/19', 'sgs/container', node( 'Shop/18', 'sgs/text' ) );
	const tree = [ node( ROOT, 'sgs/container', node( PANEL, 'sgs/container', row, other ) ) ];
	surfaceFrames( { tree, targets: openerTargets( { pageMap: ROWS, folder: FOLDER } ), row: ROWS[ 1 ], pageMap: ROWS, R, factRecord, folder: FOLDER, has, defaultOf: settingDefault( { attr } ), keyOf: ( n ) => keys.get( n ) ?? null, heightOf: ( n ) => ( 'Shop/13' === keys.get( n ) || 'Shop/19' === keys.get( n ) ? heights : null ) } );
	return tree;
}

test( 'MUST FAIL: a header row that held the close control keeps the draft\'s height as its own floor', () => {
	const [ row, other ] = post();
	assert.deepEqual( row.decided, { minHeight: { desktop: '85px' } } );
	assert.equal( row.innerBlocks.length, 1, 'the close control is the frame\'s own' );
	assert.equal( other.decided, undefined, 'a row that lost nothing' );
	assert.deepEqual( post( { heights: { 375: '93px', 768: '85px', 1440: '85px' } } )[ 0 ].decided, { minHeight: { desktop: '85px', mobile: '93px' } } );
	assert.equal( post( { close: { position: 'absolute' } } )[ 0 ].decided, undefined, 'a control out of flow gave the row no height' );
	assert.equal( post( { has: ( b, a ) => 'minHeight' !== a && !! attr( b, a ) } )[ 0 ].decided, undefined );
} );

// The close control's place, from the boxes the target surface's inventory holds at each width.
const corner = R.surfaceOpener.frame.look.corner;
const at = ( panel, close, border = 0 ) => ( key ) => ( {
	panel: { box: { 1440: panel }, resolved: { 1440: { 'border-right-width': `${ border }px`, 'border-top-width': `${ border }px` } } },
	close: { box: { 1440: close } },
}[ key ] ?? null );
const parts = { panel: 'panel', close: 'close' };

test( 'MUST FAIL: the close control\'s place is the nudge from the block\'s corner, middle to middle, inside the panel\'s border', () => {
	// The block draws a 44px button 16px in, so its middle is 38px from each edge; the draft's 40px disc sits 24px from the right and 20px down.
	assert.deepEqual( closeNudge( { parts, corner, measured: at( { x: 100, y: 50, w: 700, h: 500 }, { x: 736, y: 70, w: 40, h: 40 } ) } ), { value: { desktop: { x: -6, y: 2 } } } );
	assert.deepEqual( closeNudge( { parts, corner, measured: at( { x: 100, y: 50, w: 700, h: 500 }, { x: 736, y: 70, w: 40, h: 40 }, 2 ) } ), { value: { desktop: { x: -4, y: 0 } } }, 'the corner is inside the border' );
} );

test( 'negative controls: a close control in the block\'s corner, one with no measured box, and one beyond the setting\'s reach write no nudge', () => {
	const panel = { x: 0, y: 0, w: 600, h: 400 };
	assert.equal( closeNudge( { parts, corner, measured: at( panel, { x: 540, y: 16, w: 44, h: 44 } ) } ), null );
	assert.equal( closeNudge( { parts, corner, measured: () => null } ), null );
	assert.equal( closeNudge( { parts, corner: undefined, measured: at( panel, { x: 500, y: 16, w: 44, h: 44 } ) } ), null );
	const far = closeNudge( { parts, corner, measured: at( panel, { x: 300, y: 16, w: 44, h: 44 } ) } );
	assert.equal( far.value, undefined );
	assert.match( far.note, /further than closeOffset reaches \(40px\)/ );
} );

test( 'MUST FAIL: the rule\'s corner is the one the modal\'s stylesheet and its close offset helper hold', () => {
	const plugin = path.join( HERE, '..', '..', '..', 'plugins', 'sgs-blocks' );
	const css = fs.readFileSync( path.join( plugin, 'src/blocks/modal/style.css' ), 'utf8' );
	const rule = css.match( /^\.sgs-modal__close\s*\{([^}]*)\}/m )[ 1 ];
	const px = ( prop ) => {
		const [ , n, unit ] = rule.match( new RegExp( `(?:^|[;\\s])${ prop }\\s*:[^;]*?([\\d.]+)(rem|px)` ) );
		return Number( n ) * ( 'rem' === unit ? 16 : 1 );
	};
	assert.deepEqual( [ px( 'top' ), px( 'right' ) ], [ corner.inset, corner.inset ] );
	assert.deepEqual( [ px( 'width' ), px( 'height' ) ], [ corner.size, corner.size ] );
	assert.match( fs.readFileSync( path.join( plugin, 'includes/helpers-close-offset.php' ), 'utf8' ), new RegExp( `-${ corner.limit }\\b[\\s\\S]*\\b${ corner.limit }\\b` ) );
} );

test( 'MUST FAIL: a dialog held inside a wider space at its sides than the block keeps says its width on tablets and phones too', () => {
	const wide = frames( { 'Shop/10': { padding: '32px' }, [ PANEL ]: { 'max-width': '720px' } } ).modal.dialogWidth;
	assert.deepEqual( wide, { desktop: '720px', tablet: 'min(720px, calc(100vw - 64px))', mobile: 'min(720px, calc(100vw - 64px))' } );
	const holes = { holes: [ 'style:padding#0' ], logic: { holes: { 'style:padding#0': Object.fromEntries( [ [ 375, '16px' ], [ 768, '32px' ], [ 1440, '32px' ] ].map( ( [ w, v ] ) => [ w, { v: [ { t: 'string', v } ], n: 1, loop: false } ] ) ) } } };
	assert.deepEqual( frames( { 'Shop/10': holes, [ PANEL ]: { 'max-width': '720px' } } ).modal.dialogWidth, { desktop: '720px', tablet: 'min(720px, calc(100vw - 64px))', mobile: 'min(720px, calc(100vw - 32px))' } );
	assert.deepEqual( frames( { 'Shop/10': { padding: '16px' }, [ PANEL ]: { 'max-width': '720px' } } ).modal.dialogWidth, { desktop: '720px' }, 'the space the block already keeps' );
} );
