// R074: a group of chips with a leading label is still one single-choice set. Indus contact "Reply by" (EnquiryForm): a leading label span and three
// buttons that carry no aria state; their look comes from the draft's logic (background and colour depend on pref === p, the click does setState({ pref })).
// The optionSet rule's scope needs aria-pressed or aria-checked on every child, so the group matched no rule and became three loose sgs/button with no
// link and no state. The set is decided from the logic (lib/skeleton-narrowing.mjs reads one state key written per chip, styles depending on key equal to value).
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, row, find } from './fixtures/skeleton-widgets/build.mjs';
import { runWidgets } from './fix-skeleton-helper.mjs';

const LOGIC = `class Component {
	state = { pref: 'Email' };
	renderVals() {
		const { pref } = this.state;
		return {
			prefs: [ 'Email', 'Phone', 'WhatsApp' ].map( ( p ) => ( { label: p, bg: pref === p ? '#2C3E50' : '#FFFFFF', fg: pref === p ? '#FFFFFF' : '#2C3E50', ring: pref === p ? '#2C3E50' : '#DCE3E9', onClick: () => this.setState( { pref: p } ) } ) ),
		};
	}
}`;
const chip = N( 'button', { loop: { list: 'prefs', as: 'p', copies: 3 }, click: 'p.onClick', attrs: { type: 'button' }, words: ( c ) => [ 'Email', 'Phone', 'WhatsApp' ][ c ], text: 'p.label', style: 'padding:9px 18px;border-radius:999px;border:1.5px solid {{ p.ring }};background:{{ p.bg }};color:{{ p.fg }}' } );
const page = () => N( 'section', {}, [ N( 'div', { style: 'display:flex;flex-wrap:wrap;gap:12px' }, [ N( 'span', { words: 'Reply by' } ), chip ] ) ] );

test( 'R074: the three Reply-by chips are one single-choice set (an option picker), not three loose sgs/button', () => {
	const r = runWidgets( page(), LOGIC );
	const buttons = find( r.skeleton, ( n ) => 'sgs/button' === n.name );
	assert.equal( buttons.length, 0, `expected no loose sgs/button chips, got ${ buttons.length }` );
	assert.equal( find( r.skeleton, ( n ) => /option-picker|form-field-tiles/.test( n.name ) ).length, 1, 'expected one option picker (or tiles) block for the group' );
} );

// The leading label is the picker's own legend (rules.optionSet.leadingLabel), and the set is no loose label beside it.
test( 'R074: the leading words are the option picker\'s own label', () => {
	const r = runWidgets( page(), LOGIC );
	const picker = find( r.skeleton, ( n ) => 'sgs/option-picker' === n.name );
	assert.equal( picker.length, 1 );
	assert.equal( picker[ 0 ].attributes.label, 'Reply by' );
	assert.notEqual( picker[ 0 ].attributes.showLabel, false );
	assert.equal( find( r.skeleton, ( n ) => 'sgs/text' === n.name && /Reply by/.test( JSON.stringify( n.attributes ) ) ).length, 0, 'no separate text block holds the label' );
} );

// Negative controls: the logic decides, never the look. A handler that does not write one key compared with the chip is no choice.
const chipsWith = ( logic ) => find( runWidgets( page(), logic ).skeleton, ( n ) => 'sgs/button' === n.name ).length;
test( 'R074 control: chips whose handler flips a flag (a toggle, no key compared with the chip) stay loose buttons', () => {
	assert.equal( chipsWith( LOGIC.replace( 'pref === p ? \'#2C3E50\'', 'pref ? \'#2C3E50\'' ).replace( 'pref === p ? \'#FFFFFF\'', 'pref ? \'#FFFFFF\'' ).replace( 'pref === p ? \'#2C3E50\'', 'pref ? \'#2C3E50\'' ) ), 3 );
} );
test( 'R074 control: chips whose handler writes two state keys are no single-choice set', () => {
	assert.equal( chipsWith( LOGIC.replace( 'this.setState( { pref: p } )', 'this.setState( { pref: p, seen: true } )' ) ), 3 );
} );
test( 'R074 control: chips whose handler writes a computed key are no single-choice set', () => {
	assert.equal( chipsWith( LOGIC.replace( 'this.setState( { pref: p } )', 'this.setState( { [ p ]: true } )' ) ), 3 );
} );
