type Props = { title: string; description: string };

export function PlaceholderPage({ title, description }: Props) {
  return <section className="page-card placeholder-page"><p className="eyebrow">SHARED JAR</p><h1>{title}</h1><p className="page-description">{description}</p><div className="placeholder-reassurance">This space will be ready as your shared plan grows.</div></section>;
}
