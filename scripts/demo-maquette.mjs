// Ajoute la formation de démonstration de la maquette « Bien communiquer en équipe »
// au compte formateur indiqué (par défaut formateur@formalive.app).
// Usage : node scripts/demo-maquette.mjs [email-du-formateur]
import { PrismaClient } from "@prisma/client";

const email = process.argv[2] ?? "formateur@formalive.app";
const prisma = new PrismaClient();

// Format du contenu : paragraphe d'introduction, puis une ligne « - » par point clé
const DIAPOS = [
  { titre: "Bien communiquer en équipe", contenu: "Former, échanger, progresser ensemble", image: "/images/formatrice.jpg", mesurer: false },
  { titre: "Au programme", contenu: "- Pourquoi communiquer\n- Les clés du dialogue\n- Mettre en pratique" },
  {
    titre: "Une communication efficace",
    contenu: "Des équipes plus fortes, des projets qui avancent\n- Écouter activement\n- Exprimer clairement\n- Avancer ensemble",
    image: "/images/slide-equipe.jpg",
    notes: "Insister sur les exemples concrets\nPoser une question à la salle\nFaire le lien avec la prochaine partie",
  },
  { titre: "Les clés du dialogue", contenu: "- Confiance\n- Respect\n- Coopération", image: "/images/slide-galets.jpg" },
  { titre: "L'écoute active", contenu: "Écouter pour comprendre, pas pour répondre\n- Reformuler\n- Questionner\n- Valider" },
  { titre: "Exprimer clairement", contenu: "Un message, une idée\n- Être précis\n- Parler en « je »\n- Vérifier la compréhension" },
  { titre: "Le feedback régulier", contenu: "- Factuel\n- Bienveillant\n- Orienté solution" },
  { titre: "Les pièges à éviter", contenu: "- Interrompre\n- Supposer\n- Généraliser" },
  { titre: "Communiquer à distance", contenu: "- Choisir le bon canal\n- Caméra allumée quand c'est possible\n- Synthétiser par écrit" },
  { titre: "Cas pratique", contenu: "Par groupes de trois : rejouez une situation récente de malentendu." },
  { titre: "À retenir", contenu: "- Écouter activement\n- Exprimer clairement\n- Avancer ensemble" },
  { titre: "Merci !", contenu: "Partagez votre retour : il fait avancer la formation.", mesurer: false },
];

try {
  const formateur = await prisma.utilisateurs.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
  });
  if (!formateur) throw new Error(`Aucun compte ${email}. Lancez d'abord scripts/set-password.mjs.`);

  const titre = "Bien communiquer en équipe";
  const exists = await prisma.formations.findFirst({ where: { titre, formateur_id: formateur.id } });
  if (exists) {
    console.log("La formation de démonstration existe déjà.");
    process.exit(0);
  }

  const f = await prisma.formations.create({
    data: {
      formateur_id: formateur.id,
      titre,
      description: "Formation de démonstration reprise de la maquette FormaLive.",
      public_vise: "Équipes projet",
      duree_minutes: 90,
      statut: "publiee",
      diapos: {
        create: DIAPOS.map((d, i) => ({
          ordre: i + 1,
          type: "creee",
          titre: d.titre,
          contenu: d.contenu,
          image_url: d.image ?? null,
          notes_formateur: d.notes ?? null,
          mesurer_comprehension: d.mesurer !== false,
        })),
      },
    },
  });

  const q = (enonce, choix) => ({
    create: [{
      ordre: 1,
      enonce,
      activite_choix: { create: choix.map(([libelle, est_correct], j) => ({ ordre: j + 1, libelle, est_correct })) },
    }],
  });

  await prisma.activites.create({
    data: {
      formateur_id: formateur.id, formation_id: f.id, type: "flash",
      titre: "La clé d'une bonne communication", duree_secondes: 60,
      activite_questions: q("Quelle est selon vous la clé d'une bonne communication ?", [
        ["Écoute active", false], ["Clarté du message", false], ["Empathie", false], ["Feedback régulier", false],
      ]),
    },
  });
  await prisma.activites.create({
    data: {
      formateur_id: formateur.id, formation_id: f.id, type: "vrai_faux",
      titre: "Écouter, c'est attendre son tour", duree_secondes: 30,
      activite_questions: q("Écouter activement, c'est attendre son tour pour parler.", [["Vrai", false], ["Faux", true]]),
    },
  });
  await prisma.activites.create({
    data: {
      formateur_id: formateur.id, formation_id: f.id, type: "ouverte",
      titre: "Une habitude à adopter",
      activite_questions: { create: [{ ordre: 1, enonce: "Quelle habitude allez-vous adopter dès demain ?" }] },
    },
  });

  console.log(`Formation « ${titre} » créée (${DIAPOS.length} diapos, 3 activités).`);
} finally {
  await prisma.$disconnect();
}
