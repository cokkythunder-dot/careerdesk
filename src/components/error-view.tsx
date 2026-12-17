"use client";
export default function ErrorView({ reset }: { error: Error; reset: () => void }) {
  return <div className="card py-12 text-center" role="alert"><h1>This page could not be loaded</h1><p className="sub mt-2 mb-6">Your data is safe. Check your connection and try again.</p>
    <button className="btn" onClick={() => { reset(); window.location.reload(); }}>Try again</button></div>;
}
