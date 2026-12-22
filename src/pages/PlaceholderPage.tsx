type Props = { title: string; description: string };

export function PlaceholderPage({ title, description }: Props) {
  return <section className="page-card"><p className="eyebrow">SHARED JAR</p><h1>{title}</h1><p className="page-description">{description}</p><p className="scope-note">PR 1 contains layout and route placeholders only. No account, household, financial, or remote service operations are enabled.</p></section>;
}
