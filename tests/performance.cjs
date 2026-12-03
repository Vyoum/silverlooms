const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const root = require('node:path').resolve(__dirname, '..') + '/';
const counts = { cartReads: 0, userSyncActions: 0, wishlistReads: 0, unchangedUserWrites: 0 };
const session = { user: { id: 'test-user' } };
const effects = [];
const listeners = [];
const react = {
  cache: fn => fn,
  createContext: () => ({ Provider: () => null }),
  useCallback: fn => fn,
  useMemo: fn => fn(),
  useState: initial => [initial, () => {}],
  useTransition: () => [false, fn => fn()],
  useEffect: fn => effects.push(fn),
};
const supabase = { auth: {
  getSession: async () => ({ data: { session } }),
  onAuthStateChange: callback => {
    listeners.push(callback);
    queueMicrotask(() => callback('INITIAL_SESSION', session));
    return { data: { subscription: { unsubscribe() {} } } };
  },
} };
function load(relative, modules) {
  const output = ts.transpileModule(fs.readFileSync(root + relative, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(output, {
    exports, console, queueMicrotask,
    window: { localStorage: { getItem: () => null, setItem() {}, removeItem() {} } },
    process: { env: {} },
    require: name => {
      if (name === 'react') return react;
      if (name === 'react/jsx-runtime') return { jsx: () => null, jsxs: () => null };
      if (name === 'sonner') return { toast: {} };
      if (name === '@/lib/supabase/client') return { createClient: () => supabase };
      if (name === '@/lib/supabase/env') return { isAuthConfigured: () => true };
      if (name in modules) return modules[name];
      throw new Error('Unexpected dependency: ' + name);
    },
  }, { filename: relative });
  return exports;
}
async function run() {
  load('src/features/cart/cart-provider.tsx', {
    './lib/summary': { EMPTY_CART: { items: [], itemCount: 0 } },
    './actions': { getCartAction: async () => { counts.cartReads++; return {}; } },
  }).CartProvider({ children: null });
  load('src/features/wishlist/wishlist-provider.tsx', {
    './lib/constants': { WISHLIST_STORAGE_KEY: 'test-wishlist' },
    '@/features/wishlist/actions': { getWishlistAction: async () => { counts.wishlistReads++; return { slugs: [], authenticated: true }; } },
  }).WishlistProvider({ children: null });
  effects.forEach(effect => effect());
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(counts.cartReads, 1);
  assert.equal(counts.userSyncActions, 0);
  assert.equal(counts.wishlistReads, 1);
  console.log('Signed-in mount, getSession + INITIAL_SESSION:', JSON.stringify(counts));
  listeners.forEach(callback => callback('SIGNED_IN', session));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(counts.wishlistReads, 1);
  console.log('After a repeated SIGNED_IN event:', JSON.stringify(counts));
  const existing = { id: 'db-user', supabaseId: 'test-user', email: 'test@example.test', name: 'Test', role: 'CUSTOMER' };
  const sync = load('src/features/auth/services/user-sync.ts', {
    '@/generated/prisma/client': { UserRole: { CUSTOMER: 'CUSTOMER', SUPER_ADMIN: 'SUPER_ADMIN' } },
    '@/lib/db': { prisma: { user: {
      findFirst: async () => existing,
      update: async () => { counts.unchangedUserWrites++; return existing; },
    } } },
  });
  const authUser = { id: existing.supabaseId, email: existing.email, user_metadata: { name: existing.name } };
  await sync.syncUserFromSupabase(authUser);
  await sync.syncUserFromSupabase(authUser);
  assert.equal(counts.unchangedUserWrites, 0);

  await sync.syncUserFromSupabase({ ...authUser, user_metadata: { name: 'Changed' } });
  assert.equal(counts.unchangedUserWrites, 1);
  let user = null;
  let fail = false;
  const guards = load('src/features/auth/services/session.ts', {
    'next/navigation': { redirect: path => { throw new Error('redirect:' + path); } },
    '@/features/auth/lib/roles': {
      canAccessAdmin: role => ['ADMIN', 'SUPER_ADMIN'].includes(role),
      canManageUsers: role => role === 'SUPER_ADMIN',
    },
    '@/features/auth/services/user-sync': { syncUserFromSupabase: async () => {
      if (fail) throw new Error('Database unavailable');
      return user;
    }},
    '@/lib/supabase/server': { createClient: async () => ({ auth: {
      getUser: async () => ({ data: { user }, error: null }),
    }}) },
    '@/lib/db': { prisma: {} },
    '@/lib/auth/routes': { ACCOUNT_ROUTE: '/account' },
  });
  await assert.rejects(guards.requireAdminUser(), /redirect:\/login/);
  user = { role: 'CUSTOMER' };
  await assert.rejects(guards.requireAdminUser(), /redirect:\/admin-access/);
  user = { role: 'ADMIN' };
  assert.equal((await guards.requireAdminUser()).role, 'ADMIN');
  await assert.rejects(guards.requireSuperAdminUser(), /Super admin access required/);
  user = { role: 'SUPER_ADMIN' };
  assert.equal((await guards.requireSuperAdminUser()).role, 'SUPER_ADMIN');
  fail = true;
  await assert.rejects(guards.requireAdminUser(), /redirect:\/login/);
  console.log('PASS: startup deduplication, unchanged user writes, and admin role/failure guards');

}
run().catch(error => { console.error(error); process.exitCode = 1; });
