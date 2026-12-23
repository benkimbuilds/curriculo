import Link from "next/link";

const TABS = [
  { href: "/galeria/encuentros", label: "Encuentros", key: "encuentros" },
  { href: "/galeria", label: "Proyectos", key: "proyectos" },
] as const;

export function CommunityTabs({ active }: { active: (typeof TABS)[number]["key"] }) {
  return (
    <nav aria-label="Secciones de Comunidad" className="community-tabs">
      {TABS.map((tab) => (
        <Link
          aria-current={tab.key === active ? "page" : undefined}
          className={`community-tabs__tab${tab.key === active ? " is-active" : ""}`}
          href={tab.href}
          key={tab.key}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
