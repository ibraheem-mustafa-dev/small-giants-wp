<?php
/**
 * Test scaffolding for sgs/filter-switch: a product taxonomy with two terms, the request's query parameters and the
 * theme mods the theme's own switch reads. State comes from the environment: SGS_T_TERMS (JSON: taxonomy => [term slug =>
 * name]), SGS_T_GET (JSON: query parameters), SGS_T_MODS (JSON: theme mod => value). Nothing here is shipped.
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable

$_GET = (array) json_decode( (string) getenv( 'SGS_T_GET' ), true );

function taxonomy_exists( $taxonomy ): bool {
	return isset( ( json_decode( (string) getenv( 'SGS_T_TERMS' ), true ) ?: array() )[ $taxonomy ] );
}
function get_term_by( $field, $value, $taxonomy ) {
	$names = ( json_decode( (string) getenv( 'SGS_T_TERMS' ), true ) ?: array() )[ $taxonomy ] ?? array();
	return isset( $names[ $value ] ) ? (object) array( 'slug' => $value, 'name' => $names[ $value ] ) : false;
}
function wp_unslash( $value ) {
	return is_string( $value ) ? stripslashes( $value ) : $value;
}
function get_theme_mod( string $name, $default = false ) {
	$mods = json_decode( (string) getenv( 'SGS_T_MODS' ), true ) ?: array();
	return array_key_exists( $name, $mods ) ? $mods[ $name ] : $default;
}
