import postgres from "postgres";

type Value = string | number | null;
export class Statement {
  constructor(
    public db: Database,
    public sql: string,
    public values: Value[] = [],
  ) {}
  bind(...values: Value[]) {
    return new Statement(this.db, this.sql, values);
  }
  private query() {
    let index = 0;
    return this.db.connection.unsafe(
      this.sql.replace(/\?/g, () => `$${++index}`),
      this.values,
    );
  }
  async first<T = Record<string, unknown>>(): Promise<T | null> {
    const rows = await this.query();
    return (rows[0] as T) ?? null;
  }
  async all<T = Record<string, unknown>>() {
    return { results: [...(await this.query())] as T[] };
  }
  async run() {
    const rows = await this.query();
    return { meta: { changes: rows.count } };
  }
}
export class Database {
  constructor(
    public connection: Pick<postgres.Sql<{ bigint: number }>, "unsafe">,
    private root?: postgres.Sql<{ bigint: number }>,
  ) {}
  prepare(sql: string) {
    return new Statement(this, sql);
  }
  async transaction<T>(work: (database: Database) => Promise<T>): Promise<T> {
    if (!this.root) return work(this);
    return this.root.begin(async (connection) =>
      work(new Database(connection)),
    ) as Promise<T>;
  }
}
