// A setting whose framework-DB row holds a link pseudo property name is planned, reached and resolved as the property it paints,
// and a breadcrumb's current crumb is read in its own state (fix card R006: Indus inner pages, IN-167, IN-111, IN-134; sgs/text
// linkFontWeight, MM-063). Three stacked causes, one test each, plus controls:
//   (1) lib/db.mjs::LINK_PSEUDO_PROPERTIES: `color-link` paints `color` and `font-weight-link` paints `font-weight` on the anchor part;
//       tools/site-look-bridge.mjs::planFor (through lib/calibrate-props.mjs::longhands) and lib/db.mjs::candidates (the resolver's
//       candidates) both read the one table. The `-link-gradient` keys stay the gradient paints'.
//   (2) plugins/sgs-blocks/scripts/site-look/site_look.py::HELD holds `current` (plugins/sgs-blocks/scripts/site-look/tests/
//       test_link_pseudo_and_current_state.py).
//   (3) lib/skeleton-child-slots.mjs::trailSlots returns the current crumb's state, which lib/skeleton-propose.mjs writes as the node's
//       draftSlotStates, so a read at that crumb resolves against the `current` settings.
// Pure functions, real framework DB and fixtures; the trails are each client's own (trimmed from its build record).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSnapshot } from '../lib/normalise.mjs';
import { openDb, cssPropertiesOf, candidates, listedProperties } from '../lib/db.mjs';
import { longhands } from '../lib/calibrate-props.mjs';
import { planFor } from '../tools/site-look-bridge.mjs';
import { RECORD_FIXTURES } from '../lib/setting-record.mjs';
import { trailSlots } from '../lib/skeleton-child-slots.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const db = openDb();
const fixtures = JSON.parse( fs.readFileSync( RECORD_FIXTURES, 'utf8' ) );
const snapshot = loadSnapshot( fileURLToPath( new URL( '../../../sites/mamas-munches-redesign/theme-snapshot.json', import.meta.url ) ) );
const plannedOf = ( block ) => planFor( block, { db, fixtures, snapshot } ).forms;
const settingsOf = ( block ) => new Set( plannedOf( block ).map( ( i ) => i.setting ) );

test( 'the breadcrumb\'s link and current colour settings are planned a form probe', () => {
	const planned = settingsOf( 'sgs/breadcrumbs' );
	assert.deepEqual( [ 'linkColour', 'linkColourHover', 'currentColour' ].filter( ( s ) => ! planned.has( s ) ), [], `forms planned for: ${ [ ...planned ].join( ', ' ) }` );
	const link = plannedOf( 'sgs/breadcrumbs' ).find( ( i ) => 'linkColour' === i.setting );
	assert.ok( link.props.includes( 'color' ), `the probe reads the colour the link paints: ${ JSON.stringify( link.props ) }` );
	assert.equal( 'hover', plannedOf( 'sgs/breadcrumbs' ).find( ( i ) => 'linkColourHover' === i.setting ).state, 'the hover link colour is probed in its state' );
} );

test( 'every other `color-link` row is planned a form probe too (text, quote, testimonial hover link colours)', () => {
	const want = { 'sgs/text': [ 'linkColourHover' ], 'sgs/quote': [ 'attributionLinkColourHover' ], 'sgs/testimonial': [ 'quoteLinkColourHover' ] };
	for ( const [ block, names ] of Object.entries( want ) ) {
		const planned = settingsOf( block );
		assert.deepEqual( names.filter( ( s ) => ! planned.has( s ) ), [], `${ block }: forms planned for ${ [ ...planned ].join( ', ' ) }` );
	}
	// A weight takes no value form (it is a number the block holds as it is), so `font-weight-link` needs the resolver's candidate below, not a probe.
} );

test( 'controls: the link gradients stay the gradient paints, a plain colour and a pseudo animation property are as before', () => {
	assert.deepEqual( cssPropertiesOf( 'color-link' ), [ 'color' ] );
	assert.deepEqual( cssPropertiesOf( 'font-weight-link' ), [ 'font-weight' ] );
	assert.deepEqual( cssPropertiesOf( 'color-link-gradient' ), [ 'background-image' ], 'a gradient is no colour' );
	assert.deepEqual( cssPropertiesOf( 'color' ), [ 'color' ] );
	assert.deepEqual( cssPropertiesOf( 'anim:duration' ), [ 'animation-duration' ] );
	assert.deepEqual( cssPropertiesOf( 'fx:pin' ), [] );
	assert.deepEqual( listedProperties( 'color-link,font-weight-link' ), [ 'color', 'font-weight' ] );
	assert.deepEqual( longhands( 'color-link' ), [ 'color' ] );
	assert.deepEqual( longhands( 'font-weight-link' ), [ 'font-weight' ] );
	assert.deepEqual( longhands( 'color' ), [ 'color' ] );
	const planned = settingsOf( 'sgs/breadcrumbs' );
	assert.equal( planned.has( 'linkColourGradient' ), false, 'the gradient rows gain no colour probe' );
} );

test( 'the resolver\'s candidates for a link colour read include the link settings, in their own state only', () => {
	const rest = candidates( db, 'sgs/breadcrumbs', 'color', null ).map( ( r ) => r.attr_name );
	assert.ok( rest.includes( 'linkColour' ), rest.join( ', ' ) );
	assert.equal( rest.includes( 'linkColourHover' ), false, 'the hover setting is no rest-state candidate' );
	assert.ok( candidates( db, 'sgs/breadcrumbs', 'color', 'hover' ).some( ( r ) => 'linkColourHover' === r.attr_name ) );
	assert.ok( candidates( db, 'sgs/text', 'font-weight', null ).some( ( r ) => 'linkFontWeight' === r.attr_name ) );
	assert.equal( candidates( db, 'sgs/breadcrumbs', 'background-image', null ).some( ( r ) => 'linkColour' === r.attr_name ), false, 'a link colour paints no background' );
} );

// ---- the current crumb's state ----

const LINK = '.sgs-breadcrumbs__list > .sgs-breadcrumbs__item:nth-of-type(1) > a';
const SEP = '.sgs-breadcrumbs__list > .sgs-breadcrumbs__item:nth-of-type(1) > .sgs-breadcrumbs__separator';
const CUR = '.sgs-breadcrumbs__list > .sgs-breadcrumbs__item:nth-of-type(2)';
const CAL = { linkColour: { slot: LINK, property: 'color', state: null }, separatorColour: { slot: SEP, property: 'color', state: null }, currentColour: { slot: CUR, property: 'color', state: 'current' } };
const decisions = JSON.parse( fs.readFileSync( path.join( HERE, '../data/skeleton-decisions.json' ), 'utf8' ) );
const CFG = decisions.rules.drawsChildren.blocks.find( ( b ) => 'sgs/breadcrumbs' === b.block ).trail;
const trail = ( m, host, settings = CAL ) => trailSlots( { cfg: CFG, host, m, finder: ( e ) => ( { tpl: e.key } ), settings, address: ( e ) => ( /^\/?$/.test( e?.attrs?.href ?? '' ) || '#/' === e?.attrs?.href ? '/' : null ) } );

const el = ( key, parentKey, tag, words = '', attrs = {} ) => ( { key, parentKey, tag, words, attrs, allText: words, display: 'block' } );
const els = [ el( 'R/1', null, 'div' ), el( 'R/2', 'R/1', 'a', 'Home', { href: '#/' } ), el( 'R/3', 'R/1', 'span', '/' ), el( 'R/4', 'R/1', 'span', 'Wholesale' ) ];
const m = { byKey: Object.fromEntries( els.map( ( e ) => [ e.key, e ] ) ), kids: ( e ) => els.filter( ( k ) => k.parentKey === e.key ) };

test( 'the current crumb\'s slot is marked with its state so a weight read there is the current crumb\'s', () => {
	const r = trailSlots( { cfg: CFG, host: els[ 0 ], m, finder: ( e ) => ( { tpl: e.key } ), settings: CAL, address: ( e ) => ( '#/' === e?.attrs?.href ? '/' : null ) } );
	assert.deepEqual( r.slots[ CUR ], { tpl: 'R/4' }, 'the current crumb is read at its part' );
	assert.deepEqual( r.states, { [ CUR ]: 'current' } );
	assert.deepEqual( r.slots[ LINK ], { tpl: 'R/2' }, 'the link part is read as before (control)' );
	assert.equal( LINK in r.states, false, 'the link keeps its rest state: only the current crumb is marked' );
} );

test( 'controls: a calibration that places the current setting at no slot or holds it at rest marks no state', () => {
	const noCurrent = trail( m, els[ 0 ], { linkColour: CAL.linkColour, separatorColour: CAL.separatorColour } );
	assert.deepEqual( noCurrent.states, {} );
	const rest = trail( m, els[ 0 ], { ...CAL, currentColour: { ...CAL.currentColour, state: null } } );
	assert.deepEqual( rest.states, {}, 'a rest-state current setting is read at rest' );
	const none = trailSlots( { cfg: undefined, host: els[ 0 ], m, finder: () => ( {} ), settings: CAL } );
	assert.deepEqual( none.states, {} );
} );

const real = ( name ) => {
	const inv = JSON.parse( fs.readFileSync( path.join( HERE, `fixtures/breadcrumb-trail/${ name }.inventory.json` ), 'utf8' ) );
	const model = inventoryModel( inv );
	return { model, host: inv.elements[ 0 ] };
};
const href = ( e ) => ( 'Home' === e?.words ? '/' : null );

test( 'real trails: Indus and Mama\'s mark their current crumb; Eye Care\'s product trail ends in a link, so it is no trail and marks nothing', () => {
	const rec = JSON.parse( zlib.gunzipSync( fs.readFileSync( path.join( HERE, 'fixtures/records/indus-foods/breadcrumbs.record.json.gz' ) ) ) );
	for ( const [ name, last ] of [ [ 'indus-breadcrumb', 'Root/328#0' ], [ 'mamas-breadcrumb', 'Root/14#0' ] ] ) {
		const { model, host } = real( name );
		const r = trailSlots( { cfg: CFG, host: model.byKey[ host.key ], m: model, finder: ( e ) => ( { tpl: e.key } ), settings: rec.settings, address: href } );
		assert.deepEqual( r.slots[ rec.settings.currentColour.slot ], { tpl: last }, `${ name }: the current crumb is the plain words that end the trail` );
		assert.deepEqual( r.states, { [ rec.settings.currentColour.slot ]: 'current' }, name );
	}
	const eye = real( 'eyecare-breadcrumb' );
	const none = trailSlots( { cfg: CFG, host: eye.model.byKey[ eye.host.key ], m: eye.model, finder: ( e ) => ( { tpl: e.key } ), settings: rec.settings, address: href } );
	assert.deepEqual( [ none.slots, none.states ], [ {}, {} ], 'a trail whose last crumb is a link is a row of links' );
} );
