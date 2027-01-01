# Exemple complet de carte en Python (tests du traducteur et compilation)
rayon = 8
total = 0
titre = f"Zone de {nameOf(player)}"
for e in entitiesNear("*", rayon):
    if isPlayer(e) and health(e) < maxHealth(e):
        heal(e, points)
        total += 1
    elif isType(e, "minecraft:zombie"):
        damage(e, 4)
    else:
        pass

for i in range(3):
    particles(player, "minecraft:heart")
for i in range(10, 0, -2):
    if i == 4:
        break
    log("compte " + str(i))

de = random(1, 6)
while de > 3:
    de -= 1
if de == 3 or chance(10):
    give(player, "minecraft:diamond", de)
if 0 < de <= 6 and not isSneaking(player):
    sendMessage(player, titre + " : " + str(total) + " soigné(s), dé = " + str(de))
broadcast("moitié : " + str(total // 2) + " / " + str(round(total / 2)) + " / " + str(2 ** 3))
print("fin", total, exists(target))
later(20, lambda: showTitle(player, "Terminé"))
nom = "Alex"
if "AL" in nom.upper():
    setText("équipe", nom.lower())
setNumber("score", getNumber("score") + bonus(2))
addEffect(player, effet, 5, 2)
message_final = "gros" if total > 5 else "petit"
if target is not None:
    damage(target, len(nom))

def bonus(x):
    return x * 10

def annonce(texte):
    broadcast(">> " + texte)

annonce(message_final)
