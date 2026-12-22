export function AllowanceBoundaryPage() {
  return (
    <section className="page-card private-card">
      <p className="eyebrow">PRIVATE AREA</p>
      <h1>Personal Allowance</h1>
      <p className="page-description">This route is kept separate from shared household screens.</p>
      <p className="scope-note">Boundary placeholder only: no allowance query, amount, entry, ledger, activity event, or household summary is loaded or written. A future implementation must enforce owner-only access through database RLS; route separation is not authorization.</p>
    </section>
  );
}
