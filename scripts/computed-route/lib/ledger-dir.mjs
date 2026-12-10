// Reads a folder of saved clone ledgers (tools/clone-ledger.mjs writes <out>/ledger.json; a run over many surfaces is
// <run>/<surface>/ledger.json): { surface: ledger }. A folder that holds ledger.json itself is one surface, named by the ledger.
import fs from 'fs';
import path from 'path';

export function readLedgerDir( dir ) {
	const root = path.resolve( dir );
	if ( ! fs.existsSync( root ) ) {
		throw new Error( `${ root } does not exist` );
	}
	const read = ( f ) => JSON.parse( fs.readFileSync( f, 'utf8' ) );
	const own = path.join( root, 'ledger.json' );
	if ( fs.existsSync( own ) ) {
		const l = read( own );
		return { [ l.surface ?? path.basename( root ) ]: l };
	}
	const out = {};
	for ( const d of fs.readdirSync( root, { withFileTypes: true } ).filter( ( e ) => e.isDirectory() ).sort( ( a, b ) => a.name.localeCompare( b.name ) ) ) {
		const f = path.join( root, d.name, 'ledger.json' );
		if ( fs.existsSync( f ) ) {
			const l = read( f );
			out[ l.surface ?? d.name ] = l;
		}
	}
	if ( ! Object.keys( out ).length ) {
		throw new Error( `${ root } holds no ledger.json, and no <surface>/ledger.json` );
	}
	return out;
}
