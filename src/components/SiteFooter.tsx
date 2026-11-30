import type { Route } from "../lib/journey";
import { FOOTER_LINKS } from "../lib/seo";
import { AppIcon } from "./AppIcon";
import { SaratealLogo } from "./SaratealLogo";

interface SiteFooterProps {
  route: Route;
}

export function SiteFooter({ route }: SiteFooterProps) {
  // The working app has its own navigation; the footer is for the website.
  if (route === "app") {
    return null;
  }

  const links = FOOTER_LINKS.flatMap((group) => group.links).filter((link) => link.href !== "/" && link.href !== "/app");

  return (
    <footer className="site-footer">
      <a className="brand footer-brand" href="/" aria-label="Sarateal home page">
        <AppIcon name="bag" size={30} />
        <SaratealLogo size="footer" />
      </a>
      <nav className="site-footer-links" aria-label="Footer navigation">
        {links.map((link) => (
          <a key={link.href} href={link.href}>
            {link.label}
          </a>
        ))}
      </nav>
      <span className="site-footer-note">© {new Date().getFullYear()} Sarateal · Your records stay on your device.</span>
    </footer>
  );
}
