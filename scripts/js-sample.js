// Exemple complet de carte en JavaScript (tests du traducteur et compilation)
let rayon = 8;
let total = 0;
const titre = `Zone de ${nameOf(player)}`;
for (const e of entitiesNear("*", rayon)) {
  if (isPlayer(e) && health(e) < maxHealth(e)) {
    heal(e, points);
    total++;
  } else if (isType(e, "minecraft:zombie")) {
    damage(e, 4);
  }
}
for (let i = 0; i < 3; i++) particles(player, "minecraft:heart");
let de = random(1, 6);
while (de > 3) { de -= 1; }
if (de === 3 || chance(10)) give(player, "minecraft:diamond", de);
sendMessage(player, titre + " : " + total + " soigné(s), dé = " + de);
broadcast("moitié : " + Math.round(total / 2));
console.log("fin", total, exists(target));
later(20, () => { showTitle(player, "Terminé"); });
let nom = "Alex";
if (nom.toUpperCase().includes("AL")) setText("équipe", nom.substring(0, 2));
setNumber("score", getNumber("score") + bonus(2));
addEffect(player, effet, 5, 2);
function bonus(x) {
  return x * 10;
}
function annonce(texte) {
  broadcast(">> " + texte);
}
annonce("ok");
