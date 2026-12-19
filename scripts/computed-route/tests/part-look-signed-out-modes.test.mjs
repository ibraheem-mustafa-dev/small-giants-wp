// What the account block's forgotten-password settings are written from (lib/part-look-signed-out-modes.mjs): the words each view of the draft
// says, and the gaps for what the draft draws and the block cannot. Planted words, one fact changed at a time.
import assert from 'node:assert/strict';
import test from 'node:test';
import { signedOutModes } from '../lib/part-look-signed-out-modes.mjs';
import { READER_EMAIL } from '../lib/part-look-signed-out.mjs';

const ROWS = [ 'headerLostEyebrow', 'headerLostTitle', 'headerLostIntro', 'headerLostBackLabel', 'headerLostBackPlacement', 'headerLostSentTitle', 'headerLostSentIntro', 'headerLostResetTitle', 'headerLostResetIntro', 'resetHideIntro', 'resetErrorsInline', 'strings' ].map( ( attr_name ) => ( { attr_name } ) );
const KEYS = [ 'lostUsernameLabel', 'resetPassword', 'resetConfirmLabel', 'savePassword', 'passwordMismatch', 'passwordChanged', 'newPasswordPlaceholder' ];
const LOST = { title: 'Lost your key', eyebrow: 'oh no', intro: 'We post you another.', labels: [ 'Where to' ], submit: 'Post it', controls: [ 'Go back' ], backAbove: false };
const VIEWS = ( { lost = {}, sent = {}, reset = {}, error = {}, done = {} } = {} ) => Object.fromEntries( Object.entries( {
	lost: { ...LOST, ...lost },
	'lost-sent': { title: 'On its way', eyebrow: 'oh no', intro: `To ${ READER_EMAIL } today.`, mark: null, controls: [ 'Go back', 'Open it' ], opener: 'Open it', ...sent },
	'lost-reset': { title: 'Cut a new one', eyebrow: 'oh no', intro: 'Eight teeth.', labels: [ 'New password', 'Once more' ], submit: 'Keep it', controls: [], ...reset },
	'lost-error': { message: 'Those differ', messageInForm: true, ...error },
	'lost-done': { message: 'All changed.', title: null, mark: null, eyebrow: null, controls: [], ...done },
} ).map( ( [ view, said ] ) => [ view, { 1440: said } ] ) );
const run = ( words, rows = ROWS, stringKeys = KEYS ) => {
	const r = signedOutModes( { words, rows, stringKeys } );
	return { ...r, set: Object.fromEntries( r.writes.map( ( w ) => [ w.attr, w.value ] ) ) };
};

test( 'MUST FAIL: every word of the views reaches its own setting, with no gap', () => {
	const { set, gaps } = run( VIEWS() );
	assert.deepEqual( gaps, [] );
	assert.deepEqual( set, {
		headerLostEyebrow: 'oh no', headerLostTitle: 'Lost your key', headerLostIntro: 'We post you another.', resetHideIntro: true, headerLostBackLabel: 'Go back',
		'strings.lostUsernameLabel': 'Where to', 'strings.resetPassword': 'Post it', headerLostSentTitle: 'On its way', headerLostSentIntro: 'To {email} today.',
		headerLostResetTitle: 'Cut a new one', headerLostResetIntro: 'Eight teeth.', 'strings.resetConfirmLabel': 'Once more', 'strings.savePassword': 'Keep it',
		'strings.passwordMismatch': 'Those differ', resetErrorsInline: true, 'strings.passwordChanged': 'All changed.',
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
	assert.equal( 'strings.passwordMismatch' in run( VIEWS( { error: { message: null } } ) ).set, false );
} );

test( 'the words inside the empty first field of the new-password view', () => {
	const at = ( ...fields ) => run( VIEWS( { reset: { fields } } ) ).set[ 'strings.newPasswordPlaceholder' ];
	assert.equal( at( { placeholder: 'Ten teeth' }, { placeholder: 'Again' } ), 'Ten teeth' );
	assert.equal( at( { placeholder: null }, { placeholder: 'Again' } ), undefined );
} );

test( 'what the draft draws and the block cannot is a gap row, never a guess', () => {
	const of = ( views ) => run( VIEWS( views ) ).gaps.map( ( g ) => g.setting );
	assert.deepEqual( of( { sent: { mark: '✉' } } ), [ 'headerLostSentTitle' ] );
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
