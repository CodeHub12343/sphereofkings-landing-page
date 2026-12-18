import "server-only";
import { cookies } from "next/headers";
import { BRAND_SESSION_COOKIE, readSessionToken } from "@/lib/auth/token";
import { getBrand, type LicensingBrand } from "@/lib/db/collections/brand-licensing";

/**
 * The signed-in rights holder, or null.
 *
 * A valid cookie is not enough: the brand's share must STILL be
 * enabled. That way turning the showcase off, or reissuing its token,
 * locks out sessions already minted — an administrator has one switch
 * for access, not two.
 */
export async function currentBrand(): Promise<LicensingBrand | null> {
  const jar = await cookies();
  const payload = await readSessionToken(jar.get(BRAND_SESSION_COOKIE)?.value, "brand");
  if (!payload) return null;
  const brand = await getBrand(payload.id).catch(() => null);
  if (!brand || !brand.shareEnabled) return null;
  return brand;
}
