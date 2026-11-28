export const retryLimit = 3;
export async function run(job: () => Promise<void>): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try { return await job(); } catch (error) { if (attempt >= retryLimit) throw error; }
  }
}
