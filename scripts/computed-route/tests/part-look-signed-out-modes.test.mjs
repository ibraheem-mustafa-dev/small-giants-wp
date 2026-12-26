// What the account block's forgotten-password settings are written from (lib/part-look-signed-out-modes.mjs): the words each view of the draft
// says, and the gaps for what the draft draws and the block cannot. Planted words, one fact changed at a time.
import assert from 'node:assert/strict';
import test from 'node:test';
import { signedOutModes } from '../lib/part-look-signed-out-modes.mjs';
import { READER_EMAIL } from '../lib/part-look-signed-out.mjs';

const ROWS = [ 'headerLostEyebrow', 'headerLostTitle', 'headerLostIntro', 'headerLostBackLabel', 'headerLostBackPlacement', 'headerLostSentAgainLabel', 'headerLostSentTitle', 'headerLostSentIntro', 'headerLostResetTitle', 'headerLostResetIntro', 'resetHideIntro', 'resetErrorsInline', 'fieldErrorsInline', 'headerLostSentIcon', 'headerLostSentIconSize', 'headerLostSentIconShapeSize', 'strings' ].map( ( attr_name ) => ( { attr_name } ) );
const KEYS = [ 'lostUsernameLabel', 'resetPassword', 'resetConfirmLabel', 'savePassword', 'passwordMismatch', 'passwordChanged', 'newPasswordPlaceholder', 'errorEmail', 'errorRequired', 'errorPasswordShort' ];
const LOST = { title: 'Lost your key', eyebrow: 'oh no', intro: 'We post you another.', labels: [ 'Where to' ], submit: 'Post it', controls: [ 'Go back' ], backAbove: false };
const VIEWS = ( { lost = {}, sent = {}, reset = {}, error = {}, done = {} } = {} ) => Object.fromEntries( Object.entries( {
	lost: { ...LOST, ...lost },
	'lost-sent': { title: 'On its way', eyebrow: 'oh no', intro: `To ${ READER_EMAIL } today.`, mark: null, controls: [ 'Go back', 'Open it' ], opener: 'Open it', ...sent },
	'lost-reset': { title: 'Cut a new one', eyebrow: 'oh no', intro: 'Eight teeth.', labels: [ 'New password', 'Once more' ], submit: 'Keep it', controls: [], ...reset },
	'lost-error': { message: 'Those differ', messageInForm: true, ...error },
	'lost-done': { message: 'All changed.', title: null, mark: null, eyebrow: null, controls: [], ...done },
} ).map( ( [ view, said ] ) => [ view, { 1440: said } ] ) );
const run = ( words, rows = ROWS, stringKeys = KEYS ) => {
	const r = signedOutModes( { words, rows, stringKeys, icons: { '✉': 'mail' } } );
	return { ...r, set: Object.fromEntries( r.writes.map( ( w ) => [ w.attr, w.value ] ) ) };
};

test( 'MUST FAIL: every word of the views reaches its own setting, with no gap', () => {
	const { set, gaps } = run( VIEWS() );
	assert.deepEqual( gaps, [] );
	assert.deepEqual( set, {
		headerLostEyebrow: 'oh no', headerLostTitle: 'Lost your key', headerLostIntro: 'We post you another.', resetHideIntro: true, headerLostBackLabel: 'Go back',
		'strings.lostUsernameLabel': 'Where to', 'strings.resetPassword': 'Post it', headerLostSentTitle: 'On its way', headerLostSentIntro: 'To {email} today.',
		headerLostResetTitle: 'Cut a new one', headerLostResetIntro: 'Eight teeth.', 'strings.resetConfirmLabel': 'Once more', 'strings.savePassword': 'Keep it',
		'strings.passwordMismatch': 'Those differ', resetErrorsInline: true, fieldErrorsInline: true, 'strings.passwordChanged': 'All changed.',
	} );
} );

test( 'a way back above the heading says so; one under the form leaves the block\'s own place', () => {
	assert.equal( run( VIEWS( { lost: { backAbove: true } } ) ).set.headerLostBackPlacement, 'above-title' );
	assert.equal( 'headerLostBackPlacement' in run( VIEWS() ).set, false );
} );

test( 'an error the draft draws outside the form leaves the block\'s own place, and no error view writes nothing', () => {
	const { set } = run( VIEWS( { error: { messageInForm: false } } ) );
	assert.equal( set[ 'strings.passwordMismatch' ], 'Those differ' );
	assert.equal( 'resetErrorsInline' in set, false );
	assert.equal( 'fieldErrorsInline' in set, false );
	assert.equal( 'strings.passwordMismatch' in run( VIEWS( { error: { message: null } } ) ).set, false );
} );

test( 'the words inside the empty first field of the new-password view', () => {
	const at = ( ...fields ) => run( VIEWS( { reset: { fields } } ) ).set[ 'strings.newPasswordPlaceholder' ];
	assert.equal( at( { placeholder: 'Ten teeth' }, { placeholder: 'Again' } ), 'Ten teeth' );
	assert.equal( at( { placeholder: null }, { placeholder: 'Again' } ), undefined );
} );

test( 'what the draft draws and the block cannot is a gap row, never a guess', () => {
	const of = ( views ) => run( VIEWS( views ) ).gaps.map( ( g ) => g.setting );
	assert.deepEqual( of( { sent: { mark: '☂' } } ), [ 'headerLostSentIcon' ] );
	assert.deepEqual( of( { sent: { controls: [ 'Try again', 'Open it' ] } } ), [ 'headerLostBackLabel' ] );
	assert.deepEqual( of( { sent: { eyebrow: null } } ), [ 'headerLostEyebrow' ] );
	assert.deepEqual( of( { reset: { labels: [ 'New key', 'Once more' ] } } ), [ 'strings' ] );
	const done = run( VIEWS( { done: { message: null, title: 'New key cut', mark: '✓', controls: [ 'Go in' ] } } ) );
	assert.deepEqual( done.gaps.map( ( g ) => [ g.setting, g.evidence ] ), [ [ 'strings.passwordChanged', JSON.stringify( [ '✓', 'New key cut', 'Go in' ] ) ] ] );
	assert.equal( done.set[ 'strings.passwordChanged' ], 'New key cut' );
} );

test( 'negative controls: no request view writes nothing; a setting or a wording key the block does not hold is a gap', () => {
	const none = VIEWS();
	delete none.lost;
	assert.deepEqual( run( none ).writes, [] );
	const r = run( VIEWS(), ROWS.filter( ( x ) => 'headerLostTitle' !== x.attr_name ), KEYS.filter( ( k ) => 'savePassword' !== k ) );
	assert.deepEqual( r.gaps.map( ( g ) => g.setting ), [ 'headerLostTitle', 'strings.savePassword' ] );
	assert.equal( 'headerLostTitle' in r.set, false );
} );

test( 'a draft read at one narrow width only still answers', () => {
	const narrow = Object.fromEntries( Object.entries( VIEWS() ).map( ( [ view, at ] ) => [ view, { 375: at[ 1440 ] } ] ) );
	assert.equal( run( narrow ).set.headerLostTitle, 'Lost your key' );
} );

const person = ( token, label, x, y, placeholder = null ) => ( { token, label, placeholder, x, y, w: 200 } );
test( 'the create-account tab\'s switch: an instant one is written as 0, a timed one as its time, and a form with no tab writes nothing', () => {
	const at = ( said ) => run( { register: { 1440: { fields: [], ...said } } }, [ ...ROWS, { attr_name: 'authTabSwitchDuration' } ] ).set;
	assert.equal( at( { switchMs: 0 } ).authTabSwitchDuration, 0 );
	assert.equal( at( { switchMs: 240 } ).authTabSwitchDuration, 240 );
	assert.equal( 'authTabSwitchDuration' in at( {} ), false );
} );

const JOIN_ROWS = [ ...ROWS, ...[ 'registerFirstNameLabel', 'registerLastNameLabel', 'registerNameRow' ].map( ( attr_name ) => ( { attr_name } ) ) ];
const join = ( at ) => run( { register: Object.fromEntries( Object.entries( at ).map( ( [ w, fields ] ) => [ w, { fields } ] ) ) }, JOIN_ROWS, [ ...KEYS, 'registerPasswordLabel', 'registerPasswordPlaceholder' ] );
test( 'the create-account form gives its labels, the words inside its password field and the names that share a row per width', () => {
	const fields = ( x, y ) => [ person( 'given-name', 'First', 0, 0 ), person( 'family-name', 'Last', x, y ), person( 'new-password', 'Pick one', 0, 200, 'Eight or more' ) ];
	assert.deepEqual( join( { 1440: fields( 210, 0 ), 768: fields( 210, 1 ), 375: fields( 0, 80 ) } ).set, {
		registerFirstNameLabel: 'First', registerLastNameLabel: 'Last', 'strings.registerPasswordLabel': 'Pick one', 'strings.registerPasswordPlaceholder': 'Eight or more',
		registerNameRow: { desktop: true, tablet: true, mobile: false },
	} );
	assert.equal( 'registerNameRow' in join( { 1440: fields( 0, 80 ) } ).set, false, 'names one under the other are the block\'s own place' );
	assert.deepEqual( join( { 1440: [ person( 'email', 'Mail', 0, 0 ) ] } ).set, {}, 'a form asking for neither says nothing of them' );
} );

test( 'MUST FAIL: the picture above the link-sent heading is the icon of its glyph, at the sizes it is drawn', () => {
	const words = VIEWS( { sent: { mark: '✉\ufe0f', markSize: { glyph: 36, box: 84 } } } );
	words[ 'lost-sent' ][ 375 ] = { ...words[ 'lost-sent' ][ 1440 ], markSize: { glyph: 36, box: 64 } };
	const { set, gaps } = run( words );
	assert.deepEqual( gaps, [] );
	assert.equal( set.headerLostSentIcon, 'mail' );
	assert.deepEqual( set.headerLostSentIconSize, { desktop: 36 } );
	assert.deepEqual( set.headerLostSentIconShapeSize, { desktop: 84, mobile: 64 } );
} );

test( 'the words the forms say sent empty are the sign-in page\'s own', () => {
	const words = { ...VIEWS(), errors: [ { fields: [ { token: 'email', type: 'email', label: 'Email' }, { token: 'current-password', type: 'password', label: 'Password' } ], lines: [ { words: 'An address please', field: 0, below: 1 }, { words: 'Enter your password', field: 1, below: 0 } ] } ] };
	const { set } = run( words );
	assert.equal( set[ 'strings.errorEmail' ], 'An address please' );
	assert.equal( set[ 'strings.errorRequired' ], 'Enter your {field}' );
} );

test( 'the sent view\'s own way out takes the back link\'s place; with the way back beside it, or read where another control stands last, it is a gap', () => {
	const of = ( controls ) => run( VIEWS( { sent: { controls } } ) );
	const own = of( [ 'Open it', 'Not there? Again' ] );
	assert.equal( own.set.headerLostSentAgainLabel, 'Not there? Again' );
	assert.deepEqual( own.gaps, [] );
	for ( const controls of [ [ 'Go back', 'Open it', 'Again' ], [ 'Again', 'Open it' ], [ 'Open it', 'Again', 'Ring us' ] ] ) {
		const r = of( controls );
		assert.equal( r.set.headerLostSentAgainLabel, undefined, controls.join() );
		assert.deepEqual( r.gaps.map( ( g ) => g.setting ), [ 'headerLostBackLabel' ], controls.join() );
	}
	assert.equal( of( [ 'Go back', 'Open it' ] ).set.headerLostSentAgainLabel, undefined );
} );

test( 'MUST FAIL: a create-account form that draws no paragraph hides WooCommerce\'s privacy one; one that draws a paragraph, or was not read, keeps it', () => {
	const at = ( notes, token = 'new-password' ) => run( { register: { 1440: { fields: [ person( token, 'Pick one', 0, 0 ) ], notes } } }, [ ...ROWS, { attr_name: 'registerHidePrivacy' } ], [ ...KEYS, 'registerPasswordLabel' ] ).set.registerHidePrivacy;
	assert.equal( at( [] ), true );
	assert.equal( at( [ 'We keep your details to yourself.' ] ), undefined );
	assert.equal( at( undefined ), undefined );
	assert.equal( at( [], 'email' ), undefined, 'a form that sets no password is not the create-account one' );
} );
