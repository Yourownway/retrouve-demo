// Reconnaissance d'image : compare la photo de l'objet à des morceaux de la scène.
// Tout se calcule sur l'appareil. Seuls la bibliothèque et le modèle sont chargés du web.

const BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODELE = 'https://storage.googleapis.com/mediapipe-models/image_embedder/mobilenet_v3_small/float32/1/mobilenet_v3_small.tflite';
const COTE = 224; // taille d'image attendue par le modèle

let chargement = null;

export function chargerModele() {
  if (!chargement) {
    chargement = (async () => {
      const { FilesetResolver, ImageEmbedder } = await import(`${BASE}/vision_bundle.mjs`);
      const fichiers = await FilesetResolver.forVisionTasks(`${BASE}/wasm`);
      // On télécharge le modèle nous-mêmes : ainsi un échec est signalé au lieu de bloquer.
      const reponse = await fetch(MODELE, { signal: AbortSignal.timeout(180000) });
      if (!reponse.ok) throw new Error(`modèle introuvable (${reponse.status})`);
      const modele = await ImageEmbedder.createFromOptions(fichiers, {
        baseOptions: { modelAssetBuffer: new Uint8Array(await reponse.arrayBuffer()), delegate: 'CPU' },
        runningMode: 'IMAGE',
        l2Normalize: true,
      });
      return { modele, comparer: ImageEmbedder.cosineSimilarity };
    })().catch((erreur) => {
      chargement = null; // permet de réessayer
      throw erreur;
    });
  }
  return chargement;
}

function toile(largeur, hauteur) {
  const c = document.createElement('canvas');
  c.width = largeur;
  c.height = hauteur;
  return c;
}

const vignette = toile(COTE, COTE);
const pinceau = vignette.getContext('2d');

function empreinte(modele, source, x, y, cote) {
  pinceau.drawImage(source, x, y, cote, cote, 0, 0, COTE, COTE);
  return modele.embed(vignette).embeddings[0];
}

function couleurMoyenne(image) {
  const c = toile(1, 1);
  const p = c.getContext('2d', { willReadFrequently: true });
  p.drawImage(image, 0, 0, 1, 1);
  const [r, v, b] = p.getImageData(0, 0, 1, 1).data;
  return `rgb(${r}, ${v}, ${b})`;
}

// L'objet peut être retrouvé tourné : on calcule une empreinte tous les 45 degrés.
export async function preparerReference(imageCarree) {
  const { modele } = await chargerModele();
  const fond = couleurMoyenne(imageCarree);
  const empreintes = [];
  for (let angle = 0; angle < 360; angle += 45) {
    pinceau.fillStyle = fond;
    pinceau.fillRect(0, 0, COTE, COTE);
    pinceau.save();
    pinceau.translate(COTE / 2, COTE / 2);
    pinceau.rotate((angle * Math.PI) / 180);
    pinceau.drawImage(imageCarree, -COTE / 2, -COTE / 2, COTE, COTE);
    pinceau.restore();
    empreintes.push(modele.embed(vignette).embeddings[0]);
  }
  return empreintes;
}

// Carrés de plusieurs tailles qui se chevauchent à moitié et couvrent toute l'image.
export function fenetres(largeur, hauteur) {
  const petitCote = Math.min(largeur, hauteur);
  const liste = [];
  for (const part of [0.9, 0.6, 0.42, 0.28, 0.19]) {
    const cote = Math.round(petitCote * part);
    const pas = cote / 2;
    const colonnes = Math.ceil((largeur - cote) / pas) + 1;
    const lignes = Math.ceil((hauteur - cote) / pas) + 1;
    for (let l = 0; l < lignes; l++) {
      for (let c = 0; c < colonnes; c++) {
        liste.push({
          x: colonnes === 1 ? 0 : (c * (largeur - cote)) / (colonnes - 1),
          y: lignes === 1 ? 0 : (l * (hauteur - cote)) / (lignes - 1),
          cote,
        });
      }
    }
  }
  return liste;
}

// Rend la main au navigateur pour que l'écran reste réactif.
function souffler() {
  return new Promise((suite) => {
    const canal = new MessageChannel();
    canal.port1.onmessage = () => { canal.port1.close(); suite(); };
    canal.port2.postMessage(null);
  });
}

/**
 * Cherche la zone de `scene` qui ressemble le plus à l'objet.
 * `refus` : empreintes des zones que l'utilisateur a rejetées.
 * Retourne { x, y, cote, score, empreinte }, ou null si annulé ou tout est refusé.
 */
export async function chercher(scene, reference, refus, estAnnule, surProgression) {
  const { modele, comparer } = await chargerModele();
  const maximum = (liste, e) => liste.reduce((m, autre) => Math.max(m, comparer(autre, e)), -1);
  let meilleur = null;
  let compteur = 0;

  async function examiner(f) {
    const e = empreinte(modele, scene, f.x, f.y, f.cote);
    const score = maximum(reference, e);
    const rejet = refus.length ? maximum(refus, e) : -1;
    const refuse = rejet > 0.9 || rejet > score;
    if (!refuse && (!meilleur || score > meilleur.score)) {
      meilleur = { ...f, score, empreinte: e };
    }
    if (++compteur % 4 === 0) await souffler();
  }

  const toutes = fenetres(scene.width, scene.height);
  for (const [i, f] of toutes.entries()) {
    if (estAnnule()) return null;
    await examiner(f);
    if (surProgression && i % 12 === 0) surProgression(i / toutes.length);
  }
  if (!meilleur) return null;

  // Affinage : on ajuste la taille et la position autour de la meilleure zone.
  const depart = meilleur;
  const petitCote = Math.min(scene.width, scene.height);
  for (const echelle of [0.75, 1, 1.25]) {
    const cote = Math.min(petitCote, depart.cote * echelle);
    for (const dx of [-0.18, 0, 0.18]) {
      for (const dy of [-0.18, 0, 0.18]) {
        if (estAnnule()) return null;
        const cx = depart.x + depart.cote * (0.5 + dx);
        const cy = depart.y + depart.cote * (0.5 + dy);
        await examiner({
          x: Math.max(0, Math.min(scene.width - cote, cx - cote / 2)),
          y: Math.max(0, Math.min(scene.height - cote, cy - cote / 2)),
          cote,
        });
      }
    }
  }
  return meilleur;
}
