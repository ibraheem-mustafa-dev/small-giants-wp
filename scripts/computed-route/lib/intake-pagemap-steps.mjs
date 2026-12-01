// Whether a group of pick lists is shown in steps (Spec 48 FR-48-30): a choice flow asks its questions one step at a time,
// so its pick lists never all render together. Read from the draft's code, never from words or position:
//   - gated steps: two of the lists sit behind `sc-if` gates (inside the group's element) that test the same state key
//     against different literal values (`lq0: L.step === 0`, `lq1: L.step === 1`), so at most one of them shows;
//   - a moving step: the click handlers of two of the lists write the same state key with different literal values
//     (`setL({ use: o.k, step: 1 })`, `setL({ thick: o.k, step: 2 })`), directly through `setState` or through a local
//     function that calls it, so each pick moves the flow on.
// Pick lists that all render together and move no shared state (a product builder showing every choice at once) are no
// stepped group: they stay part of their page.
import { attrOf, readBinding, propName, keyName, isFn, subtree } from './intake-ast.mjs';

const LITERAL = new Set( [ 'StringLiteral', 'NumericLiteral', 'BooleanLiteral' ] );
const literal = ( n ) => ( LITERAL.has( n?.type ) ? String( n.value ) : null );

const bindingName = ( value ) => {
	try {
		const expr = value ? readBinding( value )?.expr : null;
		return 'Identifier' === expr?.type ? expr.name : propName( expr );
	} catch {
		return null;
	}
};

// The logic's object properties of a name (the renderVals keys and the loop items' members).
const propsNamed = ( d, name ) => ( name && d.idx ? d.idx.all.filter( ( n ) => ( 'ObjectProperty' === n.type || 'ObjectMethod' === n.type ) && keyName( n ) === name ) : [] );

// The `key=value` an sc-if gate tests: its bound name's value is `<x>.key === <literal>` (either side, == or ===).
export function gateTest( d, gate ) {
	for ( const p of propsNamed( d, bindingName( attrOf( gate, 'value' ) ) ) ) {
		const v = p.value;
		if ( 'BinaryExpression' === v?.type && /^={2,3}$/.test( v.operator ) ) {
			const [ lit, mem ] = null !== literal( v.right ) ? [ v.right, v.left ] : [ v.left, v.right ];
			if ( null !== literal( lit ) && propName( mem ) ) {
				return `${ propName( mem ) }=${ literal( lit ) }`;
			}
		}
	}
	return null;
}

// The `key=value` pairs (literal values only) the calls inside `node` write to component state: an object literal passed
// to `setState` (or returned by its updater), or passed to a local function whose own body calls `setState` (a patch
// helper such as `const setL = patch => this.setState( … )`).
export function stateWrites( d, node ) {
	if ( ! d.idx || ! node ) {
		return [];
	}
	const setters = new Set( d.idx.all.filter( ( n ) => 'VariableDeclarator' === n.type && 'Identifier' === n.id?.type && isFn( n.init )
		&& subtree( d.idx, n.init ).some( ( x ) => 'CallExpression' === x.type && 'setState' === propName( x.callee ) ) ).map( ( n ) => n.id.name ) );
	const out = [];
	for ( const call of subtree( d.idx, node ).filter( ( n ) => 'CallExpression' === n.type ) ) {
		const toState = 'setState' === propName( call.callee ) || ( 'Identifier' === call.callee.type && setters.has( call.callee.name ) );
		const arg = toState ? call.arguments[ 0 ] : null;
		const obj = 'ObjectExpression' === arg?.type ? arg : isFn( arg ) && 'ObjectExpression' === arg.body?.type ? arg.body : null;
		for ( const p of ( obj?.properties || [] ).filter( ( x ) => 'ObjectProperty' === x.type && ! x.computed && null !== literal( x.value ) ) ) {
			out.push( `${ keyName( p ) }=${ literal( p.value ) }` );
		}
	}
	return out;
}

// Whether two of the lists hold the same key with different values (`sets[i]` the `key=value` pairs of list i).
function moves( sets ) {
	const seen = new Map();
	for ( const [ i, set ] of sets.entries() ) {
		for ( const kv of set ) {
			const at = kv.indexOf( '=' );
			const [ key, value ] = [ kv.slice( 0, at ), kv.slice( at + 1 ) ];
			const prior = seen.get( key ) || [];
			if ( prior.some( ( p ) => p.list !== i && p.value !== value ) ) {
				return true;
			}
			seen.set( key, [ ...prior, { list: i, value } ] );
		}
	}
	return false;
}

// Whether the pick lists `lists` (sc-for nodes) inside the element `node` of draft `d` are shown in steps.
export function steppedLists( d, node, lists ) {
	const gateOf = ( list ) => {
		for ( let up = list.parent; up && up !== node && '#root' !== up.name; up = up.parent ) {
			if ( 'sc-if' === up.name ) {
				return up;
			}
		}
		return null;
	};
	const gates = lists.map( gateOf ).map( ( g ) => ( g ? [ gateTest( d, g ) ].filter( Boolean ) : [] ) );
	if ( moves( gates ) ) {
		return true;
	}
	const handlers = lists.map( ( l ) => propsNamed( d, bindingName( attrOf( l, 'list' ) ) ).flatMap( ( p ) => stateWrites( d, p ) ) );
	return moves( handlers );
}

// The one line a pick builder's gap row and missing-features row carry (a page-map part of kind `builder`).
export const builderLine = ( part ) => `pick builder "${ part.label }" (${ part.draftId }) shows every choice at once, with no steps: its layout is built on its page from native blocks, and the interactive builder itself is a custom build no SGS block holds`;
