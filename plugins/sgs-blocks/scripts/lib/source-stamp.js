/**
 * Writes build/.source-stamp-<script|module>.json: the md5 (LF line endings) of every repository file a webpack compile
 * read, and the list of files under src/. A clone run compares both with the files as they are and refuses a build/ made
 * from other sources (scripts/computed-route/lib/run-versions.mjs::buildCheck).
 */
const crypto = require( 'crypto' );
const fs = require( 'fs' );
const path = require( 'path' );

// What shapes build/ without webpack reading it: the config, the locked packages and postbuild's transforms.
const ALSO_READ = [ 'webpack.config.js', 'package-lock.json', 'scripts/copy-built-styles.js', 'scripts/shadow-lift', 'scripts/shadow-fallback', 'scripts/hover-guard' ];

const md5 = ( file ) => crypto.createHash( 'md5' ).update( fs.readFileSync( file ).toString( 'utf8' ).replace( /\r\n/g, '\n' ) ).digest( 'hex' );
const slashed = ( p ) => p.split( path.sep ).join( '/' );
const isFile = ( f ) => fs.statSync( f, { throwIfNoEntry: false } )?.isFile() === true;
const under = ( dir ) =>
	fs.existsSync( dir )
		? fs.readdirSync( dir, { recursive: true } ).map( ( f ) => path.join( dir, f ) ).filter( isFile )
		: [];

function stampOf( plugin, dependencies ) {
	const repo = path.resolve( plugin, '..', '..' );
	const own = ALSO_READ.flatMap( ( rel ) => {
		const f = path.join( plugin, rel );
		return isFile( f ) ? [ f ] : under( f ).filter( ( x ) => ! /[\\/]test-fixtures[\\/]/.test( x ) );
	} );
	const files = {};
	for ( const f of [ ...dependencies, ...own ].sort() ) {
		const inRepo = ! path.relative( repo, f ).startsWith( '..' );
		if ( inRepo && ! /[\\/](node_modules|build)[\\/]/.test( path.relative( repo, f ) ) && isFile( f ) ) {
			files[ slashed( path.relative( plugin, f ) ) ] = md5( f );
		}
	}
	const src = path.join( plugin, 'src' );
	return { files, src: under( src ).map( ( f ) => slashed( path.relative( src, f ) ) ).sort() };
}

class SourceStampPlugin {
	constructor( plugin ) {
		this.plugin = plugin;
	}

	apply( compiler ) {
		const name = compiler.options.output.module === true ? 'module' : 'script';
		const { Compilation, sources } = compiler.webpack;
		compiler.hooks.thisCompilation.tap( 'SgsSourceStamp', ( compilation ) => {
			compilation.hooks.processAssets.tap( { name: 'SgsSourceStamp', stage: Compilation.PROCESS_ASSETS_STAGE_REPORT }, () => {
				const stamp = JSON.stringify( stampOf( this.plugin, compilation.fileDependencies ) );
				compilation.emitAsset( `.source-stamp-${ name }.json`, new sources.RawSource( stamp ) );
			} );
		} );
	}
}

module.exports = { SourceStampPlugin, stampOf };
