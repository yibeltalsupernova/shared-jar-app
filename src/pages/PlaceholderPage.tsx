type Props = { title: string; description: string };

export function PlaceholderPage({ title, description }: Props) {
  return <section className="page-card"><p className="eyebrow">SHARED JAR</p><h1>{title}</h1><p className="page-description">{description}</p><p className="scope-note">This area is not part of the current application milestone. No financial data is loaded or changed here.</p></section>;
}
