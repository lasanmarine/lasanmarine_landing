<?php
/**
 * Header of the Software Engineering section: the mark, "for Software
 * Engineering", the section's three pages and one call to action. Below the
 * nav's breakpoint the links fold into a disclosure (no script needed).
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$theme_uri = defined( 'STARTER_FLEXIBLE_THEME_URI' ) ? STARTER_FLEXIBLE_THEME_URI : get_template_directory_uri();
$se_home   = starter_flexible_content_page_url( 'se_home' );
$se_nav    = starter_flexible_se_nav();
$se_here   = untrailingslashit( (string) get_permalink( get_queried_object_id() ) );
$se_cta    = starter_flexible_content_page_url( 'contact_en' );
$se_cta    = '' !== $se_cta ? $se_cta : 'mailto:' . (string) starter_flexible_setting( 'email', 'hello@lasanmarine.com' );
?>
<!DOCTYPE html>
<html <?php language_attributes(); ?>>

<head>
	<meta charset="<?php bloginfo( 'charset' ); ?>">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<meta name="theme-color" content="#050b1a">
	<script>try{if(localStorage.getItem('lm-motion')==='reduce')document.documentElement.classList.add('reduce-motion')}catch(e){}</script>
	<?php wp_head(); ?>
</head>

<body <?php body_class(); ?> id="top">
	<?php wp_body_open(); ?>

	<a href="#main" class="sr-only skip-link">Skip to main content</a>

	<header class="se-hdr">
		<span class="se-hdr__progress" data-se-progress aria-hidden="true"></span>
		<div class="se-wrap se-hdr__bar">
			<a href="<?php echo esc_url( '' !== $se_home ? $se_home : home_url( '/' ) ); ?>" class="se-brand">
				<img src="<?php echo esc_url( $theme_uri . '/assets/images/logo-lasan.svg' ); ?>" alt="Lasan Marine" width="226" height="32" />
				<span class="se-brand__for">for Software Engineering</span>
			</a>

			<nav class="se-nav" aria-label="Software Engineering">
				<?php foreach ( $se_nav as $item ) : ?>
					<a href="<?php echo esc_url( $item['url'] ); ?>"<?php echo untrailingslashit( $item['url'] ) === $se_here ? ' aria-current="page"' : ''; ?>><?php echo esc_html( $item['label'] ); ?></a>
				<?php endforeach; ?>
			</nav>

			<a href="<?php echo esc_url( $se_cta ); ?>" class="se-btn se-btn--sm se-hdr__cta">
				Start a project
				<?php echo starter_flexible_icon( 'arrowUpRight', 16 ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			</a>

			<details class="se-menu">
				<summary aria-label="Menu"><span></span><span></span></summary>
				<div class="se-menu__panel">
					<?php foreach ( $se_nav as $item ) : ?>
						<a href="<?php echo esc_url( $item['url'] ); ?>"<?php echo untrailingslashit( $item['url'] ) === $se_here ? ' aria-current="page"' : ''; ?>><?php echo esc_html( $item['label'] ); ?></a>
					<?php endforeach; ?>
					<a href="<?php echo esc_url( $se_cta ); ?>" class="se-btn">Start a project</a>
				</div>
			</details>
		</div>
	</header>

	<main id="main" class="se-main">
