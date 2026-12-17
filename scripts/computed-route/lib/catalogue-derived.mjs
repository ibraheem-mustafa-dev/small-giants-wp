// A product field the draft builds with one of its own methods (Spec 48 FR-48-92, FR-48-96). A draft often decorates each record before
// its page reads it: `Object.assign( {}, p, { blurb: this.blurb( p ), ... } )` or `{ ...p, blurb: this.blurb( p ) }`, so the page's
// `{{ cur.blurb }}` is a field no record holds. `derivedFields` finds such fields by structure (a property of the decorating object
// whose value is a call of one of the component's own methods with the decorated record as its only argument), and `derivedValues`
// runs that method on each record, the way the draft's runtime would for it, to give the text each product shows.
//
// The method runs in a bare `node:vm` context (no globals, a 500 ms limit) as a method of an object holding only the component's
// own methods and its initial state (the `state` class property where its values are plain data), `props` empty. A method that
// reads anything else (the page, a static, a global) throws, and its field is then unread, never guessed.
import vm from 'node:vm';
import { UNREAD, propertyNodes, valueOf } from './catalogue-source.mjs';
import { keyName } from './intake-ast.mjs';

// How long one call of a draft's method may run before it is taken for a loop that never ends. It is wall-clock time (node's vm
// cannot count work), so it is a hang guard only: a method that works for a few milliseconds took over 500 ms on a machine kept
// busy by builds, was stopped, and its field was silently dropped. Seconds of slack cost a real runaway nothing but one wait.
export const LIMIT_MS = 10000;
const isThisCall = ( n ) => 'CallExpression' === n?.type && 'MemberExpression' === n.callee?.type && ! n.callee.computed && 'ThisExpression' === n.callee.object?.type;

// The decorating objects of a source: the object literal holding the new fields, with the identifier of the record it extends.
// Two shapes: `Object.assign( <object>, <record>, { ...fields } )` and `{ ...<record>, ...fields }`.
function decorations( idx ) {
	const out = [];
	for ( const n of idx.all ) {
		if ( 'ObjectExpression' === n.type ) {
			const spread = n.properties.find( ( p ) => 'SpreadElement' === p.type && 'Identifier' === p.argument?.type );
			spread && out.push( { fields: n, record: spread.argument.name } );
		} else if ( 'CallExpression' === n.type && 'MemberExpression' === n.callee?.type && 'Object' === n.callee.object?.name && 'assign' === n.callee.property?.name ) {
			const at = n.arguments.findIndex( ( a, i ) => i > 0 && 'Identifier' === a.type );
			at > 0 && n.arguments.slice( at + 1 ).filter( ( a ) => 'ObjectExpression' === a.type ).forEach( ( a ) => out.push( { fields: a, record: n.arguments[ at ].name } ) );
		}
	}
	return out;
}

// The fields a source's decorating objects add by a method call: [{ key, method }] (`blurb: this.blurb( p )` is { key: 'blurb', method: 'blurb' }).
export function derivedFields( idx ) {
	const found = [];
	for ( const { fields, record } of decorations( idx ) ) {
		for ( const p of fields.properties.filter( ( x ) => 'ObjectProperty' === x.type && ! x.computed ) ) {
			const call = p.value;
			if ( isThisCall( call ) && 1 === call.arguments.length && 'Identifier' === call.arguments[ 0 ].type && call.arguments[ 0 ].name === record ) {
				found.push( { key: keyName( p ), method: call.callee.property.name } );
			}
		}
	}
	return found.filter( ( f, i ) => null !== f.key && i === found.findIndex( ( g ) => g.key === f.key && g.method === f.method ) );
}

// The component's own methods as the source of an object literal's members, and its initial state when it is plain data.
function sandboxOf( ctx, src ) {
	const methods = src.idx.all.filter( ( n ) => 'ClassMethod' === n.type && 'method' === n.kind && ! n.static && ! n.computed && 'constructor' !== keyName( n ) && 'render' !== keyName( n ) );
	const body = methods.map( ( m ) => src.idx.code.slice( m.start, m.end ) ).join( ',\n' );
	const stateNode = propertyNodes( ctx, 'state', src )[ 0 ];
	const state = stateNode ? valueOf( ctx, stateNode.src, stateNode.node ) : {};
	const plain = ( v ) => ( v && 'object' === typeof v && ! Array.isArray( v ) ? Object.fromEntries( Object.entries( v ).filter( ( [ , x ] ) => UNREAD !== x ).map( ( [ k, x ] ) => [ k, plain( x ) ] ) ) : v );
	return { body, state: UNREAD === state ? {} : plain( state ) };
}

// The text `this.<method>( record )` gives for each record, the way the draft's logic does at its initial state: an array of strings
// in the records' order, or null when the method cannot be run in the sandbox or gives anything but a string for some record.
export function derivedValues( ctx, src, method, records, limitMs = LIMIT_MS ) {
	const { body, state } = sandboxOf( ctx, src );
	if ( ! body ) {
		return null;
	}
	try {
		const sandbox = vm.createContext( Object.create( null ) );
		const self = vm.runInContext( `({\n${ body }\n})`, sandbox, { timeout: limitMs } );
		self.state = JSON.parse( JSON.stringify( state ) );
		self.props = {};
		sandbox.self = self;
		const values = records.map( ( r ) => {
			sandbox.record = JSON.parse( JSON.stringify( r ) );
			return vm.runInContext( `self[ ${ JSON.stringify( method ) } ]( record )`, sandbox, { timeout: limitMs } );
		} );
		return values.every( ( v ) => 'string' === typeof v ) ? values : null;
	} catch {
		return null;
	}
}
