import { pgTable, serial, varchar, text, integer, doublePrecision, timestamp, date, index } from "drizzle-orm/pg-core";

export const pushTokensTable = pgTable("push_tokens", {
  id: serial("id").primaryKey(),
  driverId: varchar("driver_id", { length: 255 }).notNull(),
  expoPushToken: varchar("expo_push_token", { length: 255 }).notNull(),
  platform: varchar("platform", { length: 50 }).notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const timeEntriesTable = pgTable("time_entries", {
  id: serial("id").primaryKey(),
  orderId: varchar("order_id", { length: 255 }).notNull(),
  driverId: varchar("driver_id", { length: 255 }).notNull(),
  status: varchar("status", { length: 50 }).notNull(),
  startedAt: timestamp("started_at").notNull().defaultNow(),
  endedAt: timestamp("ended_at"),
  durationSeconds: integer("duration_seconds"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const inspectionPhotosTable = pgTable(
  "inspection_photos",
  {
    id: serial("id").primaryKey(),
    orderId: varchar("order_id", { length: 255 }).notNull(),
    driverId: varchar("driver_id", { length: 255 }).notNull(),
    category: varchar("category", { length: 100 }).notNull(),
    photoSlot: varchar("photo_slot", { length: 50 }).notNull(),
    base64Data: text("base64_data").notNull(),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (t) => [index("idx_inspection_photos_order").on(t.orderId)],
);

export const routeFeedbackTable = pgTable("route_feedback", {
  id: serial("id").primaryKey(),
  driverId: varchar("driver_id", { length: 255 }).notNull(),
  rating: integer("rating").notNull(),
  reasons: text("reasons"),
  comment: text("comment"),
  feedbackDate: date("feedback_date").notNull().defaultNow(),
  optimizationJobId: varchar("optimization_job_id", { length: 255 }),
  actualDistanceKm: doublePrecision("actual_distance_km"),
  actualDurationMin: doublePrecision("actual_duration_min"),
  stopsCompleted: integer("stops_completed"),
  stopsReordered: integer("stops_reordered"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const driverLocationHistoryTable = pgTable(
  "driver_location_history",
  {
    id: serial("id").primaryKey(),
    driverId: varchar("driver_id", { length: 255 }).notNull(),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    speed: doublePrecision("speed").default(0),
    heading: doublePrecision("heading").default(0),
    accuracy: doublePrecision("accuracy").default(0),
    recordedAt: timestamp("recorded_at").defaultNow(),
  },
  (t) => [
    index("idx_driver_loc_history_driver").on(t.driverId, t.recordedAt),
  ],
);

export const orderPhotosTable = pgTable(
  "order_photos",
  {
    id: serial("id").primaryKey(),
    orderId: varchar("order_id", { length: 255 }).notNull(),
    driverId: varchar("driver_id", { length: 255 }).notNull(),
    taskRef: varchar("task_ref", { length: 255 }),
    contextLabel: varchar("context_label", { length: 255 }),
    tag: varchar("tag", { length: 50 }),
    clientId: varchar("client_id", { length: 100 }).notNull().unique(),
    base64Data: text("base64_data").notNull(),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (t) => [index("idx_order_photos_order").on(t.orderId)],
);

export const driverLocationsTable = pgTable("driver_locations", {
  id: serial("id").primaryKey(),
  driverId: varchar("driver_id", { length: 255 }).notNull(),
  driverName: varchar("driver_name", { length: 255 }),
  vehicleRegNo: varchar("vehicle_reg_no", { length: 100 }),
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),
  speed: doublePrecision("speed").default(0),
  heading: doublePrecision("heading").default(0),
  accuracy: doublePrecision("accuracy").default(0),
  currentOrderId: varchar("current_order_id", { length: 255 }),
  currentOrderNumber: varchar("current_order_number", { length: 255 }),
  status: varchar("status", { length: 50 }).default("active"),
  updatedAt: timestamp("updated_at").defaultNow(),
});
