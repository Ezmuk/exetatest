import 'dotenv/config';
import { readFileSync } from 'fs';
import { join } from 'path';
import { Sequelize } from 'sequelize';

async function main() {
  const sequelize = new Sequelize({
    dialect: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    username: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    dialectOptions: {
      ssl: {
        require: true,
        rejectUnauthorized: false,
      },
    },
    logging: console.log,
  });

  await sequelize.authenticate();
  const migrations = [
    '002-live-games.sql',
    '003-auth-sync.sql',
    '004-model-parity.sql',
  ];

  for (const migration of migrations) {
    const migrationPath = join(__dirname, 'migrations', migration);
    console.log(`Applying ${migration}...`);
    await sequelize.query(readFileSync(migrationPath, 'utf8'));
  }

  await sequelize.close();
  console.log('Database migrations complete.');
}

main().catch(async (error: unknown) => {
  console.error(
    'Database migration failed:',
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
