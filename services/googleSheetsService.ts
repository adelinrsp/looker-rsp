
import { Lead, CompanyExpense, EditorialEvent } from '../types';

const PLANNING_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyokYHBUlT1pZlDMwlmLEQsDXS_WJrzVZetjc7Y4LWtVbsZy4fxXAZj1tRmb__-IVidtQ/exec';

/**
 * Fonction générique pour effectuer un fetch sur Google Apps Script.
 */
async function fetchFromScript(url: string, params: Record<string, string>, timeoutMs = 25000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
    console.warn(`[GAS DEBUG] Timeout (${timeoutMs}ms) pour ${params.type} — abandon`);
  }, timeoutMs);

  try {
    const queryParams = new URLSearchParams(params);
    const finalUrl = `${url}${url.includes('?') ? '&' : '?'}${queryParams.toString()}`;

    console.log(`[GAS DEBUG] Tentative de lecture (${params.type}) :`, finalUrl);

    const response = await fetch(finalUrl, {
      method: 'GET',
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.error(`[GAS DEBUG] Erreur HTTP ${response.status} pour ${params.type}`);
      return [];
    }

    const data = await response.json();
    console.log(`[GAS DEBUG] Données brutes reçues pour ${params.type} :`, data);

    // Stratégie de récupération flexible :
    // 1. Si c'est déjà un tableau
    if (Array.isArray(data)) {
      return data;
    }
    
    // 2. Si c'est un objet qui contient un tableau sous la clé 'data' ou sous le nom du type
    if (data && typeof data === 'object') {
      if (Array.isArray(data.data)) return data.data;
      if (Array.isArray(data[params.type])) return data[params.type];
      
      // 3. Si l'objet contient une seule clé qui est un tableau (cas fréquent)
      const firstKey = Object.keys(data)[0];
      if (firstKey && Array.isArray(data[firstKey])) {
        return data[firstKey];
      }
    }
    
    console.warn(`[GAS DEBUG] Aucun tableau de données trouvé dans la réponse pour ${params.type}`);
    return [];
  } catch (err: any) {
    clearTimeout(timeoutId);
    if (err?.name === 'AbortError') {
      console.warn(`[GAS DEBUG] Requête annulée (timeout) pour ${params.type}`);
    } else {
      console.error(`[GAS DEBUG] Erreur de communication pour ${params.type} :`, err);
    }
    return [];
  }
}

export async function fetchLeads(scriptUrl: string): Promise<Lead[]> {
  const data = await fetchFromScript(scriptUrl, { type: 'leads' });
  return data.map((item: any) => ({
    ...item,
    notes: item.notes ? String(item.notes).split(' | ').filter(Boolean) : []
  }));
}

export async function fetchExpenses(scriptUrl: string): Promise<CompanyExpense[]> {
  return await fetchFromScript(scriptUrl, { type: 'expenses' });
}

export async function fetchEditorialPlanning(): Promise<EditorialEvent[]> {
  const data = await fetchFromScript(PLANNING_SCRIPT_URL, { type: 'planning' });
  return data.map((item: any) => ({
    titre: item['Titre'] || '',
    type: item['Type'] || '',
    reseaux: item['Réseaux'] || '',
    datePublication: item['Date de publication'] || '',
    boost: item['Boost'] || 'FALSE',
    montantEngage: item['Montant engagé'] || '',
  })).filter((e: EditorialEvent) => e.datePublication !== '');
}

export async function updateLead(scriptUrl: string, lead: Lead): Promise<void> {
  try {
    const payload = {
      ...lead,
      notes: Array.isArray(lead.notes) ? lead.notes.join(' | ') : lead.notes
    };
    
    await fetch(scriptUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    console.error("Erreur Update Lead:", err);
    throw err;
  }
}
