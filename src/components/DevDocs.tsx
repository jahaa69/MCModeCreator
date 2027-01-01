// Documentation du mode DEVELOPER : guide pas à pas, syntaxe Java / JavaScript / Python, toutes les
// fonctions de l'API (depuis src/catalog/devapi.ts), débogage et limites. Listes déroulantes par
// catégorie + niveau de difficulté. Utilisée dans l'IDE (panneau latéral) et la page Tutoriels.
import { useMemo, useState, type ReactNode } from 'react';
import { Search, X, Copy, CornerDownLeft } from 'lucide-react';
import { DEV_FUNCTIONS, DEV_VARIABLES, devSignature } from '../catalog/devapi';
import { exampleIn, type DevLanguage } from '../catalog/devexamples';

/** Difficulté d'un sujet : 1 = facile, 2 = moyen, 3 = avancé */
export type DocLevel = 1 | 2 | 3;
export const LEVELS: Record<DocLevel, { label: string; dot: string; help: string }> = {
  1: { label: 'Facile', dot: '🟢', help: 'Pour commencer : aucune connaissance nécessaire.' },
  2: { label: 'Moyen', dot: '🟡', help: 'Après quelques essais : conditions, boucles, valeurs.' },
  3: { label: 'Avancé', dot: '🔴', help: 'Pour aller plus loin : fonctions, temps, commandes, débogage.' },
};
export const LevelBadge = ({ level }: { level: DocLevel }) => (
  <span className={`lvl lvl-${level}`} title={LEVELS[level].help}>{LEVELS[level].dot} {LEVELS[level].label}</span>
);

const LANGS: { id: DevLanguage; label: string }[] = [
  { id: 'python', label: '🐍 Python' },
  { id: 'javascript', label: '🟨 JavaScript' },
  { id: 'java', label: '☕ Java' },
];
const C = (lang: DevLanguage, java: string, js: string, py: string) => (lang === 'java' ? java : lang === 'javascript' ? js : py);

interface Topic { id: string; title: string; level: DocLevel; keywords?: string; body: (lang: DevLanguage, code: (src: string) => ReactNode) => ReactNode }
interface Category { id: string; title: string; intro?: string; topics: Topic[] }

// ---------------------------------------------------------------- Syntaxe (une ligne par notion)
export const SYNTAX: { title: string; level: DocLevel; java: string; js: string; py: string; note?: string; kw?: string }[] = [
  { title: 'Commentaire (ignoré par le jeu)', level: 1, java: '// une note pour vous', js: '// une note pour vous', py: '# une note pour vous' },
  { title: 'Appeler une fonction', level: 1, java: 'heal(player, 4);', js: 'heal(player, 4);', py: 'heal(player, 4)', note: 'En Java et JavaScript, chaque instruction finit par « ; ». En Python, rien.' },
  { title: 'Créer une variable (nombre)', kw: 'let double int var', level: 1, java: 'double vie = health(player);', js: 'let vie = health(player);', py: 'vie = health(player)', note: 'Java demande le type : double (nombre à virgule), int (entier), String (texte), boolean (vrai/faux), Entity.' },
  { title: 'Texte et assemblage', kw: 'chaine string f-string concatener coller', level: 1, java: 'String t = "Bonjour " + nameOf(player);', js: 'let t = `Bonjour ${nameOf(player)}`;', py: 't = f"Bonjour {nameOf(player)}"', note: 'Le « + » colle des textes partout ; JavaScript (`…${x}…`) et Python (f"…{x}…") ont aussi des textes à trous.' },
  { title: 'Si … sinon', kw: 'condition if else elif test', level: 2, java: 'if (health(player) < 6) {\n    heal(player, 4);\n} else {\n    sendMessage(player, "Tout va bien");\n}', js: 'if (health(player) < 6) {\n  heal(player, 4);\n} else {\n  sendMessage(player, "Tout va bien");\n}', py: 'if health(player) < 6:\n    heal(player, 4)\nelse:\n    sendMessage(player, "Tout va bien")', note: 'Python : les deux-points « : » et le décalage (4 espaces) sont obligatoires.' },
  { title: 'Et / ou / non', level: 2, java: 'if (isPlayer(target) && !isSneaking(target)) { … }', js: 'if (isPlayer(target) && !isSneaking(target)) { … }', py: 'if isPlayer(target) and not isSneaking(target):\n    …' },
  { title: 'Répéter N fois', kw: 'boucle for range compteur', level: 2, java: 'for (int i = 0; i < 5; i++) {\n    particles(player, "minecraft:heart");\n}', js: 'for (let i = 0; i < 5; i++) {\n  particles(player, "minecraft:heart");\n}', py: 'for i in range(5):\n    particles(player, "minecraft:heart")' },
  { title: 'Pour chaque entité autour', kw: 'boucle for liste autour proche', level: 2, java: 'for (Entity e : entitiesNear("minecraft:zombie", 8)) {\n    damage(e, 4);\n}', js: 'for (const e of entitiesNear("minecraft:zombie", 8)) {\n  damage(e, 4);\n}', py: 'for e in entitiesNear("minecraft:zombie", 8):\n    damage(e, 4)' },
  { title: 'Tant que', kw: 'boucle while', level: 2, java: 'int n = 3;\nwhile (n > 0) {\n    n--;\n}', js: 'let n = 3;\nwhile (n > 0) {\n  n--;\n}', py: 'n = 3\nwhile n > 0:\n    n -= 1', note: 'En JavaScript et en Python, une boucle « tant que » s’arrête d’elle-même après 1000 tours (comme le bloc « répéter tant que ») : le jeu ne peut pas se bloquer. En Java libre, aucune protection : une boucle sans fin bloquerait le serveur.' },
  { title: 'Renvoyer un résultat', level: 2, java: 'return health(entity) < 5;', js: 'return health(entity) < 5;', py: 'return health(entity) < 5', note: 'Cartes condition (vrai/faux), valeur (nombre) et texte : terminez par « return ». Minuterie : « return false » l’arrête.' },
  { title: 'Déclarer sa propre fonction', kw: 'def function methode', level: 3, java: '// Java : pas de fonction dans une carte,\n// écrivez le code directement.', js: 'function bonus(x) {\n  return x * 10;\n}\nheal(player, bonus(2));', py: 'def bonus(x):\n    return x * 10\n\nheal(player, bonus(2))', note: 'Une fonction ne voit pas les paramètres de la carte : passez-les en argument.' },
  { title: 'N’importe quel bloc en code : mc.…', kw: 'mc bloc blocs catalogue toutes fonctions meteo xp', level: 2, java: '// Java : pas de fonction mc. en Java,\n// utilisez les fonctions de la liste.', js: 'mc.giveXp(5, player);\nmc.setWeather("rain");', py: 'mc.giveXp(5, player)\nmc.setWeather("rain")', note: 'Chaque bloc existe aussi en code : mc.nomDuBloc(…), avec les réglages du bloc dans le même ordre. Tapez « mc. » puis Ctrl+Espace pour voir la liste. Le résultat est exactement celui du bloc.' },
  { title: 'Bloc « faire… » (pour chaque joueur, attendre…)', kw: 'mc forEachPlayer with pour chaque boucle attendre', level: 3, java: '// Java : pas de fonction mc. en Java,\n// utilisez for (Player p : allPlayers()) { … }', js: 'mc.forEachPlayer(() => {\n  heal(entity, 4);\n});', py: 'with mc.forEachPlayer():\n    heal(entity, 4)', note: 'Comme avec les blocs, « entity » désigne ici le joueur (ou l’entité) de la boucle. En Python, ces blocs s’écrivent avec « with » et les actions en dessous, décalées.' },
  { title: 'Plus tard (en ticks : 20 = 1 seconde)', kw: 'attendre delai temps later lambda', level: 3, java: 'later(40, () -> broadcast("2 secondes après"));', js: 'later(40, () => broadcast("2 secondes après"));', py: 'later(40, lambda: broadcast("2 secondes après"))', note: 'Une variable modifiée après ne peut pas être utilisée dans later : copiez-la d’abord.' },
];

// ---------------------------------------------------------------- Difficulté des fonctions de l'API
const ADVANCED = new Set(['later', 'command', 'commandAs', 'getNumberOf', 'setNumberOf', 'summon', 'setBlock', 'breakBlock', 'teleport', 'push']);
const EASY = new Set(['sendMessage', 'broadcast', 'showTitle', 'log', 'heal', 'damage', 'give', 'particles', 'playSound', 'addEffect', 'chance', 'random', 'lightning', 'exists']);
const fnLevel = (name: string): DocLevel => (EASY.has(name) ? 1 : ADVANCED.has(name) ? 3 : 2);

function buildCategories(): Category[] {
  const groups = [...new Set(DEV_FUNCTIONS.map((f) => f.group))];
  return [
    {
      id: 'start', title: '🚀 Bien démarrer', intro: 'Votre première carte en code, pas à pas.',
      topics: [
        { id: 'what', title: 'C’est quoi une carte en code ?', level: 1, body: () => <>
          <p>Une <b>carte</b> est un bloc de programmation que vous inventez (menu <b>🃏 Cartes</b>). D’habitude on la remplit avec des blocs ; en mode <b>DEVELOPER</b> on écrit son contenu en <b>Python</b>, <b>JavaScript</b> ou <b>Java</b>.</p>
          <p>Le code est <b>traduit en Java</b> par l’application : il fonctionne sur toutes les versions (NeoForge, Forge, Fabric) sans rien installer.</p>
          <div className="doc-note">💡 Pas besoin de tout connaître : <b>Ctrl+Espace</b> propose les fonctions, le survol d’un mot affiche son aide.</div>
        </> },
        { id: 'steps', title: 'Étapes : créer, écrire, utiliser, tester', level: 1, body: (lang, code) => <>
          <ol className="doc-steps">
            <li>Ajoutez un élément <b>🃏 Carte</b>, choisissez son <b>type</b> (action, condition, valeur…).</li>
            <li>Dans « Comment écrire le contenu », choisissez <b>{LANGS.find((l) => l.id === lang)!.label}</b>.</li>
            <li>Ouvrez l’onglet <b>Code</b> et écrivez, par exemple :</li>
          </ol>
          {code(C(lang, 'heal(player, 4);\nparticles(player, "minecraft:heart");', 'heal(player, 4);\nparticles(player, "minecraft:heart");', 'heal(player, 4)\nparticles(player, "minecraft:heart")'))}
          <ol className="doc-steps" start={4}>
            <li>Dans l’éditeur de blocs d’un autre élément, la carte apparaît dans la catégorie <b>🃏 Mes cartes</b> : glissez-la sous un événement.</li>
            <li>Cliquez sur <b>▶ Tester</b> : le mod se lance dans Minecraft.</li>
          </ol>
          <div className="doc-note warn">⚠ Un trait rouge sous le code = erreur. Le survoler explique quoi corriger, en français.</div>
        </> },
        { id: 'vars', title: 'Les mots déjà prêts : entity, player, target…', level: 1, keywords: DEV_VARIABLES.map((v) => v.name).join(' '), body: () => <>
          <table className="doc-table"><tbody>
            {DEV_VARIABLES.map((v) => <tr key={v.name}><td><code>{v.name}</code></td><td>{v.doc}</td></tr>)}
          </tbody></table>
          <div className="doc-note">💡 Les <b>paramètres</b> de votre carte sont aussi des variables (ex. un paramètre « points » s’utilise avec <code>points</code>).</div>
        </> },
        { id: 'kinds', title: 'Que doit faire le code selon le type de carte ?', level: 2, body: (lang, code) => <>
          <table className="doc-table"><tbody>
            <tr><td>⚡ Action</td><td>Fait quelque chose, ne renvoie rien.</td></tr>
            <tr><td>❓ Condition</td><td>Renvoie vrai ou faux : {code(C(lang, 'return health(entity) < 5;', 'return health(entity) < 5;', 'return health(entity) < 5'))}</td></tr>
            <tr><td>🔢 Valeur</td><td>Renvoie un nombre : {code(C(lang, 'return maxHealth(entity) - health(entity);', 'return maxHealth(entity) - health(entity);', 'return maxHealth(entity) - health(entity)'))}</td></tr>
            <tr><td>💬 Texte</td><td>Renvoie un texte : {code(C(lang, 'return "Chef " + nameOf(player);', 'return "Chef " + nameOf(player);', 'return "Chef " + nameOf(player)'))}</td></tr>
            <tr><td>⏱️ Minuterie</td><td>Répété à intervalle ; {C(lang, 'return false;', 'return false;', 'return False')} l’arrête.</td></tr>
            <tr><td>📣 Événement</td><td>S’exécute quand la carte est déclenchée, puis lance toutes les réactions « 📣 quand … ».</td></tr>
          </tbody></table>
        </> },
        { id: 'bridge', title: 'Voir son code en blocs (et l’inverse)', level: 1, keywords: 'blocs low-code no-code conversion traduire vue cote a cote', body: () => <>
          <p>En JavaScript et en Python, l’onglet du code a trois vues : <b>Code</b>, <b>Blocs</b> et <b>Les deux</b> (côte à côte). C’est le même programme : modifiez les blocs, le code change ; modifiez le code, les blocs changent.</p>
          <p>Ce qui n’a pas d’équivalent en blocs (une fonction à vous, une boucle « for … of »…) apparaît en <b>bloc gris 📝</b> : il reste exactement comme vous l’avez écrit, commentaires compris.</p>
          <p>Dans l’autre sens : sur une carte faite avec des blocs, le panneau de droite montre le code en Java, JavaScript ou Python, et « Continuer cette carte en … » la passe en code.</p>
        </> },
      ],
    },
    {
      id: 'syntax', title: '📖 Le langage', intro: 'Les notions de base, dans le langage choisi en haut.',
      topics: SYNTAX.map((s, i) => ({
        id: 'syn' + i, title: s.title, level: s.level, keywords: `${s.kw || ''} ${s.java} ${s.js} ${s.py}`,
        body: (lang, code) => <>{code(C(lang, s.java, s.js, s.py))}{s.note && <div className="doc-note">💡 {s.note}</div>}</>,
      })),
    },
    ...groups.map((g) => ({
      id: 'fn-' + g, title: g, intro: 'Fonctions de l’application (marchent sur toutes les versions de Minecraft).',
      topics: DEV_FUNCTIONS.filter((f) => f.group === g).map((f) => ({
        id: 'fn-' + f.name, title: f.name + '(…)', level: fnLevel(f.name), keywords: f.doc + ' ' + f.params.map((p) => p.name).join(' '),
        body: (lang: DevLanguage, code: (src: string) => ReactNode) => <>
          <p>{f.doc}</p>
          <p className="small muted"><code>{devSignature(f)}</code></p>
          {f.params.length > 0 && <table className="doc-table small"><tbody>
            {f.params.map((p) => <tr key={p.name}><td><code>{p.name}</code></td><td>{p.type === 'Entity' ? 'une entité (entity, player, target…)' : p.type === 'double' || p.type === 'int' ? 'un nombre' : p.type === 'boolean' ? 'vrai / faux' : p.type === 'Runnable' ? 'une action à faire plus tard' : 'un texte'}{p.mc ? ` — identifiant Minecraft entre guillemets (Ctrl+Espace dans les guillemets)` : ''}</td></tr>)}
          </tbody></table>}
          {code(exampleIn(lang, f.example))}
        </>,
      })),
    })),
    {
      id: 'debug', title: '🐞 Déboguer', intro: 'Trouver et corriger les problèmes.',
      topics: [
        { id: 'dbg-editor', title: 'Pendant l’écriture : les traits rouges', level: 1, body: () => <>
          <p>L’éditeur vérifie le code en continu : parenthèse oubliée, faute de frappe dans une fonction (« vouliez-vous dire … ? »), mauvais type, décalage Python…</p>
          <p>Le compteur en haut à droite indique le nombre d’erreurs. <b>Corrigez-les avant de tester</b> : sinon la carte ne fait rien (JavaScript / Python) ou le mod ne compile pas (Java).</p>
        </> },
        { id: 'dbg-log', title: 'Afficher des valeurs avec log(…)', level: 2, body: (lang, code) => <>
          <p><code>log</code> écrit dans la <b>Console</b> de l’application (bouton en bas à gauche) pendant un test :</p>
          {code(C(lang, 'log("vie = " + health(player));', 'log(`vie = ${health(player)}`);', 'log(f"vie = {health(player)}")'))}
          <p>Pour un message visible en jeu, utilisez <code>sendMessage(player, …)</code>.</p>
        </> },
        { id: 'dbg-compile', title: 'À la compilation : « Carte X, ligne N »', level: 2, body: () => <>
          <p>Si Minecraft refuse le code (rare : l’éditeur attrape presque tout), la console affiche <b>⚠ Carte « nom », ligne N de votre code</b> avec l’explication en français.</p>
        </> },
        { id: 'dbg-game', title: 'En jeu : le jeu ne plante pas', level: 2, body: (lang, code) => <>
          <p>Les fonctions de l’application ne plantent pas si une entité est absente (elles ne font simplement rien). Mais si le code rencontre quand même un problème pendant la partie (valeur vide utilisée en Java libre, fonction qui s’appelle sans fin…), le jeu <b>continue</b> : le joueur reçoit un message</p>
          <pre className="doc-code">⚠ Carte « soin de zone », ligne 4 : quelque chose est vide (null) …</pre>
          <p>Le reste de la carte est ignoré cette fois. Le détail est aussi dans la console. Bonne habitude : testez qu’une entité existe avant de vous en servir :</p>
          {code(C(lang, 'if (exists(target)) damage(target, 4);', 'if (exists(target)) damage(target, 4);', 'if exists(target):\n    damage(target, 4)'))}
        </> },
        { id: 'dbg-common', title: 'Erreurs fréquentes', level: 2, body: () => <table className="doc-table"><tbody>
          <tr><td>« point-virgule manquant »</td><td>Java / JavaScript : ajoutez <code>;</code> en fin de ligne.</td></tr>
          <tr><td>« bloc non indenté »</td><td>Python : décalez de 4 espaces les lignes sous un <code>if …:</code> ou <code>for …:</code>.</td></tr>
          <tr><td>« fonction inconnue »</td><td>Faute de frappe : l’éditeur propose le bon nom.</td></tr>
          <tr><td>« vide (null) »</td><td><code>player</code> ou <code>target</code> n’existe pas pour cet événement : testez <code>exists(…)</code>.</td></tr>
          <tr><td>Rien ne se passe</td><td>La carte est-elle bien glissée sous un événement dans les blocs ? Ajoutez un <code>log(…)</code> pour vérifier.</td></tr>
        </tbody></table> },
      ],
    },
    {
      id: 'limits', title: '⚠ Limites', intro: 'Ce qui n’est pas possible (pour que le code marche partout).',
      topics: [
        { id: 'lim-api', title: 'Seulement les fonctions de l’application', level: 2, body: () => <p>En JavaScript et Python, seules les fonctions listées ici (et quelques classiques : <code>round</code>, <code>max</code>, <code>str</code>, <code>len</code>, <code>Math.…</code>) sont disponibles : pas de <code>import</code>, pas de bibliothèques.</p> },
        { id: 'lim-lists', title: 'Pas de listes ni de dictionnaires', level: 2, body: () => <p>Les <code>[1, 2]</code> et <code>{'{ … }'}</code> ne sont pas traduits. Utilisez les <b>variables du projet</b> (bouton 📦 Variables) et <code>getNumber</code> / <code>setNumber</code>.</p> },
        { id: 'lim-scope', title: 'Une variable créée dans un « si » n’existe pas après', level: 2, body: (lang, code) => <>
          <p>Créez-la avant :</p>
          {code(C(lang, 'double bonus = 0;\nif (chance(50)) bonus = 5;\nheal(player, bonus);', 'let bonus = 0;\nif (chance(50)) bonus = 5;\nheal(player, bonus);', 'bonus = 0\nif chance(50):\n    bonus = 5\nheal(player, bonus)'))}
        </> },
        { id: 'lim-java', title: 'Java libre : puissant mais à vos risques', level: 3, body: () => <p>En Java, tout le langage est accepté (y compris l’API de Minecraft via <code>world</code>) : le code peut alors ne pas compiler sur toutes les versions. Les mods contenant du Java libre sont signalés dans le store.</p> },
      ],
    },
  ];
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

interface Props {
  /** Langage affiché au départ (celui de la carte dans l'IDE) */
  language?: DevLanguage;
  /** Insérer un exemple dans l'éditeur (IDE uniquement) */
  onInsert?: (code: string) => void;
  onClose?: () => void;
}

export default function DevDocs({ language = 'python', onInsert, onClose }: Props) {
  const categories = useMemo(buildCategories, []);
  const [lang, setLang] = useState<DevLanguage>(language);
  const [q, setQ] = useState('');
  const [level, setLevel] = useState<DocLevel | 0>(0);
  const [copied, setCopied] = useState('');

  const code = (src: string) => (
    <div className="doc-code-wrap">
      <pre className="doc-code">{src}</pre>
      <div className="doc-code-btns">
        <button className="btn btn-sm" title="Copier" onClick={() => { navigator.clipboard?.writeText(src).catch(() => {}); setCopied(src); setTimeout(() => setCopied(''), 1200); }}><Copy size={13} /> {copied === src ? 'Copié !' : 'Copier'}</button>
        {onInsert && <button className="btn btn-sm btn-primary" title="Insérer à la place du curseur" onClick={() => onInsert(src)}><CornerDownLeft size={13} /> Insérer</button>}
      </div>
    </div>
  );

  const nq = norm(q.trim());
  // chaque mot cherché doit apparaître (« soigner » trouve « soigne » : on retire la terminaison)
  const words = nq.split(/\s+/).filter(Boolean).map((w) => (w.length > 4 ? w.replace(/(er|ez|es|e|s)$/, '') : w));
  const match = (t: Topic, c: Category) => { const hay = norm(`${t.title} ${t.keywords || ''} ${c.title}`); return words.every((w) => hay.includes(w)); };
  const shown = categories.map((c) => ({
    ...c,
    topics: c.topics.filter((t) => (!level || t.level === level) && (!nq || match(t, c))),
  })).filter((c) => c.topics.length);

  return (
    <div className="docs">
      <div className="dict-head">
        <strong>📚 Documentation développeur</strong>
        {onClose && <button className="btn btn-sm btn-ghost" onClick={onClose} title="Fermer"><X size={14} /></button>}
      </div>
      <div className="docs-bar">
        <div className="dict-search"><Search size={14} /><input placeholder="Chercher (ex. soigner, boucle, texte…)" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="dict-chips">
          {LANGS.map((l) => <button key={l.id} className={`chip ${lang === l.id ? 'active' : ''}`} onClick={() => setLang(l.id)}>{l.label}</button>)}
        </div>
        <div className="dict-chips">
          <button className={`chip ${level === 0 ? 'active' : ''}`} onClick={() => setLevel(0)}>Tous niveaux</button>
          {([1, 2, 3] as DocLevel[]).map((l) => <button key={l} className={`chip ${level === l ? 'active' : ''}`} title={LEVELS[l].help} onClick={() => setLevel(l)}>{LEVELS[l].dot} {LEVELS[l].label}</button>)}
        </div>
      </div>
      <div className="docs-list">
        {shown.length === 0 && <p className="muted small dict-hint">Aucun sujet trouvé.</p>}
        {shown.map((c) => (
          <details key={c.id} className="doc-cat" open={!!nq || c.id === 'start'}>
            <summary><span>{c.title}</span><span className="muted small">{c.topics.length}</span></summary>
            {c.intro && <p className="muted small doc-intro">{c.intro}</p>}
            {c.topics.map((t) => (
              <details key={t.id} className="doc-topic" open={!!nq && c.topics.length <= 3}>
                <summary><span>{t.title}</span><LevelBadge level={t.level} /></summary>
                <div className="doc-body">{t.body(lang, code)}</div>
              </details>
            ))}
          </details>
        ))}
      </div>
    </div>
  );
}
