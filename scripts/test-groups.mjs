#!/usr/bin/env node
// Test groups: run the tests of one feature, several, or all — locally and in CI. Groups live in tests/groups.json.
//
//   node scripts/test-groups.mjs --list                 groups with descriptions and file counts
//   node scripts/test-groups.mjs --check                exit 1 if a test file is in no group or a pattern matches nothing
//   node scripts/test-groups.mjs protocol,session       run those groups (every kind)
//   node scripts/test-groups.mjs all                    run everything
//   node scripts/test-groups.mjs protocol --kind=c      only one kind
//   node scripts/test-groups.mjs mobile --print=dart    print that kind's files, one per line (CI); nothing = none
//
// Plain Node >= 22, no dependencies. Tests: node --test tests/ci/test-groups.test.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve( dirname( fileURLToPath( import.meta.url ) ), '..' );

// Per kind: which files are tests, which marker files make a project root (the runner's working directory), and the
// repo's existing command for that root, given the selected files relative to it.
const KINDS = {
    // C unit tests for desktop/shared (tests/c/Makefile builds each test_*.c with -Werror + ASan/UBSan).
    c: {
        tests: [ 'tests/c/test_*.c' ],
        rootMarkers: [ 'tests/c/Makefile' ],
        command: ( root, files ) => [ 'make', [ `TESTS=${ files.map( ( file ) => file.replace( /\.c$/, '' ) ).join( ' ' ) }` ] ],
    },
    // Flutter app (mobile/). `flutter analyze` runs separately in CI, on every run.
    dart: {
        tests: [ 'mobile/test/**/*_test.dart' ],
        rootMarkers: [ 'mobile/pubspec.yaml' ],
        command: ( root, files ) => [ 'flutter', [ 'test', ...files ] ],
    },
    // CI scripts (node:test, no dependencies).
    ci: {
        tests: [ 'tests/ci/*.test.mjs' ],
        rootMarkers: [ 'tests/ci/pick-groups.test.mjs' ], // runs from tests/ci
        command: ( root, files ) => [ 'node', [ '--test', ...files ] ],
    },
};

// `*` = any characters inside one path segment, `**/` = any number of directories. Everything else is literal.
export function globToRegExp( pattern ) {
    const parts = pattern.split( /(\*\*\/|\*)/ ).map( ( part ) => {
        if ( part === '**/' ) return '(?:.*/)?';
        if ( part === '*' ) return '[^/]*';
        return part.replace( /[.+?^${}()|[\]\\]/g, '\\$&' );
    } );
    return new RegExp( `^${ parts.join( '' ) }$` );
}

const matchesAny = ( patterns, file ) => patterns.some( ( pattern ) => globToRegExp( pattern ).test( file ) );

// "all" (or nothing) = every group; otherwise a comma-separated list. Unknown names throw, listing the valid ones.
export function expandGroups( manifest, spec ) {
    const valid = Object.keys( manifest.groups );
    const wanted = String( spec ?? '' ).split( ',' ).map( ( name ) => name.trim() ).filter( Boolean );
    if ( wanted.length === 0 || wanted.includes( 'all' ) ) return valid;
    for ( const name of wanted ) {
        if ( ! valid.includes( name ) ) throw new Error( `Unknown test group "${ name }". Valid: all, ${ valid.join( ', ' ) }` );
    }
    return [ ...new Set( wanted ) ];
}

// The files of one kind that the given groups select, sorted, each once.
export function selectFiles( manifest, groupNames, kind, files ) {
    const patterns = groupNames.flatMap( ( name ) => manifest.groups[ name ][ kind ] ?? [] );
    return files.filter( ( file ) => matchesAny( patterns, file ) ).sort();
}

export function uncoveredFiles( manifest, kind, files ) {
    const patterns = Object.values( manifest.groups ).flatMap( ( group ) => group[ kind ] ?? [] );
    return files.filter( ( file ) => ! matchesAny( patterns, file ) );
}

export function deadPatterns( manifest, kind, files ) {
    return Object.entries( manifest.groups ).flatMap( ( [ name, group ] ) =>
        ( group[ kind ] ?? [] ).filter( ( pattern ) => ! files.some( ( file ) => globToRegExp( pattern ).test( file ) ) )
            .map( ( pattern ) => `${ name }: ${ pattern }` ) );
}

// { root: [file relative to root] } — each file goes to the longest root containing it ("." contains everything).
export function splitByRoot( files, roots ) {
    const byLength = [ ...roots ].sort( ( a, b ) => b.length - a.length );
    const result = {};
    for ( const file of files ) {
        const root = byLength.find( ( dir ) => dir === '.' || file.startsWith( `${ dir }/` ) );
        if ( root === undefined ) throw new Error( `No test root for ${ file }` );
        ( result[ root ] ??= [] ).push( root === '.' ? file : file.slice( root.length + 1 ) );
    }
    return result;
}

// Tracked + untracked (not ignored) files, so a new test counts before it is committed.
function repoFiles() {
    const out = execFileSync( 'git', [ 'ls-files', '--cached', '--others', '--exclude-standard' ], { cwd: REPO, encoding: 'utf8' } );
    return out.split( '\n' ).filter( Boolean );
}

function kindFiles( files, kind ) {
    return files.filter( ( file ) => matchesAny( KINDS[ kind ].tests, file ) );
}

function check( manifest, files ) {
    const problems = Object.keys( KINDS ).flatMap( ( kind ) => {
        const tests = kindFiles( files, kind );
        return [
            ...uncoveredFiles( manifest, kind, tests ).map( ( file ) => `in no group: ${ file }` ),
            ...deadPatterns( manifest, kind, tests ).map( ( entry ) => `${ kind } pattern matches nothing: ${ entry }` ),
        ];
    } );
    problems.forEach( ( problem ) => console.error( `✗ ${ problem }` ) );
    if ( problems.length === 0 ) console.log( '✓ every test file is in a group, every pattern matches' );
    return problems.length === 0 ? 0 : 1;
}

function list( manifest, files ) {
    for ( const [ name, group ] of Object.entries( manifest.groups ) ) {
        const counts = Object.keys( KINDS ).map( ( kind ) => `${ kind } ${ selectFiles( manifest, [ name ], kind, kindFiles( files, kind ) ).length }` );
        console.log( `${ name.padEnd( 14 ) } ${ counts.join( ', ' ).padEnd( 24 ) } ${ group.description ?? '' }` );
    }
    return 0;
}

// Runs every kind's command per root; exit code = the first failing command's code.
function run( manifest, files, groupNames, kinds ) {
    let firstFailure = 0;
    for ( const kind of kinds ) {
        const roots = files.filter( ( file ) => matchesAny( KINDS[ kind ].rootMarkers, file ) ).map( ( file ) => dirname( file ) );
        const selected = splitByRoot( selectFiles( manifest, groupNames, kind, kindFiles( files, kind ) ), roots );
        for ( const [ root, rootFiles ] of Object.entries( selected ) ) {
            const [ command, args ] = KINDS[ kind ].command( root, rootFiles );
            console.log( `\n▶ ${ kind } (${ root }): ${ rootFiles.length } file(s)` );
            const result = spawnSync( command, args, { cwd: resolve( REPO, root ), stdio: 'inherit' } );
            const code = result.status ?? 1;
            if ( result.error ) console.error( `✗ ${ command }: ${ result.error.message }` );
            if ( code !== 0 && firstFailure === 0 ) firstFailure = code;
        }
    }
    return firstFailure;
}

function main( argv ) {
    const options = Object.fromEntries( argv.filter( ( arg ) => arg.startsWith( '--' ) ).map( ( arg ) => {
        const [ key, value = true ] = arg.slice( 2 ).split( '=' );
        return [ key, value ];
    } ) );
    const spec = argv.find( ( arg ) => ! arg.startsWith( '--' ) );
    const manifest = JSON.parse( readFileSync( resolve( REPO, 'tests/groups.json' ), 'utf8' ) );
    const files = repoFiles();
    if ( options.list ) return list( manifest, files );
    if ( options.check ) return check( manifest, files );

    const kind = options.print ?? options.kind;
    if ( kind !== undefined && ! KINDS[ kind ] ) throw new Error( `Unknown kind "${ kind }". Valid: ${ Object.keys( KINDS ).join( ', ' ) }` );
    if ( spec === undefined ) throw new Error( 'Name the groups to run: all, or a comma-separated list (see --list)' );
    const groupNames = expandGroups( manifest, spec );
    if ( options.print ) {
        selectFiles( manifest, groupNames, kind, kindFiles( files, kind ) ).forEach( ( file ) => console.log( file ) );
        return 0;
    }
    return run( manifest, files, groupNames, kind ? [ kind ] : Object.keys( KINDS ) );
}

if ( process.argv[ 1 ] === fileURLToPath( import.meta.url ) ) {
    try {
        process.exitCode = main( process.argv.slice( 2 ) );
    } catch ( error ) {
        console.error( `✗ ${ error.message }` );
        process.exitCode = 2;
    }
}
