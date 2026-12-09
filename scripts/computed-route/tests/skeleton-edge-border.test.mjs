// A strip along one edge of its parent is the parent block's border on that side (lib/skeleton-edge-border.mjs), and Fill
// takes the border's width out of the padding the strip was drawn over (lib/fill-edge-border.mjs).
// Run: node --test tests/skeleton-edge-border.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { skeletonProblems } from '../lib/fill-skeleton.mjs';
import { lintSkeleton } from '../lint.mjs';
import { edgeStrip, edgeBorderParts, borderSettingsOf, gradientAxis, stripPaint } from '../lib/skeleton-edge-border.mjs';
import { insetEdgeBorder } from '../lib/fill-edge-border.mjs';
import { declared } from '../lib/skeleton-rules.mjs';
import { makeSlotRows } from '../lib/skeleton-write-slots.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const facts = () => loadFacts( { db, client: 'eye-care-ward-end', repo: REPO, siteName: 'Acme' } );
const R = facts().decisions.rules.edgeBorder;

const num = ( key ) => Number( /\/(\d+)#/.exec( key )[ 1 ] );
const place = ( x, y, w, h ) => { const b = { x, y, w, h }; return { 375: b, 768: b, 1440: b }; };
const ABS = { 375: 'absolute', 768: 'absolute', 1440: 'absolute' };
const REL = { 375: 'relative', 768: 'relative', 1440: 'relative' };
const el = ( key, parentKey, tag, words = '', x = {} ) => ( { key, parentKey, depth: x.depth ?? 1, tag, template: 'Root', tpl: num( key ), attrs: x.attrs || {}, words, allText: words, membership: [], srcTag: tag, srcOwnText: words, snippet: `<${ tag } data-dc-tpl="${ num( key ) }">${ words }</${ tag }>`, box: x.box || place( 0, 100, 400, 100 ), visible: { 375: true, 768: true, 1440: true }, display: x.display || 'block', flexDirection: 'row', screenshots: {}, ...( x.position ? { position: x.position } : {} ) } );
const column = ( n, parent, box, label ) => [ el( `Root/${ n }#0`, parent, 'div', '', { depth: 2, box } ), el( `Root/${ n + 1 }#0`, `Root/${ n }#0`, 'h4', label, { depth: 3, box } ), el( `Root/${ n + 2 }#0`, `Root/${ n }#0`, 'a', `${ label } link`, { depth: 3, box, attrs: { href: `/${ label }` } } ) ];
const root = ( style = 'position: relative;' ) => el( 'Root/1#0', null, 'footer', '', { depth: 0, box: place( 0, 100, 400, 300 ), position: REL, attrs: { style } } );
const grid = () => [ el( 'Root/2#0', 'Root/1#0', 'div', '', { box: place( 0, 100, 400, 100 ), display: 'grid', attrs: { style: 'padding: 80px 40px 0px;' } } ), ...column( 3, 'Root/2#0', place( 0, 100, 100, 100 ), 'Shop' ), ...column( 6, 'Root/2#0', place( 150, 100, 100, 100 ), 'Help' ) ];
const legal = () => [ el( 'Root/20#0', 'Root/1#0', 'div', '', { box: place( 0, 300, 400, 30 ) } ), el( 'Root/21#0', 'Root/20#0', 'span', 'Legal', { depth: 2, box: place( 0, 300, 400, 30 ) } ) ];
const strip = ( n, style, box = place( 0, 100, 400, 5 ), x = {} ) => el( `Root/${ n }#0`, 'Root/1#0', 'span', x.words ?? '', { attrs: { 'aria-hidden': 'true', style }, position: x.position ?? ABS, box } );
const GRAD = 'linear-gradient(90deg, rgb(216, 202, 80) 0%, rgb(10, 126, 168) 100%)';
const BAR = `position: absolute; left: 0px; right: 0px; top: 0px; height: 5px; background: ${ GRAD };`;
const inv = ( elements ) => ( { generated: 'fixture', source: 'fixture', root: 'footer', checks: { rootKey: 'Root/1#0' }, elements } );
const run = ( inventory ) => proposeSkeleton( { inventory, facts: facts(), surface: 'footer', surfaceKind: 'footer', surfaceName: 'Footer', db } );
const flat = ( list ) => list.flatMap( ( n ) => [ n, ...flat( n.innerBlocks || [] ) ] );
const byTpl = ( r, tpl ) => flat( r.skeleton ).find( ( n ) => n.draftRef?.tpl === tpl );
const rowOf = ( r, key ) => r.proposal.rows.find( ( x ) => x.key === key );

// edgeStrip on a parent and a strip, with the parent's in-flow child (Root/2) flush against its top.
const judge = ( stripEl, parent = root(), kids = [ stripEl, grid()[ 0 ] ] ) => edgeStrip( { e: stripEl, p: parent, st: declared( stripEl ), pst: declared( parent ), kids: () => kids, R } );

test( 'MUST FAIL: a gradient bar flush along the footer\'s top edge and spanning it is the footer\'s top border: no layer, the footer decides its border', () => {
	const r = run( inv( [ root(), strip( 60, BAR ), ...grid(), ...legal() ] ) );
	assert.equal( flat( r.skeleton ).filter( ( n ) => 'sgs/decorative-image' === n.name ).length, 0, 'no decorative layer' );
	assert.equal( byTpl( r, 'Root/60#0' ), undefined, 'no node is built for the bar' );
	const footer = r.skeleton[ 0 ];
	assert.equal( footer.name, 'sgs/site-footer' );
	assert.deepEqual( footer.decided, { borderWidth: { top: '5px', right: '0px', bottom: '0px', left: '0px' }, borderStyle: { desktop: 'solid' }, borderColourGradient: { desktop: GRAD } } );
	assert.deepEqual( footer.draftEdgeBorder, { side: 'top', px: 5, inset: [ { tpl: 'Root/1#0' }, { tpl: 'Root/2#0' } ] }, 'the footer first, then its in-flow child flush against the top' );
	assert.deepEqual( [ rowOf( r, 'Root/60#0' )?.action, rowOf( r, 'Root/60#0' )?.rule ], [ 'remove', 'edgeBorder' ] );
	assert.deepEqual( r.problems, [], 'the paint check finds the bar\'s background and height carried by the footer\'s settings' );
	const floating = el( 'Root/70#0', 'Root/1#0', 'div', '', { position: ABS, box: place( 0, 100, 400, 40 ) } );
	assert.deepEqual( judge( strip( 60, BAR ), root(), [ strip( 60, BAR ), floating, grid()[ 0 ] ] ).inset, [ 'Root/1#0', 'Root/2#0' ], 'a floating child flush against the edge pads nothing the strip covers' );
	assert.deepEqual( skeletonProblems( r.skeleton ), [] );
	assert.deepEqual( lintSkeleton( r.skeleton, db ), [] );
} );

test( 'MUST FAIL: a flat strip along the bottom edge is the bottom border in that colour (hex), and a side strip runs the height', () => {
	const red = 'position: absolute; left: 0px; right: 0px; bottom: 0px; height: 3px; background-color: rgb(255, 0, 0);';
	const r = run( inv( [ root(), ...grid(), ...legal(), strip( 60, red, place( 0, 397, 400, 3 ) ) ] ) );
	assert.deepEqual( r.skeleton[ 0 ].decided, { borderWidth: { top: '0px', right: '0px', bottom: '3px', left: '0px' }, borderStyle: { desktop: 'solid' }, borderColour: { desktop: '#FF0000' } } );
	assert.deepEqual( r.skeleton[ 0 ].draftEdgeBorder.inset, [ { tpl: 'Root/1#0' } ], 'nothing in flow meets the bottom edge' );
	assert.deepEqual( r.problems, [] );
	const side = judge( strip( 61, 'position: absolute; top: 0px; bottom: 0px; left: 0px; width: 4px; background: linear-gradient(rgb(0, 0, 0), rgb(255, 255, 255));', place( 0, 100, 4, 300 ) ) );
	assert.deepEqual( [ side?.side, side?.px, side?.paint ], [ 'left', 4, { gradient: 'linear-gradient(rgb(0, 0, 0), rgb(255, 255, 255))' } ], 'a gradient with no direction runs top to bottom, along a side strip' );
} );

test( 'a strip that fails the criterion stays a decorative layer (the rule does not fire)', () => {
	const cases = {
		'inset from the sides': strip( 60, BAR, place( 20, 100, 360, 5 ) ),
		'short of the far side': strip( 60, BAR, place( 0, 100, 300, 5 ) ),
		'below the edge': strip( 60, BAR, place( 0, 110, 400, 5 ) ),
		'thicker than the limit': strip( 60, BAR.replace( '5px', '12px' ), place( 0, 100, 400, 12 ) ),
		'with a glow below it': strip( 60, `${ BAR } box-shadow: rgba(0, 0, 0, 0.4) 0px 4px 12px;` ),
		'see-through': strip( 60, `${ BAR } opacity: 0.5;` ),
		'rounded': strip( 60, `${ BAR } border-radius: 4px;` ),
		'a gradient across its thickness': strip( 60, BAR.replace( '90deg', '180deg' ) ),
		'a radial gradient': strip( 60, BAR.replace( GRAD, 'radial-gradient(circle, rgb(0, 0, 0), rgb(255, 255, 255))' ) ),
		'a picture': strip( 60, BAR.replace( GRAD, 'url(bar.png)' ) ),
		'a colour and a gradient': strip( 60, `${ BAR } background-color: rgb(0, 0, 0);` ),
		'an unresolved token': strip( 60, BAR.replace( GRAD, 'var(--brand-bar)' ) ),
		'no paint': strip( 60, 'position: absolute; left: 0px; right: 0px; top: 0px; height: 5px;' ),
		'fixed to the screen': strip( 60, BAR.replace( 'absolute', 'fixed' ), undefined, { position: { 375: 'fixed', 768: 'fixed', 1440: 'fixed' } } ),
		'thinner at one width': { ...strip( 60, BAR ), box: { ...place( 0, 100, 400, 5 ), 375: { x: 0, y: 100, w: 400, h: 3 } } },
		'on another side at one width': { ...strip( 60, BAR ), box: { ...place( 0, 100, 400, 5 ), 375: { x: 0, y: 395, w: 400, h: 5 } } },
	};
	for ( const [ why, s ] of Object.entries( cases ) ) {
		assert.equal( judge( s ), null, why );
	}
	const parents = {
		'a parent drawing its own top border': root( 'position: relative; border-top: 1px solid rgb(0, 0, 0);' ),
		'a rounded parent': root( 'position: relative; border-radius: 12px;' ),
		'an unpositioned parent': { ...root(), position: { 375: 'static', 768: 'static', 1440: 'static' } },
	};
	for ( const [ why, p ] of Object.entries( parents ) ) {
		assert.equal( judge( strip( 60, BAR ), p ), null, why );
	}
	assert.ok( judge( strip( 60, BAR ), root( 'position: relative; border-bottom: 1px solid rgb(0, 0, 0); border-radius: 0px;' ) ), 'a border on another side and a square corner do not stop it' );
	const held = run( inv( [ root(), strip( 60, BAR, undefined, { words: 'New' } ), ...grid(), ...legal() ] ) );
	assert.equal( held.skeleton[ 0 ].decided, undefined, 'a strip holding words is content, never a border' );
	const layered = run( inv( [ root(), strip( 60, BAR, place( 20, 100, 360, 5 ) ), ...grid(), ...legal() ] ) );
	assert.deepEqual( [ layered.skeleton[ 0 ].decided, byTpl( layered, 'Root/60#0' )?.name ], [ undefined, 'sgs/decorative-image' ], 'an inset bar is a layer' );
} );

test( 'MUST FAIL: the host must offer the settings the paint needs; the database names them by CSS property at the root', () => {
	assert.deepEqual( borderSettingsOf( facts().q, 'sgs/site-footer', R.rootElement ), { width: 'borderWidth', style: 'borderStyle', colour: 'borderColour', gradient: 'borderColourGradient' } );
	const hoverFirst = () => [ { attr_name: 'borderColourHover', css_property: 'border-color', css_state: 'hover' }, { attr_name: 'borderColour', css_property: 'border-color', css_state: null } ];
	assert.equal( borderSettingsOf( hoverFirst, 'sgs/x', R.rootElement ).colour, 'borderColour', 'a hover setting is never the border' );
	assert.deepEqual( borderSettingsOf( facts().q, 'sgs/no-such-block', R.rootElement ), { width: null, style: null, colour: null, gradient: null } );
	const strip5 = judge( strip( 60, BAR ) );
	const all = { width: 'borderWidth', style: 'borderStyle', colour: 'borderColour', gradient: 'borderColourGradient' };
	assert.ok( edgeBorderParts( { strip: strip5, host: 'Root/1#0', settings: all } ) );
	assert.equal( edgeBorderParts( { strip: strip5, host: 'Root/1#0', settings: { ...all, gradient: null } } ), null, 'a gradient strip needs a gradient border setting' );
	assert.equal( edgeBorderParts( { strip: strip5, host: 'Root/1#0', settings: { ...all, width: null } } ), null, 'no width setting' );
	assert.equal( edgeBorderParts( { strip: strip5, host: 'Root/1#0', settings: { ...all, style: null } } ), null, 'no style setting' );
	assert.deepEqual( edgeBorderParts( { strip: strip5, host: 'Root/1#0', settings: all } ).conserve, [ { kind: 'setting', node: 'Root/1#0', setting: 'borderColourGradient', looks: [ 'background' ] }, { kind: 'setting', node: 'Root/1#0', setting: 'borderWidth', looks: [ 'height' ] } ] );
} );

test( 'MUST FAIL: the border goes to the block the strip names, whichever host is building it', () => {
	const row = { name: 'sgs/site-footer-row', attributes: {} };
	const footer = { name: 'sgs/site-footer', attributes: {} };
	const byKey = { 'Root/1#0': { key: 'Root/1#0' }, 'Root/2#0': { key: 'Root/2#0' } };
	const ctx = { m: { byKey, blockKids: () => [] }, facts: {}, cls: {}, R: {}, view: {}, inventory: {}, calSettings: () => ( {} ), finder: ( e ) => ( { tpl: e.key } ), base: () => ( {} ), hosts: [ { e: { key: 'Root/20#0' }, node: row } ], slotProblems: [], w: {}, nodeOfKey: { 'Root/1#0': footer } };
	const verdict = { decided: { borderWidth: { top: '5px' } }, edgeBorder: { host: 'Root/1#0', side: 'top', px: 5, inset: [ 'Root/1#0', 'Root/2#0' ] } };
	makeSlotRows( ctx ).hostSlot( { key: 'Root/60#0' }, verdict );
	assert.deepEqual( [ footer.decided, footer.draftEdgeBorder ], [ { borderWidth: { top: '5px' } }, { side: 'top', px: 5, inset: [ { tpl: 'Root/1#0' }, { tpl: 'Root/2#0' } ] } ] );
	assert.deepEqual( [ row.decided, row.draftEdgeBorder ], [ undefined, undefined ], 'the row building it is not the strip\'s block' );
	const lost = { ...ctx, nodeOfKey: {}, slotProblems: [] };
	makeSlotRows( lost ).hostSlot( { key: 'Root/60#0' }, verdict );
	assert.match( lost.slotProblems[ 0 ] ?? '', /belong to Root\/1#0, which has no block/ );
} );

test( 'gradientAxis reads the direction modulo 180, and stripPaint keeps one paint', () => {
	const axes = { 'linear-gradient(90deg, red, blue)': 90, 'linear-gradient(-90deg, red, blue)': 90, 'linear-gradient(270deg, red, blue)': 90, 'linear-gradient(0.25turn, red, blue)': 90, 'linear-gradient(to right, red, blue)': 90, 'linear-gradient(to left, red, blue)': 90, 'linear-gradient(to top, red, blue)': 0, 'linear-gradient(red, blue)': 0, 'linear-gradient(180deg, red, blue)': 0, 'linear-gradient(to top right, red, blue)': null, 'radial-gradient(red, blue)': null };
	for ( const [ g, want ] of Object.entries( axes ) ) {
		assert.equal( gradientAxis( g ), want, g );
	}
	assert.deepEqual( stripPaint( { background: 'rgba(0, 0, 0, 0.5)' }, 'top' ), { colour: '#00000080' } );
	assert.deepEqual( stripPaint( { 'background-image': GRAD, 'background-color': 'transparent' }, 'top' ), { gradient: GRAD } );
	assert.equal( stripPaint( { 'background-color': 'rgb(0, 0, 0)', background: 'rgb(255, 255, 255)' }, 'top' ), null, 'two flat paints' );
} );

// Fill: one node whose root (index 0) reads Root/1 and whose part reads Root/2, the border 5px on top.
const fillNodes = ( inset = [ { tpl: 'Root/1#0' }, { tpl: 'Root/2#0' } ] ) => [ { index: 0, node: { draftEdgeBorder: { side: 'top', px: 5, inset } }, targets: [ { id: '0:', finder: { tpl: 'Root/1#0' }, state: null }, { id: '0:.inner', finder: { tpl: 'Root/2#0' }, state: null } ] } ];
const fillReads = ( rootTop, innerTop ) => ( {
	widths: Object.fromEntries( Object.entries( innerTop ).map( ( [ w, v ] ) => [ w, { '0:': { styles: { 'padding-top': rootTop[ w ] } }, '0:.inner': { styles: { 'padding-top': v, 'padding-left': '40px' } } } ] ) ),
	declared: { 1440: { '0:.inner': { padding: '80px 40px 0px', 'padding-left': '40px' } } },
	sweep: { '0:.inner': { 'padding-top': [ { width: 1440, value: '80px' }, { width: 400, value: '3px' } ] } },
} );

test( 'MUST FAIL: Fill takes the border\'s width out of the first inset element that pads that much, at each width', () => {
	const reads = fillReads( { 1440: '0px', 768: '0px', 375: '0px' }, { 1440: '80px', 768: '64px', 375: '3px' } );
	const lines = insetEdgeBorder( reads, fillNodes() );
	assert.deepEqual( [ 1440, 768, 375 ].map( ( w ) => reads.widths[ w ][ '0:.inner' ].styles[ 'padding-top' ] ), [ '75px', '59px', '3px' ] );
	assert.deepEqual( [ 1440, 768, 375 ].map( ( w ) => reads.widths[ w ][ '0:' ].styles[ 'padding-top' ] ), [ '0px', '0px', '0px' ], 'the root pads nothing, so it keeps its zero' );
	assert.equal( reads.widths[ 1440 ][ '0:.inner' ].styles[ 'padding-left' ], '40px', 'another side is left alone' );
	assert.deepEqual( reads.declared[ 1440 ][ '0:.inner' ], { 'padding-left': '40px' }, 'the declared shorthand goes' );
	assert.deepEqual( reads.sweep[ '0:.inner' ][ 'padding-top' ].map( ( s ) => s.value ), [ '75px', '3px' ] );
	assert.match( lines[ 0 ], /nothing pads 5px at 375px/ );
	const exact = fillReads( { 1440: '5px' }, { 1440: '80px' } );
	insetEdgeBorder( exact, fillNodes() );
	assert.deepEqual( [ exact.widths[ 1440 ][ '0:' ].styles[ 'padding-top' ], exact.widths[ 1440 ][ '0:.inner' ].styles[ 'padding-top' ] ], [ '0px', '80px' ], 'padding exactly the border\'s width is enough' );
	const own = fillReads( { 1440: '24px', 768: '24px', 375: '24px' }, { 1440: '80px', 768: '80px', 375: '80px' } );
	insetEdgeBorder( own, fillNodes() );
	assert.deepEqual( [ own.widths[ 1440 ][ '0:' ].styles[ 'padding-top' ], own.widths[ 1440 ][ '0:.inner' ].styles[ 'padding-top' ] ], [ '19px', '80px' ], 'the parent itself first' );
	const none = fillReads( { 1440: '0px' }, { 1440: '80px' } );
	insetEdgeBorder( none, [ { ...fillNodes()[ 0 ], node: {} } ] );
	assert.equal( none.widths[ 1440 ][ '0:.inner' ].styles[ 'padding-top' ], '80px', 'a node with no edge border is untouched' );
	const unread = fillReads( { 1440: '0px' }, { 1440: '80px' } );
	insetEdgeBorder( unread, fillNodes( [ { tpl: 'Root/9#0' }, { tpl: 'Root/2#0' } ] ) );
	assert.equal( unread.widths[ 1440 ][ '0:.inner' ].styles[ 'padding-top' ], '75px', 'an inset element no target reads is passed over' );
} );

test( 'MUST FAIL: Fill refuses a malformed draftEdgeBorder', () => {
	const node = ( b ) => [ { name: 'sgs/site-footer', attributes: {}, draftRef: { tpl: 'Root/1#0' }, draftEdgeBorder: b, innerBlocks: [] } ];
	assert.deepEqual( skeletonProblems( node( { side: 'top', px: 5, inset: [ { tpl: 'Root/1#0' } ] } ) ), [] );
	for ( const bad of [ { side: 'middle', px: 5, inset: [ { tpl: 'Root/1#0' } ] }, { side: 'top', px: 0, inset: [ { tpl: 'Root/1#0' } ] }, { side: 'top', px: 5, inset: [] }, { side: 'top', px: 5, inset: [ { css: '.x' } ] } ] ) {
		assert.ok( skeletonProblems( node( bad ) ).some( ( p ) => /draftEdgeBorder must be/.test( p ) ), JSON.stringify( bad ) );
	}
} );
