// A product's own picture fit and ground (Spec 48 FR-48-92). A draft can show one product's picture differently from the rest:
// a logo held at a share of its tile on a colour of its own, where photographs fill the tile. A card grid has one fit and one
// ground for every card, so the catalogue step composes that product's picture as the draft draws it and uploads the composed
// file as the product's own, which every place showing the product's picture then draws. A product whose record states neither
// keeps its picture as it is.
//
// Read from the draft code, never a field's name:
//   - fit: a record field compared with 'contain' to pick a percentage (`p.f === 'contain' ? 'N%' : 'cover'`); N is the share of
//     the tile's width the picture takes.
//   - ground: a record field that falls back to a colour (`p.g || '#hex'`) in a value a template paints as a background.
//   - tile shape: the `aspect-ratio` of the element whose `background-size` is bound to the fit's value, else square.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// A literal CSS colour (hex or rgb) as `#rrggbb`, or null for anything else.
export function hexOf( v ) {
	if ( 'string' !== typeof v ) {
		return null;
	}
	const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec( v.trim() );
	if ( hex ) {
		return `#${ ( 3 === hex[ 1 ].length ? [ ...hex[ 1 ] ].map( ( c ) => c + c ).join( '' ) : hex[ 1 ] ).toLowerCase() }`;
	}
	const rgb = /^rgb\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*\)$/i.exec( v.trim() );
	return rgb ? `#${ rgb.slice( 1 ).map( ( n ) => Math.min( 255, Number( n ) ).toString( 16 ).padStart( 2, '0' ) ).join( '' ) }` : null;
}

const fieldOf = ( n ) => ( 'MemberExpression' === n?.type && ! n.computed ? n.property.name : null );
const nodes = ( ctx, type ) => ctx.sources.flatMap( ( s ) => s.idx.all.filter( ( n ) => type === n.type ) );
const templates = ( ctx ) => ctx.sources.filter( ( s ) => s.text && s.draft?.cut ).map( ( s ) => s.text.slice( s.draft.cut.templateStart, s.draft.cut.templateEnd ) );
// A style attribute of a template that declares `prop: {{ name }}` (or `{{ item.name }}`), or null.
const boundStyle = ( html, prop, name ) => new RegExp( `style="([^"]*(?<![\\w-])(?:${ prop }):\\s*\\{\\{\\s*(?:[\\w$]+\\.)?${ name }\\s*\\}\\}[^"]*)"` ).exec( html )?.[ 1 ] ?? null;

// The fields that carry a product's own picture fit and ground: { fit: { field, share, aspect } | null, ground: { field,
// fallback } | null }.
export function pictureFields( ctx, records ) {
	const held = ( f ) => Boolean( f ) && records.some( ( r ) => f in r );
	const html = templates( ctx );
	const keyOfValue = ( node ) => nodes( ctx, 'Property' ).concat( nodes( ctx, 'ObjectProperty' ) ).find( ( p ) => p.value === node )?.key?.name ?? null;
	const shares = [];
	for ( const n of nodes( ctx, 'ConditionalExpression' ) ) {
		const sides = [ n.test?.left, n.test?.right ];
		const field = sides.map( fieldOf ).find( held );
		const share = /^(\d+(?:\.\d+)?)%$/.exec( 'string' === typeof n.consequent?.value ? n.consequent.value : '' );
		if ( ! field || ! share || ! /^===?$/.test( n.test.operator || '' ) || ! sides.some( ( s ) => 'contain' === s?.value ) ) {
			continue;
		}
		const name = keyOfValue( n );
		const style = name && html.map( ( t ) => boundStyle( t, 'background-size', name ) ).find( Boolean );
		const ratio = style && /aspect-ratio:\s*([\d.]+)(?:\s*\/\s*([\d.]+))?/.exec( style );
		shares.push( { field, share: Number( share[ 1 ] ), aspect: ratio ? Number( ratio[ 1 ] ) / Number( ratio[ 2 ] || 1 ) : 1, style: style || '' } );
	}
	// Drafts repeat the rule per template (card, product page): the share most of them state.
	const fit = [ ...shares ].sort( ( a, b ) => shares.filter( ( s ) => s.share === b.share ).length - shares.filter( ( s ) => s.share === a.share ).length )[ 0 ] || null;
	// The ground is the background painted on the element that draws the fit; with no fit, any template element's.
	const painted = ( name ) => ( fit ? [ fit.style ] : html ).some( ( t ) => ( fit ? new RegExp( `(?<![\\w-])background(?:-color)?:\\s*\\{\\{\\s*(?:[\\w$]+\\.)?${ name }\\s*\\}\\}` ).test( t ) : Boolean( boundStyle( t, 'background|background-color', name ) ) ) );
	let ground = null;
	for ( const n of nodes( ctx, 'LogicalExpression' ) ) {
		const field = fieldOf( n.left );
		const fallback = hexOf( n.right?.value );
		const name = fallback && field && /^(\|\||\?\?)$/.test( n.operator ) && ( fit || held( field ) ) ? keyOfValue( n ) : null;
		if ( name && records.every( ( r ) => ! r[ field ] || hexOf( r[ field ] ) ) && painted( name ) ) {
			ground = { field, fallback };
			break;
		}
	}
	return { fit, ground };
}

// One record's picture: { share?, aspect?, ground? } when it states a fit or a ground of its own, else null.
export function pictureOf( { fit, ground }, record ) {
	const contain = Boolean( fit ) && 'contain' === record[ fit.field ];
	const own = ground ? hexOf( record[ ground.field ] ) : null;
	if ( ! contain && ! own ) {
		return null;
	}
	const colour = own || ( contain ? ground?.fallback : null );
	return { ...( contain ? { share: fit.share, aspect: fit.aspect } : {} ), ...( colour ? { ground: colour } : {} ) };
}

const partsOf = ( picture ) => [ picture.share ? `fit${ picture.share }` : '', picture.ground ? `on-${ picture.ground.slice( 1 ) }` : '', picture.share && 1 !== picture.aspect ? `r${ Math.round( picture.aspect * 100 ) }` : '' ].filter( Boolean ).join( '-' );

// The catalogue image key of one of a product's pictures: the draft's asset path or address, with the composition when the
// product states one.
export const imageKey = ( img, picture ) => ( img ? `${ img.url || img.asset }${ picture ? `#${ partsOf( picture ) }` : '' }` : null );

// The entry a composed picture is uploaded from ({ name, sha, compose, from, plain }). The name and hash carry the
// composition, so it is never matched to the plain picture; `plain` is how the plain picture's attachment is known.
export function composedEntry( repo, img, picture ) {
	const bytes = img.url || fs.readFileSync( path.join( repo, img.asset ) );
	const hash = ( ...parts ) => parts.reduce( ( h, x ) => h.update( x ), crypto.createHash( 'sha256' ) ).digest( 'hex' );
	const stem = ( img.url ? new URL( img.url ).pathname : img.asset ).split( '/' ).pop().replace( /\.[^.]*$/, '' ) || 'picture';
	return {
		name: `${ stem }-${ partsOf( picture ) }.${ /\.jpe?g$/i.test( img.asset || '' ) ? 'jpg' : 'png' }`,
		sha: hash( bytes, JSON.stringify( picture ) ),
		compose: picture,
		from: img,
		plain: img.url ? { url: img.url } : { name: path.basename( img.asset ), sha: hash( bytes ) },
	};
}

// PHP (runs inside the catalogue step). $sgs_compose draws the source bytes as the entry states: with a share, on a tile of
// that shape large enough to hold the source at its own pixels (never past 2560 wide, so nothing is resampled up and little
// down); with a ground only, at the source's own size. Returns the file's bytes, or '' when the source cannot be read.
// $sgs_is_plain says whether an attachment is the plain source picture.
export const PICTURE_PHP = `$sgs_compose = function ( $bytes, $c, $name ) {
	$src = function_exists( 'imagecreatefromstring' ) ? @imagecreatefromstring( $bytes ) : false;
	if ( ! $src ) { return ''; }
	$w = imagesx( $src );
	$h = imagesy( $src );
	$share = empty( $c['share'] ) ? 0 : (float) $c['share'] / 100;
	$cw = $share ? (int) min( 2560, round( $w / $share ) ) : $w;
	$ch = $share ? (int) round( $cw / (float) $c['aspect'] ) : $h;
	$dw = $share ? (int) round( $cw * $share ) : $w;
	$dh = (int) round( $h * $dw / $w );
	$out = imagecreatetruecolor( $cw, $ch );
	imagesavealpha( $out, true );
	imagealphablending( $out, false );
	$g = empty( $c['ground'] ) ? null : array_map( 'hexdec', str_split( substr( $c['ground'], 1 ), 2 ) );
	imagefill( $out, 0, 0, $g ? imagecolorallocate( $out, $g[0], $g[1], $g[2] ) : imagecolorallocatealpha( $out, 0, 0, 0, 127 ) );
	imagealphablending( $out, true );
	imagecopyresampled( $out, $src, (int) round( ( $cw - $dw ) / 2 ), (int) round( ( $ch - $dh ) / 2 ), 0, 0, $dw, $dh, $w, $h );
	ob_start();
	if ( preg_match( '/\\\\.jpg$/', $name ) ) { imagejpeg( $out, null, 92 ); } else { imagepng( $out ); }
	return (string) ob_get_clean();
};
$sgs_is_plain = function ( $id, $plain ) {
	if ( ! $id ) { return false; }
	if ( ! empty( $plain['url'] ) ) { return get_post_meta( $id, '_sgs_draft_image_source', true ) === $plain['url']; }
	return get_post_meta( $id, '_sgs_draft_asset', true ) === $plain['sha'] || basename( (string) get_post_meta( $id, '_wp_attached_file', true ) ) === $plain['name'];
};
`;
