<?php
/**
 * SE Steps — the way a project runs, numbered along a rail.
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Starter_Flexible_Block_Se_Steps extends Starter_Flexible_Abstract_Block {
	protected function defaults(): array {
		return array( 'label' => '', 'heading' => '', 'intro' => '', 'items' => array(), 'custom_class' => '' );
	}

	protected function base_class(): string {
		return 'se-sec se-steps';
	}

	protected function prepare( array $data ): array {
		$items = array();
		foreach ( (array) $data['items'] as $item ) {
			$title = trim( (string) ( $item['title'] ?? '' ) );
			if ( '' !== $title ) {
				$items[] = array( 'title' => $title, 'desc' => trim( (string) ( $item['desc'] ?? '' ) ) );
			}
		}
		$data['items']         = $items;
		$data['should_render'] = ! empty( $items );
		return $data;
	}
}

function starter_flexible_block_data_se_steps( array $block ) {
	return ( new Starter_Flexible_Block_Se_Steps( $block ) )->data();
}
