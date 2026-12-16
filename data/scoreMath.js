// All Popular/Trending formula numbers live here. Change them only in this file.

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

export const WEIGHTS = { review: 5, save: 3, like: 1 };
export const HALF_LIFE_HOURS = 48;

export const POPULAR_WINDOW_DAYS = 90;
export const TRENDING_WINDOW_DAYS = 7;
export const BASELINE_WEEKS = 4;

export const TRENDING_SMOOTHING = 5; // the "+5" keeps new locations from outranking established ones
export const MIN_INTERACTIONS = 10;
export const MIN_UNIQUE_USERS = 5;


export const round = (number, places = 3) => {
    const factor = Math.pow(10, places);
    return Math.round(number * factor) / factor;
};

// Weight halves every 48 hours
export const decayFactor = (ageHours) => {
    return Math.pow(0.5, ageHours / HALF_LIFE_HOURS);
};

// (5 x reviews) + (3 x saves) + (1 x likes)
export const popularityScore = (reviewCount, saveCount, likeCount) => {
    return WEIGHTS.review * reviewCount + WEIGHTS.save * saveCount + WEIGHTS.like * likeCount;
};

// Recent Weighted Activity / (Baseline Weekly Activity + 5)
export const trendingScore = (recentWeightedActivity, baselineWeeklyActivity) => {
    return recentWeightedActivity / (baselineWeeklyActivity + TRENDING_SMOOTHING);
};

export const qualifiesForTrending = (interactionCount7d, uniqueUsers7d) => {
    return interactionCount7d >= MIN_INTERACTIONS && uniqueUsers7d >= MIN_UNIQUE_USERS;
};

// Midnight UTC of a day (used for once-per-day dedupe)
export const startOfUtcDay = (date = new Date()) => {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
};
