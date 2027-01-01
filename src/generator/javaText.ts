// Texte venant de l'utilisateur (ou d'un projet téléchargé) placé dans un commentaire Java.
// Trois pièges :
//  - « * / » (sans espace) ferme un commentaire de bloc → la suite deviendrait du code ;
//  - un retour à la ligne termine un commentaire « // » ;
//  - Java remplace les séquences « barre oblique inverse + u + 4 chiffres » AVANT de lire le code : elles
//    recréeraient les deux pièges précédents (« */ », retour à la ligne). Doubler chaque barre oblique inverse les neutralise.
export function javaComment(s: unknown): string {
  return String(s ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\*\//g, '* /')
    .replace(/[\r\n\u2028\u2029\u0085]+/g, ' ');
}
