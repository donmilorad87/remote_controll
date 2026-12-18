// Tests for scripts/ci/release.mjs. Run: node --test tests/ci/release.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextVersion, releaseNotes } from '../../scripts/ci/release.mjs';

const plan = ( over ) => nextVersion( { tags: [], message: 'Fix', pubspec: '1.0.0+1', releasing: true, ...over } );

test( 'first release = the pubspec version (build number dropped)', () => {
	assert.deepEqual( plan( {} ), { version: '1.0.0', release: true, reason: 'first release: mobile/pubspec.yaml version' } );
} );

test( 'default bump is patch, from the highest semver tag (not the newest string)', () => {
	assert.equal( plan( { tags: [ 'v1.0.9', 'v1.0.10', 'v0.9.0', 'junk', 'v2.0.0-rc1' ] } ).version, '1.0.11' );
} );

test( '[release: minor] and [release: major] flags', () => {
	assert.equal( plan( { tags: [ 'v1.4.2' ], message: 'New screen\n\n[release: minor]' } ).version, '1.5.0' );
	assert.equal( plan( { tags: [ 'v1.4.2' ], message: 'Protocol v2 [Release: Major]' } ).version, '2.0.0' );
} );

test( 'unknown release flag fails loudly', () => {
	assert.throws( () => plan( { tags: [ 'v1.0.0' ], message: '[release: huge]' } ), /Unknown \[release: huge\]/ );
} );

test( '[no-release] builds without releasing', () => {
	const result = plan( { tags: [ 'v1.0.0' ], message: 'Docs [no-release]' } );
	assert.equal( result.release, false );
	assert.equal( result.version, '1.0.1' );
} );

test( 'not a push to master (PR, manual run) → no release', () => {
	assert.equal( plan( { tags: [ 'v1.0.0' ], releasing: false } ).release, false );
} );

test( 'a pubspec version above the bump wins (manual jump)', () => {
	assert.equal( plan( { tags: [ 'v1.2.3' ], pubspec: '3.0.0+7' } ).version, '3.0.0' );
	assert.equal( plan( { tags: [ 'v1.2.3' ], pubspec: '1.0.0+1' } ).version, '1.2.4' );
} );

test( 'malformed pubspec version without tags fails', () => {
	assert.throws( () => plan( { pubspec: 'abc' } ), /pubspec/ );
} );

test( 'release notes: plain-text bullets, trailers and markup dropped', () => {
	const notes = releaseNotes( [
		'Add volume keys',
		'Co-Authored-By: Someone <x@example.com>',
		'',
		'Fix <script>alert(1)</script> & [link](javascript:x)',
		'Tidy\u0007 bell',
	] );
	assert.equal( notes, [
		'- Add volume keys',
		'- Fix scriptalert(1)/script & [link](javascript:x)',
		'- Tidy bell',
	].join( '\n' ) );
} );

test( 'release notes: nothing to list', () => {
	assert.equal( releaseNotes( [] ), '- Rebuild (no new commits).' );
} );
