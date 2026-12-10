/**
 * The built-in button settings stored per device as a box: `{ desktop: { top, right, bottom, left } }` (padding) or
 * `{ desktop: { topLeft, ... } }` (corner rounding).
 *
 * The framework database labels every box setting `box_only` with `is_responsive = 0`, a flat box and a per-device one
 * alike, so it cannot tell wp-build-page.js that these take the per-device shape. The button kit's registry can: a row
 * whose `value_shape` is `device_sides` or `device_corners` is stored, edited and printed per device
 * (`includes/helpers-button-style.php::sgs_button_kit_css`). A block holds one such setting for every prefix it declares
 * in `supports.sgs.builtinButtons` whose `{prefix}{Base}` attribute its block.json has.
 *
 * Returns a Set of `"<block>|<attribute>"`.
 */
const fs = require( 'fs' );
const path = require( 'path' );

const BLOCKS_DIR = path.join( __dirname, '..', '..', 'plugins', 'sgs-blocks', 'src', 'blocks' );
const REGISTRY = path.join( __dirname, '..', '..', 'plugins', 'sgs-blocks', 'src', 'components', 'button-kit', 'registry.json' );

/**
 * @param {Object[]} blockJsons Parsed block.json files.
 * @param {Object}   registry   The parsed button kit registry.
 * @return {Set<string>} `"<block>|<attribute>"` of every per-device box setting of a built-in button.
 */
function kitDeviceAttrsOf( blockJsons, registry ) {
	const bases = Object.values( registry?.groups || {} ).flat()
		.filter( ( row ) => row && /^device_/.test( row.value_shape || '' ) )
		.map( ( row ) => row.base );
	const out = new Set();
	for ( const json of blockJsons ) {
		const declared = json?.supports?.sgs?.builtinButtons;
		const buttons = Array.isArray( declared ) ? declared : ( declared ? [ declared ] : [] );
		for ( const { prefix } of buttons ) {
			for ( const base of bases ) {
				const attr = `${ prefix }${ base }`;
				if ( prefix && json.attributes?.[ attr ] ) {
					out.add( `${ json.name }|${ attr }` );
				}
			}
		}
	}
	return out;
}

/**
 * Reads every block.json under the plugin's blocks folder and the registry, and returns kitDeviceAttrsOf() of them.
 *
 * @param {string} blocksDir The blocks folder (a test passes its own).
 * @param {string} registry  The registry file.
 * @return {Set<string>} As kitDeviceAttrsOf().
 */
function kitDeviceAttrs( blocksDir = BLOCKS_DIR, registry = REGISTRY ) {
	const jsons = fs.readdirSync( blocksDir, { withFileTypes: true } )
		.filter( ( d ) => d.isDirectory() && fs.existsSync( path.join( blocksDir, d.name, 'block.json' ) ) )
		.map( ( d ) => JSON.parse( fs.readFileSync( path.join( blocksDir, d.name, 'block.json' ), 'utf8' ) ) );
	return kitDeviceAttrsOf( jsons, JSON.parse( fs.readFileSync( registry, 'utf8' ) ) );
}

/**
 * The settings wp-build-page.js refuses a {desktop:...} value on: the database's not-per-device keys less the built-in
 * buttons' per-device boxes.
 *
 * @param {string[]}    keys   `"<block>|<attribute>"` the framework database marks is_responsive = 0.
 * @param {Set<string>} device kitDeviceAttrs() (a test passes its own).
 * @return {Object<string,true>} The keys to refuse a per-device value on.
 */
function flatSettingsOf( keys, device = kitDeviceAttrs() ) {
	return Object.fromEntries( keys.filter( ( k ) => ! device.has( k ) ).map( ( k ) => [ k, true ] ) );
}

module.exports = { kitDeviceAttrs, kitDeviceAttrsOf, flatSettingsOf };
