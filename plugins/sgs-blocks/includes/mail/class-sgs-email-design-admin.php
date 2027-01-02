<?php
/**
 * SGS > Emails: the look of the site's emails, with a live preview (Spec 04, FR-4-19).
 *
 * The left side holds the choices {@see Sgs_Email_Design} stores; the right side draws a real email from one of the
 * site's own forms with them, before anything is saved. Each form keeps its own wording, and the list at the bottom
 * shows who every form emails and links to where that wording is written. A site with WooCommerce uses WooCommerce's
 * email frame, so there the screen leaves the design out and says where it is set.
 *
 * @package SGS\Blocks\Mail
 */

namespace SGS\Blocks\Mail;

defined( 'ABSPATH' ) || exit;

use SGS\Blocks\Forms\Form_Mailer;
use SGS\Blocks\Forms\Form_REST_Submission;
use SGS\Blocks\Forms\Form_Submission_Labels;

/** The Emails screen. */
final class Sgs_Email_Design_Admin {

	/** Who may change the design. */
	const CAP = 'manage_options';

	/** The screen's slug. */
	const PAGE_SLUG = 'sgs-emails';

	/** Settings API group. */
	const GROUP = 'sgs_emails_settings';

	/** The admin-ajax.php actions, which share one nonce. */
	const PREVIEW_ACTION = 'sgs_email_preview';
	const TEST_ACTION    = 'sgs_email_test';
	const NONCE          = 'sgs_email_design';

	/** Wire WP hooks. */
	public static function register(): void {
		\add_action( 'admin_init', array( __CLASS__, 'register_settings' ) );
		\add_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue_assets' ) );
		\add_action( 'wp_ajax_' . self::PREVIEW_ACTION, array( __CLASS__, 'handle_preview' ) );
		\add_action( 'wp_ajax_' . self::TEST_ACTION, array( __CLASS__, 'handle_test' ) );
	}

	/** Add the submenu. Called by Sgs_Block_CPTs::register_submenus() so it sits below Form submissions. */
	public static function register_submenu(): void {
		\add_submenu_page(
			\SGS\Blocks\Sgs_Admin_Menu::MENU_SLUG,
			\__( 'Emails', 'sgs-blocks' ),
			\__( 'Emails', 'sgs-blocks' ),
			self::CAP,
			self::PAGE_SLUG,
			array( __CLASS__, 'render_page' )
		);
	}

	/** Register the design setting. */
	public static function register_settings(): void {
		\register_setting(
			self::GROUP,
			Sgs_Email_Design::OPTION,
			array(
				'type'              => 'array',
				'sanitize_callback' => array( Sgs_Email_Design::class, 'sanitise' ),
				'default'           => array(),
				'show_in_rest'      => false,
			)
		);
	}

	/**
	 * Styles and behaviour, on this screen only.
	 *
	 * @param string $hook_suffix Current admin page hook suffix.
	 */
	public static function enqueue_assets( string $hook_suffix ): void {
		if ( false === \strpos( $hook_suffix, self::PAGE_SLUG ) ) {
			return;
		}
		\wp_enqueue_media();
		\wp_enqueue_style( 'wp-color-picker' );
		\wp_enqueue_style( 'sgs-email-design-admin', SGS_BLOCKS_URL . 'assets/css/email-design-admin.css', array(), (string) \filemtime( SGS_BLOCKS_PATH . 'assets/css/email-design-admin.css' ) );
		\wp_enqueue_script( 'sgs-email-design-admin', SGS_BLOCKS_URL . 'assets/js/email-design-admin.js', array( 'jquery', 'wp-color-picker' ), (string) \filemtime( SGS_BLOCKS_PATH . 'assets/js/email-design-admin.js' ), true );
		\wp_add_inline_script(
			'sgs-email-design-admin',
			'window.sgsEmailDesign = ' . \wp_json_encode(
				array(
					'url'     => \admin_url( 'admin-ajax.php' ),
					'nonce'   => \wp_create_nonce( self::NONCE ),
					'preview' => self::PREVIEW_ACTION,
					'test'    => self::TEST_ACTION,
					'failed'  => \__( 'The preview could not be drawn. Please refresh the page.', 'sgs-blocks' ),
					'unsent'  => \__( 'The test could not be sent.', 'sgs-blocks' ),
					'sending' => \__( 'Sending…', 'sgs-blocks' ),
					'choose'  => \__( 'Choose a logo for emails', 'sgs-blocks' ),
					'use'     => \__( 'Use this logo', 'sgs-blocks' ),
				)
			) . ';',
			'before'
		);
	}

	// -------------------------------------------------------------------------
	// The site's forms
	// -------------------------------------------------------------------------

	/**
	 * Every published form with its email settings.
	 *
	 * @return array<string, array{id: int, name: string, settings: array}> Keyed by slug.
	 */
	private static function forms(): array {
		$forms = array();
		$posts = \get_posts(
			array(
				'post_type'   => 'sgs_form',
				'post_status' => 'publish',
				'numberposts' => 100,
				'orderby'     => 'title',
				'order'       => 'ASC',
			)
		);
		foreach ( $posts as $post ) {
			$block = Form_REST_Submission::find_own_form( \parse_blocks( $post->post_content ), (string) $post->post_name );
			if ( null === $block ) {
				continue;
			}
			$name                      = \trim( (string) ( $block['attrs']['formName'] ?? '' ) );
			$forms[ $post->post_name ] = array(
				'id'       => (int) $post->ID,
				'name'     => '' !== $name ? $name : $post->post_title,
				'settings' => Form_Mailer::settings_from( (array) $block['attrs'] ),
			);
		}
		return $forms;
	}

	/**
	 * Made-up answers to a form, so the preview has something in every box.
	 *
	 * @param array $labels Form_Submission_Labels::for_form() result.
	 * @return array<string, string>
	 */
	private static function sample_answers( array $labels ): array {
		$samples = array(
			'email'   => 'aisha@example.com',
			'phone'   => '01234 567890',
			'mobile'  => '01234 567890',
			'first'   => 'Aisha',
			'last'    => 'Khan',
			'surname' => 'Khan',
			'company' => 'Khan & Sons',
			'busin'   => 'Khan & Sons',
			'name'    => 'Aisha Khan',
			'postcod' => 'B1 1AA',
			'web'     => 'https://example.com',
			'date'    => \wp_date( 'Y-m-d' ),
			'messag'  => \__( "Hello, I would like to know more.\nPlease call me after 2pm.", 'sgs-blocks' ),
		);
		$answers = array();
		foreach ( $labels as $key => $field ) {
			$answers[ $key ] = \__( 'Example answer', 'sgs-blocks' );
			if ( $field['options'] ) {
				$answers[ $key ] = (string) \array_key_first( $field['options'] );
				continue;
			}
			foreach ( $samples as $part => $sample ) {
				if ( false !== \strpos( (string) $key, $part ) ) {
					$answers[ $key ] = $sample;
					break;
				}
			}
		}
		return $answers ? $answers : array(
			'name'    => $samples['name'],
			'email'   => $samples['email'],
			'message' => $samples['messag'],
		);
	}

	/**
	 * Build the email the request describes. Stops the request when it may not.
	 *
	 * @return array{mail: array, design: array, scheme: string, is_off: bool}
	 */
	private static function requested_email(): array {
		\check_ajax_referer( self::NONCE );
		if ( ! \current_user_can( self::CAP ) ) {
			\wp_send_json_error( array( 'message' => \__( 'You do not have permission to change emails.', 'sgs-blocks' ) ), 403 );
		}

		$read = static function ( string $key ): string {
			// phpcs:ignore WordPress.Security.NonceVerification.Missing -- checked above.
			return isset( $_POST[ $key ] ) && \is_string( $_POST[ $key ] ) ? \sanitize_key( \wp_unslash( $_POST[ $key ] ) ) : '';
		};
		// phpcs:ignore WordPress.Security.NonceVerification.Missing,WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- checked above; sanitise() cleans every value.
		$design = Sgs_Email_Design::sanitise( isset( $_POST[ Sgs_Email_Design::OPTION ] ) ? \wp_unslash( $_POST[ Sgs_Email_Design::OPTION ] ) : array() );
		$slug   = $read( 'form' );
		$form   = self::forms()[ $slug ] ?? array(
			'id'       => 0,
			'name'     => \__( 'Contact form', 'sgs-blocks' ),
			'settings' => Form_Mailer::settings_from( array() ),
		);
		$labels = Form_Submission_Labels::for_form( $slug );
		$fields = self::sample_answers( $labels );
		$look   = Sgs_Email_Design::current( $design );
		$reply  = 'confirmation' === $read( 'email' );
		$none   = array(
			'attached' => array(),
			'left'     => array(),
		);

		return array(
			'mail'   => $reply
				? Form_Mailer::confirmation( $form['name'], $fields, $labels, $form['settings'], $look )
				: Form_Mailer::owner_notification( $form['name'], $fields, $labels, $form['settings'], $none, 1, $look ),
			'design' => $design,
			'scheme' => 'dark' === $read( 'scheme' ) ? 'dark' : 'light',
			'is_off' => $reply && ! $form['settings']['confirmationEmail'],
		);
	}

	/** Answer with the email as it would look. */
	public static function handle_preview(): void {
		$email = self::requested_email();
		\wp_send_json_success(
			array(
				'subject' => $email['mail']['subject'],
				'note'    => $email['is_off'] ? \__( 'This form does not send a confirmation yet. Switch it on in the form, under Email.', 'sgs-blocks' ) : '',
				'html'    => Sgs_Mail_Template::wrap(
					$email['mail']['heading'],
					$email['mail']['html'],
					array(
						'design' => $email['design'],
						'scheme' => $email['scheme'],
					)
				),
			)
		);
	}

	/** Send the email on screen to the person looking at it. */
	public static function handle_test(): void {
		$email = self::requested_email();
		$to    = (string) \wp_get_current_user()->user_email;
		$sent  = Sgs_Mailer::send(
			$to,
			/* translators: %s: email subject. */
			\sprintf( \__( 'Test: %s', 'sgs-blocks' ), $email['mail']['subject'] ),
			$email['mail']['heading'],
			$email['mail']['html'],
			$email['mail']['text'],
			array(
				'preheader' => $email['mail']['preheader'],
				'design'    => $email['design'],
			)
		);
		if ( ! $sent ) {
			\wp_send_json_error( array( 'message' => \__( 'The test could not be sent. Check how this site sends its email.', 'sgs-blocks' ) ) );
		}
		/* translators: %s: email address. */
		\wp_send_json_success( array( 'message' => \sprintf( \__( 'Test sent to %s.', 'sgs-blocks' ), $to ) ) );
	}

	// -------------------------------------------------------------------------
	// The screen
	// -------------------------------------------------------------------------

	/** Render the screen. */
	public static function render_page(): void {
		if ( ! \current_user_can( self::CAP ) ) {
			return;
		}
		$forms       = self::forms();
		$woocommerce = Sgs_Mail_Template::woocommerce_available();

		echo '<div class="wrap sgs-emails"><h1>' . \esc_html__( 'Emails', 'sgs-blocks' ) . '</h1>';
		\settings_errors();
		echo '<p class="sgs-emails-intro">' . \esc_html(
			$woocommerce
				? \__( 'Form emails on this site use the same frame as your shop emails, so they match.', 'sgs-blocks' )
				: \__( 'How the emails from your forms look. They start from your site’s own logo, colours and fonts; change only what you want different.', 'sgs-blocks' )
		) . '</p>';

		echo '<div class="sgs-emails-layout">';
		echo '<form action="options.php" method="post" id="sgs-email-design" class="sgs-emails-settings">';
		if ( $woocommerce ) {
			echo '<p><a class="button" href="' . \esc_url( \admin_url( 'admin.php?page=wc-settings&tab=email' ) ) . '">' . \esc_html__( 'Change the design in WooCommerce', 'sgs-blocks' ) . '</a></p>';
		} else {
			\settings_fields( self::GROUP );
			self::render_design_fields();
			echo '<p class="sgs-emails-save">';
			\submit_button( \__( 'Save design', 'sgs-blocks' ), 'primary', 'submit', false );
			echo ' <button type="button" class="button-link" data-sgs-email-reset>' . \esc_html__( 'Go back to the site’s own look', 'sgs-blocks' ) . '</button></p>';
		}
		echo '</form>';
		self::render_preview( $forms );
		echo '</div>';
		self::render_forms( $forms );
		echo '</div>';
	}

	/** The design choices. */
	private static function render_design_fields(): void {
		$saved = Sgs_Email_Design::saved();
		$own   = Sgs_Email_Design::resolve( Sgs_Email_Design::defaults(), Sgs_Email_Site_Tokens::current() );

		echo '<h2>' . \esc_html__( 'Header', 'sgs-blocks' ) . '</h2><table class="form-table" role="presentation">';
		self::row( 'logo', \__( 'Logo', 'sgs-blocks' ), static fn() => self::render_logo( (int) $saved['logo'] ) );
		self::row(
			'logoWidth',
			\__( 'Logo width', 'sgs-blocks' ),
			static fn() => self::render_number( 'logoWidth', (string) $saved['logoWidth'], 60, 320 )
		);
		self::colour_row( 'headerBackground', \__( 'Header background', 'sgs-blocks' ), $saved, $own['header'] );
		echo '</table><h2>' . \esc_html__( 'Colours', 'sgs-blocks' ) . '</h2><table class="form-table" role="presentation">';
		self::colour_row( 'buttonColour', \__( 'Buttons and top line', 'sgs-blocks' ), $saved, $own['accent'] );
		self::colour_row( 'headingColour', \__( 'Heading', 'sgs-blocks' ), $saved, $own['heading'] );
		self::colour_row( 'textColour', \__( 'Text', 'sgs-blocks' ), $saved, $own['text'] );
		self::colour_row( 'cardBackground', \__( 'Email background', 'sgs-blocks' ), $saved, $own['card'] );
		self::colour_row( 'pageBackground', \__( 'Around the email', 'sgs-blocks' ), $saved, $own['page'] );
		echo '</table><p class="description">' . \esc_html__( 'Text too faint to read on its background is switched to dark or white for you. The dark version is worked out from your colours.', 'sgs-blocks' ) . '</p>';

		echo '<h2>' . \esc_html__( 'Style', 'sgs-blocks' ) . '</h2><table class="form-table" role="presentation">';
		self::row(
			'font',
			\__( 'Font', 'sgs-blocks' ),
			static fn() => self::render_select(
				'font',
				(string) $saved['font'],
				array(
					'site'  => \__( 'The site’s fonts', 'sgs-blocks' ),
					'plain' => \__( 'Plain (Arial)', 'sgs-blocks' ),
				),
				\__( 'Gmail and Outlook show their own font whichever you choose. Apple Mail shows yours.', 'sgs-blocks' )
			)
		);
		self::row(
			'headingAlign',
			\__( 'Logo and heading', 'sgs-blocks' ),
			static fn() => self::render_select(
				'headingAlign',
				(string) $saved['headingAlign'],
				array(
					'left'   => \__( 'Left', 'sgs-blocks' ),
					'center' => \__( 'Centred', 'sgs-blocks' ),
				)
			)
		);
		self::row(
			'radius',
			\__( 'Rounded corners', 'sgs-blocks' ),
			static fn() => self::render_number( 'radius', (string) $saved['radius'], 0, 40, (string) (int) $own['radius'] )
		);
		echo '</table><h2>' . \esc_html__( 'Footer', 'sgs-blocks' ) . '</h2><table class="form-table" role="presentation">';
		self::row( 'showContact', \__( 'Contact details', 'sgs-blocks' ), static fn() => self::render_tick( 'showContact', (string) $saved['showContact'], \__( 'Show the address, phone and email from Site Info', 'sgs-blocks' ) ) );
		self::row( 'showSocial', \__( 'Social links', 'sgs-blocks' ), static fn() => self::render_tick( 'showSocial', (string) $saved['showSocial'], \__( 'Show the social profiles from Site Info', 'sgs-blocks' ) ) );
		self::row(
			'footerText',
			\__( 'Extra line', 'sgs-blocks' ),
			static function () use ( $saved ): void {
				echo '<textarea rows="3" class="large-text" id="sgs-email-footerText" name="' . \esc_attr( self::name( 'footerText' ) ) . '" aria-describedby="sgs-email-footerText-help">' . \esc_textarea( (string) $saved['footerText'] ) . '</textarea>';
				echo '<p class="description" id="sgs-email-footerText-help">' . \esc_html__( 'For example your company number or opening hours.', 'sgs-blocks' ) . '</p>';
			}
		);
		echo '</table>';
	}

	/**
	 * The preview and its switches.
	 *
	 * @param array $forms forms() result.
	 */
	private static function render_preview( array $forms ): void {
		echo '<section class="sgs-emails-preview" aria-labelledby="sgs-emails-preview-title"><h2 id="sgs-emails-preview-title">' . \esc_html__( 'Preview', 'sgs-blocks' ) . '</h2>';
		echo '<div class="sgs-emails-switches">';
		echo '<p><label for="sgs-email-form">' . \esc_html__( 'Form', 'sgs-blocks' ) . '</label><select id="sgs-email-form" data-sgs-email-view="form">';
		foreach ( $forms as $slug => $form ) {
			echo '<option value="' . \esc_attr( (string) $slug ) . '">' . \esc_html( $form['name'] ) . '</option>';
		}
		if ( ! $forms ) {
			echo '<option value="">' . \esc_html__( 'An example form', 'sgs-blocks' ) . '</option>';
		}
		echo '</select></p>';
		self::render_choice(
			'email',
			\__( 'Email', 'sgs-blocks' ),
			array(
				'confirmation' => \__( 'To the sender', 'sgs-blocks' ),
				'owner'        => \__( 'To you', 'sgs-blocks' ),
			)
		);
		self::render_choice(
			'width',
			\__( 'Screen', 'sgs-blocks' ),
			array(
				'desktop' => \__( 'Computer', 'sgs-blocks' ),
				'phone'   => \__( 'Phone', 'sgs-blocks' ),
			)
		);
		self::render_choice(
			'scheme',
			\__( 'Mode', 'sgs-blocks' ),
			array(
				'light' => \__( 'Light', 'sgs-blocks' ),
				'dark'  => \__( 'Dark', 'sgs-blocks' ),
			)
		);
		echo '</div>';
		echo '<p class="sgs-emails-subject"><span>' . \esc_html__( 'Subject:', 'sgs-blocks' ) . '</span> <strong data-sgs-email-subject></strong></p>';
		echo '<p class="sgs-emails-note" data-sgs-email-note role="status" hidden></p>';
		// No script can run in the preview. Same origin lets it load the site's own fonts.
		echo '<div class="sgs-emails-frame"><iframe title="' . \esc_attr__( 'Email preview', 'sgs-blocks' ) . '" sandbox="allow-same-origin" data-sgs-email-frame></iframe></div>';
		echo '<p class="sgs-emails-test"><button type="button" class="button" data-sgs-email-test>' . \esc_html(
			/* translators: %s: email address. */
			\sprintf( \__( 'Send this to %s', 'sgs-blocks' ), \wp_get_current_user()->user_email )
		) . '</button> <span role="status" data-sgs-email-result></span></p></section>';
	}

	/**
	 * Who each form emails, and where its wording is written.
	 *
	 * @param array $forms forms() result.
	 */
	private static function render_forms( array $forms ): void {
		echo '<h2>' . \esc_html__( 'What each form sends', 'sgs-blocks' ) . '</h2>';
		if ( ! $forms ) {
			echo '<p>' . \esc_html__( 'This site has no published forms yet.', 'sgs-blocks' ) . '</p>';
			return;
		}
		echo '<p>' . \esc_html__( 'Each form has its own wording: open the form, then the Email section on the right.', 'sgs-blocks' ) . '</p>';
		echo '<table class="widefat striped sgs-emails-forms"><thead><tr><th scope="col">' . \esc_html__( 'Form', 'sgs-blocks' ) . '</th><th scope="col">' . \esc_html__( 'Submissions go to', 'sgs-blocks' ) . '</th><th scope="col">' . \esc_html__( 'Confirmation to the sender', 'sgs-blocks' ) . '</th><th scope="col"><span class="screen-reader-text">' . \esc_html__( 'Edit', 'sgs-blocks' ) . '</span></th></tr></thead><tbody>';
		foreach ( $forms as $form ) {
			$to      = Sgs_Mailer::owner_recipient( $form['settings']['notifyEmail'] );
			$subject = \trim( $form['settings']['confirmationSubject'] );
			echo '<tr><th scope="row">' . \esc_html( $form['name'] ) . '</th>';
			echo '<td data-label="' . \esc_attr__( 'Submissions go to', 'sgs-blocks' ) . '">' . \esc_html( '' !== $to ? $to : \__( 'Nobody: add an email', 'sgs-blocks' ) ) . '</td>';
			echo '<td data-label="' . \esc_attr__( 'Confirmation to the sender', 'sgs-blocks' ) . '">';
			if ( ! $form['settings']['confirmationEmail'] ) {
				echo \esc_html__( 'Off', 'sgs-blocks' );
			} else {
				echo \esc_html__( 'On', 'sgs-blocks' ) . ( '' !== $subject ? ': ' . \esc_html( $subject ) : '' );
			}
			echo '</td><td><a href="' . \esc_url( (string) \get_edit_post_link( $form['id'], 'raw' ) ) . '">' . \esc_html__( 'Edit wording', 'sgs-blocks' ) . '<span class="screen-reader-text"> ' . \esc_html( $form['name'] ) . '</span></a></td></tr>';
		}
		echo '</tbody></table>';
	}

	// -------------------------------------------------------------------------
	// Fields
	// -------------------------------------------------------------------------

	/**
	 * A field's name in the saved option.
	 *
	 * @param string $key Choice key.
	 * @return string
	 */
	private static function name( string $key ): string {
		return Sgs_Email_Design::OPTION . '[' . $key . ']';
	}

	/**
	 * One row: a label and its control.
	 *
	 * @param string   $key    Choice key.
	 * @param string   $label  Label.
	 * @param callable $render Prints the control, whose id is `sgs-email-<key>`.
	 */
	private static function row( string $key, string $label, callable $render ): void {
		echo '<tr><th scope="row"><label for="' . \esc_attr( 'sgs-email-' . $key ) . '">' . \esc_html( $label ) . '</label></th><td>';
		$render();
		echo '</td></tr>';
	}

	/**
	 * A colour row. Empty follows the site, whose own colour is shown beside it.
	 *
	 * @param string $key   Choice key.
	 * @param string $label Label.
	 * @param array  $saved Saved choices.
	 * @param string $own   The site's own colour `#rrggbb`.
	 */
	private static function colour_row( string $key, string $label, array $saved, string $own ): void {
		self::row(
			$key,
			$label,
			static function () use ( $key, $saved, $own ): void {
				echo '<input type="text" class="sgs-email-colour" id="' . \esc_attr( 'sgs-email-' . $key ) . '" name="' . \esc_attr( self::name( $key ) ) . '" value="' . \esc_attr( (string) $saved[ $key ] ) . '" maxlength="7" />';
				echo '<span class="sgs-email-own"><span class="sgs-email-swatch" style="' . \esc_attr( 'background:' . $own ) . '"></span>' . \esc_html(
					/* translators: %s: colour code. */
					\sprintf( \__( 'Empty uses the site’s own, %s', 'sgs-blocks' ), $own )
				) . '</span>';
			}
		);
	}

	/**
	 * A number of pixels.
	 *
	 * @param string $key         Choice key.
	 * @param string $value       Saved value.
	 * @param int    $min         Smallest.
	 * @param int    $max         Largest.
	 * @param string $placeholder What an empty box uses.
	 */
	private static function render_number( string $key, string $value, int $min, int $max, string $placeholder = '' ): void {
		echo '<input type="number" class="small-text" id="' . \esc_attr( 'sgs-email-' . $key ) . '" name="' . \esc_attr( self::name( $key ) ) . '" value="' . \esc_attr( $value ) . '" min="' . \esc_attr( (string) $min ) . '" max="' . \esc_attr( (string) $max ) . '" placeholder="' . \esc_attr( $placeholder ) . '" /> ' . \esc_html__( 'pixels', 'sgs-blocks' );
	}

	/**
	 * A menu.
	 *
	 * @param string                $key     Choice key.
	 * @param string                $value   Saved value.
	 * @param array<string, string> $options Value to label.
	 * @param string                $help    Line under it.
	 */
	private static function render_select( string $key, string $value, array $options, string $help = '' ): void {
		echo '<select id="' . \esc_attr( 'sgs-email-' . $key ) . '" name="' . \esc_attr( self::name( $key ) ) . '"' . ( '' !== $help ? ' aria-describedby="' . \esc_attr( 'sgs-email-' . $key . '-help' ) . '"' : '' ) . '>';
		foreach ( $options as $option => $label ) {
			echo '<option value="' . \esc_attr( $option ) . '"' . \selected( $value, $option, false ) . '>' . \esc_html( $label ) . '</option>';
		}
		echo '</select>';
		if ( '' !== $help ) {
			echo '<p class="description" id="' . \esc_attr( 'sgs-email-' . $key . '-help' ) . '">' . \esc_html( $help ) . '</p>';
		}
	}

	/**
	 * A yes or no tick box. The hidden "no" before it is what an empty box sends.
	 *
	 * @param string $key   Choice key.
	 * @param string $value 'yes' or 'no'.
	 * @param string $words Words beside the box.
	 */
	private static function render_tick( string $key, string $value, string $words ): void {
		echo '<input type="hidden" name="' . \esc_attr( self::name( $key ) ) . '" value="no" /><input type="checkbox" id="' . \esc_attr( 'sgs-email-' . $key ) . '" name="' . \esc_attr( self::name( $key ) ) . '" value="yes"' . \checked( 'yes', $value, false ) . ' /> ' . \esc_html( $words );
	}

	/**
	 * The logo picker.
	 *
	 * @param int $id Saved attachment ID, or 0.
	 */
	private static function render_logo( int $id ): void {
		$url = $id > 0 ? Sgs_Email_Design::logo_url( $id ) : '';
		echo '<input type="hidden" name="' . \esc_attr( self::name( 'logo' ) ) . '" value="' . \esc_attr( $id > 0 ? (string) $id : '' ) . '" data-sgs-email-logo />';
		echo '<img alt="" data-sgs-email-logo-image' . ( '' !== $url ? ' src="' . \esc_url( $url ) . '"' : ' hidden' ) . ' />';
		echo '<button type="button" class="button" id="sgs-email-logo" data-sgs-email-logo-choose>' . \esc_html__( 'Choose logo', 'sgs-blocks' ) . '</button> ';
		echo '<button type="button" class="button-link" data-sgs-email-logo-remove' . ( $id > 0 ? '' : ' hidden' ) . '>' . \esc_html__( 'Use the site’s own logo', 'sgs-blocks' ) . '</button>';
		echo '<p class="description">' . \esc_html__( 'Empty uses the logo from Site Info. PNG, JPG, GIF, WebP or AVIF; email apps cannot show an SVG.', 'sgs-blocks' ) . '</p>';
	}

	/**
	 * A set of round buttons that changes only the preview.
	 *
	 * @param string                $key     What it changes.
	 * @param string                $legend  Its name.
	 * @param array<string, string> $options Value to label; the first is chosen.
	 */
	private static function render_choice( string $key, string $legend, array $options ): void {
		echo '<fieldset><legend>' . \esc_html( $legend ) . '</legend>';
		foreach ( $options as $value => $label ) {
			echo '<label><input type="radio" name="' . \esc_attr( 'sgs-email-view-' . $key ) . '" value="' . \esc_attr( $value ) . '" data-sgs-email-view="' . \esc_attr( $key ) . '"' . \checked( \array_key_first( $options ), $value, false ) . ' /> ' . \esc_html( $label ) . '</label>';
		}
		echo '</fieldset>';
	}
}
