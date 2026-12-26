// Parts told apart by the content each shows (lib/skeleton-part-content.mjs, used by lib/skeleton-part-pairing.mjs): a draft element
// that prints a part's content is that part, content the block has no part for is no other part, and a part is never guessed from
// what is left over. The shapes are a block's parts and a draft's elements cut down to what decides.
// Run: node tools/run-tests.mjs tests/skeleton-part-content.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { fold, partName, printedField, contentParts } from '../lib/skeleton-part-content.mjs';
import { pairAbsorbed } from '../lib/skeleton-part-pairing.mjs';

const at = ( tag, extra = {} ) => ( { 1440: { _tag: tag, _position: 'static', width: 'auto', display: 'block', 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-width': '0px', ...extra } } );
const slots = ( paths ) => Object.fromEntries( paths.map( ( p, i ) => [ `s${ i }`, { slot: p, property: 'color' } ] ) );
const el = ( key, tag, kids = [], x = {} ) => ( { key, tag, kids, field: x.field ?? null, visible: { 1440: true }, box: { 1440: { w: x.w ?? 100, h: 40 } }, position: { 1440: x.position ?? 'static' }, words: x.words ?? '', attrs: {} } );
const all = ( e ) => e.kids.flatMap( ( k ) => [ k, ...all( k ) ] );
const cal = ( elements, text = {} ) => ( { elements, text, settings: slots( Object.keys( elements ).filter( Boolean ) ) } );
const pair = ( host, calibration, attributes = {} ) => pairAbsorbed( { host, absorbed: all( host ).map( ( element ) => ( { element, looks: null } ) ), kids: ( e ) => e.kids, calibration, finder: ( e ) => ( { tpl: e.key } ), fieldOf: ( e ) => e.field, attributes } );
const read = ( r ) => Object.fromEntries( Object.entries( r.slots ).map( ( [ p, f ] ) => [ p, f.tpl ] ) );

// A review card: a quote, its author and its date, three words parts in a row that nothing but their content tells apart.
const REVIEW = cal( { '': at( 'div', { width: '400px' } ), '.x__text': at( 'p' ), '.x__author': at( 'span' ), '.x__date': at( 'span' ) } );

test( 'MUST FAIL: a card\'s words parts pair by the field each element prints, whatever order the draft draws them in', () => {
	const host = el( 'Root/1#0', 'div', [
		el( 'Root/2#0', 'span', [], { words: 'Anonymous M.', field: 'who' } ),
		el( 'Root/3#0', 'span', [], { words: '2 years ago', field: 'date' } ),
		el( 'Root/4#0', 'p', [], { words: 'Had a lovely experience', field: 'text' } ),
	], { w: 400 } );
	assert.deepEqual( read( pair( host, REVIEW ) ), { '.x__author': 'Root/2#0', '.x__date': 'Root/3#0', '.x__text': 'Root/4#0' } );
} );

test( 'negative control: with no field to read, elements several parts fit are left unpaired, never guessed', () => {
	const host = el( 'Root/1#0', 'div', [ el( 'Root/2#0', 'span', [], { words: 'Anonymous M.' } ), el( 'Root/3#0', 'span', [], { words: '2 years ago' } ) ], { w: 400 } );
	const r = pair( host, REVIEW );
	assert.deepEqual( read( r ), {} );
	assert.equal( r.ambiguous.length, 2 );
} );

test( 'MUST FAIL: content the block has no part for (a review\'s headline) is none of the parts left over', () => {
	const two = cal( { '': at( 'div', { width: '400px' } ), '.x__text': at( 'p' ), '.x__rating': at( 'span' ) } );
	const host = el( 'Root/1#0', 'div', [ el( 'Root/2#0', 'h3', [], { words: 'Great service', field: 'title' } ), el( 'Root/3#0', 'p', [], { words: 'Had a lovely experience', field: 'text' } ) ], { w: 400 } );
	assert.deepEqual( read( pair( host, two ) ), { '.x__text': 'Root/3#0' } );
	const roleless = el( 'Root/1#0', 'div', [ el( 'Root/2#0', 'span', [], { words: 'Five out of five', field: 'd' } ), el( 'Root/3#0', 'p', [], { words: 'Had a lovely experience', field: 'text' } ) ], { w: 400 } );
	assert.deepEqual( read( pair( roleless, two ) ), { '.x__text': 'Root/3#0', '.x__rating': 'Root/2#0' }, 'negative control: a field that names no content leaves its element free' );
} );

test( 'MUST FAIL: the printed part is kept where the draft puts it in another box', () => {
	const c = cal( { '': at( 'div', { width: '400px' } ), '.x__head': at( 'div' ), '.x__head > .x__author': at( 'span' ), '.x__head > .x__rating': at( 'span' ), '.x__body': at( 'div' ), '.x__body > .x__text': at( 'p' ), '.x__body > .x__date': at( 'span' ) } );
	const host = el( 'Root/1#0', 'div', [
		el( 'Root/2#0', 'div', [ el( 'Root/3#0', 'p', [], { words: 'Had a lovely experience', field: 'text' } ), el( 'Root/6#0', 'span', [], { words: '2 years ago', field: 'date' } ), el( 'Root/4#0', 'span', [], { words: 'Anonymous M.', field: 'who' } ) ], { w: 200 } ),
		el( 'Root/5#0', 'p', [], { words: 'other' } ),
	], { w: 400 } );
	const got = read( pair( host, c ) );
	assert.equal( got[ '.x__head > .x__author' ], 'Root/4#0' );
	assert.equal( got[ '.x__body' ], 'Root/2#0', 'the wrapper is the part that holds most of what it holds' );
} );

test( 'MUST FAIL: a button whose words are the block\'s title is the header control, not the title inside it', () => {
	const c = cal( { '': at( 'div', { width: '400px' } ), '.x__header': at( 'button' ), '.x__header > .x__title': at( 'span' ) }, { title: { path: '.x__header > .x__title' } } );
	const host = el( 'Root/1#0', 'div', [ el( 'Root/2#0', 'button', [], { words: 'When will it arrive?' } ), el( 'Root/3#0', 'p', [], { words: 'Soon' } ) ], { w: 400 } );
	assert.equal( read( pair( host, c, { title: 'When will it arrive?' } ) )[ '.x__header' ], 'Root/2#0' );
} );

test( 'MUST FAIL: the only words of a row\'s link are the words its part draws, though the block names another row\'s words as the draft does', () => {
	const row = ( k ) => `.x__bar > .x__item:nth-of-type(${ k })`;
	const c = cal( { '': at( 'nav', { width: '900px' } ), '.x__bar': at( 'ul', { width: '500px' } ), [ row( 1 ) ]: at( 'li' ), [ `${ row( 1 ) } > .x__link` ]: at( 'a' ), [ `${ row( 1 ) } > .x__link > .x__link-text` ]: at( 'span' ), [ `${ row( 1 ) } > .x__mega` ]: at( 'div' ), [ `${ row( 1 ) } > .x__mega > .x__link` ]: at( 'button', { display: 'none' } ), [ `${ row( 1 ) } > .x__mega > .x__link > .x__label` ]: at( 'span' ) } );
	const host = el( 'Root/1#0', 'nav', [ 0, 1 ].map( ( i ) => el( `Root/2#${ i }`, 'a', [ el( `Root/3#${ i }`, 'span', [], { words: [ 'Home', 'About' ][ i ], field: 'label' } ) ] ) ), { w: 900 } );
	assert.equal( read( pair( host, c ) )[ `${ row( 1 ) } > .x__link > .x__link-text` ], 'Root/3#0' );
} );

test( 'MUST FAIL: a link in a run of words is only such a link, never a photo\'s link or a button', () => {
	const c = cal( { '': at( 'div', { width: '400px' } ), '.x__description': at( 'div' ), '.x__description > a': at( 'a', { display: 'inline' } ) } );
	const photo = el( 'Root/2#0', 'a', [ el( 'Root/3#0', 'img' ) ] );
	assert.deepEqual( read( pair( el( 'Root/1#0', 'div', [ photo, el( 'Root/4#0', 'p', [], { words: 'x1' } ) ], { w: 400 } ), c ) )[ '.x__description > a' ], undefined, 'a photo\'s link' );
	assert.deepEqual( read( pair( el( 'Root/1#0', 'div', [ el( 'Root/5#0', 'button', [], { words: 'Add to basket' } ), el( 'Root/4#0', 'p', [], { words: 'x1' } ) ], { w: 400 } ), c ) )[ '.x__description > a' ], undefined, 'a button' );
	assert.deepEqual( read( pair( el( 'Root/1#0', 'div', [ el( 'Root/5#0', 'a', [], { words: '+2' } ), el( 'Root/4#0', 'p', [], { words: 'x1' } ) ], { w: 400 } ), c ) )[ '.x__description > a' ], undefined, 'a link beside other elements' );
	assert.deepEqual( read( pair( el( 'Root/1#0', 'div', [ el( 'Root/7#0', 'div', [ el( 'Root/5#0', 'button', [], { words: 'Add to basket' } ) ], { w: 100 } ), el( 'Root/4#0', 'p', [], { words: 'x1' } ) ], { w: 400 } ), c ) )[ '.x__description > a' ], undefined, 'a button alone in its box' );
	const prose = el( 'Root/1#0', 'div', [ el( 'Root/4#0', 'p', [ el( 'Root/5#0', 'a', [], { words: 'see sizes' } ) ], { words: 'Gift-boxed,' } ) ], { w: 400 } );
	assert.equal( read( pair( prose, c ) )[ '.x__description > a' ], 'Root/5#0', 'negative control: a link in a paragraph' );
} );

test( 'MUST FAIL: with nothing inside it placed, the host\'s own box is one of the block\'s own boxes', () => {
	const c = cal( { '': at( 'div', { width: '400px' } ), '.x__body': at( 'div' ), '.x__body > .x__a': at( 'div' ), '.x__body > .x__a > .x__one': at( 'span' ), '.x__body > .x__a > .x__two': at( 'span' ), '.x__body > .x__b': at( 'span' ) } );
	const host = el( 'Root/1#0', 'div', [ el( 'Root/6#0', 'img' ), el( 'Root/2#0', 'div', [ el( 'Root/3#0', 'span', [], { words: 'one two' } ), el( 'Root/4#0', 'span', [], { words: 'three four' } ) ], { w: 200 } ) ], { w: 400 } );
	assert.equal( read( pair( host, c ) )[ '.x__body' ], 'Root/2#0' );
} );

const names = ( parts, els, attributes = {} ) => {
	const r = contentParts( { parts: parts.map( ( p ) => ( 'string' === typeof p ? { id: p, name: p } : p ) ), els: els.map( ( e ) => ( 'string' === typeof e ? { id: e, field: e, words: e } : e ) ), attributes } );
	return { parts: Object.fromEntries( [ ...r.parts ].map( ( [ e, p ] ) => [ e, [ ...p ].sort() ] ) ), reserved: [ ...r.reserved ].sort() };
};

test( 'MUST FAIL: a field goes to the part of its own name, then to the one part whose words it holds, then to the one part of its role', () => {
	assert.deepEqual( names( [ 'author', 'name' ], [ 'name' ] ).parts, { name: [ 'name' ] } );
	assert.deepEqual( names( [ 'price' ], [ 'priceWas', 'price' ] ).parts, { price: [ 'price' ] }, 'its own name before a name that holds it' );
	assert.deepEqual( names( [ 'price', 'title' ], [ 'priceLabel', 'name' ] ).parts, { priceLabel: [ 'price' ], name: [ 'title' ] } );
	assert.deepEqual( names( [ 'price' ], [ 'priceLabel', 'priceWas' ] ).parts, {}, 'two fields holding a part\'s word give it to neither' );
	assert.deepEqual( names( [ 'title', 'tag' ], [ 'saveLabel', 'name' ] ).parts, { name: [ 'title' ] }, 'a saving\'s label is the saving, never the title' );
	assert.deepEqual( names( [ 'label', 'heading' ], [ 'name' ] ).parts, {}, 'two parts of one role are no one\'s by role' );
	assert.deepEqual( names( [ 'total-label', 'meta' ], [ 'name' ] ).parts, {}, 'a total\'s label is not a label' );
} );

test( 'MUST FAIL: a part printed by a text setting goes by the setting\'s name, else by the value the skeleton wrote into it', () => {
	assert.deepEqual( names( [ { id: 'p1', name: 'line', setting: 'quote' } ], [ 'text' ] ).parts, { text: [ 'p1' ] } );
	const says = ( words ) => [ { id: 'e1', field: null, words: words[ 0 ] }, { id: 'e2', field: null, words: words[ 1 ] } ];
	const part = [ { id: 'p1', name: 'line', setting: 'badge' } ];
	assert.deepEqual( names( part, says( [ 'Baker’s  pick', 'New' ] ), { badge: 'Baker\'s pick' } ).parts, { e1: [ 'p1' ] } );
	assert.deepEqual( names( part, says( [ 'New', 'New' ] ), { badge: 'New' } ).parts, {}, 'two elements saying it leave it unpaired' );
	assert.deepEqual( names( part, says( [ '', 'New' ] ), { badge: '' } ).parts, {}, 'an empty setting says nothing' );
} );

test( 'MUST FAIL: only a field that names content is kept from the other parts, and only beside parts that show content', () => {
	assert.deepEqual( names( [ 'quote' ], [ 'quote', 'title', 'd', 'saveLabel' ] ).reserved, [ 'title' ] );
	assert.deepEqual( names( [], [ 'title' ] ).reserved, [] );
	assert.deepEqual( names( [ { id: 'a', name: 'title' }, { id: 'b', name: 'title' } ], [ 'title' ] ).parts, { title: [ 'a', 'b' ] }, 'a part drawn in two places is left for structure to choose' );
} );

test( 'partName, printedField and fold read what the block and the draft name', () => {
	assert.deepEqual( [ '.sgs-x__list > .sgs-x__review-date:nth-of-type(n)', '.sgs-x__description > a', '.sgs-x__badge::after', '' ].map( partName ), [ 'review-date', null, null, null ] );
	const hole = ( p ) => ( { where: 'text', path: p } );
	assert.equal( printedField( { tag: 'span', holes: [ hole( 'r.who' ) ] }, 'Root/5#0' ), 'who' );
	assert.equal( printedField( { tag: 'span', holes: [ hole( 'r.who' ), hole( 'r.date' ) ] }, 'Root/5#0' ), null, 'two fields run together are neither' );
	assert.equal( printedField( { tag: 'span', holes: [ hole( 'name' ) ] }, 'Root>Card@4#0/5#0' ), 'name', 'a component\'s prop' );
	assert.equal( printedField( { tag: 'span', holes: [ hole( 'name' ) ] }, 'Root/5#0' ), null, 'a page\'s own value is no item field' );
	assert.equal( printedField( null, 'Root/5#0' ), null );
	assert.equal( fold( ' “Baker’s”\n pick – now ' ), '"Baker\'s" pick - now' );
} );

// Numbered steps: each a number, a title and a description, where a step's only sentence is a words element that the kind, place and
// paint of the title and the description both fit. The skeleton wrote the steps as a list setting's items (`steps: [ { number, title } ]`,
// lib/skeleton-numbered-steps.mjs), so the element whose words are an item's title is the title part (Eye Care's lenses page, where
// the steps' sentences were paired with no part and the fourth was left a problem).
const stepParts = ( k ) => ( { [ `.x__step:nth-of-type(${ k })` ]: at( 'li' ), [ `.x__step:nth-of-type(${ k }) > .x__number` ]: at( 'span', { 'background-color': 'rgb(0, 0, 0)' } ), [ `.x__step:nth-of-type(${ k }) > .x__title` ]: at( 'h3' ), [ `.x__step:nth-of-type(${ k }) > .x__description` ]: at( 'p' ) } );
const STEPS = cal( { '': at( 'ol', { width: '400px' } ), ...stepParts( 1 ), ...stepParts( 2 ) } );
const FIRST = 'Choose a frame and add your prescription.';
const SECOND = 'Pick your lenses.';
const li = ( n, number, sentence ) => el( `Root/${ n }#0`, 'li', [ el( `Root/${ n + 1 }#0`, 'span', [], { words: number } ), el( `Root/${ n + 2 }#0`, 'span', [], { words: sentence } ) ], { w: 300 } );
const steps = () => el( 'Root/1#0', 'ol', [ li( 2, '1', FIRST ), li( 5, '2', SECOND ) ], { w: 400 } );

test( 'MUST FAIL: the element whose words are a list setting item\'s title is the title part', () => {
	const got = read( pair( steps(), STEPS, { steps: [ { number: '1', title: FIRST }, { number: '2', title: SECOND } ] } ) );
	assert.equal( got[ '.x__step:nth-of-type(1) > .x__title' ], 'Root/4#0' );
	assert.equal( got[ '.x__step:nth-of-type(2) > .x__title' ], 'Root/7#0' );
} );

test( 'MUST FAIL: the same sentence written as an item\'s description is the description part', () => {
	const got = read( pair( steps(), STEPS, { steps: [ { number: '1', title: 'One', description: FIRST }, { number: '2', title: 'Two', description: SECOND } ] } ) );
	assert.equal( got[ '.x__step:nth-of-type(1) > .x__description' ], 'Root/4#0' );
} );

test( 'negative control: with no item field holding the sentence, title and description both fit and it is left unpaired', () => {
	const r = pair( steps(), STEPS, { steps: [ { number: '1', title: 'Something else' } ] } );
	assert.equal( Object.values( read( r ) ).includes( 'Root/4#0' ), false );
	assert.ok( r.ambiguous.some( ( a ) => 'Root/4#0' === a.key ) );
} );

test( 'negative control: an item field no part is named for (a step\'s icon) pairs nothing', () => {
	assert.equal( Object.values( read( pair( steps(), STEPS, { steps: [ { icon: FIRST } ] } ) ) ).includes( 'Root/4#0' ), false );
} );

// A card of a title over a subtitle: the list pass writes a count beside the name into the subtitle key (item-roles.json
// `takesUnmatched`), so the pairing pairs the element printing it with the subtitle part too (the clone's count had the block's
// default size and colour where the draft sets its own, because the pairing left the count with no part).
const BRAND_CARD = cal( { '': at( 'div', { width: '400px' } ), '.x__title': at( 'span' ), '.x__subtitle': at( 'span' ), '.x__no-image-label': at( 'span' ) }, {} );
const brand = ( countField, x = {} ) => el( 'Root/1#0', 'div', [ el( 'Root/2#0', 'span', [], { words: 'Ray-Ban', field: 'name' } ), el( 'Root/3#0', 'span', [], { words: '48 frames', field: countField, ...x } ) ], { w: 400 } );

test( 'MUST FAIL: a count printed beside a name is the subtitle part\'s content, as the list pass writes it', () => {
	assert.deepEqual( read( pair( brand( 'count' ), BRAND_CARD ) ), { '.x__title': 'Root/2#0', '.x__subtitle': 'Root/3#0' } );
} );

test( 'negative control: a field the list pass never puts in the subtitle stays out of it', () => {
	const only = cal( { '': at( 'div', { width: '400px' } ), '.x__title': at( 'span' ) } );
	assert.deepEqual( read( pair( brand( 'count' ), only ) ), { '.x__title': 'Root/2#0' }, 'no subtitle part: the count stays with no part' );
	assert.deepEqual( read( pair( brand( 'url' ), BRAND_CARD ) ), { '.x__title': 'Root/2#0' }, 'an address is never a subtitle' );
	assert.equal( read( pair( brand( 'frameCount' ), BRAND_CARD ) )[ '.x__subtitle' ], undefined, 'a field with a word of its own is about that word, not the subtitle' );
	assert.equal( read( pair( brand( 'count' ), BRAND_CARD ) )[ '.x__no-image-label' ], undefined, 'the no-photo label is never the count' );
} );

test( 'MUST FAIL: takeUnmatched gives the first text field of the unmatched role the open subtitle key, and skips pictures, colours and addresses', async () => {
	const { takeUnmatched } = await import( '../lib/fill-list-content.mjs' );
	const keys = [ { key: 'title' }, { key: 'subtitle' } ];
	assert.deepEqual( takeUnmatched( [ { name: 'count', text: true }, { name: 'price', text: true } ], keys ), { count: 'subtitle' }, 'one key, the first field' );
	assert.deepEqual( takeUnmatched( [ { name: 'count', text: false }, { name: 'img', image: true, text: true }, { name: 'bg', style: 'color', text: true }, { name: 'href', text: true } ], keys ), {} );
	assert.deepEqual( takeUnmatched( [ { name: 'count', text: true } ], [ { key: 'title' } ] ), {}, 'no subtitle key' );
	assert.deepEqual( takeUnmatched( [ { name: 'count', text: true } ], [ { key: 'subtitle', type: 'number' } ] ), {}, 'a key that is no string' );
} );

// A product card as the block draws it: a picture in a link with a saving badge over it, a title holding its link, a price holding an
// unnamed run beside an old price, and a tag. The draft's card lays its pill inside the picture's link.
const PILL = { 'background-color': 'rgb(255, 210, 0)' };
const CARD = cal( {
	'': at( 'article', { width: '400px' } ), '.x__media': at( 'div', PILL ), '.x__media > a': at( 'a' ), '.x__media > a > .x__image': at( 'img' ), '.x__media > .x__saving-badge': at( 'span', { ...PILL, _position: 'absolute' } ),
	'.x__body': at( 'div' ), '.x__body > .x__title': at( 'h3' ), '.x__body > .x__title > .x__source': at( 'a' ), '.x__body > .x__description': at( 'p' ),
	'.x__body > .x__prices': at( 'div' ), '.x__body > .x__prices > .x__price': at( 'span' ), '.x__body > .x__prices > .x__price > span': at( 'span' ), '.x__body > .x__prices > .x__rrp': at( 's' ), '.x__body > .x__tag': at( 'span', PILL ),
}, { savingLabel: { path: '.x__media > .x__saving-badge' } } );
[ '.x__body > .x__tag', '.x__media > .x__saving-badge' ].forEach( ( slot, i ) => ( CARD.settings[ `fill${ i }` ] = { slot, property: 'background-color' } ) );
const card = ( over, looks, unit = 'per box', painted = false ) => {
	const host = el( 'Root/1#0', 'div', [
		{ ...el( 'Root/2#0', 'a', [ ...( painted ? [] : [ el( 'Root/3#0', 'img' ) ] ), el( 'Root/4#0', 'span', [], { words: 'Build your own', position: 'absolute', ...over } ) ] ), attrs: painted ? { style: 'background-image: url("box.jpg")' } : {} },
		el( 'Root/5#0', 'div', [
			el( 'Root/6#0', 'a', [], { words: 'Zookies', field: 'name' } ),
			el( 'Root/7#0', 'p', [], { words: 'Stuffed cookies.', field: 'short' } ),
			el( 'Root/8#0', 'div', [ el( 'Root/9#0', 'span', [], { words: 'from £15', field: 'priceLabel' } ), el( 'Root/10#0', 'span', [], { words: unit, field: 'unit' } ) ] ),
		] ),
	], { w: 400 } );
	return read( pairAbsorbed( { host, absorbed: all( host ).map( ( element ) => ( { element, looks: 'Root/4#0' === element.key ? looks : null } ) ), kids: ( e ) => e.kids, calibration: CARD, finder: ( e ) => ( { tpl: e.key } ), fieldOf: ( e ) => e.field, attributes: {} } ) );
};

test( 'MUST FAIL: a product card\'s name, price and pill are its title, price and tag, though the pill lies in the picture\'s link and the block has a saving badge', () => {
	const got = card( { field: 'badge' }, [ 'background' ] );
	assert.equal( got[ '.x__body > .x__title' ], 'Root/6#0', 'the name' );
	assert.equal( got[ '.x__body > .x__prices > .x__price' ], 'Root/9#0', 'the price' );
	assert.equal( got[ '.x__body > .x__tag' ], 'Root/4#0', 'the pill' );
	assert.equal( got[ '.x__media > .x__saving-badge' ], undefined );
	const ground = card( { field: 'badge' }, [ 'background' ], '£1.19 a cookie', true );
	assert.equal( ground[ '.x__body > .x__tag' ], 'Root/4#0', 'a picture painted as the link\'s own ground' );
	assert.equal( ground[ '.x__body > .x__prices > .x__rrp' ], undefined, 'a price per piece is no old price' );
	assert.equal( got[ '.x__body > .x__prices > .x__rrp' ], undefined, 'a unit is no old price' );
} );

test( 'negative control: plain words in a picture\'s link are the link\'s own words, and a saving pill is no tag', () => {
	assert.equal( card( { field: 'badge', position: 'static' }, null )[ '.x__body > .x__tag' ], undefined, 'words with no box of their own' );
	assert.equal( card( { field: 'badge' }, [ 'background' ], '£20' )[ '.x__body > .x__prices > .x__rrp' ], 'Root/10#0', 'an amount beside the price is the old price' );
	assert.equal( card( { field: 'saving' }, [ 'background' ] )[ '.x__body > .x__tag' ], undefined, 'a field about the saving' );
} );

test( 'MUST FAIL: a word and its other endings are one word: a `saveLabel` is the `savingLabel`, and the brand beside it is not', () => {
	const saving = { id: 's', name: 'saving-badge', setting: 'savingLabel' };
	assert.deepEqual( names( [ saving, 'title' ], [ 'saveLabel', 'brand', 'name' ] ).parts, { saveLabel: [ 's' ], name: [ 'title' ] } );
	assert.deepEqual( names( [ saving ], [ 'label' ] ).parts, {}, 'a plain label is no saving' );
	assert.deepEqual( names( [ 'use' ], [ 'used', 'user' ] ).parts, {}, 'a short word is compared whole' );
} );

test( 'MUST FAIL: a part named for something of its own is no rival for a role, and a badge is a tag', () => {
	assert.deepEqual( names( [ 'title', { id: 's', name: 'saving-badge', setting: 'savingLabel' } ], [ 'name' ] ).parts, { name: [ 'title' ] } );
	assert.deepEqual( names( [ 'tag', { id: 's', name: 'saving-badge', setting: 'savingLabel' } ], [ 'badge' ] ).parts, { badge: [ 'tag' ] } );
	assert.deepEqual( names( [ 'saving-badge' ], [ 'badge' ] ).parts, {}, 'a badge that names no saving is not the saving' );
	assert.deepEqual( names( [ 'tag', 'ribbon' ], [ 'badge' ] ).parts, {}, 'two parts of one role' );
} );
