export const IMMOGR_GLOBAL_QUEUE_LIMIT = 20_000;
export const IMMOGR_PER_SOURCE_QUEUE_LIMIT = 5_000;
export function limitImmoGRQueue<T>(queue: readonly T[], remainingGlobalBudget: number): T[] {
 const remaining=Number.isFinite(remainingGlobalBudget)?Math.max(0,Math.floor(remainingGlobalBudget)):0;
 return queue.slice(0,Math.min(IMMOGR_PER_SOURCE_QUEUE_LIMIT,remaining));
}
