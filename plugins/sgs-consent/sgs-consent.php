<?php
/**
 * Plugin Name: SGS Cookie Consent
 * Plugin URI: https://smallgiantsstudio.co.uk
 * Description: A cookie banner that keeps analytics, marketing and embedded content such as maps and videos off until a visitor agrees, shows what the site loads from outside, and tells other plugins the visitor's choice.
 * Version: 1.2.0
 * Author: Small Giants Studio
 * Author URI: https://smallgiantsstudio.co.uk
 * Text Domain: sgs-consent
 * Requires at least: 6.5
 * Requires PHP: 7.4
 * Requires Plugins: wp-consent-api
 * License: GPL v2 or later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 *
 * @package SGS\Consent
 */

namespace SGS\Consent;

defined( 'ABSPATH' ) || exit;

define( 'SGS_CONSENT_VERSION', '1.2.0' );
define( 'SGS_CONSENT_FILE', __FILE__ );
define( 'SGS_CONSENT_PATH', plugin_dir_path( __FILE__ ) );
define( 'SGS_CONSENT_URL', plugin_dir_url( __FILE__ ) );

require_once SGS_CONSENT_PATH . 'includes/class-services.php';
require_once SGS_CONSENT_PATH . 'includes/class-rules.php';
require_once SGS_CONSENT_PATH . 'includes/class-settings.php';
require_once SGS_CONSENT_PATH . 'includes/class-colours.php';
require_once SGS_CONSENT_PATH . 'includes/class-log.php';
require_once SGS_CONSENT_PATH . 'includes/class-banner.php';
require_once SGS_CONSENT_PATH . 'includes/class-holder.php';

Log::register();
Banner::register();
Holder::register();

if ( is_admin() ) {
	require_once SGS_CONSENT_PATH . 'includes/class-scanner.php';
	require_once SGS_CONSENT_PATH . 'includes/class-admin.php';
	Admin::register();
}

register_activation_hook( __FILE__, array( Log::class, 'install' ) );
register_deactivation_hook( __FILE__, array( Log::class, 'unschedule' ) );
