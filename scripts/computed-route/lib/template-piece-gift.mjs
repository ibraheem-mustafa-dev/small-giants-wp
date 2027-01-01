// The gift choice beside the product template's buy box (Spec 48 FR-48-96; the plugin's sgs/gift-order, Spec 27 FR-30-21):
// where the draft's buy box holds a tick box that sends the shopper's gift note with the item being added, one working
// `sgs/gift-order` stands directly after the `sgs/buybox`, as the hand-built product page has it, instead of the static
// tick the buy box run left as a note.
//
// Found from the logic, never from the tick's words. The buy box run is the one lib/template-piece-buybox.mjs::locateRun
// finds (the record's surface `find.surface`, parts homed on `find.after`). A tick box in it (an input of type checkbox)
// is the gift choice when:
//   - its change handler sets a state key K (lib/shop-parts-logic.mjs::effectOf);
//   - the add control of the run (a button whose handler appends a record, effectOf `appends`) guards, by a test reading
//     K, a call carrying an object one of whose values reads a key M;
//   - and a textarea the draft shows only while K holds (inside `<sc-if value="{{ K }}">` in the run) takes its value from M.
// That is a switch that sends a note with the order: the block's basket switch and note. Its settings come from the draft
// where the block holds them, each named in `find.settings`: `label` the first words of the tick's label, `help` the rest,
// `placeholder` the textarea's placeholder, `limit` the length its change handler cuts the note to (`.slice( 0, N )`).
// None of them paints a CSS property; the block's look is Fill's, read at the draft element holding the tick (its
// draftRef) and, part by part, at the elements `find.slots` names (its draftSlots). A tick box that is not such a switch, two that are, or none leaves the gift as the buy box's note.
import { countBlocks } from './template-pieces.mjs';
import { locateRun } from './template-piece-buybox.mjs';
import { draftLogic, refKey, treeNodes } from './template-piece-draft.mjs';
import { parseTemplate } from './shop-parts-read.mjs';
import { effectOf, valuesOf } from './shop-parts-logic.mjs';
import { SERVED_ROOT } from './key-space.mjs';

const bare = ( v ) => String( v ?? '' ).replace( /^\{\{\s*|\s*\}\}$/g, '' ).trim();
const last = ( v ) => bare( v ).split( '.' ).pop();
const handler = ( el ) => bare( el?.attrs?.onChange ?? el?.attrs?.onchange ?? el?.attrs?.onClick ?? el?.attrs?.onclick ?? '' );
const squash = ( t ) => String( t ).replace( /\s+/g, ' ' ).trim();

// Every element of a parsed template below `node`, depth-first.
export function* below( node ) {
	for ( const c of node.children || [] ) {
		if ( c.tag ) {
			yield c;
			yield* below( c );
		}
	}
}
export const ancestors = ( el ) => {
	const out = [];
	for ( let n = el.parent; n; n = n.parent ) {
		out.push( n );
	}
	return out;
};
// The name a node reads: an identifier's, or a member's last name.
const nameOf = ( n ) => ( 'Identifier' === n?.type ? n.name : 'MemberExpression' === n?.type && ! n.computed ? n.property.name : null );
const reads = ( L, top, key ) => L.all.some( ( n ) => n.start >= top.start && n.end <= top.end && nameOf( n ) === key && ( 'Identifier' !== n.type || 'MemberExpression' !== L.parent.get( n )?.type || L.parent.get( n ).object === n ) );

// The note keys an add handler sends when `key` holds: the keys read by the values of an object handed to a call the
// test of `key` guards.
function sentWhen( L, addExpr, key ) {
	const out = new Set();
	for ( const fn of valuesOf( L, addExpr ) ) {
		const inside = L.all.filter( ( n ) => n.start >= fn.start && n.end <= fn.end );
		for ( const t of inside.filter( ( n ) => ( 'IfStatement' === n.type || 'ConditionalExpression' === n.type ) && reads( L, n.test, key ) ) ) {
			for ( const call of L.all.filter( ( n ) => 'CallExpression' === n.type && n.start >= t.consequent.start && n.end <= t.consequent.end ) ) {
				for ( const obj of call.arguments.filter( ( a ) => 'ObjectExpression' === a.type ) ) {
					for ( const p of obj.properties.filter( ( x ) => 'ObjectProperty' === x.type ) ) {
						L.all.filter( ( n ) => n.start >= p.value.start && n.end <= p.value.end ).map( nameOf ).filter( Boolean ).forEach( ( k ) => out.add( k ) );
					}
				}
			}
		}
	}
	return out;
}

// The length a change handler cuts its value to (`.slice( 0, N )`), or null.
export function cutTo( L, expr ) {
	for ( const fn of valuesOf( L, expr ) ) {
		const cut = L.all.find( ( n ) => n.start >= fn.start && n.end <= fn.end && 'CallExpression' === n.type && 'slice' === n.callee?.property?.name && 0 === n.arguments[ 0 ]?.value && 'NumericLiteral' === n.arguments[ 1 ]?.type );
		if ( cut ) {
			return cut.arguments[ 1 ].value;
		}
	}
	return null;
}

const wordsOf = ( el ) => squash( ( el.children || [] ).map( ( c ) => ( c.tag ? wordsOf( c ) : c.text ) ).join( ' ' ) );
const HOLE = /\{\{\s*([^}]*?)\s*\}\}/g;

// Which number of the block's count line (%1$d used, %2$d the limit, %3$d left) a hole of the draft's counter shows: a length taken
// from another number is what is left, a length alone what is used, and the limit itself the limit. Null for any other value.
function countNumber( L, expr, limit ) {
	const found = new Set( valuesOf( L, expr ).map( ( v ) => {
		const inside = ( top ) => L.all.filter( ( n ) => n.start >= top.start && n.end <= top.end );
		const measures = ( top ) => inside( top ).some( ( n ) => 'MemberExpression' === n.type && 'length' === n.property?.name );
		if ( ! measures( v ) ) {
			return 'NumericLiteral' === v.type && v.value === limit ? '%2$d' : null;
		}
		return inside( v ).some( ( n ) => 'BinaryExpression' === n.type && '-' === n.operator && measures( n.right ) ) ? '%3$d' : '%1$d';
	} ) );
	return 1 === found.size ? [ ...found ][ 0 ] : null;
}

// The draft's counter line among what shows with the note box (`shows`), as the block's count line: its words with each hole as the
// number it shows, and the element holding it: { text, el }. Null where no one line shows a length of the note with every hole read.
function countLine( L, shows, limit ) {
	const holders = new Set();
	for ( const el of below( shows ) ) {
		if ( 'textarea' === el.tag || ! ( el.children || [] ).some( ( c ) => ! c.tag && /\{\{/.test( c.text ) ) ) {
			continue;
		}
		let holder = el;
		while ( holder.parent && holder.parent !== shows && ! wordsOf( holder ).replace( HOLE, '' ).trim() ) {
			holder = holder.parent;
		}
		holders.add( holder );
	}
	const lines = [ ...holders ].map( ( el ) => {
		let unread = false;
		let measured = false;
		const holed = wordsOf( el ).replace( HOLE, ( whole, expr ) => {
			const n = countNumber( L, expr, limit );
			unread = unread || ! n;
			measured = measured || ( !! n && '%2$d' !== n );
			return n ?? whole;
		} );
		const text = null === limit ? holed : holed.replace( new RegExp( `(?<![\\d%])${ limit }(?!\\d)`, 'g' ), '%2$d' );
		return unread || ! measured ? null : { text, el };
	} ).filter( Boolean );
	return 1 === lines.length ? lines[ 0 ] : null;
}

// The block's count line for a branch: the draft's counter (countLine); '' where nothing in it shows a length, so the block draws
// none; null where a length shows that cannot be read as a line, so the block keeps its own.
export function draftCounter( L, shows, limit ) {
	const line = L ? countLine( L, shows, limit ) : null;
	if ( line ) {
		return line.text;
	}
	const holes = [ ...below( shows ) ].flatMap( ( el ) => ( el.children || [] ).filter( ( c ) => ! c.tag ).flatMap( ( c ) => [ ...c.text.matchAll( HOLE ) ].map( ( m ) => m[ 1 ] ) ) );
	const measured = ( expr ) => /\.length\b/.test( expr ) || ( !! L && valuesOf( L, expr ).some( ( v ) => L.all.some( ( n ) => n.start >= v.start && n.end <= v.end && 'MemberExpression' === n.type && 'length' === n.property?.name ) ) );
	return holes.some( measured ) ? null : '';
}

// The tick boxes that show a note box: a tick box (`ticks`: [ { key, el } ]) whose checked value is the test of an `sc-if` that shows
// a textarea (`all`: every element of the parsed template), and `box`, the smallest element holding both, which holds no loop.
export function noteSwitches( ticks, all ) {
	const out = [];
	for ( const tick of ticks ) {
		const value = bare( tick.el.attrs.checked );
		if ( ! value ) {
			continue;
		}
		const areas = all.filter( ( el ) => 'textarea' === el.tag && ancestors( el ).some( ( a ) => 'sc-if' === a.tag && bare( a.attrs?.value ) === value ) );
		for ( const area of areas ) {
			const box = ancestors( tick.el ).find( ( a ) => ancestors( area ).includes( a ) );
			if ( box && box.parent && ! [ ...below( box ) ].some( ( c ) => 'sc-for' === c.tag ) ) {
				out.push( { tick, area, box } );
			}
		}
	}
	return out;
}

// What the ticked switch shows besides the note box (`area`): the condition that shows it (its nearest `sc-if`) holds `fields`, the
// other form fields (a text input, a select or another textarea; a tick box or radio is a choice, not a field), and `words`, whether
// any words show there (a label, a counter line such as "{{ left }} characters left").
export function shownWithNote( area ) {
	const shows = ancestors( area ).find( ( a ) => 'sc-if' === a.tag );
	if ( ! shows ) {
		return null;
	}
	const fields = [ ...below( shows ) ].filter( ( el ) => el !== area && ( [ 'textarea', 'select' ].includes( el.tag ) || ( 'input' === el.tag && ! /^(checkbox|radio|hidden|submit|button|reset|image)$/i.test( String( el.attrs?.type || 'text' ) ) ) ) );
	const words = [ ...below( shows ) ].some( ( el ) => 'textarea' !== el.tag && ( el.children || [] ).some( ( c ) => ! c.tag && squash( c.text ) ) );
	return { fields, words, shows };
}

// The words of a basket switch and the note box it shows, each written to the block setting `settings` names (the gift piece's
// `find.settings` in data/template-pieces.json): `label` the first words of the tick's label (`tick`, a parsed template element),
// `help` the rest, `placeholder` the note box's (`area`) placeholder, `limit` the length its change handler cuts the note to (read
// on the draft's logic `L`). What the ticked switch shows (shownWithNote) sets two more: `fields` takes 'note' where the note box is
// the only field it shows (no recipient name), and `count` takes the draft's counter line with the block's numbers in its holes
// ("%3$d characters left"), or '' where it shows no words at all (no counter line). Returns
// { attributes, notes, elements }: a label that shows a value keeps the block's own words, with a note. `elements` are the draft
// elements the switch's parts are drawn by, each absent where the draft draws none: `switch` (the tick's label), `tick`, `label` (its
// first words), `help` (its second), `note` (the note box) and `count` (the counter line); `note` and `count` show only once ticked.
export function switchWords( { tick, area, L, settings = {} } ) {
	const s = settings || {};
	const attributes = {};
	const notes = [];
	const label = ancestors( tick ).find( ( a ) => 'label' === a.tag );
	const worded = label ? [ ...below( label ) ].filter( ( el ) => ( el.children || [] ).some( ( c ) => ! c.tag && squash( c.text ) ) ) : [];
	const texts = worded.flatMap( ( el ) => el.children.filter( ( c ) => ! c.tag && squash( c.text ) ).map( ( c ) => squash( c.text ) ) );
	if ( texts.some( ( t ) => /\{\{/.test( t ) ) ) {
		notes.push( "the tick's label shows a value, so its words are left to the block's own" );
	} else if ( texts.length ) {
		s.label && ( attributes[ s.label ] = texts[ 0 ] );
		s.help && texts.length > 1 && ( attributes[ s.help ] = texts.slice( 1 ).join( ' ' ) );
	}
	s.placeholder && area.attrs.placeholder && ( attributes[ s.placeholder ] = area.attrs.placeholder );
	const limit = s.limit && L ? cutTo( L, handler( area ) ) : null;
	null !== limit && ( attributes[ s.limit ] = limit );
	const shown = shownWithNote( area );
	shown && s.fields && ! shown.fields.length && ( attributes[ s.fields ] = 'note' );
	const line = shown?.words && L ? countLine( L, shown.shows, limit ) : null;
	shown && s.count && ( line || ! shown.words ) && ( attributes[ s.count ] = line?.text ?? '' );
	return { attributes, notes, elements: { switch: label, tick, label: worded[ 0 ], help: worded[ 1 ], note: area, count: line?.el } };
}

export function place( ctx, piece ) {
	const { key, tree } = ctx;
	const note = ( why ) => ( { notes: [ `${ key }: piece "${ piece.id }" (${ piece.block }) is not placed: ${ why }` ] } );
	if ( countBlocks( tree, piece.block ) ) {
		return { notes: [ `${ key }: piece "${ piece.id }": the tree already holds ${ piece.block }` ] };
	}
	const boxes = treeNodes( tree ).filter( ( r ) => r.node.name === piece.find.after );
	if ( 1 !== boxes.length ) {
		return note( `the tree holds ${ boxes.length } ${ piece.find.after } to stand beside` );
	}
	const found = locateRun( ctx, piece.find.surface, piece.find.after );
	const L = draftLogic( ctx.draftSource );
	if ( found.why || ! L ) {
		return note( found.why || 'the surface\'s draft has no logic to read the tick box\'s effect' );
	}
	const { index, run, inRun } = found;
	const template = parseTemplate( ctx.draftSource );
	const byTpl = new Map( [ ...below( template ) ].filter( ( el ) => null !== el.tpl ).map( ( el ) => [ el.tpl, el ] ) );
	const elOf = ( e ) => ( 'Root' === e.template ? byTpl.get( Number( e.tpl ) ) : null );
	const runEls = run.map( ( k ) => elOf( index.byKey.get( k ) ) ).filter( Boolean );
	const inRunEl = ( el ) => runEls.some( ( r ) => r === el || ancestors( el ).includes( r ) );
	const ticks = index.elements.filter( ( e ) => 'input' === e.tag && inRun( e.key ) && 'checkbox' === String( elOf( e )?.attrs?.type || '' ).toLowerCase() );
	if ( ! ticks.length ) {
		return note( 'the buy box holds no tick box' );
	}
	const addEls = index.elements.filter( ( e ) => inRun( e.key ) && [ 'button', 'a' ].includes( e.tag ) && handler( elOf( e ) ) && effectOf( L, handler( elOf( e ) ) ).appends );
	const adds = addEls.map( ( e ) => handler( elOf( e ) ) );
	const gifts = [];
	for ( const tick of ticks ) {
		for ( const k of effectOf( L, handler( elOf( tick ) ) ).sets ) {
			const sent = new Set( adds.flatMap( ( a ) => [ ...sentWhen( L, a, k ) ] ) );
			const areas = [ ...below( template ) ].filter( ( el ) => 'textarea' === el.tag && inRunEl( el ) && sent.has( last( el.attrs.value ) ) && ancestors( el ).some( ( a ) => 'sc-if' === a.tag && k === bare( a.attrs.value ) ) );
			if ( 1 === areas.length ) {
				gifts.push( { tick, key: k, area: areas[ 0 ] } );
			}
		}
	}
	if ( 1 !== gifts.length ) {
		return note( gifts.length ? `${ gifts.length } tick boxes each send a note with the item (${ gifts.map( ( g ) => g.tick.key ).join( ', ' ) })` : `no tick box in the buy box (${ ticks.map( ( t ) => t.key ).join( ', ' ) }) sends a note with the item being added, so none is a gift choice` );
	}
	const { tick, area } = gifts[ 0 ];
	const words = switchWords( { tick: elOf( tick ), area, L, settings: piece.find.settings } );
	const attributes = words.attributes;
	const notes = words.notes.map( ( n ) => `${ key }: piece "${ piece.id }": ${ n }` );
	// The gift's own element: the tick's widest ancestor in the buy box that holds no add control.
	let holder = tick.key;
	for ( let up = index.byKey.get( holder )?.parentKey; index.byKey.has( up ) && inRun( up ) && ! addEls.some( ( a ) => index.within( a.key, up ) ); up = index.byKey.get( up ).parentKey ) {
		holder = up;
	}
	const node = { name: piece.block, attributes, innerBlocks: [], draftRef: { tpl: holder } };
	// Each part of the switch is read at the draft element that draws it (`find.slots`, part to the block's element path), the parts
	// only the ticked switch shows with the draft ticked (they are in the template and not in the page at rest).
	const shows = shownWithNote( area )?.shows;
	for ( const [ part, slot ] of Object.entries( piece.find.slots || {} ) ) {
		const drawn = words.elements[ part ];
		if ( null === ( drawn?.tpl ?? null ) ) {
			continue;
		}
		node.draftSlots = { ...node.draftSlots, [ slot ]: { tpl: `Root/${ drawn.tpl }#0` } };
		if ( ancestors( drawn ).includes( shows ) ) {
			node.draftSlotReveals = { ...node.draftSlotReveals, [ slot ]: { component: SERVED_ROOT, keys: { [ gifts[ 0 ].key ]: true } } };
		}
	}
	const box = boxes[ 0 ];
	// A buy box whose own draft element holds the tick (it took the information column, lib/template-piece-buybox.mjs::takeColumn)
	// keeps the gift among its inner blocks, between its choices and its add-to-cart form, as the draft draws it: the first inner
	// block after those above the price (`extrasBeforeCount`), counted by `extrasBeforeCartCount`. A block already there that the
	// draft draws above the gift (content only some products' pages draw) stays above it.
	const boxRef = 'string' === typeof box.node.draftRef?.tpl ? box.node.draftRef.tpl : null;
	if ( boxRef && index.within( holder, boxRef ) ) {
		const before = Number( box.node.attributes?.extrasBeforeCount ) || 0;
		const between = Number( box.node.attributes?.extrasBeforeCartCount ) || 0;
		box.node.innerBlocks = box.node.innerBlocks || [];
		const at = before + box.node.innerBlocks.slice( before, before + between ).filter( ( n ) => index.order( refKey( n ) ) < index.order( holder ) ).length;
		box.node.innerBlocks.splice( at, 0, node );
		box.node.attributes.extrasBeforeCartCount = between + 1;
		return { tree, placed: [ { id: piece.id, block: piece.block, at: `inside ${ piece.find.after }, between its choices and its add-to-cart form (inner block ${ at + 1 }, extrasBeforeCartCount ${ between + 1 }), read at ${ holder } (the tick ${ tick.key })`, settings: Object.keys( attributes ) } ], notes };
	}
	box.list.splice( box.list.indexOf( box.node ) + 1, 0, node );
	return { tree, placed: [ { id: piece.id, block: piece.block, at: `after ${ piece.find.after }, read at ${ holder } (the tick ${ tick.key })`, settings: Object.keys( attributes ) } ], notes };
}
