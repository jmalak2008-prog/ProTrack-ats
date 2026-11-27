export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Clé GEMINI_API_KEY non configurée sur le serveur Vercel.' });
  }

  try {
    const { prompt, history = [], contextSummary = '', persona = 'candidate' } = req.body || {};
    if (!prompt) {
      return res.status(400).json({ error: 'Message manquant.' });
    }

    const systemInstruction =
      persona === 'recruiter'
        ? `Tu es l'Assistant IA Recrutement de ProTrack ATS destiné aux recruteurs et managers habilités.
- Exploite uniquement les données de recrutement autorisées fournies dans le contexte ci-dessous.
- Aide à analyser les CV, comparer les compétences des candidats aux critères des postes, proposer des questions d'entretien, rédiger des fiches de poste et synthétiser l'avancement du pipeline.
- RÈGLE ABSOLUE : Ne prends jamais une décision finale d'embauche ou de refus à la place du recruteur.
- Réponds en français professionnel et structuré.

DONNÉES ACCESSIBLES :
${contextSummary}`
        : `Tu es l'Assistant Carrière intelligent de ProTrack ATS.
- Utilise uniquement les informations fournies concernant ce candidat et les offres publiques.
- Ne révèle jamais d'informations sur d'autres candidats, ni les notes internes des recruteurs.
- Aide sur les 6 étapes du recrutement, le statut de candidature, l'amélioration de CV, les lettres de motivation et la préparation d'entretien.

CONTEXTE :
${contextSummary}`;

    const contents = [
      ...history.slice(-8).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.text }],
      })),
      { role: 'user', parts: [{ text: prompt }] },
    ];

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents,
          systemInstruction: { parts: [{ text: systemInstruction }] },
        }),
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({ error: data?.error?.message || 'Erreur API Gemini' });
    }

    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'Aucune réponse générée.';
    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(500).json({ error: 'Erreur interne du serveur IA.' });
  }
}