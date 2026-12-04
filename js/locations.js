// Places for the Geography and Company Headquarters filters. Each place is written most-specific first,
// "San Francisco, California, United States", so a filter on "California, United States" also matches
// everyone in San Francisco. People can only sign up from the United States (see domain.js), so
// US_LOCATIONS is what a person picks from; LOCATIONS is the longer list teams search for headquarters.

const STATES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware',
  DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
  KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
  MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico',
  NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island',
  SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
  WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', PR: 'Puerto Rico',
};

// Larger US cities and well-known tech and business hubs, as "City|state code".
const US_CITY_CODES = `New York|NY,Brooklyn|NY,Buffalo|NY,Rochester|NY,Albany|NY,Syracuse|NY,White Plains|NY,Los Angeles|CA,San Diego|CA,San Jose|CA,San Francisco|CA,Oakland|CA,
Fresno|CA,Sacramento|CA,Long Beach|CA,Irvine|CA,Santa Monica|CA,Pasadena|CA,Palo Alto|CA,Mountain View|CA,Sunnyvale|CA,Santa Clara|CA,Menlo Park|CA,Redwood City|CA,
San Mateo|CA,Cupertino|CA,Fremont|CA,Berkeley|CA,Santa Barbara|CA,Santa Cruz|CA,Burbank|CA,Culver City|CA,Newport Beach|CA,Anaheim|CA,Riverside|CA,Bakersfield|CA,Stockton|CA,
Chicago|IL,Naperville|IL,Aurora|IL,Springfield|IL,Houston|TX,Dallas|TX,Austin|TX,San Antonio|TX,Fort Worth|TX,Plano|TX,Irving|TX,Frisco|TX,El Paso|TX,Arlington|TX,
Phoenix|AZ,Tucson|AZ,Scottsdale|AZ,Tempe|AZ,Mesa|AZ,Chandler|AZ,Philadelphia|PA,Pittsburgh|PA,Harrisburg|PA,King of Prussia|PA,Jacksonville|FL,Miami|FL,Tampa|FL,Orlando|FL,
St. Petersburg|FL,Fort Lauderdale|FL,Boca Raton|FL,Tallahassee|FL,Columbus|OH,Cleveland|OH,Cincinnati|OH,Toledo|OH,Dayton|OH,Akron|OH,Charlotte|NC,Raleigh|NC,Durham|NC,
Greensboro|NC,Winston-Salem|NC,Cary|NC,Indianapolis|IN,Fort Wayne|IN,Seattle|WA,Bellevue|WA,Redmond|WA,Tacoma|WA,Spokane|WA,Kirkland|WA,Denver|CO,Boulder|CO,Colorado Springs|CO,
Fort Collins|CO,Washington|DC,Boston|MA,Cambridge|MA,Worcester|MA,Waltham|MA,Burlington|MA,Springfield|MA,Nashville|TN,Memphis|TN,Knoxville|TN,Chattanooga|TN,Detroit|MI,
Ann Arbor|MI,Grand Rapids|MI,Lansing|MI,Oklahoma City|OK,Tulsa|OK,Portland|OR,Eugene|OR,Salem|OR,Las Vegas|NV,Reno|NV,Henderson|NV,Louisville|KY,Lexington|KY,Baltimore|MD,
Bethesda|MD,Rockville|MD,Annapolis|MD,Milwaukee|WI,Madison|WI,Green Bay|WI,Albuquerque|NM,Santa Fe|NM,Kansas City|MO,St. Louis|MO,Omaha|NE,Lincoln|NE,Minneapolis|MN,
St. Paul|MN,Rochester|MN,Atlanta|GA,Savannah|GA,Augusta|GA,Alpharetta|GA,New Orleans|LA,Baton Rouge|LA,Virginia Beach|VA,Richmond|VA,Arlington|VA,McLean|VA,Reston|VA,
Alexandria|VA,Norfolk|VA,Honolulu|HI,Anchorage|AK,Salt Lake City|UT,Provo|UT,Lehi|UT,Boise|ID,Birmingham|AL,Huntsville|AL,Montgomery|AL,Newark|NJ,Jersey City|NJ,Princeton|NJ,
Hoboken|NJ,Edison|NJ,Hartford|CT,Stamford|CT,New Haven|CT,Greenwich|CT,Providence|RI,Wilmington|DE,Charleston|SC,Columbia|SC,Greenville|SC,Little Rock|AR,Bentonville|AR,
Jackson|MS,Des Moines|IA,Cedar Rapids|IA,Wichita|KS,Overland Park|KS,Manchester|NH,Portsmouth|NH,Portland|ME,Burlington|VT,Sioux Falls|SD,Fargo|ND,Billings|MT,Cheyenne|WY,
Charleston|WV,San Juan|PR`;

const COUNTRIES = `Afghanistan,Albania,Algeria,Andorra,Angola,Antigua and Barbuda,Argentina,Armenia,Australia,Austria,Azerbaijan,Bahamas,Bahrain,Bangladesh,Barbados,Belarus,Belgium,Belize,
Benin,Bhutan,Bolivia,Bosnia and Herzegovina,Botswana,Brazil,Brunei,Bulgaria,Burkina Faso,Burundi,Cabo Verde,Cambodia,Cameroon,Canada,Central African Republic,Chad,Chile,China,Colombia,
Comoros,Congo,Costa Rica,Côte d'Ivoire,Croatia,Cuba,Cyprus,Czechia,Democratic Republic of the Congo,Denmark,Djibouti,Dominica,Dominican Republic,Ecuador,Egypt,El Salvador,
Equatorial Guinea,Eritrea,Estonia,Eswatini,Ethiopia,Fiji,Finland,France,Gabon,Gambia,Georgia,Germany,Ghana,Greece,Grenada,Guatemala,Guinea,Guinea-Bissau,Guyana,Haiti,Honduras,
Hong Kong,Hungary,Iceland,India,Indonesia,Iran,Iraq,Ireland,Israel,Italy,Jamaica,Japan,Jordan,Kazakhstan,Kenya,Kiribati,Kosovo,Kuwait,Kyrgyzstan,Laos,Latvia,Lebanon,Lesotho,Liberia,
Libya,Liechtenstein,Lithuania,Luxembourg,Macau,Madagascar,Malawi,Malaysia,Maldives,Mali,Malta,Marshall Islands,Mauritania,Mauritius,Mexico,Micronesia,Moldova,Monaco,Mongolia,
Montenegro,Morocco,Mozambique,Myanmar,Namibia,Nauru,Nepal,Netherlands,New Zealand,Nicaragua,Niger,Nigeria,North Korea,North Macedonia,Norway,Oman,Pakistan,Palau,Palestine,Panama,
Papua New Guinea,Paraguay,Peru,Philippines,Poland,Portugal,Qatar,Romania,Russia,Rwanda,Saint Kitts and Nevis,Saint Lucia,Saint Vincent and the Grenadines,Samoa,San Marino,
Saudi Arabia,Senegal,Serbia,Seychelles,Sierra Leone,Singapore,Slovakia,Slovenia,Solomon Islands,Somalia,South Africa,South Korea,South Sudan,Spain,Sri Lanka,Sudan,Suriname,Sweden,
Switzerland,Syria,Taiwan,Tajikistan,Tanzania,Thailand,Timor-Leste,Togo,Tonga,Trinidad and Tobago,Tunisia,Türkiye,Turkmenistan,Tuvalu,Uganda,Ukraine,United Arab Emirates,United Kingdom,
Uruguay,Uzbekistan,Vanuatu,Vatican City,Venezuela,Vietnam,Yemen,Zambia,Zimbabwe`;

// Well-known business cities outside the US, as "City|Country" (headquarters only).
const WORLD_CITY_CODES = `Toronto|Canada,Vancouver|Canada,Montreal|Canada,Calgary|Canada,Ottawa|Canada,London|United Kingdom,Manchester|United Kingdom,Edinburgh|United Kingdom,Cambridge|United Kingdom,
Dublin|Ireland,Paris|France,Berlin|Germany,Munich|Germany,Frankfurt|Germany,Hamburg|Germany,Amsterdam|Netherlands,Brussels|Belgium,Zurich|Switzerland,Geneva|Switzerland,Stockholm|Sweden,
Copenhagen|Denmark,Oslo|Norway,Helsinki|Finland,Madrid|Spain,Barcelona|Spain,Lisbon|Portugal,Milan|Italy,Rome|Italy,Vienna|Austria,Warsaw|Poland,Prague|Czechia,Tel Aviv|Israel,
Dubai|United Arab Emirates,Abu Dhabi|United Arab Emirates,Riyadh|Saudi Arabia,Istanbul|Türkiye,Cairo|Egypt,Lagos|Nigeria,Nairobi|Kenya,Johannesburg|South Africa,Cape Town|South Africa,
Mumbai|India,Bengaluru|India,Delhi|India,Hyderabad|India,Chennai|India,Pune|India,Singapore|Singapore,Kuala Lumpur|Malaysia,Jakarta|Indonesia,Bangkok|Thailand,Manila|Philippines,
Ho Chi Minh City|Vietnam,Hong Kong|Hong Kong,Shenzhen|China,Shanghai|China,Beijing|China,Taipei|Taiwan,Seoul|South Korea,Tokyo|Japan,Osaka|Japan,Sydney|Australia,Melbourne|Australia,
Auckland|New Zealand,Mexico City|Mexico,São Paulo|Brazil,Rio de Janeiro|Brazil,Buenos Aires|Argentina,Santiago|Chile,Bogotá|Colombia,Lima|Peru`;

const sort = (a) => [...a].sort((x, y) => x.localeCompare(y));
const US = 'United States';

const stateNames = Object.values(STATES);
const usCities = US_CITY_CODES.replace(/\n/g, '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const [c, st] = s.split('|'); return `${c}, ${STATES[st]}, ${US}`; });
const countryNames = COUNTRIES.replace(/\n/g, '').split(',').map((s) => s.trim()).filter(Boolean);
const worldCities = WORLD_CITY_CODES.replace(/\n/g, '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const [c, k] = s.split('|'); return `${c}, ${k}`; });

/** Everywhere a person can be based: the country, each state, and the larger cities. */
export const US_LOCATIONS = [US, ...sort(stateNames.map((s) => `${s}, ${US}`)), ...sort(usCities)];
/** Everywhere a team can filter on: every country, US states and cities, and major cities elsewhere. */
export const LOCATIONS = [US, ...sort(countryNames.filter((c) => c !== US && c !== 'United States')), ...sort(stateNames.map((s) => `${s}, ${US}`)), ...sort(usCities), ...sort(worldCities)];

const norm = (s) => String(s || '').trim().toLowerCase();
const LOC_SET = new Set(LOCATIONS.map(norm));
export const knownLocation = (s) => LOC_SET.has(norm(s));
const US_SET = new Set(US_LOCATIONS.map(norm));
export const knownUSLocation = (s) => US_SET.has(norm(s));

/**
 * Does a place fall inside a filter place? "San Francisco, California, United States" is inside
 * "California, United States" and inside "United States". Case-insensitive; a blank place never matches.
 */
export function inPlace(place, filter) {
  const p = norm(place), f = norm(filter);
  if (!p || !f) return false;
  return p === f || p.endsWith(`, ${f}`);
}

/** Up to `max` places matching what was typed: names that start with it first, then names containing it. */
export function searchPlaces(list, q, max = 40) {
  const s = norm(q);
  if (!s) return list.slice(0, max);
  const starts = [], has = [];
  for (const v of list) { const n = norm(v); (n.startsWith(s) ? starts : n.includes(s) ? has : []).push(v); }
  return [...starts, ...has].slice(0, max);
}
