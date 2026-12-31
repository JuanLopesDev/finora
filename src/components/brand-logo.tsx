import Link from "next/link";
import { brand } from "@/lib/brand";

export function BrandLogo({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`logo ${className}`.trim()}
      aria-label="Finora, início"
    >
      <svg
        className="brand-lockup"
        viewBox="0 0 384 116"
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
      >
        <path d={brand.markPath} />
        {/* Custom geometric lowercase wordmark with a circular o and single-storey a. */}
        <g transform="translate(103 17)">
          <path d="M11 82V42H0V31h11v-7C11 9 20 1 31 1c3 0 6 .5 9 2v12c-3-1-5-2-8-2-6 0-8 4-8 12v6h14v11H24v40Z" />
          <circle cx="51" cy="11" r="7" />
          <path d="M45 31h12v51H45Z M69 31h13v7c4-5 10-8 18-8 14 0 22 9 22 24v28h-13V56c0-9-4-14-12-14-9 0-15 6-15 15v25H69Z" />
          <path
            fillRule="evenodd"
            d="M156 29a27 27 0 1 0 0 54 27 27 0 0 0 0-54Zm0 12a15 15 0 1 0 0 30 15 15 0 0 0 0-30Z"
          />
          <path d="M192 31h12v9c5-7 12-10 21-10v13c-14-1-20 6-20 19v20h-13Z" />
          <path
            fillRule="evenodd"
            d="M250 29c9 0 15 3 19 9v-7h12v51h-12v-7c-4 5-10 8-19 8-15 0-26-11-26-27s11-27 26-27Zm2 12c-9 0-15 6-15 15s6 15 15 15 16-6 16-15-7-15-16-15Z"
          />
        </g>
      </svg>
    </Link>
  );
}
