<?php
/**
 * The login screen (wp-login.php) in the site's own look: the Lasan Marine
 * logo linking home, the page-hero wash behind a rounded white card, the
 * site's fonts and navy buttons. Only CSS and two filters: the form, its
 * fields and its security (inc/security.php) are WordPress's own.
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_filter( 'login_headerurl', static fn() => home_url( '/' ) );
add_filter( 'login_headertext', static fn() => starter_flexible_company_name() );

add_action(
	'login_enqueue_scripts',
	static function () {
		$theme_uri = get_template_directory_uri();
		$dist      = $theme_uri . '/fe/dist/';
		$logo_id   = (int) starter_flexible_setting( 'header_logo', 0 );
		$logo      = $logo_id ? (string) wp_get_attachment_image_url( $logo_id, 'full' ) : $theme_uri . '/assets/images/logo-lasan.svg';

		$fonts = '';
		foreach ( array( 'vietnamese', 'latin-ext', 'latin' ) as $subset ) {
			$fonts .= "@font-face{font-family:'Manrope Variable';font-style:normal;font-weight:200 800;font-display:swap;src:url('{$dist}manrope-{$subset}-wght-normal.woff2') format('woff2')}";
			foreach ( array( 400, 500, 600 ) as $w ) {
				$fonts .= "@font-face{font-family:'Be Vietnam Pro';font-style:normal;font-weight:{$w};font-display:swap;src:url('{$dist}be-vietnam-pro-{$subset}-{$w}-normal.woff2') format('woff2')}";
			}
		}

		$css = $fonts . <<<CSS
:root {
	--lm-navy: #0b1b4c;
	--lm-marine: #0a72c8;
	--lm-aqua: #14c8c8;
	--lm-steel: #536173;
	--lm-line: #e3e9f0;
	--lm-surface: #f4f7fb;
}
body.login {
	min-height: 100vh;
	background:
		radial-gradient(60% 70% at 8% 0%, rgba(20, 200, 200, 0.22), transparent 65%),
		radial-gradient(55% 70% at 100% 100%, rgba(10, 114, 200, 0.18), transparent 65%),
		linear-gradient(180deg, #eef6fb 0%, var(--lm-surface) 100%);
	color: var(--lm-navy);
	font-family: 'Be Vietnam Pro', system-ui, sans-serif;
}
#login {
	width: min(400px, calc(100vw - 32px));
	padding: 8vh 0 32px;
}
.login h1 a {
	width: 100%;
	max-width: 260px;
	height: 48px;
	margin: 0 auto 28px;
	background: url('{$logo}') center / contain no-repeat;
}
.login form {
	margin-top: 0;
	padding: 32px 28px 28px;
	border: 1px solid var(--lm-line);
	border-radius: 20px;
	background: #fff;
	box-shadow: 0 30px 60px -36px rgba(11, 27, 76, 0.35);
}
.login label {
	color: var(--lm-navy);
	font-family: 'Manrope Variable', 'Be Vietnam Pro', sans-serif;
	font-size: 14.5px;
	font-weight: 600;
}
.login form .input,
.login input[type="text"],
.login input[type="password"],
.login input[type="email"] {
	min-height: 48px;
	padding: 6px 14px;
	border: 1px solid var(--lm-line);
	border-radius: 12px;
	background: var(--lm-surface);
	color: var(--lm-navy);
	font-size: 16px;
	box-shadow: none;
	transition: border-color 160ms ease, box-shadow 160ms ease, background 160ms ease;
}
.login form .input:focus,
.login input[type="text"]:focus,
.login input[type="password"]:focus {
	border-color: var(--lm-marine);
	background: #fff;
	box-shadow: 0 0 0 3px rgba(10, 114, 200, 0.18);
	outline: none;
}
.login .button.wp-hide-pw { height: 48px; color: var(--lm-marine); }
.login .button.wp-hide-pw:focus { border-color: transparent; box-shadow: 0 0 0 2px var(--lm-marine); }
.login .forgetmenot { margin-top: 10px; }
.login .forgetmenot label { font-family: inherit; font-weight: 400; font-size: 14px; color: var(--lm-steel); }
.login input[type="checkbox"]:checked::before { content: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M14.83 4.89l1.34.94-5.81 8.38H9.02L5.78 9.67l1.34-1.25 2.57 2.4z' fill='%230b1b4c'/%3E%3C/svg%3E"); }
.wp-core-ui .button-primary,
.login .button-primary {
	min-height: 46px;
	padding: 0 22px;
	border: 0;
	border-radius: 999px;
	background: linear-gradient(135deg, var(--lm-navy) 0%, #13307e 100%);
	font-family: 'Manrope Variable', 'Be Vietnam Pro', sans-serif;
	font-size: 15px;
	font-weight: 700;
	text-shadow: none;
	box-shadow: 0 12px 24px -14px rgba(11, 27, 76, 0.7);
	transition: transform 160ms ease, box-shadow 160ms ease;
}
.wp-core-ui .button-primary:hover,
.wp-core-ui .button-primary:focus {
	background: linear-gradient(135deg, #13307e 0%, var(--lm-marine) 100%);
	box-shadow: 0 0 0 3px rgba(20, 200, 200, 0.35), 0 12px 24px -14px rgba(11, 27, 76, 0.7);
}
.login .submit { margin-top: 6px; }
.login #nav,
.login #backtoblog {
	padding: 0 6px;
	font-size: 14px;
	text-align: center;
}
.login #nav a,
.login #backtoblog a {
	color: var(--lm-steel);
	text-decoration: none;
}
.login #nav a:hover,
.login #backtoblog a:hover { color: var(--lm-marine); }
.login .message,
.login .notice,
.login .success {
	border-left-color: var(--lm-marine);
	border-radius: 12px;
	box-shadow: 0 12px 30px -24px rgba(11, 27, 76, 0.4);
}
.login #login_error { border-left-color: #d63638; }
.login .language-switcher { margin-top: 18px; text-align: center; }
.login .language-switcher label { font-weight: 500; color: var(--lm-steel); }
.login .language-switcher select { border-radius: 10px; border-color: var(--lm-line); }
.login .language-switcher .button { border-radius: 999px; border-color: var(--lm-line); color: var(--lm-navy); }
.login .privacy-policy-page-link { margin-top: 20px; }
@media (prefers-reduced-motion: reduce) {
	.login * { transition: none !important; }
}
CSS;

		wp_add_inline_style( 'login', $css );
	}
);
