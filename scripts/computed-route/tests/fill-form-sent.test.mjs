// Spec 48 FR-48-100: a cloned form's sent view (lib/fill-form-sent.mjs) and the draft state that shows it
// (lib/fill-form-behaviour.mjs::sentStateOf): a state key worked out when the page renders, a form drawn with no <form>
// element, and the words the visitor typed written as field tokens.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { successMessageOf, chipStateOf } from '../lib/fill-form-behaviour.mjs';
import { templateKeyOf } from '../lib/form-scif-fields.mjs';
import { sentText, sentViewWrites } from '../lib/fill-form-sent.mjs';

const NOWHERE = path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'fixtures', 'no-such-draft' );
const el = ( n, tag, chain = [], extra = {} ) => [ `Page/${ n }`, { template: { key: `Page/${ n }`, tag, attrs: {}, words: '', parentChain: chain, ...extra } } ];

// A form record and the result record its sent state shows. `formTag`: the form is drawn inside a <form> element.
function facts( { formTag, resting = false } ) {
	const elements = Object.fromEntries( [
		el( 1, formTag ? 'form' : 'div', [], formTag ? { attrs: { onSubmit: '{{ b.onSubmit }}' } } : {} ),
		el( 9, 'sc-if' ),
		el( 10, 'h3', [ 'Page/9' ], { words: 'Application received' } ),
	] );
	return { elements, surfaces: {
		'S-1': { id: 'S-1', kind: 'form', dc: 'Page', roots: [ 'Page/1' ], states: [ { name: 'editing', state_keys: { 'sent.careers-2': resting }, sc_if_tpl_ids: [ '1' ] } ] },
		'S-2': { id: 'S-2', kind: 'result', dc: 'Page', roots: [ 'Page/9' ], states: [ { name: 'sent', state_keys: { 'sent.careers-2': true }, sc_if_tpl_ids: [ '9' ] } ] },
	} };
}
const message = ( f ) => successMessageOf( { factRecord: f, record: f.surfaces[ 'S-1' ], folder: NOWHERE } ).message;

test( 'MUST FAIL: a sent state whose key the script works out is read from the records', () => {
	assert.equal( message( facts( { formTag: true } ) ), 'Application received' );
} );

test( 'MUST FAIL: a form drawn with no <form> element has a sent state too', () => {
	assert.equal( message( facts( { formTag: false } ) ), 'Application received' );
} );

test( 'negative control: a result state the form\'s own state does not hold false is no sent state', () => {
	assert.equal( message( facts( { formTag: true, resting: 'no' } ) ), null );
} );

const words = { 5: 'Thanks, {{ name }}. Your {{ topicLower }} enquiry is with the team. Your reference is {{ ref }}. Step {{ b.next }}.' };
const hole = ( i, value ) => ( { n: '5', i, value } );
const paragraph = { n: '5', pieces: [ 'Thanks, ', hole( 0, 'Zainab' ), '. Your ', hole( 1, 'trade' ), ' enquiry is with the team. Your reference is ', hole( 2, 'IND-1' ), '. Step ', hole( 3, 'two' ), '.' ] };

test( 'a typed value is its field token, the draft\'s own data keeps its words and a sentence with any other value is left out', () => {
	const tokenOf = ( name ) => ( { name: '{field:name|there}', topicLower: '{field:topic:lower|general}' } )[ name ] ?? null;
	assert.equal( sentText( paragraph, words, tokenOf ), 'Thanks, {field:name|there}. Your {field:topic:lower|general} enquiry is with the team. Step two.' );
} );

const look = ( extra = {} ) => ( { width: 54, color: 'rgb(30, 42, 60)', 'background-color': 'rgba(0, 0, 0, 0)', 'font-size': '28px', 'font-weight': '800', 'line-height': '42px', 'letter-spacing': 'normal', 'text-align': 'left',
	...Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].flatMap( ( s ) => [ [ `padding-${ s }`, '0px' ], [ `border-${ s }-width`, 'bottom' === s ? '2px' : '0px' ], [ `border-${ s }-style`, 'bottom' === s ? 'solid' : 'none' ], [ `border-${ s }-color`, 'rgb(216, 202, 80)' ] ] ) ),
	...Object.fromEntries( [ 'top-left', 'top-right', 'bottom-right', 'bottom-left' ].map( ( c ) => [ `border-${ c }-radius`, '0px' ] ) ), ...extra } );
const read = { heading: { n: '4', pieces: [ 'Message sent' ], look: look() }, paragraphs: [ { ...paragraph, look: look( { 'font-size': '17px' } ) } ], reset: { n: '6', pieces: [ 'Send another' ], look: look() }, icon: null, panel: null };
const sent = ( extra ) => sentViewWrites( { block: 'sgs/form', view: { replaces: true, views: { desktop: read }, words }, tokenOf: () => null, has: () => true, ...extra } ).writes;

test( 'a view that takes the form\'s place writes its parts; the reset button wears the Previous look only where the form has no steps', () => {
	const writes = Object.fromEntries( sent().map( ( w ) => [ w.attr, w.value ] ) );
	assert.equal( writes.successDisplay, 'replace' );
	assert.equal( writes.successHeading, 'Message sent' );
	assert.equal( writes.successResetLabel, 'Send another' );
	assert.deepEqual( writes.successHeadingFontSize, { desktop: 28 } );
	assert.deepEqual( writes.successHeadingTextAlign, { desktop: 'left' } );
	assert.deepEqual( writes.prevBorderWidth, { desktop: { top: '0px', right: '0px', bottom: '2px', left: '0px' } } );
	assert.ok( ! sent( { hasBack: true } ).some( ( w ) => w.attr.startsWith( 'prev' ) ) );
} );

test( 'negative control: a view shown under the form writes only its words', () => {
	assert.deepEqual( sent( { view: { replaces: false, views: { desktop: read }, words } } ).map( ( w ) => w.attr ), [ 'successMessage' ] );
} );

test( 'MUST FAIL: chips the draft gives no checked state are named by the state their click sets', () => {
	const fixture = path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'fixtures', 'form-behaviour', 'indus' );
	const factRecord = JSON.parse( fs.readFileSync( path.join( fixture, 'facts.json' ), 'utf8' ) );
	const groupOf = ( tpl ) => chipStateOf( { factRecord, folder: fixture, key: templateKeyOf( { draftRef: { tpl } }, 'EnquiryForm' ) } );
	assert.deepEqual( groupOf( 'Root>EnquiryForm@468#0/36#0' ), { state: 'pref', initial: 'Email' } );
	// The opposite: a text field sets nothing on a click.
	assert.equal( groupOf( 'Root>EnquiryForm@468#0/31#0' ), null );
} );
