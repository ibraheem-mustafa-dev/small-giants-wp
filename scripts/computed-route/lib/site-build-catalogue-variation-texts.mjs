// The product page texts that change with the chosen option (Spec 48 FR-48-116), on the catalogue step's side: each variation
// holds its own words under the same meta key as the product, and its own description where the text is the description
// (`p.variationTexts`, lib/catalogue-choices.mjs::variationTextsOf). Written on a product the step owns, where they differ and the
// variation still holds what this step last wrote (_sgs_draft_texts, a hash per key); a text or description a person wrote is left.

// Every key the catalogue holds on any of a product's variations.
export const variationTextKeys = ( p ) => [ ...new Set( Object.values( p.variationTexts || {} ).flatMap( ( t ) => Object.keys( t ) ) ) ];

// A description no record names was written by a person; a page text with no record is the step's to set.
const persons = ( at, key ) => ( at.changed || [] ).includes( key ) || ( '_variation_description' === key && ! ( at.recorded || [] ).includes( key ) && '' !== ( at.values?.[ key ] ?? '' ) );

// What a product's variations lack of its texts: { lack: [ plan words ], kept: [ 'sku key' a person wrote ] }. `s` is the found
// product as read; a variation it does not hold yet takes its texts when it is made.
export function variationTextPlan( p, s ) {
	const write = [];
	const record = [];
	const kept = [];
	for ( const [ sku, texts ] of Object.entries( p.variationTexts || {} ) ) {
		const at = s.variationTexts?.[ sku ] || {};
		if ( at.private ) {
			continue;
		}
		for ( const [ key, text ] of Object.entries( texts ) ) {
			if ( ( at.values?.[ key ] ?? '' ) !== text ) {
				persons( at, key ) ? kept.push( `${ sku } ${ key }` ) : write.push( key );
			} else if ( at.values && ! ( at.recorded || [] ).includes( key ) ) {
				record.push( key );
			}
		}
	}
	const lack = [];
	write.length && lack.push( `${ write.length } variation text${ 1 === write.length ? '' : 's' } (${ [ ...new Set( write ) ].join( ', ' ) })` );
	record.length && lack.push( `a record of ${ record.length } variation text${ 1 === record.length ? '' : 's' }` );
	return { lack, kept };
}

// PHP, inside the state read's product loop ($p the record, $wc the product, $row its row): what each variation holds.
export const VARIATION_TEXT_STATE_PHP = `$held = array();
		foreach ( $wc && ! empty( $p['variationTexts'] ) ? $wc->get_children() : array() as $vid ) {
			$wrote = (array) json_decode( (string) get_post_meta( $vid, '_sgs_draft_texts', true ), true );
			$at = array( 'values' => array(), 'recorded' => array_keys( $wrote ), 'changed' => array(), 'private' => 'private' === get_post_status( $vid ) );
			foreach ( $p['variationTexts'] as $k ) {
				$at['values'][ $k ] = (string) get_post_meta( $vid, (string) $k, true );
				if ( isset( $wrote[ $k ] ) && hash( 'sha256', $at['values'][ $k ] ) !== $wrote[ $k ] ) { $at['changed'][] = $k; }
			}
			$held[ (string) get_post_meta( $vid, '_sku', true ) ] = $at;
		}
		$row['variationTexts'] = (object) $held;`;

// PHP, inside the apply's product loop after the variations are made ($p the record, $id the product, $ours).
export const VARIATION_TEXT_APPLY_PHP = `foreach ( $ours && ! empty( $p['variationTexts'] ) ? wc_get_product( $id )->get_children() : array() as $vid ) {
		$texts = $p['variationTexts'][ (string) get_post_meta( $vid, '_sku', true ) ] ?? null;
		if ( ! $texts || 'private' === get_post_status( $vid ) ) { continue; }
		$wrote = (array) json_decode( (string) get_post_meta( $vid, '_sgs_draft_texts', true ), true );
		foreach ( $texts as $k => $v ) {
			if ( ! preg_match( '/^(_sgs_(pt|opt)_[a-z0-9_]+|_variation_description)$/', (string) $k ) ) { continue; }
			$have = (string) get_post_meta( $vid, $k, true );
			if ( (string) $v !== $have ) {
				if ( isset( $wrote[ $k ] ) ? hash( 'sha256', $have ) !== $wrote[ $k ] : ( '_variation_description' === $k && '' !== $have ) ) { continue; }
				update_post_meta( $vid, $k, sanitize_text_field( (string) $v ) );
			}
			$wrote[ $k ] = hash( 'sha256', (string) get_post_meta( $vid, $k, true ) );
		}
		if ( $wrote ) { update_post_meta( $vid, '_sgs_draft_texts', wp_json_encode( $wrote ) ); }
		wc_delete_product_transients( $vid );
	}`;
