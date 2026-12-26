// F-222, F-224: the checkout draft's delivery cards, mobile field, address fields and delivery lines set the shop's own settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHECKOUT_MARKER, DESCRIPTIONS_OPTION, LINE2_OPTION, MOBILE_OPTION, PHONE_OPTION, PICKUP_LOCATIONS_OPTION, PICKUP_OPTION, SELL_TO_LIST_OPTION, SELL_TO_OPTION, SIGNUP_OPTION, WC, checkoutPlanFor, optionState, planCheckoutContent, runCheckoutOptions } from '../lib/site-build-checkout-content.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const EC = 'eye-care-ward-end';
const MM = 'mamas-munches-redesign';
const planOf = ( client ) => checkoutPlanFor( { repo: REPO, client } ).plan;
const optionOf = ( plan, name ) => plan.options.find( ( o ) => o.name === name )?.value;
const setOf = ( plan, block ) => Object.assign( {}, ...plan.sets.filter( ( s ) => s.block === block ).map( ( s ) => s.attrs ) );

test( 'two delivery cards, one collecting, are the Ship / Collect toggle with local pickup on', () => {
	const plan = planOf( EC );
	assert.deepEqual( setOf( plan, WC.toggle ), { title: 'Delivery', shippingText: 'Post it to me', localPickupText: 'Collect in Birmingham', showIcon: false } );
	assert.equal( optionOf( plan, PICKUP_OPTION ).enabled, 'yes' );
	assert.equal( optionOf( plan, PICKUP_LOCATIONS_OPTION )[ 0 ].details, 'I\'ll fit and adjust them to you in person.' );
	assert.deepEqual( optionOf( plan, DESCRIPTIONS_OPTION ), [ { method: null, line: 'Royal Mail Tracked 48. Free over £75.' } ] );
	assert.deepEqual( setOf( plan, WC.checkout ).sgsCheckoutStrings.collectionLabel, 'Collection' );
	assert.equal( setOf( plan, WC.checkout ).sgsCheckoutStrings.deliveryLabel, 'Delivery' );
} );

test( 'delivery options with no collecting one turn no pickup on, and their lines are matched by name', () => {
	const plan = planOf( MM );
	assert.equal( optionOf( plan, PICKUP_OPTION ), undefined );
	assert.equal( optionOf( plan, PICKUP_LOCATIONS_OPTION ), undefined );
	assert.deepEqual( setOf( plan, WC.toggle ), {} );
	assert.deepEqual( optionOf( plan, DESCRIPTIONS_OPTION ).map( ( l ) => l.method ), [ 'Royal Mail Tracked 48', 'Royal Mail Tracked 24' ] );
} );

test( 'the mobile field takes the draft\'s label or placeholder; phone and line 2 are hidden only where the draft draws none', () => {
	assert.deepEqual( optionOf( planOf( EC ), MOBILE_OPTION ), { label: '', placeholder: 'Mobile — so I can WhatsApp you updates' } );
	assert.equal( optionOf( planOf( MM ), MOBILE_OPTION ).label, 'Mobile, for delivery updates (optional)' );
	assert.equal( optionOf( planOf( EC ), PHONE_OPTION ), 'hidden' );
	assert.equal( optionOf( planOf( EC ), LINE2_OPTION ), 'hidden' );
	assert.equal( optionOf( planOf( MM ), LINE2_OPTION ), undefined, 'the draft draws "Address line 2 (optional)"' );
} );

test( 'a draft with no delivery cards, mobile field or address step plans none of them', () => {
	const plan = planCheckoutContent( { steps: [], strings: {}, summaryNotes: [], notesBefore: [], notesAfter: [], orderNote: true, delivery: null, mobile: null, hidePhone: false, hideLine2: false } );
	assert.deepEqual( plan.options, [] );
} );

test( 'MUST FAIL: an address step with no country field sells to the site\'s base country only', () => {
	assert.equal( optionOf( planOf( EC ), SELL_TO_OPTION ), 'specific' );
	const site = { marker: '0'.repeat( 64 ), options: { woocommerce_default_country: 'GB', woocommerce_allowed_countries: 'all' }, methods: [], payloads: [] };
	const runPhp = ( php ) => {
		if ( ! php.includes( 'update_post_meta' ) ) {
			return JSON.stringify( { id: 8, marker: site.marker, options: site.options, methods: site.methods } );
		}
		const write = JSON.parse( Buffer.from( /base64_decode\( '([A-Za-z0-9+/=]+)' \)/.exec( php )[ 1 ], 'base64' ).toString( 'utf8' ) );
		site.payloads.push( write );
		site.options = { ...site.options, ...write.options };
		return '{"ok":true}';
	};
	runCheckoutOptions( { repo: REPO, client: EC, runPhp, apply: true, log: () => {} } );
	assert.equal( site.payloads[ 0 ].options[ SELL_TO_OPTION ], 'specific' );
	assert.deepEqual( site.payloads[ 0 ].options[ SELL_TO_LIST_OPTION ], [ 'GB' ] );
} );

test( 'a shop that already chose its selling countries keeps them', () => {
	assert.equal( optionState( { name: SELL_TO_OPTION, value: 'specific' }, { options: { [ SELL_TO_OPTION ]: 'all_except' } } ), 'held' );
	assert.equal( optionState( { name: SELL_TO_LIST_OPTION, value: [ 'GB' ] }, { options: { [ SELL_TO_LIST_OPTION ]: [ 'GB', 'IE' ] } } ), 'held' );
	assert.equal( optionState( { name: SELL_TO_OPTION, value: 'specific' }, { options: { [ SELL_TO_OPTION ]: 'all' } } ), 'write' );
} );

test( 'a site\'s own values are kept', () => {
	const site = { options: { [ MOBILE_OPTION ]: { label: 'Phone', placeholder: '' }, [ PICKUP_LOCATIONS_OPTION ]: [ { details: 'Ring the bell' } ] }, methods: [ { id: 'flat_rate', instance: 1, title: 'Post', description: 'Our own words' } ] };
	assert.equal( optionState( { name: MOBILE_OPTION, value: { label: '', placeholder: 'Mobile' } }, site ), 'held' );
	assert.equal( optionState( { name: PICKUP_LOCATIONS_OPTION, value: [ { details: 'x' } ] }, site ), 'held' );
	assert.equal( optionState( { name: DESCRIPTIONS_OPTION, value: [ { method: null, line: 'x' } ] }, site ), 'held' );
} );

test( 'a page the step already marked takes the settings the step had not handled, once', () => {
	const site = { marker: '0'.repeat( 64 ), options: { [ SIGNUP_OPTION ]: 'no' }, methods: [ { id: 'free_shipping', instance: 2, title: 'Free', description: '' }, { id: 'local_pickup', instance: 3, title: 'Collect', description: '' } ], payloads: [] };
	const runPhp = ( php ) => {
		if ( ! php.includes( 'update_post_meta' ) ) {
			return JSON.stringify( { id: 8, marker: site.marker, options: site.options, methods: site.methods } );
		}
		site.marker = new RegExp( `'${ CHECKOUT_MARKER }', '([a-z0-9_,]*)'` ).exec( php )[ 1 ];
		const write = JSON.parse( Buffer.from( /base64_decode\( '([A-Za-z0-9+/=]+)' \)/.exec( php )[ 1 ], 'base64' ).toString( 'utf8' ) );
		site.payloads.push( write );
		site.options = { ...site.options, ...write.options };
		site.methods = site.methods.map( ( m ) => ( { ...m, description: write.methods.find?.( ( w ) => w.instance === m.instance )?.line ?? m.description } ) );
		return '{"ok":true}';
	};
	const log = [];
	assert.equal( runCheckoutOptions( { repo: REPO, client: EC, runPhp, apply: true, log: ( l ) => log.push( l ) } ), 0 );
	const [ write ] = site.payloads;
	assert.equal( write.options[ SIGNUP_OPTION ], undefined, 'turned off after its first run: kept' );
	assert.equal( write.options[ PICKUP_OPTION ].title, 'Collect in Birmingham' );
	assert.deepEqual( write.methods, [ { id: 'free_shipping', instance: 2, line: 'Royal Mail Tracked 48. Free over £75.' } ], 'the collection rate takes no delivery line' );
	assert.equal( runCheckoutOptions( { repo: REPO, client: EC, runPhp, apply: true, log: () => {} } ), 0 );
	assert.equal( site.payloads.length, 1, 'a second run writes nothing' );
} );
