#!/usr/bin/env node

/**
 * Database migration script
 * Runs SQL migrations against PostgreSQL
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

async function runMigrations() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL || 'postgresql://iouser:iopassword@localhost:5432/io_cards',
  });

  try {
    console.log('Connecting to database...');
    await client.connect();
    console.log('Connected successfully');

    const migrationsDir = path.join(__dirname, '..', 'migrations');
    const files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort();

    console.log(`Found ${files.length} migration files`);

    for (const file of files) {
      console.log(`\nRunning migration: ${file}`);
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      
      try {
        await client.query(sql);
        console.log(`✓ ${file} completed successfully`);
      } catch (err) {
        console.error(`✗ ${file} failed:`);
        console.error(err.message);
        throw err;
      }
    }

    console.log('\n✓ All migrations completed successfully');
  } catch (err) {
    console.error('\n✗ Migration failed:');
    console.error(err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

runMigrations();
