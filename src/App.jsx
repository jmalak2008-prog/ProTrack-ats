import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  LayoutDashboard,
  Briefcase,
  Users,
  Sparkles,
  Trophy,
  Calendar as CalendarIcon,
  ClipboardCheck,
  MessageSquare,
  BarChart3,
  ShieldCheck,
  Settings,
  Search,
  Bell,
  Plus,
  X,
  Upload,
  Download,
  FileText,
  Check,
  LogOut,
  Edit3,
  Trash2,
  Menu,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eye,
  GitMerge,
  Clock,
  Send,
  User,
  Video,
  MapPin,
  RotateCcw,
  ArrowRight,
  CheckCircle2,
  Bot,
  KeyRound,
  MailCheck,
  UserPlus,
  FileSpreadsheet,
  Kanban,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { supabase, isSupabaseConfigured } from './lib/supabase';

// ============================================================================
// CONSTANTES MÉTIER & CONFIGURATION
// ============================================================================
const STORAGE_KEY_DEMO = 'protrack_ats_v6_demo_data';
const STORAGE_KEY_REAL = 'protrack_ats_v6_real_data';
const MODE_KEY = 'protrack_ats_v6_mode';
const SESSION_KEY = 'protrack_ats_v6_session';
const CAND_SESSION_KEY = 'protrack_ats_v6_cand_session';
const DAY = 86400000;

const CRIT = [
  { k: 'formation', l: 'Formation', w: 25, ai: true },
  { k: 'competences', l: 'Compétences techniques', w: 30, ai: true },
  { k: 'experience', l: 'Expérience', w: 20, ai: true },
  { k: 'motivation', l: 'Motivation', w: 10, ai: false },
  { k: 'disponibilite', l: 'Disponibilité', w: 5, ai: false },
  { k: 'salaire', l: 'Prétentions salariales', w: 10, ai: false },
];

const DEFW = () => Object.fromEntries(CRIT.map((c) => [c.k, c.w]));

const STAGES = [
  { k: 'nouvelle', l: 'Nouvelle candidature', candLabel: 'Candidature envoyée' },
  { k: 'preselection', l: 'Présélection', candLabel: 'Candidature présélectionnée' },
  { k: 'attente_eval', l: 'En attente d’évaluation', candLabel: 'Candidature reçue et examinée' },
  { k: 'entretien_prog', l: 'Entretien programmé', candLabel: 'Entretien programmé' },
  { k: 'entretien_fait', l: 'Entretien réalisé', candLabel: 'Entretien réalisé' },
  { k: 'decision', l: 'Décision finale', candLabel: 'En cours de décision finale' },
  { k: 'acceptee', l: 'Embauché', candLabel: 'Candidature acceptée (Embauché)' },
  { k: 'rejetee', l: 'Refusé', candLabel: 'Candidature refusée' },
];

const ST_MAP = Object.fromEntries(STAGES.map((s, i) => [s.k, { ...s, rank: i }]));
const EDU = ['—', 'Bac', 'Bac+2', 'Bac+3', 'Bac+5'];
const ROLES = {
  admin: 'Administratrice',
  rh: 'Responsable RH',
  manager: 'Responsable concerné',
};

const ROUTES = [
  { k: 'dashboard', l: 'Tableau de bord', icon: LayoutDashboard },
  { k: 'offres', l: 'Offres d’emploi', icon: Briefcase },
  { k: 'pipeline', l: 'Pipeline', icon: Kanban },
  { k: 'candidatures', l: 'Candidatures', icon: Users },
  { k: 'analyse', l: 'Analyse IA des CV', icon: Sparkles, roles: ['admin', 'rh'] },
  { k: 'classement', l: 'Classement des candidats', icon: Trophy },
  { k: 'entretiens', l: 'Entretiens', icon: CalendarIcon },
  { k: 'evaluations', l: 'Évaluations', icon: ClipboardCheck },
  { k: 'collaboration', l: 'Collaboration', icon: MessageSquare },
  { k: 'excel', l: 'Import / Export Excel', icon: FileSpreadsheet, roles: ['admin', 'rh'] },
  { k: 'rapports', l: 'Rapports et statistiques', icon: BarChart3, roles: ['admin', 'rh'] },
  { k: 'audit', l: 'Journal d’audit', icon: ShieldCheck, roles: ['admin'] },
  { k: 'parametres', l: 'Paramètres', icon: Settings },
];

const AUDCATS = [
  'Connexion',
  'Compte Candidat',
  'Candidat',
  'Statut',
  'Décision',
  'Entretien',
  'Notation',
  'E-mail',
  'Utilisateur',
  'Poste',
  'Paramètres',
  'Export',
  'Import Excel',
  'Candidature publique',
  'Système',
];

// ============================================================================
// UTILITAIRES DE FORMATAGE & SÉCURITÉ
// ============================================================================
const norm = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const fmtD = (t) =>
  t
    ? new Date(t).toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';

const fmtDT = (t) =>
  t
    ? new Date(t).toLocaleString('fr-FR', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

const isoDay = (t) => {
  const d = new Date(t);
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
};

const uid = (p) => p + Math.random().toString(36).slice(2, 9);
const r1 = (n) => Math.round(n * 10) / 10;

async function sha256Hex(str) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(str)));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch (e) {
    return 'h_' + hashStr(str).toString(16);
  }
}

function hashStr(s) {
  let h = 2166136261;
  for (const ch of String(s)) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRng(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hueOf = (s) => hashStr(s) % 360;

// ============================================================================
// APPEL API SERVEUR VERCEL (/api/gemini) POUR L'ASSISTANT IA
// ============================================================================
async function askGeminiAssistant(userMessage, chatHistory, contextSummary, persona = 'candidate') {
  const response = await fetch('/api/gemini', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: userMessage,
      history: chatHistory,
      contextSummary,
      persona,
    }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || 'Erreur de communication avec le serveur IA');
  }
  return data.reply;
}

// ============================================================================
// DONNÉES INITIALES (INSAF HEJAJI + 5 COLLABORATEURS OFFICIELS)
// ============================================================================
const SKILLSETS = {
  j1: ['Excel', 'Comptabilité générale', 'Sage', 'Fiscalité', 'Analyse financière'],
  j2: ['Excel', 'Power BI', 'Reporting', 'Budgétisation', 'SAP'],
  j3: ['React', 'TypeScript', 'Node.js', 'SQL', 'Git'],
  j4: ['SEO', 'Google Ads', 'Réseaux sociaux', 'Canva', 'Analytics'],
  j5: ['Paie', 'Droit du travail', 'Excel', 'Recrutement'],
};

const COMPANIES = [
  'Attijari Finance',
  'Maroc Telecom',
  'OCP Services',
  'Marjane',
  'Lydec',
  'CDG Capital',
  'Sothema',
  'Inwi',
  'Akwa Group',
  'Cabinet Fidaroc',
  'Holmarcom',
];

const ROLES_BY_JOB = {
  j1: 'Aide-comptable',
  j2: 'Analyste financier',
  j3: 'Développeur web',
  j4: 'Assistant marketing',
  j5: 'Assistant administratif',
};

const FIELD_NAMES = {
  comptabilit: 'comptabilité',
  financ: 'finance',
  controle: 'contrôle de gestion',
  'genie logiciel': 'génie logiciel',
};

function aiEvaluate(c, job) {
  const ratio = Math.min(1, (c.eduLevel || 0) / (job.eduLevel || 1));
  const fieldOK = job.eduFields.some((f) =>
    norm(c.eduField + ' ' + c.eduLabel).includes(norm(f))
  );
  const formation = Math.min(10, r1(ratio * 6 + (fieldOK ? 4 : 1.5)));
  const have = job.skills.filter((s) =>
    c.skills.some((x) => norm(x) === norm(s))
  );
  const missing = job.skills.filter((s) => !have.includes(s));
  const competences = job.skills.length
    ? r1((have.length / job.skills.length) * 10)
    : 10;
  const experience = job.expYears
    ? Math.min(10, r1((c.years / job.expYears) * 10))
    : 10;

  const strengths = [];
  const verify = [];
  if (fieldOK && ratio >= 1) strengths.push('Formation conforme : ' + c.eduLabel);
  if (have.length >= job.skills.length - 1 && have.length > 0)
    strengths.push('Compétences clés couvertes : ' + have.join(', '));
  if (c.years >= job.expYears)
    strengths.push(c.years + ' an(s) d’expérience (exigé : ' + job.expYears + ')');
  if (!strengths.length) strengths.push('Profil à examiner en détail');

  if (ratio < 1) verify.push('Niveau de diplôme inférieur à ' + job.eduReq);
  if (!fieldOK) verify.push('Domaine de formation éloigné du poste');
  if (c.years < job.expYears)
    verify.push('Expérience inférieure à ' + job.expYears + ' an(s) exigés');
  verify.push('Motivation, disponibilité et prétentions salariales à valider en entretien');

  const match = Math.round((formation * 0.3 + competences * 0.45 + experience * 0.25) * 10);
  return {
    notes: { formation, competences, experience },
    strengths,
    missing,
    verify,
    match,
    at: Date.now(),
  };
}

function catOfText(t) {
  if (/Courriel/i.test(t)) return 'E-mail';
  if (/Décision/.test(t)) return 'Décision';
  if (/Statut/.test(t)) return 'Statut';
  if (/Entretien|Compte rendu/.test(t)) return 'Entretien';
  if (/Note «|Évaluation/.test(t)) return 'Notation';
  return 'Candidat';
}

const OFFICIAL_COLLABORATORS = [
  {
    id: 'u1',
    name: 'Insaf Hejaji',
    email: 'insaf.hejaji@protrack.demo',
    pw: 'demo1234',
    role: 'admin',
    jobIds: [],
    active: true,
    title: 'Administratrice ATS & Directrice RH',
  },
  {
    id: 'u2',
    name: 'Malak Jad',
    email: 'malak.jad@protrack.demo',
    pw: 'demo1234',
    role: 'rh',
    jobIds: [],
    active: true,
    title: 'Responsable Recrutement',
  },
  {
    id: 'u3',
    name: 'Abdeladim Mejnaoui',
    email: 'abdeladim.mejnaoui@protrack.demo',
    pw: 'demo1234',
    role: 'manager',
    jobIds: ['j1', 'j2'],
    active: true,
    title: 'Directeur Finance & Contrôle',
  },
  {
    id: 'u4',
    name: 'Imane Rhalim',
    email: 'imane.rhalim@protrack.demo',
    pw: 'demo1234',
    role: 'manager',
    jobIds: ['j3', 'j4'],
    active: true,
    title: 'Directrice Digitale & IT',
  },
  {
    id: 'u5',
    name: 'Amine Tahiri Alaoui',
    email: 'amine.tahiri@protrack.demo',
    pw: 'demo1234',
    role: 'rh',
    jobIds: [],
    active: true,
    title: 'Chargé de Recrutement Senior',
  },
  {
    id: 'u6',
    name: 'Hanae Jaafar',
    email: 'hanae.jaafar@protrack.demo',
    pw: 'demo1234',
    role: 'manager',
    jobIds: ['j4', 'j5'],
    active: true,
    title: 'Responsable Communication & RH',
  },
];

function createSeedDatabase() {
  const NOW = Date.now();
  const d = (n) => NOW + n * DAY;
  const at = (dd, h, m = 0) => {
    const dt = new Date(NOW + dd * DAY);
    dt.setHours(h, m, 0, 0);
    return dt.getTime();
  };

  const jobs = [
    {
      id: 'j1',
      title: 'Comptable',
      desc: 'Tenue de la comptabilité générale et auxiliaire, clôtures mensuelles, déclarations fiscales et appui au contrôle de gestion.',
      dept: 'Finance',
      eduReq: 'Bac+3 en comptabilité ou finance',
      eduLevel: 3,
      eduFields: ['comptabilit', 'financ', 'gestion'],
      skills: SKILLSETS.j1,
      expYears: 2,
      availability: 'Immédiate à 1 mois',
      other: 'Maîtrise du plan comptable marocain, rigueur, esprit d’équipe.',
      published: d(-45),
      deadline: d(30),
      status: 'Ouverte',
      weights: DEFW(),
      managerIds: ['u3'],
    },
    {
      id: 'j2',
      title: 'Contrôleur de gestion',
      desc: 'Élaboration des budgets, suivi des écarts et reporting mensuel à la direction.',
      dept: 'Finance',
      eduReq: 'Bac+5 en finance ou contrôle de gestion',
      eduLevel: 4,
      eduFields: ['financ', 'controle', 'gestion'],
      skills: SKILLSETS.j2,
      expYears: 3,
      availability: '1 à 2 mois',
      other: 'Anglais professionnel apprécié.',
      published: d(-30),
      deadline: d(45),
      status: 'Ouverte',
      weights: { formation: 25, competences: 30, experience: 25, motivation: 10, disponibilite: 5, salaire: 5 },
      managerIds: ['u3'],
    },
    {
      id: 'j3',
      title: 'Développeur Full-Stack',
      desc: 'Conception et développement de modules web (front React, API Node.js) pour nos outils internes.',
      dept: 'Systèmes d’information',
      eduReq: 'Bac+3 en informatique',
      eduLevel: 3,
      eduFields: ['informatique', 'genie logiciel', 'digital'],
      skills: SKILLSETS.j3,
      expYears: 2,
      availability: '1 mois',
      other: 'Pratique des revues de code et des tests automatisés.',
      published: d(-38),
      deadline: d(25),
      status: 'Ouverte',
      weights: { formation: 15, competences: 40, experience: 20, motivation: 10, disponibilite: 5, salaire: 10 },
      managerIds: ['u4'],
    },
    {
      id: 'j4',
      title: 'Chargé de marketing digital',
      desc: 'Pilotage des campagnes d’acquisition, du référencement et des réseaux sociaux.',
      dept: 'Marketing',
      eduReq: 'Bac+3 en marketing ou communication digitale',
      eduLevel: 3,
      eduFields: ['marketing', 'communication', 'digital'],
      skills: SKILLSETS.j4,
      expYears: 2,
      availability: 'Immédiate',
      other: 'Portfolio de campagnes apprécié.',
      published: d(-20),
      deadline: d(40),
      status: 'Ouverte',
      weights: DEFW(),
      managerIds: ['u4', 'u6'],
    },
  ];

  const CAND_ROWS = [
    ['Salma Bennani', 'j1', 3, 'Licence en comptabilité', 'comptabilité', 'ISCAE', [0, 1, 2, 3, 4], 4, 'entretien_prog', 16, 8500, [8, 9, 7]],
    ['Youssef El Amrani', 'j1', 4, 'Master en finance', 'finance', 'ENCG Casablanca', [0, 1, 2, 4], 3, 'entretien_fait', 22, 10000, [8, 7, 6]],
    ['Hajar Ouazzani', 'j1', 3, 'Licence en gestion', 'gestion', 'FSJES Rabat', [0, 1, 3], 2, 'preselection', 12, 7500, [5, 6, 6]],
    ['Mehdi Chraibi', 'j1', 2, 'DTS en comptabilité', 'comptabilité', 'OFPPT', [0, 1], 1, 'nouvelle', 3, 6000, null],
    ['Anas Fassi', 'j1', 4, 'Master CCA', 'comptabilité', 'ISCAE', [0, 1, 2, 3, 4], 5, 'entretien_fait', 28, 11000, [9, 8, 6]],
    ['Reda Tahiri', 'j1', 3, 'Licence en comptabilité', 'comptabilité', 'ENCG Agadir', [0, 1, 2], 3, 'acceptee', 40, 8200, [8, 9, 8]],
    ['Sara Lamrani', 'j1', 3, 'Licence en droit', 'droit', 'FSJES Casablanca', [0], 0, 'rejetee', 30, 6500, [4, 6, 7]],
    ['Ilham Benjelloun', 'j2', 4, 'Master en contrôle de gestion', 'contrôle de gestion', 'ESCA', [0, 1, 2, 3, 4], 5, 'entretien_prog', 18, 16000, [8, 7, 7]],
    ['Zakaria Mernissi', 'j2', 4, 'Master en finance', 'finance', 'HEM', [0, 1, 2, 3], 4, 'entretien_fait', 25, 15000, [8, 8, 6]],
    ['Rania Bouzid', 'j3', 3, 'Licence en informatique', 'informatique', 'EMSI', [0, 1, 2, 3, 4], 4, 'acceptee', 50, 14000, [9, 8, 7]],
    ['Soufiane Rhazi', 'j3', 3, 'Licence en génie logiciel', 'génie logiciel', 'ENSA', [0, 1, 2, 4], 3, 'entretien_prog', 15, 13000, [8, 8, 8]],
    ['Ghita Amrani', 'j4', 3, 'Licence en marketing digital', 'marketing', 'ISCAE', [0, 1, 2, 3, 4], 3, 'entretien_prog', 13, 9000, [8, 8, 8]],
  ];

  const cands = CAND_ROWS.map((r, i) => {
    const [name, jobId, eduLevel, eduLabel, eduField, school, sk, years, status, ago, salary, hr] = r;
    const job = jobs.find((j) => j.id === jobId);
    const rnd = seededRng(hashStr(name + jobId + i));
    const first = norm(name).split(' ')[0];
    const last = norm(name).split(' ').slice(-1)[0];
    const skills = sk.map((x) => SKILLSETS[jobId][x]);
    const applied = NOW - ago * DAY;
    const c = {
      id: 'c' + (i + 1),
      accountId: i === 0 ? 'ca1' : null,
      name,
      email: `${first}.${last}@mail.ma`,
      phone: '+212 6 61 24 89 1' + i,
      city: ['Casablanca', 'Rabat', 'Tanger', 'Marrakech'][i % 4],
      jobId,
      appliedAt: applied,
      status,
      eduLevel,
      eduLabel,
      eduField,
      school,
      skills,
      exps: years ? [{ role: ROLES_BY_JOB[jobId], company: COMPANIES[i % COMPANIES.length], years, period: '2022 – 2026' }] : [],
      years,
      langs: ['Arabe', 'Français', 'Anglais'],
      certs: [],
      salary,
      notes: {},
      noteSrc: {},
      dupOk: [],
      mails: [],
      history: [{ t: applied, by: null, stage: 'nouvelle', text: `Candidature reçue pour le poste « ${job.title} »` }],
    };
    c.ai = aiEvaluate(c, job);
    CRIT.forEach((k) => {
      c.notes[k.k] = c.ai.notes[k.k] ?? null;
      c.noteSrc[k.k] = c.ai.notes[k.k] != null ? 'ia' : null;
    });
    if (hr) {
      ['motivation', 'disponibilite', 'salaire'].forEach((k, j) => {
        c.notes[k] = hr[j];
        c.noteSrc[k] = 'rh';
      });
    }
    return c;
  });

  const candidateAccounts = [
    {
      id: 'ca1',
      firstName: 'Salma',
      lastName: 'Bennani',
      email: 'salma.bennani@mail.ma',
      passwordHash: '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4',
      verified: true,
      createdAt: NOW - 17 * DAY,
      profile: {
        phone: '+212 6 61 24 89 10',
        city: 'Casablanca',
        eduLevel: 3,
        eduLabel: 'Licence en comptabilité',
        eduField: 'comptabilité',
        school: 'ISCAE Casablanca',
        years: 4,
        skills: ['Excel', 'Comptabilité générale', 'Sage', 'Fiscalité'],
        langs: ['Arabe', 'Français', 'Anglais'],
        bio: 'Comptable confirmée avec 4 ans d’expérience.',
        salary: 8500,
      },
      notifications: [
        {
          id: uid('cn'),
          t: NOW - 2 * DAY,
          text: 'Votre candidature au poste « Comptable » est passée à l’étape : Entretien programmé.',
          read: false,
        },
      ],
    },
  ];

  const interviews = [
    { id: 'i1', candId: 'c1', jobId: 'j1', at: at(2, 10), dur: 45, mode: 'Visioconférence', people: ['u1', 'u3'], status: 'Programmé', report: '', mails: [] },
    { id: 'i2', candId: 'c2', jobId: 'j1', at: at(-3, 10), dur: 45, mode: 'Visioconférence', people: ['u2', 'u3'], status: 'Réalisé', report: 'Candidat solide sur la consolidation et Sage.', mails: [] },
  ];

  return {
    v: 6,
    users: OFFICIAL_COLLABORATORS,
    candidateAccounts,
    jobs,
    cands,
    interviews,
    evaluations: [],
    comments: [],
    notifs: [
      { id: uid('n'), t: NOW - 3600000, text: 'Bienvenue sur ProTrack ATS (Insaf Hejaji)', read: false, to: 'dashboard' },
    ],
    audit: [
      { id: uid('a'), t: NOW - 3600000, by: 'u1', cat: 'Système', text: 'Initialisation de ProTrack ATS', target: 'ProTrack' },
    ],
    settings: { hi: 75, lo: 50, unrated: 'zero', autoMail: true },
  };
}

function createRealDatabase() {
  return {
    v: 6,
    users: OFFICIAL_COLLABORATORS,
    candidateAccounts: [],
    jobs: [],
    cands: [],
    interviews: [],
    evaluations: [],
    comments: [],
    notifs: [
      {
        id: uid('n'),
        t: Date.now(),
        text: 'Espace Réel ProTrack ATS prêt. Créez une offre d’emploi ou importez vos données Excel.',
        read: false,
        to: 'offres',
      },
    ],
    audit: [
      {
        id: uid('a'),
        t: Date.now(),
        by: 'u1',
        cat: 'Système',
        text: 'Initialisation de l’Espace Réel (Insaf Hejaji)',
        target: 'Production',
      },
    ],
    settings: { hi: 75, lo: 50, unrated: 'zero', autoMail: true },
  };
}

function scoreOf(c, job, mode) {
  let sum = 0;
  let cov = 0;
  CRIT.forEach((k) => {
    const n = c.notes[k.k];
    const w = (job?.weights && job.weights[k.k]) || 0;
    if (n != null && n !== '') {
      sum += (Number(n) / 10) * w;
      cov += w;
    }
  });
  const total = mode === 'normalize' && cov > 0 ? (sum / cov) * 100 : sum;
  return { score: r1(total), covered: cov, complete: cov >= 99.9 };
}

function levelOf(s, settings) {
  if (s >= settings.hi) return { k: 'good', l: 'Recommandé' };
  if (s >= settings.lo) return { k: 'warn', l: 'À étudier' };
  return { k: 'bad', l: 'Rejet proposé' };
}

// ============================================================================
// COMPOSANTS UI
// ============================================================================
function BrandLogo({ size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id="ptGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4F73FF" />
          <stop offset="1" stopColor="#1D3BD1" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#ptGrad)" />
      <path d="M9 27l7-7 5 4 10-11" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="9" cy="27" r="2.6" fill="#0A1233" stroke="#fff" strokeWidth="1.8" />
      <circle cx="16" cy="20" r="2.6" fill="#0A1233" stroke="#fff" strokeWidth="1.8" />
      <circle cx="31" cy="13" r="3.6" fill="#fff" />
    </svg>
  );
}

function Avatar({ name, size = 'md' }) {
  const h = hueOf(name || 'U');
  const initials = (name || '?').split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
  const cls = size === 'lg' ? 'w-14 h-14 text-lg' : size === 'sm' ? 'w-7 h-7 text-[11px]' : 'w-8 h-8 text-xs';
  return (
    <span
      className={`${cls} rounded-full grid place-items-center text-white font-bold shrink-0 select-none`}
      style={{ background: `linear-gradient(135deg, hsl(${h} 70% 46%), hsl(${(h + 40) % 360} 70% 36%))` }}
    >
      {initials}
    </span>
  );
}

function StatusPill({ status }) {
  const styleMap = {
    acceptee: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    rejetee: 'bg-rose-50 text-rose-700 border-rose-200',
    decision: 'bg-amber-50 text-amber-700 border-amber-200',
    nouvelle: 'bg-slate-100 text-slate-600 border-slate-200',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${styleMap[status] || 'bg-blue-50 text-blue-700 border-blue-200'}`}>
      {ST_MAP[status]?.l || status}
    </span>
  );
}

function ScoreBadge({ score, complete, settings }) {
  const lv = levelOf(score, settings);
  const cls = {
    good: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    warn: 'bg-amber-50 text-amber-700 border-amber-200',
    bad: 'bg-rose-50 text-rose-700 border-rose-200',
  }[lv.k];
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap ${cls}`}>
      {score}{!complete ? ' (prov.)' : ''}
    </span>
  );
}

// ============================================================================
// APPLICATION PRINCIPALE AVEC AUTHENTIFICATION RÉELLE SUPABASE
// ============================================================================
export default function App() {
  const [appMode, setAppMode] = useState(() => {
    try {
      return localStorage.getItem(MODE_KEY) === 'real' ? 'real' : isSupabaseConfigured ? 'real' : 'demo';
    } catch (e) {
      return isSupabaseConfigured ? 'real' : 'demo';
    }
  });

  const [db, setDb] = useState(() => {
    const mode = isSupabaseConfigured ? 'real' : 'demo';
    const key = mode === 'real' ? STORAGE_KEY_REAL : STORAGE_KEY_DEMO;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.v === 6) return parsed;
      }
    } catch (e) {}
    return mode === 'real' ? createRealDatabase() : createSeedDatabase();
  });

  const [sessionUid, setSessionUid] = useState(() => {
    try {
      return localStorage.getItem(SESSION_KEY) || null;
    } catch (e) {
      return null;
    }
  });

  const [candAccountId, setCandAccountId] = useState(() => {
    try {
      return localStorage.getItem(CAND_SESSION_KEY) || null;
    } catch (e) {
      return null;
    }
  });

  const [publicCareersMode, setPublicCareersMode] = useState(false);
  const [page, setPage] = useState('dashboard');
  const [sideOpen, setSideOpen] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [selectedCandId, setSelectedCandId] = useState(null);
  const [modalState, setModalState] = useState(null);

  // Écoute de session réelle Supabase Auth au démarrage et lors de chaque connexion/déconnexion
  useEffect(() => {
    if (!supabase) return;

    const syncSupabaseSession = async (session) => {
      if (!session?.user) return;
      const email = session.user.email || '';
      const meta = session.user.user_metadata || {};

      // Vérifier si c'est un recruteur officiel ou un compte candidat
      const matchedRecruiter = OFFICIAL_COLLABORATORS.find(
        (u) => u.email.toLowerCase() === email.toLowerCase()
      );
      if (matchedRecruiter && meta.role !== 'candidate') {
        setSessionUid(matchedRecruiter.id);
        setPublicCareersMode(false);
        return;
      }

      // Sinon : compte candidat authentifié via Supabase Auth
      if (session.user.email_confirmed_at) {
        setDb((prev) => {
          const exists = (prev.candidateAccounts || []).find(
            (a) => norm(a.email) === norm(email)
          );
          if (exists) {
            setCandAccountId(exists.id);
            setPublicCareersMode(true);
            return {
              ...prev,
              candidateAccounts: prev.candidateAccounts.map((a) =>
                a.id === exists.id ? { ...a, verified: true } : a
              ),
            };
          }
          const newAcc = {
            id: session.user.id,
            firstName: meta.first_name || email.split('@')[0],
            lastName: meta.last_name || '',
            email,
            verified: true,
            createdAt: Date.now(),
            profile: {
              phone: '',
              city: '',
              eduLevel: 3,
              eduLabel: '',
              eduField: '',
              school: '',
              years: 0,
              skills: [],
              langs: ['Arabe', 'Français'],
              bio: '',
              salary: 0,
            },
            notifications: [],
          };
          setCandAccountId(newAcc.id);
          setPublicCareersMode(true);
          return {
            ...prev,
            candidateAccounts: [...(prev.candidateAccounts || []), newAcc],
          };
        });
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      if (data?.session) syncSupabaseSession(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) syncSupabaseSession(session);
    });

    return () => {
      listener?.subscription?.unsubscribe();
    };
  }, []);

  // Sauvegarde automatique dans Supabase & LocalStorage
  useEffect(() => {
    try {
      const key = appMode === 'real' ? STORAGE_KEY_REAL : STORAGE_KEY_DEMO;
      localStorage.setItem(key, JSON.stringify(db));
      localStorage.setItem(MODE_KEY, appMode);
    } catch (e) {}

    if (supabase) {
      const rowId = appMode === 'real' ? 'production_workspace' : 'demo_workspace';
      supabase
        .from('protrack_state')
        .upsert({ id: rowId, payload: db, updated_at: new Date().toISOString() })
        .then(() => {});
    }
  }, [db, appMode]);

  // Synchronisation Realtime Supabase
  useEffect(() => {
    if (!supabase) return;
    const rowId = appMode === 'real' ? 'production_workspace' : 'demo_workspace';
    supabase
      .from('protrack_state')
      .select('payload')
      .eq('id', rowId)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.payload && data.payload.v === 6) setDb(data.payload);
      });

    const channel = supabase
      .channel(`protrack_live_${rowId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'protrack_state', filter: `id=eq.${rowId}` },
        (payload) => {
          if (payload.new?.payload && payload.new.payload.v === 6) {
            setDb(payload.new.payload);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [appMode]);

  useEffect(() => {
    try {
      if (sessionUid) localStorage.setItem(SESSION_KEY, sessionUid);
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }, [sessionUid]);

  useEffect(() => {
    try {
      if (candAccountId) localStorage.setItem(CAND_SESSION_KEY, candAccountId);
      else localStorage.removeItem(CAND_SESSION_KEY);
    } catch (e) {}
  }, [candAccountId]);

  const showToast = (msg, type = 'ok') => {
    const id = uid('t');
    setToasts((prev) => [...prev, { id, msg, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 4200);
  };

  const currentUser = useMemo(
    () => db.users.find((u) => u.id === sessionUid && u.active) || null,
    [db.users, sessionUid]
  );

  const currentCandAccount = useMemo(
    () => (db.candidateAccounts || []).find((a) => a.id === candAccountId) || null,
    [db.candidateAccounts, candAccountId]
  );

  const perms = useMemo(() => {
    const r = currentUser?.role;
    return {
      manageJobs: r === 'admin' || r === 'rh',
      manageUsers: r === 'admin',
      work: r === 'admin' || r === 'rh',
      decide: r === 'admin' || r === 'rh',
    };
  }, [currentUser]);

  const visibleJobs = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'manager') return db.jobs.filter((j) => currentUser.jobIds.includes(j.id));
    return db.jobs;
  }, [db.jobs, currentUser]);

  const visibleCands = useMemo(() => {
    const ids = new Set(visibleJobs.map((j) => j.id));
    return db.cands.filter((c) => ids.has(c.jobId));
  }, [db.cands, visibleJobs]);

  const allowedRoutes = useMemo(() => {
    if (!currentUser) return [];
    return ROUTES.filter((r) => !r.roles || r.roles.includes(currentUser.role));
  }, [currentUser]);

  const uname = (id) => (id ? db.users.find((u) => u.id === id)?.name || 'Utilisateur' : 'Système');
  const jobOf = (id) => db.jobs.find((j) => j.id === id);
  const candOf = (id) => db.cands.find((c) => c.id === id);

  const handleRecruiterLogin = async (email, pw) => {
    // 1. Authentification réelle via Supabase Auth si configuré
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: pw,
      });
      if (!error && data?.user) {
        const u =
          db.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase()) ||
          db.users[0];
        setSessionUid(u.id);
        setPublicCareersMode(false);
        showToast(`Connexion sécurisée réussie : ${u.name}`);
        return null;
      }
      if (error && !db.users.some((x) => x.email.toLowerCase() === email.trim().toLowerCase() && x.pw === pw)) {
        return error.message;
      }
    }

    // 2. Fallback collaborateurs officiels
    const u = db.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
    if (!u || u.pw !== pw) {
      return 'Adresse e-mail ou mot de passe incorrect.';
    }
    setSessionUid(u.id);
    setPublicCareersMode(false);
    showToast(`Bienvenue, ${u.name}.`);
    return null;
  };

  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSessionUid(null);
    setSelectedCandId(null);
  };

  const handleSwitchMode = (targetMode) => {
    if (targetMode === appMode) return;
    const nextKey = targetMode === 'real' ? STORAGE_KEY_REAL : STORAGE_KEY_DEMO;
    let loaded = null;
    try {
      const raw = localStorage.getItem(nextKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.v === 6) loaded = parsed;
      }
    } catch (e) {}
    setAppMode(targetMode);
    setDb(loaded || (targetMode === 'real' ? createRealDatabase() : createSeedDatabase()));
    setPage('dashboard');
    showToast(targetMode === 'real' ? 'Basculé vers l’Espace Réel.' : 'Basculé vers le Mode Démo.');
  };

  const handleMoveStage = (candId, targetKey) => {
    const c = candOf(candId);
    if (!c || c.status === targetKey) return;
    if (targetKey === 'final' || targetKey === 'decision') {
      setModalState({ type: 'decide', candId });
      return;
    }
    const fromLabel = ST_MAP[c.status]?.l || c.status;
    const toLabel = ST_MAP[targetKey]?.l || targetKey;
    const candStepLabel = ST_MAP[targetKey]?.candLabel || toLabel;
    const msg = `Statut : ${fromLabel} → ${toLabel}`;
    const job = jobOf(c.jobId);

    setDb((prev) => ({
      ...prev,
      cands: prev.cands.map((x) =>
        x.id === candId
          ? {
              ...x,
              status: targetKey,
              history: [...x.history, { t: Date.now(), by: currentUser.id, from: c.status, stage: targetKey, text: msg }],
            }
          : x
      ),
      candidateAccounts: (prev.candidateAccounts || []).map((a) =>
        norm(a.email) === norm(c.email)
          ? {
              ...a,
              notifications: [
                { id: uid('cn'), t: Date.now(), text: `Votre candidature « ${job?.title} » est passée à : ${candStepLabel}`, read: false },
                ...(a.notifications || []),
              ],
            }
          : a
      ),
    }));
    showToast(`${c.name} : ${toLabel}`);
  };

  const handleFinalDecision = (candId, decision) => {
    const c = candOf(candId);
    if (!c) return;
    const j = jobOf(c.jobId);
    const label = decision === 'acceptee' ? 'Embauché (Acceptée)' : 'Refusé';
    const msg = `Décision finale : ${label} (par ${currentUser.name})`;

    setDb((prev) => ({
      ...prev,
      cands: prev.cands.map((x) =>
        x.id === candId
          ? {
              ...x,
              status: decision,
              decidedAt: Date.now(),
              decidedBy: currentUser.id,
              history: [...x.history, { t: Date.now(), by: currentUser.id, from: x.status, stage: decision, text: msg }],
            }
          : x
      ),
      candidateAccounts: (prev.candidateAccounts || []).map((a) =>
        norm(a.email) === norm(c.email)
          ? {
              ...a,
              notifications: [
                {
                  id: uid('cn'),
                  t: Date.now(),
                  text:
                    decision === 'acceptee'
                      ? `Félicitations ! Votre candidature pour « ${j?.title} » est acceptée (Embauché).`
                      : `Décision pour le poste « ${j?.title} » : candidature refusée.`,
                  read: false,
                },
                ...(a.notifications || []),
              ],
            }
          : a
      ),
    }));
    setModalState(null);
    showToast(`Décision enregistrée : ${c.name} (${label}).`);
  };

  // ============================================================================
  // ESPACE CANDIDAT (AUTHENTIFICATION RÉELLE SUPABASE OTP + TIMELINE 6 ÉTAPES)
  // ============================================================================
  if (publicCareersMode || currentCandAccount) {
    return (
      <CandidatePortalRealAuth
        db={db}
        currentAccount={currentCandAccount}
        onLoginAccount={(accId) => {
          setCandAccountId(accId);
          setPublicCareersMode(true);
        }}
        onLogoutAccount={async () => {
          if (supabase) await supabase.auth.signOut();
          setCandAccountId(null);
          showToast('Déconnexion effectuée.');
        }}
        onRegisterAccount={(newAcc) => {
          setDb((prev) => ({
            ...prev,
            candidateAccounts: [...(prev.candidateAccounts || []), newAcc],
          }));
          setCandAccountId(newAcc.id);
        }}
        onVerifyAccount={(accId) => {
          setDb((prev) => ({
            ...prev,
            candidateAccounts: (prev.candidateAccounts || []).map((a) =>
              a.id === accId ? { ...a, verified: true, otpHash: null } : a
            ),
          }));
          showToast('Adresse e-mail vérifiée avec succès !');
        }}
        onUpdateAccountProfile={(accId, profilePatch, namePatch) => {
          setDb((prev) => ({
            ...prev,
            candidateAccounts: (prev.candidateAccounts || []).map((a) =>
              a.id === accId ? { ...a, ...(namePatch || {}), profile: { ...(a.profile || {}), ...profilePatch } } : a
            ),
          }));
          showToast('Profil enregistré.');
        }}
        onBackToRecruiter={() => {
          setPublicCareersMode(false);
          setCandAccountId(null);
        }}
        onSubmitApplication={(job, formData, accountId) => {
          const newCand = {
            id: uid('c'),
            accountId: accountId || null,
            name: formData.name,
            email: formData.email,
            phone: formData.phone,
            city: formData.city || 'Casablanca',
            jobId: job.id,
            appliedAt: Date.now(),
            status: 'nouvelle',
            eduLevel: Number(formData.eduLevel),
            eduLabel: formData.eduLabel,
            eduField: formData.eduField.toLowerCase(),
            school: formData.school || '—',
            skills: formData.skills,
            exps: [],
            years: Number(formData.years) || 0,
            langs: ['Arabe', 'Français'],
            certs: [],
            salary: 0,
            notes: {},
            noteSrc: {},
            dupOk: [],
            mails: [],
            history: [{ t: Date.now(), by: null, stage: 'nouvelle', text: 'Candidature envoyée depuis l’espace candidat' }],
          };
          newCand.ai = aiEvaluate(newCand, job);
          CRIT.forEach((k) => {
            newCand.notes[k.k] = newCand.ai.notes[k.k] ?? null;
            newCand.noteSrc[k.k] = newCand.ai.notes[k.k] != null ? 'ia' : null;
          });
          setDb((prev) => ({ ...prev, cands: [...prev.cands, newCand] }));
          showToast('Candidature envoyée et enregistrée !');
          return true;
        }}
        showToast={showToast}
      />
    );
  }

  // ============================================================================
  // ÉCRAN DE CONNEXION RECRUTEUR
  // ============================================================================
  if (!currentUser) {
    return (
      <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-slate-50">
        <section className="bg-gradient-to-br from-[#0A1233] via-[#14205A] to-[#2B55F5] text-white p-8 md:p-14 flex flex-col justify-between gap-8">
          <div className="flex items-center gap-3">
            <BrandLogo size={44} />
            <div>
              <div className="font-bold text-2xl tracking-tight">ProTrack</div>
              <div className="text-xs text-blue-200">Smart Recruitment. Better Decisions.</div>
            </div>
          </div>
          <div className="space-y-4 max-w-lg">
            <h1 className="text-3xl md:text-4xl font-extrabold leading-tight">
              Recrutez avec des décisions éclairées.
            </h1>
            <p className="text-blue-100 text-sm leading-relaxed">
              {isSupabaseConfigured
                ? 'Authentification réelle Supabase Auth active.'
                : 'Connectez votre projet Supabase dans les variables d’environnement Vercel pour activer l’authentification cloud.'}
            </p>
          </div>
          <p className="text-xs text-blue-200/80">
            Administratrice principale : <b>Insaf Hejaji</b> · Plateforme ProTrack ATS.
          </p>
        </section>

        <section className="flex items-center justify-center p-6 md:p-12">
          <RecruiterLoginBox
            users={db.users.filter((u) => u.active)}
            onLogin={handleRecruiterLogin}
            onOpenCareers={() => setPublicCareersMode(true)}
          />
        </section>
      </div>
    );
  }

  // ============================================================================
  // INTERFACE PRINCIPALE RECRUTEUR
  // ============================================================================
  return (
    <div className="min-h-screen flex bg-[#F3F5FB] text-slate-900 font-sans">
      {sideOpen && (
        <div className="fixed inset-0 bg-slate-950/50 z-30 lg:hidden" onClick={() => setSideOpen(false)} />
      )}

      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 shrink-0 bg-gradient-to-b from-[#0A1233] to-[#14205A] text-[#C9D3FF] flex flex-col p-4 transition-transform ${
          sideOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex items-center gap-2.5 px-2 pb-5 text-white">
          <BrandLogo size={36} />
          <div>
            <div className="font-bold text-lg leading-none">ProTrack</div>
            <div className="text-[10.5px] text-blue-300 mt-0.5">Smart Recruitment.</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto pr-1">
          {allowedRoutes.map((r) => {
            const Icon = r.icon;
            const active = page === r.k;
            return (
              <button
                key={r.k}
                onClick={() => {
                  setPage(r.k);
                  setSideOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition text-left ${
                  active
                    ? 'bg-gradient-to-r from-[#2B55F5] to-[#4F73FF] text-white shadow-lg'
                    : 'text-[#C9D3FF] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="flex-1 truncate">{r.l}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-4 pt-3.5 px-2 border-t border-white/10 text-[11.5px] text-blue-300">
          <div className="font-semibold text-white text-xs truncate">{currentUser.name}</div>
          <div>{ROLES[currentUser.role]}</div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <div className="bg-gradient-to-r from-emerald-900 to-teal-700 text-white text-[11.5px] px-4 py-1.5 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-white/20 font-bold text-[10px]">
              {isSupabaseConfigured ? 'SUPABASE CLOUD ACTIF' : appMode === 'real' ? 'ESPACE RÉEL' : 'MODE DÉMO'}
            </span>
            <span>ProTrack ATS — Gestion des recrutements</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPublicCareersMode(true)}
              className="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold text-[11px] flex items-center gap-1.5"
            >
              <User className="w-3.5 h-3.5" />
              Espace Candidat
            </button>
            <button
              onClick={() => handleSwitchMode(appMode === 'real' ? 'demo' : 'real')}
              className="px-3 py-1 rounded-lg bg-white text-slate-900 font-bold text-[11px]"
            >
              {appMode === 'real' ? 'Mode Démo' : 'Espace Réel'}
            </button>
          </div>
        </div>

        <header className="sticky top-0 z-20 bg-[#F3F5FB]/90 backdrop-blur-md border-b border-slate-200 px-4 md:px-7 py-3 flex items-center justify-between gap-3">
          <button onClick={() => setSideOpen(true)} className="lg:hidden p-2 rounded-xl border border-slate-200 bg-white">
            <Menu className="w-5 h-5" />
          </button>
          <div className="text-xs font-semibold text-slate-500">
            Connecté : <b className="text-slate-900">{currentUser.name}</b>
          </div>
          <button
            onClick={handleLogout}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 text-rose-600 text-xs font-semibold flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Déconnexion
          </button>
        </header>

        <main className="flex-1 p-4 md:p-7 max-w-[1440px] w-full mx-auto space-y-5">
          {page === 'dashboard' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-extrabold text-slate-900">Bonjour, {currentUser.name}</h1>
                  <p className="text-xs text-slate-500 mt-0.5">Tableau de bord synthétique des recrutements.</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPage('pipeline')}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold flex items-center gap-2"
                  >
                    <Kanban className="w-4 h-4" />
                    Ouvrir le Pipeline Kanban
                  </button>
                  <button
                    onClick={() => setModalState({ type: 'jobForm', job: null })}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    Nouvelle offre
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-4">
                  <div className="text-xs text-slate-500 font-semibold">Total Candidats</div>
                  <div className="text-2xl font-extrabold mt-1">{visibleCands.length}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-4">
                  <div className="text-xs text-slate-500 font-semibold">Offres Ouvertes</div>
                  <div className="text-2xl font-extrabold mt-1">{visibleJobs.filter((j) => j.status === 'Ouverte').length}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-4">
                  <div className="text-xs text-slate-500 font-semibold">Entretiens Prévus</div>
                  <div className="text-2xl font-extrabold mt-1">{visibleCands.filter((c) => c.status === 'entretien_prog').length}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-4">
                  <div className="text-xs text-slate-500 font-semibold">Embauchés</div>
                  <div className="text-2xl font-extrabold mt-1 text-emerald-600">{visibleCands.filter((c) => c.status === 'acceptee').length}</div>
                </div>
              </div>
            </div>
          )}

          {page === 'pipeline' && (
            <PipelineBoard
              cands={visibleCands}
              jobs={visibleJobs}
              settings={db.settings}
              perms={perms}
              uname={uname}
              onMoveStage={handleMoveStage}
              onDecide={(candId) => setModalState({ type: 'decide', candId })}
            />
          )}

          {page === 'offres' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h1 className="text-2xl font-extrabold">Offres d’emploi ({visibleJobs.length})</h1>
                {perms.manageJobs && (
                  <button
                    onClick={() => setModalState({ type: 'jobForm', job: null })}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    Créer un poste
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleJobs.map((j) => (
                  <div key={j.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2 text-xs">
                    <div className="font-bold text-base">{j.title}</div>
                    <div className="text-slate-500">{j.dept} · {j.status}</div>
                    <p className="text-slate-600">{j.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {page === 'excel' && (
            <ExcelManager
              jobs={visibleJobs}
              cands={visibleCands}
              interviews={db.interviews}
              currentUser={currentUser}
              uname={uname}
              onImport={(newJobs, newCands) => {
                setDb((prev) => ({
                  ...prev,
                  jobs: [...prev.jobs, ...newJobs],
                  cands: [...prev.cands, ...newCands],
                }));
                showToast(`Importé : ${newJobs.length} offre(s) et ${newCands.length} candidat(s).`);
              }}
              showToast={showToast}
            />
          )}

          {page !== 'dashboard' && page !== 'pipeline' && page !== 'offres' && page !== 'excel' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 text-xs space-y-3">
              <h2 className="font-bold text-base">Liste des candidatures ({visibleCands.length})</h2>
              <div className="divide-y divide-slate-100">
                {visibleCands.map((c) => (
                  <div key={c.id} className="py-3 flex items-center justify-between">
                    <div>
                      <b>{c.name}</b> · <span className="text-slate-500">{jobOf(c.jobId)?.title}</span>
                    </div>
                    <StatusPill status={c.status} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Modale de création de poste */}
      {modalState?.type === 'jobForm' && (
        <JobCreateModal
          onClose={() => setModalState(null)}
          onSave={(data) => {
            setDb((prev) => ({ ...prev, jobs: [...prev.jobs, { id: uid('j'), ...data }] }));
            setModalState(null);
            showToast('Offre d’emploi créée.');
          }}
        />
      )}

      {/* Modale de décision finale */}
      {modalState?.type === 'decide' && (
        <DecisionModal
          onClose={() => setModalState(null)}
          onConfirm={(decision) => handleFinalDecision(modalState.candId, decision)}
        />
      )}

      {/* Toasts */}
      <div className="fixed bottom-4 left-4 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className="bg-[#0A1233] text-white px-4 py-3 rounded-xl shadow-xl text-xs">
            {t.msg}
          </div>
        ))}
      </div>

      <RecruiterChatbot currentUser={currentUser} jobs={visibleJobs} cands={visibleCands} settings={db.settings} />
    </div>
  );
}

// ============================================================================
// SOUS-COMPOSANTS MODULAIRES
// ============================================================================
function RecruiterLoginBox({ users, onLogin, onOpenCareers }) {
  const [email, setEmail] = useState('insaf.hejaji@protrack.demo');
  const [pw, setPw] = useState('demo1234');
  const [err, setErr] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const res = await onLogin(email, pw);
    if (res) setErr(res);
  };

  return (
    <div className="w-full max-w-md space-y-5">
      <div>
        <h2 className="text-2xl font-extrabold text-slate-900">Connexion Recruteur</h2>
        <p className="text-xs text-slate-500 mt-1">Accédez au tableau de bord et au pipeline Kanban.</p>
      </div>
      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Adresse e-mail</label>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white" />
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Mot de passe</label>
          <input type="password" required value={pw} onChange={(e) => setPw(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white" />
        </div>
        {err && <p className="text-rose-600 font-semibold">{err}</p>}
        <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold">
          Se connecter
        </button>
      </form>

      <div className="space-y-1.5">
        <div className="text-[11px] font-bold uppercase text-slate-400">Collaborateurs ProTrack</div>
        <div className="max-h-48 overflow-y-auto space-y-1.5">
          {users.map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => { setEmail(u.email); setPw(u.pw); setErr(''); }}
              className="w-full flex items-center gap-2.5 p-2 rounded-xl border border-slate-200 bg-white hover:border-blue-500 text-left text-xs"
            >
              <Avatar name={u.name} size="sm" />
              <div>
                <div className="font-bold">{u.name}</div>
                <div className="text-[11px] text-slate-500">{ROLES[u.role]} · {u.email}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenCareers}
        className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#0A1233] to-[#2B55F5] text-white font-bold text-xs flex items-center justify-center gap-2"
      >
        <UserPlus className="w-4 h-4" />
        Espace Candidat : inscription, vérification e-mail & suivi
      </button>
    </div>
  );
}

function PipelineBoard({ cands, jobs, settings, perms, uname, onMoveStage, onDecide }) {
  const [draggedId, setDraggedId] = useState(null);
  const jobMap = Object.fromEntries(jobs.map((j) => [j.id, j]));

  const cols = [
    { k: 'nouvelle', l: '1. Nouvelles candidatures' },
    { k: 'preselection', l: '2. Présélection' },
    { k: 'entretien_prog', l: '3. Entretien programmé' },
    { k: 'entretien_fait', l: '4. Entretien réalisé' },
    { k: 'final', l: '5. Décision finale' },
  ];

  const matchCol = (c, k) => {
    if (k === 'nouvelle') return c.status === 'nouvelle';
    if (k === 'preselection') return c.status === 'preselection' || c.status === 'attente_eval';
    if (k === 'entretien_prog') return c.status === 'entretien_prog';
    if (k === 'entretien_fait') return c.status === 'entretien_fait' || c.status === 'decision';
    if (k === 'final') return c.status === 'acceptee' || c.status === 'rejetee';
    return false;
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Pipeline Kanban</h1>
        <p className="text-xs text-slate-500">Déplacez les cartes entre les colonnes. Les statuts candidat sont mis à jour en temps réel.</p>
      </div>
      <div className="flex gap-4 overflow-x-auto pb-4">
        {cols.map((col) => {
          const items = cands.filter((c) => matchCol(c, col.k));
          return (
            <div
              key={col.k}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (draggedId) {
                  onMoveStage(draggedId, col.k);
                  setDraggedId(null);
                }
              }}
              className="w-72 shrink-0 bg-slate-100 border border-slate-200 rounded-2xl p-3.5 flex flex-col gap-3 min-h-[450px]"
            >
              <div className="flex items-center justify-between text-xs font-bold">
                <span>{col.l}</span>
                <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-blue-600">{items.length}</span>
              </div>
              {items.map((c) => {
                const j = jobMap[c.jobId];
                const sc = scoreOf(c, j, settings.unrated);
                return (
                  <div
                    key={c.id}
                    draggable={perms.work}
                    onDragStart={() => setDraggedId(c.id)}
                    className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <b>{c.name}</b>
                      <ScoreBadge score={sc.score} complete={sc.complete} settings={settings} />
                    </div>
                    <div className="text-slate-500">{j?.title}</div>
                    <div className="flex items-center justify-between">
                      <StatusPill status={c.status} />
                      {col.k === 'entretien_fait' && perms.decide && (
                        <button
                          onClick={() => onDecide(c.id)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[10.5px]"
                        >
                          Embaucher / Refuser
                        </button>
                      )}
                    </div>
                    {c.decidedBy && <div className="text-[10px] text-slate-400">Par {uname(c.decidedBy)}</div>}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ExcelManager({ jobs, cands, interviews, currentUser, uname, onImport, showToast }) {
  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        cands.map((c) => ({
          ID: c.id,
          Nom: c.name,
          Email: c.email,
          Telephone: c.phone,
          Competences: (c.skills || []).join(', '),
          Formation: c.eduLabel,
          Experience: c.years,
        }))
      ),
      'Candidats'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        jobs.map((j) => ({
          ID: j.id,
          Poste: j.title,
          Departement: j.dept,
          Description: j.desc,
          Competences: (j.skills || []).join(', '),
          Statut: j.status,
        }))
      ),
      "Offres d'emploi"
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        cands.map((c) => ({
          ID: `APP-${c.id}`,
          Candidat: c.name,
          Poste: jobs.find((j) => j.id === c.jobId)?.title || '—',
          Date: fmtD(c.appliedAt),
          Statut: ST_MAP[c.status]?.l || c.status,
        }))
      ),
      'Candidatures'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        interviews.map((i) => ({
          ID: i.id,
          Candidat: cands.find((c) => c.id === i.candId)?.name || '—',
          Date: fmtDT(i.at),
          Type: i.mode,
          Resultat: i.report || i.status,
        }))
      ),
      'Entretiens'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        cands.flatMap((c) =>
          (c.history || []).map((h) => ({
            Candidat: c.name,
            Action: h.text,
            Date: fmtDT(h.t),
            Responsable: uname(h.by),
          }))
        )
      ),
      'Historique'
    );
    XLSX.writeFile(wb, `ProTrack_Export_${isoDay(Date.now())}.xlsx`);
    showToast('Fichier Excel exporté (5 feuilles).');
  };

  const handleImportFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet);
      const defaultJob = jobs[0];
      if (!defaultJob) {
        showToast('Créez au moins une offre avant d’importer des candidats.', 'err');
        return;
      }
      const imported = rows
        .filter((r) => r.Nom || r['Nom et Prénom'])
        .map((r) => ({
          id: uid('c'),
          name: r.Nom || r['Nom et Prénom'],
          email: r.Email || r['Adresse e-mail'] || 'candidat@mail.ma',
          phone: r.Telephone || '—',
          city: 'Casablanca',
          jobId: defaultJob.id,
          appliedAt: Date.now(),
          status: 'nouvelle',
          eduLevel: 3,
          eduLabel: r.Formation || 'Bac+3',
          eduField: 'gestion',
          school: 'Import Excel',
          skills: String(r.Competences || '').split(',').map((s) => s.trim()).filter(Boolean),
          exps: [],
          years: Number(r.Experience || 0),
          langs: ['Arabe', 'Français'],
          certs: [],
          salary: 0,
          notes: {},
          noteSrc: {},
          dupOk: [],
          mails: [],
          history: [{ t: Date.now(), by: currentUser.id, stage: 'nouvelle', text: 'Importé depuis Excel' }],
        }));
      onImport([], imported);
    };
    reader.readAsArrayBuffer(file);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 text-xs">
      <h1 className="text-xl font-extrabold">Importation & Exportation Excel (.xlsx)</h1>
      <div className="flex flex-wrap gap-3">
        <button onClick={exportExcel} className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-bold flex items-center gap-2">
          <Download className="w-4 h-4" />
          Exporter le classeur complet (5 feuilles)
        </button>
        <label className="px-4 py-2.5 rounded-xl border border-slate-200 hover:border-blue-500 font-bold flex items-center gap-2 cursor-pointer">
          <Upload className="w-4 h-4 text-blue-600" />
          Importer un fichier Excel (.xlsx)
          <input type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => handleImportFile(e.target.files?.[0])} />
        </label>
      </div>
    </div>
  );
}

function CandidatePortalRealAuth({
  db,
  currentAccount,
  onLoginAccount,
  onLogoutAccount,
  onRegisterAccount,
  onVerifyAccount,
  onBackToRecruiter,
  onSubmitApplication,
  showToast,
}) {
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register' | 'verify'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [localOtpHint, setLocalOtpHint] = useState('');
  const [err, setErr] = useState('');
  const [selectedJob, setSelectedJob] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    { role: 'assistant', text: 'Bonjour ! Posez-moi vos questions sur vos candidatures ou la préparation d’entretien.' },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  const openJobs = db.jobs.filter((j) => j.status === 'Ouverte');
  const myApps = currentAccount
    ? db.cands.filter((c) => norm(c.email) === norm(currentAccount.email))
    : [];

  const handleRegister = async (e) => {
    e.preventDefault();
    setErr('');
    if (supabase) {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { first_name: firstName.trim(), last_name: lastName.trim(), role: 'candidate' },
        },
      });
      if (error) {
        setErr(error.message);
        return;
      }
      if (data?.user) {
        onRegisterAccount({
          id: data.user.id,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          verified: false,
          createdAt: Date.now(),
          profile: {},
          notifications: [],
        });
        setAuthMode('verify');
        showToast('Un code de vérification réel a été envoyé à votre adresse e-mail.');
      }
      return;
    }

    // Mode local si Supabase n'est pas encore renseigné
    const code = String(Math.floor(100000 + Math.random() * 900000));
    onRegisterAccount({
      id: uid('ca'),
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      passwordHash: await sha256Hex(password),
      otpHash: await sha256Hex(code),
      verified: false,
      createdAt: Date.now(),
      profile: {},
      notifications: [],
    });
    setLocalOtpHint(code);
    setAuthMode('verify');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setErr('');
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setErr(error.message);
        return;
      }
      if (data?.user) {
        if (!data.user.email_confirmed_at) {
          setAuthMode('verify');
          setErr('Veuillez vérifier votre adresse e-mail avec le code reçu.');
          return;
        }
        onLoginAccount(data.user.id);
      }
      return;
    }

    const h = await sha256Hex(password);
    const found = (db.candidateAccounts || []).find((a) => norm(a.email) === norm(email) && a.passwordHash === h);
    if (!found) {
      setErr('Identifiants invalides.');
      return;
    }
    onLoginAccount(found.id);
    if (!found.verified) setAuthMode('verify');
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setErr('');
    if (supabase) {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim() || currentAccount?.email,
        token: otpCode.trim(),
        type: 'signup',
      });
      if (error) {
        setErr('Code invalide ou expiré : ' + error.message);
        return;
      }
      if (currentAccount) onVerifyAccount(currentAccount.id);
      return;
    }

    if (currentAccount) {
      const h = await sha256Hex(otpCode.trim());
      if (currentAccount.otpHash && h !== currentAccount.otpHash) {
        setErr('Code incorrect.');
        return;
      }
      onVerifyAccount(currentAccount.id);
    }
  };

  const sendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;
    const msg = chatInput.trim();
    setChatInput('');
    setChatMessages((p) => [...p, { role: 'user', text: msg }]);
    setChatLoading(true);
    try {
      const reply = await askGeminiAssistant(
        msg,
        chatMessages,
        `Candidat : ${currentAccount?.email || 'Visiteur'} | Candidatures : ${myApps.length}`,
        'candidate'
      );
      setChatMessages((p) => [...p, { role: 'assistant', text: reply }]);
    } catch (error) {
      setChatMessages((p) => [...p, { role: 'assistant', text: 'Configurez GEMINI_API_KEY sur Vercel pour activer les réponses IA.' }]);
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F5FB] flex flex-col">
      <header className="bg-gradient-to-r from-[#0A1233] to-[#2B55F5] text-white px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BrandLogo size={36} />
          <span className="font-bold text-lg">ProTrack Carrières</span>
        </div>
        <div className="flex items-center gap-2">
          {currentAccount && (
            <button onClick={onLogoutAccount} className="px-3 py-1.5 rounded-xl bg-rose-500/20 text-xs font-semibold">
              Déconnexion
            </button>
          )}
          <button onClick={onBackToRecruiter} className="px-3 py-1.5 rounded-xl border border-white/30 text-xs font-semibold">
            Espace Recruteur
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto p-6 space-y-6">
        {(!currentAccount || !currentAccount.verified) && (
          <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-2xl p-6 space-y-4 text-xs">
            {authMode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-3">
                <h1 className="text-lg font-extrabold">Connexion Espace Candidat</h1>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Adresse e-mail" className="w-full px-3 py-2.5 rounded-xl border border-slate-200" />
                <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mot de passe" className="w-full px-3 py-2.5 rounded-xl border border-slate-200" />
                {err && <p className="text-rose-600 font-semibold">{err}</p>}
                <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-bold">Se connecter</button>
                <button type="button" onClick={() => setAuthMode('register')} className="w-full text-blue-600 font-bold">Créer un compte candidat</button>
              </form>
            )}

            {authMode === 'register' && (
              <form onSubmit={handleRegister} className="space-y-3">
                <h1 className="text-lg font-extrabold">Créer un compte candidat</h1>
                <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Prénom" className="w-full px-3 py-2.5 rounded-xl border border-slate-200" />
                <input required value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Nom" className="w-full px-3 py-2.5 rounded-xl border border-slate-200" />
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Adresse e-mail" className="w-full px-3 py-2.5 rounded-xl border border-slate-200" />
                <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mot de passe (min 6 caractères)" className="w-full px-3 py-2.5 rounded-xl border border-slate-200" />
                {err && <p className="text-rose-600 font-semibold">{err}</p>}
                <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-bold">S’inscrire et recevoir le code</button>
                <button type="button" onClick={() => setAuthMode('login')} className="w-full text-slate-500">Déjà inscrit ? Se connecter</button>
              </form>
            )}

            {authMode === 'verify' && (
              <form onSubmit={handleVerify} className="space-y-3">
                <h1 className="text-lg font-extrabold flex items-center gap-2"><MailCheck className="w-5 h-5 text-blue-600" /> Vérification e-mail</h1>
                <p className="text-slate-600">Saisissez le code envoyé à <b>{email || currentAccount?.email}</b>.</p>
                {localOtpHint && <div className="p-2 rounded bg-amber-50 text-amber-900">Code : <b>{localOtpHint}</b></div>}
                <input required value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder="Code de vérification" className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-center font-bold tracking-widest" />
                {err && <p className="text-rose-600 font-semibold">{err}</p>}
                <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold">Confirmer mon e-mail</button>
              </form>
            )}
          </div>
        )}

        {currentAccount && currentAccount.verified && (
          <div className="space-y-4">
            <h1 className="text-xl font-extrabold">Mes candidatures ({myApps.length})</h1>
            {myApps.map((c) => {
              const j = db.jobs.find((x) => x.id === c.jobId);
              return (
                <div key={c.id} className="bg-white border border-slate-200 rounded-2xl p-5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-base">{j?.title}</div>
                    <div className="text-slate-500">Envoyée le {fmtD(c.appliedAt)}</div>
                  </div>
                  <StatusPill status={c.status} />
                </div>
              );
            })}
          </div>
        )}

        <div className="space-y-3">
          <h2 className="text-lg font-extrabold">Offres d’emploi ouvertes ({openJobs.length})</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {openJobs.map((j) => (
              <div key={j.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2 text-xs">
                <div className="font-bold text-base">{j.title}</div>
                <p className="text-slate-600">{j.desc}</p>
                <button
                  onClick={() => {
                    if (!currentAccount?.verified) {
                      showToast('Veuillez vous connecter et vérifier votre e-mail pour postuler.', 'warn');
                      return;
                    }
                    onSubmitApplication(
                      j,
                      {
                        name: `${currentAccount.firstName} ${currentAccount.lastName}`,
                        email: currentAccount.email,
                        phone: '+212 6 00 00 00 00',
                        eduLevel: 3,
                        eduLabel: j.eduReq,
                        eduField: 'gestion',
                        skills: j.skills,
                        years: j.expYears,
                      },
                      currentAccount.id
                    );
                  }}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold"
                >
                  Postuler
                </button>
              </div>
            ))}
          </div>
        </div>
      </main>

      <button
        onClick={() => setChatOpen((v) => !v)}
        className="fixed bottom-5 right-5 z-40 px-4 py-3 rounded-full bg-blue-600 text-white shadow-xl text-xs font-bold flex items-center gap-2"
      >
        <Bot className="w-5 h-5" />
        Assistant IA Carrière
      </button>

      {chatOpen && (
        <div className="fixed bottom-20 right-5 z-50 w-96 max-w-[92vw] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col h-96 overflow-hidden text-xs">
          <div className="bg-[#0A1233] text-white px-4 py-3 flex items-center justify-between font-bold">
            <span>Assistant IA Carrière</span>
            <button onClick={() => setChatOpen(false)}><X className="w-4 h-4" /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-slate-50">
            {chatMessages.map((m, i) => (
              <div key={i} className={`p-2.5 rounded-xl ${m.role === 'user' ? 'bg-blue-600 text-white ml-8' : 'bg-white border border-slate-200 mr-8'}`}>
                {m.text}
              </div>
            ))}
          </div>
          <form onSubmit={sendChat} className="p-2 border-t border-slate-200 flex gap-2">
            <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Votre question…" className="flex-1 px-3 py-2 rounded-xl border border-slate-200" />
            <button type="submit" className="p-2 rounded-xl bg-blue-600 text-white"><Send className="w-4 h-4" /></button>
          </form>
        </div>
      )}
    </div>
  );
}

function RecruiterChatbot({ currentUser, jobs, cands, settings }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    { role: 'assistant', text: `Bonjour ${currentUser.name} ! Comment puis-je vous aider sur vos recrutements ?` },
  ]);
  const [input, setInput] = useState('');

  const send = async (e) => {
    e.preventDefault();
    if (!input.trim()) return;
    const msg = input.trim();
    setInput('');
    setMessages((p) => [...p, { role: 'user', text: msg }]);
    try {
      const reply = await askGeminiAssistant(
        msg,
        messages,
        `Recruteur : ${currentUser.name} | Postes : ${jobs.map((j) => j.title).join(', ')} | Candidats : ${cands.length}`,
        'recruiter'
      );
      setMessages((p) => [...p, { role: 'assistant', text: reply }]);
    } catch (err) {
      setMessages((p) => [...p, { role: 'assistant', text: 'Configurez GEMINI_API_KEY dans Vercel pour activer l’assistant IA.' }]);
    }
  };

  return (
    <>
      <button onClick={() => setOpen((v) => !v)} className="fixed bottom-5 right-5 z-40 px-4 py-3 rounded-full bg-[#0A1233] text-white shadow-xl text-xs font-bold flex items-center gap-2">
        <Bot className="w-5 h-5" />
        Assistant IA Recruteur
      </button>
      {open && (
        <div className="fixed bottom-20 right-5 z-50 w-96 max-w-[92vw] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col h-96 overflow-hidden text-xs">
          <div className="bg-[#0A1233] text-white px-4 py-3 flex items-center justify-between font-bold">
            <span>Assistant IA Recruteur</span>
            <button onClick={() => setOpen(false)}><X className="w-4 h-4" /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-slate-50">
            {messages.map((m, i) => (
              <div key={i} className={`p-2.5 rounded-xl ${m.role === 'user' ? 'bg-blue-600 text-white ml-8' : 'bg-white border border-slate-200 mr-8'}`}>
                {m.text}
              </div>
            ))}
          </div>
          <form onSubmit={send} className="p-2 border-t border-slate-200 flex gap-2">
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Posez une question…" className="flex-1 px-3 py-2 rounded-xl border border-slate-200" />
            <button type="submit" className="p-2 rounded-xl bg-blue-600 text-white"><Send className="w-4 h-4" /></button>
          </form>
        </div>
      )}
    </>
  );
}

function JobCreateModal({ onClose, onSave }) {
  const [title, setTitle] = useState('');
  const [dept, setDept] = useState('Finance');
  const [desc, setDesc] = useState('');
  const [skills, setSkills] = useState('Excel, Comptabilité');

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 grid place-items-center p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave({
            title,
            dept,
            desc,
            eduReq: 'Bac+3',
            eduLevel: 3,
            eduFields: ['gestion', 'finance', 'informatique'],
            skills: skills.split(',').map((s) => s.trim()).filter(Boolean),
            expYears: 2,
            availability: 'Immédiate',
            published: Date.now(),
            deadline: Date.now() + 30 * DAY,
            status: 'Ouverte',
            weights: DEFW(),
            managerIds: [],
          });
        }}
        className="bg-white rounded-2xl p-6 w-full max-w-md space-y-3 text-xs"
      >
        <div className="flex items-center justify-between font-bold text-base">
          <span>Nouvelle offre d’emploi</span>
          <button type="button" onClick={onClose}><X className="w-4 h-4" /></button>
        </div>
        <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Intitulé du poste" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
        <input required value={dept} onChange={(e) => setDept(e.target.value)} placeholder="Département" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
        <textarea required value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
        <input value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="Compétences (virgules)" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
        <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-bold">Enregistrer l’offre</button>
      </form>
    </div>
  );
}

function DecisionModal({ onClose, onConfirm }) {
  const [val, setVal] = useState('acceptee');
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 grid place-items-center p-4">
      <div className="bg-white rounded-2xl p-6 w-full max-w-md space-y-4 text-xs">
        <div className="flex items-center justify-between font-bold text-base">
          <span>Décision finale du recruteur</span>
          <button onClick={onClose}><X className="w-4 h-4" /></button>
        </div>
        <label className="flex items-center gap-2 p-3 rounded-xl border border-emerald-200 bg-emerald-50 font-bold text-emerald-800">
          <input type="radio" checked={val === 'acceptee'} onChange={() => setVal('acceptee')} />
          Accepter / Embaucher
        </label>
        <label className="flex items-center gap-2 p-3 rounded-xl border border-rose-200 bg-rose-50 font-bold text-rose-800">
          <input type="radio" checked={val === 'rejetee'} onChange={() => setVal('rejetee')} />
          Refuser la candidature
        </label>
        <button onClick={() => onConfirm(val)} className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-bold">
          Confirmer la décision
        </button>
      </div>
    </div>
  );
}