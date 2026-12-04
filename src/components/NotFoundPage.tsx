import { NOT_FOUND } from "../lib/seo";

export function NotFoundPage() {
  return (
    <section className="status-page">
      <span className="eyebrow">{NOT_FOUND.eyebrow}</span>
      <h1>{NOT_FOUND.heading}</h1>
      <p>{NOT_FOUND.body}</p>
      <div className="status-page-actions">
        <a className="btn btn-primary" href="/">
          {NOT_FOUND.homeLabel}
        </a>
        <a className="btn btn-secondary" href="/app">
          {NOT_FOUND.appLabel}
        </a>
      </div>
    </section>
  );
}
