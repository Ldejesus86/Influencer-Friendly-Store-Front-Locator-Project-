import { refreshScores } from '../data/scoreRefreshService.js';
import { HOUR_MS } from '../data/scoreMath.js';

export const runScoreRefresh = async () => {
    try {
        const result = await refreshScores();
        console.log(`[scores] refreshed: ${result.updated} updated, ${result.removed} removed`);
    } catch (e) {
        console.error('[scores] refresh failed:', e);
    }
};

// Refresh on startup, then at the top of every hour.
export const startScoreRefreshJob = () => {
    runScoreRefresh();

    const msUntilNextHour = HOUR_MS - (Date.now() % HOUR_MS);
    setTimeout(() => {
        runScoreRefresh();
        setInterval(runScoreRefresh, HOUR_MS);
    }, msUntilNextHour);
};
