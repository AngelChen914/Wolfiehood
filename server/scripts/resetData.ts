import { DATABASE_URL } from '../src/config';
import { closeDatabase, connectDatabase, query } from '../src/db';
import { generateSampleData, seedFromArguments } from './sampleData';

export async function resetData(seed = 1): Promise<Record<string, number>> {
    await query('DELETE FROM users');
    return generateSampleData(seed);
}

if (/resetData\.ts$/.test(process.argv[1] ?? '')) {
    (async () => {
        await connectDatabase(DATABASE_URL);
        try {
            console.log(`Erasing all users in ${new URL(DATABASE_URL).pathname.slice(1)} and generating the sample data again...`);
            for (const [name, count] of Object.entries(await resetData(seedFromArguments()))) console.log(`  ${name}: ${count}`);
        } finally {
            await closeDatabase();
        }
    })().catch(error => {
        console.error(`Reset failed: ${error instanceof Error ? error.message : error}`);
        process.exit(1);
    });
}