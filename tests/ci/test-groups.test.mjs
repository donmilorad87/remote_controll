// Tests for the pure parts of scripts/test-groups.mjs. Run: node --test tests/ci/test-groups.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { globToRegExp, expandGroups, selectFiles, uncoveredFiles, deadPatterns, splitByRoot } from '../../scripts/test-groups.mjs';

const manifest = {
    groups: {
        auth: { description: 'Login', php: [ 'tests/Web/LoginTest.php', 'tests/Web/Register*Test.php' ], e2e: [ 'e2e/auth.spec.js' ] },
        admin: { description: 'Admin', php: [ 'tests/Web/Admin*Test.php', 'tests/Web/LoginTest.php' ] },
    },
};
const phpFiles = [ 'tests/Web/LoginTest.php', 'tests/Web/RegisterTest.php', 'tests/Web/AdminUsersTest.php', 'tests/Web/OrphanTest.php' ];

test( 'glob: * stays inside one path segment, ** crosses them, dots are literal', () => {
    assert.ok( globToRegExp( 'tests/Web/Admin*Test.php' ).test( 'tests/Web/AdminUsersTest.php' ) );
    assert.ok( ! globToRegExp( 'tests/*Test.php' ).test( 'tests/Web/LoginTest.php' ) );
    assert.ok( globToRegExp( 'tests/**/*Test.php' ).test( 'tests/Web/Deep/LoginTest.php' ) );
    assert.ok( globToRegExp( 'tests/**/*Test.php' ).test( 'tests/LoginTest.php' ) );
    assert.ok( ! globToRegExp( 'a.js' ).test( 'abjs' ) );
} );

test( 'expandGroups: all, comma list with spaces, duplicates removed', () => {
    assert.deepEqual( expandGroups( manifest, 'all' ), [ 'auth', 'admin' ] );
    assert.deepEqual( expandGroups( manifest, ' admin , auth,admin' ), [ 'admin', 'auth' ] );
    assert.deepEqual( expandGroups( manifest, '' ), [ 'auth', 'admin' ] );
} );

test( 'expandGroups: an unknown group throws and names the valid ones', () => {
    assert.throws( () => expandGroups( manifest, 'auth,nope' ), /Unknown test group "nope".*auth, admin/ );
} );

test( 'selectFiles: union of the groups, sorted, each file once, only that kind', () => {
    assert.deepEqual( selectFiles( manifest, [ 'auth', 'admin' ], 'php', phpFiles ), [
        'tests/Web/AdminUsersTest.php', 'tests/Web/LoginTest.php', 'tests/Web/RegisterTest.php',
    ] );
    assert.deepEqual( selectFiles( manifest, [ 'admin' ], 'e2e', [ 'e2e/auth.spec.js' ] ), [] );
} );

test( 'check: files in no group and patterns matching nothing', () => {
    assert.deepEqual( uncoveredFiles( manifest, 'php', phpFiles ), [ 'tests/Web/OrphanTest.php' ] );
    assert.deepEqual( deadPatterns( manifest, 'e2e', [] ), [ 'auth: e2e/auth.spec.js' ] );
    assert.deepEqual( deadPatterns( manifest, 'php', phpFiles ), [] );
} );

test( 'splitByRoot: each file goes to its longest matching root, paths relative to it', () => {
    const roots = [ 'theme', 'plugins/a', 'plugins/ab' ];
    assert.deepEqual( splitByRoot( [ 'theme/tests/XTest.php', 'plugins/ab/tests/YTest.php', 'plugins/a/tests/ZTest.php' ], roots ), {
        theme: [ 'tests/XTest.php' ],
        'plugins/ab': [ 'tests/YTest.php' ],
        'plugins/a': [ 'tests/ZTest.php' ],
    } );
    assert.throws( () => splitByRoot( [ 'other/QTest.php' ], roots ), /No test root for other\/QTest.php/ );
} );
