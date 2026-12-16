// Brands taken off the site "for now" (client, 2026-12-16): their products are archived in Shopify, and this hides the
// brand entry from the brand index, its brand page and the home page tiles. Remove the handle to bring a brand back.

const HIDDEN_BRAND_HANDLES: ReadonlySet<string> = new Set(['kingsdown']);

export function isHiddenBrand(handle: string | null): boolean {
  return handle !== null && HIDDEN_BRAND_HANDLES.has(handle);
}
