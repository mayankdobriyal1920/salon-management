import Image from "next/image";

interface LogoProps {
  className?: string;
  width?: number;
  height?: number;
}

/** Official SalonStudio logo mark — full logo on transparent canvas.
 *  Used everywhere as the brand mark; no wrapper background is applied. */
export function Logo({ className = "", width = 48, height = 48 }: LogoProps) {
  return (
    <Image
      src="/official-logo.png"
      alt="SalonStudio"
      width={width}
      height={height}
      className={className}
      priority
      draggable={false}
      unoptimized
    />
  );
}
