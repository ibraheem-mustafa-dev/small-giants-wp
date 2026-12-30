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
import { sentText, sentViewWrites, madeUpPrefix, discoverFormSent, sentFrameCss } from '../lib/fill-form-sent.mjs';
import { logicReader } from '../lib/fill-list-content.mjs';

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

test( 'MUST FAIL: a message shown with the form in place writes its words, type, box and place beside the button', () => {
	const kept = ( at, extra = {} ) => Object.fromEntries( sent( { view: { replaces: false, views: { desktop: at }, words, ...extra } } ).map( ( w ) => [ w.attr, w.value ] ) );
	const plain = { heading: null, paragraphs: [ { ...paragraph, look: look( { 'font-size': '14.5px' } ) } ], reset: null, icon: null, panel: null };
	const writes = kept( { ...plain, beside: true } );
	assert.equal( writes.successBackground, 'transparent' );
	assert.deepEqual( writes.successTextFontSize, { desktop: 14.5 } );
	assert.deepEqual( writes.successPadding, { desktop: { top: '0px', right: '0px', bottom: '0px', left: '0px' } } );
	assert.equal( writes.successMessagePlace, 'beside' );
	assert.equal( writes.successDisplay, undefined );
	assert.equal( writes.successHidesBeside, undefined );
	// Negative control: a message on its own line stays below the form.
	assert.equal( kept( plain ).successMessagePlace, undefined );
	assert.equal( kept( plain, { hidesBeside: true } ).successHidesBeside, true );
} );

test( 'MUST FAIL: chips the draft gives no checked state are named by the state their click sets', () => {
	const fixture = path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'fixtures', 'form-behaviour', 'indus' );
	const factRecord = JSON.parse( fs.readFileSync( path.join( fixture, 'facts.json' ), 'utf8' ) );
	const groupOf = ( tpl ) => chipStateOf( { factRecord, folder: fixture, key: templateKeyOf( { draftRef: { tpl } }, 'EnquiryForm' ) } );
	assert.deepEqual( groupOf( 'Root>EnquiryForm@468#0/36#0' ), { state: 'pref', initial: 'Email' } );
	// The opposite: a text field sets nothing on a click.
	assert.equal( groupOf( 'Root>EnquiryForm@468#0/31#0' ), null );
} );

test( 'MUST FAIL: the icon\'s frame and tilt, the panel, the space above each part and an underlined button are written', () => {
	const heading = { ...read.heading, look: look( { above: 12 } ) };
	const icon = { n: '3', glyph: '✓', pieces: [], colour: 'rgb(58, 42, 34)', look: look( { width: 96, turn: -8, 'box-shadow': 'rgb(58, 42, 34) 5px 5px 0px 0px' } ) };
	const reset = { ...read.reset, look: look( { above: 12, height: 40, 'font-size': '16px', 'font-weight': '700', 'text-decoration-line': 'underline' } ) };
	const panel = { look: look( { 'background-color': 'rgb(255, 255, 255)', 'max-width': '760px', ...Object.fromEntries( [ 'top-left', 'top-right', 'bottom-right', 'bottom-left' ].map( ( c ) => [ `border-${ c }-radius`, '30px' ] ) ) } ) };
	const view = { replaces: true, views: { desktop: { ...read, heading, icon, reset, panel } }, words };
	const writes = Object.fromEntries( sent( { view } ).map( ( w ) => [ w.attr, w.value ] ) );
	assert.equal( writes.successIconShadow, '5px 5px 0px 0px' );
	assert.equal( writes.successIconRotate, -8 );
	assert.equal( writes.successMaxWidth, '760px' );
	assert.equal( writes.successBorderRadius.desktop[ 'top-left' ] ?? writes.successBorderRadius.desktop.topLeft, '30px' );
	assert.deepEqual( writes.successHeadingMarginTop, { desktop: '12px' } );
	assert.deepEqual( writes.successResetMarginTop, { desktop: '12px' } );
	assert.equal( writes.navButtonTextDecoration, 'underline' );
	assert.equal( writes.successResetMinHeight, 40 );
	// The opposite: the plain view above draws no frame, tilt or underline, so none is written.
	const plain = sent().map( ( w ) => w.attr );
	for ( const attr of [ 'successIconShadow', 'successIconRotate', 'successShadow', 'successBackground', 'navButtonTextDecoration', 'successResetMinHeight' ] ) {
		assert.ok( ! plain.includes( attr ), attr );
	}
} );

test( 'the icon\'s box keeps the draft\'s square or rounded corners; a circle and a bare tick write none', () => {
	const corners = ( extra, r ) => Object.fromEntries( sent( { view: { replaces: true, views: { desktop: { ...read, icon: { n: '3', glyph: '✓', pieces: [], colour: 'rgb(58, 42, 34)',
		look: look( { width: 96, 'border-bottom-width': '0px', ...extra, ...Object.fromEntries( [ 'top-left', 'top-right', 'bottom-right', 'bottom-left' ].map( ( c ) => [ `border-${ c }-radius`, r ] ) ) } ) } } }, words } } )
		.map( ( w ) => [ w.attr, w.value ] ) ).successIconBorderRadius;
	const filled = { 'background-color': 'rgb(27, 127, 100)' };
	assert.deepEqual( Object.values( corners( filled, '0px' ).desktop ), [ '0px', '0px', '0px', '0px' ] );
	assert.deepEqual( Object.values( corners( { 'border-top-width': '2px' }, '12px' ).desktop ), [ '12px', '12px', '12px', '12px' ] );
	assert.equal( corners( filled, '50%' ), undefined );
	assert.equal( corners( filled, '999px' ), undefined );
	assert.equal( corners( {}, '0px' ), undefined );
} );

test( 'MUST FAIL: a normal letter spacing is written as 0 only on an element the site\'s stylesheet spaces', () => {
	const flat = ( extra ) => look( { 'letter-spacing': 'normal', ...extra } );
	const view = { replaces: true, views: { desktop: { ...read, heading: { ...read.heading, look: flat() }, paragraphs: [ { ...paragraph, look: flat( { 'font-size': '17px' } ) } ] } }, words };
	const spacing = ( rawSnapshot ) => Object.fromEntries( sent( { view, rawSnapshot } ).filter( ( w ) => w.attr.endsWith( 'LetterSpacing' ) ).map( ( w ) => [ w.attr, w.value ] ) );
	const spaced = { styles: { elements: { heading: { typography: { letterSpacing: '-1.24px' } } } } };
	assert.deepEqual( spacing( spaced ), { successHeadingLetterSpacing: { desktop: 0 } } );
	assert.deepEqual( spacing( { styles: { elements: { h6: { typography: { letterSpacing: '0.08em' } } } } } ), {} );
	assert.deepEqual( spacing( null ), {} );
} );

test( 'MUST FAIL: words the view cannot hold, and a value nothing gives, are reported', () => {
	const view = { replaces: true, views: { desktop: { ...read, rest: [ 'Step one: we call you' ] } }, words };
	const { unmapped } = sentViewWrites( { block: 'sgs/form', view, tokenOf: () => null, has: () => true } );
	assert.ok( unmapped.some( ( u ) => 'sent view words' === u.property ) );
	assert.ok( unmapped.some( ( u ) => 'sent view value' === u.property && 'ref' === u.value ) );
} );

test( 'MUST FAIL: a number the draft\'s script makes up is a reference with its prefix; a typed value is not', () => {
	const handoff = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..', 'sites', 'indus-foods', 'handoff' );
	const idx = logicReader( handoff )( 'TradeApplication' );
	assert.equal( madeUpPrefix( idx, 'ref' ), 'IND-' );
	assert.equal( madeUpPrefix( idx, 'firstName' ), null );
} );

// The draft's card is the element the form block stands for: a <form> inside a box that is either the whole card or one branch.
const cardFacts = () => {
	const f = facts( { formTag: true } );
	f.elements[ 'Page/2' ] = { template: { key: 'Page/2', tag: 'div', attrs: {}, words: '', parentChain: [] } };
	f.elements[ 'Page/1' ].template.parentChain = [ 'Page/2' ];
	f.elements[ 'Page/9' ].template.parentChain = [ 'Page/2' ];
	f.elements[ 'Page/10' ].template.parentChain = [ 'Page/9', 'Page/2' ];
	f.surfaces[ 'S-1' ].roots = [ 'Page/2' ];
	return f;
};
const outside = async ( tpl ) => {
	const cache = { run: async () => ( { replaces: true, views: { desktop: { heading: { n: '10' }, paragraphs: [] } } } ) };
	const { views } = await discoverFormSent( { nodes: [ { name: 'sgs/form', index: 0, node: { draftRef: { tpl } } } ], facts: cardFacts(), rootComponent: 'Page', read: { url: 'http://localhost/draft' }, folder: NOWHERE, cache } );
	return views.get( 0 ).outsideCard;
};

test( 'MUST FAIL: a sent view drawn outside the form block\'s card is marked so; a card wrapping both states is not', async () => {
	assert.equal( await outside( 'Root>Page@1#0/1#0' ), true );
	assert.equal( await outside( 'Root>Page@1#0/2#0' ), false );
} );

test( 'MUST FAIL: a card the sent view is outside of comes off with its inner padding; an unframed or wrapping one writes nothing', () => {
	const card = { 'background-color': 'rgb(255, 255, 255)', 'box-shadow': 'rgba(0, 0, 0, 0.2) 0px 4px 8px 0px', 'border-top-width': '1px', 'background-image': 'none' };
	const bare = { 'background-color': 'rgba(0, 0, 0, 0)', 'box-shadow': 'none', 'border-top-width': '0px', 'padding-top': '0px', 'background-image': 'none' };
	assert.equal( sentFrameCss( { outsideCard: true }, [ card ] ), '&.sgs-form--sent { background-color: transparent; border: 0; box-shadow: none; padding: 0; } &.sgs-form--sent > .sgs-container__inner { padding: 0; }' );
	assert.equal( sentFrameCss( { outsideCard: false }, [ card ] ), null );
	assert.equal( sentFrameCss( { outsideCard: true }, [ bare, undefined ] ), null );
} );
