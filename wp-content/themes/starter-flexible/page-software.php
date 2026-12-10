<?php
/**
 * Template Name: Software Engineering
 *
 * Lasan Marine for Software Engineering: the dark English section with its
 * own header (logo, "for Software Engineering", three links) and footer. The
 * page is built from se-* blocks (inc/software.php).
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header( 'software' );

echo '<div class="se-stream">';
while ( have_posts() ) {
	the_post();
	the_content();
}
echo '</div>';

get_footer( 'software' );
