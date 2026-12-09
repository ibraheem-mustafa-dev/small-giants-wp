// How many answers a choice-flow question takes, read from the draft's click handler (Spec 43 FR-43-27). The question's loop
// draws a render value (`tops`); that value's mapped list gives each item a handler (`pick`), which writes a state key through
// `setState`, itself or through the helper it calls. The tests on the length of that list are the draft's rule, read from the
// syntax tree, never from the words beside the question:
//   most   a pick added only below N (`if ( a.length < 3 ) a.push( id )`), refused at N (`if ( a.length >= 3 ) return`), or the
//          oldest dropped past N (`if ( a.length > 3 ) a.shift()`); a list the handler adds to and takes from with no such test
//          takes every option;
//   least  a pick taken off only above K (`if ( a.length > 2 ) a = a.filter( … )`).
// What a pick past the most does is read from the same test: the oldest dropped is `replace`, a refused or guarded add `refuse`.
// A handler that writes a single value takes one answer.
import { classMethod, isFn, isThisMember, keyName, propName, resolveName, subtree } from './intake-ast.mjs';
import { written } from './catalogue-options.mjs';

const ADD = new Set( [ 'push', 'unshift', 'concat' ] );
const DROP = new Set( [ 'shift', 'pop', 'slice' ] );
const BLOCK_MOST = 12; // sgs/choice-flow-question answersMax caps here (sgs_choice_flow_question_answer_limits).

const calls = ( idx, node ) => ( node ? subtree( idx, node ) : [] ).filter( ( n ) => 'CallExpression' === n.type );
const adds = ( idx, node ) => calls( idx, node ).some( ( c ) => ADD.has( propName( c.callee ) ) ) || ( node ? subtree( idx, node ) : [] ).some( ( n ) => 'ArrayExpression' === n.type && n.elements.some( ( e ) => 'SpreadElement' === e?.type ) );
// `a.splice( 0, 1 )` drops the oldest pick; `a.splice( a.indexOf( id ), 1 )` takes off the one clicked.
const splices = ( idx, node, oldest ) => calls( idx, node ).some( ( c ) => 'splice' === propName( c.callee ) && oldest === ( 'NumericLiteral' === c.arguments[ 0 ]?.type ) );
const drops = ( idx, node ) => calls( idx, node ).some( ( c ) => DROP.has( propName( c.callee ) ) ) || splices( idx, node, true );
const takesOff = ( idx, node ) => calls( idx, node ).some( ( c ) => 'filter' === propName( c.callee ) ) || splices( idx, node, false );
const returns = ( idx, node ) => ( node ? subtree( idx, node ) : [] ).some( ( n ) => 'ReturnStatement' === n.type && ( ! n.argument || 'NullLiteral' === n.argument.type ) );

// The function one item's click runs and the helpers it calls.
function handlersOf( d, binding, handler ) {
	const { idx } = d;
	const named = ( n ) => ( 'Identifier' === n?.type ? resolveName( idx, n )?.init ?? n : n );
	const list = named( d.values.get( binding ) );
	const items = calls( idx, list ).filter( ( c ) => 'map' === propName( c.callee ) && isFn( c.arguments[ 0 ] ) );
	const own = items.flatMap( ( c ) => subtree( idx, c.arguments[ 0 ] ).filter( ( n ) => 'ObjectProperty' === n.type && keyName( n ) === handler ).map( ( n ) => named( n.value ) ) ).filter( isFn );
	const called = own.flatMap( ( f ) => calls( idx, f ) ).map( ( c ) => {
		const m = isThisMember( c.callee ) ? classMethod( idx, propName( c.callee ) ) : named( c.callee );
		return 'ClassProperty' === m?.type ? m.value : m;
	} ).filter( isFn );
	return [ ...new Set( [ ...own, ...called ] ) ];
}

// The tests joined by `&&` in a condition.
const joined = ( n ) => ( 'LogicalExpression' === n.type && '&&' === n.operator ? [ ...joined( n.left ), ...joined( n.right ) ] : [ n ] );

// The pick rule handler functions enforce on the list they write through `setState`: { least, most, overflow, several }.
// `least` and `most` are the counts the tests above give (null when none does), `overflow` what a pick past the most does
// (`replace`: the oldest pick is dropped; `refuse`: the pick is not taken; null when no test caps the list) and `several`
// whether the functions both add to the list and take from it. Shared by a choice-flow question (answerLimits) and a
// product's pick group (lib/catalogue-picks.mjs).
export function pickRule( idx, fns ) {
	let least = null;
	let most = null;
	let overflow = null;
	let several = false;
	for ( const fn of idx ? fns : [] ) {
		const writes = calls( idx, fn ).filter( ( c ) => 'setState' === propName( c.callee ) ).flatMap( ( c ) => ( 'ObjectExpression' === written( c )?.type ? written( c ).properties : [] ) ).filter( ( p ) => 'ObjectProperty' === p.type );
		const lists = new Set( writes.flatMap( ( p ) => [ keyName( p ), 'Identifier' === p.value.type ? p.value.name : null ] ).filter( Boolean ) );
		const isLength = ( n ) => 'length' === propName( n ) && lists.has( 'Identifier' === n.object.type ? n.object.name : propName( n.object ) );
		several ||= writes.length > 0 && adds( idx, fn ) && takesOff( idx, fn );
		for ( const t of subtree( idx, fn ).filter( ( n ) => /^(IfStatement|ConditionalExpression)$/.test( n.type ) ) ) {
			for ( const { right, operator } of joined( t.test ).filter( ( b ) => 'BinaryExpression' === b.type && isLength( b.left ) && 'NumericLiteral' === b.right.type ) ) {
				const N = right.value;
				const refused = returns( idx, t.consequent ) || ( ! adds( idx, t.consequent ) && adds( idx, t.alternate ) );
				if ( '>' === operator && takesOff( idx, t.consequent ) ) {
					least = N;
				} else if ( '>' === operator && drops( idx, t.consequent ) ) {
					most = N;
					overflow = 'replace';
				} else if ( ( '>=' === operator && refused ) || ( '<' === operator && adds( idx, t.consequent ) ) ) {
					most = N;
					overflow = 'refuse';
				}
			}
		}
	}
	return { least, most, overflow, several };
}

// { answersMin?, answersMax? } the question's handler enforces, or null. d: the component's draft logic
// (lib/skeleton-narrowing.mjs::draftLogicOf); binding: the render value the loop draws; handler: the item's handler property;
// count: how many options the question has. Only counts the block holds are returned: a most of 2 to 12 and a least of 2 to
// the most.
export function answerLimits( d, { binding, handler, count } ) {
	const { least: min, most: max, several } = pickRule( d?.idx, d ? handlersOf( d, binding, handler ) : [] );
	const most = Math.min( max ?? ( several ? count : 1 ), BLOCK_MOST );
	if ( ! ( most >= 2 ) ) {
		return null;
	}
	return { ...( min >= 2 && min <= most ? { answersMin: min } : {} ), answersMax: most };
}
