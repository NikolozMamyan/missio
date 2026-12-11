window.Missio = window.Missio || {};

(function (M) {
  'use strict';

  M.TODAY = 'Aujourd’hui';

  M.palette = ['#4B3FE0', '#0E8F7E', '#E07B2E', '#D6457A', '#2F7DE1'];
  M.stagePalette = ['#E07B2E', '#D6457A', '#2F7DE1', '#C79A00', '#7A4FE0', '#0E8F7E'];
  M.avatarPalette = [
    { bg: '#C9F0E6', fg: '#0B4A3F' }, { bg: '#FFD6E5', fg: '#6B1235' }, { bg: '#D9E8FF', fg: '#123A75' },
    { bg: '#FCE3C0', fg: '#5E3A00' }, { bg: '#E9E3FF', fg: '#35207A' }
  ];
  M.roleDefs = [
    { id: 'member', label: 'Membre', hint: 'Peut créer, attribuer et terminer des tâches.' },
    { id: 'admin', label: 'Admin', hint: 'Gère aussi les projets, les étapes et les membres.' },
    { id: 'guest', label: 'Invité', hint: 'Voit et commente uniquement les projets partagés avec lui.' }
  ];

  M.seed = function () {
    return {
      people: [
        { id: 'cm', handle: 'moi', name: 'Moi', full: 'Camille Durand', initials: 'CD', bg: 'var(--me-bg)', fg: 'var(--me-fg)', email: 'camille.durand@entreprise.fr' },
        { id: 'lm', handle: 'lea', name: 'Léa', full: 'Léa Martin', initials: 'LM', bg: '#FFD9C7', fg: '#5A2410', email: 'lea.martin@entreprise.fr' },
        { id: 'kb', handle: 'karim', name: 'Karim', full: 'Karim Benali', initials: 'KB', bg: '#CDE7FF', fg: '#0F3557', email: 'karim.benali@entreprise.fr' },
        { id: 'sr', handle: 'sofia', name: 'Sofia', full: 'Sofia Rossi', initials: 'SR', bg: '#D6F0D2', fg: '#1D4A17', email: 'sofia.rossi@entreprise.fr' },
        { id: 'tp', handle: 'hugo', name: 'Hugo', full: 'Hugo Petit', initials: 'HP', bg: '#E6D9FF', fg: '#3A1F73', email: 'hugo.petit@entreprise.fr' },
        { id: 'im', handle: 'ines', name: 'Inès', full: 'Inès Moreau', initials: 'IM', bg: '#FFE69C', fg: '#5C4300', email: 'ines.moreau@entreprise.fr' }
      ],
      stages: [
        { id: 'todo', label: 'À faire', color: '#9C9AA3' },
        { id: 'doing', label: 'En cours', color: '#4B3FE0' },
        { id: 'done', label: 'Terminé', color: '#0E8F7E' }
      ],
      projects: [
        {
          id: 'p1', name: 'Séminaire d’équipe', short: 'Séminaire', tag: 'seminaire', color: '#4B3FE0', members: ['cm', 'tp', 'kb', 'lm'],
          groups: [{ id: 'g1', name: 'Logistique' }, { id: 'g2', name: 'Programme' }],
          activity: [
            { who: 'tp', text: 'a terminé « Envoyer l’ordre du jour aux participants »', when: 'Il y a 2 h' },
            { who: 'kb', text: 'a commenté « Imprimer les supports de présentation »', quote: 'Je passe chez l’imprimeur vers 15 h.', when: 'Hier' },
            { who: 'lm', text: 'a rejoint le projet', when: 'Hier' },
            { who: 'cm', text: 'a créé le projet et invité 3 collègues', when: 'Lundi' }
          ]
        },
        { id: 'p2', name: 'Accueil nouveaux arrivants', short: 'Accueil', tag: 'accueil', color: '#0E8F7E', members: ['cm', 'lm', 'im'], groups: [], activity: [] },
        { id: 'p3', name: 'Bureaux & logistique', short: 'Bureaux', tag: 'bureaux', color: '#E07B2E', members: ['kb', 'sr', 'cm'], groups: [], activity: [] },
        { id: 'p4', name: 'Client Dumont', short: 'Client Dumont', tag: 'dumont', color: '#D6457A', members: ['cm', 'im', 'tp'], groups: [], activity: [] }
      ],
      tasks: [
        { id: 't1', title: 'Réserver la salle pour la réunion client', project: 'p4', assignee: 'cm', due: 'Aujourd’hui', time: '10:00', prio: true, status: 'todo', subs: [{ t: 'Vérifier les disponibilités', done: true }, { t: 'Prévoir café et eau', done: false }] },
        { id: 't2', title: 'Relancer le traiteur pour le séminaire', project: 'p1', group: 'g1', assignee: 'cm', due: 'Aujourd’hui', time: '14:30', prio: true, status: 'doing', subs: [] },
        { id: 't3', title: 'Préparer le kit d’accueil de Julie', project: 'p2', assignee: 'lm', due: 'Aujourd’hui', time: '', prio: false, status: 'doing', subs: [{ t: 'Badge d’accès', done: true }, { t: 'Ordinateur configuré', done: true }, { t: 'Livret d’accueil imprimé', done: false }] },
        { id: 't4', title: 'Imprimer les supports de présentation', project: 'p1', group: 'g1', assignee: 'kb', due: 'Aujourd’hui', time: '16:00', prio: false, status: 'todo', subs: [] },
        { id: 't7', title: 'Mettre à jour le planning des congés', project: null, assignee: 'sr', due: 'Aujourd’hui', time: '', prio: false, status: 'todo', subs: [] },
        { id: 't5', title: 'Commander les fournitures de bureau', project: 'p3', assignee: 'kb', due: 'Demain', time: '', prio: false, status: 'todo', subs: [] },
        { id: 't6', title: 'Vérifier la climatisation de la salle B', project: 'p3', assignee: 'kb', due: 'Mer. 16 déc.', time: '', prio: false, status: 'todo', subs: [] },
        { id: 't8', title: 'Créer les badges visiteurs', project: 'p4', assignee: 'im', due: 'Demain', time: '', prio: false, status: 'todo', subs: [] },
        { id: 't11', title: 'Réserver le transport du groupe', project: 'p1', group: 'g1', assignee: 'lm', due: 'Lundi', time: '', prio: false, status: 'todo', subs: [] },
        { id: 't12', title: 'Préparer l’atelier de l’après-midi', project: 'p1', group: 'g2', assignee: 'tp', due: 'Mardi', time: '', prio: false, status: 'todo', subs: [] },
        { id: 't14', title: 'Prévoir l’animation de clôture', project: 'p1', group: 'g2', assignee: 'lm', due: 'Jeudi', time: '', prio: false, status: 'todo', subs: [] },
        { id: 't9', title: 'Envoyer l’ordre du jour aux participants', project: 'p1', group: 'g2', assignee: 'tp', due: 'Aujourd’hui', time: '', prio: false, status: 'done', subs: [] },
        { id: 't10', title: 'Faire signer la charte informatique', project: 'p2', assignee: 'cm', due: 'Aujourd’hui', time: '', prio: false, status: 'done', subs: [] },
        { id: 't13', title: 'Collecter les questions de l’équipe', project: 'p1', group: 'g2', assignee: 'cm', due: 'Lundi', time: '', prio: false, status: 'done', subs: [] }
      ]
    };
  };
})(window.Missio);
