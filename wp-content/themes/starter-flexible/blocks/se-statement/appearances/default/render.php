<?php
/**
 * SE Statement — default appearance.
 *
 * @var object $data
 * @var bool   $is_preview
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( empty( $data->should_render ) ) {
	return;
}
?>
<section class="<?php echo esc_attr( $data->module_class ); ?>"<?php if ( $data->anchor ) : ?> id="<?php echo esc_attr( $data->anchor ); ?>"<?php endif; ?>>
	<div class="se-arc" data-se-arc aria-hidden="true">
		<?php for ( $copy = 0; $copy < 2; $copy++ ) : ?>
			<?php foreach ( $data->icons as $icon ) : ?>
				<span class="se-arc__chip"><?php echo starter_flexible_se_icon( $icon, 26 ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
			<?php endforeach; ?>
		<?php endfor; ?>
	</div>
	<div class="se-wrap">
		<p class="se-statement__text">
			<?php echo esc_html( $data->text ); ?>
			<?php if ( $data->words ) : ?>
				<span class="se-type" data-se-type="<?php echo esc_attr( wp_json_encode( $data->words ) ); ?>"><span class="se-type__word"><?php echo esc_html( $data->words[0] ); ?></span><span class="se-type__caret" aria-hidden="true"></span></span>
			<?php endif; ?>
		</p>
		<?php if ( count( $data->words ) > 1 ) : ?>
			<ul class="sr-only">
				<?php foreach ( $data->words as $word ) : ?>
					<li><?php echo esc_html( $word ); ?></li>
				<?php endforeach; ?>
			</ul>
		<?php endif; ?>
	</div>
</section>
