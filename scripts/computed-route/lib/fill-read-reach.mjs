// The code a browser read runs, found from its call path (Spec 48 FR-48-120): the hash that tells lib/fill-read-cache.mjs whether a saved read
// was taken by the same reading code. From each root export (readDraft, sampleMotion, ...) it follows every name the declaration uses, within its
// module and through its imports into the declaration each import names (a module's other declarations are not followed), across
// every module the route's relative imports reach, and hashes the text of each declaration reached. A module that only consumes a saved
// read (Fill's resolve logic: fill-resolve-state, fill-prop, fill-held, resolve-*) is reached only for a name a reader imports from it
// (a table, a helper), so editing the rest of it leaves the saved read valid, and editing a reader declaration, an in-page function or a widths
// constant is a change. A statement outside every declaration of a module reached (a table filled in place, a list cut) has no name to be followed to and
// runs when the module loads: it is hashed too, and what it uses followed. Over-approximating by name is safe (a declaration named like a property is hashed too); a name resolved by
// string or by property of an object alone is not followed, which tests/fill-read-cache.test.mjs checks against the functions a real read executes.
// A namespace import, a dynamic import and a module that does not parse are followed whole. Node built-ins are not hashed; the version of every
// other package a reached module imports is.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { parse } from '@babel/parser';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const ROUTE = path.dirname( HERE );
const REPO = path.resolve( ROUTE, '..', '..' );
const sha = ( text ) => crypto.createHash( 'sha256' ).update( text ).digest( 'hex' );
const require = createRequire( import.meta.url );
const BUILTIN = new Set( require( 'module' ).builtinModules );

// The roots of each kind of read: [ [ file relative to the route folder, [ exported names ] ] ].
export const READ_ROOTS = Object.freeze( {
	'draft read': [ [ 'lib/fill-read.mjs', [ 'readDraft' ] ] ],
	'composed view': [ [ 'lib/composed-read.mjs', [ 'readView' ] ] ],
	'motion sample': [ [ 'lib/fill-entrance.mjs', [ 'sampleMotion' ] ] ],
	'appearing parts': [ [ 'lib/fill-appearing.mjs', [ 'readAppearing' ] ], [ 'lib/fill-read.mjs', [ 'withDraftPage' ] ] ],
	'form steps': [ [ 'lib/fill-form-steps-read.mjs', [ 'discoverFormSteps' ] ], [ 'lib/fill-read.mjs', [ 'withDraftPage' ] ] ],
	'form sent view': [ [ 'lib/fill-form-sent.mjs', [ 'discoverFormSent' ] ], [ 'lib/fill-read.mjs', [ 'withDraftPage' ] ] ],
	'slider step': [ [ 'lib/fill-slider-step.mjs', [ 'sliderStepWrites' ] ], [ 'lib/fill-read.mjs', [ 'withDraftPage' ] ] ],
	'slider arrow edges': [ [ 'lib/fill-slider-arrow-row.mjs', [ 'arrowRowEdges' ] ], [ 'lib/fill-read.mjs', [ 'withDraftPage' ] ] ],
	'slider card heights': [ [ 'lib/fill-slider-card-heights.mjs', [ 'sliderCardHeightWrites' ] ], [ 'lib/fill-read.mjs', [ 'withDraftPage' ] ] ],
	'menu backdrop': [ [ 'lib/fill-scrim-menu.mjs', [ 'menuShowsBackdrop' ] ] ],
	'type form view': [ [ 'lib/fill-type-form.mjs', [ 'readTypeView' ] ], [ 'lib/fill-read.mjs', [ 'withDraftPage' ] ] ],
	'type form fields': [ [ 'lib/fill-type-form.mjs', [ 'readPages' ] ], [ 'lib/fill-read.mjs', [ 'withDraftPage' ] ] ],
	'part-look read': [ [ 'lib/part-look-run.mjs', [ 'readParts' ] ] ],
} );

const parsed = new Map();
// A module's top-level declarations and import map: { text, decls: Map name -> { start, end, uses: Set }, imports: Map local -> { from, name } | { from, ns: true },
// exports: Map exported -> local name | { from, name }, stars: [ from ], whole: [ from ] (dynamic imports), packages: Set, bad: true when it did not parse,
// loose: [ { start, end, uses } ] the statements that declare nothing (a table filled in place, a command's own run) }.
function moduleOf( file ) {
	// The source as it is on disk: the offsets V8's coverage reports and the parser's are both into it; line endings are made equal only when a declaration is hashed.
	const text = fs.readFileSync( file, 'utf8' );
	if ( parsed.get( file )?.text === text ) {
		return parsed.get( file );
	}
	const out = { file, text, decls: new Map(), imports: new Map(), exports: new Map(), stars: [], whole: [], loose: [], packages: new Set(), bad: false };
	parsed.set( file, out );
	let ast;
	try {
		ast = parse( text, { sourceType: 'module', errorRecovery: false } );
	} catch {
		out.bad = true;
		return out;
	}
	const resolveSpec = ( spec ) => {
		if ( spec.startsWith( '.' ) ) {
			return path.resolve( path.dirname( file ), spec );
		}
		const name = spec.replace( /^node:/, '' );
		if ( ! BUILTIN.has( name.split( '/' )[ 0 ] ) && ! spec.startsWith( 'node:' ) ) {
			out.packages.add( spec.startsWith( '@' ) ? spec.split( '/' ).slice( 0, 2 ).join( '/' ) : spec.split( '/' )[ 0 ] );
		}
		return null;
	};
	const uses = ( node ) => {
		const names = new Set();
		const walk = ( n, parent ) => {
			if ( Array.isArray( n ) ) {
				n.forEach( ( c ) => walk( c, parent ) );
			} else if ( n && 'object' === typeof n && 'string' === typeof n.type ) {
				if ( 'Identifier' === n.type ) {
					names.add( n.name );
				}
				for ( const [ k, v ] of Object.entries( n ) ) {
					if ( [ 'loc', 'start', 'end', 'extra', 'leadingComments', 'trailingComments', 'innerComments' ].includes( k ) ) {
						continue;
					}
					// `a.b` uses `a`, not a declaration called `b`; `{ key: v }` uses `v`, not `key`.
					if ( 'property' === k && 'MemberExpression' === n.type && ! n.computed ) {
						continue;
					}
					if ( 'key' === k && /^(ObjectProperty|ObjectMethod|ClassMethod|ClassProperty|ClassPrivateProperty)$/.test( n.type ) && ! n.computed && ! n.shorthand ) {
						continue;
					}
					walk( v, n );
				}
			}
		};
		walk( node, null );
		return names;
	};
	const dynamic = ( node ) => {
		const walk = ( n ) => {
			if ( Array.isArray( n ) ) {
				n.forEach( walk );
			} else if ( n && 'object' === typeof n && 'string' === typeof n.type ) {
				if ( 'CallExpression' === n.type && 'Import' === n.callee.type && 'StringLiteral' === n.arguments[ 0 ]?.type ) {
					const to = resolveSpec( n.arguments[ 0 ].value );
					to && out.whole.push( to );
				}
				Object.entries( n ).forEach( ( [ k, v ] ) => ! [ 'loc', 'extra' ].includes( k ) && walk( v ) );
			}
		};
		walk( node );
	};
	const declare = ( name, node ) => out.decls.set( name, { start: node.start, end: node.end, uses: uses( node ) } );
	const declaration = ( d ) => {
		if ( 'FunctionDeclaration' === d.type || 'ClassDeclaration' === d.type ) {
			d.id && declare( d.id.name, d );
			return d.id ? [ d.id.name ] : [];
		}
		if ( 'VariableDeclaration' === d.type ) {
			const names = [];
			for ( const v of d.declarations ) {
				const ids = [];
				const collect = ( p ) => {
					if ( 'Identifier' === p?.type ) {
						ids.push( p.name );
					} else if ( 'ObjectPattern' === p?.type ) {
						p.properties.forEach( ( q ) => collect( q.value ?? q.argument ) );
					} else if ( 'ArrayPattern' === p?.type ) {
						p.elements.forEach( collect );
					} else if ( 'AssignmentPattern' === p?.type ) {
						collect( p.left );
					} else if ( 'RestElement' === p?.type ) {
						collect( p.argument );
					}
				};
				collect( v.id );
				ids.forEach( ( n ) => declare( n, v ) );
				names.push( ...ids );
			}
			return names;
		}
		return [];
	};
	for ( const node of ast.program.body ) {
		if ( 'ImportDeclaration' === node.type ) {
			const from = resolveSpec( node.source.value );
			for ( const s of node.specifiers ) {
				if ( from ) {
					out.imports.set( s.local.name, 'ImportNamespaceSpecifier' === s.type ? { from, ns: true } : { from, name: 'ImportDefaultSpecifier' === s.type ? 'default' : s.imported.name ?? s.imported.value } );
				}
			}
		} else if ( 'ExportNamedDeclaration' === node.type ) {
			if ( node.declaration ) {
				declaration( node.declaration ).forEach( ( n ) => out.exports.set( n, n ) );
			} else if ( node.source ) {
				const from = resolveSpec( node.source.value );
				from && node.specifiers.forEach( ( s ) => out.exports.set( s.exported.name ?? s.exported.value, { from, name: s.local.name } ) );
			} else {
				node.specifiers.forEach( ( s ) => out.exports.set( s.exported.name ?? s.exported.value, s.local.name ) );
			}
		} else if ( 'ExportAllDeclaration' === node.type ) {
			const from = resolveSpec( node.source.value );
			from && out.stars.push( from );
		} else if ( 'ExportDefaultDeclaration' === node.type ) {
			const d = node.declaration;
			if ( ( 'FunctionDeclaration' === d.type || 'ClassDeclaration' === d.type ) && d.id ) {
				declaration( d );
				out.exports.set( 'default', d.id.name );
			} else {
				declare( 'default', d );
				out.exports.set( 'default', 'default' );
			}
		} else if ( ! declaration( node ).length ) {
			out.loose.push( { start: node.start, end: node.end, uses: uses( node ) } );
		}
	}
	dynamic( ast.program );
	return out;
}

const fileFor = ( file ) => [ file, `${ file }.mjs`, `${ file }.js`, path.join( file, 'index.mjs' ), path.join( file, 'index.js' ) ].find( ( f ) => fs.existsSync( f ) && fs.statSync( f ).isFile() ) ?? null;

// Where the export `name` of module `file` is declared: { file, name } or null (a name of a package, a missing file).
function declaredAt( file, name, seen = new Set() ) {
	const real = fileFor( file );
	const key = `${ real }|${ name }`;
	if ( ! real || seen.has( key ) ) {
		return null;
	}
	seen.add( key );
	const m = moduleOf( real );
	if ( m.decls.has( name ) && ( ! m.exports.has( name ) || 'string' !== typeof m.exports.get( name ) || m.exports.get( name ) === name ) ) {
		return { file: real, name };
	}
	const e = m.exports.get( name );
	if ( 'string' === typeof e ) {
		return declaredAt( real, e, seen );
	}
	if ( e ) {
		return declaredAt( e.from, e.name, seen );
	}
	for ( const star of m.stars ) {
		const hit = declaredAt( star, name, seen );
		if ( hit ) {
			return hit;
		}
	}
	return m.decls.has( name ) ? { file: real, name } : null;
}

const withoutComments = ( code ) => code.replace( /^\s*\/\/.*$/gm, '' );

// The declarations a kind of read runs: { hash, modules: { <path relative to the repo>: [ names ] }, packages: { name: version } }. `roots` is [ [ file, [ names ] ] ] (READ_ROOTS' shape).
// The statements outside every declaration of each module reached are hashed and followed with them; a command's own run
// (`if ( process.argv[ 1 ] ... )`) only in a root whose names are '*', which is followed whole.
// `stops`: [ [ file relative to the route folder, [ names ] ] ] not followed, for code that shapes no value of the read.
// Also returned: `parts`, { '<path> <name>': hash } of each declaration reached and of each module's statements outside them, and `written`, the
// script files that code names in a string (one loaded by createRequire, a command it starts), which no import leads to.
export function readerCode( roots, { route = ROUTE, stops = [] } = {} ) {
	const repo = path.resolve( route, '..', '..' );
	const reached = new Map();
	const wholes = new Set();
	const queue = [];
	const stopped = new Set( stops.flatMap( ( [ file, names ] ) => names.map( ( n ) => declaredAt( path.join( route, file ), n ) ).filter( Boolean ).map( ( h ) => `${ h.file } ${ h.name }` ) ) );
	const add = ( file, name ) => {
		const hit = declaredAt( file, name );
		if ( hit && ! stopped.has( `${ hit.file } ${ hit.name }` ) ) {
			const names = reached.get( hit.file ) ?? reached.set( hit.file, new Set() ).get( hit.file );
			if ( ! names.has( hit.name ) ) {
				names.add( hit.name );
				queue.push( hit );
			}
		}
	};
	const addWhole = ( file ) => {
		const real = fileFor( file );
		if ( real && ! wholes.has( real ) ) {
			wholes.add( real );
			const m = moduleOf( real );
			[ ...m.decls.keys() ].forEach( ( n ) => add( real, n ) );
			m.whole.forEach( addWhole );
			m.stars.forEach( addWhole );
		}
	};
	const entries = new Set();
	const loose = new Map();
	for ( const [ file, names ] of roots ) {
		if ( '*' === names ) {
			entries.add( fileFor( path.join( route, file ) ) );
			addWhole( path.join( route, file ) );
		} else {
			names.forEach( ( n ) => add( path.join( route, file ), n ) );
		}
	}
	const packages = new Set();
	const follow = ( m, names ) => {
		for ( const used of names ) {
			if ( m.decls.has( used ) ) {
				add( m.file, used );
			} else if ( m.imports.has( used ) ) {
				const imp = m.imports.get( used );
				imp.ns ? addWhole( imp.from ) : add( imp.from, imp.name );
			}
		}
	};
	const followLoose = ( m ) => {
		if ( loose.has( m.file ) ) {
			return;
		}
		loose.set( m.file, m.loose.filter( ( x ) => entries.has( m.file ) || ! /^if\b[^{]*process\.argv/.test( m.text.slice( x.start, x.end ) ) ) );
		loose.get( m.file ).forEach( ( x ) => follow( m, x.uses ) );
	};
	entries.forEach( ( f ) => f && followLoose( moduleOf( f ) ) );
	while ( queue.length ) {
		const { file, name } = queue.pop();
		const m = moduleOf( file );
		m.packages.forEach( ( p ) => packages.add( p ) );
		if ( m.bad ) {
			addWhole( file );
			continue;
		}
		m.whole.forEach( addWhole );
		followLoose( m );
		follow( m, m.decls.get( name ).uses );
	}
	const rel = ( f ) => path.relative( repo, f ).replace( /\\/g, '/' );
	const modules = Object.fromEntries( [ ...reached ].map( ( [ f, names ] ) => [ rel( f ), [ ...names ].sort() ] ).sort( ( a, b ) => ( a[ 0 ] < b[ 0 ] ? -1 : 1 ) ) );
	const body = Object.entries( modules ).flatMap( ( [ f, names ] ) => {
		const m = moduleOf( path.join( repo, f ) );
		return names.map( ( n ) => [ f, n, ( m.bad ? m.text : m.text.slice( m.decls.get( n ).start, m.decls.get( n ).end ) ).replace( /\r\n/g, '\n' ) ] );
	} );
	const versions = Object.fromEntries( [ ...packages ].sort().map( ( p ) => [ p, packageVersion( p, route ) ] ) );
	const outside = [ ...loose ].filter( ( [ , list ] ) => list.length ).map( ( [ f, list ] ) => [ rel( f ), '(outside every declaration)', list.map( ( x ) => moduleOf( f ).text.slice( x.start, x.end ).replace( /\r\n/g, '\n' ) ).join( '\n' ) ] ).sort( ( a, b ) => ( a[ 0 ] < b[ 0 ] ? -1 : 1 ) );
	const all = [ ...body, ...outside ];
	const written = [ ...new Set( all.flatMap( ( [ , , code ] ) => [ ...withoutComments( code ).matchAll( /['"`/]([\w.-]+\.[mc]?js)['"`]/g ) ].map( ( x ) => x[ 1 ] ) ) ) ].sort();
	return { hash: sha( JSON.stringify( [ all, versions ] ) ), modules, packages: versions, written, parts: Object.fromEntries( all.map( ( [ f, n, code ] ) => [ `${ f } ${ n }`, sha( code ).slice( 0, 16 ) ] ) ) };
}

function packageVersion( name, route ) {
	for ( let dir = route; ; dir = path.dirname( dir ) ) {
		const manifest = path.join( dir, 'node_modules', name, 'package.json' );
		if ( fs.existsSync( manifest ) ) {
			return JSON.parse( fs.readFileSync( manifest, 'utf8' ) ).version ?? 'unversioned';
		}
		if ( dir === path.dirname( dir ) ) {
			return 'not installed';
		}
	}
}

// The top-level declaration of `file` whose source holds character `offset`, or null (a test maps the functions a run executed to declarations).
export function declarationAt( file, offset ) {
	const m = moduleOf( file );
	for ( const [ name, d ] of m.decls ) {
		if ( offset >= d.start && offset < d.end ) {
			return name;
		}
	}
	return null;
}

export { REPO };
