// Vraies fonctions : photo de l'objet, liste, caméra, photo de la pièce, dernier endroit vu.
// Reprend retrouve/app.js, adapté aux écrans du site.
// $, creer, icone, aller, afficher et prevenir viennent du script de index.html.
import { chargerModele, preparerReference, chercher } from './recherche.js?v=0.4.3';

const CLE_OBJETS = 'retrouve.objets';
const CLE_EXIGENCE = 'retrouve.exigence';

let objets = lire(CLE_OBJETS, []);
if (!Array.isArray(objets)) objets = [];
let courant = null;      // objet recherché
let reference = null;    // empreintes de l'objet recherché
let refus = [];          // zones rejetées par l'utilisateur
let trouve = null;       // dernier résultat : { image, resultat }
let flux = null;         // flux de la caméra
let tour = 0;            // change à chaque arrêt : annule le travail en cours
let photo = null;        // image choisie
let selection = null;    // cadre tracé autour de l'objet

function lire(cle, defaut) {
  try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch { return defaut; }
}
function ecrire(cle, valeur) {
  try { localStorage.setItem(cle, JSON.stringify(valeur)); return true; } catch { return false; }
}

function toile(largeur, hauteur) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(largeur));
  c.height = Math.max(1, Math.round(hauteur));
  return c;
}

// Copie réduite d'une image ou d'une vidéo, pour limiter les calculs.
function reduire(source, largeur, hauteur, maximum) {
  const k = Math.min(1, maximum / Math.max(largeur, hauteur));
  const c = toile(largeur * k, hauteur * k);
  c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
  return c;
}

async function lireImage(fichier, maximum) {
  const bitmap = await createImageBitmap(fichier, { imageOrientation: 'from-image' });
  const c = reduire(bitmap, bitmap.width, bitmap.height, maximum);
  bitmap.close();
  return c;
}

/* ---------- Mes objets ---------- */

function quand(date) {
  const jour = (d) => new Date(d).setHours(0, 0, 0, 0);
  const ecart = Math.round((jour(Date.now()) - jour(date)) / 86400000);
  if (ecart <= 0) return 'Vu aujourd’hui';
  if (ecart === 1) return 'Vu hier';
  return `Vu le ${new Date(date).toLocaleDateString('fr-FR')}`;
}

function afficherListe() {
  $('mes-objets').replaceChildren(...objets.map((objet) => {
    const li = creer('li', '', 'ligne-objet');
    const b = creer('button', '', 'rangee');
    b.type = 'button';
    b.dataset.aller = `scan-${objet.id}`;
    const image = creer('img');
    Object.assign(image, { src: objet.image, alt: '', width: 48, height: 48 });
    const texte = creer('span');
    texte.append(creer('strong', objet.nom), creer('small', objet.vu
      ? [quand(objet.vu), objet.lieu].filter(Boolean).join(', ')
      : 'Pas encore localisé'));
    b.append(image, texte, icone('suite', 22));
    const supprimer = creer('button', 'Supprimer', 'lien');
    supprimer.type = 'button';
    supprimer.setAttribute('aria-label', `Supprimer ${objet.nom}`);
    supprimer.addEventListener('click', () => {
      if (!confirm(`Supprimer « ${objet.nom} » ?`)) return;
      objets = objets.filter((o) => o.id !== objet.id);
      if (courant?.id === objet.id) { courant = null; trouve = null; }
      ecrire(CLE_OBJETS, objets);
      afficherListe();
      $('titre-objets').focus();
    });
    li.append(b, supprimer);
    return li;
  }));
  $('aucun-objet').hidden = objets.length > 0;
}

/* ---------- Photo de l'objet ---------- */

function nouvelObjet() {
  photo = null;
  selection = null;
  $('nom').value = '';
  $('apercu').hidden = true;
  $('apercu-vide').hidden = false;
  $('reglage-cadre').hidden = true;
  $('erreur-photo').textContent = '';
  $('lancer').disabled = true;
}

function dessinerApercu() {
  const c = $('apercu');
  const p = c.getContext('2d');
  p.drawImage(photo, 0, 0);
  const { x, y, l, h } = selection;
  p.fillStyle = 'rgba(20, 27, 60, .6)';
  p.beginPath();
  p.rect(0, 0, c.width, c.height);
  p.rect(x, y, l, h);
  p.fill('evenodd');
  p.strokeStyle = '#FFC247';
  p.lineWidth = Math.max(3, c.width / 120);
  p.strokeRect(x, y, l, h);
}

// Cadre centré : sert au départ, et de solution sans glisser le doigt.
function cadrer(part) {
  selection = { x: photo.width * (1 - part) / 2, y: photo.height * (1 - part) / 2, l: photo.width * part, h: photo.height * part };
  dessinerApercu();
}

async function choisirPhoto(evenement) {
  const fichier = evenement.target.files[0];
  evenement.target.value = '';
  if (!fichier) return;
  try {
    photo = await lireImage(fichier, 900);
  } catch {
    $('erreur-photo').textContent = 'Cette image n’a pas pu être lue. Essayez un fichier JPEG ou PNG.';
    return;
  }
  const c = $('apercu');
  c.width = photo.width;
  c.height = photo.height;
  c.hidden = false;
  $('apercu-vide').hidden = true;
  $('reglage-cadre').hidden = false;
  $('taille-cadre').value = 80;
  $('erreur-photo').textContent = '';
  $('lancer').disabled = false;
  cadrer(0.8);
  chargerModele().catch(() => {}); // préchargement ; l'erreur sera affichée à la recherche
}

function suivreCadre() {
  const c = $('apercu');
  let depart = null;
  const point = (e) => {
    const r = c.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(c.width, ((e.clientX - r.left) * c.width) / r.width)),
      y: Math.max(0, Math.min(c.height, ((e.clientY - r.top) * c.height) / r.height)),
    };
  };
  c.addEventListener('pointerdown', (e) => { depart = point(e); c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointermove', (e) => {
    if (!depart) return;
    const p = point(e);
    const l = Math.abs(p.x - depart.x);
    const h = Math.abs(p.y - depart.y);
    if (l < 24 || h < 24) return; // un simple toucher ne change rien
    selection = { x: Math.min(p.x, depart.x), y: Math.min(p.y, depart.y), l, h };
    dessinerApercu();
  });
  for (const fin of ['pointerup', 'pointercancel']) c.addEventListener(fin, () => { depart = null; });
}

// Découpe un carré centré sur le cadre : c'est ce que le modèle comparera.
function decouperObjet() {
  const { x, y, l, h } = selection;
  const cote = Math.max(l, h);
  const c = toile(320, 320);
  const p = c.getContext('2d');
  // Fond de la couleur moyenne, au cas où le carré dépasse de la photo.
  const moyenne = toile(1, 1).getContext('2d', { willReadFrequently: true });
  moyenne.drawImage(photo, x, y, l, h, 0, 0, 1, 1);
  const [r, v, b] = moyenne.getImageData(0, 0, 1, 1).data;
  p.fillStyle = `rgb(${r}, ${v}, ${b})`;
  p.fillRect(0, 0, 320, 320);
  p.drawImage(photo, x + l / 2 - cote / 2, y + h / 2 - cote / 2, cote, cote, 0, 0, 320, 320);
  return c;
}

function enregistrerEtChercher() {
  if (!photo) return;
  const objet = {
    id: Date.now().toString(36),
    nom: $('nom').value.trim() || 'Objet sans nom',
    image: decouperObjet().toDataURL('image/jpeg', 0.85),
    vu: null,
    lieu: '',
  };
  objets = [objet, ...objets];
  if (!ecrire(CLE_OBJETS, objets)) prevenir('Cet objet sera oublié à la fermeture de la page.', 'Mémoire pleine ou bloquée');
  aller(`scan-${objet.id}`);
}

/* ---------- Recherche ---------- */

function couper() {
  tour++;
  if (flux) for (const piste of flux.getTracks()) piste.stop();
  flux = null;
  $('video').srcObject = null;
}

const dire = (texte) => { $('etat').textContent = texte; };
const avancement = (texte) => { $('avancement').textContent = texte; };
const seuil = () => Number($('exigence').value) / 100;

function proposerReprise(texte) {
  $('relancer').hidden = false;
  $('relancer').textContent = texte;
}

function chargerVignette(source) {
  return new Promise((ok, echec) => {
    const image = new Image();
    image.onload = () => ok(image);
    image.onerror = echec;
    image.src = source;
  });
}

async function ouvrirRecherche(objet) {
  // Un autre objet : l'ancien résultat ne doit jamais pouvoir être confirmé sur lui.
  if (courant?.id !== objet.id) { reference = null; refus = []; trouve = null; }
  courant = objet;
  couper();
  const monTour = tour;
  $('titre-scan').textContent = objet.nom;
  $('ressemblance').value = 0;
  $('relancer').hidden = true;
  $('fichier-scene').disabled = true;
  avancement('');
  try {
    if (!reference) {
      dire('Préparation de la reconnaissance… Le premier chargement peut prendre un moment.');
      const empreintes = await preparerReference(await chargerVignette(objet.image));
      if (monTour !== tour) return;
      reference = empreintes;
    }
  } catch (erreur) {
    console.warn(erreur);
    if (monTour !== tour) return;
    dire('La reconnaissance n’a pas pu démarrer. Réessayez, ou vérifiez la connexion Internet.');
    proposerReprise('Réessayer');
    return;
  }
  $('fichier-scene').disabled = false;
  await suivreCamera(monTour);
}

async function suivreCamera(monTour) {
  const video = $('video');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('caméra indisponible');
    dire('Ouverture de la caméra…');
    const nouveau = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    if (monTour !== tour) { nouveau.getTracks().forEach((p) => p.stop()); return; }
    flux = nouveau;
    video.srcObject = flux;
    await video.play();
  } catch (erreur) {
    console.warn(erreur);
    if (monTour !== tour) return;
    dire('Caméra indisponible ou refusée. Autorisez-la, ou analysez une photo de la pièce.');
    proposerReprise('Réessayer la caméra');
    return;
  }
  dire('Balayez lentement la pièce.');
  try {
    while (monTour === tour) {
      if (!video.videoWidth) { await new Promise((r) => setTimeout(r, 100)); continue; }
      const image = reduire(video, video.videoWidth, video.videoHeight, 720);
      const resultat = await chercher(image, reference, refus, () => monTour !== tour,
        (part) => avancement(`${Math.round(part * 100)} %`));
      if (monTour !== tour) return;
      $('ressemblance').value = resultat ? resultat.score : 0;
      if (resultat && resultat.score >= seuil()) {
        navigator.vibrate?.(200);
        conclure(image, resultat);
        return;
      }
    }
  } catch (erreur) {
    console.warn(erreur);
    if (monTour === tour) dire('L’analyse a échoué. Revenez à l’accueil et recommencez.');
  }
}

async function analyserPhoto(evenement) {
  const fichier = evenement.target.files[0];
  evenement.target.value = '';
  if (!fichier || !reference) return;
  couper();
  const monTour = tour;
  proposerReprise('Revenir à la caméra');
  dire('Analyse de la photo…');
  try {
    const image = await lireImage(fichier, 1100);
    const resultat = await chercher(image, reference, refus, () => monTour !== tour,
      (part) => avancement(`${Math.round(part * 100)} %`));
    if (monTour !== tour) return;
    avancement('');
    if (!resultat) { dire('Aucune autre zone à proposer sur cette photo.'); return; }
    conclure(image, resultat);
  } catch (erreur) {
    console.warn(erreur);
    if (monTour === tour) dire('Cette photo n’a pas pu être analysée.');
  }
}

/* ---------- Résultat ---------- */

function decrirePosition({ x, y, cote }, largeur, hauteur) {
  const colonne = ['à gauche', 'au centre', 'à droite'][Math.min(2, Math.floor(((x + cote / 2) / largeur) * 3))];
  const rangee = ['en haut', 'au milieu', 'en bas'][Math.min(2, Math.floor(((y + cote / 2) / hauteur) * 3))];
  if (rangee === 'au milieu' && colonne === 'au centre') return 'au centre de l’image';
  return `${rangee} ${colonne} de l’image`;
}

function conclure(image, resultat) {
  trouve = { image, resultat };
  aller('trouve');
}

function afficherTrouve() {
  const { image, resultat } = trouve;
  const c = $('trouvaille');
  c.width = image.width;
  c.height = image.height;
  const p = c.getContext('2d');
  p.drawImage(image, 0, 0);
  const trait = Math.max(4, image.width / 90);
  for (const [couleur, epaisseur] of [['#141B3C', trait * 2], ['#FFC247', trait]]) {
    p.strokeStyle = couleur;
    p.lineWidth = epaisseur;
    p.strokeRect(resultat.x, resultat.y, resultat.cote, resultat.cote);
  }
  const sur = resultat.score >= seuil();
  $('titre-trouve').textContent = sur ? 'Trouvé !' : 'Peut-être ici ?';
  $('position').textContent =
    `${sur ? 'Cela ressemble à' : 'La zone la plus proche de'} « ${courant.nom} » : ${decrirePosition(resultat, image.width, image.height)}.`;
  const niveau = resultat.score >= 0.7 ? 'forte' : sur ? 'moyenne, à vérifier' : 'faible';
  $('niveau').textContent = `Ressemblance ${niveau} (${Math.max(0, Math.round(resultat.score * 100))} %)`;
  $('piece-vue').value = courant.lieu || '';
}

function confirmerTrouve() {
  courant.vu = Date.now();
  courant.lieu = $('piece-vue').value.trim();
  refus = [];
  trouve = null;
  const garde = ecrire(CLE_OBJETS, objets);
  prevenir(garde ? 'Le dernier endroit vu est noté dans « Mes objets ».' : 'Cet endroit sera oublié à la fermeture de la page.', garde ? 'Endroit enregistré' : 'Mémoire pleine ou bloquée');
  aller('accueil');
}

/* ---------- Branchements ---------- */

addEventListener('ecran', ({ detail: { ecran, id } }) => {
  couper();
  if (ecran === 'accueil') afficherListe();
  if (ecran === 'photo') nouvelObjet();
  if (ecran === 'scan') {
    const objet = objets.find((o) => o.id === id);
    if (objet) ouvrirRecherche(objet); else location.replace('#accueil');
  }
  if (ecran === 'trouve') { if (trouve) afficherTrouve(); else location.replace('#accueil'); }
});

$('fichier-appareil').addEventListener('change', choisirPhoto);
$('fichier-galerie').addEventListener('change', choisirPhoto);
$('fichier-scene').addEventListener('change', analyserPhoto);
$('taille-cadre').addEventListener('input', (e) => cadrer(Number(e.target.value) / 100));
$('lancer').addEventListener('click', enregistrerEtChercher);
$('relancer').addEventListener('click', () => ouvrirRecherche(courant));
$('confirmer-trouve').addEventListener('click', confirmerTrouve);
$('retour-scan').addEventListener('click', () => aller(`scan-${courant.id}`));
$('continuer-scan').addEventListener('click', () => {
  refus.push(trouve.resultat.empreinte);
  aller(`scan-${courant.id}`);
});

function afficherExigence() { $('exigence-valeur').textContent = `${$('exigence').value} %`; }
$('exigence').value = lire(CLE_EXIGENCE, 55);
$('exigence').addEventListener('input', () => {
  afficherExigence();
  ecrire(CLE_EXIGENCE, Number($('exigence').value));
});
afficherExigence();
suivreCadre();

// La caméra s'éteint quand la page passe en arrière-plan.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && flux) {
    couper();
    avancement('');
    dire('Recherche en pause.');
    proposerReprise('Reprendre');
  }
});

afficher(); // l'écran demandé par l'adresse, maintenant que les vraies fonctions sont prêtes
