// A choice flow's question that is an attribute of the product the flow adds to the basket (lib/flow-product.mjs, Spec 43
// FR-43-10), and how many answers a plain question takes (lib/choice-flow-limit.mjs, Spec 43 FR-43-27), both read from the
// draft's code and written by lib/skeleton-choice-flow.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { flowSale } from '../lib/flow-product.mjs';
import { saleOfFor } from '../lib/skeleton-context.mjs';
import { skeletonMissing } from '../lib/intake-missing.mjs';
import { E, FLOW, R0, R01, run } from './fixtures/choice-flow-fixture.mjs';

const option = ( value, term, extra = {} ) => ( { value, term, price: null, swatch: null, badge: null, ...extra } );
const attribute = ( slug, options, def = null ) => ( { key: slug, label: slug, slug, packSize: 'pack-size' === slug, variesBy: null, options, default: def } );
const PACKS = attribute( 'pack-size', [ option( 6, '6', { price: 4 } ), option( 12, '12', { price: 7.5, badge: 'Popular' } ) ], '6' );
const GRAINS = attribute( 'grain', [ option( 'fine', 'Fine set' ), option( 'coarse', 'Coarse set' ) ], 'Fine set' );
const JAR = { draftId: 'jar', name: 'Jar', attributes: [ PACKS, GRAINS ] };
const catalogue = ( products = [ JAR, { draftId: 'lid', name: 'Lid', attributes: [] } ] ) => ( { source: { idKey: 'id' }, products } );

const DATA = `window.SHOPDATA = { grains: [ { id: 'fine', name: 'Fine set' }, { id: 'coarse', name: 'Coarse set' } ], packs: [ { n: 6, price: 4 }, { n: 12, price: 7.5 } ], tops: [ { id: 'nuts', name: 'Nuts' }, { id: 'seeds', name: 'Seeds' } ], wraps: [ { id: 'fine' }, { id: 'kraft' } ] };`;
const builder = ( add ) => `<!doctype html><html><head><script src="data.js"></script></head><body><x-dc><main></main></x-dc>
<script type="text/x-dc" data-dc-script>
class Component extends DCLogic {
  state = { pack: 6, grain: 'fine', wrap: 'fine', gift: false, tops: [] };
  renderVals() {
    const S = this.state, D = window.SHOPDATA;
    const tog = t => { const a = S.tops.includes( t ) ? S.tops.filter( x => x !== t ) : [ ...S.tops, t ]; this.setState( { tops: a } ); };
    return {
      grains: D.grains.map( o => ( { ...o, pick: () => this.setState( { grain: o.id } ) } ) ),
      wraps: D.wraps.map( o => ( { ...o, pick: () => this.setState( { wrap: o.id } ) } ) ),
      tops: D.tops.map( o => ( { ...o, pick: () => tog( o.id ) } ) ),
      packs: D.packs.map( o => ( { ...o, pick: () => this.setState( { pack: o.n } ) } ) ),
      add: () => ${ add }
    };
  }
}
</script></body></html>
`;
const handoff = ( add ) => {
	const folder = fs.mkdtempSync( path.join( os.tmpdir(), 'flow-product-' ) );
	fs.writeFileSync( path.join( folder, 'data.js' ), DATA );
	fs.writeFileSync( path.join( folder, 'Builder.dc.html' ), builder( add ) );
	return folder;
};
const JAR_LINE = "D.basket.add( { id: 'jar', pack: S.pack, grain: S.grain, tops: S.tops } )";
const steps = ( s ) => s.steps.map( ( x ) => [ x.binding, x.key, x.attribute.slug ] );

test( 'MUST FAIL: a flow whose basket call adds one catalogue product asks for that product\'s attributes by the lists its questions draw', () => {
	const s = flowSale( { folder: handoff( JAR_LINE ), component: 'Builder', catalogue: catalogue() } );
	assert.equal( s.product.draftId, 'jar' );
	assert.deepEqual( steps( s ), [ [ 'packs', 'pack', 'pack-size' ], [ 'grains', 'grain', 'grain' ] ], 'the toppings, a choice of several, are no attribute\'s step' );
	assert.deepEqual( s.unasked, [] );
} );

test( 'NEGATIVE: a flow that adds no product or two sells none; a list of other values is no attribute; a choice asked only after another is none; what the flow does not ask is named', () => {
	const of = ( add, c = catalogue() ) => flowSale( { folder: handoff( add ), component: 'Builder', catalogue: c } );
	assert.equal( of( 'D.basket.add( { id: S.id, pack: S.pack } )' ), null );
	assert.equal( of( `S.gift ? ${ JAR_LINE } : D.basket.add( { id: 'lid' } )` ), null );
	assert.equal( of( JAR_LINE, null ), null );
	assert.equal( flowSale( { folder: handoff( JAR_LINE ), component: 'Other', catalogue: catalogue() } ), null );
	const wrap = of( "D.basket.add( { id: 'jar', pack: S.pack, wrap: S.wrap, grain: S.gift ? S.grain : '' } )" );
	assert.deepEqual( steps( wrap ), [ [ 'packs', 'pack', 'pack-size' ] ] );
	assert.deepEqual( wrap.unasked.map( ( a ) => a.slug ), [ 'grain' ] );
	const several = handoff( JAR_LINE );
	fs.writeFileSync( path.join( several, 'Builder.dc.html' ), builder( JAR_LINE ).replace( "grain: 'fine'", "grain: [ 'fine' ]" ) );
	assert.deepEqual( steps( flowSale( { folder: several, component: 'Builder', catalogue: catalogue() } ) ), [ [ 'packs', 'pack', 'pack-size' ] ], 'a choice held as a list' );
} );

test( 'MUST FAIL: the proposal reads the sale from the client\'s own handoff and catalogue.json', () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'flow-repo-' ) );
	const site = path.join( repo, 'sites', 'acme' );
	fs.mkdirSync( path.join( site, 'build' ), { recursive: true } );
	fs.cpSync( handoff( JAR_LINE ), path.join( site, 'handoff' ), { recursive: true } );
	assert.equal( saleOfFor( { repo, client: 'acme' } )( 'Builder' ), null, 'a client with no catalogue sells nothing' );
	fs.writeFileSync( path.join( site, 'build', 'catalogue.json' ), JSON.stringify( catalogue() ) );
	assert.equal( saleOfFor( { repo, client: 'acme' } )( 'Builder' ).steps.length, 2 );
} );

// A flow of three questions over the lists `packs` (prices, a per-unit price and a badge), `grains` and `tops`, then add to bag.
const SOLD = [
	E( 1, 'div', null, { attrs: { role: 'dialog' }, rendered: R0 } ),
	E( 2, 'div', 1, { rendered: R0 } ),
	E( 3, 'h2', 2, { words: 'How many', rendered: R0 } ),
	E( 4, 'div', 2, { rendered: R0 } ),
	E( 5, 'sc-for', 4, { items: 2, as: 'o', binds: 'packs' } ),
	E( 6, 'button', 5, { click: 'o.pick', rendered: R01 } ),
	E( 7, 'span', 6, { text: [ '6', '12' ], rendered: R01 } ),
	E( 8, 'span', 6, { text: [ '£4.00', '£7.50' ], rendered: R01 } ),
	E( 9, 'span', 6, { text: [ '£0.67 each', '£0.63 each' ], rendered: R01 } ),
	E( 10, 'sc-if', 6, { attrs: { value: '{{ o.tag }}' } } ),
	E( 11, 'span', 10, { text: [ 'Popular' ] } ),
	E( 12, 'div', 1, { rendered: R0 } ),
	E( 13, 'h2', 12, { words: 'Grain', rendered: R0 } ),
	E( 14, 'div', 12, { rendered: R0 } ),
	E( 15, 'sc-for', 14, { items: 2, as: 'o', binds: 'grains' } ),
	E( 16, 'button', 15, { click: 'o.pick', rendered: R01 } ),
	E( 24, 'span', 16, { text: [ 'Fine', 'Coarse' ], rendered: R01 } ),
	E( 25, 'span', 16, { text: [ 'For cakes', 'For bread' ], rendered: R01 } ),
	E( 17, 'div', 1, { rendered: R0 } ),
	E( 18, 'h2', 17, { words: 'Tops', rendered: R0 } ),
	E( 19, 'div', 17, { rendered: R0 } ),
	E( 20, 'sc-for', 19, { items: 4, as: 'o', binds: 'tops' } ),
	E( 21, 'button', 20, { click: 'o.pick', text: [ 'Nuts', 'Seeds', 'Oats', 'Salt' ], rendered: R01 } ),
	E( 22, 'div', 1, { rendered: R0 } ),
	E( 23, 'button', 22, { click: 'addAll', words: 'Add to bag', rendered: R0 } ),
];
const sale = ( attrs = {}, unasked = [] ) => ( { saleOf: ( component ) => ( 'Root' === component ? { product: JAR, steps: [ { binding: 'packs', key: 'pack', attribute: { ...PACKS, ...attrs } }, { binding: 'grains', key: 'grain', attribute: GRAINS } ], unasked } : null ) } );
const questions = ( skeleton ) => skeleton[ 0 ].innerBlocks.flatMap( ( s ) => s.innerBlocks ).filter( ( b ) => 'sgs/choice-flow-question' === b.name ).map( ( b ) => b.attributes );

test( 'MUST FAIL: a question whose loop draws the product\'s attribute is that attribute\'s step: the product\'s terms, its badge and first pick, no price or badge to enter by hand', () => {
	const { skeleton, proposal } = run( SOLD, sale() );
	const [ packs, grains, tops ] = questions( skeleton );
	assert.deepEqual( packs, { question: 'How many', productAttribute: 'pa_pack-size', options: [ { label: '6', value: '6', isDefault: true }, { label: '12', value: '12', badge: 'Popular' } ] } );
	assert.deepEqual( grains, { question: 'Grain', productAttribute: 'pa_grain', options: [ { label: 'Fine set', value: 'fine-set', description: 'For cakes', isDefault: true }, { label: 'Coarse set', value: 'coarse-set', description: 'For bread' } ] } );
	assert.equal( tops.productAttribute, undefined );
	assert.deepEqual( tops.options.map( ( o ) => o.label ), [ 'Nuts', 'Seeds', 'Oats', 'Salt' ] );
	const handover = skeleton[ 0 ].handover || [];
	assert.ok( ! handover.some( ( h ) => /add-on price list|badge/.test( h.detail ) ), JSON.stringify( handover ) );
	// The price per unit, which the step cannot draw, is a missing feature on the question's own row.
	const missing = skeletonMissing( proposal.rows ).filter( ( r ) => /second price/.test( r.why ) );
	assert.deepEqual( missing.map( ( r ) => r.key ), [ 'Root/2#0' ] );
	assert.match( missing[ 0 ].why, /How many.*pa_pack-size.*second price \(£0\.67 each, £0\.63 each\)/ );
	assert.ok( ! JSON.stringify( proposal ).includes( 'asks no question for' ) );
} );

test( 'NEGATIVE: a flow that sells no product keeps the draft\'s options and the price list; a badge the product does not hold stays a hand-over; a choice the flow never asks is noted', () => {
	const plain = run( SOLD );
	const [ packs ] = questions( plain.skeleton );
	assert.deepEqual( packs.options.map( ( o ) => o.label ), [ '6', '12' ] );
	assert.equal( packs.productAttribute, undefined );
	assert.deepEqual( plain.proposal.choiceFlow.prices.map( ( g ) => [ g.key, g.options.map( ( o ) => o.price ) ] ), [ [ packs.priceGroup, [ '4.00', '7.50' ] ] ], 'its prices are a group of the add-on price list' );
	assert.ok( ! plain.proposal.rows.some( ( r ) => r.missingFeature ) );
	const bare = run( SOLD, sale( { options: PACKS.options.map( ( o ) => ( { ...o, badge: null } ) ) } ) );
	assert.ok( bare.skeleton[ 0 ].handover.some( ( h ) => /badge "Popular"/.test( h.detail ) ) );
	assert.match( JSON.stringify( run( SOLD, sale( {}, [ GRAINS ] ) ).proposal ), /adds \\"Jar\\" and asks no question for its grain/ );
} );

// The same flow's component logic, its toppings toggled by `tog`.
const logic = ( tog, more = '' ) => `class Root extends DCLogic { state = { tops: [ 'a' ], pack: 6 };
	${ more }
	renderVals() {
		const S = this.state, L = [ { id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' } ];
		${ tog }
		return { tops: L.map( ( o ) => ( { ...o, pick: () => tog( o.id ) } ) ), packs: L.map( ( o ) => ( { pick: () => this.setState( { pack: o.id } ) } ) ), grains: L.map( ( o ) => ( { pick: () => tog( o.id ) } ) ) };
	}
}`;
const answers = ( text, list = SOLD, o = {} ) => questions( run( list, { logic: text, ...o } ).skeleton ).map( ( q ) => [ q.answersMin ?? null, q.answersMax ?? null ] );
const tops = ( text ) => answers( text )[ 2 ];
const TOGGLE = ( off, on ) => `const tog = ( id ) => { let a = S.tops.slice( 0 ); if ( a.includes( id ) ) { ${ off } } else { ${ on } } this.setState( { tops: a } ); };`;
const OFF = 'a = a.filter( ( x ) => x !== id );';

test( 'MUST FAIL: a click handler that stops at three picks gives the question three answers at most, however it is written', () => {
	for ( const tog of [
		TOGGLE( OFF, 'a.push( id ); if ( a.length > 3 ) a.shift();' ),
		TOGGLE( OFF, 'a.push( id ); if ( a.length > 3 ) a.splice( 0, 1 );' ),
		TOGGLE( OFF, 'if ( a.length >= 3 ) return; a.push( id );' ),
		TOGGLE( OFF, 'if ( a.length < 3 ) a.push( id );' ),
		'const tog = ( id ) => { const on = S.tops.includes( id ); if ( ! on && S.tops.length >= 3 ) return; this.setState( { tops: on ? S.tops.filter( ( x ) => x !== id ) : [ ...S.tops, id ] } ); };',
		'const tog = ( id ) => this.setState( ( s ) => ( { tops: s.tops.includes( id ) ? s.tops.filter( ( x ) => x !== id ) : s.tops.length >= 3 ? s.tops : [ ...s.tops, id ] } ) );',
	] ) {
		assert.deepEqual( tops( logic( tog ) ), [ null, 3 ], tog );
	}
	const method = 'tog( id ) { let a = this.state.tops.slice( 0 ); if ( a.includes( id ) ) { a = a.filter( ( x ) => x !== id ); } else if ( a.length < 3 ) { a.push( id ); } this.setState( { tops: a } ); }';
	assert.deepEqual( tops( logic( '', method ).replace( 'pick: () => tog( o.id ) } ) ), packs', 'pick: () => this.tog( o.id ) } ) ), packs' ) ), [ null, 3 ], 'a method of the component' );
} );

test( 'MUST FAIL: a pick the handler takes off only above two is a least of two; a handler with no cap takes every option', () => {
	assert.deepEqual( tops( logic( TOGGLE( `if ( a.length > 2 ) ${ OFF }`, 'if ( a.length < 3 ) a.push( id );' ) ) ), [ 2, 3 ] );
	assert.deepEqual( tops( logic( TOGGLE( 'if ( a.length > 2 ) a.splice( a.indexOf( id ), 1 );', 'a.push( id );' ) ) ), [ 2, 4 ] );
	assert.deepEqual( tops( logic( TOGGLE( `if ( a.length > 1 ) ${ OFF }`, 'a.push( id );' ) ) ), [ null, 4 ], 'one is the block\'s own least' );
	// The block holds twelve at most.
	const many = SOLD.map( ( x ) => ( 20 === x.n ? { ...x, items: 15 } : x ) );
	assert.deepEqual( answers( logic( TOGGLE( OFF, 'a.push( id );' ) ), many )[ 2 ], [ null, 12 ] );
} );

test( 'NEGATIVE: a handler that writes one value, tests another list or caps at one takes one answer; so does a priced question, an attribute\'s step and a flow with no logic', () => {
	assert.deepEqual( tops( logic( 'const tog = ( id ) => { this.setState( { tops: [ id ] } ); };' ) ), [ null, null ] );
	assert.deepEqual( tops( logic( 'const tog = ( id ) => { if ( L.length >= 3 ) return; this.setState( { tops: [ id ] } ); };' ) ), [ null, null ] );
	assert.deepEqual( tops( logic( TOGGLE( OFF, 'if ( a.length >= 1 ) return; a.push( id );' ) ) ), [ null, null ] );
	const capped = logic( TOGGLE( OFF, 'if ( a.length < 3 ) a.push( id );' ) );
	assert.deepEqual( answers( capped ), [ [ null, null ], [ null, 3 ], [ null, 3 ] ], 'the priced packs take one' );
	assert.deepEqual( answers( capped.replace( 'pack: o.id', 'pack: tog( o.id )' ) )[ 0 ], [ null, null ], 'a priced question, whatever its handler' );
	assert.deepEqual( answers( capped, SOLD, sale() ), [ [ null, null ], [ null, null ], [ null, 3 ] ], 'the block takes one answer on an attribute\'s step' );
	assert.deepEqual( answers( null ), [ [ null, null ], [ null, null ], [ null, null ] ] );
	assert.ok( questions( run( FLOW ).skeleton ).every( ( q ) => undefined === q.answersMax ) );
} );
