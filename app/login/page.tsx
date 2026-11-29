import type { Metadata } from "next";
import { BrandHeader } from "@/components/BrandHeader";
import { LoginForm } from "@/components/LoginForm";
import { CONTAINER } from "@/components/layout";

export const metadata: Metadata = { title: "Sign in - Work Flow" };

/** The first page. Only people who were given the password can go further. */
export default function LoginPage() {
  return (
    <>
      <BrandHeader />
      <main className={`${CONTAINER} flex flex-1 flex-col items-center py-10 md:py-16`}>
        <div className="w-full max-w-md">
          <div className="text-center">
            <h1 className="text-3xl font-semibold tracking-tight text-navy md:text-4xl">Work Flow</h1>
            <p className="mt-2 text-base text-balance text-muted">One place for requests, spare parts and equipment</p>
          </div>
          <div className="mt-8 rounded-2xl border border-line bg-card p-5 md:p-6">
            <h2 className="text-xl font-medium text-navy">Sign in</h2>
            <p className="mt-1 text-sm text-muted">Use the email and password you were given.</p>
            <LoginForm />
          </div>
        </div>
      </main>
    </>
  );
}
