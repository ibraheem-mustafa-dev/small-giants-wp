<?php
/**
 * The offline runner inside the warm PHP render process (render.py::warm_render), which takes no `-d` settings: loads the
 * included-files hook the command line loads with auto_prepend_file, then the runner named by SGS_SETTING_RECORD_HARNESS.
 *
 * @package SGS\Blocks\QA
 */

require __DIR__ . '/included-files.php';
require getenv( 'SGS_SETTING_RECORD_HARNESS' );
