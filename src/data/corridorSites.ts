export interface CorridorSiteCoords {
  canonicalName: string;
  region: string;
  latitude: number;
  longitude: number;
  elevationFt: number;
  aliases: string[];
}

/**
 * Built-in I-15 corridor coordinate & elevation dictionary (Southern NV, Northern AZ, Utah)
 * Used to cross-reference imported CHIRP / CSV site names (including 7–8 char truncated labels).
 */
export const CORRIDOR_COORDINATE_DICTIONARY: CorridorSiteCoords[] = [
  {
    canonicalName: 'Mount Potosi',
    region: 'Las Vegas South / Goodsprings, NV',
    latitude: 35.9672,
    longitude: -115.5019,
    elevationFt: 8514,
    aliases: ['potosi', 'mtpotosi', 'mountpotosi', 'potisi', 'goodspr', 'goodsprings'],
  },
  {
    canonicalName: 'Angel Peak',
    region: 'Spring Mountains / Kyle Canyon, NV',
    latitude: 36.3186,
    longitude: -115.5742,
    elevationFt: 8940,
    aliases: ['angelpk', 'angelpeak', 'angel', 'kylecyn'],
  },
  {
    canonicalName: 'Henderson / Black Mountain',
    region: 'Henderson / Las Vegas SE, NV',
    latitude: 35.9317,
    longitude: -115.0439,
    elevationFt: 5092,
    aliases: ['henderso', 'henderson', 'blackmtn', 'blackmountain', 'blkmtn', 'hendo'],
  },
  {
    canonicalName: 'Apex Peak',
    region: 'North Las Vegas / I-15 North, NV',
    latitude: 36.3294,
    longitude: -114.9255,
    elevationFt: 3520,
    aliases: ['apex', 'apexpeak', 'apexpk', 'nlasvega', 'nlv'],
  },
  {
    canonicalName: 'Gass Peak',
    region: 'North Las Vegas / Desert Range, NV',
    latitude: 36.4044,
    longitude: -115.1889,
    elevationFt: 6943,
    aliases: ['gasspk', 'gasspeak', 'gass'],
  },
  {
    canonicalName: 'Mount Charleston',
    region: 'Spring Mountains / Las Vegas West, NV',
    latitude: 36.2716,
    longitude: -115.6956,
    elevationFt: 11916,
    aliases: ['mtcharle', 'charlest', 'charleston', 'mtcharleston'],
  },
  {
    canonicalName: 'Blue Diamond / Arden',
    region: 'Southwest Las Vegas, NV',
    latitude: 36.0469,
    longitude: -115.405,
    elevationFt: 3395,
    aliases: ['bluediam', 'arden', 'sloan', 'redrocknv'],
  },
  {
    canonicalName: 'Logandale / Moapa Valley',
    region: 'Moapa Valley / Valley of Fire, NV',
    latitude: 36.6094,
    longitude: -114.4819,
    elevationFt: 1385,
    aliases: ['logandal', 'logandale', 'overton', 'moapa', 'valleyof'],
  },
  {
    canonicalName: 'Virgin Peak',
    region: 'Mesquite / AZ Strip, NV-AZ',
    latitude: 36.6022,
    longitude: -114.1114,
    elevationFt: 8064,
    aliases: ['virginpk', 'virginpeak', 'mesquite', 'bunkerv', 'goldbutt'],
  },
  {
    canonicalName: 'Utah Hill Summit',
    region: 'Virgin River Gorge / Ivins, AZ-UT',
    latitude: 37.1358,
    longitude: -113.8442,
    elevationFt: 5300,
    aliases: ['utahhill', 'utahhil', 'uthill', 'virgingo', 'gorge'],
  },
  {
    canonicalName: 'Webbs Hill / St. George',
    region: 'St. George / Sand Hollow, UT',
    latitude: 37.0658,
    longitude: -113.5758,
    elevationFt: 3190,
    aliases: ['webbshil', 'webbshill', 'webbs', 'stgeorge', 'stg', 'sandholl', 'hurrican'],
  },
  {
    canonicalName: 'Red Mountain / Ivins',
    region: 'Ivins / St. George, UT',
    latitude: 37.182,
    longitude: -113.681,
    elevationFt: 4780,
    aliases: ['redmtn', 'redmount', 'ivins', 'santacla'],
  },
  {
    canonicalName: 'Pine Valley / Signal Peak',
    region: 'Southern Utah High Country, UT',
    latitude: 37.3197,
    longitude: -113.4892,
    elevationFt: 10365,
    aliases: ['pinevall', 'pinevalley', 'signalpk', 'signalpeak'],
  },
  {
    canonicalName: 'Kolob Terrace',
    region: 'Zion West / Virgin, UT',
    latitude: 37.3621,
    longitude: -113.0914,
    elevationFt: 8120,
    aliases: ['kolob', 'kolobter', 'zion'],
  },
  {
    canonicalName: 'Blowhard Mountain / Iron County',
    region: 'Iron County / Cedar City, UT',
    latitude: 37.6514,
    longitude: -112.8511,
    elevationFt: 10685,
    aliases: ['blowhard', 'ironcoun', 'ironco', 'ironcnty', 'ironmtn', 'cedarcit', 'cedarmtn', 'brianhea', 'parowan'],
  },
  {
    canonicalName: 'Frisco Peak / Beaver',
    region: 'Beaver / Milford Corridor, UT',
    latitude: 38.5205,
    longitude: -113.2878,
    elevationFt: 9660,
    aliases: ['friscopk', 'friscope', 'frisco', 'beaver', 'milford'],
  },
  {
    canonicalName: 'Monroe Peak / Richfield',
    region: 'Richfield / Paiute Trail, UT',
    latitude: 38.5389,
    longitude: -112.0736,
    elevationFt: 11227,
    aliases: ['monroepk', 'monroepe', 'monroe', 'richfiel', 'paiute', 'sevier'],
  },
  {
    canonicalName: 'Fillmore / Pahvant Range',
    region: 'Fillmore / Millard County, UT',
    latitude: 38.9688,
    longitude: -112.2385,
    elevationFt: 9280,
    aliases: ['fillmore', 'pahvant', 'millard', 'kanosh', 'scipio'],
  },
  {
    canonicalName: 'Nephi Peak / Juab',
    region: 'Nephi / Little Sahara, UT',
    latitude: 39.7102,
    longitude: -111.7621,
    elevationFt: 9640,
    aliases: ['nephi', 'nephipk', 'mtnebo', 'juab', 'sahara'],
  },
  {
    canonicalName: 'West Mountain / Payson',
    region: 'South Utah Valley / Payson, UT',
    latitude: 40.0886,
    longitude: -111.8211,
    elevationFt: 6904,
    aliases: ['westmtn', 'payson', 'spanishf', 'santaqui'],
  },
  {
    canonicalName: 'Lake Mountain / North Utah Lake',
    region: 'Provo / Lehi / Five Mile Pass, UT',
    latitude: 40.2814,
    longitude: -111.9033,
    elevationFt: 7690,
    aliases: ['nlakeut', 'nlake', 'northlak', 'lakemtn', 'lakemoun', 'provo', 'lehi', 'utahlake', 'fivemile', 'orem', 'saratoga'],
  },
  {
    canonicalName: 'Farnsworth Peak / Oquirrh',
    region: 'Salt Lake Valley / Oquirrh, UT',
    latitude: 40.6594,
    longitude: -112.2017,
    elevationFt: 9035,
    aliases: ['farnswor', 'farnsworth', 'oquirrh', 'saltlake', 'slc', 'slvalley', 'draper', 'sandy'],
  },
  {
    canonicalName: 'Nelson Peak',
    region: 'Salt Lake / Tooele, UT',
    latitude: 40.6085,
    longitude: -112.2008,
    elevationFt: 9359,
    aliases: ['nelsonpk', 'nelsonpe', 'nelson', 'tooele'],
  },
  {
    canonicalName: 'Ensign Peak',
    region: 'Salt Lake City North, UT',
    latitude: 40.7944,
    longitude: -111.8902,
    elevationFt: 5414,
    aliases: ['ensign', 'ensignpk', 'bountifu', 'davis'],
  },
];

function normalizeSiteToken(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Cross-reference an imported site name / comment / region against the I-15 corridor dictionary.
 * Returns real coordinates & elevation when matched, or null if unknown.
 */
export function lookupCorridorCoordinates(
  ...fields: (string | undefined)[]
): CorridorSiteCoords | null {
  const combinedRaw = fields.filter(Boolean).join(' ');
  const normalizedFull = normalizeSiteToken(combinedRaw);
  if (!normalizedFull) return null;

  // Prefer longest alias match so specific names win over shorter substrings
  let bestMatch: { site: CorridorSiteCoords; score: number } | null = null;

  for (const site of CORRIDOR_COORDINATE_DICTIONARY) {
    for (const alias of site.aliases) {
      if (alias.length < 3) continue;
      if (normalizedFull.includes(alias)) {
        const score = alias.length;
        if (!bestMatch || score > bestMatch.score) {
          bestMatch = { site, score };
        }
      }
    }
  }

  return bestMatch ? bestMatch.site : null;
}
