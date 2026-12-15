import type {
  PronunciationCatalog,
  StressCatalog,
  VerifiedPronunciationRecord,
  VerifiedSource,
  VerifiedStressRecord,
} from '../utils/semanticQuality';

export const VERIFIED_DATASET_VERSION = 'enwiktionary-revisions-2026-12-16';

const source = (word: string, revisionId: string): VerifiedSource => ({
  dataset: 'English Wiktionary',
  pageUrl: `https://en.wiktionary.org/wiki/${encodeURIComponent(word)}?oldid=${revisionId}`,
  revisionId,
  license: 'CC BY-SA 4.0 / GFDL',
});

const ipa = (
  variantId: string,
  word: string,
  revisionId: string,
  partOfSpeech: string,
  accent: 'RP' | 'GA',
  ipaText: string
): VerifiedPronunciationRecord => ({
  variantId,
  word,
  partOfSpeech,
  accent,
  ipa: ipaText,
  source: source(word, revisionId),
});

const stress = (
  variantId: string,
  word: string,
  revisionId: string,
  partOfSpeech: string,
  accent: 'RP' | 'GA',
  ipaText: string,
  syllableCount: number,
  primaryStressSyllable: number,
  secondaryStressSyllables?: number[]
): VerifiedStressRecord => ({
  variantId,
  word,
  partOfSpeech,
  accent,
  ipa: ipaText,
  syllableCount,
  primaryStressSyllable,
  secondaryStressSyllables,
  source: source(word, revisionId),
});

const pronunciationRecords: VerifiedPronunciationRecord[] = [
  ipa('sting-rp-noun', 'sting', '95937606', 'noun', 'RP', '/ˈstɪŋ/'),
  ipa('sting-ga-noun', 'sting', '95937606', 'noun', 'GA', '/ˈstɪŋ/'),
  ipa('notice-rp-noun', 'notice', '95643844', 'noun', 'RP', '/ˈnəʊ.tɪs/'),
  ipa('notice-ga-noun', 'notice', '95643844', 'noun', 'GA', '/ˈnoʊ.tɪs/'),
  ipa('know-rp-verb', 'know', '96381739', 'verb', 'RP', '/nəʊ/'),
  ipa('know-ga-verb', 'know', '96381739', 'verb', 'GA', '/noʊ/'),
  ipa('stand-rp-verb', 'stand', '96311841', 'verb', 'RP', '/stænd/'),
  ipa('stand-ga-verb', 'stand', '96311841', 'verb', 'GA', '/stænd/'),
  ipa('poor-rp-adjective', 'poor', '95937705', 'adjective', 'RP', '/pɔː/'),
  ipa('poor-ga-adjective', 'poor', '95937705', 'adjective', 'GA', '/pʊɚ/'),
  ipa('tour-rp-noun', 'tour', '95906123', 'noun', 'RP', '/tɔː/'),
  ipa('tour-ga-noun', 'tour', '95906123', 'noun', 'GA', '/tʊɚ/'),
  ipa('musher-rp-noun', 'musher', '95637588', 'noun', 'RP', '/ˈmʌʃə/'),
  ipa('musher-ga-noun', 'musher', '95637588', 'noun', 'GA', '/ˈmʌʃəɹ/'),
  ipa('boy-rp-noun', 'boy', '96365025', 'noun', 'RP', '/bɔɪ/'),
  ipa('boy-ga-noun', 'boy', '96365025', 'noun', 'GA', '/bɔɪ/'),
  ipa('wood-rp-noun', 'wood', '96358895', 'noun', 'RP', '/wʊd/'),
  ipa('wood-ga-noun', 'wood', '96358895', 'noun', 'GA', '/wʊd/'),
  ipa('good-rp-adjective', 'good', '96336580', 'adjective', 'RP', '/ɡʊd/'),
  ipa('good-ga-adjective', 'good', '96336580', 'adjective', 'GA', '/ɡʊd/'),
  ipa('food-rp-noun', 'food', '96347167', 'noun', 'RP', '/fuːd/'),
  ipa('food-ga-noun', 'food', '96347167', 'noun', 'GA', '/fuːd/'),
  ipa('full-rp-adjective', 'full', '96336630', 'adjective', 'RP', '/fʊl/'),
  ipa('full-ga-adjective', 'full', '96336630', 'adjective', 'GA', '/fʊl/'),
  ipa('sofa-rp-noun', 'sofa', '96322418', 'noun', 'RP', '/ˈsəʊfə/'),
  ipa('sofa-ga-noun', 'sofa', '96322418', 'noun', 'GA', '/ˈsoʊfə/'),
  ipa('village-rp-noun', 'village', '96379236', 'noun', 'RP', '/ˈvɪlɪdʒ/'),
  ipa('village-ga-noun', 'village', '96379236', 'noun', 'GA', '/ˈvɪlɪdʒ/'),
  ipa('open-rp-adjective', 'open', '96354068', 'adjective', 'RP', '/ˈəʊ.pən/'),
  ipa('open-ga-adjective', 'open', '96354068', 'adjective', 'GA', '/ˈoʊ.pən/'),
  ipa('famous-rp-adjective', 'famous', '91623414', 'adjective', 'RP', '/ˈfeɪ.məs/'),
  ipa('famous-ga-adjective', 'famous', '91623414', 'adjective', 'GA', '/ˈfeɪ.məs/'),
  ipa('pink-rp-adjective', 'pink', '96212316', 'adjective', 'RP', '/ˈpɪŋk/'),
  ipa('pink-ga-adjective', 'pink', '96212316', 'adjective', 'GA', '/ˈpɪŋk/'),
  ipa('gnat-rp-noun', 'gnat', '95661139', 'noun', 'RP', '/næt/'),
  ipa('gnat-ga-noun', 'gnat', '95661139', 'noun', 'GA', '/næt/'),
  ipa('native-rp-adjective', 'native', '96219016', 'adjective', 'RP', '/ˈneɪtɪv/'),
  ipa('native-ga-adjective', 'native', '96219016', 'adjective', 'GA', '/ˈneɪtəv/'),
  ipa('manner-rp-noun', 'manner', '96314036', 'noun', 'RP', '/ˈmænə/'),
  ipa('manner-ga-noun', 'manner', '96314036', 'noun', 'GA', '/ˈmænɚ/'),
  ipa('lifestyle-rp-noun', 'lifestyle', '96348476', 'noun', 'RP', '/ˈlaɪfˌstaɪl/'),
  ipa('custom-rp-noun', 'custom', '96019960', 'noun', 'RP', '/ˈkʌstəm/'),
  ipa('custom-ga-noun', 'custom', '96019960', 'noun', 'GA', '/ˈkʌstəm/'),
  ipa('igloo-rp-noun', 'igloo', '96379281', 'noun', 'RP', '/ˈɪɡ.luː/'),
  ipa('igloo-ga-noun', 'igloo', '96379281', 'noun', 'GA', '/ˈɪɡ.luː/'),
  ipa('bamboo-ga-noun', 'bamboo', '96315308', 'noun', 'GA', '/bæmˈbu/'),
  ipa('coastal-rp-adjective', 'coastal', '94655731', 'adjective', 'RP', '/ˈkəʊstəl/'),
  ipa('coastal-ga-adjective', 'coastal', '94655731', 'adjective', 'GA', '/ˈkoʊstəl/'),
  ipa('ethnic-rp-adjective', 'ethnic', '96209083', 'adjective', 'RP', '/ˈɛθ.nɪk/'),
  ipa('ethnic-ga-adjective', 'ethnic', '96209083', 'adjective', 'GA', '/ˈɛθ.nɪk/'),
  ipa('nomadic-rp-adjective', 'nomadic', '95629835', 'adjective', 'RP', '/nəʊˈmæd.ɪk/'),
  ipa('nomadic-ga-adjective', 'nomadic', '95629835', 'adjective', 'GA', '/noʊˈmæd.ɪk/'),
  ipa('tribal-rp-adjective', 'tribal', '96360535', 'adjective', 'RP', '/ˈtɹaɪbəl/'),
  ipa('tribal-ga-adjective', 'tribal', '96360535', 'adjective', 'GA', '/ˈtɹaɪbəl/'),
  ipa('concentrate-rp-verb', 'concentrate', '92312164', 'verb', 'RP', '/ˈkɒn.sən.tɹeɪt/'),
  ipa('concentrate-ga-verb', 'concentrate', '92312164', 'verb', 'GA', '/ˈkɑn.sən.tɹeɪt/'),
  ipa('interact-rp-verb', 'interact', '95780101', 'verb', 'RP', '/ɪn.təˈɹækt/'),
  ipa('interact-ga-verb', 'interact', '95780101', 'verb', 'GA', '/ˌɪn.tɚˈækt/'),
  ipa('recognise-rp-verb', 'recognise', '95590746', 'verb', 'RP', '/ˈɹɛkənaɪz/'),
  ipa('recognise-ga-verb', 'recognise', '95590746', 'verb', 'GA', '/ˈɹɛkənaɪz/'),
  ipa('cultivate-rp-verb', 'cultivate', '94551725', 'verb', 'RP', '/ˈkʌltɪveɪt/'),
  ipa('cultivate-ga-verb', 'cultivate', '94551725', 'verb', 'GA', '/ˈkʌltɪveɪt/'),
  ipa('ceremony-rp-noun', 'ceremony', '95938106', 'noun', 'RP', '/ˈsɛɹ.ɪ.mə.ni/'),
  ipa('ceremony-ga-noun', 'ceremony', '95938106', 'noun', 'GA', '/ˈsɛɹ.əˌmoʊ.ni/'),
  ipa('longevity-rp-noun', 'longevity', '95806462', 'noun', 'RP', '/lɒnˈd͡ʒɛv.ɪ.ti/'),
  ipa('longevity-ga-noun', 'longevity', '95806462', 'noun', 'GA', '/lɑnˈd͡ʒɛv.ə.ti/'),
  ipa('tradition-rp-noun', 'tradition', '96209527', 'noun', 'RP', '/tɹəˈdɪʃ.ən/'),
  ipa('tradition-ga-noun', 'tradition', '96209527', 'noun', 'GA', '/tɹəˈdɪʃ.ən/'),
  ipa('majority-rp-noun', 'majority', '95492715', 'noun', 'RP', '/məˈd͡ʒɒ.ɹɪti/'),
  ipa('majority-ga-noun', 'majority', '95492715', 'noun', 'GA', '/məˈd͡ʒɑ.ɹɪti/'),
  ipa('notification-rp-noun', 'notification', '96376622', 'noun', 'RP', '/ˌnəʊtɪfɪˈkeɪʃn̩/'),
  ipa('notification-ga-noun', 'notification', '96376622', 'noun', 'GA', '/ˌnoʊtɪfɪˈkeɪʃn̩/'),
  ipa('independent-rp-adjective', 'independent', '96313644', 'adjective', 'RP', '/ˌɪn.dɪˈpɛn.dənt/'),
  ipa('independent-ga-adjective', 'independent', '96313644', 'adjective', 'GA', '/ˌɪn.dɪˈpɛn.dənt/'),
  ipa('expectation-rp-noun', 'expectation', '95586411', 'noun', 'RP', '/ˌɛk.spɛkˈteɪ.ʃən/'),
  ipa('expectation-ga-noun', 'expectation', '95586411', 'noun', 'GA', '/ˌɛk.spɛkˈteɪ.ʃən/'),
  ipa('uncomfortable-rp-adjective', 'uncomfortable', '90537227', 'adjective', 'RP', '/ʌnˈkʌmf.tə.bl̩/'),
  ipa('uncomfortable-rp-adjective-alt', 'uncomfortable', '90537227', 'adjective', 'RP', '/ʌnˈkʌm.fə.tə.bl̩/'),
  ipa('uncomfortable-ga-adjective', 'uncomfortable', '90537227', 'adjective', 'GA', '/ʌnˈkʌm.fɚ.tə.bl̩/'),
];

const stressRecords: VerifiedStressRecord[] = [
  stress('lifestyle-rp-noun', 'lifestyle', '96348476', 'noun', 'RP', '/ˈlaɪfˌstaɪl/', 2, 1, [2]),
  stress('custom-rp-noun', 'custom', '96019960', 'noun', 'RP', '/ˈkʌstəm/', 2, 1),
  stress('custom-ga-noun', 'custom', '96019960', 'noun', 'GA', '/ˈkʌstəm/', 2, 1),
  stress('igloo-rp-noun', 'igloo', '96379281', 'noun', 'RP', '/ˈɪɡ.luː/', 2, 1),
  stress('igloo-ga-noun', 'igloo', '96379281', 'noun', 'GA', '/ˈɪɡ.luː/', 2, 1),
  stress('bamboo-ga-noun', 'bamboo', '96315308', 'noun', 'GA', '/bæmˈbu/', 2, 2),
  stress('coastal-rp-adjective', 'coastal', '94655731', 'adjective', 'RP', '/ˈkəʊstəl/', 2, 1),
  stress('coastal-ga-adjective', 'coastal', '94655731', 'adjective', 'GA', '/ˈkoʊstəl/', 2, 1),
  stress('ethnic-rp-adjective', 'ethnic', '96209083', 'adjective', 'RP', '/ˈɛθ.nɪk/', 2, 1),
  stress('ethnic-ga-adjective', 'ethnic', '96209083', 'adjective', 'GA', '/ˈɛθ.nɪk/', 2, 1),
  stress('nomadic-rp-adjective', 'nomadic', '95629835', 'adjective', 'RP', '/nəʊˈmæd.ɪk/', 3, 2),
  stress('nomadic-ga-adjective', 'nomadic', '95629835', 'adjective', 'GA', '/noʊˈmæd.ɪk/', 3, 2),
  stress('tribal-rp-adjective', 'tribal', '96360535', 'adjective', 'RP', '/ˈtɹaɪbəl/', 2, 1),
  stress('tribal-ga-adjective', 'tribal', '96360535', 'adjective', 'GA', '/ˈtɹaɪbəl/', 2, 1),
  stress('concentrate-rp-verb', 'concentrate', '92312164', 'verb', 'RP', '/ˈkɒn.sən.tɹeɪt/', 3, 1),
  stress('concentrate-ga-verb', 'concentrate', '92312164', 'verb', 'GA', '/ˈkɑn.sən.tɹeɪt/', 3, 1),
  stress('interact-rp-verb', 'interact', '95780101', 'verb', 'RP', '/ɪn.təˈɹækt/', 3, 3),
  stress('interact-ga-verb', 'interact', '95780101', 'verb', 'GA', '/ˌɪn.tɚˈækt/', 3, 3, [1]),
  stress('recognise-rp-verb', 'recognise', '95590746', 'verb', 'RP', '/ˈɹɛkənaɪz/', 3, 1),
  stress('recognise-ga-verb', 'recognise', '95590746', 'verb', 'GA', '/ˈɹɛkənaɪz/', 3, 1),
  stress('cultivate-rp-verb', 'cultivate', '94551725', 'verb', 'RP', '/ˈkʌltɪveɪt/', 3, 1),
  stress('cultivate-ga-verb', 'cultivate', '94551725', 'verb', 'GA', '/ˈkʌltɪveɪt/', 3, 1),
  stress('ceremony-rp-noun', 'ceremony', '95938106', 'noun', 'RP', '/ˈsɛɹ.ɪ.mə.ni/', 4, 1),
  stress('ceremony-ga-noun', 'ceremony', '95938106', 'noun', 'GA', '/ˈsɛɹ.əˌmoʊ.ni/', 4, 1, [3]),
  stress('longevity-rp-noun', 'longevity', '95806462', 'noun', 'RP', '/lɒnˈd͡ʒɛv.ɪ.ti/', 4, 2),
  stress('longevity-ga-noun', 'longevity', '95806462', 'noun', 'GA', '/lɑnˈd͡ʒɛv.ə.ti/', 4, 2),
  stress('tradition-rp-noun', 'tradition', '96209527', 'noun', 'RP', '/tɹəˈdɪʃ.ən/', 3, 2),
  stress('tradition-ga-noun', 'tradition', '96209527', 'noun', 'GA', '/tɹəˈdɪʃ.ən/', 3, 2),
  stress('majority-rp-noun', 'majority', '95492715', 'noun', 'RP', '/məˈd͡ʒɒ.ɹɪti/', 4, 2),
  stress('majority-ga-noun', 'majority', '95492715', 'noun', 'GA', '/məˈd͡ʒɑ.ɹɪti/', 4, 2),
  stress('notification-rp-noun', 'notification', '96376622', 'noun', 'RP', '/ˌnəʊtɪfɪˈkeɪʃn̩/', 4, 4, [1]),
  stress('notification-ga-noun', 'notification', '96376622', 'noun', 'GA', '/ˌnoʊtɪfɪˈkeɪʃn̩/', 4, 4, [1]),
  stress('independent-rp-adjective', 'independent', '96313644', 'adjective', 'RP', '/ˌɪn.dɪˈpɛn.dənt/', 4, 3, [1]),
  stress('independent-ga-adjective', 'independent', '96313644', 'adjective', 'GA', '/ˌɪn.dɪˈpɛn.dənt/', 4, 3, [1]),
  stress('expectation-rp-noun', 'expectation', '95586411', 'noun', 'RP', '/ˌɛk.spɛkˈteɪ.ʃən/', 4, 3, [1]),
  stress('expectation-ga-noun', 'expectation', '95586411', 'noun', 'GA', '/ˌɛk.spɛkˈteɪ.ʃən/', 4, 3, [1]),
  stress('uncomfortable-rp-adjective', 'uncomfortable', '90537227', 'adjective', 'RP', '/ʌnˈkʌmf.tə.bl̩/', 4, 2),
  stress('uncomfortable-rp-adjective-alt', 'uncomfortable', '90537227', 'adjective', 'RP', '/ʌnˈkʌm.fə.tə.bl̩/', 5, 2),
  stress('uncomfortable-ga-adjective', 'uncomfortable', '90537227', 'adjective', 'GA', '/ʌnˈkʌm.fɚ.tə.bl̩/', 4, 2),
];

function groupByWord<T extends { word: string }>(records: readonly T[]): Map<string, readonly T[]> {
  const grouped = new Map<string, T[]>();
  for (const record of records) {
    grouped.set(record.word, [...(grouped.get(record.word) || []), record]);
  }
  return grouped;
}

export const verifiedPronunciationCatalog: PronunciationCatalog = {
  ipaRecords: groupByWord(pronunciationRecords),
  graphemeMappings: new Map(),
};

export const verifiedStressCatalog: StressCatalog = {
  records: groupByWord(stressRecords),
};

export const verifiedCatalogCoverage = {
  datasetVersion: VERIFIED_DATASET_VERSION,
  wordsRequested: 40,
  wordsWithIpa: new Set(pronunciationRecords.map((record) => record.word)).size,
  wordsWithStress: new Set(stressRecords.map((record) => record.word)).size,
  wordsWithGraphemePhonemeMapping: 0,
  ipaRecords: pronunciationRecords.length,
  stressRecords: stressRecords.length,
  graphemePhonemeMappings: 0,
};

export const externalSourceNotices = {
  wiktionary: {
    name: 'English Wiktionary',
    license: 'CC BY-SA 4.0 / GFDL',
    url: 'https://en.wiktionary.org/wiki/Wiktionary:Copyrights',
  },
  cmudict: {
    name: 'CMU Pronouncing Dictionary',
    license: 'BSD-style CMUdict license',
    url: 'https://raw.githubusercontent.com/cmusphinx/cmudict/refs/heads/master/LICENSE',
    usedForCatalogRecords: false,
    reason: 'No targeted lookup was performed; no CMUDict entry was asserted into the catalog.',
  },
} as const;
