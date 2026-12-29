/** Bundesländer mit eigenen gesetzlichen Feiertagen (ISO 3166-2). */
export const GERMAN_STATES = {
  'DE-BW': 'Baden-Württemberg',
  'DE-BY': 'Bayern',
  'DE-BE': 'Berlin',
  'DE-BB': 'Brandenburg',
  'DE-HB': 'Bremen',
  'DE-HH': 'Hamburg',
  'DE-HE': 'Hessen',
  'DE-MV': 'Mecklenburg-Vorpommern',
  'DE-NI': 'Niedersachsen',
  'DE-NW': 'Nordrhein-Westfalen',
  'DE-RP': 'Rheinland-Pfalz',
  'DE-SL': 'Saarland',
  'DE-SN': 'Sachsen',
  'DE-ST': 'Sachsen-Anhalt',
  'DE-SH': 'Schleswig-Holstein',
  'DE-TH': 'Thüringen',
};

/**
 * Lässt nur gesetzliche Feiertage übrig, die am gewählten Ort gelten.
 * Nager.Date liefert auch schulfreie Landespatrone (z. B. Josefstag, Typ
 * "School") und Feiertage einzelner Bundesländer (`counties`).
 */
export function filterPublicHolidays(holidays, region) {
  return holidays.filter((holiday) => {
    if (Array.isArray(holiday?.types) && !holiday.types.includes('Public')) {
      return false;
    }
    const counties = holiday?.counties;
    if (!Array.isArray(counties) || counties.length === 0) {
      return true;
    }
    return Boolean(region) && counties.includes(region);
  });
}
