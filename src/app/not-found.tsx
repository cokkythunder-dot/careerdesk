import Link from "next/link";
export default function NotFound() {
  return <main className="mx-auto max-w-md px-4 py-24 text-center"><h1>Page not found</h1><p className="sub mt-2 mb-6">It may have been moved or deleted.</p><Link className="btn" href="/">Back to CareerDesk</Link></main>;
}
