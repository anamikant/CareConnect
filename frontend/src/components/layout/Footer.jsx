export default function Footer() {
  return (
    <footer className="bg-blue-950 text-blue-100">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-8 text-sm md:flex-row md:justify-between">
        <p>© {new Date().getFullYear()} CareConnect. Trusted care, verified carers.</p>
        <p>Identity documents are reviewed by people and stored privately.</p>
      </div>
    </footer>
  );
}
