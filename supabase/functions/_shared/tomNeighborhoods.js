import { registeredNeighborhood } from './reportNeighborhoods.js';
import { TOM_CITY } from './tomCivic.js';

export function createNeighborhoodLookup({ supabaseUrl, anonKey, fetcher = fetch }) {
  let names = [], expires = 0;
  return async name => {
    if (Date.now() >= expires) {
      const response = await fetcher(supabaseUrl + '/rest/v1/bairros?select=name&city_id=eq.' + TOM_CITY.id, {
        headers: { apikey: anonKey, Authorization: 'Bearer ' + anonKey }, signal: AbortSignal.timeout(3000),
      });
      if (!response.ok) throw new Error('Cadastro de bairros indisponível');
      names = await response.json();
      expires = Date.now() + 300000;
    }
    return registeredNeighborhood(name, names);
  };
}
