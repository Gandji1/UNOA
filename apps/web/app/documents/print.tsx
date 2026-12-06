'use client';

// L'impression est la sortie attendue d'un acte : une personne qui vient
// chercher son diplôme ne doit pas avoir à connaître un raccourci clavier. Le
// bouton n'existe que si le navigateur sait imprimer, et il disparaît de la
// page imprimée (`.doc-print` est masqué par la feuille d'impression).
export function PrintAction({ label }: { label: string }) {
  return (
    <button className="action doc-print" type="button" onClick={() => window.print()}>
      {label}
    </button>
  );
}
