#!/usr/bin/env node
// Release rules for CI: every push to master that passes tests is released automatically.
//   node scripts/ci/release.mjs plan    → next version + whether to release (GITHUB_OUTPUT: version=, release=)
//   node scripts/ci/release.mjs notes   → plain-text release notes: commit subjects since the latest v* tag
// Version: highest vX.Y.Z tag + patch; `[release: minor]` / `[release: major]` in the head commit message bump those;
// `[no-release]` builds without releasing. No tag yet → mobile/pubspec.yaml's version. A pubspec version above the
// bump wins (a manual jump). Only a push to master releases. Env (plan): EVENT_NAME, REF, COMMIT_MESSAGE.
// Plain Node >= 22, no dependencies. Tests: node --test tests/ci/release.test.mjs
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const RELEASE_FLAG = /\[release:\s*([^\]]*)\]/i;
const NO_RELEASE = /\[no-release\]/i;

const parse = ( text ) => {
	const match = SEMVER.exec( text );
	return match ? match.slice( 1, 4 ).map( Number ) : null;
};
const compare = ( a, b ) => a[ 0 ] - b[ 0 ] || a[ 1 ] - b[ 1 ] || a[ 2 ] - b[ 2 ];

function bump( [ major, minor, patch ], message ) {
	const flag = RELEASE_FLAG.exec( message );
	const level = flag ? flag[ 1 ].trim().toLowerCase() : 'patch';
	if ( level === 'major' ) return [ major + 1, 0, 0 ];
	if ( level === 'minor' ) return [ major, minor + 1, 0 ];
	if ( level === 'patch' ) return [ major, minor, patch + 1 ];
	throw new Error( `Unknown [release: ${ flag[ 1 ].trim() }] flag. Valid: patch, minor, major` );
}

/** { version, release, reason } for one run. `tags` = git tag names, `pubspec` = its "version:" value. */
export function nextVersion( { tags, message, pubspec, releasing } ) {
	const latest = tags.filter( ( tag ) => tag.startsWith( 'v' ) ).map( ( tag ) => parse( tag.slice( 1 ) ) )
		.filter( Boolean ).sort( compare ).at( -1 );
	const fromPubspec = parse( String( pubspec ).split( '+' )[ 0 ].trim() );
	let version;
	let reason;
	if ( latest === undefined ) {
		if ( fromPubspec === null ) throw new Error( `mobile/pubspec.yaml version "${ pubspec }" is not X.Y.Z(+N)` );
		[ version, reason ] = [ fromPubspec, 'first release: mobile/pubspec.yaml version' ];
	} else {
		[ version, reason ] = [ bump( latest, message ), `bump from v${ latest.join( '.' ) }` ];
		if ( fromPubspec !== null && compare( fromPubspec, version ) > 0 ) {
			[ version, reason ] = [ fromPubspec, 'mobile/pubspec.yaml version is higher than the bump' ];
		}
	}
	const skipped = NO_RELEASE.test( message );
	return { version: version.join( '.' ), release: releasing && ! skipped, reason: skipped ? `${ reason }; [no-release]` : reason };
}

/** Commit subjects → "- subject" lines, safe as plain text anywhere: no trailers, control characters or < >. */
export function releaseNotes( subjects ) {
	const lines = subjects
		.map( ( subject ) => subject.replace( /[\u0000-\u001f\u007f<>]/g, '' ).replace( /\s+/g, ' ' ).trim() )
		.filter( ( subject ) => subject && ! /^co-authored-by:/i.test( subject ) )
		.map( ( subject ) => `- ${ subject }` );
	return lines.length ? lines.join( '\n' ) : '- Rebuild (no new commits).';
}

const git = ( args ) => execFileSync( 'git', args, { encoding: 'utf8' } ).split( '\n' ).filter( Boolean );

function latestTag() {
	const tags = git( [ 'tag', '--list', 'v*' ] ).filter( ( tag ) => parse( tag.slice( 1 ) ) );
	return tags.sort( ( a, b ) => compare( parse( a.slice( 1 ) ), parse( b.slice( 1 ) ) ) ).at( -1 );
}

function main( mode, env ) {
	const root = join( dirname( fileURLToPath( import.meta.url ) ), '../..' );
	if ( mode === 'notes' ) {
		const previous = latestTag();
		process.stdout.write( `${ releaseNotes( git( [ 'log', '--no-merges', '--format=%s', previous ? `${ previous }..HEAD` : 'HEAD' ] ) ) }\n` );
		return;
	}
	if ( mode !== 'plan' ) throw new Error( 'Usage: release.mjs plan|notes' );
	const pubspec = /^version:\s*(\S+)/m.exec( readFileSync( join( root, 'mobile/pubspec.yaml' ), 'utf8' ) )?.[ 1 ] ?? '';
	const { version, release, reason } = nextVersion( {
		tags: git( [ 'tag', '--list', 'v*' ] ), message: env.COMMIT_MESSAGE ?? '', pubspec,
		releasing: env.EVENT_NAME === 'push' && env.REF === 'refs/heads/master',
	} );
	console.log( `version=${ version } release=${ release } (${ reason })` );
	if ( env.GITHUB_OUTPUT ) appendFileSync( env.GITHUB_OUTPUT, `version=${ version }\nrelease=${ release }\n` );
	if ( env.GITHUB_STEP_SUMMARY ) {
		appendFileSync( env.GITHUB_STEP_SUMMARY, `## Version \`${ version }\` (${ release ? 'will be released' : 'build only' })\nWhy: ${ reason }.\n` );
	}
}

if ( process.argv[ 1 ] === fileURLToPath( import.meta.url ) ) {
	try {
		main( process.argv[ 2 ], process.env );
	} catch ( error ) {
		console.error( `::error title=Release::${ error.message }` );
		process.exitCode = 1;
	}
}
