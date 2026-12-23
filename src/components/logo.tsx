import Image from "next/image";
import Link from "next/link";

export function Logo({ inverse = false, label }: { inverse?: boolean; label?: string }) {
  return (
    <Link
      aria-label={label ? `Iquiti ${label}, inicio` : "Academia Iquiti, inicio"}
      className={`logo ${inverse ? "logo--inverse" : ""}`}
      href="/"
    >
      <Image
        alt=""
        className="logo__mark"
        height={296}
        src="/brand/iquiti/logotipo-Iquiti.svg"
        width={800}
      />
      <small>{label ?? "Academia"}</small>
    </Link>
  );
}
