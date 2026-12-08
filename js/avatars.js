/* js/avatars.js — Age & Gender-Aware DiceBear v9.x Avatar Builder */

export const DEFAULT_AVATAR_STYLE = 'avataaars';

export const DICEBEAR_STYLES = [
    'avataaars',
    'adventurer',
    'personas',
    'micah',
    'lorelei',
    'open-peeps',
    'big-smile',
    'pixel-art',
];

const AGE_BACKGROUNDS = {
    kid: 'b6e3f4,ffd5dc,d1d4f9',
    teen: 'c0aede,b6e3f4,ffdfbf',
    middle: 'b6e3f4,c0aede,d1d4f9',
    aged: 'ffdfbf,d1d4f9,c0aede',
    elder: 'e2e8f0,ffdfbf,d1d4f9',
};

const GLASSES_PROBABILITY_BY_AGE = {
    kid: '10',
    teen: '20',
    middle: '30',
    aged: '60',
    elder: '85',
};

const HAIR_COLORS_BY_AGE = {
    natural: '2c1b18,4a312c,724133,a55728,b58143',
    aged: '4a312c,2c1b18,724133,a55728,9e9e9e',
    elder: 'e8e1e1,d6d6d6,b5b5b5,c9c9c9',
};

const ADVENTURER_HAIR_COLORS_BY_AGE = {
    natural: '0e0e0e,562306,6a4e35,ac6511,cb6820',
    aged: '0e0e0e,562306,6a4e35,b5b5b5',
    elder: 'e8e1e1,d6d6d6,b5b5b5',
};

export function normalizeAvatarStyle(style) {
    if (style === 'custom') return 'custom';
    if (DICEBEAR_STYLES.includes(style)) return style;
    return DEFAULT_AVATAR_STYLE;
}

export function normalizeGender(raw) {
    const val = (raw ?? 'male').toString().trim().toLowerCase();
    if (
        val === 'f' ||
        val === 'female' ||
        val.startsWith('fem') ||
        val === 'իգական' ||
        val === 'женский'
    ) {
        return 'female';
    }
    return 'male';
}

export function getAgeCategory(rawAge) {
    const parsed = parseInt(rawAge, 10);
    const age = Number.isFinite(parsed) && parsed >= 0 ? parsed : 30;
    if (age < 13) return 'kid';
    if (age < 20) return 'teen';
    if (age < 45) return 'middle';
    if (age < 65) return 'aged';
    return 'elder';
}

export function getLocalFallbackAvatarUrl(member) {
    const gender = normalizeGender(member?.gender);
    const category = getAgeCategory(member?.age);
    return `assets/images/avatar/${gender}-${category}.png`;
}

function getPersonaSeed(member, gender, ageCategory) {
    const base =
        member?.seed ||
        member?.member_code ||
        (member?.id !== undefined && member?.id !== null ? `guest-${member.id}` : null) ||
        member?.name ||
        'user';
    return `${base}-${gender}-${ageCategory}`;
}

function getHairPalette(ageCategory, adventurerPalette = false) {
    const map = adventurerPalette ? ADVENTURER_HAIR_COLORS_BY_AGE : HAIR_COLORS_BY_AGE;
    if (ageCategory === 'elder') return map.elder;
    if (ageCategory === 'aged') return map.aged;
    return map.natural;
}

function getFacialHairProbability(gender, ageCategory) {
    if (gender === 'female' || ageCategory === 'kid' || ageCategory === 'teen') return '0';
    if (ageCategory === 'middle') return '35';
    if (ageCategory === 'aged') return '65';
    return '85';
}

function applyAvataaarsParams(params, gender, ageCategory) {
    const tops = {
        male: {
            kid: 'shortFlat,shortRound,shortCurly,shortWaved,frizzle,theCaesar',
            teen: 'shortCurly,shortFlat,shortWaved,shaggyMullet,theCaesar,dreads01',
            middle: 'shortFlat,shortRound,shortCurly,shortWaved,theCaesar,sides',
            aged: 'shortFlat,shortRound,sides,theCaesar,shortWaved',
            elder: 'sides,shortFlat,shortRound',
        },
        female: {
            kid: 'bob,curly,curvy,straight01,straight02,bun',
            teen: 'longButNotTooLong,straight01,straight02,curly,curvy,miaWallace,bun',
            middle: 'longButNotTooLong,straight01,straight02,bob,bun,curly,curvy',
            aged: 'bob,bun,straight01,curvy,miaWallace',
            elder: 'bun,bob,curly,curvy',
        },
    };

    const clothingByAge = {
        kid: 'hoodie,graphicShirt,shirtCrewNeck,overall',
        teen: 'hoodie,graphicShirt,shirtCrewNeck,collarAndSweater',
        middle: 'shirtCrewNeck,shirtVNeck,blazerAndShirt,collarAndSweater,hoodie',
        aged: 'blazerAndShirt,blazerAndSweater,collarAndSweater,shirtVNeck',
        elder: 'blazerAndShirt,blazerAndSweater,collarAndSweater',
    };

    const hairColor = getHairPalette(ageCategory);
    const facialProb = getFacialHairProbability(gender, ageCategory);

    params.set('top', tops[gender][ageCategory]);
    params.set('hairColor', hairColor);
    params.set('clothing', clothingByAge[ageCategory]);
    params.set('facialHairProbability', facialProb);
    params.set('accessoriesProbability', GLASSES_PROBABILITY_BY_AGE[ageCategory]);

    if (facialProb !== '0') {
        params.set(
            'facialHair',
            ageCategory === 'elder'
                ? 'beardMedium,beardMajestic,moustacheFancy'
                : ageCategory === 'aged'
                    ? 'beardLight,beardMedium,moustacheFancy'
                    : 'beardLight,moustacheFancy'
        );
        params.set('facialHairColor', hairColor);
    }

    if (ageCategory === 'aged' || ageCategory === 'elder') {
        params.set('accessories', 'prescription01,prescription02,round');
    }
}

function applyAdventurerParams(params, gender, ageCategory) {
    const maleHair = {
        kid: 'short01,short02,short03,short04,short05,short06',
        teen: 'short07,short08,short09,short10,short11,short12,short13',
        middle: 'short01,short04,short08,short11,short14,short15,short16',
        aged: 'short01,short03,short05,short14,short15',
        elder: 'short01,short02,short14,short16',
    };
    const femaleHair = {
        kid: 'long01,long02,long03,long04,long05,long06',
        teen: 'long07,long08,long09,long10,long11,long12,long13',
        middle: 'long02,long05,long08,long11,long14,long15,long16',
        aged: 'long01,long04,long07,long14,long15',
        elder: 'long01,long03,long14,long16',
    };

    params.set('hairProbability', '100');
    params.set('hair', gender === 'female' ? femaleHair[ageCategory] : maleHair[ageCategory]);
    params.set('hairColor', getHairPalette(ageCategory, true));
    params.set('glassesProbability', GLASSES_PROBABILITY_BY_AGE[ageCategory]);
}

function applyPersonasParams(params, gender, ageCategory) {
    const maleHair = {
        kid: 'shortComb,curlyHighTop,buzzcut',
        teen: 'shortComb,curlyHighTop,mohawk,fade',
        middle: 'shortComb,fade,buzzcut,curlyHighTop',
        aged: 'shortComb,fade,bald',
        elder: 'bald,shortComb,fade',
    };
    const femaleHair = {
        kid: 'pigtails,bobBangs,bobCut',
        teen: 'long,extraLong,bobCut,curlyBun',
        middle: 'long,bobCut,curlyBun,extraLong,bobBangs',
        aged: 'bobCut,curlyBun,bobBangs',
        elder: 'curlyBun,bobCut',
    };

    params.set('hair', gender === 'female' ? femaleHair[ageCategory] : maleHair[ageCategory]);
    params.set('hairColor', getHairPalette(ageCategory));
    params.set('facialHairProbability', getFacialHairProbability(gender, ageCategory));
}

function applyMicahParams(params, gender, ageCategory) {
    const maleHair = {
        kid: 'dannyPhantom,fonze,dougFunny',
        teen: 'dannyPhantom,fonze,mrT,dougFunny',
        middle: 'fonze,mrT,dannyPhantom,dougFunny',
        aged: 'mrT,fonze,dougFunny',
        elder: 'mrT,dougFunny',
    };
    const femaleHair = {
        kid: 'pixie,full',
        teen: 'full,pixie',
        middle: 'full,pixie',
        aged: 'pixie,full',
        elder: 'pixie',
    };

    params.set('hair', gender === 'female' ? femaleHair[ageCategory] : maleHair[ageCategory]);
    params.set('hairColor', getHairPalette(ageCategory));
    params.set('facialHairProbability', getFacialHairProbability(gender, ageCategory));
    params.set('glassesProbability', GLASSES_PROBABILITY_BY_AGE[ageCategory]);
}

function applyLoreleiParams(params, gender, ageCategory) {
    const maleHair = {
        kid: 'variant01,variant02,variant03,variant04',
        teen: 'variant05,variant06,variant07,variant08',
        middle: 'variant01,variant03,variant05,variant07,variant09,variant10',
        aged: 'variant02,variant04,variant06,variant09',
        elder: 'variant01,variant02,variant09',
    };
    const femaleHair = {
        kid: 'variant15,variant16,variant17,variant18',
        teen: 'variant19,variant20,variant21,variant22,variant23',
        middle: 'variant16,variant18,variant20,variant22,variant24',
        aged: 'variant15,variant17,variant21,variant24',
        elder: 'variant15,variant18,variant24',
    };

    params.set('hair', gender === 'female' ? femaleHair[ageCategory] : maleHair[ageCategory]);
    params.set('hairColor', getHairPalette(ageCategory));
    params.set('glassesProbability', GLASSES_PROBABILITY_BY_AGE[ageCategory]);
}

function applyOpenPeepsParams(params, gender, ageCategory) {
    const maleHead = {
        kid: 'short1,short2,short3,flatTop',
        teen: 'short2,short3,short4,short5,flatTop',
        middle: 'short1,short3,short4,short5',
        aged: 'short1,short2,noHair1',
        elder: 'noHair1,short1,short2',
    };
    const femaleHead = {
        kid: 'buns,bangs,medium1,longBangs',
        teen: 'long,longBangs,longCurly,medium2',
        middle: 'long,longCurly,medium1,medium2,buns',
        aged: 'medium1,medium2,buns,bangs',
        elder: 'buns,medium1',
    };

    params.set('head', gender === 'female' ? femaleHead[ageCategory] : maleHead[ageCategory]);
    params.set('facialHairProbability', getFacialHairProbability(gender, ageCategory));
    params.set('accessoriesProbability', GLASSES_PROBABILITY_BY_AGE[ageCategory]);
}

function applyBigSmileParams(params, gender, ageCategory) {
    const maleHair = {
        kid: 'bowlCutHair,shortHair',
        teen: 'mohawk,shortHair,froBun',
        middle: 'shortHair,mohawk,bowlCutHair',
        aged: 'shortHair,bowlCutHair',
        elder: 'shortHair',
    };
    const femaleHair = {
        kid: 'braids,wavyBob,curlyBob',
        teen: 'straightHair,braids,wavyBob,curlyBob',
        middle: 'straightHair,wavyBob,curlyBob,bunHair',
        aged: 'wavyBob,curlyBob,bunHair',
        elder: 'bunHair,wavyBob',
    };

    params.set('hair', gender === 'female' ? femaleHair[ageCategory] : maleHair[ageCategory]);
    params.set('hairColor', getHairPalette(ageCategory));
}

function applyPixelArtParams(params, gender, ageCategory) {
    const maleHair = {
        kid: 'short01,short02,short03,short04',
        teen: 'short05,short06,short07,short08',
        middle: 'short01,short03,short05,short07',
        aged: 'short02,short04,short06',
        elder: 'short01,short02',
    };
    const femaleHair = {
        kid: 'long01,long02,long03,long04',
        teen: 'long05,long06,long07,long08',
        middle: 'long01,long03,long05,long07',
        aged: 'long02,long04,long06',
        elder: 'long01,long02',
    };

    params.set('hair', gender === 'female' ? femaleHair[ageCategory] : maleHair[ageCategory]);
    params.set('hairColor', getHairPalette(ageCategory));
    params.set('beardProbability', getFacialHairProbability(gender, ageCategory));
    params.set('glassesProbability', GLASSES_PROBABILITY_BY_AGE[ageCategory]);
}

export function buildDiceBearAvatarUrl(member, styleOverride) {
    const style = normalizeAvatarStyle(styleOverride);
    const gender = normalizeGender(member?.gender);
    const ageCategory = getAgeCategory(member?.age);
    const seed = getPersonaSeed(member, gender, ageCategory);

    const params = new URLSearchParams();
    params.set('seed', seed);
    params.set('backgroundColor', AGE_BACKGROUNDS[ageCategory] || AGE_BACKGROUNDS.middle);

    switch (style) {
        case 'adventurer':
            applyAdventurerParams(params, gender, ageCategory);
            break;
        case 'personas':
            applyPersonasParams(params, gender, ageCategory);
            break;
        case 'micah':
            applyMicahParams(params, gender, ageCategory);
            break;
        case 'lorelei':
            applyLoreleiParams(params, gender, ageCategory);
            break;
        case 'open-peeps':
            applyOpenPeepsParams(params, gender, ageCategory);
            break;
        case 'big-smile':
            applyBigSmileParams(params, gender, ageCategory);
            break;
        case 'pixel-art':
            applyPixelArtParams(params, gender, ageCategory);
            break;
        case 'avataaars':
        default:
            applyAvataaarsParams(params, gender, ageCategory);
            break;
    }

    return `https://api.dicebear.com/9.x/${style}/svg?${params.toString()}`;
}
