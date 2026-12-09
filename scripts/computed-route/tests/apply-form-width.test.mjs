// RF7: the form's field widths pair the draft's and the live form's fields by name among those each shows at rest (the live
// form's later wizard steps, hidden at rest, included), so a conditional field one form hides (the draft's "Companies House" until
// its condition holds) takes no place in the pairing
// (lib/apply-form-width.mjs::pairedFields, ::fieldWidths). The probe records carry the keys lib/apply-probes.mjs::fieldsOf writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fieldWidths, pairedFields } from '../lib/apply-form-width.mjs';
import { probeRead } from '../lib/apply-probes.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const column = { ref: null, cellW: 300, gridW: 640, cols: 2, form: false };
const span = { ref: null, cellW: 640, gridW: 640, cols: 2, form: false };
const field = ( name, layout, extra = {} ) => ( { name, layout, shown: true, honeypot: false, field: {}, label: null, type: 'text', ...extra } );
const live = ( name, ref, extra = {} ) => field( name, { ref, cellW: 640, gridW: 640, cols: 0, form: false }, extra );
const all = { blocks: { 'cr-ref-a': { block: 'sgs/form-field-text', attrs: {} }, 'cr-ref-b': { block: 'sgs/form-field-text', attrs: {} }, 'cr-ref-c': { block: 'sgs/form-field-text', attrs: {} } } };
const db = { prepare: () => ( { get: () => ( { attr_name: 'width' } ), all: () => [ { attr_name: 'width' } ] } ) };

// The draft shows two fields (its third, a conditional one, is hidden at rest); the live form shows all three.
const draft = { 1440: { probes: { fields: [ field( 'first', column ), field( 'second', column ), field( 'company', column, { shown: false } ) ] } } };
const liveForm = { 1440: { probes: { fields: [ live( 'first', 'cr-ref-a' ), live( 'second', 'cr-ref-b' ), live( 'company', 'cr-ref-c' ) ] } } };

test( 'MUST FAIL: a field only the live form shows pairs with nothing, the others pair by name', () => {
	const { pairs } = pairedFields( draft[ 1440 ].probes.fields, liveForm[ 1440 ].probes.fields );
	assert.deepEqual( pairs.map( ( [ d, l ] ) => [ d.name, l.name ] ), [ [ 'first', 'first' ], [ 'second', 'second' ] ] );
} );

test( 'MUST FAIL: the widths are written on the paired fields, none on the conditional one', () => {
	const items = fieldWidths( { draft, live: liveForm, block: 'sgs/form', all, db } );
	assert.deepEqual( items.map( ( i ) => [ i.ref, i.status ] ), [ [ 'cr-ref-a', 'op' ], [ 'cr-ref-b', 'op' ] ] );
} );

test( 'a reordered live form still pairs by name', () => {
	const swapped = { 1440: { probes: { fields: [ live( 'second', 'cr-ref-b' ), live( 'first', 'cr-ref-a' ) ] } } };
	const items = fieldWidths( { draft: { 1440: { probes: { fields: [ field( 'first', column ), field( 'second', span ) ] } } }, live: swapped, block: 'sgs/form', all, db } );
	assert.deepEqual( items.map( ( i ) => i.ref ), [ 'cr-ref-a' ] );
} );

test( 'negative control: no names on the draft side pairs by position, and unequal counts pair nothing', () => {
	const bare = ( f ) => ( { ...f, name: '' } );
	const same = fieldWidths( { draft: { 1440: { probes: { fields: [ bare( field( 'x', column ) ), bare( field( 'y', column ) ) ] } } }, live: { 1440: { probes: { fields: [ live( 'x', 'cr-ref-a' ), live( 'y', 'cr-ref-b' ) ] } } }, block: 'sgs/form', all, db } );
	assert.deepEqual( same.map( ( i ) => i.ref ), [ 'cr-ref-a', 'cr-ref-b' ] );
	const uneven = fieldWidths( { draft: { 1440: { probes: { fields: [ bare( field( 'x', column ) ) ] } } }, live: { 1440: { probes: { fields: [ live( 'x', 'cr-ref-a' ), live( 'y', 'cr-ref-b' ) ] } } }, block: 'sgs/form', all, db } );
	assert.equal( uneven[ 0 ].status, 'no-setting' );
} );

// A wizard: the draft probe reads every step's fields at that step (all shown); the live form is read at rest, where the second
// step's fields are hidden (`.sgs-form-step--hidden`, read as `laterStep`), so the live side must not drop those.
test( 'MUST FAIL: a wizard form pairs the live form\'s later-step fields by name though they are hidden at rest', () => {
	const wizardDraft = { 1440: { probes: { fields: [ field( 'first', column ), field( 'second', column ), field( 'company', column ) ] } } };
	const wizardLive = { 1440: { probes: { fields: [ live( 'first', 'cr-ref-a' ), live( 'second', 'cr-ref-b', { shown: false, laterStep: true } ), live( 'company', 'cr-ref-c', { shown: false, laterStep: true } ) ] } } };
	const items = fieldWidths( { draft: wizardDraft, live: wizardLive, block: 'sgs/form', all, db } );
	assert.deepEqual( items.map( ( i ) => [ i.ref, i.status ] ), [ [ 'cr-ref-a', 'op' ], [ 'cr-ref-b', 'op' ], [ 'cr-ref-c', 'op' ] ] );
} );

test( 'negative control: the live honeypot is never paired, by name or by position', () => {
	const trap = live( 'first', 'cr-ref-c', { honeypot: true } );
	const { pairs } = pairedFields( [ field( 'first', column ) ], [ trap, live( 'first', 'cr-ref-a' ) ] );
	assert.deepEqual( pairs.map( ( [ , l ] ) => l.layout.ref ), [ 'cr-ref-a' ] );
} );

// A form with no wizard whose fields carry no names pairs by position: a conditional field both forms hide at rest takes no place on
// either side (the live one is hidden by its condition, not by a later step), so the shown fields pair one for one.
test( 'MUST FAIL: unnamed fields pair by position when the live form hides a conditional field at rest, as the draft does', () => {
	const bare = ( f ) => ( { ...f, name: '' } );
	const draftSide = [ bare( field( 'x', column ) ), bare( field( 'y', column, { shown: false } ) ), bare( field( 'z', column ) ) ];
	const liveSide = [ bare( live( 'x', 'cr-ref-a' ) ), bare( live( 'y', 'cr-ref-b', { shown: false, laterStep: false } ) ), bare( live( 'z', 'cr-ref-c' ) ) ];
	assert.deepEqual( pairedFields( draftSide, liveSide ).pairs.map( ( [ , l ] ) => l.layout.ref ), [ 'cr-ref-a', 'cr-ref-c' ] );
	const items = fieldWidths( { draft: { 1440: { probes: { fields: draftSide } } }, live: { 1440: { probes: { fields: liveSide } } }, block: 'sgs/form', all, db } );
	assert.deepEqual( items.map( ( i ) => [ i.ref, i.status ] ), [ [ 'cr-ref-a', 'op' ], [ 'cr-ref-c', 'op' ] ] );
	// An unnamed wizard: the live form's later-step fields keep their place in the position pairing.
	const wizardLive = [ bare( live( 'x', 'cr-ref-a' ) ), bare( live( 'z', 'cr-ref-c', { shown: false, laterStep: true } ) ) ];
	assert.deepEqual( pairedFields( draftSide, wizardLive ).pairs.map( ( [ , l ] ) => l.layout.ref ), [ 'cr-ref-a', 'cr-ref-c' ] );
} );

// The draft shows every field; the live form hides one at rest by its own condition (not a later step). By name the field is still
// there, so all three pair by name.
test( 'MUST FAIL: named fields pair by name with a live field hidden at rest by a condition', () => {
	const draftSide = [ field( 'a', column ), field( 'b', column ), field( 'c', column ) ];
	const liveSide = [ live( 'a', 'cr-ref-a' ), live( 'b', 'cr-ref-b', { shown: false, laterStep: false } ), live( 'c', 'cr-ref-c' ) ];
	assert.deepEqual( pairedFields( draftSide, liveSide ).pairs.map( ( [ d, l ] ) => [ d.name, l.layout.ref ] ), [ [ 'a', 'cr-ref-a' ], [ 'b', 'cr-ref-b' ], [ 'c', 'cr-ref-c' ] ] );
} );

// The live probe says why a field is hidden at rest: only by its wizard step (laterStep), or by a condition (in a shown step or a
// hidden one), or not at all; the pairing keeps the first and drops the second.
test( 'MUST FAIL: the form probe marks a field in a hidden wizard step as laterStep, and a condition-hidden field as not', async () => {
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( `<style>.sgs-form-step--hidden,.sgs-form-field--hidden{display:none}</style><form id="f">
			<div class="sgs-form-step"><input name="a"><div class="sgs-form-field--hidden" data-conditional-field="a"><input name="b"></div></div>
			<div class="sgs-form-step sgs-form-step--hidden"><input name="c"><div class="sgs-form-field--hidden" data-conditional-field="c"><input name="d"></div></div>
		</form>` );
		const got = ( await probeRead( page, { keys: [ 'f' ], finderOf: () => '#f', resolveSrc: resolveFinder.toString(), tpls: {}, blocks: { f: 'sgs/form' }, side: 'live' } ) ).f.fields;
		assert.deepEqual( got.map( ( x ) => [ x.name, x.shown, x.laterStep ] ), [ [ 'a', true, false ], [ 'b', false, false ], [ 'c', false, true ], [ 'd', false, false ] ] );
		assert.deepEqual( pairedFields( [ field( '', column ), field( '', column ) ], got ).lives.map( ( x ) => x.name ), [ 'a', 'c' ] );
	} finally {
		await browser.close();
	}
} );

// The form's own six tracks (a draft laying its fields two to a row, Indus's trade application): the live field sits in the form or
// step grid (`form: true`), so its width is the share of the row the draft's cell takes, never `auto`.
const inForm = ( name, ref, extra = {} ) => field( name, { ref, cellW: 794, gridW: 794, cols: 6, form: true }, extra );
const cell = ( cellW, cols ) => ( { ref: null, cellW, gridW: 794, cols, form: false } );
const formAll = { blocks: { 'cr-ref-a': { block: 'sgs/form-field-text', attrs: {} }, 'cr-ref-b': { block: 'sgs/form-field-text', attrs: { width: 'half' } }, 'cr-ref-c': { block: 'sgs/form-field-select', attrs: {} }, 'cr-ref-d': { block: 'sgs/form-field-text', attrs: { width: 'half' } } } };
const formItems = ( drafts, lives ) => fieldWidths( { draft: { 1440: { probes: { fields: drafts } } }, live: { 1440: { probes: { fields: lives } } }, block: 'sgs/form', all: formAll, db } );

test( 'MUST FAIL: a field the draft lays one of two to a row takes half in the form\'s own tracks, one of three third, a whole row full', () => {
	const items = formItems( [ field( 'a', cell( 388, 2 ) ), field( 'b', cell( 794, 2 ) ), field( 'c', cell( 252.7, 3 ) ), field( 'd', cell( 388, 2 ) ) ], [ inForm( 'a', 'cr-ref-a' ), inForm( 'b', 'cr-ref-b' ), inForm( 'c', 'cr-ref-c' ), inForm( 'd', 'cr-ref-d' ) ] );
	assert.deepEqual( items.map( ( i ) => [ i.ref, i.status, i.writes?.[ 0 ].value ] ), [ [ 'cr-ref-a', 'op', 'half' ], [ 'cr-ref-b', 'op', 'full' ], [ 'cr-ref-c', 'op', 'third' ], [ 'cr-ref-d', 'equal', undefined ] ] );
	assert.match( items[ 0 ].why, /the form's tracks lay it half/ );
} );

test( 'negative controls: a share no field width holds is a row; a nested grid still gives auto; a full field already full is equal', () => {
	const quarter = formItems( [ field( 'a', cell( 190, 4 ) ), field( 'b', cell( 388, 2 ) ) ], [ inForm( 'a', 'cr-ref-a' ), inForm( 'b', 'cr-ref-b' ) ] );
	assert.deepEqual( quarter.map( ( i ) => [ i.ref, i.status ] ), [ [ 'cr-ref-a', 'no-setting' ], [ 'cr-ref-b', 'equal' ] ] );
	assert.match( quarter[ 0 ].why, /no field width \(full, half, third\) is that share/ );
	const nested = formItems( [ field( 'a', cell( 388, 2 ) ) ], [ live( 'a', 'cr-ref-a' ) ] );
	assert.deepEqual( nested.map( ( i ) => i.writes?.[ 0 ].value ), [ 'auto' ] );
	const whole = formItems( [ field( 'a', cell( 794, 2 ) ), field( 'b', cell( 388, 2 ) ) ], [ inForm( 'a', 'cr-ref-a' ), inForm( 'b', 'cr-ref-b' ) ] );
	assert.deepEqual( whole.map( ( i ) => i.status ), [ 'equal', 'equal' ] );
	// One of two tracks in a three-track draft grid is no third.
	assert.equal( formItems( [ field( 'a', cell( 388, 3 ) ) ], [ inForm( 'a', 'cr-ref-a' ) ] )[ 0 ].status, 'no-setting' );
	// A draft cell its grid laid out at no width says nothing of its share.
	assert.equal( formItems( [ field( 'a', { ref: null, cellW: 0, gridW: 0, cols: 0, form: false } ), field( 'b', cell( 388, 2 ) ) ], [ inForm( 'a', 'cr-ref-a' ), inForm( 'b', 'cr-ref-b' ) ] )[ 0 ].status, 'no-setting' );
	// A cell three quarters of its row is in a column but no share of it: not full either.
	assert.equal( formItems( [ field( 'a', cell( 600, 2 ) ) ], [ inForm( 'a', 'cr-ref-a' ) ] )[ 0 ].status, 'no-setting' );
} );

// A wizard's later step is hidden at rest, so it lays nothing out, but it is still the grid of its fields: the live probe gives each
// field its own cell (its cr-ref) in the form's tracks, so the width is written on the field and not on the step.
test( 'MUST FAIL: the live probe gives a field in a hidden wizard step its own cell in the form grid', async () => {
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( `<style>.sgs-form-step{display:grid;grid-template-columns:repeat(6,1fr)}.sgs-form-step--hidden{display:none}.box{display:block}</style><form id="f">
			<div class="sgs-form-step"><div class="cr-ref-a"><input name="a"></div></div>
			<div class="sgs-form-step sgs-form-step--hidden cr-ref-step"><div class="cr-ref-c"><input name="c"></div></div>
			<div class="box"><div class="cr-ref-z"><input name="z"></div></div>
		</form>` );
		const got = ( await probeRead( page, { keys: [ 'f' ], finderOf: () => '#f', resolveSrc: resolveFinder.toString(), tpls: {}, blocks: { f: 'sgs/form' }, side: 'live' } ) ).f.fields;
		assert.deepEqual( got.map( ( x ) => [ x.name, x.layout?.ref ?? null, x.layout?.form ?? null ] ), [ [ 'a', 'cr-ref-a', true ], [ 'c', 'cr-ref-c', true ], [ 'z', null, null ] ] );
	} finally {
		await browser.close();
	}
} );

// Indus's trade application: the draft's fields are named by id (`ta-tradingName`), the live ones by slug (`trading-name`), and the
// live form shows a field the draft hides by a condition the clone does not hold (Companies House number), so neither names nor
// positions pair; the label words do.
test( 'MUST FAIL: fields whose names differ pair by their label words, and a live field no draft label names pairs with nothing', () => {
	const d = [ field( 'ta-tradingName', cell( 388, 2 ), { labelText: 'trading name' } ), field( 'ta-vat', cell( 388, 2 ), { labelText: 'vat number' } ) ];
	const l = [ inForm( 'trading-name', 'cr-ref-a', { labelText: 'trading name' } ), inForm( 'companyno', 'cr-ref-c', { labelText: 'companies house number' } ), inForm( 'vat-number', 'cr-ref-b', { labelText: 'vat number' } ) ];
	assert.deepEqual( pairedFields( d, l ).pairs.map( ( [ x, y ] ) => [ x.name, y.name ] ), [ [ 'ta-tradingName', 'trading-name' ], [ 'ta-vat', 'vat-number' ] ] );
	assert.deepEqual( formItems( d, l ).map( ( i ) => [ i.ref, i.status ] ), [ [ 'cr-ref-a', 'op' ], [ 'cr-ref-b', 'equal' ] ] );
} );

test( 'negative controls: a label two live fields share, a draft field with no label, or two draft fields of one label fall back to position', () => {
	const d = [ field( 'ta-a', cell( 388, 2 ), { labelText: 'postcode' } ), field( 'ta-b', cell( 388, 2 ), { labelText: 'city' } ) ];
	const twice = [ inForm( 'p1', 'cr-ref-a', { labelText: 'postcode' } ), inForm( 'p2', 'cr-ref-b', { labelText: 'postcode' } ), inForm( 'c', 'cr-ref-c', { labelText: 'city' } ) ];
	assert.deepEqual( pairedFields( d, twice ).pairs, [] );
	const unlabelled = [ d[ 0 ], { ...d[ 1 ], labelText: '' } ];
	const l2 = [ inForm( 'x', 'cr-ref-c', { labelText: 'city' } ), inForm( 'y', 'cr-ref-a', { labelText: 'postcode' } ) ];
	assert.deepEqual( pairedFields( unlabelled, l2 ).pairs.map( ( [ , y ] ) => y.name ), [ 'x', 'y' ], 'by position' );
	const same = [ d[ 0 ], { ...d[ 1 ], labelText: 'postcode' } ];
	assert.deepEqual( pairedFields( same, l2 ).pairs.map( ( [ , y ] ) => y.name ), [ 'x', 'y' ], 'by position' );
} );

test( 'MUST FAIL: the form probe reads a label words, its required marker left out, from the child holding them where the label holds none', async () => {
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( `<form id="f"><div><label for="a">Trading  Name <span>*</span></label><input id="a" name="a"></div><div><input name="b"></div><div><label for="c"><span>Optional</span><span>Home postcode</span><span>*</span><button type="button">Show the full list of postcodes</button></label><input id="c" name="c"></div><div><label for="d">Email (required)</label><input id="d" name="d"></div></form>` );
		const got = ( await probeRead( page, { keys: [ 'f' ], finderOf: () => '#f', resolveSrc: resolveFinder.toString(), tpls: {}, blocks: { f: 'sgs/form' }, side: 'live' } ) ).f.fields;
		assert.deepEqual( got.map( ( x ) => x.labelText ), [ 'trading name', '', 'home postcode', 'email' ] );
	} finally {
		await browser.close();
	}
} );
