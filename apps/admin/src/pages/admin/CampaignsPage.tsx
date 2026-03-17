import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { dbQuery, dbMutate } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Search, Megaphone, Pause, Play, XCircle, Pencil, Plus } from "lucide-react";
import { format } from "date-fns";

interface Campaign {
  id: string;
  organization_id: string;
  title: string;
  description: string | null;
  goal: number;
  raised: number;
  status: string;
  created_at: string;
  org_name?: string;
}

const STATUS_COLORS: Record<string, string> = {
  active: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
  paused: "bg-amber-500/20 text-amber-400 border-amber-500/30",
  completed: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  closed: "bg-red-500/20 text-red-400 border-red-500/30",
  draft: "bg-gray-500/20 text-gray-400 border-gray-500/30",
};

export default function CampaignsPage() {
  const navigate = useNavigate();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  

  const load = async () => {
    setLoading(true);
    try {
      const opts: import("@/lib/api").QueryOptions = {
        select: "id, organization_id, title, description, goal, raised, status, created_at",
        order: { column: "created_at", ascending: false },
        limit: 200,
      };
      if (search) {
        opts.orRaw = `title.ilike.%${search}%,description.ilike.%${search}%`;
      }
      if (statusFilter !== "all") {
        opts.filters = [{ column: "status", op: "eq", value: statusFilter }];
      }
      const res = await dbQuery<Campaign>("campaigns", opts);
      setCampaigns(res.data || []);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to load campaigns");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [statusFilter]);

  const handleSearch = (e: React.FormEvent) => { e.preventDefault(); load(); };

  const toggleStatus = async (id: string, currentStatus: string) => {
    const newStatus = currentStatus === "active" ? "paused" : "active";
    try {
      await dbMutate("campaigns", "update", { status: newStatus }, [{ column: "id", op: "eq", value: id }]);
      toast.success(`Campaign ${newStatus}`);
      setCampaigns((prev) => prev.map((c) => (c.id === id ? { ...c, status: newStatus } : c)));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update status");
    }
  };

  const closeCampaign = async (id: string) => {
    try {
      await dbMutate("campaigns", "update", { status: "closed" }, [{ column: "id", op: "eq", value: id }]);
      toast.success("Campaign closed");
      setCampaigns((prev) => prev.map((c) => (c.id === id ? { ...c, status: "closed" } : c)));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to close campaign");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2"><Megaphone className="h-6 w-6" /> Campaigns</h2>
          <p className="text-sm text-muted-foreground mt-1">{campaigns.length} campaigns</p>
        </div>
        <Button onClick={() => navigate("/campaigns/new")}>
          <Plus className="h-4 w-4 mr-1" /> New Campaign
        </Button>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row gap-3">
            <form onSubmit={handleSearch} className="flex-1 flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Search campaigns..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
              </div>
              <Button type="submit" variant="secondary">Search</Button>
            </form>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[140px]"><SelectValue placeholder="All Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="paused">Paused</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="closed">Closed</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-6 space-y-3">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Campaign</TableHead>
                    <TableHead className="text-right">Goal</TableHead>
                    <TableHead className="text-right">Raised</TableHead>
                    <TableHead className="hidden md:table-cell">Progress</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="hidden sm:table-cell">Created</TableHead>
                    <TableHead className="w-28">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {campaigns.map((c) => {
                    const progress = Number(c.goal) > 0 ? Math.min(100, (Number(c.raised || 0) / Number(c.goal)) * 100) : 0;
                    return (
                      <TableRow key={c.id}>
                        <TableCell>
                          <div className="min-w-0 cursor-pointer" onClick={() => navigate(`/campaigns/${c.id}`)}>
                            <p className="font-medium truncate hover:text-emerald-400 transition-colors">{c.title}</p>
                            <p className="text-xs text-muted-foreground truncate max-w-[200px]">{c.description?.slice(0, 60)}</p>
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">${Number(c.goal || 0).toLocaleString()}</TableCell>
                        <TableCell className="text-right font-semibold text-emerald-500">${Number(c.raised || 0).toLocaleString()}</TableCell>
                        <TableCell className="hidden md:table-cell">
                          <div className="flex items-center gap-2 min-w-[100px]">
                            <Progress value={progress} className="h-2 flex-1" />
                            <span className="text-xs text-muted-foreground">{progress.toFixed(0)}%</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={STATUS_COLORS[c.status] || ""}>{c.status}</Badge>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell text-muted-foreground text-sm">
                          {c.created_at ? format(new Date(c.created_at), "MMM d, yyyy") : "--"}
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => navigate(`/campaigns/${c.id}`)}
                              title="Edit campaign"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            {c.status !== "closed" && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => toggleStatus(c.id, c.status)}
                                title={c.status === "active" ? "Pause campaign" : "Activate campaign"}
                              >
                                {c.status === "active" ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                              </Button>
                            )}
                            {c.status !== "closed" && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-red-400"
                                onClick={() => closeCampaign(c.id)}
                                title="Close campaign"
                              >
                                <XCircle className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {campaigns.length === 0 && (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">No campaigns found</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

    </div>
  );
}
