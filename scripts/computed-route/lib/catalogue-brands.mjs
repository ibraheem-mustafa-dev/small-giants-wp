// The brands a shop draft lists (Spec 48 FR-48-92), read from the draft's own logic, never from the names:
//   - the brand filter's state key is the one the product filter compares a record's brand with
//     (`! f.brands.length || f.brands.includes( p.brand )` gives `brands`);
//   - a brand list is a list the code maps into controls that set or test that key with the item (`{ brands: [ b[ 0 ] ] }` in a
//     click handler, `f.brands.includes( b.name )`, `f.brand === m.name`), followed to the array literal it comes from;
//   - the brands are those lists' values, the longest list first, then any a product carries that no list names.
// A list of objects may also hold a brand's logo (an image file of the export or a web address) and its words (the
// description field, lib/catalogue-records.mjs); nothing else of an entry is read, so a count is never written.
import path from 'node:path';
import { isFn, keyName, subtree } from './intake-ast.mjs';
import { arraysOf, valueOf } from './catalogue-source.mjs';
import { listTests } from './catalogue-facets.mjs';
import { descriptionField, imageFields } from './catalogue-records.mjs';

const member = ( n ) => ( 'MemberExpression' === n?.type && ! n.computed ? n.property.name : null );

// The path an expression reads off `param` (`b` gives [], `b[ 0 ]` [ 0 ], `m.name` [ 'name' ]), or null.
function pathFrom( node, param ) {
	const keys = [];
	let n = node;
	while ( 'MemberExpression' === n?.type ) {
		const key = n.computed ? ( [ 'NumericLiteral', 'StringLiteral' ].includes( n.property.type ) ? n.property.value : null ) : n.property.name;
		if ( null === key ) {
			return null;
		}
		keys.unshift( key );
		n = n.object;
	}
	return 'Identifier' === n?.type && n.name === param ? keys : null;
}

// The item paths one map callback sets or tests the state key with.
function pathsIn( src, fn, key ) {
	const param = fn.params[ 0 ].name;
	const nodes = subtree( src.idx, fn.body );
	const nested = nodes.filter( isFn ).flatMap( ( f ) => subtree( src.idx, f.body ) );
	const out = [];
	for ( const n of nested.filter( ( x ) => 'ObjectProperty' === x.type && ! x.computed && keyName( x ) === key ) ) {
		const value = 'ArrayExpression' === n.value.type ? ( 1 === n.value.elements.length ? n.value.elements[ 0 ] : null ) : n.value;
		out.push( pathFrom( value, param ) );
	}
	for ( const n of nodes ) {
		if ( 'CallExpression' === n.type && [ 'includes', 'indexOf' ].includes( member( n.callee ) ) && member( n.callee.object ) === key ) {
			out.push( pathFrom( n.arguments[ 0 ], param ) );
		} else if ( 'BinaryExpression' === n.type && /^[!=]==?$/.test( n.operator ) ) {
			const other = member( n.left ) === key ? n.right : member( n.right ) === key ? n.left : null;
			other && out.push( pathFrom( other, param ) );
		}
	}
	return out.filter( Boolean );
}

// The brand one list entry names: the text itself, else what the path reads, else (an entry mapped on the way) its first
// text or its name.
function nameIn( entry, keys ) {
	if ( 'string' === typeof entry ) {
		return entry;
	}
	const read = keys.reduce( ( v, k ) => v?.[ k ], entry );
	const name = 'string' === typeof read ? read : Array.isArray( entry ) ? entry[ 0 ] : entry?.name;
	return 'string' === typeof name ? name : null;
}

// Each brand list of the sources: [ { entries: [ { name, record } ] } ], `record` the entry when it is an object.
function brandLists( ctx, key ) {
	const out = new Map();
	for ( const src of ctx.sources ) {
		for ( const n of src.idx.all ) {
			const fn = 'CallExpression' === n.type && 'map' === member( n.callee ) ? n.arguments[ 0 ] : null;
			if ( ! fn || ! isFn( fn ) || 'Identifier' !== fn.params[ 0 ]?.type ) {
				continue;
			}
			const [ keys ] = pathsIn( src, fn, key );
			if ( ! keys ) {
				continue;
			}
			for ( const at of arraysOf( ctx, src, n.callee.object ) ) {
				const value = valueOf( ctx, at.src, at.node );
				if ( ! Array.isArray( value ) ) {
					continue;
				}
				const entries = value.map( ( e ) => ( { name: nameIn( e, keys ), record: e && 'object' === typeof e && ! Array.isArray( e ) ? e : null } ) ).filter( ( e ) => e.name?.trim() );
				entries.length && out.set( at.node, entries );
			}
		}
	}
	return [ ...out.values() ];
}

// { name: logo ({ asset } | { url }) } and { name: words } for a list of objects.
function logosAndWords( ctx, entries, repo, folder ) {
	const held = entries.filter( ( e ) => e.record );
	const logos = {};
	const words = {};
	if ( held.length < 2 ) {
		return { logos, words };
	}
	const records = held.map( ( e ) => ( { ...e.record } ) );
	const taken = [ 'name' ];
	const img = imageFields( ctx, records, folder, taken );
	const desc = descriptionField( ctx, records, [ ...taken, img.image ].filter( Boolean ) );
	records.forEach( ( r, i ) => {
		const v = img.image ? r[ img.image ] : null;
		if ( 'string' === typeof v && v ) {
			const url = img.table ? img.table[ v ] : null;
			if ( ! img.table ) {
				logos[ held[ i ].name ] = { asset: path.relative( repo, path.join( folder, v ) ).split( path.sep ).join( '/' ) };
			} else if ( 'string' === typeof url ) {
				logos[ held[ i ].name ] = { url };
			}
		}
		if ( desc && 'string' === typeof r[ desc ] && r[ desc ].trim() ) {
			words[ held[ i ].name ] = r[ desc ].trim();
		}
	} );
	return { logos, words };
}

// The brands of one record list's draft: [ { name, logo?, words? } ]. `carried`: the brands its products hold; `slugify`
// tells two spellings of one brand apart from two brands.
export function readBrands( ctx, list, { carried, repo, folder, slugify } ) {
	const keys = [ ...new Set( listTests( ctx, list ).filter( ( t ) => [ ...t.test.direct, ...t.test.derived.map( ( d ) => d.field ) ].includes( 'brand' ) ).flatMap( ( t ) => t.test.keys ) ) ];
	const lists = keys.flatMap( ( key ) => brandLists( ctx, key ) ).sort( ( a, b ) => b.length - a.length );
	const out = new Map();
	const extra = lists.map( ( l ) => logosAndWords( ctx, l, repo, folder ) );
	for ( const name of [ ...lists.flatMap( ( l ) => l.map( ( e ) => e.name ) ), ...carried ] ) {
		const id = slugify( name );
		if ( id && ! out.has( id ) ) {
			const logo = extra.map( ( x ) => x.logos[ name ] ).find( Boolean );
			const words = extra.map( ( x ) => x.words[ name ] ).find( Boolean );
			out.set( id, { name: name.trim(), ...( logo ? { logo } : {} ), ...( words ? { words } : {} ) } );
		}
	}
	return [ ...out.values() ];
}
