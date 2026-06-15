import pg from "pg";

const { Pool } = pg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function ensureTables() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query(`
      CREATE TABLE IF NOT EXISTS push_tokens (
        id SERIAL PRIMARY KEY,
        driver_id VARCHAR(255) NOT NULL,
        expo_push_token VARCHAR(255) NOT NULL,
        platform VARCHAR(50) NOT NULL,
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS time_entries (
        id SERIAL PRIMARY KEY,
        order_id VARCHAR(255) NOT NULL,
        driver_id VARCHAR(255) NOT NULL,
        status VARCHAR(50) NOT NULL,
        started_at TIMESTAMP NOT NULL DEFAULT NOW(),
        ended_at TIMESTAMP,
        duration_seconds INTEGER,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS inspection_photos (
        id SERIAL PRIMARY KEY,
        order_id VARCHAR(255) NOT NULL,
        driver_id VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL,
        photo_slot VARCHAR(50) NOT NULL,
        base64_data TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_inspection_photos_order ON inspection_photos(order_id)
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS order_photos (
        id SERIAL PRIMARY KEY,
        order_id VARCHAR(255) NOT NULL,
        driver_id VARCHAR(255) NOT NULL,
        task_ref VARCHAR(255),
        context_label VARCHAR(255),
        tag VARCHAR(50),
        client_id VARCHAR(100) NOT NULL UNIQUE,
        base64_data TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_order_photos_order ON order_photos(order_id)
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS route_feedback (
        id SERIAL PRIMARY KEY,
        driver_id VARCHAR(255) NOT NULL,
        rating INTEGER NOT NULL,
        reasons TEXT,
        comment TEXT,
        feedback_date DATE NOT NULL DEFAULT NOW(),
        optimization_job_id VARCHAR(255),
        actual_distance_km DOUBLE PRECISION,
        actual_duration_min DOUBLE PRECISION,
        stops_completed INTEGER,
        stops_reordered INTEGER,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS driver_location_history (
        id SERIAL PRIMARY KEY,
        driver_id VARCHAR(255) NOT NULL,
        latitude DOUBLE PRECISION NOT NULL,
        longitude DOUBLE PRECISION NOT NULL,
        speed DOUBLE PRECISION DEFAULT 0,
        heading DOUBLE PRECISION DEFAULT 0,
        accuracy DOUBLE PRECISION DEFAULT 0,
        recorded_at TIMESTAMP DEFAULT NOW()
      )
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_driver_loc_history_driver 
      ON driver_location_history(driver_id, recorded_at)
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS driver_locations (
        id SERIAL PRIMARY KEY,
        driver_id VARCHAR(255) NOT NULL,
        driver_name VARCHAR(255),
        vehicle_reg_no VARCHAR(100),
        latitude DOUBLE PRECISION NOT NULL,
        longitude DOUBLE PRECISION NOT NULL,
        speed DOUBLE PRECISION DEFAULT 0,
        heading DOUBLE PRECISION DEFAULT 0,
        accuracy DOUBLE PRECISION DEFAULT 0,
        current_order_id VARCHAR(255),
        current_order_number VARCHAR(255),
        status VARCHAR(50) DEFAULT 'active',
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `);

    await client.query("COMMIT");
    console.log("✓ All tables ensured");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Failed to ensure tables:", err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

ensureTables();
