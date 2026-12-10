import Link from "next/link";
import { brand } from "@/config/brand";
import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Link href="/" className="mb-8" aria-label={brand.productName}>
        <Logo />
      </Link>
      <div className="w-full max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-6 sm:p-8">{children}</div>
    </main>
  );
}
