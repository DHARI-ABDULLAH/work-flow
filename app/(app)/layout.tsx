import { Suspense } from "react";
import { BrandHeader } from "@/components/BrandHeader";
import { SiteHeader } from "@/components/SiteHeader";
import { CONTAINER } from "@/components/layout";
import { NAV } from "@/lib/nav";
import { getRole } from "@/lib/session";

/** Shell for signed-in pages: header with the menu, then the content. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<BrandHeader href="/work" />}>
        <RoleHeader />
      </Suspense>
      <main className={`${CONTAINER} flex flex-1 flex-col gap-4 py-6 md:gap-6 md:py-8`}>{children}</main>
    </>
  );
}

/** The header with this role's menu. */
async function RoleHeader() {
  const role = await getRole();
  if (!role) return <BrandHeader />;
  return <SiteHeader roleName={role.name} roleColour={role.colour} items={NAV[role.id]} />;
}
