This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Runtime cost and admin access

Public product, category and content caches use a one-hour lifetime. Admin edits
invalidate the relevant tags/paths; customer cart and wishlist changes must not
invalidate the root layout. Cart/checkout database reads remain uncached.
Homepage arrivals and related-product sections query only their display limit;
the complete catalog remains available for browsing and filtering.

Admin pages and actions require a verified ADMIN or SUPER_ADMIN account; user
management requires SUPER_ADMIN. Before deployment, ensure your account has the
appropriate role. The existing bootstrap supports SUPER_ADMIN_EMAIL, or after
signing in use `npm run admin:promote -- your@email.com` with database access.
Authentication/database failures never grant administrator access.

Category backfilling no longer runs on storefront requests. For legacy products
without category links, run `npm run db:backfill-categories` once with the intended
database configured, then redeploy to clear cached catalog data. This updates
category links without deleting products.

Run `npm run test:performance` for startup-request deduplication and authorization
regressions, and `npm run build` to verify static-page revalidation. A build without
database/auth configuration uses fixture products and does not verify live checkout.
After deployment, compare Vercel Active CPU, invocation counts, and cache-hit rates
over comparable traffic windows; local request counts are not a CPU savings estimate.

## Next.js resources

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
