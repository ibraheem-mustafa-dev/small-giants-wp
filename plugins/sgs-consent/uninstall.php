<?php
/**
 * Removes the plugin's settings and records when it is deleted.
 *
 * @package SGS\Consent
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

global $wpdb;
// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.DirectDatabaseQuery.SchemaChange -- The plugin's own table.
$wpdb->query( $wpdb->prepare( 'DROP TABLE IF EXISTS %i', $wpdb->prefix . 'sgs_consent_log' ) );
delete_option( 'sgs_consent_settings' );
delete_option( 'sgs_consent_rules' );
delete_option( 'sgs_consent_found' );
delete_option( 'sgs_consent_wordings' );
delete_option( 'sgs_consent_db_version' );
wp_clear_scheduled_hook( 'sgs_consent_purge_log' );
