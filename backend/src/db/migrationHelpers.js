/**
 * Column helpers shared by Knex migrations (plan §6 conventions). Migrations hard-code their ENUM
 * lists instead of importing `@careconnect/shared`, so an old migration never changes meaning.
 */

/** `DATETIME(3)` column (UTC, millisecond precision). */
export function datetime3(table, name) {
  return table.specificType(name, 'DATETIME(3)');
}

/** `created_at` and `updated_at` with database defaults. */
export function timestamps(knex, table) {
  datetime3(table, 'created_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP(3)'));
  datetime3(table, 'updated_at')
    .notNullable()
    .defaultTo(knex.raw('CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)'));
}

/** `BIGINT UNSIGNED` foreign key to `users.id` (ON DELETE RESTRICT by default). */
export function userFk(table, name, { nullable = false } = {}) {
  const column = table.bigInteger(name).unsigned();
  if (nullable) column.nullable();
  else column.notNullable();
  table.foreign(name).references('users.id').onDelete('RESTRICT');
  return column;
}

/** InnoDB, utf8mb4 table options. */
export function innodb(table) {
  table.engine('InnoDB');
  table.charset('utf8mb4');
  table.collate('utf8mb4_0900_ai_ci');
}
