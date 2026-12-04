import type { Route } from "../lib/journey";
import { FOOTER_LINKS, PHOTO_NOTE } from "../lib/seo";
import { AppIcon } from "./AppIcon";
import { OnlineNow } from "./OnlineNow";
import { SaratealLogo } from "./SaratealLogo";

interface SiteFooterProps {
  route: Route;
}

export function SiteFooter({ route }: SiteFooterProps) {
  // The working app has its own navigation; the footer is for the website.
  if (route === "app") {
    return null;
  }

  return (
    <footer className="site-footer">
      <div className="footer-top">
        <div className="footer-about">
          <a className="brand footer-brand" href="/" aria-label="Sarateal home page">
            <AppIcon name="bag" size={34} />
            <SaratealLogo size="footer" />
          </a>
          {/* The landing page already shows who is here, in the mission section. */}
          {route !== "home" && <OnlineNow variant="pill" href="/app#/app/community" />}
        </div>

        <nav className="footer-cols" aria-label="Footer navigation">
          {FOOTER_LINKS.map((group) => (
            <div className="footer-col" key={group.heading}>
              <h2 className="footer-heading">{group.heading}</h2>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      aria-current={!link.external && link.href === window.location.pathname ? "page" : undefined}
                      {...(link.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    >
                      {link.label}
                      {link.external && (
                        <span className="footer-external" aria-label="(opens in a new tab)">
                          ↗
                        </span>
                      )}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="footer-base">
        <span>© {new Date().getFullYear()} Sarateal · Free for every farmer and buyer</span>
        <span className="footer-privacy">
          <AppIcon name="lock" size={15} wash={false} />
          Your records stay on your device.
        </span>
        <span className="footer-note">{PHOTO_NOTE}</span>
      </div>
    </footer>
  );
}
