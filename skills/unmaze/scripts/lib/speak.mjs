// The few fixed words of what goes to somebody who only looks, in the language of the brief. {n} and {x} are filled in; "one|several" picks by {n}.
const SAY = {
  en: {
    sketch: 'Sketch of an app', note: 'This is a sketch: which pages there are, and how people get through them. It is not how the app will look.',
    whom: 'For whom', words: 'The words', one: 'One word for each thing, the same everywhere.', belongs: 'belongs to', parts: 'What the app is made of', allPages: 'All pages', pages: '1 page|{n} pages',
    goals: 'What people come to do', path: 'Tap a step to open that page, or start at the first one.', tap: 'Tap “{x}”', between: '1 page in between|{n} pages in between',
    ways: 'There is 1 other way to do this|There are {n} other ways to do this', notHere: 'Not in this picture: {x}', more: '1 more|{n} more', moreGoals: '1 more goal is in the PDF|{n} more goals are in the PDF', undrawn: 'Not worked out yet', goesOn: 'continued',
    other: 'Other pages', menu: 'Menu', all: 'Everyone', only: 'Only for {x}', start: 'Start', open: 'Show me', next: 'Next', stop: 'Stop', done: 'That was it.', back: 'Back to the path', version: 'Version {x}',
    making: 'Making the pictures…', close: 'Done. You can close this tab.', ended: 'This tab is no longer needed. You can close it.',
    message: 'This is a sketch of an app: which pages there are, and how people get through them. It is not how it will look.', pictures: 'The pictures tell it in short. The PDF has all goals, words and pages.', click: 'To click through it yourself, save {x} and open it in your browser. Nothing to install.', think: 'What do you think? What is missing, or not clear?',
  },
  nl: {
    sketch: 'Schets van een app', note: 'Dit is een schets: welke pagina’s er zijn en hoe mensen erdoorheen gaan. Niet hoe de app eruit gaat zien.',
    whom: 'Voor wie', words: 'De woorden', one: 'Eén woord voor elk ding, overal hetzelfde.', belongs: 'hoort bij', parts: 'Waar de app uit bestaat', allPages: 'Alle pagina’s', pages: '1 pagina|{n} pagina’s',
    goals: 'Wat mensen komen doen', path: 'Tik op een stap om die pagina te openen, of begin bij de eerste.', tap: 'Tik op “{x}”', between: 'nog 1 pagina ertussen|nog {n} pagina’s ertussen',
    ways: 'Dit kan ook op 1 andere manier|Dit kan ook op {n} andere manieren', notHere: 'Niet op dit plaatje: {x}', more: 'nog 1|nog {n}', moreGoals: 'Nog 1 doel staat in de pdf|Nog {n} doelen staan in de pdf', undrawn: 'Nog niet uitgewerkt', goesOn: 'vervolg',
    other: 'Andere pagina’s', menu: 'Menu', all: 'Iedereen', only: 'Alleen voor {x}', start: 'Begin', open: 'Laat zien', next: 'Volgende', stop: 'Stop', done: 'Dat was het.', back: 'Terug naar het pad', version: 'Versie {x}',
    making: 'De plaatjes worden gemaakt…', close: 'Klaar. Je kunt dit tabblad sluiten.', ended: 'Dit tabblad is niet meer nodig. Je kunt het sluiten.',
    message: 'Dit is een schets van een app: welke pagina’s er zijn en hoe mensen erdoorheen gaan. Niet hoe hij eruit gaat zien.', pictures: 'De plaatjes vertellen het kort. In de pdf staan alle doelen, woorden en pagina’s.', click: 'Zelf erdoorheen klikken? Bewaar {x} en open het in je browser. Je hoeft niets te installeren.', think: 'Wat vind je ervan? Wat mist er, of is niet duidelijk?',
  },
  de: {
    sketch: 'Skizze einer App', note: 'Das ist eine Skizze: welche Seiten es gibt und wie man durch sie hindurchkommt. Nicht, wie die App aussehen wird.',
    whom: 'Für wen', words: 'Die Wörter', one: 'Ein Wort für jede Sache, überall dasselbe.', belongs: 'gehört zu', parts: 'Woraus die App besteht', allPages: 'Alle Seiten', pages: '1 Seite|{n} Seiten',
    goals: 'Was man hier erledigt', path: 'Tippe auf einen Schritt, um die Seite zu öffnen, oder beginne beim ersten.', tap: 'Tippe auf „{x}“', between: '1 Seite dazwischen|{n} Seiten dazwischen',
    ways: 'Das geht auch auf 1 anderem Weg|Das geht auch auf {n} anderen Wegen', notHere: 'Nicht auf diesem Bild: {x}', more: '1 weitere|{n} weitere', moreGoals: '1 weiteres Ziel steht im PDF|{n} weitere Ziele stehen im PDF', undrawn: 'Noch nicht ausgearbeitet', goesOn: 'Fortsetzung',
    other: 'Weitere Seiten', menu: 'Menü', all: 'Alle', only: 'Nur für {x}', start: 'Start', open: 'Zeig es mir', next: 'Weiter', stop: 'Stopp', done: 'Das war es.', back: 'Zurück zum Weg', version: 'Version {x}',
    making: 'Die Bilder werden gemacht…', close: 'Fertig. Du kannst diesen Tab schließen.', ended: 'Dieser Tab wird nicht mehr gebraucht. Du kannst ihn schließen.',
    message: 'Das ist die Skizze einer App: welche Seiten es gibt und wie man durch sie hindurchkommt. Nicht, wie sie aussehen wird.', pictures: 'Die Bilder erzählen es kurz. Im PDF stehen alle Ziele, Wörter und Seiten.', click: 'Zum Durchklicken: {x} speichern und im Browser öffnen. Es muss nichts installiert werden.', think: 'Was meinst du? Was fehlt oder ist unklar?',
  },
  fr: {
    sketch: 'Esquisse d’une appli', note: 'Ceci est une esquisse : quelles pages il y a, et comment on y circule. Pas l’aspect qu’aura l’appli.',
    whom: 'Pour qui', words: 'Les mots', one: 'Un seul mot pour chaque chose, partout le même.', belongs: 'fait partie de', parts: 'De quoi l’appli est faite', allPages: 'Toutes les pages', pages: '1 page|{n} pages',
    goals: 'Ce qu’on vient y faire', path: 'Touchez une étape pour ouvrir la page, ou commencez par la première.', tap: 'Touchez « {x} »', between: '1 page entre les deux|{n} pages entre les deux',
    ways: 'Il y a 1 autre façon de le faire|Il y a {n} autres façons de le faire', notHere: 'Pas sur cette image : {x}', more: '1 de plus|{n} de plus', moreGoals: '1 autre but est dans le PDF|{n} autres buts sont dans le PDF', undrawn: 'Pas encore élaboré', goesOn: 'suite',
    other: 'Autres pages', menu: 'Menu', all: 'Tout le monde', only: 'Seulement pour {x}', start: 'Début', open: 'Montrer', next: 'Suivant', stop: 'Arrêter', done: 'C’est tout.', back: 'Retour au chemin', version: 'Version {x}',
    making: 'Création des images…', close: 'Terminé. Vous pouvez fermer cet onglet.', ended: 'Cet onglet n’est plus nécessaire. Vous pouvez le fermer.',
    message: 'Voici l’esquisse d’une appli : quelles pages il y a, et comment on y circule. Pas l’aspect qu’elle aura.', pictures: 'Les images racontent l’essentiel. Le PDF contient tous les buts, mots et pages.', click: 'Pour la parcourir, enregistrez {x} et ouvrez-le dans votre navigateur. Rien à installer.', think: 'Qu’en pensez-vous ? Que manque-t-il, ou qu’est-ce qui n’est pas clair ?',
  },
  es: {
    sketch: 'Boceto de una app', note: 'Esto es un boceto: qué páginas hay y cómo se pasa de una a otra. No es el aspecto que tendrá la app.',
    whom: 'Para quién', words: 'Las palabras', one: 'Una sola palabra para cada cosa, la misma en todas partes.', belongs: 'pertenece a', parts: 'De qué se compone la app', allPages: 'Todas las páginas', pages: '1 página|{n} páginas',
    goals: 'Qué viene a hacer la gente', path: 'Toca un paso para abrir esa página, o empieza por el primero.', tap: 'Toca «{x}»', between: '1 página en medio|{n} páginas en medio',
    ways: 'Hay 1 manera más de hacerlo|Hay {n} maneras más de hacerlo', notHere: 'No está en esta imagen: {x}', more: '1 más|{n} más', moreGoals: '1 objetivo más está en el PDF|{n} objetivos más están en el PDF', undrawn: 'Aún sin elaborar', goesOn: 'continuación',
    other: 'Otras páginas', menu: 'Menú', all: 'Todos', only: 'Solo para {x}', start: 'Inicio', open: 'Enséñame', next: 'Siguiente', stop: 'Parar', done: 'Eso era todo.', back: 'Volver al camino', version: 'Versión {x}',
    making: 'Creando las imágenes…', close: 'Listo. Puedes cerrar esta pestaña.', ended: 'Esta pestaña ya no hace falta. Puedes cerrarla.',
    message: 'Esto es el boceto de una app: qué páginas hay y cómo se pasa de una a otra. No es el aspecto que tendrá.', pictures: 'Las imágenes lo cuentan en breve. El PDF contiene todos los objetivos, palabras y páginas.', click: 'Para recorrerla, guarda {x} y ábrelo en tu navegador. No hay que instalar nada.', think: '¿Qué te parece? ¿Qué falta o no queda claro?',
  },
};

export const LANGUAGES = Object.keys(SAY);
/** The fixed words in this language, or else in English. */
export const speak = (lang) => SAY[lang.toLowerCase().split('-')[0]] ?? SAY.en;
export const fill = (text, { n, x } = {}) => { const [one, more] = text.split('|'); return (more != null && n !== 1 ? more : one).replace('{n}', n).replace('{x}', () => x); };
