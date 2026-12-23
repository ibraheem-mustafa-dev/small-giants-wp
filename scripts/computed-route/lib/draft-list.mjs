// What a draft's logic does with a list its template loops over: the variables it is made from, and whether it is cut to
// a part of them (Spec 48 FR-48-61, FR-48-92).
import { isFn, resolveName } from './intake-ast.mjs';
import { valuesOf } from './shop-parts-logic.mjs';

const bare = ( list ) => String( list ?? '' ).replace( /^\{\{\s*|\s*\}\}$/g, '' ).trim();
// A call keeping part of a list: `.slice( from, … )` or `.splice( … )`; `.slice()` copies it whole.
const cuts = ( n ) => [ 'slice', 'splice' ].includes( n.callee.property?.name ) && n.arguments.length > 0;

// Follows the list `name` holds back to what it is made from, along the list itself only: the object a method is called on
// (`all.filter( … ).map( … )`), a spread, both arms of a condition, a variable's initialiser and every later assignment to
// it. What a method is handed (a mapper, a comparator) is not the list. { made: Set of declarations, cut: whether any step
// keeps only part of it }.
export function madeFrom( L, list ) {
	const made = new Set();
	let cut = false;
	const walk = ( n ) => {
		if ( ! n || isFn( n ) ) {
			return;
		}
		if ( 'Identifier' === n.type ) {
			const r = resolveName( L, n );
			if ( r?.decl && ! made.has( r.decl ) ) {
				made.add( r.decl );
				walk( r.init );
				L.all.filter( ( a ) => 'AssignmentExpression' === a.type && 'Identifier' === a.left.type && resolveName( L, a.left )?.decl === r.decl ).forEach( ( a ) => walk( a.right ) );
			}
		} else if ( 'CallExpression' === n.type ) {
			if ( 'MemberExpression' === n.callee.type ) {
				cut ||= cuts( n );
				walk( n.callee.object );
				'concat' === n.callee.property?.name && n.arguments.forEach( walk );
			} else {
				n.arguments.forEach( walk );
			}
		} else if ( 'ArrayExpression' === n.type ) {
			n.elements.forEach( ( e ) => 'SpreadElement' === e?.type && walk( e.argument ) );
		} else if ( 'ConditionalExpression' === n.type ) {
			walk( n.consequent );
			walk( n.alternate );
		} else if ( 'LogicalExpression' === n.type ) {
			walk( n.left );
			walk( n.right );
		}
	};
	valuesOf( L, bare( list ) ).forEach( walk );
	return { made, cut };
}

// Whether the list, or one it is made from, is cut to a part: a draft that pages it or loads more of it.
export const isCut = ( L, list ) => madeFrom( L, list ).cut;
