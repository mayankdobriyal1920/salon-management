import Image from "next/image";

interface LogoProps {
  className?: string;
  width?: number;
  height?: number;
}

/** Official SalonDesk logo (public/official-logo.png). Used as the brand mark
 *  everywhere and as the source for favicons. */
export function Logo({ className = "", width = 48, height = 48 }: LogoProps) {
  return (
    <Image
      src="/official-logo.png"
      alt="SalonDesk"
      width={width}
      height={height}
      className={className}
      priority
      draggable={false}
    />
  );
}
