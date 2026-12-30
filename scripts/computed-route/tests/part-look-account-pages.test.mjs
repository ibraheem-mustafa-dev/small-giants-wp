// The account's signed-in words, switches and places (lib/part-look-account-pages.mjs::accountPageModes) and the finders that feed them
// (data/part-locators.json `accountIn`): planted reads for the rules, planted pages in one browser for the finders. No site.
// Run: node scripts/computed-route/tools/run-tests.mjs tests/part-look-account-pages.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { joinModesAndButtons } from '../lib/fill-builtin-button.mjs';
import { accountPageModes, dateFormatOf, literal } from '../lib/part-look-account-pages.mjs';
import { partsOfView, readEmptyCard, tabRecord, viewInPage } from '../lib/part-look-signed-in.mjs';

const GROUP = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.accountIn;
const rowsOf = ( names ) => names.map( ( attr_name ) => ( { attr_name } ) );
const el = ( text, over = {} ) => ( { key: over.key ?? `k${ text }`, text, box: { x: 0, y: 0, w: 100, h: 20 }, styles: {}, ...over } );
const wide = ( parts ) => Object.fromEntries( Object.entries( parts ).map( ( [ k, v ] ) => [ k, { 1440: [].concat( v ) } ] ) );
const NAMES = [
	'strings', 'headerAccountEyebrow', 'headerAccountTitle', 'headerAccountMeta', 'headerAccountRule', 'navWidth', 'menuSidebarBorderWidth', 'menuTabRowBorderWidth', 'menuTabRowMarginBottom',
	'menuActiveIndicatorWidth', 'menuActiveIndicatorColour', 'tabHeadings', 'ordersDateFormat', 'ordersRowItemCount', 'ordersRowItemCountMany', 'ordersRowItemCountOne', 'ordersSummary',
	'ordersRowBorderColour', 'ordersRowViewIcon', 'ordersTrimZeros', 'ordersPillBackground', 'ordersPillText', 'ordersPillCompletedBackground', 'ordersPillCompletedText',
	'ordersPillProcessingBackground', 'orderStatusLabels', 'ordersEmptyState', 'ordersEmptyHeading', 'ordersEmptyText', 'ordersEmptyButtonLabel', 'wishlistEmptyHeading', 'wishlistEmptyText',
	'wishlistEmptyButtonLabel', 'wishlistCountText', 'wishlistCountOneText', 'orderDetailPlacedText', 'orderDetailTitleMarginBottom', 'orderDetailProgress', 'orderCompletedStep',
	'orderStepPlaced', 'orderStepPlacedNote', 'orderStepProcessing', 'orderStepProcessingNote', 'orderStepDispatched', 'orderStepDispatchedNote', 'orderStepDelivered', 'orderStepDeliveredNote',
	'orderDetailItems', 'orderDetailItemsHeading', 'orderDetailItemQtyFirst', 'orderDetailBoxes', 'orderDetailAddressTitle', 'orderDetailPaymentTitle', 'orderDetailTotalTitle',
	'orderDetailTotalLabel', 'orderDetailShippingLabel', 'orderDetailShippingFreeText', 'orderDetailSubtotalLabel', 'orderDetailOrderAgain', 'orderDetailOrderAgainLabel', 'orderDetailOrderAgainWhen', 'giftNote', 'giftNoteHeading', 'orderDetailHelpLabel',
	'orderDetailHelpText', 'orderDetailHelpUrl', 'orderDetailWhatsApp', 'orderDetailWhatsAppNumber', 'orderDetailWhatsAppTitle', 'orderDetailWhatsAppText', 'addressEditLabel', 'addressAddLabel', 'addressSameText',
	'addressHelperText', 'accountMobileLabel', 'accountMobileHint', 'accountMarketingOptInLabel', 'accountPasswordHelper', 'accountFieldsetBorderWidth', 'accountFieldsetPadding',
	'accountFieldsetMargin', 'accountFieldsetGap', 'accountLegendPadding', 'accountLegendMargin', 'accountLegendRuleWidth', 'accountSectionRuleColour',
	'gap', 'addressPairs', 'addressHideFields', 'addressLine1Label', 'addressLine2Label', 'addressCityLabel', 'addressSaveLabel', 'addressCancelLabel', 'accountPasswordPairs', 'accountPasswordHelperPlacement',
];
const KEYS = [ 'signOut', 'shippingAddress', 'billingAddress', 'passwordChange', 'currentPasswordLabel', 'newPasswordLabel', 'confirmPasswordLabel', 'updatePassword', 'newPasswordPlaceholder' ];
const run = ( parts, over = {} ) => accountPageModes( { reads: wide( parts ), rows: rowsOf( NAMES ), stringKeys: KEYS, ...over } );
const values = ( r ) => Object.fromEntries( r.writes.map( ( w ) => [ w.attr, w.value ] ) );
const gaps = ( r ) => r.gaps.map( ( g ) => g.setting );

test( 'a list of dates gives one PHP format, its lead words and what follows; mixed forms or a line with no date give none', () => {
	assert.equal( dateFormatOf( [ '2 October 2026', '14 August 2026' ] ).format, 'j F Y' );
	assert.equal( dateFormatOf( [ 'Placed Sat 5 Dec · 1 items', 'Placed Sat 7 Nov · 3 items' ] ).format, 'D j M' );
	assert.equal( dateFormatOf( [ 'Placed Sat 5 Dec' ] ).lead, 'Placed' );
	assert.equal( dateFormatOf( [ '05 Dec 2026' ] ).format, 'd M Y' );
	assert.equal( dateFormatOf( [ '4 May 2026', '2 October 2026' ] ).format, 'j F Y', 'May alone reads short or full, so the other month decides' );
	assert.equal( dateFormatOf( [ '2 October 2026', 'Sat 5 Dec' ] ), null );
	assert.equal( dateFormatOf( [ '2 October 2026', 'soon' ] ), null );
	assert.equal( dateFormatOf( [] ), null );
	assert.equal( literal( 'Placed on' ), '\\P\\l\\a\\c\\e\\d \\o\\n' );
} );

test( 'MUST FAIL: a date with no day is a month and a year', () => {
	assert.equal( dateFormatOf( [ 'Feb 2026', 'Jan 2026' ] ).format, 'M Y' );
	assert.equal( dateFormatOf( [ 'February 2026' ] ).format, 'F Y' );
	assert.equal( dateFormatOf( [ 'Winter 2026' ] ), null );
} );

test( 'MUST FAIL: the header\'s words carry the customer\'s own details as tokens', () => {
	const v = values( run( { 'header-title': el( 'Hello, Aisha' ), headerMeta: el( 'Signed in as a@example.com' ), detailsEmail: el( '', { value: 'a@example.com' } ), detailsGiven: el( '', { value: 'Aisha' } ), headerRule: el( '', { styles: { 'border-bottom-width': '1px' } } ) } ) );
	assert.equal( v.headerAccountTitle, 'Hello, {first_name}' );
	assert.equal( v.headerAccountMeta, 'Signed in as {email}' );
	assert.equal( v.headerAccountRule, true );
	assert.equal( values( run( { 'header-title': el( 'My account' ) } ) ).headerAccountTitle, 'My account', 'words holding none of them stay as they are' );
	assert.equal( values( run( { headerRule: el( '', { styles: { 'border-bottom-width': '0px' } } ) } ) ).headerAccountRule, undefined );
} );

test( 'MUST FAIL: the help link goes where the draft\'s goes, and one that reaches no page is named (the live page prints no link without an address)', () => {
	const link = { orderHelpLink: el( 'Message us', { href: 'Contact.dc.html' } ) };
	assert.equal( values( run( link, { linkOf: ( h ) => ( 'Contact.dc.html' === h ? '/contact/' : null ) } ) ).orderDetailHelpUrl, '/contact/' );
	assert.deepEqual( gaps( run( link, { linkOf: () => null } ) ), [ 'orderDetailHelpUrl' ] );
} );

test( 'the menu: its width and lines where it runs down the side, its lines and the space under it where it is a row, the current tab\'s line, the words after the last tab', () => {
	const nav = ( w, lines ) => el( 'Orders2 Addresses Sign out', { key: 'nav', box: { x: 0, y: 0, w, h: 50 }, styles: lines } );
	const list = ( down ) => [ { label: 'Orders', top: 0 }, { label: 'Addresses', top: down ? 60 : 0 } ];
	const heading = [ el( 'Orders', { box: { x: 0, y: 74, w: 100, h: 30 } } ) ];
	const v = values( accountPageModes( {
		rows: rowsOf( NAMES ), stringKeys: KEYS, tabs: { 1440: list( true ), 768: list( false ), 375: list( false ) },
		reads: {
			menuNav: { 1440: [ nav( 220, { 'border-left-width': '1px' } ) ], 768: [ nav( 700, { 'border-bottom-width': '1px' } ) ], 375: [ nav( 340, { 'border-bottom-width': '1px' } ) ] },
			heading: { 768: heading, 375: heading },
			menuItem: { 1440: [ el( 'Orders2' ), el( 'Addresses' ) ] },
			menuActive: { 1440: [ el( 'Orders2', { styles: { 'box-shadow': 'rgb(20, 20, 20) 2px 0px 0px 0px inset' } } ) ] },
		},
	} ) );
	assert.deepEqual( v.navWidth, { desktop: '220px' } );
	assert.deepEqual( v.menuSidebarBorderWidth, { desktop: { top: '0px', right: '0px', bottom: '0px', left: '1px' } } );
	assert.deepEqual( v.menuTabRowBorderWidth, { tablet: { top: '0px', right: '0px', bottom: '1px', left: '0px' } } );
	assert.deepEqual( v.menuTabRowMarginBottom, { tablet: '24px' } );
	assert.deepEqual( v.menuActiveIndicatorWidth, { desktop: '2px' } );
	assert.equal( v[ 'strings.signOut' ], 'Sign out' );
	const bare = values( run( { menuNav: el( 'Orders2 Addresses' ), menuItem: [ el( 'Orders2' ), el( 'Addresses' ) ], menuActive: el( 'Orders2', { styles: { 'box-shadow': 'rgb(0, 0, 0) 3px 3px 0px 0px' } } ) } ) );
	assert.equal( bare[ 'strings.signOut' ], undefined, 'negative control: nothing after the last tab' );
	assert.deepEqual( bare.menuActiveIndicatorWidth, { desktop: '0px' }, 'a drop shadow is not a line, so the block\'s own line goes' );
	assert.equal( values( run( { menuNav: el( 'Orders2' ), menuItem: [ el( 'Orders2' ), el( 'Addresses' ) ] } ) ).menuActiveIndicatorWidth, undefined, 'no current tab read, nothing said of its line' );
} );

test( 'the orders list: date format with its lead words, item counts, a typed arrow left in the words, joined rows and whole amounts', () => {
	const v = values( run( { 'order-date': [ el( 'Placed Sat 5 Dec · 1 items' ), el( 'Placed Sat 7 Nov · 3 items' ) ], 'order-view': el( 'View order →' ), 'order-total': [ el( '£248' ), el( '£129' ) ] }, { icons: { '→': 'arrow-right' } } ) );
	assert.equal( v.ordersDateFormat, '\\P\\l\\a\\c\\e\\d D j M' );
	assert.equal( v.ordersRowItemCountMany, '· {count} items' );
	assert.equal( v.ordersRowItemCountOne, '· {count} item' );
	assert.equal( v.ordersRowViewIcon, undefined, 'a typed arrow stays in the words' );
	assert.equal( v.ordersTrimZeros, true );
	assert.equal( values( run( { 'order-total': [ el( '£248' ), el( '£19.35' ) ] } ) ).ordersTrimZeros, undefined, 'an amount with pence keeps them' );
	assert.equal( values( run( { 'order-date': [ el( '5 Dec · 1 box' ), el( '7 Nov · 3 boxes' ) ] } ) ).ordersRowItemCountOne, '· {count} box', 'the draft\'s own word for one wins' );
	assert.deepEqual( gaps( run( { 'order-date': [ el( 'today' ) ] } ) ), [ 'ordersDateFormat' ] );
	assert.equal( values( run( { ordersListGround: el( '', { styles: { 'background-color': 'rgb(230, 225, 218)' } } ) } ) ).ordersRowBorderColour, 'rgb(230, 225, 218)' );
} );

const badge = ( text, bg ) => el( text, { styles: { 'background-color': bg, color: 'rgb(1, 1, 1)' } } );
const STEPS5 = [ 'Placed', 'Checked', 'Making', 'Posted', 'Delivered' ].map( ( t ) => el( t ) );

test( 'MUST FAIL: badges drawn apart are told by their place in the steps: an earlier step is an order in progress, the last a finished one', () => {
	const r = run( { ordersPill: [ badge( 'Making', 'rgb(9, 9, 9)' ), badge( 'Delivered', 'rgb(5, 5, 5)' ), badge( 'Collected', 'rgb(5, 5, 5)' ) ], orderStepLabel: STEPS5 } );
	const v = values( r );
	assert.equal( v.ordersPillBackground, 'rgb(9, 9, 9)' );
	assert.equal( v.ordersPillCompletedBackground, 'rgb(5, 5, 5)' );
	assert.deepEqual( v.orderStatusLabels, { completed: 'Delivered' }, 'a step between the stages is not every processing order\'s word' );
	assert.ok( gaps( r ).includes( 'orderStatusLabels' ) );
	assert.equal( values( run( { ordersPill: [ badge( 'Delivered', 'rgb(5, 5, 5)' ), badge( 'Making', 'rgb(9, 9, 9)' ) ], orderStepLabel: STEPS5 } ) ).ordersPillBackground, 'rgb(9, 9, 9)', 'whatever order the list shows them in' );
	const four = run( { ordersPill: [ badge( 'Baking', 'rgb(9, 9, 9)' ), badge( 'With you', 'rgb(5, 5, 5)' ) ], orderStepLabel: [ 'Placed', 'Baking', 'Posted', 'With you' ].map( ( t ) => el( t ) ) } );
	assert.deepEqual( values( four ).orderStatusLabels, { processing: 'Baking', completed: 'With you' } );
	assert.equal( values( run( { ordersPill: [ badge( 'Making', 'rgb(9, 9, 9)' ), badge( 'Delivered', 'rgb(9, 9, 9)' ) ], orderStepLabel: STEPS5 } ) ).orderStatusLabels, undefined, 'negative control: badges painted alike are one look' );
	assert.deepEqual( gaps( run( { ordersPill: [ badge( 'A', 'rgb(9, 9, 9)' ), badge( 'B', 'rgb(5, 5, 5)' ) ] } ) ), [ 'ordersPillBackground' ] );
} );

test( 'MUST FAIL: with the draft\'s own status table, its colours paint the two statuses, and a completed order stands on the step its word names', () => {
	const table = [ { label: 'Baking soon', colour: '#F9CF6E' }, { label: 'Posted', colour: '#FCEBBE' }, { label: 'Delivered', colour: '#FFFFFF' } ];
	const orderStepLabel = [ 'Order placed', 'Baking', 'Posted', 'With you' ].map( ( t ) => el( t ) );
	const v = values( run( { orderStepLabel }, { statusTable: table } ) );
	assert.equal( v.ordersPillProcessingBackground, '#F9CF6E' );
	assert.equal( v.ordersPillCompletedBackground, '#FCEBBE' );
	assert.equal( v.orderCompletedStep, 'dispatched' );
	const last = values( run( { orderStepLabel }, { statusTable: [ table[ 0 ], { label: 'With you' } ] } ) );
	assert.equal( last.orderCompletedStep, undefined, 'a completed order on the last step is the block\'s default' );
} );

test( 'MUST FAIL: a step no order can reach is saved empty, and a shop whose finished orders stand on the last step keeps it', () => {
	const step = ( i ) => el( '', { key: `s${ i }` } );
	const inStep = ( i, text ) => el( text, { key: `s${ i }>x:${ text }` } );
	const parts = { orderStep: [ 0, 1, 2, 3 ].map( step ), orderStepLabel: [ inStep( 0, 'Placed' ), inStep( 1, 'Baking' ), inStep( 2, 'Posted' ), inStep( 3, 'With you' ) ], orderStepNote: [ inStep( 2, 'Link by email' ), inStep( 3, 'Delivered' ) ] };
	const posted = values( run( parts, { statusTable: [ { label: 'Baking', colour: '#F9CF6E' }, { label: 'Posted', colour: '#FCEBBE' } ] } ) );
	assert.equal( posted.orderStepDelivered, '' );
	assert.equal( posted.orderStepDeliveredNote, undefined );
	assert.equal( posted.orderStepDispatched, 'Posted' );
	assert.equal( posted.orderStepDispatchedNote, 'Link by email' );
	const reached = values( run( parts, { statusTable: [ { label: 'Baking', colour: '#F9CF6E' }, { label: 'With you', colour: '#FCEBBE' } ] } ) );
	assert.equal( reached.orderStepDelivered, 'With you' );
	assert.equal( reached.orderStepDeliveredNote, 'Delivered' );
} );

test( 'MUST FAIL: each step\'s words go to its stage; more steps than stages leave the middle as a gap; a date of its own is a gap', () => {
	const step = ( i ) => el( '', { key: `s${ i }` } );
	const inStep = ( i, text ) => el( text, { key: `s${ i }>x:${ text }` } );
	const four = run( { orderStep: [ 0, 1, 2, 3 ].map( step ), orderStepLabel: [ inStep( 0, 'Placed' ), inStep( 1, 'Baking' ), inStep( 2, 'Posted' ), inStep( 3, 'With you' ) ], orderStepNote: [ inStep( 0, 'Sat 5 Dec' ), inStep( 1, 'Mon 7 Dec' ), inStep( 2, 'Link by email' ) ] } );
	const v = values( four );
	assert.deepEqual( [ v.orderStepPlaced, v.orderStepProcessing, v.orderStepDispatched, v.orderStepDelivered ], [ 'Placed', 'Baking', 'Posted', 'With you' ] );
	assert.equal( v.orderStepPlacedNote, '{date}' );
	assert.equal( v.orderStepDispatchedNote, 'Link by email' );
	assert.equal( v.orderStepDeliveredNote, undefined );
	assert.deepEqual( gaps( four ), [ 'orderStepProcessingNote' ] );
	const five = run( { orderStep: [ 0, 1, 2, 3, 4 ].map( step ), orderStepLabel: STEPS5 } );
	const w = values( five );
	assert.deepEqual( [ w.orderStepPlaced, w.orderStepProcessing, w.orderStepDispatched, w.orderStepDelivered ], [ 'Placed', undefined, 'Posted', 'Delivered' ] );
	assert.deepEqual( gaps( five ), [ 'orderStepProcessing' ] );
	assert.deepEqual( gaps( run( { orderStep: [ step( 0 ), step( 1 ) ], orderStepLabel: [ el( 'In' ), el( 'Out' ) ] } ) ), [ 'orderStepPlaced' ] );
} );

test( 'the order page: the placed line with its date and delivery method, fee rows, the order\'s button, help line and chat panel', () => {
	const v = values( run( {
		'order-date': [ el( 'Placed Sat 5 Dec' ) ], 'order-number': [ el( 'EC-10' ) ],
		'od-title': el( 'Order', { box: { x: 0, y: 0, w: 100, h: 30 } } ), orderDetailPlacedLine: el( 'Placed Sat 5 Dec · Royal Mail', { box: { x: 0, y: 36, w: 100, h: 20 } } ),
		orderFeeRow: [ el( '', { key: 'a' } ), el( '', { key: 'b' } ) ],
		orderFeeLabel: [ el( 'Subtotal', { key: 'a>0' } ), el( 'Delivery', { key: 'b>0' } ) ],
		orderFeeValue: [ el( '£248', { key: 'a>1' } ), el( 'Free', { key: 'b>1' } ) ],
		orderAgain: el( 'Order this again', { always: true } ), giftNoteCard: el( 'A note Dear you' ), giftNoteTitle: el( 'A note' ), orderHelpLink: el( 'Something not right? Message us' ),
		orderChatLink: el( '', { href: 'https://wa.me/441234567' } ), orderDetailChatText: el( 'Questions? Message me with EC-10 now.' ), orderChatSub: el( 'Message me with EC-10 now.' ),
		orderItem: el( '' ), orderItemName: [ el( '1 × Cake' ), el( '2 × Pie' ) ],
	} ) );
	assert.equal( v.orderDetailPlacedText, '{date} · {method}', 'the lead is in the date format already' );
	assert.deepEqual( v.orderDetailTitleMarginBottom, { desktop: '6px' } );
	assert.deepEqual( [ v.orderDetailSubtotalLabel, v.orderDetailShippingLabel, v.orderDetailShippingFreeText ], [ 'Subtotal', 'Delivery', 'Free' ] );
	assert.deepEqual( [ v.orderDetailOrderAgain, v.orderDetailOrderAgainLabel ], [ true, 'Order this again' ] );
	assert.equal( v.orderDetailOrderAgainWhen, 'paid', 'a button on every order is offered before an order is complete' );
	assert.equal( values( run( { orderAgain: el( 'Order this again' ) } ) ).orderDetailOrderAgainWhen, undefined, 'a button some orders draw keeps the default' );
	assert.deepEqual( [ v.giftNote, v.giftNoteHeading ], [ true, 'A note' ] );
	assert.equal( values( run( {} ) ).giftNote, undefined, 'a draft with no note writes no switch' );
	assert.deepEqual( [ v.orderDetailHelpText, v.orderDetailHelpLabel ], [ undefined, 'Something not right? Message us' ], 'a question inside the link is the link\'s own words' );
	assert.deepEqual( [ v.orderDetailWhatsAppNumber, v.orderDetailWhatsAppTitle, v.orderDetailWhatsAppText ], [ '441234567', 'Questions?', 'Message me with {order} now.' ] );
	assert.equal( v.orderDetailItemQtyFirst, true );
	assert.equal( values( run( { 'order-date': [ el( '5 Dec 2026' ) ], orderDetailPlacedLine: el( 'Placed 5 Dec 2026' ) } ) ).orderDetailPlacedText, 'Placed {date}', 'a list whose dates carry no lead leaves it in the line' );
	assert.deepEqual( gaps( run( { orderFeeRow: el( '', { key: 'a' } ), orderFeeLabel: el( 'Delivery', { key: 'a>0' } ), orderFeeValue: el( '£3.50', { key: 'a>1' } ) } ) ), [ 'orderDetailShippingLabel' ], 'a lone row holding an amount may be either' );
	assert.deepEqual( gaps( run( { orderChatLink: el( '', { href: '/contact' } ) } ) ), [ 'orderDetailWhatsApp' ] );
} );

test( 'the address cards\' words and the details form\'s: a title only where it shares a row with its link, Add and its line from the empty card, the hint taken off the mobile label', () => {
	const v = values( run( {
		addressCard: [ el( '', { key: 'c0' } ), el( '', { key: 'c1' } ) ],
		addressEditLink: [ el( 'Edit', { key: 'c0>b' } ), el( 'Add', { key: 'c1>b' } ) ],
		addressTitleRow: [ el( '', { key: 'c0>r' } ), el( '', { key: 'c1>r' } ) ],
		addressTitle: [ el( 'Delivery address', { key: 'c0>t' } ), el( 'Billing address', { key: 'c1>t' } ) ],
		addressText: [ el( '14 Larch Grove', { key: 'c0>p' } ), el( 'Same as delivery', { key: 'c1>p' } ) ],
		detailsPhoneLabel: el( 'Mobile For updates' ), mobileHint: el( 'For updates' ),
	} ) );
	assert.deepEqual( [ v.addressEditLabel, v.addressAddLabel, v.addressSameText ], [ 'Edit', 'Add', 'Same as delivery' ] );
	assert.deepEqual( [ v[ 'strings.shippingAddress' ], v[ 'strings.billingAddress' ] ], [ 'Delivery address', 'Billing address' ] );
	assert.deepEqual( [ v.accountMobileLabel, v.accountMobileHint ], [ 'Mobile', 'For updates' ] );
	const named = values( run( { addressCard: el( '', { key: 'c0' } ), addressTitle: el( 'Aisha Khan', { key: 'c0>t' } ), addressEditLink: el( 'Edit', { key: 'c0>b' } ) } ) );
	assert.equal( named[ 'strings.shippingAddress' ], undefined, 'negative control: a card headed by the customer\'s name states no title' );
	assert.equal( named.addressAddLabel, undefined );
	const started = { addressCard: el( '', { key: 'c0' } ), addressEditLink: el( 'Edit', { key: 'c0>b' } ), addressAdd: el( '+ Add an address' ) };
	assert.equal( values( run( started ) ).addressAddLabel, 'Add an address', 'the words of the card that starts a new address, without its plus' );
} );

test( 'the password group: its line and spaces go to the legend, the space round it less the form\'s own row gap to the fieldset', () => {
	const v = values( run( {
		accountSectionRule: el( '', { styles: { 'border-top-width': '1px', 'padding-top': '24px', 'row-gap': '12px', 'border-top-color': 'rgb(2, 2, 2)' } } ),
		detailsFormBox: el( '', { styles: { 'row-gap': '28px' } } ), accountForm: el( '', { styles: { 'row-gap': '12px' } } ),
	} ) );
	assert.deepEqual( v.accountFieldsetMargin.desktop, { top: '16px', right: '0px', bottom: '16px', left: '0px' } );
	assert.equal( v.accountLegendPadding.desktop.top, '24px' );
	assert.equal( v.accountLegendMargin.desktop.bottom, '12px' );
	assert.deepEqual( v.accountLegendRuleWidth, { desktop: '1px' } );
	assert.equal( v.accountSectionRuleColour, 'rgb(2, 2, 2)' );
	assert.equal( values( run( { detailsFormBox: el( '' ) } ) ).accountFieldsetMargin, undefined );
} );

test( 'MUST FAIL: the empty orders and saved lists give their own words, and the orders card is switched on; a count gives its word for one and many', () => {
	const tabs = { 1440: [ { label: 'Plans', parts: [], empty: [ 'x', 'y', 'z' ] }, { label: 'Orders', parts: [ 'ordersRows' ], empty: [ 'No orders yet.', 'They show here.', 'Shop' ] }, { label: 'Wishlist', parts: [], list: true, empty: [ 'Nothing saved.', 'Tap the heart.', 'Browse' ] } ] };
	const v = values( run( { savedCount: el( '0 frames' ) }, { tabs } ) );
	assert.deepEqual( [ v.ordersEmptyState, v.ordersEmptyHeading, v.ordersEmptyText, v.ordersEmptyButtonLabel ], [ true, 'No orders yet.', 'They show here.', 'Shop' ] );
	assert.deepEqual( [ v.wishlistEmptyHeading, v.wishlistEmptyText, v.wishlistEmptyButtonLabel ], [ 'Nothing saved.', 'Tap the heart.', 'Browse' ] );
	assert.deepEqual( [ v.wishlistCountText, v.wishlistCountOneText ], [ '{count} frames', '{count} frame' ] );
	const saved = values( run( {}, { tabs: { 1440: [ tabs[ 1440 ][ 2 ] ] } } ) );
	assert.deepEqual( [ saved.ordersEmptyState, saved.wishlistEmptyHeading ], [ undefined, 'Nothing saved.' ], 'a saved list alone says nothing of the orders card' );
	const none = values( run( { savedCount: el( 'Your list' ) }, { tabs: { 1440: [ { label: 'Orders', parts: [ 'ordersRows' ] } ] } } ) );
	assert.equal( none.ordersEmptyState, undefined );
	assert.equal( none.wishlistCountText, undefined );
} );

test( 'MUST FAIL: a saved view that draws each product with its own card takes the product cards, with the line it writes under them', () => {
	const tab = { label: 'Wishlist', parts: [], list: true, empty: [ 'Nothing saved.', 'Tap the heart.', 'Browse' ] };
	const more = { rows: rowsOf( [ ...NAMES, 'wishlistLayout' ] ), stringKeys: [ ...KEYS, 'savedItemsHint' ] };
	const v = values( run( {}, { ...more, tabs: { 1440: [ { ...tab, hint: 'Tap the heart to take it off.' } ] } } ) );
	assert.deepEqual( [ v.wishlistLayout, v['strings.savedItemsHint'] ], [ 'product-cards', 'Tap the heart to take it off.' ] );
	const bare = values( run( {}, { ...more, tabs: { 1440: [ tab ] } } ) );
	assert.deepEqual( [ bare.wishlistLayout, bare['strings.savedItemsHint'] ], [ 'product-cards', undefined ] );
	const rows = values( run( {}, { ...more, tabs: { 1440: [ { ...tab, list: false } ] } } ) );
	assert.equal( rows.wishlistLayout, undefined, 'a list drawn without the draft\'s card keeps the block\'s own layout' );
} );

test( 'a setting the database does not hold, or a wording key the block does not know, is a gap and never a write', () => {
	const r = accountPageModes( { rows: rowsOf( [ 'strings' ] ), stringKeys: [], reads: wide( { headerRule: el( '', { styles: { 'border-bottom-width': '1px' } } ), accountSection: el( 'Password' ) } ) } );
	assert.deepEqual( r.writes, [] );
	assert.deepEqual( gaps( r ), [ 'headerAccountRule', 'strings.passwordChange' ] );
} );

test( 'MUST FAIL: a setting a mode decides replaces the plain look reading of it and its note that the copies disagree; a site option replaces nothing', () => {
	const build = { writes: [ { attr: 'a', value: 1 }, { attr: 'b', value: 2 } ], conflicts: [ { attr: 'a' }, { attr: 'b' } ], gaps: [], settings: {}, counts: {} };
	joinModesAndButtons( { build, modes: { writes: [ { attr: 'a', value: 9 }, { attr: 'b', value: 8, siteOption: true } ], gaps: [], settings: {} }, buttons: () => null } );
	assert.deepEqual( build.writes.map( ( w ) => w.value ), [ 2, 9, 8 ] );
	assert.deepEqual( build.conflicts, [ { attr: 'b' } ] );
	assert.equal( build.counts.conflicts, 1 );
} );

let browser;
let tab;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	tab = await ( await browser.newContext( { viewport: { width: 1200, height: 900 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );
const MENU = '<nav style="width:220px"><button aria-current="page"><span>One</span></button><button><span>Two</span></button><button><span>Three</span></button></nav>';
const page = ( content, head = '' ) => `<!doctype html><body style="margin:0;font:16px sans-serif"><main>${ head }<div style="display:grid;grid-template-columns:220px 1fr">${ MENU }<div>${ content }</div></div></main></body>`;
async function locate( html, view = 'tab' ) {
	await tab.setContent( html );
	return tab.evaluate( findPartsInPage, { spec: { anchors: GROUP.anchors, parts: GROUP.parts }, names: partsOfView( GROUP.parts, view ), props: READ_PROPS, pages: {} } );
}
const said = ( l = [] ) => l.map( ( i ) => i.text );
const BOX = 'background:#fff;border:1px solid #E6E1DA;padding:20px';

test( 'MUST FAIL: the account header above the menu: its small line, title, customer line and the line under it', async () => {
	const head = '<div style="display:flex;border-bottom:1px solid #E6E1DA"><div><p>My account</p><h1>Hello, <span>Aisha</span></h1></div><p>Signed in as <span>a@example.com</span></p></div>';
	const r = await locate( page( '<h2>Orders</h2>', head ) );
	assert.deepEqual( said( r[ 'header-eyebrow' ] ), [ 'My account' ] );
	assert.deepEqual( said( r[ 'header-title' ] ), [ 'Hello, Aisha' ] );
	assert.deepEqual( said( r.headerMeta ), [ 'Signed in as a@example.com' ] );
	assert.equal( r.headerRule.length, 1 );
	const band = await locate( page( '<h2>Orders</h2>', `<section>${ head }</section>` ) );
	assert.deepEqual( band[ 'header-title' ], [], 'negative control: a band across the page is a block of its own' );
} );

const ROW = ( no, word, total ) => `<button style="display:grid;${ BOX }"><span><span>${ no }</span><span><span>2 October 2026</span></span></span><span>Some frames, with lenses</span><span style="background:#EFEAE2;padding:5px 9px">${ word }</span><span><span>${ total }</span></span></button>`;

test( 'MUST FAIL: joined order rows: the bare date, the square badge, the line naming what was bought, and the list\'s own ground', async () => {
	const list = ( style ) => page( `<h2>Orders</h2><div style="display:flex;flex-direction:column;${ style }">${ ROW( 'EC-1', 'Making', '£248' ) }${ ROW( 'EC-2', 'Done', '£129' ) }</div>` );
	const r = await locate( list( 'gap:1px;background:#E6E1DA' ) );
	assert.deepEqual( said( r[ 'order-date' ] ), [ '2 October 2026', '2 October 2026' ] );
	assert.deepEqual( said( r[ 'order-status' ] ), [ 'Making', 'Done' ] );
	assert.deepEqual( said( r[ 'order-summary' ] ), [ 'Some frames, with lenses', 'Some frames, with lenses' ] );
	assert.equal( r.ordersListGround.length, 1 );
	assert.equal( r.ordersRowsList.length, 0 );
	const apart = await locate( list( 'gap:20px' ) );
	assert.equal( apart.ordersListGround.length, 0, 'negative control: separate cards stand on no ground' );
	assert.equal( apart.ordersRowsList.length, 1 );
} );

const EMPTY = `<div style="${ BOX };text-align:center"><div>Nothing saved yet.</div><p>Tap the heart.</p><button style="min-height:52px">Shop</button></div>`;

test( 'MUST FAIL: the empty list\'s card, its title, line and button, and the count beside the heading; an address card is not one', async () => {
	const r = await locate( page( `<div><div style="display:flex"><h2>Wishlist</h2><span><span>0 frames</span></span></div>${ EMPTY }</div>` ) );
	assert.equal( r.ordersEmpty.length, 1 );
	assert.deepEqual( said( r.ordersEmptyTitle ), [ 'Nothing saved yet.' ] );
	assert.deepEqual( said( r.ordersEmptyTextType ), [ 'Tap the heart.' ] );
	assert.deepEqual( said( r[ 'empty-state' ] ), [ 'Shop' ] );
	assert.deepEqual( said( r.savedCount ), [ '0 frames' ] );
	const card = `<div style="${ BOX }"><b>A Person</b><span>1 Lane</span><div><button>Edit</button><button>Remove</button></div></div>`;
	assert.deepEqual( ( await locate( page( `<h2>Addresses</h2><div style="display:grid">${ card }${ card }</div>` ) ) ).ordersEmpty, [] );
} );

const STEPS = ( n ) => `<div style="display:flex">${ [ ...'abcde' ].slice( 0, n ).map( ( c ) => `<div><b>Step ${ c }</b><span>note ${ c }</span></div>` ).join( '' ) }</div>`;
const ITEM = ( name ) => `<div style="display:grid"><span style="display:block;width:60px;height:60px;background-image:url(data:image/gif;base64,R0lGODlhAQABAAAAACw=)"></span><div><div>${ name }</div><div>Black</div></div><span>£10</span></div>`;

test( 'MUST FAIL: the order page: steps with their notes, items, fee rows, the total, the address and payment boxes; a pair of panels is not a row of steps', async () => {
	const body = ( steps ) => page( `<button>All orders</button><div><h2>Order EC-1</h2><span style="background:#EFEAE2">Making</span></div><p>Placed 2 October 2026</p>${ steps }<div style="${ BOX }">${ ITEM( 'Frame' ) }${ ITEM( 'Case' ) }</div><div style="display:grid"><div style="${ BOX }"><div>Delivery address</div><p>1 Lane Town</p></div><div style="${ BOX }"><div>Payment</div><p>Visa ending four</p></div><div style="${ BOX }"><div>Total</div><div><span>Subtotal</span><span>£20</span></div><div><span>Delivery</span><span>Free</span></div><div style="border-top:1px solid #000"><span>Paid</span><span>£20</span></div></div></div>` );
	const r = await locate( body( STEPS( 4 ) ), 'detail' );
	assert.deepEqual( said( r.orderStepLabel ), [ 'Step a', 'Step b', 'Step c', 'Step d' ] );
	assert.deepEqual( said( r.orderStepNote ), [ 'note a', 'note b', 'note c', 'note d' ] );
	assert.deepEqual( said( r.orderItemName ), [ 'Frame', 'Case' ] );
	assert.deepEqual( said( r.orderDetailItemMeta ), [ 'Black', 'Black' ] );
	assert.deepEqual( said( r.orderFeeLabel ), [ 'Subtotal', 'Delivery' ] );
	assert.deepEqual( said( r.orderFeeValue ), [ '£20', 'Free' ] );
	assert.deepEqual( said( r.orderTotalLabel ), [ 'Paid' ] );
	assert.deepEqual( said( r.orderAddressTitle ), [ 'Delivery address' ] );
	assert.deepEqual( said( r.orderPaymentTitle ), [ 'Payment' ] );
	assert.deepEqual( said( r.orderDetailLastBoxTitle ), [ 'Total' ] );
	assert.deepEqual( said( r.orderDetailText ), [ '1 Lane Town' ] );
	assert.deepEqual( ( await locate( body( STEPS( 2 ) ), 'detail' ) ).orderStep, [] );
} );

test( 'MUST FAIL: the order page\'s boxes of plain words and the box the total row stands in are read apart, each from its own box', async () => {
	const plain = `<div style="${ BOX }"><div>Delivery address</div><p>1 Lane Town</p></div><div style="${ BOX }"><div>Payment</div><p>Visa ending four</p></div>`;
	const totals = `<div style="${ BOX };font-size:14px;color:#5E584F"><div>Total</div><div><span>Subtotal</span><span>\u00a320</span></div><div><span>Delivery</span><span>Free</span></div><div style="border-top:1px solid #000"><span>Paid</span><span>\u00a320</span></div></div>`;
	const r = await locate( page( `<button>All orders</button><div><h2>Order EC-1</h2><span style="background:#EFEAE2">Making</span></div><p>Placed 2 October 2026</p>${ STEPS( 4 ) }<div style="${ BOX }">${ ITEM( 'Frame' ) }${ ITEM( 'Case' ) }</div><div style="display:grid">${ plain }${ totals }</div>` ), 'detail' );
	assert.deepEqual( said( r.orderDetailBox ).map( ( s ) => s.slice( 0, 7 ) ), [ 'Deliver', 'Payment' ], 'the plain boxes only' );
	assert.equal( r.orderDetailTotalBox?.length, 1 );
	assert.match( said( r.orderDetailTotalBox )[ 0 ], /^TotalSubtotal/i );
	assert.equal( r.orderDetailTotalBox[ 0 ].styles[ 'font-size' ], '14px' );
	assert.equal( r.orderDetailBox[ 0 ].styles[ 'font-size' ], '16px' );
} );

test( 'MUST FAIL: what a view says while empty is read from its template\'s branch, drawn or not; words the draft fills in, a list or a second button make it none', async () => {
	const say = async ( branch ) => {
		await tab.setContent( '<main><nav><button>a</button></nav><div><div data-dc-tpl="1">Orders</div></div></main>' );
		await tab.evaluate( ( b ) => {
			window.__dcRootName = () => 'R';
			window.__dcAnnotatedTemplate = () => `<div data-dc-tpl="1"><h2 data-dc-tpl="2">Orders</h2>${ b }</div>`;
		}, branch );
		return ( await tab.evaluate( viewInPage ) ).empty;
	};
	const card = ( words, more = '' ) => `<sc-if value="{{ none }}"><div><div>${ words }</div><p>They show  here.</p><button>Shop</button>${ more }</div></sc-if>`;
	assert.deepEqual( await say( card( 'No orders yet.' ) ), [ 'No orders yet.', 'They show here.', 'Shop' ] );
	assert.equal( await say( card( 'No {{ what }} yet.' ) ), null );
	assert.equal( await say( card( 'No orders yet.', '<a>Help</a>' ) ), null );
	assert.equal( await say( card( 'No orders yet.', '<input>' ) ), null );
	assert.equal( await say( '' ), null );
	assert.deepEqual( await say( '<sc-if value="{{ none }}"><div><p>No orders yet.</p><button>Shop</button></div></sc-if>' ), [ '', 'No orders yet.', 'Shop' ], 'one line alone is the line, not a heading' );
	assert.equal( await say( '<sc-if value="{{ none }}"><div><button>Shop</button><p>No orders yet.</p></div></sc-if>' ), null, 'words after the button are no such card' );
	assert.deepEqual( tabRecord( {}, false, [ 'x' ] ).empty, [ 'x' ] );
	assert.equal( 'empty' in tabRecord( {}, false, null ), false );
} );

test( 'MUST FAIL: the one line of words beside a list of the draft\'s own cards is the hint; the empty view\'s line, filled-in words and a list with no such line give none', async () => {
	const hint = async ( inside, none = '' ) => {
		await tab.setContent( '<main><nav><button>a</button></nav><div><div data-dc-tpl="1">Saved</div></div></main>' );
		await tab.evaluate( ( b ) => {
			window.__dcRootName = () => 'R';
			window.__dcAnnotatedTemplate = () => `<div data-dc-tpl="1">${ b }</div>`;
		}, `<sc-if value="{{ some }}"><div><sc-for><dc-import name="Tile"></dc-import></sc-for></div>${ inside }</sc-if>${ none }` );
		return ( await tab.evaluate( viewInPage ) ).hint;
	};
	assert.equal( await hint( '<p>Press  the star to remove it.</p>', '<sc-if value="{{ none }}"><p>Press a star to keep one.</p></sc-if>' ), 'Press the star to remove it.' );
	assert.equal( await hint( '<p>{{ n }} kept.</p>' ), undefined );
	assert.equal( await hint( '' ), undefined );
	assert.equal( tabRecord( {}, true, null, false, 'x' ).hint, 'x' );
	assert.equal( 'hint' in tabRecord( {}, true ), false );
} );

test( 'MUST FAIL: the card a list gives way to is put beside the list as the template writes it, and taken away again', async () => {
	const open = async ( branch ) => {
		await tab.setContent( '<main><nav><button>a</button></nav><div data-dc-tpl="1">Orders</div></main>' );
		await tab.evaluate( ( b ) => {
			window.__dcRootName = () => 'R';
			window.__dcAnnotatedTemplate = () => `<div data-dc-tpl="1">${ b }</div>`;
		}, branch );
		return tab.evaluate( viewInPage, { show: 'on' } );
	};
	const drawn = () => tab.evaluate( () => [ ...document.querySelectorAll( '[data-dc-tpl="7"]' ) ].map( ( e ) => e.textContent ) );
	const card = ( style ) => `<sc-if value="{{ none }}"><div data-dc-tpl="7" style="${ style }"><p>No orders yet.</p><button onclick="{{ go }}">Shop</button></div></sc-if>`;
	assert.deepEqual( await open( card( 'padding:8px' ) ), { tpl: '7', host: null } );
	assert.deepEqual( await drawn(), [ 'No orders yet.Shop' ] );
	assert.equal( await tab.evaluate( viewInPage, { show: 'off' } ), null );
	assert.deepEqual( await drawn(), [] );
	assert.equal( await open( card( 'padding:{{ pad }}' ) ), null, 'a look the draft fills in cannot be read from its template' );
	assert.deepEqual( await drawn(), [] );
	assert.equal( await open( '' ), null );
} );

test( 'MUST FAIL: a view whose heading and cards stand straight in the content has its empty card beside them, in the branch that holds them', async () => {
	await tab.setContent( '<main><nav><button>a</button></nav><div data-dc-tpl="1"><h2 data-dc-tpl="2">Orders</h2><div data-dc-tpl="3">MM-1</div></div></main>' );
	await tab.evaluate( () => {
		window.__dcRootName = () => 'R';
		const none = ( words, n ) => `<sc-if value="{{ none }}"><div data-dc-tpl="${ n }">${ words } <a>Shop</a></div></sc-if>`;
		window.__dcAnnotatedTemplate = () => `<div data-dc-tpl="1"><sc-if value="{{ a }}"><h2 data-dc-tpl="2">Orders</h2><sc-for><div data-dc-tpl="3">{{ no }}</div></sc-for>${ none( 'No orders yet.', 7 ) }</sc-if><sc-if value="{{ b }}"><h2 data-dc-tpl="4">Saved</h2>${ none( 'Nothing saved.', 8 ) }</sc-if></div>`;
	} );
	assert.deepEqual( ( await tab.evaluate( viewInPage ) ).empty, [ '', 'No orders yet.', 'Shop' ], 'this view\'s card, not the other view\'s' );
	assert.deepEqual( await tab.evaluate( viewInPage, { show: 'on' } ), { tpl: '7', host: null } );
	await tab.evaluate( viewInPage, { show: 'off' } );
	assert.equal( await tab.evaluate( () => document.querySelectorAll( '[data-dc-tpl="7"]' ).length ), 0 );
} );

test( 'MUST FAIL: the empty card is read in the tab that has one, with the parts inside it, only where no tab drew it', async () => {
	const run1 = async ( over = {} ) => {
		const did = [];
		const ok = await readEmptyCard( {
			card: 'none', parts: { none: {}, words: { sameViewAs: 'none' }, rows: {} }, filled: {}, tabs: [ { empty: null }, { empty: [ 'a', 'b', 'c' ] } ],
			open: async ( i ) => did.push( `open ${ i }` ), show: async ( on ) => ( did.push( `show ${ on }` ), on ? { tpl: '7' } : null ), read: async ( view, names, at ) => did.push( `${ view } ${ names } ${ at.tpl }` ), ...over,
		} );
		return [ ok, did ];
	};
	assert.deepEqual( await run1(), [ true, [ 'open 1', 'show true', 'empty none,words 7', 'show false' ] ] );
	assert.deepEqual( await run1( { filled: { none: 'tab 2' } } ), [ false, [] ], 'a tab drew it already' );
	assert.equal( ( await run1( { filled: { none: 'empty' } } ) )[ 0 ], true, 'the next width reads it again' );
	assert.deepEqual( await run1( { tabs: [ { empty: null } ] } ), [ false, [] ] );
	assert.deepEqual( await run1( { card: null } ), [ false, [] ] );
	const bare = await run1( { show: async () => null } );
	assert.deepEqual( bare, [ false, [ 'open 1' ] ], 'a card that cannot be shown is not read' );
} );

test( 'a password card with no line of its own: the spaces under its heading and between its boxes', () => {
	const at = ( x, y, w, h ) => el( '', { box: { x, y, w, h } } );
	const card = ( over ) => values( run( { detailsFormBox: at( 0, 0, 600, 400 ), accountSection: at( 28, 28, 200, 26 ), detailsCurrentLabel: at( 28, 72, 260, 76 ), detailsNewLabel: at( 306, 72, 260, 76 ), ...over } ) );
	assert.equal( card( {} ).accountLegendMargin.desktop.bottom, '18px' );
	assert.deepEqual( card( {} ).accountFieldsetGap, { desktop: '18px' } );
	assert.deepEqual( card( { detailsNewLabel: at( 28, 164, 260, 76 ) } ).accountFieldsetGap, { desktop: '16px' }, 'boxes under one another' );
	assert.equal( card( { detailsCurrentLabel: at( 300, 28, 260, 76 ) } ).accountLegendMargin, undefined, 'a heading beside its boxes has no space under it' );
	assert.equal( card( { accountSectionRule: at( 0, 0, 600, 1 ) } ).accountFieldsetGap, undefined, 'a group with a line is read by its line' );
} );

test( 'the space between the menu and the view beside it', () => {
	const at = ( x ) => values( run( { menuNav: el( 'Orders Addresses', { box: { x: 0, y: 0, w: 220, h: 300 } } ), menuItem: [ el( 'Orders' ), el( 'Addresses' ) ], accountContent: el( '', { box: { x, y: 0, w: 700, h: 900 } } ) }, { tabs: { 1440: [ { label: 'Orders', top: 0 }, { label: 'Addresses', top: 60 } ] } } ) ).gap;
	assert.deepEqual( at( 268 ), { desktop: '48px' } );
	assert.equal( at( 0 ), undefined, 'a view under the menu states no space beside it' );
} );

const field = ( label, x, y ) => el( label, { box: { x, y, w: 200, h: 60 } } );
const ADDRESS = { addressCard: el( 'Delivery' ), addressFullNameField: field( 'Full name', 0, 0 ), addressLine1Field: field( 'Address line 1', 0, 80 ), addressLine2Field: field( 'Address line 2 (optional)', 0, 160 ), addressTownField: field( 'Town or city', 0, 240 ), addressPostcodeField: field( 'Postcode', 216, 240 ), addressSaveButton: el( 'Save address' ), addressCancel: el( 'Cancel' ) };
test( 'the address form: its words, the fields that share a row, the fields the draft does not ask for; the country is never one', () => {
	const r = run( ADDRESS );
	const v = values( r );
	assert.equal( v.addressPairs, 'city, postcode' );
	assert.equal( v.addressHideFields, 'company, state, phone' );
	assert.equal( v.addressLine1Label, 'Address line 1' );
	assert.equal( v.addressCityLabel, 'Town or city' );
	assert.equal( v.addressSaveLabel, 'Save address' );
	assert.equal( v.addressCancelLabel, 'Cancel' );
	assert.ok( r.gaps.some( ( g ) => /whole name in one field/.test( g.what ) ) );
	const all = values( run( { ...ADDRESS, addressFirstField: field( 'First', 0, 0 ), addressPostcodeField: field( 'Postcode', 0, 320 ), addressCompanyField: field( 'Company', 0, 400 ), addressCountyField: field( 'County', 0, 480 ), addressPhoneField: field( 'Phone', 0, 560 ) } ) );
	assert.equal( all.addressPairs, undefined );
	assert.equal( all.addressHideFields, undefined );
	assert.equal( values( run( { addressCard: el( 'Delivery' ) } ) ).addressHideFields, undefined, 'a form the read never opened hides nothing' );
} );

test( 'the words inside the empty new password box', () => {
	const at = ( more ) => values( run( { detailsCurrentLabel: { ...field( 'Current', 0, 0 ), hint: 'Old one' }, detailsNewLabel: { ...field( 'New', 0, 80 ), ...more } } ) )[ 'strings.newPasswordPlaceholder' ];
	assert.equal( at( { hint: 'Ten or more' } ), 'Ten or more' );
	assert.equal( at( {} ), undefined, 'a box with no words of its own writes none' );
} );

test( 'the password boxes: which two share a row, and the side the helper line is on', () => {
	const p = ( a, b, c, helper ) => values( run( { detailsCurrentLabel: field( 'Current', ...a ), detailsNewLabel: field( 'New', ...b ), ...( c ? { detailsConfirmLabel: field( 'Again', ...c ) } : {} ), accountPasswordHelperText: el( 'At least 8', { box: { x: 0, y: helper, w: 400, h: 20 } } ) } ) );
	assert.deepEqual( ( ( v ) => [ v.accountPasswordPairs, v.accountPasswordHelperPlacement ] )( p( [ 0, 0 ], [ 216, 0 ], null, 70 ) ), [ 'current-new', 'below-fields' ] );
	assert.deepEqual( ( ( v ) => [ v.accountPasswordPairs, v.accountPasswordHelperPlacement ] )( p( [ 0, 30 ], [ 0, 100 ], [ 216, 100 ], 0 ) ), [ 'new-repeat', undefined ] );
	assert.equal( p( [ 0, 30 ], [ 0, 100 ], [ 0, 170 ], 0 ).accountPasswordPairs, undefined );
} );

test( 'MUST FAIL: where the order head is a wrapping row, the title margin is what the draft\'s space exceeds the row\'s gap by', () => {
	// The draft draws the badge on the title's row and the line under them, which is not how the block's own head stands, so the head is written.
	const head = ( y, styles, w = 400 ) => ( { 'od-title': el( 'Order 12', { key: 'a.0', box: { x: 0, y: 0, w: 200, h: 30 } } ), orderDetailPlacedLine: el( 'Placed 5 Dec 2026', { key: 'a.1', box: { x: 0, y, w, h: 20 } } ), chip: el( 'Sent', { key: 'a.2', box: { x: 212, y: 0, w: 80, h: 30 } } ), orderHeadRow: el( '', { key: 'a', styles, box: { x: 0, y: 0, w: 600, h: 70 } } ) } );
	const row = { display: 'flex', 'flex-direction': 'row', 'flex-wrap': 'wrap', 'row-gap': '10px' };
	assert.deepEqual( values( run( head( 40, row ) ) ).orderDetailTitleMarginBottom, { desktop: '0px' }, 'the gap is the whole space' );
	assert.deepEqual( values( run( head( 46, row ) ) ).orderDetailTitleMarginBottom, { desktop: '6px' } );
	assert.deepEqual( values( run( head( 40, { ...row, 'flex-wrap': 'nowrap' } ) ) ).orderDetailTitleMarginBottom, { desktop: '10px' }, 'a head that does not wrap is not written as a row' );
	assert.deepEqual( values( run( head( 40, { display: 'block' } ) ) ).orderDetailTitleMarginBottom, { desktop: '10px' } );
	assert.deepEqual( values( run( head( 40, row, 200 ) ) ).orderDetailTitleMarginBottom, { desktop: '10px' }, 'a head drawn as the block draws it is not written, so no row gap stands there' );
} );
