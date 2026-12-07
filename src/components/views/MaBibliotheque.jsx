import { useState } from 'react';
import { uid, lsGet, lsSet, fmtDateLong } from '../../lib/util.js';
import BookCover from '../BookCover.jsx';
import { personalLibrary, bookTitle, bookStats } from '../../lib/bibliotheque.js';
import { Spine, Reader, ShelfName, DRAG_TYPE } from './Bibliotheque.jsx';

/* Bibliothèque personnelle d'un joueur : les livres que le MJ a partagés avec
 * l'un de ses personnages (book.sharedWith), lecture seule. Ils sont rangés
 * sur les étagères du MJ qui en contiennent au moins un (importées, non
 * modifiables) et sur les étagères propres au joueur, qu'il crée, renomme et
 * retire librement ; il y range les livres comme il veut (glisser-déposer ou
 * « Ranger sur »). Ce rangement reste le sien : state.bibliotheque.perso[userId]. */
const SEL_KEY = 'ccm.mabibliotheque.sel';

export default function MaBibliotheque({ state, mutate, userId }) {
  const { books, imported, own, shelfOf } = personalLibrary(state, userId);
  const [selId, setSelIdRaw] = useState(() => lsGet(SEL_KEY) || '');
  const [reading, setReading] = useState(null);
  const [newShelf, setNewShelf] = useState('');
  const [dropShelf, setDropShelf] = useState(null);
  const setSelId = (id) => { setSelIdRaw(id); lsSet(SEL_KEY, id); };
  const selected = books.find((b) => b.id === selId) || null;
  const readingBook = reading && books.find((b) => b.id === reading);
  const stats = selected ? bookStats(selected) : null;

  const mine = (s) => {
    const b = s.bibliotheque;
    if (!b.perso || typeof b.perso !== 'object') b.perso = {};
    if (!b.perso[userId]) b.perso[userId] = { shelves: [], place: {} };
    return b.perso[userId];
  };
  const ownOf = (s) => mine(s).shelves;

  function place(bookId, shelfId) {
    mutate((s) => {
      const book = s.bibliotheque.books.find((b) => b.id === bookId);
      const p = mine(s);
      if (book && book.shelfId === shelfId) delete p.place[bookId]; // retour au rangement du MJ
      else p.place[bookId] = shelfId;
    });
  }
  function addShelf(e) {
    e.preventDefault();
    const shelf = { id: uid(), name: newShelf.trim() || 'Nouvelle étagère' };
    mutate((s) => { mine(s).shelves.push(shelf); });
    setNewShelf('');
  }
  function removeShelf(shelf, count) {
    const label = shelf.name.trim() || 'sans nom';
    const msg = count
      ? `Retirer l'étagère « ${label} » ? Ses ${count} livre${count > 1 ? 's' : ''} retourneront sur l'étagère où le MJ les a rangés.`
      : `Retirer l'étagère « ${label} » ?`;
    if (!window.confirm(msg)) return;
    mutate((s) => {
      const p = mine(s);
      p.shelves = p.shelves.filter((x) => x.id !== shelf.id);
      Object.keys(p.place).forEach((id) => { if (p.place[id] === shelf.id) delete p.place[id]; });
    });
  }
  function moveShelf(id, dir) {
    mutate((s) => {
      const arr = ownOf(s);
      const i = arr.findIndex((x) => x.id === id), j = i + dir;
      if (i < 0 || j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]];
    });
  }

  const rowDrop = (shelfId) => ({
    onDragOver: (e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) { e.preventDefault(); setDropShelf(shelfId); } },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDropShelf(null); },
    onDrop: (e) => {
      const id = e.dataTransfer.getData(DRAG_TYPE);
      setDropShelf(null);
      if (!id) return;
      e.preventDefault();
      place(id, shelfId);
    }
  });
  const spine = (b, shelfId) => (
    <Spine
      key={b.id} book={b} lying={false} canEdit selected={b.id === selId}
      onSelect={() => setSelId(b.id === selId ? '' : b.id)}
      onDropBefore={(id) => place(id, shelfId)}
    />
  );
  const row = (shelf, emptyText) => {
    const list = books.filter((b) => shelfOf(b) === shelf.id);
    return (
      <div className={'lib-shelf__row' + (dropShelf === shelf.id ? ' is-dropping' : '')} {...rowDrop(shelf.id)}>
        <span className="lib-bookend" aria-hidden="true" />
        {list.map((b) => spine(b, shelf.id))}
        {!list.length && <span className="lib-shelf__empty">{emptyText}</span>}
        <span className="lib-bookend lib-bookend--r" aria-hidden="true" />
      </div>
    );
  };
  const count = (shelf) => books.filter((b) => shelfOf(b) === shelf.id).length;
  const loose = books.filter((b) => !shelfOf(b));
  const all = [...imported, ...own];

  return (
    <section className="chapter lib">
      <div className="lib__hero">
        <div>
          <p className="lib__eyebrow">Vos livres</p>
          <h2>Ma bibliothèque</h2>
          <p className="lib__intro">Les récits que le MJ a confiés à vos personnages. Rangez-les sur vos propres étagères.</p>
        </div>
      </div>

      {!books.length && !own.length ? (
        <p className="empty">Aucun livre ne vous a été confié pour l’instant.</p>
      ) : null}

      <div className="lib__layout">
        <div className="lib__case">
          {imported.map((shelf, i) => (
            <section key={shelf.id} className="lib-shelf">
              <header className="lib-shelf__head">
                <span className="lib-shelf__number" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                <span className="lib-plaque">{shelf.name || 'Étagère sans nom'}</span>
                <span className="lib-shelf__count">{count(shelf)} livre{count(shelf) > 1 ? 's' : ''}</span>
              </header>
              {row(shelf, 'Étagère vide — glissez-y un livre')}
            </section>
          ))}

          {own.map((shelf, i) => (
            <section key={shelf.id} className="lib-shelf">
              <header className="lib-shelf__head">
                <span className="lib-shelf__number" aria-hidden="true">{String(imported.length + i + 1).padStart(2, '0')}</span>
                <ShelfName shelf={shelf} mutate={mutate} listOf={ownOf} />
                <span className="lib-shelf__count">{count(shelf)} livre{count(shelf) > 1 ? 's' : ''}</span>
                <span className="lib-shelf__tools">
                  <span className="scr-tools">
                    <button type="button" title="Monter l'étagère" aria-label="Monter l'étagère" disabled={i === 0} onClick={() => moveShelf(shelf.id, -1)}>↑</button>
                    <button type="button" title="Descendre l'étagère" aria-label="Descendre l'étagère" disabled={i === own.length - 1} onClick={() => moveShelf(shelf.id, 1)}>↓</button>
                    <button type="button" className="scr-tools__del" title="Retirer l'étagère" aria-label="Retirer l'étagère" onClick={() => removeShelf(shelf, count(shelf))}>×</button>
                  </span>
                </span>
              </header>
              {row(shelf, 'Étagère vide — glissez-y un livre')}
            </section>
          ))}

          {loose.length > 0 && (
            <section className="lib-pile">
              <header className="lib-shelf__head">
                <span className="lib-pile__label">Pile des non rangés</span>
                <span className="lib-shelf__count">{loose.length} livre{loose.length > 1 ? 's' : ''}</span>
              </header>
              <div className="lib-pile__stack">
                {loose.map((b) => (
                  <Spine key={b.id} book={b} lying canEdit selected={b.id === selId} onSelect={() => setSelId(b.id === selId ? '' : b.id)} onDropBefore={() => {}} />
                ))}
              </div>
            </section>
          )}

          <form className="lib-newshelf" onSubmit={addShelf}>
            <input className="finput" aria-label="Nom de la nouvelle étagère" value={newShelf} placeholder="Nom de ma nouvelle étagère (ex. À lire)" onChange={(e) => setNewShelf(e.target.value)} />
            <button className="scr-btn" type="submit">+ Ajouter une étagère</button>
          </form>
        </div>

        <aside className={'lib-lectern' + (selected ? ' is-open' : '')} aria-label="Pupitre">
          {selected ? (
            <>
              <BookCover book={selected} />
              <p className="lib-lectern__sur">{selected.surtitre || 'Récit'}</p>
              <h3 className="lib-lectern__title">
                <span>{selected.titre1 || (selected.titre2 ? '' : 'Sans titre')}</span>
                {selected.titre2 && <em>{selected.titre2}</em>}
              </h3>
              <dl className="lib-lectern__meta">
                <div><dt>Actes</dt><dd>{stats.acts}</dd></div>
                <div><dt>Mots</dt><dd>{stats.words.toLocaleString('fr-FR')}</dd></div>
                <div><dt>Lecture</dt><dd>~{stats.minutes} min</dd></div>
              </dl>
              {selected.updatedAt && <p className="lib-lectern__date">Retouché le {fmtDateLong(selected.updatedAt)}</p>}
              <div className="lib-lectern__actions">
                <button className="scr-btn scr-btn--on" type="button" onClick={() => setReading(selected.id)}>Lire</button>
              </div>
              {all.length > 0 && (
                <label className="scr-fld">
                  <span className="scr-lbl">Ranger sur</span>
                  <select className="finput" value={shelfOf(selected) || ''} onChange={(e) => e.target.value && place(selected.id, e.target.value)}>
                    {!shelfOf(selected) && <option value="">Pile des non rangés</option>}
                    {imported.map((s) => <option key={s.id} value={s.id}>{s.name || 'Sans nom'}</option>)}
                    {own.map((s) => <option key={s.id} value={s.id}>{(s.name || 'Sans nom') + ' (à moi)'}</option>)}
                  </select>
                </label>
              )}
            </>
          ) : (
            <div className="lib-lectern__idle"><span className="lib-lectern__sigil" aria-hidden="true">❧</span><h3>Le pupitre vous attend</h3><p>Sélectionnez un livre pour en commencer la lecture.</p></div>
          )}
        </aside>
      </div>

      {readingBook && <Reader book={readingBook} onClose={() => setReading(null)} />}
    </section>
  );
}
