// What a draft fixes to the viewport that is no block (Spec 48 FR-48-6, FR-48-55, FR-48-84; lib/skeleton-fixed-controls.mjs): a
// back-to-top control or a reading progress bar sets the Floating UI's site options; a pinned bottom bar, a cookie consent banner
// and a popup that opens by itself are missing features. Pure functions and a temporary folder only.
// Mutation list: tests/skeleton-fixed-controls.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../lib/db.mjs';
import { loadFacts, decisionsProblems } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { rowsOf } from '../lib/intake-skeletons.mjs';
import { skeletonMissing } from '../lib/intake-missing.mjs';
import { skeletonSiteOptions } from '../lib/site-build-options.mjs';
import { REPO } from './fixtures/skeleton-widgets/build.mjs';

const db = openDb();
const WIDTHS = [ 375, 768, 1440 ];
const each = ( f ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, f( w ) ] ) );
const FIXED = each( () => 'fixed' );
const STATIC = each( () => 'static' );
const el = ( n, parent, tag, words = '', x = {} ) => ( {
	key: `Root/${ n }#0`, parentKey: parent ? `Root/${ parent }#0` : null, depth: x.depth ?? ( parent ? 1 : 0 ), tag, template: 'Root', tpl: n, attrs: x.attrs || {}, words, allText: x.allText ?? words, membership: [], srcTag: tag, srcOwnText: words,
	snippet: `<${ tag }>${ words }</${ tag }>`, box: x.box || each( () => ( { x: 0, y: 100, w: 300, h: 100 } ) ), visible: each( () => true ), position: x.position || STATIC, display: 'block', flexDirection: 'row', screenshots: {},
} );
const facts = () => loadFacts( { db, client: 'fixture-client', repo: REPO } );
const propose = ( elements, o = {} ) => proposeSkeleton( { inventory: { generated: 'fixture', source: 'fixture', root: 'section', checks: {}, elements }, facts: facts(), surface: 'fixture', surfaceKind: 'page', surfaceName: 'Fixture', db, ...o } );
const page = ( ...kids ) => [ el( 1, null, 'section' ), el( 2, 1, 'p', 'Welcome to the shop.' ), ...kids ];
const row = ( r, n = 9 ) => r.proposal.rows.find( ( x ) => `Root/${ n }#0` === x.key );
const corner = ( left ) => each( ( w ) => ( { x: left ? 20 : w - 64, y: 800, w: 44, h: 44 } ) );
const topControl = ( style, { left = true, position = FIXED } = {} ) => el( 9, 1, 'button', 'Back to top', { attrs: { style }, position, box: corner( left ) } );

test( 'MUST FAIL: a back-to-top control fixed to a corner sets the Floating UI back-to-top options, read from its own place and colours', () => {
	const at = row( propose( page( topControl( 'position: fixed; left: 20px; bottom: 20px; background: rgb(15, 126, 128); color: #fff' ) ) ) );
	assert.equal( at.action, 'remove' );
	assert.deepEqual( at.siteOptions, { sgs_floating_ui_back_to_top_enabled: true, sgs_floating_ui_back_to_top_position: 'left', sgs_floating_ui_back_to_top_bg_colour: '#0F7E80', sgs_floating_ui_back_to_top_icon_colour: '#FFFFFF' } );
	const plain = row( propose( page( topControl( 'position: fixed; inset: auto 20px 20px auto; background: rgba(0, 0, 0, 0.5)', { left: false } ) ) ) );
	assert.deepEqual( plain.siteOptions, { sgs_floating_ui_back_to_top_enabled: true, sgs_floating_ui_back_to_top_position: 'right' }, 'the side is where the box is drawn, and a see-through fill is no colour the setting takes' );
} );

test( 'MUST FAIL: a reading progress bar switches the Floating UI bar on; its look has its own reader (apply-options.mjs)', () => {
	const bar = el( 9, 1, 'div', '', { attrs: { style: 'position: fixed; top: 0; left: 0; width: 100%; height: 4px; background: linear-gradient(90deg, red, blue)' }, position: FIXED, box: each( ( w ) => ( { x: 0, y: 0, w, h: 4 } ) ) } );
	const at = row( propose( page( bar ) ) );
	assert.deepEqual( [ at.rule, at.action, at.siteOptions ], [ 'readingProgress', 'remove', { sgs_floating_ui_reading_progress_enabled: true } ] );
} );

test( 'MUST FAIL: the options a row sets reach the site build through the intake record', () => {
	const elements = page( topControl( 'position: fixed; left: 20px; bottom: 20px' ) );
	const r = propose( elements );
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'fixed-' ) );
	const dir = path.join( repo, 'sites', 'acme', 'build', 'intake' );
	fs.mkdirSync( dir, { recursive: true } );
	fs.writeFileSync( path.join( dir, 'intake.json' ), JSON.stringify( { skeletons: { fixture: { rows: rowsOf( 'fixture', r.proposal, { checks: {}, elements } ) } } } ) );
	const { options, notes } = skeletonSiteOptions( repo, 'acme' );
	assert.deepEqual( Object.entries( options ).map( ( [ k, o ] ) => [ k, o.value ] ), [ [ 'sgs_floating_ui_back_to_top_enabled', true ], [ 'sgs_floating_ui_back_to_top_position', 'left' ] ] );
	assert.deepEqual( notes, [] );
} );

test( 'NEGATIVE: a back-to-top control in the flow, or fixed at some widths only, stays a link to the top and sets no option', () => {
	for ( const position of [ STATIC, { ...FIXED, 375: 'static' } ] ) {
		const at = row( propose( page( topControl( 'display: inline-flex', { position } ) ) ) );
		assert.deepEqual( [ at.action, at.attributes.linkSource, at.siteOptions ], [ null, 'top', undefined ] );
	}
} );

const bar = ( { style = 'position: fixed; left: 0; right: 0; bottom: 0', position = FIXED, h = 64, share = 1, tag = 'a' } = {} ) => [
	el( 9, 1, 'div', '', { attrs: { style }, position, allText: 'Free delivery today Shop now', box: each( ( w ) => ( { x: 0, y: 836, w: w * share, h } ) ) } ),
	el( 10, 9, 'span', 'Free delivery today', { depth: 2 } ), el( 11, 9, tag, 'Shop now', { depth: 2, attrs: 'a' === tag ? { href: '/shop' } : {} } ),
];

test( 'MUST FAIL: a bar pinned across the bottom with a link or a button is a missing feature, never blocks in the page', () => {
	for ( const tag of [ 'a', 'button' ] ) {
		const at = row( propose( page( ...bar( { tag } ) ) ) );
		assert.deepEqual( [ at.rule, at.action ], [ 'persistentBar', 'remove' ] );
		const [ line ] = skeletonMissing( [ at ] );
		assert.match( line.why, /pinned across the bottom .*Spec 18 section 1\.1/ );
	}
} );

test( 'NEGATIVE persistent bar: in the flow, at the top, lifted off the edge, a corner box, a tall panel, no control, and a commerce page (the product block draws its own)', () => {
	const none = ( o, why, extra ) => assert.equal( row( propose( page( ...bar( o ) ), extra ) )?.missingFeature, undefined, why );
	none( { position: STATIC, style: 'display: flex; bottom: 0' }, 'in the flow' );
	none( { style: 'position: fixed; left: 0; right: 0; top: 0' }, 'at the top' );
	none( { style: 'position: fixed; left: 0; right: 0; top: 0; bottom: 0' }, 'an overlay holds both edges' );
	none( { style: 'position: fixed; left: 0; right: 0; bottom: 40px' }, 'lifted' );
	none( { share: 0.5 }, 'a corner box' );
	none( { h: 400 }, 'a tall panel' );
	none( { tag: 'b' }, 'nothing to press' );
	none( {}, 'a commerce page', { commerce: { role: 'product' } } );
} );

test( 'MUST FAIL: a cookie consent banner fixed to the viewport is a missing feature; the same words in the flow and a fixed box naming a cookie shop are not', () => {
	const box = ( words, position = FIXED ) => row( propose( page( el( 9, 1, 'div', '', { attrs: { style: 'position: fixed; bottom: 10px; left: 10px' }, position, allText: words } ), el( 10, 9, 'p', words, { depth: 2 } ) ) ) );
	const at = box( 'We use cookies to improve your visit' );
	assert.deepEqual( [ at.rule, at.action ], [ 'cookieConsent', 'remove' ] );
	assert.match( skeletonMissing( [ at ] )[ 0 ].why, /cookie consent banner/ );
	assert.equal( box( 'We use cookies to improve your visit', STATIC ).missingFeature, undefined, 'a policy page' );
	assert.equal( box( 'Fresh cookies, baked today' ).missingFeature, undefined, 'a bakery sells them' );
} );

// A modal surface with its handoff opener words.
const popup = ( openedBy, kind = 'modal' ) => row( propose( [ el( 1, null, 'div', '', { attrs: { role: 'dialog' } } ), el( 2, 1, 'p', 'Join our newsletter' ) ], {
	surfaceKind: kind, surfaceName: 'Newsletter', surfaceId: 'S-9', openers: { 'S-9': openedBy }, factRecord: { surfaces: { 'S-9': { id: 'S-9', kind, name: 'Newsletter', parent: null, roots: [] } }, elements: {}, sources: null },
} ), 1 );

test( 'MUST FAIL: a modal the handoff says opens by itself carries the missing feature and stays a modal; one a visitor opens, or a drawer, does not', () => {
	for ( const words of [ 'Opens automatically after 8 seconds', 'Shown on exit intent', 'appears after a short delay' ] ) {
		const at = popup( words );
		assert.match( at.missingFeature, /opens by itself/, words );
		assert.notEqual( at.action, 'remove' );
	}
	assert.equal( popup( 'Opens when the visitor clicks Size guide' ).missingFeature, undefined );
	assert.equal( popup( '' ).missingFeature, undefined );
	assert.equal( popup( 'Opens automatically after 8 seconds', 'drawer' ).missingFeature, undefined );
} );

test( 'the decisions data compiles', () => {
	const f = facts();
	assert.deepEqual( decisionsProblems( f ), [] );
	f.decisions = structuredClone( f.decisions );
	f.decisions.rules.cookieConsent.patterns = [ '(' ];
	assert.ok( decisionsProblems( f ).some( ( p ) => /rules\.cookieConsent has a pattern/.test( p ) ) );
} );
