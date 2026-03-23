import { useEffect, useState, useCallback } from "react";
import { withAdminAuth } from "@/components/layout/AdminLayout";
import { Database, Table2, Loader2, ChevronLeft, ChevronRight, RefreshCw, Menu, X } from "lucide-react";

interface TableInfo { table_name: string; table_schema: string; }
interface ColInfo    { column_name: string; data_type: string; }
interface TableData  { columns: ColInfo[]; rows: Record<string, any>[]; total: number; page: number; pages: number; error?: string; }

function cellVal(v: any): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "object") return JSON.stringify(v);
  const s = String(v);
  return s.length > 70 ? s.slice(0, 70) + "…" : s;
}

function AdminDBPage() {
  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
  const [tables,    setTables]    = useState<TableInfo[]>([]);
  const [selected,  setSelected]  = useState<string | null>(null);
  const [tableData, setTableData] = useState<TableData | null>(null);
  const [loading,   setLoading]   = useState(true);
  const [loadingT,  setLoadingT]  = useState(false);
  const [page,      setPage]      = useState(1);
  const [showList,  setShowList]  = useState(false);

  useEffect(() => {
    fetch(`${apiBase}/api/admin/db/tables`, { credentials: "include" })
      .then(r => r.json())
      .then(d => setTables(d.tables ?? []))
      .finally(() => setLoading(false));
  }, []);

  const loadTable = useCallback(async (name: string, pg = 1) => {
    setLoadingT(true); setSelected(name); setPage(pg); setShowList(false);
    try {
      const r = await fetch(`${apiBase}/api/admin/db/tables/${name}?page=${pg}`, { credentials: "include" });
      const d = await r.json();
      setTableData(r.ok ? d : { columns: [], rows: [], total: 0, page: 1, pages: 0, error: d.error ?? "Failed to load" });
    } catch (e) {
      setTableData({ columns: [], rows: [], total: 0, page: 1, pages: 0, error: "Network error" });
    } finally { setLoadingT(false); }
  }, [apiBase]);

  const TableList = () => (
    <div className="divide-y divide-white/[0.04]">
      {loading ? (
        <div className="flex justify-center py-6"><Loader2 className="w-4 h-4 animate-spin text-primary" /></div>
      ) : tables.map(t => (
        <button key={t.table_name} onClick={() => loadTable(t.table_name, 1)}
          className={`w-full text-left px-4 py-2.5 text-xs font-mono flex items-center gap-2 transition-colors ${
            selected === t.table_name ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-white/5 hover:text-white"
          }`}>
          <Table2 className="w-3 h-3 shrink-0" /> {t.table_name}
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white">Database Browser</h1>
          <p className="text-sm text-muted-foreground">Read-only table viewer</p>
        </div>
        {/* Mobile table picker */}
        <button onClick={() => setShowList(s => !s)} className="lg:hidden p-2 rounded-xl border border-white/10 bg-white/5">
          {showList ? <X className="w-4 h-4 text-muted-foreground" /> : <Menu className="w-4 h-4 text-muted-foreground" />}
        </button>
      </div>

      {/* Mobile table list dropdown */}
      {showList && (
        <div className="lg:hidden rounded-2xl border border-white/10 bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-white/[0.06] flex items-center gap-2">
            <Database className="w-4 h-4 text-primary" />
            <span className="text-xs font-semibold text-white uppercase tracking-wider">Tables</span>
          </div>
          <TableList />
        </div>
      )}

      <div className="flex gap-5">
        {/* Desktop sidebar */}
        <div className="hidden lg:block w-52 shrink-0 rounded-2xl border border-white/10 bg-card overflow-hidden self-start">
          <div className="px-4 py-3 border-b border-white/[0.06] flex items-center gap-2">
            <Database className="w-4 h-4 text-primary" />
            <span className="text-xs font-semibold text-white uppercase tracking-wider">Tables</span>
          </div>
          <TableList />
        </div>

        {/* Table data */}
        <div className="flex-1 min-w-0">
          {!selected ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-card py-20 text-muted-foreground">
              <Database className="w-8 h-8 mb-3 opacity-30" />
              <p className="text-sm">Select a table to browse</p>
            </div>
          ) : loadingT ? (
            <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          ) : tableData ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-white font-mono">{selected}</h2>
                  <span className="text-xs text-muted-foreground">{tableData.total ?? 0} rows</span>
                </div>
                <button onClick={() => loadTable(selected, page)} className="p-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 transition-colors">
                  <RefreshCw className="w-3.5 h-3.5 text-muted-foreground" />
                </button>
              </div>

              {tableData.error && (
                <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                  {tableData.error}
                </div>
              )}

              <div className="rounded-2xl border border-white/10 bg-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.06] bg-white/[0.02]">
                        {(tableData.columns ?? []).map(c => (
                          <th key={c.column_name} className="text-left px-3 py-2.5 font-semibold text-muted-foreground whitespace-nowrap">
                            <div className="text-white/70">{c.column_name}</div>
                            <div className="font-normal text-[10px] text-white/25">{c.data_type}</div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04]">
                      {(tableData.rows ?? []).map((row, i) => (
                        <tr key={i} className="hover:bg-white/[0.02] transition-colors">
                          {(tableData.columns ?? []).map(c => {
                            const v = row[c.column_name];
                            const isNull = v === null || v === undefined;
                            return (
                              <td key={c.column_name} className="px-3 py-2.5 whitespace-nowrap">
                                {isNull
                                  ? <span className="text-white/20 italic">NULL</span>
                                  : <span className="text-white/75 font-mono">{cellVal(v)}</span>}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                      {!(tableData.rows ?? []).length && !tableData.error && (
                        <tr><td colSpan={(tableData.columns ?? []).length || 1} className="px-3 py-10 text-center text-muted-foreground">Empty table</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {(tableData.pages ?? 0) > 1 && (
                <div className="flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">Page {tableData.page} of {tableData.pages}</p>
                  <div className="flex gap-2">
                    <button onClick={() => loadTable(selected, page - 1)} disabled={page <= 1}
                      className="p-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-40 transition-colors">
                      <ChevronLeft className="w-4 h-4 text-muted-foreground" />
                    </button>
                    <button onClick={() => loadTable(selected, page + 1)} disabled={page >= tableData.pages}
                      className="p-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-40 transition-colors">
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default withAdminAuth(AdminDBPage);
