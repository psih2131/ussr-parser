/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
  pgm.createTable('attestaciya', {
    id: 'id',
    url: {
      type: 'text',
      notNull: true,
      unique: true,
    },
    title: {
      type: 'text',
    },
    parser_load: {
      type: 'boolean',
      notNull: true,
      default: false,
    },
    post_data: {
      type: 'jsonb',
      notNull: true,
      default: pgm.func("'{}'::jsonb"),
    },
    parser_logs: {
      type: 'text',
    },
    ai_data: {
      type: 'jsonb',
    },
    ai_load: {
      type: 'boolean',
    },
    created_at: {
      type: 'timestamp',
      notNull: true,
      default: pgm.func('current_timestamp'),
    },
    updated_at: {
      type: 'timestamp',
      notNull: true,
      default: pgm.func('current_timestamp'),
    },
  });

  pgm.createIndex('attestaciya', 'parser_load');
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
  pgm.dropTable('attestaciya');
};
