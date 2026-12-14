/* Công cụ web screen: drop zone, new / update switch, slug from the name,
   upload with a progress bar, confirmations. Plain JS, no dependencies. */
( function () {
	var L = window.lsaAdmin || {};
	var form = document.getElementById( 'lsa-upload' );
	if ( ! form ) {
		return;
	}
	var drop = form.querySelector( '.lsa-drop' );
	var input = document.getElementById( 'lsa-zip' );
	var fileName = form.querySelector( '[data-lsa-file]' );
	var title = document.getElementById( 'lsa-title' );
	var slug = document.getElementById( 'lsa-slug' );
	var target = document.getElementById( 'lsa-target' );
	var version = document.getElementById( 'lsa-version' );
	var progress = form.querySelector( '.lsa-progress' );
	var label = form.querySelector( '[data-lsa-progress]' );
	var submit = form.querySelector( 'button[type="submit"]' );

	var size = function ( b ) {
		return b > 1048576 ? ( b / 1048576 ).toFixed( 1 ) + ' MB' : Math.max( 1, Math.round( b / 1024 ) ) + ' KB';
	};
	var bad = function ( msg ) {
		window.alert( msg );
		input.value = '';
		showFile();
	};
	var showFile = function () {
		var f = input.files && input.files[ 0 ];
		drop.classList.toggle( 'has-file', !! f );
		drop.querySelector( '.lsa-drop__empty' ).hidden = !! f;
		drop.querySelector( '.lsa-drop__file' ).hidden = ! f;
		form.classList.toggle( 'is-ready', !! f );
		if ( ! f ) {
			return;
		}
		if ( ! /\.zip$/i.test( f.name ) ) {
			return bad( L.notZip );
		}
		if ( L.maxBytes && f.size > L.maxBytes ) {
			return bad( ( L.tooBig || '' ).replace( '%s', L.maxLabel ) );
		}
		fileName.textContent = f.name + ' · ' + size( f.size );
		if ( mode() === 'new' && title && ! title.value ) {
			title.focus();
		}
	};
	input.addEventListener( 'change', showFile );

	[ 'dragenter', 'dragover' ].forEach( function ( t ) {
		drop.addEventListener( t, function ( e ) {
			e.preventDefault();
			drop.classList.add( 'is-over' );
		} );
	} );
	[ 'dragleave', 'dragend', 'drop' ].forEach( function ( t ) {
		drop.addEventListener( t, function () {
			drop.classList.remove( 'is-over' );
		} );
	} );
	drop.addEventListener( 'drop', function ( e ) {
		e.preventDefault();
		if ( e.dataTransfer && e.dataTransfer.files.length ) {
			input.files = e.dataTransfer.files;
			showFile();
		}
	} );

	// New tool or a new version of one.
	var mode = function () {
		var r = form.querySelector( 'input[name="lsa_mode"]:checked' );
		return r ? r.value : 'new';
	};
	var syncMode = function () {
		var m = mode();
		form.querySelectorAll( '[data-lsa-when]' ).forEach( function ( el ) {
			el.hidden = el.getAttribute( 'data-lsa-when' ) !== m;
		} );
		if ( title ) {
			title.required = m === 'new';
		}
		var opt = target && target.options[ target.selectedIndex ];
		version.placeholder = m === 'update' && opt ? opt.getAttribute( 'data-next' ) || '' : '1.0.0';
	};
	form.querySelectorAll( 'input[name="lsa_mode"]' ).forEach( function ( r ) {
		r.addEventListener( 'change', syncMode );
	} );
	if ( target ) {
		target.addEventListener( 'change', syncMode );
	}
	syncMode();

	// The address follows the name until it is edited by hand.
	var touched = false;
	if ( slug && title ) {
		slug.addEventListener( 'input', function () {
			touched = slug.value !== '';
		} );
		title.addEventListener( 'input', function () {
			if ( touched ) {
				return;
			}
			slug.value = title.value
				.normalize( 'NFD' )
				.replace( /[̀-ͯ]/g, '' )
				.replace( /[đĐ]/g, 'd' )
				.toLowerCase()
				.replace( /[^a-z0-9]+/g, '-' )
				.replace( /^-|-$/g, '' );
		} );
	}

	// "Tải bản mới" on a card: switch the form to that tool and pick a file.
	document.querySelectorAll( '[data-lsa-update]' ).forEach( function ( b ) {
		b.addEventListener( 'click', function () {
			var r = form.querySelector( 'input[name="lsa_mode"][value="update"]' );
			r.checked = true;
			target.value = b.getAttribute( 'data-lsa-update' );
			syncMode();
			form.scrollIntoView( { behavior: 'smooth', block: 'start' } );
			input.click();
		} );
	} );

	// Upload with progress; the server answers with a redirect to this screen.
	form.addEventListener( 'submit', function ( e ) {
		if ( ! window.FormData || ! window.XMLHttpRequest || ! form.checkValidity() ) {
			return;
		}
		e.preventDefault();
		var xhr = new XMLHttpRequest();
		var set = function ( pct, text ) {
			progress.hidden = false;
			progress.style.setProperty( '--pct', pct + '%' );
			label.textContent = text;
		};
		form.classList.add( 'is-busy' );
		submit.disabled = true;
		set( 0, ( L.uploading || '' ).replace( '%s', '0' ) );
		xhr.upload.addEventListener( 'progress', function ( ev ) {
			if ( ! ev.lengthComputable ) {
				return;
			}
			var pct = Math.round( ( ev.loaded / ev.total ) * 100 );
			pct < 100 ? set( pct, ( L.uploading || '' ).replace( '%s', pct ) ) : set( 100, L.installing );
		} );
		var fail = function () {
			form.classList.remove( 'is-busy' );
			submit.disabled = false;
			progress.hidden = true;
			window.alert( L.failed );
		};
		xhr.addEventListener( 'load', function () {
			var res = null;
			try {
				res = JSON.parse( xhr.responseText );
			} catch ( err ) {}
			if ( res && res.url ) {
				window.location.href = res.url;
			} else {
				fail();
			}
		} );
		xhr.addEventListener( 'error', fail );
		// form.action is the hidden <input name="action">, so read the attribute.
		xhr.open( 'POST', form.getAttribute( 'action' ) );
		var data = new FormData( form );
		data.append( 'lsa_xhr', '1' );
		xhr.send( data );
	} );

	// Slug change and deletions ask first.
	document.querySelectorAll( '.lsa-rename' ).forEach( function ( f ) {
		f.addEventListener( 'submit', function ( e ) {
			var old = f.getAttribute( 'data-lsa-slug' );
			var now = f.elements.new_slug.value.trim();
			if ( now !== old && ! window.confirm( ( L.renameConfirm || '' ).replace( '%1$s', old ).replace( '%2$s', now ) ) ) {
				e.preventDefault();
			}
		} );
	} );
	document.querySelectorAll( '[data-lsa-confirm]' ).forEach( function ( f ) {
		f.addEventListener( 'submit', function ( e ) {
			if ( ! window.confirm( f.getAttribute( 'data-lsa-confirm' ) ) ) {
				e.preventDefault();
			}
		} );
	} );
} )();
