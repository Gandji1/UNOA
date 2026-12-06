// La barre de saisie de l'écran de recherche. Un formulaire GET : la recherche
// se partage par son adresse, revient par le bouton « précédent » et fonctionne
// sans JavaScript. Le curseur s'y place d'emblée quand aucune phrase n'est
// encore saisie, pour qu'une recherche tienne en une frappe depuis l'en-tête.
export function SearchField({ action, phrase, nature, words }: {
  action: string;
  phrase: string;
  nature?: string;
  words: { label: string; placeholder: string; submit: string };
}) {
  return (
    <form method="get" action={action} role="search" className="search-bar">
      <label className="sr" htmlFor="search-phrase">{words.label}</label>
      <input id="search-phrase" type="search" name="q" defaultValue={phrase} placeholder={words.placeholder}
        maxLength={120} autoComplete="off" enterKeyHint="search" autoFocus={phrase === ''} />
      {nature && <input type="hidden" name="nature" value={nature} />}
      <button className="action" type="submit">{words.submit}</button>
    </form>
  );
}
